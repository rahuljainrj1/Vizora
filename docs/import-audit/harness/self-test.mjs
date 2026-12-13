import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const compare = resolve("docs/import-audit/harness/compare.mjs");
const fixtures = {
  result: { pages: 3, products: [
    { page: 1, fields: { name: "Cove Panel", sku: "C-1", price: "1,250.00", colour: null }, image: null },
    { page: 1, fields: { name: "Extra Product", sku: "E-1", price: null, finish: "Oak" }, image: "images/extra.png" },
    { page: 2, fields: { name: "Installed Example", sku: null, price: "99", material: "Steel" }, image: null },
    { page: 3, fields: { name: "Panel Cove", sku: "C-1", price: null }, image: "images/near.png" },
    { page: 4, fields: { name: "Cove Panel", sku: "C-1", price: null }, image: "images/wrong.png" },
  ] },
  truth: { pdf: "SYNTHETIC: fixture.pdf", verifiedBy: "SYNTHETIC", verifiedOn: "SYNTHETIC",
    pages: [{ page: 1, products: [
      { name: "Cove Panel", sku: "C-1", keyAttributes: { colour: null, finish: null }, price: 1250,
        expectedImage: "none", imageType: "other" },
      { name: "Missing Product", sku: "M-1", keyAttributes: { material: null }, price: null,
        expectedImage: "none", imageType: "other" },
    ] }, { page: 3, products: [
      { name: "Cove Panel", sku: "C-1", keyAttributes: {}, price: null,
        expectedImage: "right.png", imageType: "swatch" },
    ] }, { page: 4, products: [
      { name: "Cove Panel", sku: "C-1", keyAttributes: {}, price: null,
        expectedImage: "images/wrong.png", imageType: "photograph" },
    ] }] },
};

test("SYNTHETIC: unmatched expected row is wrong for nullable fields; null image expectation matches no image", async () => {
  const report = await runCompare(fixtures);
  const page = report.pages.find(item => item.page === 1);
  assert.equal(report.pages.find(item => item.page === 1).recall, 0.5);
  assert.equal(page.fields.colour.entries.find(item => item.sku === "M-1").status, "wrong");
  assert.equal(page.fields.colour.entries.find(item => item.sku === "M-1").expected, null);
  assert.equal(page.fields.material.entries.find(item => item.sku === "M-1").status, "wrong");
  assert.deepEqual(report.imageMatches.filter(item => item.page === 1).map(item => item.status), ["correct", "correct"]);
});

test("SYNTHETIC: price formatting is numeric and unlabelled-page candidates do not affect precision", async () => {
  const report = await runCompare(fixtures);
  assert.equal(report.pages.find(item => item.page === 1).fields.price.entries[0].status, "correct");
  assert.deepEqual(report.unlabelledPagesExcluded, [2]);
  assert.equal(report.predictedProductsOnLabelledPages, 4);
  assert.equal(report.precision, 1 / 2);
});

test("SYNTHETIC: near match is separate and same-name cross-page candidates count as duplicates", async () => {
  const report = await runCompare(fixtures);
  assert.equal(report.nearMatches.length, 1);
  assert.equal(report.duplicatePairs.some(pair => pair.left.page !== pair.right.page), true);
});

async function runCompare(data) {
  const dir = await mkdtemp(join(tmpdir(), "vizora-harness-synthetic-"));
  try {
    const resultFile = join(dir, "result.json"), truthFile = join(dir, "truth.json"), outFile = join(dir, "out.json");
    await writeFile(resultFile, JSON.stringify(data.result));
    await writeFile(truthFile, JSON.stringify(data.truth));
    const run = spawnSync(process.execPath, [compare, resultFile, truthFile, outFile], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    return JSON.parse(await readFile(outFile, "utf8"));
  } finally { await rm(dir, { recursive: true, force: true }); }
}
