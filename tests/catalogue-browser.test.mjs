import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { score } from "../scripts/catalogue-browser-score.mjs";
import { samples } from "./fixtures/browser-truth.mjs";
const { outputFiles } = await build({
  stdin: {
    contents: `
export {evaluate} from "./lib/catalogue/client/confidence";
export {reconcile} from "./lib/catalogue/client/reconciler";
export {detect} from "./lib/catalogue/client/layout-detector";
export {documentMap,context} from "./lib/catalogue/client/document-analyser";
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { evaluate, reconcile, detect, context, documentMap } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")
);
const entry = {
  page: 1,
  method: "grid",
  verified: true,
  box: [0, 0, 200, 300],
  photo: [0, 0, 200, 200],
  fields: { name: "Sample", sku: "XB-001", category: "Hardware" },
  evidence: "Sample SKU: XB-001",
};

test("critical evidence and price checks override confidence", () => {
  assert.ok(evaluate(entry).eligible);
  for (const extra of [
    { photo: undefined },
    { photo: [0, 0, 1000, 1000] },
    { evidence: "Sample SKU: XB-009" },
    { evidence: entry.evidence + " MRP ₹ 200" },
    { verified: false },
    { warnings: ["Conflicting image"] },
  ]) {
    assert.equal(evaluate({ ...entry, ...extra }).eligible, false);
  }
});
test("deduplicate identical cross-page references and hold both sides of conflicts", () => {
  const { records, duplicates } = reconcile([
    [structuredClone(entry)],
    [{ ...entry, page: 2 }],
    [{ ...entry, fields: { ...entry.fields, finish: "Matt" }, page: 3 }],
  ]);
  assert.equal(duplicates, 1);
  assert.equal(records.flat().length, 2);
  assert.ok(records.flat().every((r) => !r.eligible));
});
test("same product name with distinct materials stays separate", () => {
  const rows = ["oak", "walnut"].map((material) => ({
    ...entry,
    fields: { ...entry.fields, sku: null, material },
    evidence: "Sample " + material,
  }));
  assert.equal(reconcile([rows]).records.flat().length, 2);
});
test("table columns retain printed amount and pricing unit", () => {
  const lines = ["Code", "Name", "MRP", "B-12", "Cabinet handle", "₹ 230 / piece"].map((text, i) => {
    const x = (i % 3) * 250,
      y = i < 3 ? 40 : 120;
    return { text, box: [x, y, x + 130, y + 16], size: 16 };
  });
  const layout = { page: 1, lines, images: [], scan: false };
  const [record] = detect(context(layout, documentMap([layout])));
  assert.equal(record.fields.sku, "B-12");
  assert.equal(record.fields.category, "Hardware");
  assert.equal(record.fields.price, "230");
  assert.equal(record.fields.pricingUnit, "piece");
  assert.ok(evaluate(record).eligible);
});
test("price checks cover every annotated CORE part", () => {
  const core = samples["core-railing-catalogue.pdf"];
  assert.equal(core.length, 180);
  assert.ok(core.every((r) => r.prices?.length));
});
test("a missing product, an unresolved image and an extra record cannot inflate the score", () => {
  const actual = { ...entry, eligible: false, warnings: ["unresolved"] };
  const report = score(
    "test",
    [{ records: [actual, actual], sizes: [[128], [128]] }],
    [
      { page: 1, sku: "XB-001", photo: [300, 300, 500, 500] },
      { page: 1, sku: "other" },
    ],
  );
  assert.equal(report.passed, 0);
  assert.equal(report.matches, 1);
  assert.equal(report.images, 0);
  assert.equal(report.unmatched.length, 1);
});
