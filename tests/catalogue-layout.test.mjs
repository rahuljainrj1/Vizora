import test from "node:test";
import assert from "node:assert/strict";
import { classifyPage, groupCells, verbatimOnPage } from "../lib/catalogue/layout/index.mjs";

const SYNTHETIC = "SYNTHETIC fixture; not a real catalogue";
test("rule classifier detects synthetic swatch grid", () => {
  const geometry = { lines: [{ text: "Finishes", bbox: [0, 0, 40, 12] }], words: Array(14).fill({}), images: Array(6).fill({}) };
  assert.equal(SYNTHETIC.startsWith("SYNTHETIC"), true);
  assert.equal(classifyPage(geometry).type, "swatch-grid");
});
test("cells attach nearby synthetic label and parse code", () => {
  const geometry = { images: [{ src: "synthetic.png", bbox: [10, 10, 50, 50] }], lines: [
    { text: "Oak Natural", bbox: [10, 53, 48, 63] }, { text: "ON-42", bbox: [10, 65, 35, 75] },
    { text: "Cabinet Finishes", bbox: [0, 0, 90, 8] },
  ] };
  const { cells: [cell] } = groupCells(geometry);
  assert.match(cell.text, /Oak Natural/);
  assert.equal(cell.fields.sku, "ON-42");
  assert.equal(cell.fields.productType, "finish option");
  assert.equal(cell.categoryHeading, "Cabinet Finishes");
});
test("duplicate synthetic image placements do not create duplicate options", () => {
  const geometry = { images: [
    { src: "synthetic-object-a", bbox: [10, 10, 50, 50] },
    { src: "synthetic-object-b", bbox: [10, 10, 50, 50] },
  ], lines: [{ text: "Oak Natural", bbox: [10, 53, 48, 63] }] };
  const result = groupCells(geometry);
  assert.equal(result.cells.length, 1);
  assert.equal(result.rejected[0].reason, "duplicate-image-object-id-same-placement");
});
test("model value requires page-local verbatim text after case/whitespace normalization", () => {
  assert.equal(verbatimOnPage("oak   natural", ["OAK natural finish"]), true);
  assert.equal(verbatimOnPage("natural oak", ["oak natural finish"]), false);
  assert.equal(verbatimOnPage("oak", ["maple finish"]), false);
});
