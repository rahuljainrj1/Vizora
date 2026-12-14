import { z } from "zod";
import { fail, ok, parseRouteError } from "@/lib/api";
import { requireVendor, VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { signStorageObjects } from "@/lib/supabase/server";
import { catalogueProducts, checked, pageSize } from "@/lib/catalogue/service";
import { canonicalCategory } from "@/lib/catalogue/identification.mjs";
import { productOverview } from "@/lib/catalogue/overview";
import { fieldsSchema, hintsSchema, maxPdfBytes, pdfError } from "@/lib/catalogue/model.mjs";

const uuid = z.string().uuid();
const offset = z.coerce.number().int().min(0).max(1_000_000).default(0);
const timeZone = z.string().max(100).refine(value => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Invalid time zone").default("UTC");
const querySchema = z.discriminatedUnion("view", [
  z.object({ view: z.literal("products"), offset, productId: uuid.optional(), status: z.enum(["active", "archived"]).optional(),
    category: uuid.optional(), brand: z.string().max(500).optional(), material: z.string().max(500).optional(), search: z.string().max(120).optional() }),
  z.object({ view: z.literal("jobs"), offset, jobId: uuid.optional() }),
  z.object({ view: z.literal("review"), offset, document: uuid.optional(),
    search: z.string().max(120).optional(), category: z.string().max(500).optional(),
    status: z.enum(["draft", "pending_review", "ready", "active", "rejected"]).default("pending_review") }),
  z.object({ view: z.literal("page"), document: uuid, page: z.coerce.number().int().min(1).max(300) }),
  z.object({ view: z.literal("metrics") }),
  z.object({ view: z.literal("overview"), timeZone }),
]);
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["retry", "deleteImport"]), id: uuid }),
  z.object({ action: z.literal("save"), id: uuid, version: z.string(), fields: fieldsSchema,
    draft: z.boolean().optional(), reviewed: z.boolean().optional(), removeImage: z.boolean().optional() }),
  z.object({ action: z.enum(["reject", "duplicate", "irrelevant"]), ids: z.array(uuid).min(1).max(pageSize) }),
  z.object({ action: z.literal("approve"), ids: z.array(uuid).min(1).max(pageSize),
    version: z.string().datetime({ offset: true }).optional(), target: uuid.optional() }),
  z.object({ action: z.literal("batchCategory"), ids: z.array(uuid).min(1).max(pageSize), category: z.string().max(500).nullable() }),
  z.object({ action: z.literal("merge"), id: uuid, version: z.string().datetime({ offset: true }),
    others: z.array(uuid).min(1).max(pageSize - 1), fields: fieldsSchema }),
  z.object({ action: z.literal("split"), id: uuid, version: z.string().datetime({ offset: true }),
    fields: fieldsSchema, second: fieldsSchema.refine(fields => !!fields.name, "Enter a name for the second product.") }),
  z.object({ action: z.literal("sourceImage"), id: uuid, version: z.string(),
    sourceIndexes: z.array(z.number().int().nonnegative()).min(1).max(8) }),
  z.object({ action: z.literal("ignore"), id: uuid, version: z.string().datetime({ offset: true }) }),
  z.object({ action: z.enum(["archive", "restore"]), id: uuid }),
]);

type SourceImage = { page: number; image?: string | null };
function candidateImageOptions(original: { imageOptions?: SourceImage[]; sources?: SourceImage[] }) {
  return [...new Map(
    [...(original.imageOptions ?? []), ...(original.sources ?? [])]
      .flatMap(source => source.image ? [[source.image, source] as const] : []),
  ).values()];
}

