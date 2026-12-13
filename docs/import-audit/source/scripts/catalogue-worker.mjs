import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { confidenceThresholds, extractPdf } from "./catalogue-extractor.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (input, init) => fetch(input, { ...init,
      signal: AbortSignal.any([AbortSignal.timeout(45_000), ...(init?.signal ? [init.signal] : [])]),
    }),
  },
});
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

function result({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function retryStorage(request) {
  for (let attempt = 0; ; attempt++) {
    const response = await request();
    const status = Number(response.error?.statusCode);
    if (!response.error || attempt === 2 || !(status >= 500 || status === 429 ||
      response.error.name === "StorageUnknownError")) return result(response);
    await delay(500 * (2 ** attempt));
  }
}

async function run(job) {
  let work;
  const objects = [];
  const update = async (values) => {
    const rows = result(await client.from("ingestion_jobs").update(values)
      .eq("id", job.id).eq("vendor_id", job.vendor_id).eq("lease", job.lease)
      .eq("status", "processing").gt("lease_until", new Date().toISOString()).select("id"));
    if (!rows.length) throw new Error("The processing lease expired.");
  };
  let issues = [];
  try {
    work = await mkdtemp(join(tmpdir(), "vizora-catalogue-"));
    const document = result(await client.from("catalog_documents").select("file_path,hints")
      .eq("vendor_id", job.vendor_id).eq("id", job.document_id).single());
    const pdf = await retryStorage(() => client.storage.from("catalogue-sources").download(document.file_path));
    const input = join(work, "input.pdf");
    const bytes = Buffer.from(await pdf.arrayBuffer());
    await writeFile(input, bytes);
    const signature = createHash("sha256").update(bytes)
      .update(JSON.stringify({ version: 3, hints: document.hints, thresholds: confidenceThresholds() })).digest("hex");
    const checkpoint = job.extraction_checkpoint;
    const checkpoints = checkpoint?.signature === signature ? checkpoint.pages : {};
    const extraction = await extractPdf(input, work, document.hints, async (kind, name, bytes, contentType) => {
      const bucket = kind === "source" ? "catalogue-sources" : "product-images";
      const path = [job.vendor_id, job.document_id, job.lease, name].join("/");
      objects.push({ bucket, path });
      await retryStorage(() => client.storage.from(bucket).upload(path, bytes, { contentType, upsert: true }));
      return path;
    }, progress => update({ progress, lease_until: new Date(Date.now() + 300_000).toISOString() }),
    {
      checkpoints,
      deadline: Date.now() + 30 * 60_000,
      onIssue: issue => console.warn("Catalogue extraction", job.id, issue),
      savePage: async (page, entries, percentage) => {
        const saved = result(await client.rpc("catalogue_checkpoint", {
          job: job.id, token: job.lease, signature, page, entries, percentage,
        }));
        if (!saved) throw new Error("The processing lease expired.");
      },
    });
    issues = extraction.issues.map(({ page, ordinal, step }) => ({ page, ordinal, step: step ?? "extraction" }));
    if (extraction.issues.length) {
      const pages = [...new Set(extraction.issues.map(issue => issue.page))];
      await update({ error_message: `Some extraction steps failed on pages ${pages.join(", ")}. Check those pages against the original PDF.` });
    }
    if (!extraction.candidates.length) {
      if (!issues.length) await update({ error_message: "No products found. Open the source to check that the catalogue contains readable product names or specifications." });
    }
    const finished = result(await client.rpc("catalogue_finish_review", {
      job: job.id, token: job.lease, pages: extraction.pages, candidates: extraction.candidates, previews: extraction.previews, issues,
    }));
    if (!finished) throw new Error("The processing lease expired.");
  } catch (error) {
    console.error("Catalogue job", job.id, error.message);
    const message = /^(?:Use an unlocked|Split this|Local OCR|Processing time limit|The processing lease|No products found|This PDF is a printout)/.test(error.message)
      ? error.message : "Could not process this PDF. Check that it opens and retry.";
    try {
      await update({ status: "failed", error_message: message, extraction_issues: issues, completed_at: new Date().toISOString(), lease: null, lease_until: null });
      const current = result(await client.from("ingestion_jobs").select("extraction_checkpoint")
        .eq("vendor_id", job.vendor_id).eq("id", job.id).single());
      const savedPaths = new Set(Object.values(current.extraction_checkpoint?.pages ?? {})
        .flatMap(entry => Array.isArray(entry) ? [] : [entry.preview, ...entry.candidates.flatMap(candidate =>
          [candidate.image, ...(candidate.original.sources ?? []).map(source => source.image),
            ...(candidate.original.imageOptions ?? []).map(source => source.image)])]));
      for (const bucket of ["catalogue-sources", "product-images"]) {
        const paths = objects.filter(object => object.bucket === bucket && !savedPaths.has(object.path)).map(object => object.path);
        for (let index = 0; index < paths.length; index += 100) {
          result(await client.storage.from(bucket).remove(paths.slice(index, index + 100)));
        }
      }
    } catch (failure) {
      console.error("Catalogue job state or cleanup", job.id, failure.message);
    }
  } finally {
    if (work) await rm(work, { recursive: true, force: true });
  }
}

async function consume() {
  while (!stopping) {
    try {
      const [job] = result(await client.rpc("catalogue_claim"));
      if (job) await run(job);
      else await delay(2000);
    } catch (error) {
      console.error("Catalogue worker", error.message);
      await delay(5000);
    }
  }
}

await Promise.all([consume(), consume()]);
