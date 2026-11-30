import { z } from "zod";

export const maxPdfBytes = 20 * 1024 * 1024;
export function pdfError({ name = "", size = 0, type = "" }) {
  if (!/\.pdf$/i.test(name) || !["", "application/pdf", "application/octet-stream"].includes(type)) return "Choose a PDF file.";
  if (!size || size > maxPdfBytes) return "PDFs must be between 1 byte and 20 MB.";
  return null;
}

export const fieldLabels = {
  name: "Product name", sku: "SKU", brand: "Brand", manufacturer: "Manufacturer",
  collection: "Collection", category: "Category", subcategory: "Subcategory",
  material: "Material", colour: "Colour", finish: "Finish", texture: "Texture",
  pattern: "Pattern", appearance: "Surface appearance", dimensions: "Dimensions",
  thickness: "Thickness", length: "Length", width: "Width", height: "Height",
  unit: "Unit", description: "Description", specifications: "Specifications",
};

const optional = z.string().trim().max(500).nullable().optional().transform(value => value || null);
const long = z.string().trim().max(8000).nullable().optional().transform(value => value || null);
export const fieldsSchema = z.object({
  name: optional, sku: optional, brand: optional, manufacturer: optional,
  collection: optional, category: optional, subcategory: optional, material: optional,
  colour: optional, finish: optional, texture: optional, pattern: optional,
  appearance: optional, dimensions: optional, thickness: optional, length: optional,
  width: optional, height: optional, unit: optional, description: long, specifications: long,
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

export function extractPage(text) {
  const rows = text.split("\n").map(line => line.trim()).filter(Boolean);
  const products = [];
  let fields = {};
  let evidence = [];
  const push = () => {
    if (fields.name || fields.sku) products.push({ fields, evidence: evidence.join("\n") });
    fields = {};
    evidence = [];
  };
  const aliases = { product: "name", "product name": "name", model: "sku", "model no": "sku",
    "product code": "sku", "item code": "sku", "material type": "material", color: "colour",
    "technical specifications": "specifications", "surface appearance": "appearance" };
  for (const row of rows) {
    const match = row.match(/^([a-z][a-z /.-]{1,30})\s*:\s*(.+)$/i);
    if (!match) continue;
    const label = match[1].trim().toLowerCase();
    const key = aliases[label] ?? label;
    if (!Object.hasOwn(fieldLabels, key)) continue;
    if ((key === "sku" && fields.sku) || (key === "name" && fields.name)) push();
    fields[key] = match[2].trim();
    evidence.push(row);
  }
  push();
  if (products.length) return products;

  for (const [index, row] of rows.entries()) {
    const columns = row.split(/\s{2,}/);
    const skuIndex = columns.findIndex(value => /^(?:sku|product code|model)$/i.test(value));
    const nameIndex = columns.findIndex(value => /^(?:product(?: name)?|name)$/i.test(value));
    if (skuIndex < 0 || nameIndex < 0) continue;
    for (const item of rows.slice(index + 1)) {
      const values = item.split(/\s{2,}/);
      if (values.length !== columns.length || !/[a-z0-9]/i.test(values[skuIndex])) break;
      const fields = Object.fromEntries(columns.flatMap((label, position) => {
        const key = position === skuIndex ? "sku" : position === nameIndex ? "name" : label.toLowerCase();
        return Object.hasOwn(fieldLabels, key) ? [[key, values[position]]] : [];
      }));
      products.push({ fields, evidence: row + "\n" + item });
    }
    if (products.length) return products;
  }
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
  return [];
}
