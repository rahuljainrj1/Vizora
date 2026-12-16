import { classifyProduct } from "../../identification.mjs";
import { type Context, type RecordInput, ordered, joined } from "../types";
import type { Line, Box } from "../pdf-reader";
export function price(text: string) {
  const match = text.match(
    /(₹|INR|Rs\.?|USD|\$|£|€)\s*([\d,]+(?:\.\d+)?)\s*(?:\/|per)?\s*(sq\.?\s*ft|RFT|sq\.?\s*m|piece|pcs?|each|kg|m²)?/i,
  );
  if (!match) return {};
  return {
    price: match[2].replaceAll(",", ""),
    currency: /₹|rs|inr/i.test(match[1])
      ? "INR"
      : match[1] === "$"
        ? "USD"
        : match[1] === "€"
          ? "EUR"
          : match[1] === "£"
            ? "GBP"
            : match[1],
    pricingUnit: match[3],
  };
}
export function rows(lines: Line[]) {
  const groups: Line[][] = [];
  for (const l of ordered(lines)) {
    const last = groups.at(-1);
    if (last && Math.abs(l.box[1] - last[0].box[1]) <= 4) last.push(l);
    else groups.push([l]);
  }
  return groups;
}
export function table({ layout }: Context): RecordInput[] {
  const groups = rows(layout.lines),
    out: RecordInput[] = [];
  const header = groups.findIndex(
    (row) =>
      row.some((l) => /^(sku|code|item no\.?)$/i.test(l.text)) && row.some((l) => /price|mrp/i.test(l.text)),
  );
  if (header < 0) return [];
  const columns = groups[header];
  for (const row of groups.slice(header + 1)) {
    const read = (rx: RegExp) => {
      const i = columns.findIndex((l) => rx.test(l.text));
      if (i < 0) return;
      return joined(
        row.filter((l) => l.box[0] >= columns[i].box[0] - 10 && l.box[0] < (columns[i + 1]?.box[0] ?? 1011) - 10),
      );
    };
    const sku = read(/^(sku|code|item no)/i),
      name = read(/name|product|description/i);
    if (!sku || !name) continue;
    const category = classifyProduct({ name, category: read(/^category$/i) });
    const amount = read(/price|mrp/i) ?? "";
    const money = price(amount);
    const box: Box = [row[0].box[0], row[0].box[1], row.at(-1)!.box[2], Math.max(...row.map((l) => l.box[3]))];
    out.push({
      page: layout.page,
      box,
      method: "table",
      fields: {
        sku,
        name,
        category: category?.category,
        subcategory: category?.subcategory,
        ...money,
        dimensions: read(/size|dimension/i),
        finish: read(/finish/i),
      },
      evidence: joined(row),
      warnings: money.price ? [] : ["Unclear table price"],
      verified: !layout.scan && layout.images.length === 0,
    });
  }
  return out;
}
