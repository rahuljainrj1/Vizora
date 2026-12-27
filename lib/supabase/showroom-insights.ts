import type { Quote, ReadyPdf } from "@/lib/owner-metrics";
import type { VendorContext } from "./auth";
import { insightStart, summarizeShowroom, type InsightDays, type InsightEvent, type InsightSession } from "@/lib/showroom-insights";

const pageSize = 500;

async function readPages<T extends { id: string }>(load: (cursor?: string) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const result: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const { data, error } = await load(cursor);
    if (error) throw new Error(error.message);
    if (!data?.length) return result;
    result.push(...data);
    if (data.length < pageSize) return result;
    cursor = data[data.length - 1].id;
  }
}

export async function getShowroomInsights({ client, vendor }: VendorContext, days: InsightDays, now: Date, includeProducts = true) {
  const [sessions, events] = await Promise.all([
    readPages<InsightSession>(async cursor => {
      const fields = "id,title,customer_name,customer_phone,status,created_at,last_opened_at,assigned_salesperson,public_access";
      function load(columns: string) {
        const query = client.from("sessions").select(columns)
          .eq("vendor_id", vendor.id).order("id").limit(pageSize);
        return (cursor ? query.gt("id", cursor) : query).overrideTypes<InsightSession[], { merge: false }>();
      }
      const sales = await load(fields + ",follow_up_handled_through,sale,sale_version");
      if (sales.error?.code !== "42703") return sales;
      const result = await load(fields + ",follow_up_handled_through");
      // Allow a rolling deploy while the acknowledgement migration is pending.
      return result.error?.code === "42703" ? load(fields) : result;
    }),
    readPages<InsightEvent>(cursor => {
      const query = client.from("session_events")
        .select("id,session_id,event_type,product_id,selection_version,estimateId:metadata->>estimateId,decision:metadata->>decision,selected:metadata->>selected,created_at")
        .eq("vendor_id", vendor.id).gte("created_at", insightStart(days, now).toISOString())
        .lte("created_at", now.toISOString())
        .in("event_type", ["estimate_accepted","estimate_changes_requested","estimate_requested", "session_opened", "revisit", "product_shortlisted", "product_decision", "discussed", "note_added"])
        .order("id").limit(pageSize);
      return (cursor ? query.gt("id", cursor) : query).overrideTypes<InsightEvent[], { merge: false }>();
    }),
  ]);
  const { popular, ...insights } = summarizeShowroom(sessions, events, days, now);
  if (!includeProducts || !popular.length) return { sessions, ...insights, products: [] };
  const { data, error } = await client.from("products").select("id,name,sku")
    .eq("vendor_id", vendor.id).in("id", popular.map(([id]) => id));
  if (error) throw new Error(error.message);
  const byId = new Map(data.map(product => [product.id, product]));
  return {
    sessions, ...insights,
    products: popular.flatMap(([id, count]) => {
      const product = byId.get(id);
      return product ? [{ ...product, count }] : [];
    }),
  };
}

export async function getOwnerDocuments({ client, vendor, access }: VendorContext) {
  if (access !== "owner") throw new Error("Owner access required");
  return readPages<ReadyPdf>(cursor => {
      const query = client.from("estimate_documents").select("id,estimate_id,estimate_version")
        .eq("vendor_id", vendor.id).eq("status", "ready").order("id").limit(pageSize);
      return cursor ? query.gt("id", cursor) : query;
  });
}

export function getOverdueReminders({ client, vendor, access }: VendorContext, now: Date) {
  if (access !== "owner") throw new Error("Owner access required");
  return readPages<{ id: string; session_id: string; due_at: string }>(cursor => {
    const query = client.from("session_follow_ups").select("id,session_id,due_at")
      .eq("vendor_id", vendor.id).is("closed_at", null).lte("due_at", now.toISOString())
      .order("id").limit(pageSize);
    return cursor ? query.gt("id", cursor) : query;
  });
}

export function getWorkspaceQuotes({ client, vendor }: Pick<VendorContext, "client" | "vendor">) {
  return readPages<Quote>(cursor => {
      const query = client.from("estimates")
        .select("id,session_id,revision,version,status,shared_at,responded_at,change_request,revised_from,currency:worksheet->pricing->>currency,amount:totals->>grandTotal")
        .eq("vendor_id", vendor.id).order("id").limit(pageSize);
      return (cursor ? query.gt("id", cursor) : query).overrideTypes<Quote[], { merge: false }>();
  });
}

// Request age is independent of the activity chart's selected date range.
export function getOwnerPricingRequests({ client, vendor, access }: VendorContext) {
  if (access !== "owner") throw new Error("Owner access required");
  return readPages<{ id: string; session_id: string; created_at: string }>(cursor => {
    const query = client.from("session_events").select("id,session_id,created_at")
      .eq("vendor_id", vendor.id).eq("event_type", "estimate_requested").order("id").limit(pageSize);
    return cursor ? query.gt("id", cursor) : query;
  });
}
