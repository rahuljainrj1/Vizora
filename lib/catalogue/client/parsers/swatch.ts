import { inside, joined, ordered, type Context, type RecordInput } from "../types";
import type { Box } from "../pdf-reader";
export function option({ layout }: Context, photo: Box): RecordInput | undefined {
  const [x, y, , b] = photo;
  const labels = layout.lines.filter((l) => inside(l, photo) && l.box[1] > y + (b - y) * 0.42);
  const heading = ordered(
    layout.lines.filter(
      (l) =>
        l.size >= 14 &&
        l.box[0] <= x + 5 &&
        l.box[0] > x - 500 &&
        l.box[1] < y &&
        /(?:wood|ceramic|quartz|glass|leather|fabric|stone|laminate|metal|marble|veneer|granite|linen)(?:\s+(?:colou?rs|worktops|finishes))?\*?\s*\|?$/i.test(
          l.text,
        ),
    ),
  ).at(-1);
  if (!labels.length || !heading) return;
  const material = heading.text
    .replace(/^types of /i, "")
    .replace(/\s+(colou?rs|worktops|finishes).*|\s*\|$/i, "");
  const label = joined(labels);
  const sku = label.match(/\((\d{3,})\)$/)?.[1];
  const name = label.replace(/\s*\(\d{3,}\)$/, "");
  if (!name || name.length > 70) return;
  return {
    page: layout.page,
    box: photo,
    photo,
    method: "option",
    verified: true,
    evidence: heading.text + " " + label,
    fields: {
      name,
      sku,
      material,
      category: /worktop/i.test(heading.text) ? "Countertops" : "Cabinet Finishes",
      collection: heading.text.replace(/[|* ]+$/, ""),
    },
  };
}
