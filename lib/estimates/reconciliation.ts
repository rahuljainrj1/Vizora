import "server-only";

import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { calculateEstimate, lineInputSchema, needsProductDetails, newEstimateLine, selectedSku, type Estimate, type EstimateLine } from "./calculation";
import { getEstimate, getEstimateLibrary } from "./service";
import { getSelectionSource } from "./selection-source";
import { isUnresolved, statusLabels, type EstimateReview, type Resolution, type ReviewItem, type SelectionRow, type SelectionState } from "./selection";

const priceDetails = z.object({
  variantId: lineInputSchema.shape.variantId,
  enteredSku: lineInputSchema.shape.enteredSku,
  unitPrice: lineInputSchema.shape.unitPrice,
});
const actionSchema = z.discriminatedUnion("type", [
  priceDetails.extend({ type: z.literal("add"), productId: z.uuid() }),
  priceDetails.extend({ type: z.literal("replace"), productId: z.uuid(), lineId: z.uuid() }),
  z.object({ type: z.enum(["keep", "remove"]), productId: z.uuid(), lineId: z.uuid() }),
  z.object({ type: z.literal("exclude"), productId: z.uuid() }),
]);
const requestSchema = z.object({
  requestId: z.uuid(), version: z.number().int().positive(), selectionVersion: z.number().int().nonnegative(),
  actions: z.array(actionSchema).min(1).max(500),
});
type Change = z.infer<typeof actionSchema>;

function conflict(message = "Selections or estimate changed. Review the latest changes again."): never {
  throw new VendorAccessError(message, 409);
}

async function requiredEstimate(context: VendorContext, sessionId: string, estimateId: string) {
  const estimate = await getEstimate(context, sessionId, estimateId);
  if (!estimate) throw new VendorAccessError("Estimate not found.", 404);
  return estimate;
}

function selectionState(row?: SelectionRow): SelectionState {
  return row
    ? { selected: row.selected, status: row.status, fingerprint: row.fingerprint }
    : { selected: false, status: "excluded", fingerprint: "missing" };
}

async function buildReview(context: VendorContext, estimate: Estimate) {
  const [source, library] = await Promise.all([
    getSelectionSource(context, estimate.session_id), getEstimateLibrary(context),
  ]);
  if (!source) throw new VendorAccessError("Session not found.", 404);
  const baseline = estimate.selection_baseline ?? source.baselineAt(estimate.created_at);
  const snapshots = new Map(library.map((product) => [product.id, product]));
  const categories = new Map(source.membership.map((entry) => [entry.product_id, entry.products?.categories?.name ?? null]));
  const rows = new Map(source.rows.map((row) => [row.id, row]));
  const linesByProduct = new Map<string, typeof estimate.worksheet.lines>();
  for (const line of estimate.worksheet.lines) {
    if (!line.productId) continue;
    const lines = linesByProduct.get(line.productId) ?? [];
    lines.push(line);
    linesByProduct.set(line.productId, lines);
  }
  const ids = new Set([...Object.keys(baseline), ...rows.keys(), ...linesByProduct.keys()]);
  const items: ReviewItem[] = [];
  for (const id of ids) {
    const before = baseline[id];
    const current = rows.get(id);
    const { fingerprint, status, selected } = selectionState(current);
    const resolution = estimate.selection_resolutions[id];
    const product = snapshots.get(id) ?? null;
    const lines = (linesByProduct.get(id) ?? []).map((line) => ({
      id: line.id,
      name: line.snapshot?.name ?? line.name,
      sku: selectedSku(line),
      stale: !current?.selected || status === "excluded",
      reviewed: estimate.selection_resolutions[line.id]?.fingerprint === fingerprint,
    }));
    const confirmed = Boolean(current?.selected && status === "confirmed" && !current.question);
    const relevant = Boolean(selected || before?.selected || resolution?.selected || lines.length || current?.question);
    if (!relevant) continue;
    const unresolved = Boolean(current && (current.question || (current.selected && isUnresolved(status))));
    const reviewed = resolution?.fingerprint === fingerprint;
    const changedFrom = [resolution, before].find((previous) => previous?.selected && selected && previous.status !== status);
    const differences = [
      selected && (!before?.selected || resolution?.selected === false) && "New selection",
      !selected && (before?.selected || resolution?.selected) && "Removed selection",
      changedFrom && `Changed decision · ${statusLabels[changedFrom.status]} → ${statusLabels[status]}`,
      unresolved && "Unresolved decision",
      confirmed && !lines.length && "Missing estimate item",
      lines.some((line) => line.stale) && "Stale estimate item",
    ].filter((difference): difference is string => typeof difference === "string");
    items.push({
      productId: id, name: product?.name ?? lines[0]?.name ?? "Unavailable product",
      status, category: categories.get(id) ?? null, differences, product, question: current?.question ?? "",
      canAdd: Boolean(product && current?.selected && status !== "excluded" && !current.question && !lines.length),
      canExclude: unresolved && !(reviewed && resolution.action === "exclude" && !lines.length),
      lines,
      reviewed: reviewed && lines.every((line) => line.reviewed),
      excludedFromEstimate: reviewed && resolution.action === "exclude" && !lines.length,
    });
  }

  return { source, items, rows };
}

