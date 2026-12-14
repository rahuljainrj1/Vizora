import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { settings } from "../lib/catalogue/vision/runtime.mjs";
import { extractVision } from "../lib/catalogue/vision/engine.mjs";
import { iou } from "../lib/catalogue/vision/media.mjs";
import { truth } from "../tests/fixtures/catalogue-truth.mjs";

const defaultPaths = ["samples/02_tile-catalogue_grid.pdf", "samples/05_decor-swatch-sheet.pdf",
  "tmp/pdfs/vizora-catalog-sample.pdf", "samples/kitchenbook-2.pdf"];
const fileIndex = process.argv.indexOf("--file");
const pagesIndex = process.argv.indexOf("--pages");
if (fileIndex !== -1 && (!process.argv[fileIndex + 1] || process.argv[fileIndex + 1].startsWith("--")))
  throw new Error("--file requires a PDF path");
if (pagesIndex !== -1 && (!process.argv[pagesIndex + 1] || process.argv[pagesIndex + 1].startsWith("--")))
  throw new Error("--pages requires a comma-separated page list");
const paths = fileIndex === -1 ? defaultPaths : [process.argv[fileIndex + 1]];
const modeIndex = process.argv.indexOf("--mode");
const mode = modeIndex < 0 ? null : process.argv[modeIndex + 1];
if (modeIndex >= 0 && mode !== "non-compact")
  throw new Error("--mode only accepts non-compact");
if (mode === "non-compact") process.env.CATALOGUE_COMPACT = "0";
function parsePages(value) {
  if (value === undefined) return null;
  const pages = new Set();
  for (const part of value.split(",")) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!match) throw new Error(`Invalid page list item: ${part}`);
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first) throw new Error(`Invalid page range: ${part}`);
    for (let page = first; page <= last; page++) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}
const requestedPages = parsePages(pagesIndex === -1 ? undefined : process.argv[pagesIndex + 1]);
const ablationIndex = process.argv.indexOf("--ablation");
const ablationArm = ablationIndex < 0 ? null : process.argv[ablationIndex + 1];
if (ablationArm && !["S1", "S2", "S3", "S4"].includes(ablationArm))
  throw new Error("--ablation must be S1, S2, S3, or S4");
const ablationValues = {
  S1: { layout: "cards", grid: "product", focus: "grid", name: "" },
  S2: { layout: "cards", grid: "uncertain", focus: "grid", name: "" },
  S3: { layout: "other", grid: "none", focus: "uncertain", name: "" },
  S4: { layout: "cards", grid: "product", focus: "product", name: "" },
};
const ablationRuntime = ablationArm ? {
  config: settings(),
  async check() { return { model: `stub:${ablationArm}` }; },
  async analyse() {
    const triage = ablationValues[ablationArm];
    return { result: { layout: triage.layout, grid: triage.grid,
      regions: triage.focus === "grid" ? [] : [{ kind: triage.focus, box: [0, 0, 1000, 1000],
        photos: [], fields: [], confidence: 0.6 }] },
      timing: { attempt: 1, ms: 0, input: 0, output: 0, generationMs: 0 } };
  },
} : undefined;
const normalize = value => value?.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

function evaluate(expected, candidates) {
  const rows = candidates.filter(c => ["product", "variant"].includes(c.original.classification));
  const used = new Set();
  const stats = { expected: expected.length, predicted: rows.length, matched: 0, sku: [0, 0], attributes: [0, 0],
    variants: [0, 0], photos: [0, 0], trace: [0, rows.length], duplicates: 0,
    uncertain: candidates.filter(c => c.original.classification === "uncertain").length,
    rejectedFields: candidates.reduce((n, c) => n + c.original.failedFields.length, 0), unaccounted: [], missed: [] };
  const record = (key, ok) => { stats[key][0] += Number(Boolean(ok)); stats[key][1]++; };
  const rank = (candidate, item) => Number(Boolean(item.sku) && normalize(candidate.fields.sku) === normalize(item.sku)) +
    (item.photo && candidate.asset.crop ? iou(item.photo, candidate.asset.crop) : 0);
  for (const item of expected) {
    const matches = candidates.filter(c => c.page === item.page && normalize(c.fields.name) === normalize(item.name));
    const pick = rows.filter(c => !used.has(c) && matches.includes(c)).sort((a, b) => rank(b, item) - rank(a, item))[0];
    if (pick) { used.add(pick); stats.matched++; }
    else {
      const label = `${item.page} ${item.name} ${item.sku ?? ""}`;
      stats.missed.push(label);
      if (!matches.some(c => !used.has(c) && (!item.photo || iou(c.original.box, item.photo) > .4))) stats.unaccounted.push(label);
    }
    if (item.sku) record("sku", pick && normalize(pick.fields.sku) === normalize(item.sku));
    for (const [key, value] of Object.entries(item.attributes ?? {})) record("attributes", pick && normalize(pick.fields[key]) === normalize(value));
    for (const label of item.variants ?? []) record("variants", normalize(pick?.fields.variants)?.includes(normalize(label)));
    if (item.option) record("variants", pick?.original.classification === "variant");
    if (item.photo) record("photos", pick?.image && pick.asset.crop && iou(item.photo, pick.asset.crop) >= .7);
  }
  const seen = new Set();
  for (const candidate of rows) {
    if (candidate.preview && candidate.original.sources.some(s => s.page === candidate.page && s.evidence && s.box?.length === 4)) stats.trace[0]++;
    const id = JSON.stringify([candidate.page, candidate.original.box, candidate.fields.name, candidate.fields.sku]);
    if (seen.has(id)) stats.duplicates++;
    seen.add(id);
  }
  return { ...stats, precision: [stats.matched, rows.length], recall: [stats.matched, expected.length],
    falseDiscovery: [rows.length - stats.matched, rows.length], duplicateRate: [stats.duplicates, rows.length] };
}

