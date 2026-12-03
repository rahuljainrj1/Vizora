import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { createElement } from "react";
import { Document, Image, Page, Text, renderToFile } from "@react-pdf/renderer";
import { categorySurfaces, extractPage, fieldsSchema, maxPdfBytes, pdfError } from "../lib/catalogue/model.mjs";
import { extractPdf } from "../scripts/catalogue-extractor.mjs";

test("PDF validation rejects unsupported types and sizes", () => {
  const pdf = { name: "Catalogue.PDF", size: maxPdfBytes, type: "application/pdf" };
  assert.equal(pdfError(pdf), null);
  assert.equal(pdfError({ ...pdf, type: "" }), null);
  for (const file of [{ ...pdf, name: "fake.png" }, { ...pdf, type: "image/png" },
    { ...pdf, size: 0 }, { ...pdf, size: maxPdfBytes + 1 }]) assert.ok(pdfError(file));
});

test("optional fields stay unknown, with invalid or oversized input rejected", () => {
  const parsed = fieldsSchema.parse({ name: "  Mosaic  ", sku: "", finish: null });
  assert.equal(parsed.name, "Mosaic");
  assert.equal(parsed.sku, null);
  assert.equal(parsed.description, null);
  assert.equal(fieldsSchema.parse({}).name, null);
  assert.equal(fieldsSchema.safeParse({ length: 600 }).success, false);
  assert.equal(fieldsSchema.safeParse({ brand: "a".repeat(501) }).success, false);
});

test("surface mapping distinguishes floors, backsplashes and countertops", () => {
  assert.deepEqual(categorySurfaces("Cabinet Finish"), ["cabinet"]);
  assert.deepEqual(categorySurfaces("Quartz slabs"), ["countertop"]);
  assert.deepEqual(categorySurfaces("Ceramic tile"), ["backsplash"]);
  assert.deepEqual(categorySurfaces("Ceramic floor tiles"), ["floor"]);
  assert.deepEqual(categorySurfaces("Wall Paint"), ["wall"]);
  assert.deepEqual(categorySurfaces("Hardware"), []);
  assert.deepEqual(categorySurfaces("Floor and backsplash tiles"), ["floor", "backsplash"]);
  assert.deepEqual(categorySurfaces("Door finishes"), ["cabinet"]);
  assert.deepEqual(categorySurfaces("Wall panels"), ["wall"]);
});

test("labelled products and product tables produce separate candidates", () => {
  const labelled = extractPage("Product : Linen\nSKU: ABC-101\nColor: Grey\nProduct: Marble\nSKU: ABC-102");
  assert.deepEqual(labelled.map(item => item.fields), [{ name: "Linen", sku: "ABC-101", colour: "Grey" }, { name: "Marble", sku: "ABC-102" }]);
  const tables = extractPage("Product   SKU        Finish\nStone     ST-441     Polished\nQuartz    ST-442     Satin");
  assert.equal(tables.length, 2);
  assert.equal(tables[1].fields.finish, "Satin");
  assert.deepEqual(extractPage("Contact us\nShowroom brochure 2026"), []);
});

test("brochure spreads extract named models and repeated accessory captions", () => {
  const model = [
    "                          14   15",
    "                       O-ZONE",
    "Italian product description     French product description",
    "Italian details about the model     French details about the model",
    "English details about the model     Spanish details about the model",
  ].join("\n");
  assert.deepEqual(extractPage(model).map(item => item.fields), [{ name: "O-ZONE" }]);
  assert.deepEqual(extractPage("14   15\n                       ESSENTIAL"), []);
  assert.deepEqual(extractPage("14   15"), []);
  const accessory = [
    "22   23",
    "Lounge - Accessorio in legno",
    "Lounge - Wooden drawer organizer",
    "Lounge - Accessoire en bois",
  ].join("\n");
  assert.deepEqual(extractPage(accessory).map(item => item.fields), [{ name: "Lounge" }]);
});

