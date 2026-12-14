#!/usr/bin/env node
// Local-only benchmark client. Endpoint must be explicitly provided; no implicit network access.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

const endpoint = process.argv[2];
if (!endpoint) { console.error("NOT RUN: pass an explicitly configured local model endpoint."); process.exit(2); }
const samplesDir = "./samples";
const labelsFile = join(samplesDir, "labels.json");
let labels;
try { labels = JSON.parse(await readFile(labelsFile, "utf8")); }
catch { console.error("NOT RUN: ./samples/labels.json is required."); process.exit(2); }
const files = (await readdir(samplesDir)).filter(name => name.toLowerCase().endsWith(".pdf"));
const measurements = [];
for (const file of files) {
  const started = performance.now();
  const response = await fetch(new URL("/classify", endpoint), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file: join(samplesDir, file) }) });
  if (!response.ok) throw new Error(`Local endpoint returned ${response.status} for ${file}`);
  const result = await response.json();
  measurements.push({ file, predicted: result.pages ?? [], latencyMs: performance.now() - started, memory: result.memory ?? null });
}
const expected = labels.pages ?? labels;
let total = 0, correct = 0;
for (const row of measurements) for (const page of row.predicted) { total++; if (expected[row.file]?.[page.page] === page.type) correct++; }
console.log(JSON.stringify({ endpoint, accuracy: total ? correct / total : null, correct, total, measurements, note: "Memory is supplied by the local model endpoint; no remote service is used." }, null, 2));
