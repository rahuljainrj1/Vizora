import { createClient } from "@supabase/supabase-js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { extractPdf } from "./catalogue-extractor.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

function result({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function run(job) {
  let work;
  const objects = [];
  const update = async (values) => {
    const rows = result(await client.from("ingestion_jobs").update(values)
      .eq("id", job.id).eq("vendor_id", job.vendor_id).eq("lease", job.lease)
      .eq("status", "processing").select("id"));
    if (!rows.length) throw new Error("The processing lease expired.");
  };
  try {
    work = await mkdtemp(join(tmpdir(), "vizora-catalogue-"));
    const document = result(await client.from("catalog_documents").select("file_path,hints")
      .eq("vendor_id", job.vendor_id).eq("id", job.document_id).single());
    const pdf = result(await client.storage.from("catalogue-sources").download(document.file_path));
    const input = join(work, "input.pdf");
    await writeFile(input, Buffer.from(await pdf.arrayBuffer()));
    const extraction = await extractPdf(input, work, document.hints, async (kind, name, bytes, contentType) => {
      const bucket = kind === "source" ? "catalogue-sources" : "product-images";
      const path = [job.vendor_id, job.document_id, job.lease, name].join("/");
      result(await client.storage.from(bucket).upload(path, bytes, { contentType }));
      objects.push({ bucket, path });
      return path;
    }, progress => update({ progress, lease_until: new Date(Date.now() + 300_000).toISOString() }));
    if (!extraction.candidates.length) {
      throw new Error("No products found in this PDF. Try a catalogue with readable product names or specifications.");
    }
    const finished = result(await client.rpc("catalogue_finish", {
      job: job.id, token: job.lease, pages: extraction.pages, candidates: extraction.candidates,
    }));
    if (!finished) throw new Error("The processing lease expired.");
  } catch (error) {
    console.error("Catalogue job", job.id, error.message);
    const message = /^(?:Use an unlocked|Split this|Local OCR|The processing lease|No products found|This PDF is a printout)/.test(error.message)
      ? error.message : "Could not process this PDF. Check that it opens and retry.";
    try {
      await update({ status: "failed", error_message: message, completed_at: new Date().toISOString(), lease: null, lease_until: null });
      for (const bucket of ["catalogue-sources", "product-images"]) {
        const paths = objects.filter(object => object.bucket === bucket).map(object => object.path);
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
