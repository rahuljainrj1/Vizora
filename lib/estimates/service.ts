import "server-only";

import { z } from "zod";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { getSelectionSource } from "./selection-source";
import { readProductColour } from "@/lib/product-colour";
import { readAll } from "@/lib/supabase/read-all";
import type { Product, ProductImage, ProductOption } from "@/lib/types";
import {
  calculateEstimate, needsProductDetails, newEstimateLine, saveSchema,
  type Estimate, type ProductSnapshot, type Worksheet,
} from "./calculation";

const estimateReference = "id,estimate_number,revision,status";
export type EstimateReference = Pick<Estimate, "id" | "estimate_number" | "revision" | "status">;

function estimates({ client, vendor }: VendorContext, sessionId: string) {
  return client.from("estimates").select("*").eq("vendor_id", vendor.id).eq("session_id", sessionId);
}

function missing(): never {
  throw new VendorAccessError("Estimate or customer session not found.", 404);
}

export type EstimateListItem = EstimateReference & Pick<Estimate, "created_at"> & {
  updated_at: string;
  currency: Worksheet["pricing"]["currency"];
  grand_total: Estimate["totals"]["grandTotal"];
};

export async function listEstimates({ client, vendor }: VendorContext, sessionId: string) {
  const session = await client.from("sessions").select("id").eq("vendor_id", vendor.id)
    .eq("id", sessionId).maybeSingle();
  if (session.error) throw new Error(session.error.message);
  if (!session.data) missing();

  return readAll<EstimateListItem>((from, to) => client.from("estimates")
    .select(`${estimateReference},created_at,updated_at,currency:worksheet->pricing->>currency,grand_total:totals->>grandTotal`)
    .eq("vendor_id", vendor.id).eq("session_id", sessionId)
    .order("revision", { ascending: false }).range(from, to).returns<EstimateListItem[]>());
}

export type WorkspaceEstimateItem = EstimateListItem & {
  session_id: string;
  session_title: string;
  customer_name: string | null;
};

export async function listWorkspaceEstimates({ client, vendor }: VendorContext): Promise<WorkspaceEstimateItem[]> {
  const estimates = await readAll<Omit<EstimateListItem, "currency" | "grand_total"> & {
    session_id: string;
    currency: string | null;
    grand_total: string | null;
  }>((from, to) => client.from("estimates")
    .select(`${estimateReference},session_id,created_at,updated_at,currency:worksheet->pricing->>currency,grand_total:totals->>grandTotal`)
    .eq("vendor_id", vendor.id).order("updated_at", { ascending: false }).range(from, to)
    .returns<(Omit<EstimateListItem, "currency" | "grand_total"> & { session_id: string; currency: string | null; grand_total: string | null })[]>());
  if (!estimates.length) return [];

  const sessionIds = [...new Set(estimates.map(estimate => estimate.session_id))];
  const sessions = await readAll<{ id: string; title: string; customer_name: string | null }>((from, to) =>
    client.from("sessions").select("id,title,customer_name").eq("vendor_id", vendor.id)
      .in("id", sessionIds).order("id").range(from, to));
  const byId = new Map(sessions.map(session => [session.id, session]));
  return estimates.flatMap(estimate => {
    const session = byId.get(estimate.session_id);
    return session ? [{
      ...estimate,
      currency: estimate.currency === "USD" || estimate.currency === "EUR" || estimate.currency === "GBP" ? estimate.currency : "INR",
      grand_total: estimate.grand_total,
      session_title: session.title,
      customer_name: session.customer_name,
    }] : [];
  });
}

