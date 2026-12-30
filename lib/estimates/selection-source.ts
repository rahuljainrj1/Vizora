import "server-only";
import { amendedNote, restorePlan, splitPlanNote } from "@/lib/railing-plan";

import { selectionEventTypes } from "@/lib/schemas/session";
import { createHash } from "node:crypto";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { getSessionInteractionState } from "@/lib/supabase/data";
import type { CustomerSession, SessionEvent } from "@/lib/types";
import { readAll } from "@/lib/supabase/read-all";
import type { SelectionRow, SelectionState } from "./selection";

type Membership = {
  product_id: string;
  created_at: string;
  sales_note: string;
  unresolved_question: string;
  sales_note_version: number;
  products: { name: string; categories: { name: string } | null } | null;
};

function replay(events: SessionEvent[], membership: Membership[]) {
  const state = getSessionInteractionState(events);
  const shortlisted = new Set(state.shortlistedProductIds);
  const discussed = new Set(state.discussedProductIds);
  const removed = new Set(state.removedFromShortlistIds);
  const latest = new Map<string, string>();
  for (const event of events) {
    if (event.product_id && event.event_type !== "note_added") latest.set(event.product_id, event.id);
  }
  const baseline: Record<string, SelectionState> = {};
  const rows: SelectionRow[] = membership.map(({ product_id: id, sales_note, unresolved_question, sales_note_version }) => {
    const selected = shortlisted.has(id);
    const fallbackStatus = discussed.has(id) ? "discussed" : selected ? "selected" : "undecided";
    const status = removed.has(id) ? "excluded" : state.decisionsByProduct[id] ?? fallbackStatus;
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([latest.get(id) ?? null, unresolved_question])).digest("hex");
    baseline[id] = { selected, status, fingerprint };
    const notes = (state.notesByProduct[id] ?? []).flatMap(({ metadata }) => {
      const note = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata.note : null;
      return typeof note === "string" ? [note] : [];
    });
    return { id, selected, status, fingerprint, notes, salesNote: splitPlanNote(sales_note).text, question: unresolved_question, noteVersion: sales_note_version, included: false };
  });
  return { rows, baseline };
}

export async function getSelectionSource({ client, vendor }: VendorContext, sessionId: string) {
  const sessionQuery = () => client.from("sessions").select("*")
    .eq("vendor_id", vendor.id).eq("id", sessionId).maybeSingle();

  for (let attempt = 0; attempt < 3; attempt++) {
    const first = await sessionQuery();
    if (first.error) throw new Error(first.error.message);
    if (!first.data) return null;

    const [membership, events] = await Promise.all([
      readAll<Membership>((from, to) => client.from("session_products")
        .select("product_id,created_at,sales_note,unresolved_question,sales_note_version,products!session_products_product_vendor_fk(name,categories!products_category_vendor_fk(name))")
        .eq("vendor_id", vendor.id).eq("session_id", sessionId).order("sort_order").order("product_id")
        .range(from, to).returns<Membership[]>()),
      readAll<SessionEvent>((from, to) => client.from("session_events").select("*")
        .eq("vendor_id", vendor.id).eq("session_id", sessionId).in("event_type", selectionEventTypes)
        .order("selection_version", { ascending: true, nullsFirst: true }).order("created_at").order("id").range(from, to)),
    ]);
    const last = await sessionQuery();
    if (last.error) throw new Error(last.error.message);
    if (!last.data) return null;
    if (first.data.selection_version !== last.data.selection_version) continue;
    const { id, title, customer_name, status, selection_version, railing_plan } = last.data;
    const session = { id, title, customer_name, status, selection_version, railing_plan: railing_plan ?? restorePlan(membership) } as
      Pick<CustomerSession, "railing_plan" | "id" | "title" | "customer_name" | "status"> & { selection_version: number };
    return {
      session, membership, ...replay(events, membership),
      notes: events.filter(({ event_type }) => event_type === "note_added").reverse(),
      baselineAt: (timestamp: string) => {
        const cutoff = Date.parse(timestamp);
        return replay(events.filter(({ created_at }) => Date.parse(created_at) <= cutoff),
          membership.filter(({ created_at }) => Date.parse(created_at) <= cutoff)
            .map((item) => ({ ...item, unresolved_question: "" }))).baseline;
      },
    };
  }
  throw new VendorAccessError("Customer selections are changing. Refresh and try again.", 409);
}

export async function saveSalesNote({ client, vendor }: VendorContext, sessionId: string, productId: string,
  salesNote: string, question: string, noteVersion: number) {
  const previous = await client.from("session_products").select("sales_note")
    .eq("vendor_id",vendor.id).eq("session_id",sessionId).eq("product_id",productId)
    .eq("sales_note_version",noteVersion).maybeSingle();
  if (previous.error) throw new Error(previous.error.message);
  if (!previous.data) throw new VendorAccessError("Selection or notes changed. Reload the summary and try again.",409);
  let next:string;
  try { next = amendedNote(previous.data.sales_note,salesNote); }
  catch (error) { throw new VendorAccessError(error instanceof Error ? error.message : "Check the note.",422); }
  const { data, error } = await client.from("session_products")
    .update({ sales_note: next, unresolved_question: question, sales_note_version: noteVersion + 1 })
    .eq("vendor_id", vendor.id).eq("session_id", sessionId).eq("product_id", productId)
    .eq("sales_note_version", noteVersion).select("product_id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new VendorAccessError("Selection or notes changed. Reload the summary and try again.", 409);
}
