#!/usr/bin/env node
// Self-test for compare-lib.mjs. Run: node docs/import-audit/harness/tests/selftest.mjs
//
// EVERYTHING in this file is SYNTHETIC: hand-written fixtures, not pipeline output and not
// measurements of any real PDF. Each case is run against the new logic (must pass) and against
// the frozen original logic in ../legacy/ (cases marked legacy:"fail" must FAIL there, which is
// what proves the case catches the old defect).
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compare, parsePrice } from "../compare-lib.mjs";
import { legacyCompare } from "../legacy/compare-legacy.mjs";

const SYNTHETIC = "SYNTHETIC - not pipeline output";
const candidate = ({ page, name, sku = null, image = null, fields = {}, options = [] }) => ({
  page, ordinal: 0, image, fields: { name, sku, ...fields },
  original: { imageOptions: options.map(file => ({ page, image: `image/${file}` })), sources: [{ page }] },
});
const asset = (name, sha256) => ({ kind: "image", name, ref: `image/${name}`, sha256, width: 800, height: 600, format: "jpeg", bytes: 1000 });
const makeResult = (products, assets = [], pages = 5) => ({ synthetic: true, note: SYNTHETIC, input: "SYNTHETIC.pdf", pages, products, assets });
const makeTruth = pages => ({ pdf: "SYNTHETIC.pdf", verifiedBy: "synthetic-selftest", verifiedOn: "2000-01-01", note: SYNTHETIC, pages });

// Old logic takes a flat product list with imageSha256 instead of expectedImage.
function toLegacyTruth(truth, result) {
  const shaOf = name => result.assets.find(entry => entry.name === name)?.sha256;
  return { products: truth.pages.filter(page => page.labelled !== false).flatMap(page => page.products.map(({ expectedImage, ...rest }) => ({
    ...rest, ...(expectedImage === undefined ? {} : { imageSha256: expectedImage === "none" ? null : shaOf(expectedImage) }) }))) };
}
const newView = (result, truth) => {
  const out = compare(result, truth);
  return { raw: out, fieldRate: field => out.perFieldAccuracy[field]?.rate ?? null, imageMismatch: out.image.mismatchRate,
    precision: out.headline.precision, recall: out.headline.recall, duplicateRate: out.duplicates.duplicateRate };
};
const legacyView = (result, truth) => {
  const out = legacyCompare(result, toLegacyTruth(truth, result));
  return { raw: null, fieldRate: field => out.perFieldAccuracy[field]?.rate ?? null, imageMismatch: out.imageToProductMismatchRate,
    precision: out.precision, recall: out.recall, duplicateRate: out.duplicateRate };
};

