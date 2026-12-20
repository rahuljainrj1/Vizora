import { readManifest } from "@/lib/catalogue/read-upload";
import { z } from "zod";
import { requireVendor } from "@/lib/supabase/auth";
import { fail, ok, parseRouteError } from "@/lib/api";
import { checked } from "@/lib/catalogue/service";
import { fieldsSchema } from "@/lib/catalogue/model.mjs";
import { evaluate } from "@/lib/catalogue/client/confidence";
import { version } from "@/lib/catalogue/client/version";

const point = z.int().min(0).max(1000);
const box = z.tuple([point, point, point, point]).refine(([x, y, r, b]) => r > x && b > y);
const page = z.int().min(1).max(300);
const messages = z.array(z.string().max(500)).max(160);
const file = z.object({ size: z.int().min(1).max(4_194_304), hash: z.string().regex(/^[a-f0-9]{64}$/) });
const batch = z.object({
  page,
  issues: messages,
  preview: file.optional(),
  records: z
    .array(
      z
        .object({
          page,
          box,
          photo: box.optional(),
          secondary: box.optional(),
          texture: z.boolean().optional(),
          fields: fieldsSchema,
          method: z.enum([
            "grid",
            "tile-panel",
            "side",
            "swatch",
            "option",
            "configuration",
            "component",
            "technical",
            "scan",
            "scan-card",
            "scan-swatch",
            "table",
          ]),
          evidence: z.string().max(16000),
          warnings: messages,
          verified: z.boolean().optional(),
          parent: z.string().max(200).optional(),
          options: z
            .array(
              z.object({
                label: z.string().max(500),
                price: z.string().regex(/^\d+(\.\d+)?$/),
                currency: z.string().length(3),
                pricingUnit: z.string().max(40).optional(),
              }),
            )
            .max(100),
          files: z.array(file).max(2),
        })
        .partial({ options: true }),
    )
    .max(150),
});
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (process.env.NEXT_PUBLIC_CATALOGUE_BROWSER !== "1") return fail("Browser imports are disabled.", 404);
    const { client, vendor } = await requireVendor();
    const doc = z.uuid().parse((await params).id);
    const input = batch.parse(await readManifest(request, 3_000_000));
    if (
      input.records.some(
        (r) =>
          r.page !== input.page ||
          r.files.length !== Number(!!r.photo) + Number(!!r.secondary) + Number(!!r.texture) ||
          (r.texture && (!r.photo || !["option","swatch","grid","tile-panel"].includes(r.method))) ||
          (!r.photo && !!r.secondary),
      )
    )
      return fail("Inconsistent page assets.", 422);
    const document = checked(
      await client
        .from("catalog_documents")
        .select("id,hints")
        .eq("vendor_id", vendor.id)
        .eq("id", doc)
        .not("browser_key", "is", null)
        .is("page_count", null)
        .maybeSingle(),
    );
    if (!document) return fail("Import unavailable.", 404);
    const assets: { bucket: string; path: string; size: number }[] = [];
    function asset(f: z.infer<typeof file>, name: string, bucket = "product-images") {
      const path = vendor.id + "/" + doc + "/browser/" + input.page + "/" + name + "-" + f.hash + ".jpg";
      assets.push({ path, bucket, size: f.size });
      return path;
    }
    const preview = input.preview ? asset(input.preview, "preview", "catalogue-sources") : null;
    const entries = input.records.map(({ files, ...record }, ordinal) => {
      const images = files.map((f, i) => asset(f, ordinal + "-" + i));
      for (const field of ["category", "brand", "collection"] as const)
        if (!record.fields[field] && document.hints?.[field]) record.fields[field] = document.hints[field];
      const verified = record.verified && !!preview;
      const { fields, eligible, score, scores, warnings } = evaluate({ ...record, verified });
      const fieldEvidence = Object.fromEntries(
        Object.entries(fields)
          .filter(([, v]) => v)
          .map(([k, v]) => [k, { page: input.page, text: String(v), source: record.method, score: score / 100 }]),
      );
      const image = images[0] ?? null;
      return {
        page: input.page,
        ordinal,
        preview,
        image,
        fields,
        eligible,
        original: {
          ...record,
          fields,
          engine: version,
          score,
          scores,
          warnings,
          fieldEvidence,
          confidence: eligible ? "high" : "low",
          sources: [
            {
              page: input.page,
              ordinal,
              box: record.box,
              method: record.method,
              evidence: record.evidence,
              image,
            },
          ],
          imageOptions: images.map((image) => ({ page: input.page, image })),
        },
        asset: {
          origin: "browser_crop",
          repeatPath: record.texture && eligible ? images[1] : undefined,
          textureStatus: "unprepared",
          associationConfidence: eligible ? "high" : "low",
          additionalImages: images.slice(1).map((path) => ({ path, page: input.page })),
        },
      };
    });
    checked(
      await client
        .from("catalogue_browser_pages")
        .upsert(
          {
            vendor_id: vendor.id,
            document_id: doc,
            page: input.page,
            entries,
            preview,
            issues: input.issues,
            assets,
          },
          { onConflict: "document_id,page" },
        ),
    );
    const urls: (string | null)[] = [];
    for (let i = 0; i < assets.length; i += 6) {
      urls.push(
        ...(await Promise.all(
          assets.slice(i, i + 6).map(async (a) => {
            const bucket = client.storage.from(a.bucket);
            const signed = await bucket.createSignedUploadUrl(a.path);
            if (signed.error && checked(await bucket.exists(a.path))) return null;
            return checked(signed)!.signedUrl;
          }),
        )),
      );
    }
    return ok({ urls });
  } catch (e) {
    return parseRouteError(e);
  }
}
