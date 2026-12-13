#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const inputArg = process.argv[2];
if (!inputArg) throw new Error("Usage: node docs/import-audit/harness/run-extractor.mjs <pdf-in-samples> [hints.json]");
const samples = resolve("samples");
const pdf = resolve(inputArg);
const rel = relative(samples, pdf);
if (rel.startsWith("..") || rel === "" || rel.startsWith("../")) throw new Error("Input must be inside ./samples/.");
const hintsArg = process.argv[3];
const hintsPath = hintsArg && resolve(hintsArg);
const hints = hintsPath ? JSON.parse(await readFile(hintsPath, "utf8")) : {};
const allowedHints = ["brand", "category", "catalogueName", "collection"];
for (const key of Object.keys(hints)) if (!allowedHints.includes(key)) throw new Error(`Unsupported hint: ${key}`);
for (const key of allowedHints) if (hints[key] !== undefined && hints[key] !== null && typeof hints[key] !== "string") throw new Error(`Hint ${key} must be a string or null.`);

const runName = basename(pdf, ".pdf").replace(/[^\p{L}\p{N}._-]+/gu, "_");
const runDir = resolve("docs/import-audit/runs", runName);
const imageDir = join(runDir, "images");
const previewDir = join(runDir, "previews");
await mkdir(imageDir, { recursive: true });
await mkdir(previewDir, { recursive: true });
const { extractPdf } = await import(pathToFileURL(resolve("scripts/catalogue-extractor.mjs")).href);
const started = Date.now();
const work = await mkdtemp(join(tmpdir(), "vizora-import-audit-"));
const assets = [];
const pageInfo = new Map();
try {
  const extraction = await extractPdf(pdf, work, hints, async (kind, name, bytes, contentType) => {
    const targetDir = kind === "image" ? imageDir : previewDir;
    const target = join(targetDir, name);
    await writeFile(target, bytes);
    const metadata = kind === "image" ? await sharp(bytes).metadata() : {};
    const asset = { kind, name, ref: kind === "image" ? `images/${name}` : `previews/${name}`,
      bytes: bytes.length, contentType, absolutePath: target,
      ...(metadata.width ? { width: metadata.width, height: metadata.height, format: metadata.format } : {}),
      ...(kind === "image" ? { sha256: createHash("sha256").update(bytes).digest("hex") } : {}) };
    assets.push(asset);
    if (kind === "source" && /^page-(\d+)\.jpg$/.test(name)) {
      const page = Number(RegExp.$1);
      pageInfo.set(page, { ...(pageInfo.get(page) ?? {}), preview: asset.ref });
    }
    return asset.ref;
  }, async () => {}, { onIssue: issue => {
    const page = Number(issue.page);
    const entry = pageInfo.get(page) ?? {};
    entry.issues ??= [];
    entry.issues.push(issue);
    pageInfo.set(page, entry);
  } });
  for (let page = 1; page <= extraction.pages; page++) {
    const entry = pageInfo.get(page) ?? {};
    const rows = extraction.candidates.filter(candidate => candidate.page === page || candidate.original?.sources?.some(source => source.page === page));
    entry.method = rows.some(row => row.original?.method === "local-ocr") ? "local-ocr" : rows.length ? rows[0].original?.method ?? "pdf-text" : "pdf-text-or-no-candidate";
    entry.candidateCount = rows.length;
    entry.issues ??= [];
    pageInfo.set(page, entry);
  }
  const products = extraction.candidates.map(candidate => ({ ...candidate }));
  const result = { input: rel, hints, pages: extraction.pages, durationMs: Date.now() - started,
    externalServices: [], products, assets, pageResults: [...pageInfo.entries()].map(([page, details]) => ({ page, ...details })),
    issues: extraction.issues,
    metrics: { apiCalls: 0, tokens: null, cost: 0, costBasis: "No remote model API is called by the extractor." } };
  await writeFile(join(runDir, "result.json"), JSON.stringify(result, null, 2) + "\n");
  await writeFile(join(runDir, "review.html"), renderReview(result));
  console.log(JSON.stringify({ output: runDir, pages: result.pages, products: products.length, assets: assets.length, durationMs: result.durationMs, issues: result.issues.length }));
} finally { await rm(work, { recursive: true, force: true }); }

function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function renderReview(result) {
  const byPage = new Map(result.pageResults.map(entry => [entry.page, entry]));
  const pages = Array.from({ length: result.pages }, (_, i) => i + 1).map(page => {
    const pageResult = byPage.get(page) ?? { method: "unknown", issues: [], candidateCount: 0 };
    const preview = pageResult.preview ? `<img class="preview" src="${escapeHtml(pageResult.preview)}" alt="Page ${page} preview">` : "<p>No page preview was saved.</p>";
    const candidates = result.products.filter(candidate => candidate.page === page).map(candidate => {
      const image = candidate.image ? `<img class="thumb" src="${escapeHtml(candidate.image)}" alt="Chosen image">` : "<p>No chosen image</p>";
      const options = candidate.original?.imageOptions ?? [];
      const optionMarkup = options.length ? `<div class="options">${options.map(option => `<figure><img class="thumb" src="${escapeHtml(option.image)}" alt="Alternative image"><figcaption>${escapeHtml(option.page)} · ${shortHash(result.assets.find(asset => asset.ref === option.image)?.sha256)}</figcaption></figure>`).join("")}</div>` : "<p>No alternative image options.</p>";
      const fields = Object.entries(candidate.fields ?? {}).map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join("");
      return `<article><h3>${escapeHtml(candidate.fields?.name ?? "Unnamed candidate")}</h3><p>Confidence: ${escapeHtml(candidate.original?.confidence ?? "unknown")}</p><p>Chosen image</p>${image}<p>Alternatives</p>${optionMarkup}<dl>${fields}</dl><details><summary>Evidence</summary><pre>${escapeHtml(candidate.original?.evidence)}</pre></details></article>`;
    }).join("") || "<p>No extracted candidates.</p>";
    const issues = pageResult.issues.length ? `<ul>${pageResult.issues.map(issue => `<li>${escapeHtml(issue.step)}: ${escapeHtml(issue.reason)}</li>`).join("")}</ul>` : "<p>No page issues.</p>";
    return `<section><h2>Page ${page} · ${escapeHtml(pageResult.method)} · ${pageResult.candidateCount} candidates</h2>${preview}<h3>Issues</h3>${issues}<div class="candidates">${candidates}</div></section>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Import review</title><style>body{font:16px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#222}section{border-top:2px solid #888;padding:1rem 0}img{max-width:100%;object-fit:contain}.preview{display:block;max-height:80vh;margin:1rem auto}.thumb{width:180px;height:130px;background:#eee}.candidates{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem}article{border:1px solid #bbb;border-radius:8px;padding:1rem}dl{display:grid;grid-template-columns:max-content 1fr;gap:.25rem .75rem}dd{margin:0;overflow-wrap:anywhere}.options{display:flex;flex-wrap:wrap}pre{white-space:pre-wrap}</style></head><body><h1>Import review: ${escapeHtml(result.input)}</h1><p>Static local report · no network requests · ${result.pages} pages · ${result.products.length} candidates</p>${pages}</body></html>`;
}
function shortHash(hash) { return hash ? hash.slice(0, 12) : "no hash"; }