const alpha = { name: "Alpha", sku: "A1" };
const cases = [
  { id: "unmatched-product-null-fields", legacy: "fail",
    why: "An expected product that was never extracted must be incorrect for every labelled field, including fields expected to be null.",
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha })]),
      truth: makeTruth([{ page: 1, products: [alpha, { name: "Ghost", sku: null, price: null }] }]) }),
    check: v => v.fieldRate("sku") === 0.5 && v.fieldRate("price") === 0 },
  { id: "null-image-expectation", legacy: "fail",
    why: 'expectedImage "none" matches a candidate with no image; it must not count as a mismatch.',
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha })]),
      truth: makeTruth([{ page: 1, products: [{ ...alpha, expectedImage: "none" }] }]) }),
    check: v => v.imageMismatch === 0 },
  { id: "price-formatting", legacy: "fail",
    why: "Currency symbols and thousands separators must not cause a price mismatch.",
    build: () => ({ result: makeResult([
        candidate({ page: 1, name: "P1", sku: "S1", fields: { price: "₹ 1,200.00" } }),
        candidate({ page: 1, name: "P2", sku: "S2", fields: { price: "1,20,000" } }),
        candidate({ page: 1, name: "P3", sku: "S3", fields: { price: "EUR 80" } })]),
      truth: makeTruth([{ page: 1, products: [
        { name: "P1", sku: "S1", price: "1200" }, { name: "P2", sku: "S2", price: 120000 }, { name: "P3", sku: "S3", price: "80" }] }]) }),
    check: v => v.fieldRate("price") === 1 },
  { id: "unlabelled-pages-excluded-from-precision", legacy: "fail",
    why: "Candidates on pages the human did not label must not count as false positives.",
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha }), candidate({ page: 2, name: "Bravo", sku: "B1" }), candidate({ page: 3, name: "Charlie", sku: "C1" })]),
      truth: makeTruth([{ page: 1, products: [alpha] }]) }),
    check: v => v.precision === 1 && v.recall === 1 },
  { id: "duplicate-same-name-across-pages", legacy: "fail",
    why: "The same product name on different pages is a duplicate even when the SKU differs.",
    build: () => ({ result: makeResult([candidate({ page: 1, name: "Oak Veneer", sku: "OV1" }), candidate({ page: 3, name: "Oak Veneer", sku: "OV2" })]),
      truth: makeTruth([{ page: 1, products: [{ name: "Oak Veneer", sku: "OV1" }] }]) }),
    check: v => v.duplicateRate === 0.5 },
  { id: "control-exact-match", legacy: "pass",
    why: "Control: a perfect extraction scores perfectly under both versions.",
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha }), candidate({ page: 2, name: "Bravo", sku: "B1" })]),
      truth: makeTruth([{ page: 1, products: [alpha] }, { page: 2, products: [{ name: "Bravo", sku: "B1" }] }]) }),
    check: v => v.precision === 1 && v.recall === 1 && v.fieldRate("name") === 1 && v.fieldRate("sku") === 1 },
  { id: "near-match-reported-separately", legacy: "n/a",
    why: "Reordered words are reported as a near match and never inflate the headline.",
    build: () => ({ result: makeResult([candidate({ page: 1, name: "Oak Veneer Natural", sku: "N1" })]),
      truth: makeTruth([{ page: 1, products: [{ name: "Natural Oak Veneer", sku: "N1" }] }]) }),
    check: v => v.raw.headline.recall === 0 && v.raw.nearMatches.count === 1 && v.raw.nearMatches.precisionIfCounted === 1 },
  { id: "field-status-breakdown", legacy: "n/a",
    why: "Fields are classified as correct / wrong / missing / extra.",
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha, fields: { price: null, material: "oak", finish: "Satin", colour: "Gray" } })]),
      truth: makeTruth([{ page: 1, products: [{ ...alpha, price: "100", keyAttributes: { material: "Oak", finish: null, colour: "Grey" } }] }]) }),
    check: v => { const f = v.raw.perFieldAccuracy; return f.colour.wrong === 1 && f.price.missing === 1 && f.finish.extra === 1 && f.material.correct === 1; } },
  { id: "image-outcomes", legacy: "n/a",
    why: "Image outcomes: correct, wrong, missing, extra, same-bytes-different-name, and whether the right image was among the options.",
    build: () => ({ result: makeResult([
        candidate({ page: 1, name: "A", sku: "1", image: "image/a.jpg", options: ["a.jpg"] }),
        candidate({ page: 1, name: "B", sku: "2", image: "image/c.jpg", options: ["b.jpg", "c.jpg"] }),
        candidate({ page: 1, name: "C", sku: "3", image: null, options: ["d.jpg"] }),
        candidate({ page: 1, name: "D", sku: "4", image: "image/e.jpg", options: ["e.jpg"] }),
        candidate({ page: 1, name: "E", sku: "5", image: "image/f-copy.jpg", options: ["f-copy.jpg"] })],
      [asset("a.jpg", "sa"), asset("b.jpg", "sb"), asset("c.jpg", "sc"), asset("d.jpg", "sd"), asset("e.jpg", "se"), asset("f.jpg", "sf"), asset("f-copy.jpg", "sf")]),
      truth: makeTruth([{ page: 1, products: [
        { name: "A", sku: "1", expectedImage: "a.jpg" }, { name: "B", sku: "2", expectedImage: "b.jpg" },
        { name: "C", sku: "3", expectedImage: "d.jpg" }, { name: "D", sku: "4", expectedImage: "none" },
        { name: "E", sku: "5", expectedImage: "f.jpg" }] }]) }),
    check: v => { const i = v.raw.image; return i.labelled === 5 && i.correct === 2 && i.wrong === 1 && i.missing === 1 && i.extra === 1 &&
      i.mismatches === 3 && i.mismatchRate === 0.6 && i.expectedWasAmongOptions === 2; } },
  { id: "labelled-false-page-ignored", legacy: "n/a",
    why: 'A page marked "labelled": false is ignored entirely.',
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha }), candidate({ page: 2, name: "Bravo", sku: "B1" })]),
      truth: makeTruth([{ page: 1, products: [alpha] }, { page: 2, labelled: false, products: [{ name: "Bravo", sku: "B1" }] }]) }),
    check: v => v.raw.headline.expected === 1 && v.raw.headline.predictedInScope === 1 && v.precision === 1 },
  { id: "empty-labelled-page-means-no-products", legacy: "n/a",
    why: 'A labelled page with "products": [] means "checked, none here", so extracted rows there are false positives.',
    build: () => ({ result: makeResult([candidate({ page: 1, ...alpha }), candidate({ page: 2, name: "Contact us", sku: null })]),
      truth: makeTruth([{ page: 1, products: [alpha] }, { page: 2, products: [] }]) }),
    check: v => v.raw.headline.falsePositives === 1 && v.precision === 0.5 && v.recall === 1 },
  { id: "invalid-truth-is-rejected", legacy: "n/a",
    why: "Duplicate page entries, out-of-range pages and bad image types are errors, not silent.",
    build: () => ({ result: makeResult([]), truth: makeTruth([{ page: 1, products: [] }, { page: 1, products: [] }, { page: 99, products: [{ name: "X", imageType: "painting" }] }]) }),
    errorCheck: error => error.message.includes("more than once") && error.message.includes("beyond") && error.message.includes("imageType") },
];