export async function GET(request: Request) {
  try {
    const context = await requireVendor();
    const { client, vendor } = context;
    const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    if (query.view === "page") {
      const document = checked(await client.from("catalog_documents").select("file_path,page_previews,page_count")
        .eq("vendor_id", vendor.id).eq("id", query.document).maybeSingle());
      if (!document || !document.page_count || query.page > document.page_count) return fail("Source page not found.", 404);
      const path = document.page_previews?.[query.page];
      const urls = await signStorageObjects(client, "catalogue-sources", vendor.id, [document.file_path, ...(path ? [path] : [])]);
      return ok({ previewUrl: path ? urls.get(path) ?? null : null, originalUrl: urls.get(document.file_path) ?? null });
    }
    if (query.view === "products") return ok(await catalogueProducts(context, query));
    if (query.view === "overview") return ok(await productOverview(context, query.timeZone));
    if (query.view === "metrics") {
      const products = () => client.from("products").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id);
      const candidates = () => client.from("catalogue_candidates").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id);
      const counts = await Promise.all([products(), products().eq("status", "active"), candidates().eq("status", "draft"), candidates().eq("status", "pending_review")]);
      counts.forEach(checked);
      const [total, active, draft, pending] = counts.map(item => item.count ?? 0);
      return ok({ total: total + draft + pending, active, draft, pending });
    }
    if (query.view === "jobs") {
      let jobs = client.from("ingestion_jobs")
        .select("id,document_id,status,progress,error_message,extraction_issues,extraction_report,catalog_documents!inner(name,file_size,page_count,created_at,hints,catalogue_candidates(count))", { count: "exact" })
        .eq("vendor_id", vendor.id);
      if (query.jobId) jobs = jobs.eq("id", query.jobId);
      const response = await jobs.order("created_at", { ascending: false }).order("id")
        .range(query.offset, query.offset + pageSize - 1);
      return ok({ jobs: checked(response), count: response.count });
    }
    let candidates = client.from("catalogue_candidates")
      .select("id,document_id,source_page,original,fields,preview_path,image_path,asset_metadata,status,decision,updated_at,reviewed_at,catalog_documents!inner(name,file_path,page_count)", { count: "exact" })
      .eq("vendor_id", vendor.id).eq("status", query.status === "ready" ? "pending_review" : query.status);
    if (query.status === "ready") candidates = candidates.not("reviewed_at", "is", null);
    if (query.status === "pending_review") candidates = candidates.is("reviewed_at", null);
    if (query.category === "uncategorized") candidates = candidates.is("fields->>category", null);
    else if (query.category) candidates = candidates.eq("fields->>category", query.category);
    if (query.search) {
      const term = query.search.replace(/[\\%_*]/g, char => "\\" + char).replace(/"/g, '\\"');
      candidates = candidates.or(['fields->>name', 'fields->>sku'].map(column => column + '.ilike."%' + term + '%"').join(","));
    }
    if (query.document) candidates = candidates.eq("document_id", query.document);
    if (query.status !== "rejected") candidates = candidates.order("original->>reviewPriority", { nullsFirst: true });
    const response = await candidates.order("source_page").order("source_index").order("id").range(query.offset, query.offset + pageSize - 1);
    const rows = checked(response) ?? [];
    if (!rows.length) return ok({ candidates: [], count: response.count ?? 0 });
    const documents = rows.map(candidate => candidate.catalog_documents as unknown as { name: string; file_path: string; page_count: number | null });
    const [sourceUrls, imageUrls, duplicatesResult] = await Promise.all([
      signStorageObjects(client, "catalogue-sources", vendor.id, [
        ...documents.map(document => document.file_path),
        ...rows.flatMap(row => row.preview_path ? [row.preview_path] : []),
      ]),
      signStorageObjects(client, "product-images", vendor.id, rows.flatMap(row => [
        row.image_path, row.asset_metadata.thumbnail,
        ...(row.asset_metadata.additionalImages ?? []).map((image: { path: string }) => image.path),
        ...candidateImageOptions(row.original).map(source => source.image),
      ].filter((path): path is string => typeof path === "string"))),
      client.rpc("catalogue_review_conflicts", { tenant: vendor.id, candidate_ids: rows.map(row => row.id) }),
    ]);
    const duplicates = checked(duplicatesResult) as { candidate_id: string; name: string; sku: string; reason: string; product_id: string | null }[];
    return ok({ count: response.count, candidates: rows.map((candidate, index) => {
      const { preview_path, image_path, ...record } = candidate;
      const { catalog_documents, asset_metadata, ...fields } = record;
      const { additionalImages = [], thumbnail, ...assetMetadata } = asset_metadata;
      const document = documents[index];
      const signImage = ({ image, ...source }: { image?: string | null; page: number }) =>
        ({ ...source, imageUrl: image ? imageUrls.get(image) ?? null : null });
      const original = { ...fields.original, sources: fields.original.sources?.map(signImage),
        imageOptions: candidateImageOptions(fields.original).map(signImage) };
      return { ...fields, original, thumbnailUrl: image_path && thumbnail ? imageUrls.get(thumbnail) ?? null : null, asset_metadata: assetMetadata,
        additionalImageUrls: additionalImages.flatMap(({ path }: { path: string }) => {
          const url = imageUrls.get(path);
          return url ? [url] : [];
        }), pageCount: document.page_count, ready: fields.reviewed_at === fields.updated_at, documentName: (catalog_documents as unknown as { name: string }).name, originalUrl: sourceUrls.get(document.file_path) ?? null,
        previewUrl: sourceUrls.get(preview_path) ?? null, imageUrl: imageUrls.get(image_path) ?? null,
        duplicates: duplicates.filter(item => item.candidate_id === candidate.id) };
    }) });
  } catch (error) {
    return parseRouteError(error);
  }
}

