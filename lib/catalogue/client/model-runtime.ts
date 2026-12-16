import type { ImageClassificationPipeline } from "@huggingface/transformers";
import { base } from "./pdf-reader";
type Runtime = typeof import("@huggingface/transformers");
let session: Promise<{ model: ImageClassificationPipeline; runtime: Runtime }> | undefined;
async function load() {
  const runtime: Runtime = await import(base + "transformers.min.js");
  runtime.env.allowRemoteModels = false;
  runtime.env.localModelPath = "/catalogue-models/";
  const wasm = runtime.env.backends.onnx.wasm;
  if (wasm) {
    wasm.wasmPaths = base;
    wasm.numThreads = 1;
  }
  const create = (device: "webgpu" | "wasm") =>
    runtime.pipeline("image-classification", "product-region", { device, dtype: "q8" });
  const model = "gpu" in navigator ? await create("webgpu").catch(() => create("wasm")) : await create("wasm");
  return { runtime, model };
}
// Optional locally hosted classifier. It can veto a crop, never invent fields.
export async function verifyImage(blob: Blob) {
  const { model, runtime } = await (session ??= load());
  const [result] = await model(await runtime.RawImage.fromBlob(blob), { top_k: 1 });
  return result &&
    "label" in result &&
    result.score > 0.9 &&
    ["logo", "drawing", "advertisement", "lifestyle"].includes(result.label)
    ? result.label
    : null;
}
