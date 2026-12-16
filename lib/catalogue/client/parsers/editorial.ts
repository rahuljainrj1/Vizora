import type { Box } from "../pdf-reader";
import { type Context, type RecordInput, ordered } from "../types";
export function editorial({ layout, repeated }: Context) {
  const { page, lines } = layout;
  const out: RecordInput[] = [];
  const running = lines.find(
    (l) =>
      l.box[1] < 60 &&
      l.box[0] < 200 &&
      /^[a-z][a-z0-9 -]{0,23}$/i.test(l.text) &&
      lines.some((r) => r.box[0] > 700 && r.text === l.text),
  );
  const heading =
    running && lines.find((l) => l.text === running.text && l.size > running.size * 1.4 && l.box[1] > 100);
  if (
    heading &&
    running &&
    (repeated.has(running.text) || lines.filter((l) => l.text === running.text).length >= 3)
  ) {
    const pair = ordered(lines.filter((l) => /^(left|right) [a-z ]+: /i.test(l.text)));
    const caption = lines.find(
      (l) =>
        /^[a-z ]{3,30}, available (with|in)/i.test(l.text) &&
        l.box[1] > heading.box[1] &&
        l.box[1] - heading.box[1] < 50 &&
        lines.some(
          (t) =>
            t.text === heading.text && Math.abs(t.box[1] - l.box[1]) < 4 && Math.abs(t.box[2] - l.box[0]) < 8,
        ),
    );
    if (pair.length === 2 || caption) {
      const name = caption ? heading.text + " " + caption.text.split(",")[0] : heading.text;
      const evidence = [name, ...pair.map((l) => l.text), caption?.text].filter(Boolean).join("\n");
      out.push({
        page,
        box: heading.box,
        // Paired captions describe the composite on their side of the spread.
        // A single caption instead belongs to the panel directly above it.
        photo:
          pair.length === 2
            ? (layout.images
                .find(
                  ([x, y, r, b]) =>
                    x <= pair[0].box[0] &&
                    pair[0].box[0] - x < 80 &&
                    r >= pair[1].box[2] &&
                    y < pair[0].box[1] &&
                    b >= pair[0].box[1],
                )
                ?.map((v, j) => (j === 3 ? pair[0].box[1] - 8 : v)) as Box | undefined)
            : layout.images.find(
                ([x, , r, b]) =>
                  x <= heading.box[0] &&
                  r >= heading.box[2] &&
                  b < heading.box[1] &&
                  heading.box[1] - b < 160,
              ),
        method: "configuration",
        verified: true,
        evidence,
        fields: {
          name,
          collection: heading.text,
          category: "Furniture",
          variants: pair.map((l) => l.text.split(": ")[1]).join("\n"),
        },
      });
    }
  }
  for (const line of lines) {
    if (running?.text.includes("options") || line.box[1] < 650 || line.text.length > 65) continue;
    const title = line.text.match(/^([\w -]{1,32})\s*\|$/)?.[1].trim();
    const detail = title
      ? lines.find((l) => l.box[0] >= line.box[2] - 5 && Math.abs(l.box[1] - line.box[1]) < 15)
      : line;
    if (
      !detail ||
      detail.text.startsWith("use:") ||
      (!title && (!running || !/^([\w -]{2,24}), .*(glass|ceramic|wood|marble)$/i.test(line.text)))
    )
      continue;
    const name = title ?? running!.text;
    const panels = layout.images.filter(
      ([x, y, r, b]) =>
        x <= line.box[0] + 3 &&
        r >= detail.box[2] - 3 &&
        y < line.box[1] &&
        Math.abs(b - line.box[1]) < 70 &&
        b - y > 100,
    );
    const panel = panels.length === 1 ? panels[0] : undefined;
    // Keep the photo above an overlaid footer, excluding caption and page furniture.
    const photo: Box | undefined =
      panel && panel[3] > line.box[1] ? [panel[0], panel[1], panel[2], line.box[1] - 10] : panel;
    out.push({
      page,
      photo,
      box: [line.box[0], line.box[1], detail.box[2], detail.box[3]],
      method: "configuration",
      verified: true,
      fields: { name, collection: name, variants: detail.text, category: "Kitchens" },
      evidence: name + " " + detail.text,
    });
  }
  if (lines.filter((l) => /^pages? \d+-/.test(l.text)).length >= 3) {
    for (const photo of layout.images) {
      const [x, y, r, b] = photo;
      const column = lines.filter((l) => Math.abs(l.box[0] - x) < 10);
      const heading = ordered(
        column.filter((l) => l.box[1] < y && l.box[1] > y - 240 && l.text.length < 25),
      ).at(-1);
      const captions = ordered(
        lines.filter((l) => l.box[0] > r + 40 && l.box[0] < r + 130 && l.box[1] >= y - 3 && l.box[1] < b),
      );
      if (
        !heading ||
        !captions.length ||
        captions.some((l) => /^pages? /i.test(l.text)) ||
        !captions[0].text.includes(",")
      )
        continue;
      out.push({
        page,
        box: photo,
        photo,
        method: "configuration",
        fields: {
          name: heading.text,
          collection: heading.text,
          variants: captions[0].text,
          category: "Kitchens",
        },
        evidence: heading.text + " " + captions[0].text,
        verified: true,
      });
    }
  }
  return out;
}