const priceCases = [["₹1,20,000", 120000], ["1,200.50", 1200.5], ["1.200,50", 1200.5], ["12,5", 12.5], ["EUR 80", 80],
  ["Rs. 1,000", 1000], [1200, 1200], ["abc", null], ["", null], [null, null]];

const run = (view, test) => {
  const { result, truth } = test.build();
  if (test.errorCheck) { try { view(result, truth); return false; } catch (error) { return Boolean(test.errorCheck(error)); } }
  try { return Boolean(test.check(view(result, truth))); } catch { return false; }
};
const rows = [];
for (const test of cases) {
  const newPassed = run(newView, test);
  const legacyPassed = test.legacy === "n/a" ? null : run(legacyView, test);
  const legacyOk = test.legacy === "n/a" ? true : test.legacy === "fail" ? legacyPassed === false : legacyPassed === true;
  rows.push({ id: test.id, newLogic: newPassed ? "PASS" : "FAIL", oldLogic: legacyPassed === null ? "n/a" : legacyPassed ? "PASS" : "FAIL",
    expectedOld: test.legacy === "n/a" ? "n/a" : test.legacy.toUpperCase(), ok: newPassed && legacyOk, why: test.why });
}
const priceFailures = priceCases.filter(([input, want]) => parsePrice(input) !== want);
rows.push({ id: "parsePrice-table", newLogic: priceFailures.length ? "FAIL" : "PASS", oldLogic: "n/a", expectedOld: "n/a", ok: !priceFailures.length,
  why: priceFailures.length ? "Failed: " + JSON.stringify(priceFailures) : "Price parser handles symbols, Indian/Western grouping, decimal commas." });

const pad = (text, width) => String(text).padEnd(width);
console.log(`${pad("case", 42)}${pad("new", 6)}${pad("old", 6)}${pad("old expected", 13)}ok`);
for (const row of rows) console.log(`${pad(row.id, 42)}${pad(row.newLogic, 6)}${pad(row.oldLogic, 6)}${pad(row.expectedOld, 13)}${row.ok ? "yes" : "NO  <-- " + row.why}`);
await writeFile(fileURLToPath(new URL("./selftest-results.json", import.meta.url)), JSON.stringify({ note: SYNTHETIC, rows }, null, 2) + "\n");
process.exit(rows.every(row => row.ok) ? 0 : 1);
