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
import { captionedAccessories, railingHeader, railingSheet } from "../lib/catalogue/identification.mjs";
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
  const mixed = extractPage("Product: Hinge\nSKU: H-1\nProduct   SKU      Finish    Price\nStone     ST-442             EUR 80 per piece");
  assert.deepEqual(mixed.map(item => item.fields.sku), ["H-1", "ST-442"]);
  assert.equal(mixed[1].fields.finish, undefined);
  assert.equal(mixed[1].fields.price, "80");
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

test("sample PDF yields a product, source preview and unverified embedded image", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-test-"));
  const assets = [];
  const progress = [];
  try {
    const { pages, candidates, previews } = await extractPdf(resolve("tmp/pdfs/vizora-catalog-sample.pdf"), work, { brand: "Test hint" },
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
    assert.equal(candidate.image, null);
    assert.ok(candidate.original.imageOptions.length);
    assert.deepEqual(Object.keys(previews), ["1", "2", "3"]);
    assert.equal(assets.filter(asset => asset.kind === "source").length, 3);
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

test("a resumed extraction skips completed pages and retains their candidate evidence", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-resume-test-"));
  const checkpoints = {};
  const uploads = [];
  const persist = async (kind, name) => { uploads.push(name); return kind + "/" + name; };
  const input = resolve("tmp/pdfs/vizora-catalog-sample.pdf");
  try {
    await assert.rejects(extractPdf(input, work, {}, persist, async () => {}, {
      savePage: async (page, entries) => {
        checkpoints[page] = entries;
        if (page === 3) throw new Error("Worker stopped after checkpoint");
      },
    }), /Worker stopped after checkpoint/);
    assert.ok(uploads.length >= 4);
    uploads.length = 0;
    const resumed = await extractPdf(input, work, {}, persist, async () => {}, { checkpoints });
    assert.deepEqual(uploads, []);
    assert.equal(resumed.candidates[0].original.sources[0].page, 3);
    assert.ok(resumed.candidates[0].original.imageOptions.length);
    assert.deepEqual(Object.keys(resumed.previews), ["1", "2", "3"]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test("scanned railing sheets require product specifications and retain the printed SKU format", () => {
  const scan = [
    "| BRCV 85141 (B)", "TRUE LINE", "® Top Mounted Bracket System with continuous cover profile.",
    "@ Suitable for 12mm to 17.52mm Glass Thickness.", "® This Product can support glass height upto 1100 mm.",
    "® Available Finish : Shot Blast / Anodize / PVDF", "Aluminium 6063 T6", "BR 85141",
  ].join("\n");
  const sheet = railingSheet(scan);
  assert.equal(sheet.fields.name, "Top Mounted Bracket System with continuous cover profile");
  assert.equal(sheet.fields.material, "Aluminium 6063 T6");
  assert.equal(railingHeader("| BRCV 85141 (B)"), "BRCV 85141 (B)");
  assert.equal(railingHeader("SP2"), "SP 2");
  assert.equal(railingHeader("2026"), null);
  assert.equal(railingSheet("CPT 45121\nContinue Profile Top Mounted Fitting System.\nSuitable for 12mm Glass Thickness.")
    ?.fields.name, "Continue Profile Top Mounted Fitting System");
  assert.equal(railingSheet("INDEX\nBRCV 85141 (B)\nTop Mounted Bracket System\n12"), null);
});

test("scanned accessory grids extract separate products from labelled captions", () => {
  const grid = captionedAccessories("BATHROOM\nDOUBLE SOAP DISH - SD 212\nTOOTHBRUSH HOLDER - TH 204");
  assert.deepEqual(grid.map(record => record.fields.sku), ["SD 212", "TH 204"]);
  assert.deepEqual(captionedAccessories("AVAILABLE FINISHES\nSILVER BLAST - SB 212\nWOOD - WD 214"), []);
});

test("image-only railing sheet yields a review candidate from the heading and specs", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-railing-test-"));
  const source = join(work, "source.pdf");
  const raster = join(work, "raster");
  const input = join(work, "scan.pdf");
  try {
    await renderToFile(createElement(Document, null,
      createElement(Page, { size: "A5", style: { paddingLeft: 23, paddingTop: 15 } },
        createElement(Text, { style: { fontSize: 16, marginBottom: 110 } }, "RB 4012 (B)"),
        createElement(Text, { style: { fontSize: 13 } },
          "Top Mounted Bracket System\nSuitable for 12 mm Glass Thickness.\nAluminium 6063 T6"),
      )), source);
    await promisify(execFile)("pdftoppm", ["-scale-to", "1500", "-png", "-singlefile", source, raster]);
    await renderToFile(createElement(Document, null,
      createElement(Page, { size: "A5" },
        createElement(Image, { src: raster + ".png", style: { width: "100%" } }))), input);
    const result = await extractPdf(input, work, {}, async (kind, name) => kind + "/" + name, async () => {});
    assert.deepEqual(result.issues, []);
    assert.equal(result.candidates.length, 1);
    const [candidate] = result.candidates;
    assert.equal(candidate.fields.sku, "RB 4012 (B)");
    assert.equal(candidate.fields.subcategory, "Railings");
    assert.equal(candidate.original.method, "local-ocr");
    assert.match(candidate.fields.specifications, /12 mm Glass Thickness/i);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});


test("commercial information keeps supplier evidence and ambiguous prices", () => {
  const [priced, ambiguous] = extractPage(`Product: Door
SKU: D-1
Supplier: Acme
Price: INR 1,250.50 per sq ft
Product: Slab
Price: $100–$150`);
  assert.equal(priced.fields.price, "1250.50");
  assert.equal(priced.fields.currency, "INR");
  assert.equal(priced.fields.pricingUnit, "sq ft");
  assert.equal(priced.fields.brand, "Acme");
  assert.match(priced.evidence, /Price: INR 1,250.50 per sq ft/);
  assert.equal(ambiguous.fields.price, "$100–$150");
  assert.equal(ambiguous.fields.currency, undefined);
});

test("a failed preview does not hide the candidate or other pages", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-preview-failure-"));
  try {
    const result = await extractPdf(resolve("tmp/pdfs/vizora-catalog-sample.pdf"), work, {},
      async (kind, name) => {
        if (kind === "source" && name === "page-3.jpg") throw new Error("Fixture storage failure");
        return kind + "/" + name;
      }, async () => {});
    assert.equal(result.candidates[0].page, 3);
    assert.equal(result.candidates[0].preview, null);
    assert.deepEqual(Object.keys(result.previews), ["1", "2"]);
    assert.deepEqual(result.issues.map(({ page, step }) => [page, step]), [[3, "preview"]]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test("a field over the supported limit keeps the candidate and its source evidence", async () => {
  const work = await mkdtemp(join(tmpdir(), "catalogue-field-failure-"));
  const input = join(work, "oversize-field.pdf");
  try {
    const size = "A4";
    const value = "red".repeat(170);
    await renderToFile(createElement(Document, null, createElement(Page, { size, orientation: "landscape" },
      createElement(Text, { style: { fontSize: 2 } }, `Product: Countertop\nSKU: CPT-10\nColour: ${value}`))), input);
    const result = await extractPdf(input, work, {}, async (kind, name) => kind + "/" + name, async () => {});
    assert.equal(result.candidates[0].fields.sku, "CPT-10");
    assert.equal(result.candidates[0].fields.colour, null);
    assert.deepEqual(result.candidates[0].original.failedFields, ["colour"]);
    assert.ok(result.candidates[0].original.evidence.includes(value));
    assert.deepEqual(result.issues.map(({ page, ordinal, step }) => [page, ordinal, step]), [[1, 0, "fields"]]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
