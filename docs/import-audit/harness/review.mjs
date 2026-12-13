#!/usr/bin/env node
// Regenerate review.html from an existing run: node docs/import-audit/harness/review.mjs docs/import-audit/runs/<pdf-name>
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { renderReview } from "./review-html.mjs";
const dir = process.argv[2];
if (!dir) { console.error("Usage: node docs/import-audit/harness/review.mjs <run-dir>"); process.exit(1); }
const result = JSON.parse(await readFile(join(dir, "result.json"), "utf8"));
await writeFile(join(dir, "review.html"), renderReview(result));
console.log("wrote", join(dir, "review.html"));