test("slab spec blocks extract product titles and sizes without inventing SKUs", () => {
  const text = "Onyx Thunder\n—\nSurface - Polish\nSize - 79x26Ocm\nThickness - 15mm\nType - Color body";
  const [product] = extractPage(text);
  assert.deepEqual(product.fields, {
    name: "Onyx Thunder", dimensions: "79x260cm", finish: "Polish", thickness: "15mm", material: "Color body",
  });
  assert.match(product.evidence, /79x26Ocm/);
  assert.deepEqual(extractPage("Cutout Design\nSize - 79x260cm\nThickness - 15mm"), []);
});

test("real manufacturer-style PDF yields a product, source preview and embedded image", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-test-"));
  const assets = [];
  const progress = [];
  try {
    const { pages, candidates } = await extractPdf(resolve("tmp/pdfs/vizora-catalog-sample.pdf"), work, { brand: "Test hint" },
      async (kind, name, bytes, mime) => {
        assets.push({ kind, name, length: bytes.length, mime });
        return kind + "/" + name;
      }, async value => { progress.push(value); });
    assert.equal(pages, 3);
    assert.deepEqual(progress, [33, 66, 99]);
    assert.equal(candidates.length, 1);
    const [candidate] = candidates;
    assert.equal(candidate.page, 3);
    assert.equal(candidate.fields.sku, "RAIL-01");
    assert.equal(candidate.fields.name, "FLUTED STONE RAILING");
    assert.match(candidate.fields.material, /stone veneer/i);
    assert.equal(candidate.fields.brand, "Test hint");
    assert.equal(candidate.original.fields.brand, null);
    assert.equal(candidate.original.method, "pdf-text");
    assert.ok(candidate.preview);
    assert.ok(candidate.image);
    assert.deepEqual(assets.map(asset => asset.mime), ["image/jpeg", "image/png"]);
    assert.ok(assets.every(asset => asset.length > 1000));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test("catalogue section titles are matched to contents and viewer printouts are identified", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-sections-test-"));
  const input = join(work, "input.pdf");
  const persist = async (kind, name) => kind + "/" + name;
  const progress = async () => {};
  const render = pages => renderToFile(createElement(Document, null, ...pages.map((text, index) =>
    createElement(Page, { key: index, size: "A5", style: { padding: 32 } },
      createElement(Text, null, text)))), input);
  try {
    await render([
      "CONTENTS\n04 philosophy\n12 sample line\n18 design options",
      "sample line | oak, matt glass",
      "sample line | walnut, clear glass",
    ]);
    const catalogue = await extractPdf(input, work, {}, persist, progress);
    assert.deepEqual(catalogue.candidates.map(item => [item.page, item.fields.name]), [[2, "sample line"]]);

    await render(["catalogue.pdf   1 / 43   56%"]);
    await assert.rejects(extractPdf(input, work, {}, persist, progress), /printout of a PDF viewer/);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test("local OCR reads specs from an image-only PDF", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-ocr-test-"));
  const source = join(work, "source.pdf");
  const raster = join(work, "raster");
  const input = join(work, "scan.pdf");
  const run = promisify(execFile);
  try {
    const lines = ["Quartz Sample", "Size - 79x300cm", "Surface - Polish", "Thickness - 15mm", "Type - Color body"];
    await renderToFile(createElement(Document, null,
      createElement(Page, { size: "A5", style: { padding: 32 } },
        ...lines.map(line => createElement(Text, { key: line, style: { fontSize: 16 } }, line)))), source);
    await run("pdftoppm", ["-scale-to", "1100", "-png", "-singlefile", source, raster]);
    await renderToFile(createElement(Document, null,
      createElement(Page, { size: "A5" },
        createElement(Image, { src: raster + ".png", style: { width: "100%" } }))), input);
    assert.equal((await run("pdftotext", [input, "-"])).stdout.trim(), "");

    const { candidates } = await extractPdf(input, work, {}, async (kind, name) => kind + "/" + name, async () => {});
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0].fields.name, "Quartz Sample");
    assert.equal(candidates[0].fields.dimensions, "79x300cm");
    assert.equal(candidates[0].original.method, "local-ocr");
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
