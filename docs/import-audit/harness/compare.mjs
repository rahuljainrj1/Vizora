#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const [resultFile, truthFile, outputFile = "comparison.json"] = process.argv.slice(2);
if (!resultFile || !truthFile) throw new Error("Usage: node docs/import-audit/harness/compare.mjs result.json ground-truth.json [comparison.json]");
const result = JSON.parse(await readFile(resultFile, "utf8"));
const truth = JSON.parse(await readFile(truthFile, "utf8"));
validateTruth(truth);
const normalize = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const tokenSorted = value => normalize(value).match(/[\p{L}\p{N}]+/gu)?.sort().join(" ") ?? "";
const numericPrice = value => {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const normalized = String(value).replace(/[₹$€£¥,\s]/g, "").replace(/(INR|USD|EUR|GBP)$/i, "");
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
};
const pages = [...new Set(truth.pages.map(page => Number(page.page)))].sort((a, b) => a - b);
const reportPages = [];
const globalUsed = new Set();
const globalCandidateIndexes = new Set();
const nearMatches = [];
let expectedCount = 0;
let matchedCount = 0;
let falsePositives = 0;
const perFieldTotals = {};

for (const pageNumber of pages) {
  const pageTruth = truth.pages.find(page => Number(page.page) === pageNumber);
  const expected = pageTruth.products;
  const candidates = (result.products ?? []).filter(candidate => Number(candidate.page) === pageNumber);
  const candidateIndexes = (result.products ?? []).map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => Number(candidate.page) === pageNumber);
  const matched = new Map();
  const used = new Set();
  for (const item of expected) {
    const index = candidates.findIndex((candidate, i) => !used.has(i) && normalize(candidate.fields?.name) === normalize(item.name) && normalize(candidate.fields?.sku) === normalize(item.sku));
    if (index >= 0) { used.add(index); matched.set(item, candidates[index]); globalUsed.add(candidates[index]); }
    else {
      const near = candidates.filter(candidate => !used.has(candidates.indexOf(candidate)) &&
        tokenSorted(candidate.fields?.name) === tokenSorted(item.name) && normalize(candidate.fields?.sku) === normalize(item.sku));
      if (near.length) nearMatches.push({ page: pageNumber, expected: { name: item.name, sku: item.sku }, candidates: near.map(candidate => ({ name: candidate.fields?.name, sku: candidate.fields?.sku })) });
    }
  }
  const fields = new Set(["name", "sku", "price", ...expected.flatMap(item => Object.keys(item.keyAttributes ?? {}))]);
  const fieldStatus = {};
  for (const field of fields) {
    const entries = [];
    for (const item of expected) {
      const candidate = matched.get(item);
      const wanted = field === "price" ? item.price : field === "name" || field === "sku" ? item[field] : item.keyAttributes?.[field];
      const actual = field === "price" ? candidate?.fields?.price : candidate?.fields?.[field];
      const status = !candidate ? "wrong" : wanted === null && (actual === null || actual === undefined || actual === "") ? "correct" :
        wanted === null ? actual === null || actual === undefined || actual === "" ? "correct" : "wrong" :
          field === "price" ? numericPrice(wanted) !== null && numericPrice(actual) === numericPrice(wanted) ? "correct" : "wrong" :
            normalize(actual) === normalize(wanted) ? "correct" : "wrong";
      entries.push({ name: item.name, sku: item.sku, expected: wanted ?? null, actual: actual ?? null, status });
      const total = perFieldTotals[field] ?? { correct: 0, total: 0, missing: 0, wrong: 0 };
      total.total++;
      if (status === "correct") total.correct++;
      else if (!candidate) total.missing++;
      else total.wrong++;
      perFieldTotals[field] = total;
    }
    const extras = candidates.filter((candidate, index) => !used.has(index) && isFieldPresent(candidate.fields?.[field]));
    for (const candidate of extras) entries.push({ name: candidate.fields?.name ?? null, sku: candidate.fields?.sku ?? null, expected: null, actual: candidate.fields?.[field], status: "extra" });
    fieldStatus[field] = { entries, correct: entries.filter(entry => entry.status === "correct").length,
      missing: entries.filter(entry => entry.status === "wrong" && !entry.actual).length,
      wrong: entries.filter(entry => entry.status === "wrong" && !!entry.actual).length,
      extra: extras.length };
  }
  const truePositives = matched.size;
  const falseNegatives = expected.length - truePositives;
    const pageFalsePositives = candidates.length - used.size;
  expectedCount += expected.length;
  matchedCount += truePositives;
  falsePositives += pageFalsePositives;
  reportPages.push({ page: pageNumber, expectedProducts: expected.length, extractedCandidates: candidates.length,
    recall: expected.length ? truePositives / expected.length : null,
    precision: candidates.length ? truePositives / candidates.length : expected.length === 0 ? 1 : 0,
    truePositives, falseNegatives, falsePositives: pageFalsePositives, fields: fieldStatus });
}

