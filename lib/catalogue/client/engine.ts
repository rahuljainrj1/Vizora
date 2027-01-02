import { prepareUpload } from "./prepare-upload";
import { checkpoints, version } from "./checkpoint-store";
import type { PageResult } from "./types";

const endpoint = "/api/catalogue/client-imports";
async function post<T>(path: string, body: FormData | object, signal: AbortSignal): Promise<T> {
  const response = await fetch(endpoint + path, {
    method: "POST",
    signal,
    ...(body instanceof FormData
      ? { body }
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Unable to save the import.");
  return json.data;
}
async function describe(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return {
    size: blob.size,
    hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
  };
}
async function savePage(id: string, result: PageResult, signal: AbortSignal) {
  const { records, images, preview, page, issues } = result;
  const files = [...(preview ? [preview] : []), ...images.flat()];
  const manifest = {
    page,
    issues,
    preview: preview ? await describe(preview) : undefined,
    records: await Promise.all(
      records.map(async (r, i) => ({ ...r, files: await Promise.all(images[i].map(describe)) })),
    ),
  };
  const { urls } = await post<{ urls: (string | null)[] }>("/" + id + "/batches", manifest, signal);
  for (let i = 0; i < files.length; i += 4) {
    await Promise.all(
      files.slice(i, i + 4).map(async (blob, j) => {
        const url = urls[i + j];
        if (!url) return;
        const body = new FormData();
        body.append("cacheControl", "3600");
        body.append("", blob, "crop.jpg");
        const response = await fetch(url, { method: "PUT", body, signal });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          if (
            !["Duplicate", "ResourceAlreadyExists"].includes(error.error) &&
            Number(error.statusCode) !== 409
          )
            throw Error("Image upload failed on page " + page + ". Retry to resume.");
        }
      }),
    );
  }
}

export async function importCatalogue(
  form: FormData | { resume: string },
  signal: AbortSignal,
  progress: (percent: number, label: string) => void,
) {
  if (!("OffscreenCanvas" in window) || !window.Worker)
    throw Error("This browser does not support local extraction. Choose the server worker.");
  progress(0, form instanceof FormData ? "Saving source PDF" : "Opening saved PDF");
  const { id, hash, jobId, url } = await post<{ id: string; hash: string; jobId?: string; url?: string }>(
    "", form instanceof FormData ? await prepareUpload(form, signal) : form, signal);
  if (jobId) return jobId;
  let buffer: ArrayBuffer;
  if (form instanceof FormData) {
    buffer = await (form.get("file") as File).arrayBuffer();
  } else {
    if (!url) throw Error("The saved PDF is unavailable.");
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error("Could not download the saved PDF.");
    buffer = await response.arrayBuffer();
  }
  signal.throwIfAborted();
  const worker = new Worker("/catalogue-engine/extract.js?r=6&v=" + version, { type: "module" });
  const cache = checkpoints(hash);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const completion = await new Promise<{ total: number; duplicates: number }>((resolve, reject) => {
      const watch = () => {
        clearTimeout(timer);
        timer = setTimeout(() => reject(Error("Processing stalled. Select the same PDF to resume.")), 180000);
      };
      watch();
      signal.addEventListener(
        "abort",
        () => reject(Error("Import cancelled. Select the same PDF to resume.")),
        {
          once: true,
        },
      );
      worker.onerror = (e) => reject(Error(e.message || "Could not start the local PDF worker."));
      worker.onmessage = async ({ data }) => {
        try {
          watch();
          if (data.error) throw Error(data.error);
          if (data.stage) progress(data.percent, data.stage + " · " + data.page + "/" + data.total);
          if (data.result) {
            clearTimeout(timer);
            for (let attempt = 0; ; attempt++) {
              progress(
                data.last ? 98 : Math.round(55 + (43 * data.result.page) / data.total),
                (attempt ? "Retrying upload" : "Saving images") + " · " + data.result.page + "/" + data.total,
              );
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 60000);
              try {
                await savePage(id, data.result, AbortSignal.any([signal, controller.signal]));
                break;
              } catch (error) {
                controller.abort();
                signal.throwIfAborted();
                if (attempt >= 2)
                  throw Error(
                    "Could not save page " +
                      data.result.page +
                      ". " +
                      (error instanceof Error ? error.message : "Retry to resume."),
                  );
              } finally {
                clearTimeout(timeout);
              }
            }
            if (data.last && data.result.page === data.total)
              return resolve({ total: data.total, duplicates: data.duplicates });
            watch();
            worker.postMessage("next");
          }
          if (data.done) resolve({ total: data.total, duplicates: data.duplicates });
        } catch (e) {
          reject(e);
        }
      };
      worker.postMessage({ buffer, hash, model: process.env.NEXT_PUBLIC_CATALOGUE_MODEL === "1" }, [buffer]);
    });
    progress(99, "Checking saved products");
    const saved = await post<{ jobId: string }>("/" + id + "/complete", completion, signal);
    await cache.clear();
    return saved.jobId;
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