export async function getReconciliation(context: VendorContext, sessionId: string, estimateId: string): Promise<EstimateReview> {
  const estimate = await requiredEstimate(context, sessionId, estimateId);
  const [review, historyResult] = await Promise.all([
    buildReview(context, estimate),
    context.client.from("estimate_reconciliations").select("request_id,request,estimate_version,created_at,before_lines,after_lines")
      .eq("estimate_id", estimate.id).lte("estimate_version", estimate.version).order("estimate_version", { ascending: false }).limit(25),
  ]);
  if (historyResult.error) throw new Error(historyResult.error.message);
  const names = new Map(review.items.map((item) => [item.productId, item.name]));
  return {
    estimate, selectionVersion: review.source.session.selection_version,
    editable: estimate.status === "draft", items: review.items,
    history: historyResult.data.map(({ request, before_lines, after_lines, ...entry }) => ({
      ...entry,
      actions: (request.actions as Change[]).map((action) => {
        const before = "lineId" in action && (before_lines as EstimateLine[]).find(({ id }) => id === action.lineId);
        const after = (after_lines as EstimateLine[]).find(({ productId }) => productId === action.productId);
        const name = after?.snapshot?.name ?? names.get(action.productId) ?? "Unavailable product";
        const previousName = before ? before.snapshot?.name ?? before.name : "Unavailable product";
        switch (action.type) {
          case "replace": return `Replaced ${previousName} with ${name}`;
          case "add": return `Added ${name}`;
          case "remove": return `Removed ${previousName}`;
          case "keep": return `Kept ${previousName}`;
          case "exclude": return `Excluded ${name}`;
        }
      }),
    })),
  };
}

