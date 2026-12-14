#!/usr/bin/env node
// Runs the PRODUCTION extractor (scripts/catalogue-extractor.mjs) on one PDF from ./samples/.
// Run from the repository root:
//   node docs/import-audit/harness/run-extractor.mjs samples/example.pdf [--hints hints.json] [--overwrite]
//
// Outputs (never deleted by this script) in docs/import-audit/runs/<pdf-name>/:
//   result.json, review.html, previews/page-N.jpg, images/page-N-asset-I.<ext>
//
// It does not connect to Supabase, does not read .env files and calls no remote service.
// Poppler is required; scanned pages also need Tesseract with English data.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { renderReview } from "./review-html.mjs";

const execute = promisify(execFile);
const fail = message => { console.error(message); process.exit(1); };

// ---- arguments --------------------------------------------------------------
const args = process.argv.slice(2);
const flag = name => { const at = args.indexOf(name); if (at < 0) return null; const [, value] = args.splice(at, 2); return value ?? fail(`${name} needs a value.`); };
const overwrite = args.includes("--overwrite") && (args.splice(args.indexOf("--overwrite"), 1), true);
const debugLayout = args.includes("--debug-layout") && (args.splice(args.indexOf("--debug-layout"), 1), true);
const hintsFile = flag("--hints");
const engineArg = flag("--engine");
const outRootArg = flag("--out-root");
if (engineArg && !["geometry", "legacy"].includes(engineArg)) fail("--engine must be geometry or legacy.");
const runsRoot = resolve(outRootArg ?? "docs/import-audit/runs");
const [inputArg, ...extra] = args;
if (!inputArg || extra.length) fail("Usage: node docs/import-audit/harness/run-extractor.mjs samples/<file>.pdf [--hints hints.json] [--overwrite]");

// ---- input must live inside ./samples/ (symlinks resolved) -------------------
const samplesReal = await realpath(resolve("samples")).catch(() => fail("./samples/ does not exist. Create it and add owner-approved PDFs."));
const pdfReal = await realpath(resolve(inputArg)).catch(() => fail(`Cannot read ${inputArg}.`));
const rel = relative(samplesReal, pdfReal);
if (!rel || rel.startsWith("..") || isAbsolute(rel)) fail("Input must be inside ./samples/.");
if (!/\.pdf$/i.test(rel)) fail("Input must be a .pdf file.");
const runName = rel.replace(/\.pdf$/i, "").split(sep).join("__").replace(/[^A-Za-z0-9._-]/g, "_");
const runDir = join(runsRoot, runName);
if (!overwrite && await access(join(runDir, "result.json")).then(() => true, () => false)) {
  fail(`${relative(process.cwd(), runDir)}/result.json already exists. Re-run with --overwrite to replace the files this script writes (nothing else is deleted).`);
}
await mkdir(join(runDir, "images"), { recursive: true });
await mkdir(join(runDir, "previews"), { recursive: true });

// ---- production modules ------------------------------------------------------
const { extractPdf, confidenceThresholds } = await import(pathToFileURL(resolve("scripts/catalogue-extractor.mjs")).href);
const { hintsSchema } = await import(pathToFileURL(resolve("lib/catalogue/model.mjs")).href);

// Hints: parsed with the SAME schema the upload route uses, so values are trimmed, capped at 500
// characters and empty strings become null exactly as in production.
//   Upload route:  app/api/catalogue/route.ts:177   const hints = hintsSchema.parse(Object.fromEntries(form));
//   Stored as:     route.ts:182 (options: hints) -> supabase/migrations/20261130090000_catalogue_digitisation.sql:94-99
//                  (catalogue_enqueue inserts options into catalog_documents.hints)
//   Passed on by:  scripts/catalogue-worker.mjs:51 (selects hints) and :61 (extractPdf(input, work, document.hints, ...))
// Real keys are brand, category, catalogueName, collection (lib/catalogue/model.mjs:30-32).
// The upload form sends strings, so a hints file should contain strings.
let rawHints = {};
if (hintsFile) {
  rawHints = JSON.parse(await readFile(resolve(hintsFile), "utf8"));
  if (!rawHints || typeof rawHints !== "object" || Array.isArray(rawHints)) fail("The hints file must be a JSON object.");
  const allowed = Object.keys(hintsSchema.shape);
  const unknown = Object.keys(rawHints).filter(key => !allowed.includes(key));
  if (unknown.length) console.error(`WARNING: ignoring unknown hint keys ${unknown.join(", ")}. The upload route only accepts: ${allowed.join(", ")}.`);
}
const hints = hintsSchema.parse(Object.fromEntries(Object.entries(rawHints).map(([key, value]) => [key, value == null ? "" : String(value)])));

// ---- helpers ----------------------------------------------------------------
let sharp = null;
try { sharp = (await import("sharp")).default; } catch { console.error("NOTE: sharp is not installed; image width/height/format will be null."); }
const toolLine = async (binary, argv) => {
  try { const { stdout, stderr } = await execute(binary, argv, { timeout: 10_000 }); return (stdout + stderr).split("\n")[0].trim() || null; }
  catch (error) { return (String(error.stdout ?? "") + String(error.stderr ?? "")).split("\n")[0].trim() || null; }
};

