#!/usr/bin/env node
// Usage: node docs/import-audit/harness/compare.mjs <result.json> <ground-truth.json> [comparison.json]
import { readFile, writeFile } from "node:fs/promises";
import { compare } from "./compare-lib.mjs";

const [resultFile, truthFile, outputFile = "comparison.json"] = process.argv.slice(2);
if (!resultFile || !truthFile) {
  console.error("Usage: node docs/import-audit/harness/compare.mjs <result.json> <ground-truth.json> [comparison.json]");
  process.exit(1);
}
const result = JSON.parse(await readFile(resultFile, "utf8"));
const truth = JSON.parse(await readFile(truthFile, "utf8"));
try {
  const output = compare(result, truth);
  await writeFile(outputFile, JSON.stringify(output, null, 2) + "\n");
  console.log(JSON.stringify(output, null, 2));
  for (const warning of output.groundTruth.warnings) console.error("WARNING:", warning);
} catch (error) {
  console.error(error.message);
  process.exit(error.validation ? 2 : 1);
}
