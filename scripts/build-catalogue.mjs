import { build } from "esbuild";
import { cp, mkdir } from "node:fs/promises";

const dir = "public/catalogue-engine";
await mkdir(dir, { recursive: true });
for (const file of [
  ...["transformers.min.js", "ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"].map(
    (f) => "@huggingface/transformers/dist/" + f,
  ),
  "pdfjs-dist/wasm",
  "pdfjs-dist/standard_fonts",
  "pdfjs-dist/cmaps",
  "tesseract.js/dist/worker.min.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  ...["", "-simd"].map((s) => "tesseract.js-core/tesseract-core" + s + "-lstm.wasm.js"),
])
  await cp("node_modules/" + file, dir + "/" + file.split("/").pop(), { recursive: true });
await build({
  entryPoints: ["lib/catalogue/client/extraction.worker.ts"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  outfile: dir + "/extract.js",
  legalComments: "external",
});