const labelledSet = new Set(pages);
const labelledCandidates = (result.products ?? []).filter(candidate => labelledSet.has(Number(candidate.page)));
const duplicates = findDuplicatePairs(labelledCandidates);
const allCandidates = result.products ?? [];
const repeatedNamePairs = findDuplicatePairs(allCandidates);
const imageComparisons = [];
for (const pageTruth of truth.pages) for (const item of pageTruth.products) {
  const candidate = [...globalUsed].find(row => Number(row.page) === Number(pageTruth.page) && normalize(row.fields?.name) === normalize(item.name) && normalize(row.fields?.sku) === normalize(item.sku));
  if (item.expectedImage === undefined) continue;
  const actual = candidate?.image ?? null;
  const correct = item.expectedImage === "none" ? !actual : actual === `images/${item.expectedImage}` || actual === item.expectedImage;
  imageComparisons.push({ page: Number(pageTruth.page), name: item.name, expected: item.expectedImage, actual, status: correct ? "correct" : candidate ? actual ? "wrong" : "missing" : "unmatched" });
}
const output = {
  pdf: truth.pdf,
  verifiedBy: truth.verifiedBy,
  verifiedOn: truth.verifiedOn,
  labelledPages: pages,
  unlabelledPagesExcluded: Array.from({ length: Number(result.pages ?? 0) }, (_, i) => i + 1).filter(page => !labelledSet.has(page)),
  recall: expectedCount ? matchedCount / expectedCount : null,
  precision: labelledCandidates.length ? matchedCount / (matchedCount + falsePositives) : expectedCount ? 0 : null,
  matchedProducts: matchedCount,
  expectedProducts: expectedCount,
  predictedProductsOnLabelledPages: labelledCandidates.length,
  pages: reportPages,
  perFieldSummary: Object.fromEntries(Object.entries(perFieldTotals).map(([field, counts]) => [field, { ...counts, accuracy: counts.total ? counts.correct / counts.total : null }])),
  imageMatches: imageComparisons,
  imageToProductMismatchRate: imageComparisons.length ? imageComparisons.filter(entry => entry.status !== "correct").length / imageComparisons.length : null,
  duplicateRate: allCandidates.length ? repeatedNamePairs.duplicatePairs / allCandidates.length : 0,
  duplicatePairs: repeatedNamePairs.pairs,
  nearMatches,
};
await writeFile(outputFile, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify(output, null, 2));

function isFieldPresent(value) { return value !== null && value !== undefined && value !== ""; }
function findDuplicatePairs(candidates) {
  const pairs = [];
  const duplicateIndices = new Set();
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    if (normalize(candidates[i].fields?.name) && normalize(candidates[i].fields?.name) === normalize(candidates[j].fields?.name)) {
      pairs.push({ left: { page: candidates[i].page, name: candidates[i].fields.name, sku: candidates[i].fields.sku ?? null },
        right: { page: candidates[j].page, name: candidates[j].fields.name, sku: candidates[j].fields.sku ?? null } });
      duplicateIndices.add(i); duplicateIndices.add(j);
    }
  }
  return { pairs, duplicatePairs: pairs.length, duplicateProducts: duplicateIndices.size };
}
function validateTruth(value) {
  if (!value || typeof value.pdf !== "string" || typeof value.verifiedBy !== "string" || typeof value.verifiedOn !== "string" || !Array.isArray(value.pages)) throw new Error("Ground truth requires pdf, verifiedBy, verifiedOn and pages.");
  for (const page of value.pages) {
    if (!Number.isInteger(Number(page.page)) || !Array.isArray(page.products)) throw new Error("Each labelled page requires an integer page and products array.");
    for (const product of page.products) {
      if (typeof product.name !== "string" || !(product.sku === null || typeof product.sku === "string") || !product.keyAttributes || typeof product.keyAttributes !== "object" || !(product.price === null || typeof product.price === "string" || typeof product.price === "number") || !(product.expectedImage === "none" || typeof product.expectedImage === "string") || !["swatch", "photograph", "other"].includes(product.imageType)) throw new Error("Each product requires name, nullable sku, keyAttributes, nullable price, expectedImage filename/none and imageType.");
    }
  }
}
