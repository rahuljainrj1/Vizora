import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement as el } from "react";
import { Document, Image, Page, Text, View, renderToFile } from "@react-pdf/renderer";
import sharp from "sharp";
import { extractPdf } from "./catalogue-extractor.mjs";

const work = await mkdtemp(join(tmpdir(), "vizora-catalogue-eval-"));
const [, , baselinePath, supplierPdf] = process.argv;
const supplier = supplierPdf ? [{
  file: resolve(supplierPdf),
  products: [
    { page: 1, name: "Futura Self-closing 65500 - Concealed runner", sku: null,
      category: "Hardware", subcategory: "Drawer Systems", sourcePages: [1, 2],
      variantSkus: ["1065500250200", "1065500270200", "1065500300200", "1065500350200", "1065500400200",
        "1065500450200", "1065500470200", "1065500500200", "1065500550200", "1065500600200"],
      imageDigest: "0b9b5f6aa9fa48705ccc8f0edc3c2471fffef7602bc3eac5d80651066b6224ab", attributes: { model: "65500", finish: "bright zinc-plated" } },
    { page: 2, name: "Clip", sku: "1071000010100", category: "Hardware", subcategory: "Drawer Systems",
      imageDigest: "6ecde297b79ca9d41e0da1fae7052eeecc9ea2054765ec8547907beaf9ad388a" },
    { page: 2, name: "Clip", sku: "1075000010100", category: "Hardware", subcategory: "Drawer Systems",
      imageDigest: "7a1a7986a71753b473b14cc60a4a62073476ac04cca95a8d640751841fe4cf8c" },
  ],
}] : [];
const baseline = baselinePath ? (await import(pathToFileURL(resolve(baselinePath)).href)).extractPdf : null;
const text = (value, props = {}) => el(Text, { style: { fontSize: 13, ...props } }, value);
const page = (...children) => el(Page, { size: "A5", style: { padding: 30 } }, ...children);
const render = (name, pages) => renderToFile(el(Document, null, ...pages), join(work, name + ".pdf"));
const compare = (left, right) => String(left ?? "").trim().toLowerCase() === String(right ?? "").trim().toLowerCase();

