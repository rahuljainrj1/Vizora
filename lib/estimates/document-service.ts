import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";
import sharp from "sharp";
import { calculateEstimate } from "./calculation";
import { EstimateDocument } from "./document-layout";
import { getEstimate } from "./service";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { readAll } from "@/lib/supabase/read-all";

const bucket = "estimate-documents";
const historyFields = "id,estimate_revision,estimate_version,created_at,generated_at,status";

export type EstimateDocumentEntry = {
  id: string;
  estimate_revision: number;
  estimate_version: number;
  created_at: string;
  generated_at: string | null;
  status: "pending" | "ready" | "failed";
};

function documents({ client }: VendorContext) {
  return client.from("estimate_documents");
}

function notFound(): never {
  throw new VendorAccessError("Estimate or PDF not found.", 404);
}

async function requiredEstimate(context: VendorContext, sessionId: string, estimateId: string) {
  return await getEstimate(context, sessionId, estimateId) ?? notFound();
}

export function listEstimateDocuments(context: VendorContext, estimateId: string) {
  return readAll<EstimateDocumentEntry>((from, to) =>
    documents(context).select(historyFields).eq("vendor_id", context.vendor.id).eq("estimate_id", estimateId)
      .order("created_at", { ascending: false }).order("id").range(from, to));
}

async function cleanFailedDocument(context: VendorContext, id: string, path: string) {
  const { error } = await context.client.storage.from(bucket).remove([path]);
  if (error) throw error;
  const cleaned = await documents(context).update({ cleaned_at: new Date().toISOString() })
    .eq("vendor_id", context.vendor.id).eq("id", id).eq("status", "failed");
  if (cleaned.error) throw cleaned.error;
}

async function abandonPendingDocument(context: VendorContext, id: string) {
  const { data, error } = await documents(context).update({ status: "failed" })
    .eq("vendor_id", context.vendor.id).eq("id", id).eq("status", "pending")
    .select("storage_path").maybeSingle();
  if (error) throw error;
  // A lost response after committing "ready" must never delete a completed PDF.
  if (data) await cleanFailedDocument(context, id, data.storage_path);
}

async function cleanAbandonedDocuments(context: VendorContext) {
  const { data, error } = await documents(context).select("id,storage_path,status")
    .eq("vendor_id", context.vendor.id).is("cleaned_at", null).in("status", ["pending", "failed"])
    .lt("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .order("created_at").limit(10);
  if (error) throw error;
  await Promise.all(data.map(({ id, storage_path, status }) => status === "pending"
    ? abandonPendingDocument(context, id) : cleanFailedDocument(context, id, storage_path)));
}

async function thumbnail(context: VendorContext, source: "product-images" | "catalog-assets", path?: string | null) {
  if (!path?.startsWith(`${context.vendor.id}/`) ||
    path.split("/").some((segment) => !segment || segment === "." || segment === "..")) return undefined;
  try {
    const { data } = await context.client.storage.from(source).download(path);
    if (!data || data.size > 20 * 1024 * 1024) return undefined;
    const image = sharp(Buffer.from(await data.arrayBuffer()), { limitInputPixels: 25_000_000 }).rotate();
    const sizing = { fit: "inside", withoutEnlargement: true } as const;
    return source === "catalog-assets"
      ? await image.resize(320, 160, sizing).png().toBuffer()
      : await image.resize(160, 128, sizing).jpeg({ quality: 80 }).toBuffer();
  } catch {
    return undefined;
  }
}

export async function generateEstimateDocument(context: VendorContext, sessionId: string, estimateId: string, version: number) {
  const estimate = await requiredEstimate(context, sessionId, estimateId);
  if (estimate.version !== version) {
    throw new VendorAccessError("The saved estimate changed. Reload it before generating a PDF.", 409);
  }
  const totals = calculateEstimate(estimate.worksheet);
  if (totals.grandTotal === null) {
    const missing = totals.lineTotals.flatMap((total, index) => total === null ? [index + 1] : []);
    const message = !estimate.worksheet.lines.length ? "Add and price at least one line before generating a PDF."
      : missing.length ? `Complete pricing and product details for ${missing.length === 1 ? "line" : "lines"} ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? " and other incomplete lines" : ""}.`
      : "Resolve the pricing settings before generating a PDF.";
    throw new VendorAccessError(message, 422);
  }
  const { data: session, error: sessionError } = await context.client.from("sessions").select("title,customer_name")
    .eq("vendor_id", context.vendor.id).eq("id", sessionId).maybeSingle();
  if (sessionError) throw new Error(sessionError.message);
  if (!session) notFound();

  await cleanAbandonedDocuments(context).catch((error) => console.error("Estimate PDF cleanup failed", error));
  const id = crypto.randomUUID();
  const pending = await documents(context).insert({
    id, vendor_id: context.vendor.id, estimate_id: estimate.id,
    estimate_revision: estimate.revision, estimate_version: estimate.version,
  }).select("storage_path").single();
  if (pending.error) throw new VendorAccessError("Could not start PDF generation. Try again.", 500);

  try {
    const paths = [...new Set(estimate.worksheet.lines.flatMap(({ snapshot }) => snapshot?.imagePath ? [snapshot.imagePath] : []))];
    const images = new Map<string, Buffer>();
    const logo = await thumbnail(context, "catalog-assets", context.vendor.logo_path);
    for (let offset = 0; offset < paths.length; offset += 8) {
      await Promise.all(paths.slice(offset, offset + 8).map(async (path) => {
        const image = await thumbnail(context, "product-images", path);
        if (image) images.set(path, image);
      }));
    }
    const pdf = await renderToBuffer(EstimateDocument({ estimate, totals, vendor: context.vendor, session, logo, images }));
    const upload = await context.client.storage.from(bucket).upload(pending.data.storage_path, pdf, {
      contentType: "application/pdf", upsert: false,
    });
    if (upload.error) throw upload.error;

    const ready = await documents(context).update({ status: "ready", generated_at: new Date().toISOString() })
      .eq("id", id).eq("vendor_id", context.vendor.id).eq("status", "pending").select(historyFields).single();
    if (ready.error) throw ready.error;
    return ready.data as EstimateDocumentEntry;
  } catch (error) {
    console.error("Estimate PDF generation failed", error);
    await abandonPendingDocument(context, id).catch((cleanupError) => console.error("Estimate PDF cleanup failed", cleanupError));
    throw new VendorAccessError("Could not generate the PDF. Try again.", 500);
  }
}

export async function downloadEstimateDocument(context: VendorContext, sessionId: string, estimateId: string, documentId: string) {
  const estimate = await requiredEstimate(context, sessionId, estimateId);
  const { data, error } = await documents(context).select("storage_path,estimate_revision,estimate_version")
    .eq("vendor_id", context.vendor.id).eq("estimate_id", estimateId).eq("id", documentId).eq("status", "ready").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const result = await context.client.storage.from(bucket).download(data.storage_path);
  if (result.error) throw new VendorAccessError("Could not download the PDF. Try again.", 503);
  return new Response(result.data, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="EST-${estimate.estimate_number}-r${data.estimate_revision}-v${data.estimate_version}-${documentId.slice(0, 8)}.pdf"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