export async function reconcileEstimate(context: VendorContext, sessionId: string, estimateId: string, body: unknown) {
  const input = requestSchema.parse(body);
  const estimate = await requiredEstimate(context, sessionId, estimateId);
  const prior = await context.client.from("estimate_reconciliations").select("request")
    .eq("estimate_id", estimateId).eq("request_id", input.requestId).maybeSingle();
  if (prior.error) throw new Error(prior.error.message);
  if (prior.data) {
    if (!isDeepStrictEqual(prior.data.request, input)) conflict("This reconciliation request ID was already used.");
    return requiredEstimate(context, sessionId, estimateId);
  }
  if (estimate.status !== "draft" || estimate.version !== input.version) {
    // A concurrent retry may have committed after the first audit lookup.
    const replay = await context.client.from("estimate_reconciliations").select("request")
      .eq("estimate_id", estimateId).eq("request_id", input.requestId).maybeSingle();
    if (replay.error) throw new Error(replay.error.message);
    if (replay.data && isDeepStrictEqual(replay.data.request, input)) return estimate;
    conflict();
  }
  const review = await buildReview(context, estimate);
  if (review.source.session.selection_version !== input.selectionVersion) conflict();
  const items = new Map(review.items.map((item) => [item.productId, item]));
  const lines = new Map(estimate.worksheet.lines.map((line) => [line.id, line]));
  const included = new Set([...lines.values()].map(({ productId }) => productId));
  const resolutions: Record<string, Resolution> = { ...estimate.selection_resolutions };
  const touched = new Set<string>();

  for (const action of input.actions) {
    const item = items.get(action.productId);
    const line = "lineId" in action ? lines.get(action.lineId) : undefined;
    const key = "lineId" in action ? action.lineId : action.productId;
    if (touched.has(key)) throw new VendorAccessError("Choose one action per item.", 422);
    touched.add(key);
    const state = selectionState(review.rows.get(action.productId));
    if (!item) conflict("A selection is no longer available. Open the review again.");

    if (action.type === "add" || action.type === "replace") {
      if (!item.product || !item.canAdd || included.has(action.productId)) {
        throw new VendorAccessError("This product cannot be added to the current estimate.", 422);
      }
      if (action.type === "replace") {
        const replacement = line?.productId ? items.get(line.productId) : undefined;
        if (item.status !== "confirmed" || !replacement || !line ||
          !(replacement.status === "alternative" || replacement.lines.some((entry) => entry.id === line.id && entry.stale))) {
          throw new VendorAccessError("Choose a stale item or an alternative to replace with the confirmed product.", 422);
        }
      }
      const next = {
        ...newEstimateLine(crypto.randomUUID(), item.product),
        variantId: action.variantId, enteredSku: action.enteredSku, unitPrice: action.unitPrice,
      };
      if (!action.variantId || (action.variantId !== "base" && !item.product.variants.some(({ id }) => id === action.variantId)) ||
        needsProductDetails(next) || !next.unitPrice) {
        throw new VendorAccessError("Choose an available finish and SKU, and enter a unit price.", 422);
      }
      if (line) {
        // Preserve the worksheet position without carrying over the previous item's pricing.
        const reordered = [...lines].map(([id, row]) => id === line.id ? [next.id, next] as const : [id, row] as const);
        lines.clear();
        for (const [id, row] of reordered) lines.set(id, row);
        delete resolutions[line.id];
        if (line.productId) resolutions[line.productId] = {
          ...selectionState(review.rows.get(line.productId)), action: "replace", lineId: line.id,
        };
      } else {
        lines.set(next.id, next);
      }
      included.add(action.productId);
      resolutions[action.productId] = { ...state, action: action.type };
      continue;
    }
    if (action.type === "exclude") {
      if (!item.canExclude) throw new VendorAccessError("Only unresolved selections can be marked excluded.", 422);
      for (const { id } of item.lines) {
        if (touched.has(id)) throw new VendorAccessError("Choose one action per item.", 422);
        touched.add(id);
        lines.delete(id);
        delete resolutions[id];
      }
      included.delete(action.productId);
    } else {
      if (!line || line.productId !== action.productId) throw new VendorAccessError("Estimate item is no longer available.", 422);
      if (action.type === "remove") {
        if (!item.lines.some((entry) => entry.id === line.id && entry.stale)) {
          throw new VendorAccessError("Only stale estimate items can be removed here.", 422);
        }
        lines.delete(line.id);
        delete resolutions[line.id];
      } else {
        resolutions[line.id] = { ...state, action: "keep" };
      }
    }
    resolutions[action.productId] = { ...state, action: action.type };
  }

  const worksheet = { pricing: estimate.worksheet.pricing, lines: [...lines.values()] };
  if (worksheet.lines.length > 500) throw new VendorAccessError("The estimate supports up to 500 lines.", 422);
  const totals = calculateEstimate(worksheet);
  if (totals.excessiveDiscount) throw new VendorAccessError("Discount cannot exceed the subtotal and charges.", 422);
  const { data, error } = await context.client.rpc("reconcile_estimate", {
    p_vendor: context.vendor.id, p_session: sessionId, p_estimate: estimateId,
    p_version: input.version, p_selection_version: input.selectionVersion,
    p_request_id: input.requestId, p_request: input, p_worksheet: worksheet, p_totals: totals, p_resolutions: resolutions,
  }).single();
  if (error?.code === "PT409") conflict(error.message);
  if (error?.code === "PT404") throw new VendorAccessError(error.message, 404);
  if (error) throw new Error(error.message);
  return data as Estimate;
}
