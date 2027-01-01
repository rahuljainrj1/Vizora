import { z } from "zod";

export const maxPdfBytes = 20 * 1024 * 1024;
export function pdfError({ name = "", size = 0, type = "" }) {
  if (!/\.pdf$/i.test(name) || !["", "application/pdf", "application/octet-stream"].includes(type)) return "Choose a PDF file.";
  if (!size) return "This PDF is empty. Choose a PDF up to 20 MB.";
  if (size > maxPdfBytes) return "This PDF exceeds the 20 MB limit. Compress it or split it into smaller PDFs.";
  return null;
}

export const fieldLabels = {
  name: "Product name", sku: "SKU", brand: "Brand", manufacturer: "Manufacturer",
  collection: "Collection", model: "Model", productType: "Product type",
  marketingDescription: "Marketing description", technicalDescription: "Technical description",
  shape: "Shape", weight: "Weight", minimumOrder: "Minimum order quantity", availability: "Availability",
  variantName: "Variant name", variantSku: "Variant SKU", variantCode: "Variant code",
  colourOptions: "Colour options", finishOptions: "Finish options", sizeOptions: "Size options",
  materialOptions: "Material options", otherOptions: "Other options",
  variants: "Variants", tags: "Tags", category: "Category", subcategory: "Subcategory",
  material: "Material", colour: "Colour", finish: "Finish", texture: "Texture",
  pattern: "Pattern", appearance: "Surface appearance", dimensions: "Dimensions",
  thickness: "Thickness", length: "Length", width: "Width", height: "Height",
  unit: "Unit", price: "Price", currency: "Currency", pricingUnit: "Pricing unit", description: "Description", specifications: "Specifications",
};

const optional = z.string().trim().max(500).nullable().optional().transform(value => value || null);
const long = z.string().trim().max(8000).nullable().optional().transform(value => value || null);
export const fieldsSchema = z.object({
  name: optional, sku: optional, brand: optional, manufacturer: optional,
  collection: optional, model: optional, productType: optional,
  marketingDescription: long, technicalDescription: long, shape: optional, weight: optional, minimumOrder: optional,
  availability: optional, variantName: optional, variantSku: optional, variantCode: optional, colourOptions: optional,
  finishOptions: optional, sizeOptions: optional, materialOptions: optional, otherOptions: optional,
  variants: long, tags: optional, category: optional, subcategory: optional, material: optional,
  colour: optional, finish: optional, texture: optional, pattern: optional,
  appearance: optional, dimensions: optional, thickness: optional, length: optional,
  width: optional, height: optional, unit: optional, price: optional, currency: optional, pricingUnit: optional, description: long, specifications: long,
});

export const hintsSchema = z.object({
  brand: optional, category: optional, catalogueName: optional, collection: optional,
});

export function categorySurfaces(category = "") {
  const rules = {
    cabinet: /\b(?:cabinet(?:ry|s)?|door|wood|laminate|colou?r) finishes?\b|\bcabinet(?:ry|s)?\b/i,
    countertop: /\b(?:(?:counter|work)tops?|(?:quartz|granite|marble) slabs?|solid surfaces?)\b/i,
    floor: /\b(?:floor(?:ing)?|floor tiles?)\b/i,
    wall: /\b(?:paints?|wall ?coverings?|wall ?papers?|wall panels?)\b/i,
    backsplash: /\bbacksplash(?:es)?\b|\b(?:ceramic|porcelain|stone) tiles?\b/i,
  };
  return Object.entries(rules).filter(([surface, pattern]) => pattern.test(category) &&
    (surface !== "backsplash" || !/\bfloor(?:ing)?\b/i.test(category) || /\bbacksplash/i.test(category)))
    .map(([surface]) => surface);
}

const labels = { product: "name", "product name": "name", "model no": "sku",
  "model number": "sku", "product code": "sku", "item code": "sku", "order code": "sku",
  supplier: "brand", "supplier name": "brand", "pricing unit": "pricingUnit", "price unit": "pricingUnit",
  "unit price": "price", "list price": "price", "material type": "material", color: "colour", "product type": "productType", type: "productType",
  "technical specifications": "specifications", "surface appearance": "appearance",
  "available variants": "variants", "available colours": "variants", "available colors": "variants" };