const pdfBytes = await readFile(pdfReal);
const assets = [];
const persist = async (kind, name, bytes, contentType) => {
  const safe = basename(name);
  const folder = kind === "source" ? "previews" : "images";
  await writeFile(join(runDir, folder, safe), bytes);
  const metadata = kind === "image" && sharp ? await sharp(bytes).metadata().catch(() => ({})) : {};
  assets.push({ kind, name: safe, ref: `${kind}/${safe}`, bytes: bytes.length, contentType,
    ...(metadata.width ? { width: metadata.width, height: metadata.height, format: metadata.format } : {}),
    ...(kind === "image" ? { sha256: createHash("sha256").update(bytes).digest("hex") } : {}) });
  return `${kind}/${safe}`;
};

// ---- run ---------------------------------------------------------------------
const work = await mkdtemp(join(tmpdir(), "vizora-import-audit-"));
const started = Date.now();
const pageTimings = [];
const layoutDebug = [];
const base = {
  schemaVersion: 2, input: rel.split(sep).join("/"), generatedAt: new Date().toISOString(),
  pdf: { sha256: createHash("sha256").update(pdfBytes).digest("hex"), bytes: pdfBytes.length },
  hints, thresholds: confidenceThresholds(), externalServices: [],
  environment: { node: process.version, platform: process.platform, poppler: await toolLine("pdftotext", ["-v"]), tesseract: await toolLine("tesseract", ["--version"]) },
  differencesFromProduction: [
    "Storage is the local run folder instead of Supabase buckets.",
    "No checkpoint resume (savePage is not passed), so every run starts from page 1.",
    "Candidates are the extractor's output; the DB-side review RPCs (catalogue_finish_review, publish) are not run.",
  ],
};
try {
  const extraction = await extractPdf(pdfReal, work, hints, persist,
    async percent => console.error(`progress ${percent}%`),
    { onIssue: () => {}, deadline: Date.now() + 30 * 60_000, engine: engineArg ?? "legacy", onPageTiming: timing => pageTimings.push(timing),
      onLayoutDebug: debugLayout ? info => layoutDebug.push(info) : undefined }); // deadline mirrors catalogue-worker.mjs:70

  // Per-page text-layer size, using the same page split and alphanumeric rule as the extractor
  // (scripts/catalogue-extractor.mjs: pageTexts = text.split("\f"); OCR only when the page has < 25 letters/digits).
  // The extractor does not log which path it took for pages with no candidates, so for those pages
  // "ocrAttempted" is DERIVED from the character count, not observed.
  const { stdout: fullText } = await execute("pdftotext", ["-layout", pdfReal, "-"], { maxBuffer: 256 * 1024 * 1024, timeout: 120_000 }).catch(() => ({ stdout: "" }));
  const pageTexts = fullText.split("\f");
  const pageSummaries = Array.from({ length: extraction.pages }, (_, index) => {
    const page = index + 1;
    const here = extraction.candidates.filter(candidate => candidate.page === page);
    const chars = (pageTexts[index] ?? "").replace(/[^\p{L}\p{N}]/gu, "").length;
    const methods = [...new Set(here.map(candidate => candidate.original?.method).filter(Boolean))];
    return { page, method: methods.length ? methods.join("+") : "none", textLayerAlnumChars: chars,
      pageType: extraction.pageTypes?.[page]?.type ?? null,
      ocrAttempted: methods.length ? methods.includes("local-ocr") : chars < 25, ocrAttemptedIsDerived: !methods.length,
      candidates: here.length, issues: extraction.issues.filter(issue => issue.page === page) };
  });
  const previews = Object.fromEntries(Object.entries(extraction.previews).map(([page, ref]) => [page, basename(ref)]));
  const result = { ...base, engine: engineArg ?? "legacy", pages: extraction.pages, durationMs: Date.now() - started, pageTimings, previews, pageSummaries,
    products: extraction.candidates, assets, issues: extraction.issues,
    metrics: { apiCalls: 0, tokens: null, cost: 0, costBasis: "No remote model API is called by the extractor." } };
  await writeFile(join(runDir, "result.json"), JSON.stringify(result, null, 2) + "\n");
  if (debugLayout) await writeFile(join(runDir, "debug-layout.json"), JSON.stringify(layoutDebug, null, 2) + "\n");
  await writeFile(join(runDir, "review.html"), renderReview(result));
  console.log(JSON.stringify({ runDir: relative(process.cwd(), runDir), pages: result.pages, products: result.products.length,
    images: assets.filter(asset => asset.kind === "image").length, previews: Object.keys(previews).length,
    issues: result.issues.length, durationMs: result.durationMs }));
} catch (error) {
  // A failed extraction is data too: keep it next to any partial files.
  await writeFile(join(runDir, "result.json"), JSON.stringify({ ...base, pages: null, failed: true, error: error.message,
    durationMs: Date.now() - started, products: [], assets, issues: [] }, null, 2) + "\n");
  console.error("Extraction failed:", error.message);
  process.exitCode = 1;
} finally {
  await rm(work, { recursive: true, force: true }); // extractor scratch directory only; run outputs are kept
}