const summary = [];
for (const [index, file] of paths.entries()) {
  const input = resolve(file);
  const pages = Number(execFileSync("pdfinfo", [input], { encoding: "utf8" }).match(/^Pages:\s+(\d+)/m)?.[1]);
  const selectedPages = requestedPages ?? Array.from({ length: pages }, (_, i) => i + 1);
  if (selectedPages.some(page => page > pages)) throw new Error(`--pages contains a page beyond ${pages}`);
  const skippedPages = Array.from({ length: pages }, (_, i) => i + 1).filter(page => !selectedPages.includes(page));
  const truthIndex = defaultPaths.findIndex(path => resolve(path) === input);
  const work = await mkdtemp(join(tmpdir(), "viz-vision-evaluate-"));
  const output = resolve(`docs/import-audit/runs/vision/${ablationArm ? `ablation-${ablationArm}` : "development"}-${truthIndex < 0 ? `custom-${index}` : truthIndex}`);
  const issues = [];
  await mkdir(output, { recursive: true });
  try {
    const checkpoints = Object.fromEntries(skippedPages.map(page => [page, { preview: null, candidates: [], analysis: {
      page, regions: [], warnings: [], layout: "skipped by --pages", grid: "none", elapsedMs: 0, skipped: true,
    } }]));
    const result = await extractVision(input, work, {}, async (kind, name, bytes) => {
      await writeFile(join(output, name), bytes);
      return name;
    }, async () => {}, { checkpoints, ...(ablationRuntime ? { runtime: ablationRuntime } : {}), onIssue: issue => issues.push(issue) });
    result.report.pages = result.report.pages.filter(page => selectedPages.includes(page.page));
    result.report.pagesProcessed = selectedPages.length;
    result.report.pagesAnalysed = result.report.pages.filter(page => !page.failed).length;
    result.report.failedPages = result.report.failedPages.filter(page => selectedPages.includes(page));
    result.report.reviewPages = result.report.pages.filter((page, i) => page.failed || result.candidates.some(c => c.page === page.page))
      .map(page => page.page);
    const expected = truthIndex < 0 ? [] : truth[truthIndex].filter(item => selectedPages.includes(item.page));
    const pageElapsedMs = Object.fromEntries(result.report.pages.filter(page => selectedPages.includes(page.page))
      .map(page => [page.page, page.elapsedMs]));
    const failed = result.report.failedPages.filter(page => selectedPages.includes(page));
    const stats = { dataset: ablationArm ? `ablation ${ablationArm}` : "development set", file, ...evaluate(expected, result.candidates),
      pages, selectedPages, analysed: selectedPages.length - failed.length, failed, pageElapsedMs, issues };
    summary.push(stats);
    console.log(JSON.stringify(stats));
    await writeFile(join(output, "report.json"), JSON.stringify({ stats, ...result }, null, 2));
  } catch (error) {
    const stats = { dataset: ablationArm ? `ablation ${ablationArm}` : "development set", file, error: error.message, pages };
    summary.push(stats);
    console.error(JSON.stringify(stats));
    process.exitCode = 1;
  } finally { await rm(work, { recursive: true, force: true }); }
}
console.log(JSON.stringify({ dataset: ablationArm ? `ablation ${ablationArm}` : "development set", results: summary }, null, 2));
