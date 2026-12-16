import { ordered, joined, type Context, type RecordInput } from "../types";
import { price } from "./table";
import { option } from "./swatch";
export function grid(ctx: Context) {
  const { layout, header } = ctx;
  const out: RecordInput[] = [];
  const images = layout.images.filter(([x, y, r, b]) => r - x >= 35 && r - x < 470 && b - y >= 35);
  // Vector fills have no image operator. Recover missing cells from repeated label offsets.
  const template = images.find(
    (p) =>
      images.filter((q) => Math.abs(q[2] - q[0] - p[2] + p[0]) < 4 && Math.abs(q[3] - q[1] - p[3] + p[1]) < 4)
        .length >= 10 && option(ctx, p),
  );
  if (template) {
    const [x, y, r, b] = template;
    const sample = layout.lines.find(
      (l) => l.box[0] >= x && l.box[0] < r && l.box[1] > y + (b - y) * 0.65 && l.box[1] < b,
    );
    if (sample) {
      const dx = sample.box[0] - x,
        dy = sample.box[1] - y;
      for (const l of layout.lines
        .filter((l) => l.size === sample.size && l.text.length <= 24)
        .sort((a, b) => b.box[1] - a.box[1])) {
        const left = l.box[0] - dx,
          top = l.box[1] - dy;
        if (layout.lines.some((t) => Math.abs(t.box[1] - l.box[1]) < 6 && t.text === "use:")) continue;
        if (
          left < 0 ||
          top < 0 ||
          left + r - x > 1000 ||
          top + b - y > 1000 ||
          images.some((p) => Math.abs(p[0] - left) < 8 && Math.abs(p[1] - top) < 22)
        )
          continue;
        if (
          images.some((p) => Math.abs(p[0] - left) < 5 && Math.abs(p[2] - p[0] - r + x) < 5) &&
          layout.lines.filter((t) => Math.abs(t.box[1] - l.box[1]) < 4 && t.size === l.size).length >= 3
        )
          images.push([left, top, left + r - x, top + b - y]);
      }
    }
  }
  for (const photo of images) {
    const [x, y, r, b] = photo;
    const peers = images.filter(([a, c, d, e]) => Math.abs(d - a - r + x) < 9 && Math.abs(e - c - b + y) < 9);
    if (peers.length < 3) continue;
    const bottom = Math.min(
      b + 105,
      ...peers.filter((p) => Math.abs(p[0] - x) < 12 && p[1] >= b - 3).map((p) => p[1]),
    );
    const below = ordered(
      layout.lines.filter((l) => Math.abs(l.box[0] - x) < 12 && l.box[1] >= b - 2 && l.box[1] < bottom - 2),
    );
    const [first, second] = below.map((l) => l.text);
    const code = first?.match(/^([A-Z]*\d[\w-]*)\s+([A-Z]{1,5})$/);
    const sku = below
      .find((l) => /^(code|sku|model)\s*:/i.test(l.text))
      ?.text.split(":")[1]
      ?.trim();
    if ((code && second) || sku) {
      const evidence = joined(below);
      const tile = header.some((s) => /tiles?\b/i.test(s));
      const brand = header[0],
        collection = header[1]?.replace(/\s+\d+\/\d+$/, "");
      out.push({
        page: layout.page,
        box: [x, y, r, bottom],
        photo,
        method: code ? "swatch" : "grid",
        verified: true,
        evidence: [brand, collection, evidence].filter(Boolean).join("\n"),
        fields: {
          name: code ? second : first,
          sku: code?.[1] ?? sku,
          brand,
          collection,
          category: tile ? "Flooring" : code ? "Cabinet Finishes" : undefined,
          finish:
            code?.[2] ??
            below
              .find((l) => /^finish:/i.test(l.text))
              ?.text.split(":")[1]
              .trim(),
          dimensions: below
            .find((l) => /^(size|dimensions):/i.test(l.text))
            ?.text.split(":")[1]
            .trim(),
          ...price(evidence),
        },
      });
      continue;
    }
    const overlay = option(ctx, photo);
    if (overlay) {
      out.push(overlay);
      continue;
    }
    const side = ordered(
      layout.lines.filter((l) => l.box[0] >= r - 1 && l.box[0] < r + 25 && l.box[1] >= y && l.box[1] < b),
    );
    if (side.length >= 2 && /^[A-Z][A-Z\d, -]{1,24}$/.test(side[0].text)) {
      const detail = side.slice(1).map((l) => l.text);
      const name = detail.some((s) => /mechanism/i.test(s)) ? detail.join(" ") : detail[0];
      out.push({
        page: layout.page,
        box: [x, y, Math.max(...side.map((l) => l.box[2])), b],
        photo,
        method: "side",
        verified: true,
        fields: {
          sku: side[0].text,
          name,
          category: "Hardware",
          specifications: detail.join("\n"),
          finish: detail.find((s) => /finish/i.test(s)),
        },
        evidence: joined(side),
      });
    }
  }
  return out;
}
