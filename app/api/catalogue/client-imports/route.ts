import { createHash } from "node:crypto";
import { requireVendor } from "@/lib/supabase/auth";
import { fail, ok, parseRouteError } from "@/lib/api";
import { checked } from "@/lib/catalogue/service";
import { readPdfUpload } from "@/lib/catalogue/read-upload";
import { hintsSchema, pdfError } from "@/lib/catalogue/model.mjs";
import { version } from "@/lib/catalogue/client/version";

export async function POST(request: Request) {
  try {
    if (process.env.NEXT_PUBLIC_CATALOGUE_BROWSER !== "1") return fail("Browser imports are disabled.", 404);
    const context = await requireVendor();
    const { client, vendor } = context;
    const form = await readPdfUpload(request, context);
    const file = form.get("file");
    if (!(file instanceof File) || pdfError(file) || (await file.slice(0, 5).text()) !== "%PDF-")
      return fail("Choose a valid PDF up to 20 MB.", 422);
    const hints = hintsSchema.parse(Object.fromEntries(form));
    const hash = createHash("sha256")
      .update(version)
      .update(vendor.id)
      .update(new Uint8Array(await file.arrayBuffer()))
      .digest("hex");
    const existing = checked(
      await client
        .from("catalog_documents")
        .select("id,ingestion_jobs(id)")
        .eq("vendor_id", vendor.id)
        .eq("browser_key", hash)
        .maybeSingle(),
    );
    if (existing) return ok({ id: existing.id, hash, jobId: [existing.ingestion_jobs].flat()[0]?.id });
    const id = crypto.randomUUID(),
      path = vendor.id + "/" + id + "/original.pdf";
    const bucket = client.storage.from("catalogue-sources");
    checked(await bucket.upload(path, file, { contentType: "application/pdf" }));
    const saved = await client
      .from("catalog_documents")
      .insert({
        id,
        vendor_id: vendor.id,
        browser_key: hash,
        file_path: path,
        file_size: file.size,
        name: file.name.slice(0, 255),
        hints,
      });
    if (saved.error) {
      if (saved.error.code === "23505") await bucket.remove([path]);
      return fail("Could not initialize browser import. Please retry.", 409);
    }
    return ok({ id, hash });
  } catch (e) {
    return parseRouteError(e);
  }
}