const missingValue = /^(?:n\/?a|unknown|not applicable|not specified|[-–—]+)$/i;

const referenceName = /^(?:installation (?:guide|instructions?|example)|technical drawing|dimension drawing|room layout|kitchen layout|design example|lifestyle (?:photo|image)|colour chart|color chart|material swatches|contents)\b/i;

export function extractPage(text) {
  return parsePage(text).map(product => {
    const { fields } = product;
    const price = /^(?:(INR|USD|EUR|GBP|₹|€|£)\s*)?(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?:\s*(INR|USD|EUR|GBP))?(?:\s*(?:per\s+|\/\s*)(sq\.?\s*ft|sq\.?\s*m|running (?:foot|feet)|linear (?:foot|feet)|piece|pc|each))?$/i.exec(fields.price ?? "");
    if (price && !(price[1] && price[3])) {
      const symbol = price[1] ?? price[3];
      const currency = ({ "₹": "INR", "€": "EUR", "£": "GBP" })[symbol] ?? symbol?.toUpperCase();
      fields.price = price[2].replaceAll(",", "");
      fields.currency ??= currency;
      fields.pricingUnit ??= price[4];
    }
    return product;
  }).filter(({ fields }) => !referenceName.test(fields.name ?? ""));
}

function parsePage(text) {
  const rows = text.split("\n").map(line => line.trim()).filter(Boolean);
  const products = [];
  let fields = {};
  let evidence = [];
  const push = () => {
    if (fields.name || fields.sku) products.push({ fields, evidence: evidence.join("\n") });
    fields = {};
    evidence = [];
  };
  for (const row of rows) {
    const match = row.match(/^([a-z][a-z /.-]{1,30})\s*:\s*(.+)$/i);
    if (!match) continue;
    const label = match[1].trim().toLowerCase();
    const key = labels[label] ?? label;
    if (!Object.hasOwn(fieldLabels, key)) continue;
    if ((key === "sku" && fields.sku) || (key === "name" && fields.name)) push();
    if (missingValue.test(match[2].trim())) continue;
    fields[key] = match[2].trim();
    evidence.push(row);
  }
  push();

  for (const [index, row] of rows.entries()) {
    const headings = [...row.matchAll(/\S+(?: \S+)*/g)];
    const columns = headings.map(heading => heading[0]);
    const skuIndex = columns.findIndex(value => /^(?:sku|product code|item code|order code|model no\.?|model number)$/i.test(value));
    const nameIndex = columns.findIndex(value => /^(?:product(?: name)?|name)$/i.test(value));
    if (skuIndex < 0 || nameIndex < 0) continue;
    for (const item of rows.slice(index + 1)) {
      if (/^[a-z][a-z /.-]{1,30}\s*:/i.test(item)) break;
      let values = item.split(/\s{2,}/);
      if (values.length !== columns.length) {
        // Empty cells collapse whitespace. Use aligned headers only if no boundary cuts a token.
        if (values.length < 2 || headings.slice(1).some(({ index }) =>
          /\S/.test(item[index - 1] ?? "") && /\S/.test(item[index] ?? ""))) break;
        values = headings.map((heading, column) => item.slice(heading.index, headings[column + 1]?.index).trim());
      }
      if (!values[nameIndex] || !/[a-z0-9]/i.test(values[skuIndex]) || missingValue.test(values[skuIndex])) break;
      if (values.every((value, column) => value.toLowerCase() === columns[column].toLowerCase())) break;
      const fields = Object.fromEntries(columns.flatMap((label, position) => {
        const key = position === skuIndex ? "sku" : position === nameIndex ? "name" : labels[label.toLowerCase()] ?? label.toLowerCase();
        return Object.hasOwn(fieldLabels, key) && values[position] && !missingValue.test(values[position])
          ? [[key, values[position]]] : [];
      }));
      products.push({ fields, evidence: row + "\n" + item });
    }
  }
  if (products.length) return products;
  const top = text.split("\n").filter(line => line.trim()).slice(0, 2);
  const first = top[0]?.trim().split(/\s{2,}/);
  const nextTitle = /^\s{12,}([A-Z][A-Z &/-]{5,})$/.exec(top[1] ?? "")?.[1];
  const title = first?.[1] || nextTitle;
  if (first && first.length <= 2 && /^[A-Z][A-Z0-9]*[-/][A-Z0-9/-]*\d[A-Z0-9/-]*$/.test(first[0]) && title) {
    const fields = { sku: first[0], name: title };
    const evidence = first.length === 1 ? top : [top[0]];
    for (const line of rows) {
      const bullet = /^[-•] (.+?) (material|finish)(?:\s{2,}.*)?$/i.exec(line);
      if (bullet && !fields[bullet[2].toLowerCase()]) {
        fields[bullet[2].toLowerCase()] = bullet[1];
        evidence.push(line);
      }
    }
    return [{ fields, evidence: evidence.join("\n") }];
  }

  // Slab catalogues often print an unlabelled product name above a compact spec block.
  const specLine = /^(size|dimensions|surface|finish|thickness|type|random pattern)\s*[:–—-]\s*(\S.{0,199})$/i;
  const specKeys = { size: "dimensions", dimensions: "dimensions", surface: "finish", finish: "finish",
    thickness: "thickness", type: "material", "random pattern": "pattern" };
  for (let index = 1; index < rows.length; index++) {
    if (!specLine.test(rows[index]) || specLine.test(rows[index - 1])) continue;
    const titleIndex = rows.slice(Math.max(0, index - 4), index).findLastIndex(line =>
      /^[\p{L}\d][\p{L}\d &'()./+–-]{3,79}$/u.test(line) && /\p{L}{3}/u.test(line) &&
      !/^(?:scan\b|size\b|dimensions\b|surface\b|finish\b|thickness\b|type\b|random pattern\b)/i.test(line));
    if (titleIndex < 0) continue;
    const name = rows[Math.max(0, index - 4) + titleIndex];
    const slab = { name };
    const source = [name];
    for (const line of rows.slice(index, index + 6)) {
      const spec = specLine.exec(line);
      if (!spec) break;
      const key = specKeys[spec[1].toLowerCase()];
      if (slab[key]) break;
      slab[key] = spec[2];
      source.push(line);
    }
    slab.dimensions = slab.dimensions?.replace(/\d[\dO]*(?=\s*(?:mm|cm|m)\b)/gi,
      value => value.replace(/o/gi, "0"));
    if (!/\b\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|m)\b/i.test(slab.dimensions ?? "")) continue;
    if (!/^\d+(?:[.,]\d+)?\s*(?:mm|cm|m)$/i.test(slab.thickness ?? "") ||
      (!slab.finish && !slab.material)) continue;
    products.push({ fields: slab, evidence: source.join("\n") });
  }
  if (products.length) return products;

  // Brochure spreads can identify a product through a heading or repeated
  // translated captions. Require the spread numbering and supporting copy.
  const [folio, heading, ...copy] = text.split("\n").filter(line => line.trim());
  const numbers = /^\s*(\d{1,3})\s+(\d{1,3})\s*$/.exec(folio ?? "");
  if (!numbers || Number(numbers[2]) !== Number(numbers[1]) + 1) return [];

  const brochureTitle = /^ {12,}([A-Z]+(?:[ -][A-Z]+)*)\s*$/.exec(heading ?? "");
  const parallelCopy = copy.filter(line => /\p{L}.{15,} {3,}\p{L}.{15,}/u.test(line));
  if (brochureTitle && parallelCopy.length >= 3) {
    return [{ fields: { name: brochureTitle[1] }, evidence: [brochureTitle[1], ...copy.slice(0, 3)].join("\n"), brochure: true }];
  }

  const caption = /^([\p{Lu}][\p{L}]{2,30}) - (.{15,})$/u.exec(heading?.trim() ?? "");
  if (caption) {
    const repeated = copy.filter(line => line.trim().startsWith(caption[1] + " - "));
    if (repeated.length >= 2) {
      return [{ fields: { name: caption[1] }, evidence: [heading, ...repeated].join("\n"), brochure: true }];
    }
  }
  return [];
}