async function readUpload(request: Request, limit: number) {
  const maximum = limit + 64 * 1024;
  if (Number(request.headers.get("content-length")) > maximum) {
    throw new VendorAccessError("The upload exceeds the file size limit.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new VendorAccessError("Choose a file to upload.", 422);
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > maximum) {
      await reader.cancel();
      throw new VendorAccessError("The upload exceeds the file size limit.", 413);
    }
    chunks.push(next.value);
  }
  try {
    return await new Response(Buffer.concat(chunks, length), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new VendorAccessError("The upload is incomplete or invalid.", 422);
  }
}

async function upload(context: VendorContext, request: Request) {
  const { client, vendor } = context;
  const form = await readUpload(request, maxPdfBytes);
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Choose a PDF file.", 422);
  const error = pdfError(file);
  if (error) return fail(error, 422);
  if (await file.slice(0, 5).text() !== "%PDF-") return fail("The uploaded file is not a PDF.", 422);
  const hints = hintsSchema.parse(Object.fromEntries(form));
  const id = crypto.randomUUID();
  const object = vendor.id + "/" + id + "/original.pdf";
  checked(await client.storage.from("catalogue-sources").upload(object, file, { contentType: "application/pdf" }));
  const queued = await client.rpc("catalogue_enqueue", {
    tenant: vendor.id, document: id, filename: file.name.slice(0, 255), object_path: object, size_bytes: file.size, options: hints,
  });
  if (queued.error) {
    // A transport error can follow a committed enqueue. Keep the object unless absence is confirmed.
    const lookup = await client.from("catalog_documents").select("id").eq("vendor_id", vendor.id).eq("id", id).maybeSingle();
    if (!lookup.error && !lookup.data) await client.storage.from("catalogue-sources").remove([object]);
  }
  return ok({ jobId: checked(queued) }, { status: 201 });
}

async function replaceImage({ client, vendor }: VendorContext, request: Request) {
  const limit = 5 * 1024 * 1024;
  const form = await readUpload(request, limit);
  const id = uuid.parse(form.get("id"));
  const version = z.string().parse(form.get("version"));
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > limit) return fail("Choose a JPEG, PNG or WebP image up to 5 MB.", 422);
  const bytes = Buffer.from(await file.slice(0, 12).arrayBuffer());
  const format = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "jpeg"
    : bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "png"
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "webp" : null;
  if (!format) return fail("Choose a JPEG, PNG or WebP image.", 422);
  const candidate = checked(await client.from("catalogue_candidates").select("document_id")
    .eq("vendor_id", vendor.id).eq("id", id).eq("updated_at", version).in("status", ["draft", "pending_review"]).maybeSingle());
  if (!candidate) return fail("This review changed. Reopen it and try again.", 409);
  const path = [vendor.id, candidate.document_id, id, crypto.randomUUID() + "." + format].join("/");
  checked(await client.storage.from("product-images").upload(path, file, { contentType: "image/" + format }));
  const update = await client.from("catalogue_candidates").update({
    image_path: path, asset_metadata: { format, textureStatus: "unprepared", origin: "staff_upload" },
    reviewed_at: null, updated_at: new Date().toISOString(),
  }).eq("vendor_id", vendor.id).eq("id", id).eq("updated_at", version).in("status", ["draft", "pending_review"]).select("updated_at").maybeSingle();
  if (!update.error && !update.data) await client.storage.from("product-images").remove([path]);
  return checked(update) ? ok(update.data) : fail("This review changed. Reopen it and try again.", 409);
}