try {
  const colors = { red: "#e51926", blue: "#1154ba" };
  for (const [name, background] of Object.entries(colors)) {
    await sharp({ create: { width: 120, height: 85, channels: 3, background } }).png().toFile(join(work, name + ".png"));
  }
  const card = (name, sku, color) => el(View, { key: sku, style: { width: 165, marginBottom: 16 } },
    el(Image, { src: join(work, color + ".png"), style: { width: 120, height: 85 } }),
    text(`Product: ${name}\nSKU: ${sku}`));
  await render("mixed", [
    page(text("Product: Installation Guide\nSKU: GUIDE-1")),
    page(card("Concealed Hinge", "HINGE-1", "red"), card("Pantry Cabinet", "CAB-2", "blue")),
    page(text([
      ["Product Name", "Item Code", "Color", "Price"],
      ["Quartz Slab", "Q1", "White", "INR 450 per sq ft"],
      ["Vinyl Plank", "F2", "Oak", "EUR 20 per piece"],
    ].map(row => row.map((value, index) => index < 3 ? value.padEnd([15, 13, 9][index]) : value).join("")).join("\n"),
    { fontFamily: "Courier", fontSize: 10 })),
    page(text("Product: Concealed Hinge\nSKU: HINGE-1\nMaterial: Steel")),
    page(text("Kitchen inspiration\nA look at our latest interiors")),
    page(text("Product: Drawer Runner\nModel: Glide 50\nSKU: GL-50-B\nColour: Black\nProduct: Drawer Runner\nModel: Glide 50\nSKU: GL-50-W\nColour: White")),
  ]);
  await render("scan-source", [
    page(text("Quartz Sample\nSize - 79x300cm\nSurface - Polish\nThickness - 15mm\nType - Color body")),
    page(text("Product: Quartz Worktop\nSKU: SCAN-77\nMaterial: Quartz\nPrice: EUR 80 per piece", { fontSize: 16 })),
  ]);
  const raster = join(work, "scan");
  execFileSync("pdftoppm", ["-scale-to", "1500", "-png", join(work, "scan-source.pdf"), raster]);
  await render("scan", [1, 2].map(number => page(el(Image, { src: raster + "-" + number + ".png", style: { width: "100%" } }))));

  await render("duplicates", [page(text("Product: Concealed Hinge\nSKU: DUP-1\nProduct: Cabinet Hinge\nSKU: dup-1"))]);
  await writeFile(join(work, "corrupt.pdf"), "%PDF-1.4\ntruncated body");
  // Explicit expectations for the checked-in PDF and the authored fixtures.
  const cases = [
    { file: resolve("tmp/pdfs/vizora-catalog-sample.pdf"), products: [
      { page: 3, name: "Fluted Stone Railing", sku: "RAIL-01", category: "Fixtures", subcategory: "Railings",
        attributes: { material: "Stone veneer over metal frame" }, image: null },
    ] },
    { file: join(work, "mixed.pdf"), products: [
      { page: 2, pages: [2, 4], name: "Concealed Hinge", sku: "HINGE-1", category: "Hardware", subcategory: "Hinges",
        attributes: { material: "Steel" }, image: "red" },
      { page: 2, name: "Pantry Cabinet", sku: "CAB-2", category: "Cabinets", subcategory: "Tall Units", image: "blue" },
      { page: 3, name: "Quartz Slab", sku: "Q1", category: "Countertops", subcategory: "Slabs", attributes: { colour: "White" }, commercial: { price: "450", currency: "INR", pricingUnit: "sq ft" } },
      { page: 3, name: "Vinyl Plank", sku: "F2", category: "Flooring", subcategory: "Floor Planks", attributes: { colour: "Oak" }, commercial: { price: "20", currency: "EUR", pricingUnit: "piece" } },
      { page: 6, name: "Drawer Runner", sku: null, category: "Hardware", subcategory: "Drawer Systems",
        attributes: { model: "Glide 50", variants: "GL-50-B | Black\nGL-50-W | White" } },
    ], duplicatePairs: [{ name: "Concealed Hinge", pages: [2, 4], same: true },
      { name: "Pantry Cabinet", pages: [2, 4], same: false }] },
    { file: join(work, "duplicates.pdf"), products: [
      { page: 1, name: "Concealed Hinge", sku: "DUP-1", category: "Hardware", subcategory: "Hinges", attributes: { finish: null } },
      { page: 1, name: "Cabinet Hinge", sku: "dup-1", category: "Hardware", subcategory: "Hinges" },
    ], conflictingSku: "dup-1" },
    { file: resolve("tmp/pdfs/vizora-catalog-sample.pdf"), previewFailure: 3, products: [
      { page: 3, name: "Fluted Stone Railing", sku: "RAIL-01", category: "Fixtures", subcategory: "Railings" },
    ] },
    { file: join(work, "corrupt.pdf"), rejects: true, products: [] },
    { file: join(work, "scan.pdf"), scanned: true, products: [
      { page: 1, name: "Quartz Sample", sku: null, category: null, subcategory: null,
        attributes: { dimensions: "79x300cm", thickness: "15mm", finish: "Polish" }, image: null },
      { page: 2, name: "Quartz Worktop", sku: "SCAN-77", category: "Countertops", subcategory: "Worktops",
        attributes: { material: "Quartz" }, commercial: { price: "80", currency: "EUR", pricingUnit: "piece" }, image: null },
    ] },
  ];

  async function score(fixtures, extract, version) {
    const counts = { predicted: 0, expected: 0, matched: 0, failures: 0, pageOrProductIssues: 0 };
    const metrics = Object.fromEntries(["category", "sku", "attribute", "commercial", "image", "duplicate", "pageFailure", "corrupt"].map(key => [key, [0, 0]]));
    const record = (key, correct) => { metrics[key][0] += Number(correct); metrics[key][1]++; };
    for (const [index, fixture] of fixtures.entries()) {
      const scratch = join(work, `${version}-${index}`);
      await mkdir(scratch);
      const assets = new Map();
      let rows = [];
      let rejected = false;
      try {
        const extraction = await extract(fixture.file, scratch, {}, async (kind, name, bytes) => {
          if (kind === "source" && name === `page-${fixture.previewFailure}.jpg`) throw new Error("Fixture failure");
          assets.set(name, bytes);
          return name;
        }, async () => {});
        rows = extraction.candidates;
        counts.pageOrProductIssues += extraction.issues?.length ?? 0;
        if (fixture.previewFailure) record("pageFailure", extraction.issues?.some(issue =>
          issue.page === fixture.previewFailure && issue.step === "preview") && !!rows.length);
      } catch (error) {
        rejected = true;
        if (!fixture.rejects) counts.failures++;
        if (!fixture.rejects) console.error(`Evaluation failed on ${version} fixture ${index + 1}`, error.message);
      }
      if (fixture.rejects) record("corrupt", rejected);
      if (fixture.conflictingSku) record("duplicate", rows.filter(row => compare(row.fields.sku, fixture.conflictingSku)).length === 2);
      counts.predicted += rows.length;
      counts.expected += fixture.products.length;
      const consumed = new Set();
      for (const expected of fixture.products) {
        const eligible = rows.filter(row => !consumed.has(row) && row.page === expected.page && compare(row.fields.name, expected.name));
        const match = eligible.find(row => compare(row.fields.sku, expected.sku)) ?? eligible[0];
        if (match) {
          consumed.add(match);
          counts.matched++;
        }
        record("category", !!match && compare(match.fields.category, expected.category) && compare(match.fields.subcategory, expected.subcategory));
        record("sku", !!match && compare(match.fields.sku, expected.sku));
        for (const [key, value] of Object.entries(expected.attributes ?? {})) record("attribute", !!match && compare(match.fields[key], value));
        for (const [key, value] of Object.entries(expected.commercial ?? {})) record("commercial", !!match && compare(match.fields[key], value));
        if (expected.variantSkus) record("attribute", expected.variantSkus.join() ===
          match?.fields.variants?.split("\n").map(line => line.split(" | ")[0]).join());
        if (expected.sourcePages) record("attribute", expected.sourcePages.join() ===
          match?.original.sources?.map(source => source.page).join());
        if (expected.imageDigest) {
          const bytes = match?.image && assets.get(match.image);
          const digest = bytes && createHash("sha256").update(await sharp(bytes).removeAlpha().raw().toBuffer()).digest("hex");
          record("image", digest === expected.imageDigest);
        }
        if ("image" in expected) {
          const bytes = match?.image && assets.get(match.image);
          let image = null;
          if (bytes && expected.image) {
            const [r, , b] = await sharp(bytes).resize(1, 1).removeAlpha().raw().toBuffer();
            image = r > b ? "red" : "blue";
          } else if (bytes) image = "unrelated";
          record("image", !!match && image === expected.image);
        }
      }
      for (const pair of fixture.duplicatePairs ?? []) {
        const grouped = rows.some(row => compare(row.fields.name, pair.name) &&
          pair.pages.every(page => row.original.sources?.some(source => source.page === page)));
        record("duplicate", grouped === pair.same);
      }
    }
    return { ...counts,
      precision: `${counts.matched}/${counts.predicted}`, recall: `${counts.matched}/${counts.expected}`,
      ...Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, value.join("/")])),
    };
  }
  const byText = cases.filter(fixture => !fixture.scanned);
  const byScan = cases.filter(fixture => fixture.scanned);
  const textResults = await score(byText, extractPdf, "text-updated");
  const scanResults = await score(byScan, extractPdf, "scan-updated");
  const passes = result => !result.failures && Object.values(result).every(value => {
    if (typeof value !== "string") return true;
    const [correct, expected] = value.split("/");
    return correct === expected;
  });
  console.table({
    ...(baseline ? { textBaseline: await score(byText, baseline, "text-baseline"),
      scanBaseline: await score(byScan, baseline, "scan-baseline") } : {}),
    text: textResults,
    scanned: scanResults,
  });
  if (!passes(textResults) || !passes(scanResults)) process.exitCode = 1;
  if (supplier.length) {
    const supplierResults = await score(supplier, extractPdf, "supplier-updated");
    console.table({
      ...(baseline ? { supplierBaseline: await score(supplier, baseline, "supplier-baseline") } : {}),
      supplierUpdated: supplierResults,
    });
    if (!passes(supplierResults)) process.exitCode = 1;
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
