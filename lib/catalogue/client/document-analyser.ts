import { ordered, type Context, key } from "./types";
import type { Layout } from "./pdf-reader";

export function documentMap(layouts: Layout[]) {
  const frequency = new Map<string, number>();
  const index = new Map<number, NonNullable<Context["index"]>>();
  for (const layout of layouts) {
    const { lines, page } = layout;
    for (const text of new Set(
      lines.filter((l) => l.box[1] < 65 || l.box[1] > 945 || l.size >= 16).map((l) => l.text),
    ))
      frequency.set(text, (frequency.get(text) ?? 0) + 1);
    if (!lines.some((l) => /^(index|contents)$/i.test(l.text))) continue;
    const indexRows = ordered(lines.filter((l) => /^[A-Z]{1,10}[- ]?\d/.test(l.text)));
    const first = Number(indexRows[0]?.text.match(/ (\d{1,3})$/)?.[1]);
    const sequential =
      indexRows.filter((l, i) => Number(l.text.match(/ (\d{1,3})$/)?.[1]) === first + i).length >= 5;
    for (const [i, l] of indexRows.entries()) {
      const m = l.text.match(/^([A-Z]{1,10}[- ]?\d{1,8}(?:\s*\([A-Z]\))?)\s*[._ ]+(.+?)\s+(\S+)$/);
      if (!m) continue;
      const target = sequential ? first + i : Number(m[3]);
      if (!Number.isInteger(target) || target <= page || target > 300) continue;
      const name = m[2]
        .replace(/[._]{2,}/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const printed = Number(m[3]);
      if (name.length > 5 && (!sequential || !Number.isInteger(printed) || printed === target))
        index.set(target, { sku: m[1], name, page, raw: l.text });
    }
  }
  const repeated = new Set([...frequency].filter(([, count]) => count >= 2).map(([s]) => s));
  return { index, repeated };
}
export function context(layout: Layout, map: ReturnType<typeof documentMap>): Context {
  const header = ordered(layout.lines.filter((l) => l.box[1] < 60 && l.text.length > 3)).map((l) => l.text);
  const sku = map.index.get(layout.page);
  const reference =
    sku ??
    [...map.index.values()].find((i) =>
      header.some((h) => key(h).startsWith(key(i.sku)) && key(i.sku).length >= 5),
    );
  return { layout, header, index: reference, repeated: map.repeated };
}