export async function getEstimate(context: VendorContext, sessionId: string, estimateId: string) {
  const { data, error } = await estimates(context, sessionId).eq("id", estimateId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Estimate | null;
}

export async function getEstimateLibrary({ client, vendor }: VendorContext): Promise<ProductSnapshot[]> {
  const [products, options, images] = await Promise.all([
    readAll<Pick<Product, "id" | "name" | "sku" | "description" | "finish_color" | "material_type"> & { catalogue_attributes: unknown }>((from, to) =>
      client.from("products").select("id,name,sku,description,finish_color,material_type,catalogue_attributes")
        .eq("vendor_id", vendor.id).order("name").order("id").range(from, to)),
    readAll<Pick<ProductOption, "id" | "product_id" | "label" | "sku" | "linked_product_id" | "finish_color">>((from, to) =>
      client.from("product_options").select("id,product_id,label,sku,linked_product_id,finish_color")
        .eq("vendor_id", vendor.id).order("sort_order").order("id").range(from, to)),
    readAll<Pick<ProductImage, "storage_path" | "product_id">>((from, to) =>
      client.from("product_images").select("product_id,storage_path")
        .eq("vendor_id", vendor.id).order("is_primary", { ascending: false }).order("sort_order").order("id").range(from, to)),
  ]);
  const imageByProduct = new Map<string, string>();
  for (const image of images) {
    if (!imageByProduct.has(image.product_id)) imageByProduct.set(image.product_id, image.storage_path);
  }
  const byId = new Map(products.map((product) => [product.id, product]));
  const optionsByProduct = new Map<string, ProductSnapshot["variants"]>();
  for (const option of options) {
    const variants = optionsByProduct.get(option.product_id) ?? [];
    const linked = option.linked_product_id ? byId.get(option.linked_product_id) : undefined;
    variants.push({ id: option.id, label: option.label, sku: option.sku?.trim() || linked?.sku?.trim() || "", finish: option.finish_color ?? "" });
    optionsByProduct.set(option.product_id, variants);
  }
  return products.map((product) => ({
    id: product.id, name: product.name, sku: product.sku?.trim() ?? "", description: product.description ?? "",
    finish: product.finish_color ?? "", material: product.material_type ?? "", colour: readProductColour(product.catalogue_attributes).name, imagePath: imageByProduct.get(product.id), variants: optionsByProduct.get(product.id) ?? [],
  }));
}

export async function createEstimate(context: VendorContext, sessionId: string, revision: number) {
  const existing = await listEstimates(context, sessionId);
  const prior = existing.find((estimate) => estimate.revision === revision);
  if (prior) return prior;
  if (revision !== (existing[0]?.revision ?? 0) + 1) throw new VendorAccessError("Refresh the estimate list and try again.", 409);

  const [source, library] = await Promise.all([getSelectionSource(context, sessionId), getEstimateLibrary(context)]);
  if (!source) missing();
  const snapshots = new Map(library.map((product) => [product.id, product]));
  const selectedProducts = source.rows.flatMap((row) => {
    if (row.status !== "confirmed" || !row.selected || row.question) return [];
    const product = snapshots.get(row.id);
    return product ? [product] : [];
  });
  if (selectedProducts.length > 500) {
    throw new VendorAccessError("These confirmed selections exceed the 500-line worksheet limit.", 422);
  }
  const worksheet: Worksheet = {
    pricing: { currency: "INR", discountType: "percent", discountValue: "0", taxRate: "0", notes: "", assumptions: "" },
    lines: selectedProducts.map((product) => newEstimateLine(crypto.randomUUID(), product)),
  };
  const { data, error } = await context.client.from("estimates").upsert({
    vendor_id: context.vendor.id, session_id: source.session.id, revision, worksheet,
    selection_baseline: source.baseline,
    totals: calculateEstimate(worksheet),
  }, { onConflict: "session_id,revision", ignoreDuplicates: true }).select(estimateReference).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data as EstimateReference;
  const duplicate = (await listEstimates(context, sessionId)).find((estimate) => estimate.revision === revision);
  if (!duplicate) missing();
  return duplicate;
}

export async function saveEstimate(context: VendorContext, sessionId: string, estimateId: string, body: unknown) {
  const input = saveSchema.parse(body);
  const estimate = await getEstimate(context, sessionId, estimateId);
  if (!estimate) missing();
  if (estimate.last_save_id === input.saveId && estimate.version === input.version + 1) return estimate;
  if (estimate.status !== "draft" || estimate.version !== input.version) {
    throw new VendorAccessError("This estimate changed elsewhere. Reload to review the latest saved version.", 409);
  }

  const previous = new Map(estimate.worksheet.lines.map((line) => [line.id, line]));
  const additions = input.lines.some((line) => line.productId && !previous.has(line.id));
  const snapshots = additions
    ? await getEstimateLibrary(context)
    : [];
  const worksheet: Worksheet = {
    pricing: input.pricing,
    lines: input.lines.map((line) => {
      const saved = previous.get(line.id);
      if (saved && saved.productId !== line.productId) throw new VendorAccessError("A saved line cannot change products.", 422);
      const snapshot = saved ? saved.snapshot : snapshots.find(({ id }) => id === line.productId) ?? null;
      if (line.productId && !snapshot) throw new VendorAccessError("A product is no longer available in your library.", 422);
      if (snapshot && ((!line.variantId && !snapshot.variants.length) ||
        (line.variantId && line.variantId !== "base" && !snapshot.variants.some(({ id }) => id === line.variantId)))) {
        throw new VendorAccessError("Choose a valid product finish.", 422);
      }
      const result = { ...line, snapshot, name: snapshot ? "" : line.name };
      if (line.unitPrice && needsProductDetails(result)) {
        throw new VendorAccessError("Resolve the finish and SKU before entering a price.", 422);
      }
      return result;
    }),
  };
  const totals = calculateEstimate(worksheet);
  if (totals.excessiveDiscount) throw new VendorAccessError("Discount cannot exceed the subtotal and charges.", 422);
  const { data, error } = await context.client.from("estimates").update({
    worksheet, totals, version: input.version + 1, last_save_id: input.saveId,
  }).eq("vendor_id", context.vendor.id).eq("session_id", sessionId).eq("id", estimateId)
    .eq("status", "draft").eq("version", input.version).select("*").maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data as Estimate;

  const latest = await getEstimate(context, sessionId, estimateId);
  if (latest?.last_save_id === input.saveId && latest.version === input.version + 1) return latest;
  throw new VendorAccessError("This estimate changed elsewhere. Reload to review the latest saved version.", 409);
}

export const idSchema = z.uuid();
export const createSchema = z.object({ revision: z.number().int().positive().max(2_147_483_647) });