export async function POST(request: Request) {
  try {
    const context = await requireVendor();
    const { client, vendor } = context;
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      return await (new URL(request.url).searchParams.get("upload") === "image" ? replaceImage(context, request) : upload(context, request));
    }
    const action = actionSchema.parse(await request.json());
    if (action.action === "deleteImport") {
      const paths = checked(await client.rpc("catalogue_delete_import", { tenant: vendor.id, job: action.id })) as string[] | null;
      if (!paths) return fail("This import is unavailable or still running.", 409);
      const ownedPaths = paths.filter(path => path.startsWith(`${vendor.id}/`));
      let cleanupPending = false;
      for (let index = 0; index < ownedPaths.length; index += 100) {
        const { error } = await client.storage.from("catalogue-sources").remove(ownedPaths.slice(index, index + 100));
        if (error) cleanupPending = true;
      }
      return ok({ cleanupPending });
    }
    if (action.action === "retry") {
      const current = checked(await client.from("ingestion_jobs").select("status,document_id")
        .eq("vendor_id", vendor.id).eq("id", action.id).in("status", ["failed", "completed"]).maybeSingle());
      const retryError = "Only failed imports or imports with zero products can be retried.";
      if (!current) return fail(retryError, 409);
      if (current.status === "completed") {
        const candidates = await client.from("catalogue_candidates").select("id", { head: true, count: "exact" })
          .eq("vendor_id", vendor.id).eq("document_id", current.document_id);
        checked(candidates);
        if (candidates.count !== 0) return fail(retryError, 409);
      }
      const job = checked(await client.from("ingestion_jobs").update({
        status: "queued", progress: 0, error_message: null, extraction_report: null, extraction_issues: [], completed_at: null, started_at: null,
      }).eq("vendor_id", vendor.id).eq("id", action.id).eq("status", current.status).select("id").maybeSingle());
      return job ? ok(true) : fail(retryError, 409);
    }
    if (action.action === "sourceImage") {
      const query = () => client.from("catalogue_candidates");
      const editable = { id: action.id, vendor_id: vendor.id, updated_at: action.version };
      const row = checked(await query().select("document_id,original").match(editable)
        .in("status", ["draft", "pending_review"]).maybeSingle());
      const options = row ? candidateImageOptions(row.original) : [];
      const sources = [...new Set(action.sourceIndexes)].map(index => options[index]);
      if (!row || sources.some(source => typeof source?.image !== "string" ||
        !source.image.startsWith(`${vendor.id}/${row.document_id}/`))) {
        return fail("The selected image is unavailable. Reopen the review and try again.", 409);
      }
      const saved = checked(await query().update({
        image_path: sources[0]?.image, asset_metadata: { textureStatus: "unprepared", origin: "staff_selection",
          sourcePage: sources[0]?.page, additionalImages: sources.slice(1).map(source => ({ path: source?.image, page: source?.page })) },
        reviewed_at: null, updated_at: new Date().toISOString(),
      }).match(editable).in("status", ["draft", "pending_review"]).select("updated_at").maybeSingle());
      return saved ? ok(saved) : fail("This review changed. Reopen it and try again.", 409);
    }
    if (action.action === "save") {
      const now = new Date().toISOString();
      const category = canonicalCategory(action.fields.category);
      if (action.fields.category && !category) {
        const existing = checked(await client.from("categories").select("id").eq("vendor_id", vendor.id)
          .is("parent_id", null).eq("name", action.fields.category).limit(1).maybeSingle());
        if (!existing) return fail("Choose a catalogue category or leave it uncategorized.", 422);
      }
      const fields = { ...action.fields, category: category ?? action.fields.category };
      if (action.reviewed && !fields.name) return fail("Enter a product name before confirming review.", 422);
      const candidate = checked(await client.from("catalogue_candidates").update({
        fields, status: action.draft ? "draft" : "pending_review", updated_at: now,
        reviewed_at: action.reviewed && !action.draft ? now : null,
        ...(action.removeImage ? { image_path: null, asset_metadata: {} } : {}),
      }).eq("vendor_id", vendor.id).eq("id", action.id).eq("updated_at", action.version)
        .in("status", ["draft", "pending_review"]).select("updated_at").maybeSingle());
      return candidate ? ok(candidate) : fail("This review changed. Reopen it and try again.", 409);
    }
    if (action.action === "merge" || action.action === "split" || action.action === "ignore") {
      const revised = checked(await client.rpc("catalogue_revise", {
        tenant: vendor.id, target: action.id, version: action.version, operation: action.action,
        others: action.action === "merge" ? action.others : [],
        correction: action.action === "ignore" ? {} : action.fields,
        second: action.action === "split" ? action.second : {},
      }));
      return revised ? ok(true) : fail("The selected reviews changed or are from different PDFs. Reopen the reviews and try again.", 409);
    }
    if (action.action === "batchCategory") {
      const category = canonicalCategory(action.category);
      if (action.category && !category) return fail("Choose a catalogue category.", 422);
      return ok(checked(await client.rpc("catalogue_batch_category", { tenant: vendor.id, candidates: action.ids, category })));
    }
    if (action.action === "approve") {
      if ((action.version || action.target) && action.ids.length !== 1 || action.target && !action.version) {
        return fail("A single reviewed candidate is required.", 422);
      }
      const result = await client.rpc("catalogue_publish_review", {
        tenant: vendor.id, candidates: action.ids, version: action.version ?? null, target: action.target ?? null,
      });
      if (result.error?.code === "23505") return fail("A product or candidate already uses this SKU. Correct the SKU or resolve the conflict.", 409);
      const published = checked(result);
      return published?.approved ? ok(published) : fail("No eligible reviews were found. Confirm the product details and resolve SKU conflicts.", 409);
    }
    if ("ids" in action) {
      const result = await client.rpc("catalogue_decide", { tenant: vendor.id, candidates: action.ids, action: action.action });
      if (result.error?.code === "23505") return fail("A product already uses this SKU. Edit the SKU or mark the candidate as a duplicate.", 409);
      if (result.error?.message === "Enter a name before approving a product") return fail(result.error.message, 422);
      return checked(result) ? ok(result.data) : fail("No eligible reviews were found.", 409);
    }
    const product = checked(await client.from("products").update({ status: action.action === "archive" ? "archived" : "active" })
      .eq("vendor_id", vendor.id).eq("id", action.id).select("id").maybeSingle());
    return product ? ok(true) : fail("Product not found.", 404);
  } catch (error) {
    return parseRouteError(error);
  }
}
