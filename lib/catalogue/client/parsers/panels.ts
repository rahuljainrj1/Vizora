import { PSM } from "tesseract.js";
import { recognize } from "../ocr";
import { render, type Layout, type Box } from "../pdf-reader";
import { ordered, type RecordInput } from "../types";
export function tiles({ page, images, lines }: Layout) {
  const out: RecordInput[] = [];
  const heading = lines.find((l) => /carving tiles/i.test(l.text));
  for (const photo of images) {
    const [x, y, r, b] = photo;
    if (b < 600 || r - x < 95 || r - x > 310 || y < 200) continue;
    const local = lines.filter((l) => heading || Math.floor(l.box[0] / 500) === Math.floor(x / 500));
    const size = local.find((l) => /^(?:size\s*:\s*)?\d+\s*x\s*\d+\s*mm$/i.test(l.text));
    const finish = local.find((l) => /^finish\s*:/i.test(l.text)) ?? heading;
    if (!size || !finish) continue;
    const labels = ordered(
      local.filter(
        (l) =>
          /^[A-Z0-9][A-Z0-9 &.-]+$/.test(l.text) &&
          ((Math.abs(l.box[0] - x) < 6 && l.box[1] > b && l.box[1] < b + 65) ||
            (l.box[0] >= r && l.box[0] < r + 42 && l.box[1] > y && l.box[1] < b)),
      ),
    );
    if (!labels.length) continue;
    const name = labels.map((l) => l.text).join(" ");
    out.push({
      page,
      photo,
      box: [x, y, Math.max(r, ...labels.map((l) => l.box[2])), Math.max(b, ...labels.map((l) => l.box[3]))],
      method: "tile-panel",
      verified: true,
      evidence: [name, size.text, finish.text].join("\n"),
      fields: {
        name,
        category: "Floor Tiles",
        dimensions: size.text.split(":").pop()!.trim(),
        finish: finish.text.split(":").pop()!.trim(),
      },
    });
  }
  return out;
}
export function decorIndex(layouts: Layout[]) {
  const index = new Map<string, { name: string; dimensions?: string }>();
  for (const { lines } of layouts) {
    if (!lines.some((l) => /d.cor name/i.test(l.text))) continue;
    const columns = lines.some((l) => /sizes.*mm/i.test(l.text))
      ? lines.filter((l) => /^\d{3,4}\s*x\s*\d{3,4}$/i.test(l.text)).sort((a, b) => a.box[0] - b.box[0])
      : [];
    for (const {
      box: [x, y],
      text,
    } of lines) {
      if (!/^\d{3,5}$/.test(text)) continue;
      const name = lines.find(
        (l) => Math.abs(l.box[1] - y) < 3 && l.box[0] > x + 24 && l.box[0] < x + 48 && /^[a-z]/i.test(l.text),
      );
      if (!name) continue;
      const sizes = columns
        .filter(({ box: [left, , right] }) =>
          lines.some(
            (l) =>
              l.text === "." && Math.abs(l.box[3] - name.box[3]) < 5 && l.box[0] >= left && l.box[0] <= right,
          ),
        )
        .map((l) => l.text.replace(/\s/g, "") + " mm");
      index.set(text, { name: name.text, dimensions: sizes.join(", ") || undefined });
    }
  }
  return index;
}
export function anchors({ images }: Layout) {
  return images.filter(
    ([x, y, r, b]) =>
      (Math.abs(y - 747) < 7 && r - x >= 32 && r - x <= 39 && b - y >= 40 && b - y <= 52 && x > 177) ||
      (r - x >= 21 &&
        r - x <= 26 &&
        b - y >= 30 &&
        b - y <= 37 &&
        [258, 270, 473, 490, 708, 874, 930].some((v) => Math.abs(y - v) < 5)),
  );
}
export async function panels(
  layout: Layout,
  index: ReturnType<typeof decorIndex>,
  pdfPage: Parameters<typeof render>[0],
  sheetSize?: string,
) {
  const { lines, page } = layout,
    out: RecordInput[] = [];
  const qr = anchors(layout);
  const side = index.size > 12 && lines.some((l) => /^\d+ SUD$/.test(l.text));
  if (!side && !qr.length) return out;
  const canvas = await render(pdfPage, 4600);
  try {
    if (side) {
      for (const right of [false, true]) {
        const slim =
          lines.some((l) => / SUD$/.test(l.text) && Math.abs(l.box[0] - (right ? 598 : 359)) < 6) ||
          (!right &&
            lines.some((l) => / SUD$/.test(l.text) && l.box[0] > 590) &&
            !layout.images.some((p) => p[0] === 44 || p[0] === 402));
        const x = slim ? (right ? 597 : 358) : right ? 550 : 404;
        for (const y of slim ? [131, 260, 387, 515, 644, 772, 900] : [210, 514, 814]) {
          const label = lines.find(
            (l) => Math.abs(l.box[0] - x) < 10 && Math.abs(l.box[1] - y) < 9 && / SUD$/.test(l.text),
          );
          const box: Box = [x - 4, y - 6, x + 56, y + 14];
          let raw =
            label?.text ?? (await recognize(canvas, box, PSM.SINGLE_LINE)).map((l) => l.text).join(" ");
          if (!label && !index.has(raw.match(/^(\d{3,5})\s*SUD/i)?.[1] ?? "")) {
            raw = (await recognize(canvas, [x - 3, y - 4, x + 55, y + 12], PSM.SINGLE_LINE, true))
              .map((l) => l.text)
              .join(" ");
          }
          if (!label && !index.has(raw.match(/^(\d{3,5})\s*SUD/i)?.[1] ?? "")) {
            raw = (await recognize(canvas, [x - 7, y - 6, x + 87, y + 36], PSM.SINGLE_BLOCK))
              .map((l) => l.text)
              .join(" ");
          }
          const sku = raw.match(/^(\d{3,5})\s*SUD/i)?.[1];
          const entry = sku ? index.get(sku) : undefined;
          const name = entry?.name;
          if (!sku || !name) {
            if (label || layout.images.some(([a, b]) => Math.abs(a - x) < 6 && Math.abs(b - y + 38) < 6))
              layout.missedCaptions = (layout.missedCaptions ?? 0) + 1;
            continue;
          }
          const photo: Box = slim
            ? [right ? 670 : 41, y - 48, right ? 958 : 328, y + 49]
            : [right ? 625 : 46, y - 128, right ? 959 : 380, y + 124];
          out.push({
            page,
            box,
            photo,
            method: "swatch",
            verified: true,
            fields: { sku, name, dimensions: entry.dimensions, finish: "SUD", category: "Laminate Finishes" },
            evidence: raw + "\nDécor index " + sku + " " + name + " " + (entry.dimensions ?? ""),
          });
        }
      }
      return out;
    }
    // Trend combinations repeat designs without their complete captions.
    if (qr.length === 5 && (qr.some((p) => p[1] < 265) || qr.some((p) => p[0] < 500 && p[1] < 300)))
      return out;
    const colourSheet =
      qr.length === 5 &&
      qr.every((p) => p[0] > 500) &&
      (await recognize(canvas, [820, 0, 999, 60], PSM.SINGLE_BLOCK)).some((l) => /colou?rs/i.test(l.text));
    if (qr.length === 5 && !colourSheet) return out;
    for (const [x, y, r] of qr) {
      const tall = r - x > 30;
      // Distinguish stacked chips, half-height boards and full-height boards
      // by the other markers in this column and the pitch of adjacent columns.
      const column = qr.filter((p) => Math.abs(x - p[0]) < 5);
      const stacked = column.length >= 4;
      const pair = column.length === 2;
      const bottom = y > 900;
      const short =
        bottom && qr.some((p) => (p[1] > 860 && p[1] < 910) || (p[1] > 700 && p[1] < 720)) && !stacked;
      const pitch = Math.min(
        ...qr.filter((p) => Math.abs(p[1] - y) < 6 && Math.abs(p[0] - x) > 10).map((p) => Math.abs(p[0] - x)),
      );

      const width = tall
        ? 201
        : stacked
          ? x < 500
            ? 195
            : 102
          : pair
            ? 195
            : y < 265
              ? 80
              : !bottom
                ? 370
                : short
                  ? colourSheet
                    ? 290
                    : 185
                  : pitch < 240
                    ? 205
                    : 210;
      const left = tall ? x - 167 : r - width;
      const top = tall ? 74 : stacked ? y - 156 : pair ? y - 364 : short && !colourSheet ? 745 : 110;
      const box: Box = [Math.max(0, left - 5), y - 5, x - 2, y + (tall ? 39 : 32)];
      if (out.some((a) => Math.abs(a.box[2] - box[2]) < 6 && Math.abs(a.box[1] - box[1]) < 6)) continue;
      let text = (await recognize(canvas, box, PSM.SINGLE_BLOCK)).map((l) => l.text).join("\n");
      let match = text.match(/^(\d{3,5})\s*([A-Z]{3})[^\n]*\n(.+)/);
      if ((!match || match[1].length > 4) && tall) {
        const code = await recognize(canvas, [left - 5, y - 4, left + 41, y + 14], PSM.SINGLE_LINE, true);
        const title = await recognize(canvas, [left - 5, y + 10, x - 3, y + 29], PSM.SINGLE_LINE);
        text = [...code, ...title].map((l) => l.text).join("\n");
        match = text.match(/^(\d{3,5})\s*([A-Z]{3})[^\n]*\n(.+)/);
      }
      if ((!match || match[1].length > 4) && tall) {
        text = (await recognize(canvas, [left - 6, y - 6, x - 4, y + 32], PSM.SINGLE_BLOCK, true))
          .map((l) => l.text)
          .join("\n");
        match = text.match(/^(\d{3,4})\s*([A-Z]{3})[^\n]*\n(.+)/);
      }
      if (!match) {
        layout.missedCaptions = (layout.missedCaptions ?? 0) + 1;
        continue;
      }
      const [, code, finish, name] = match;

      if (left < 0 || top < 0 || (!tall && finish !== "HDG")) continue;
      const photo: Box = [left + 2, top, r - 3, y - 12];
      out.push({
        page,
        box,
        photo,
        method: "swatch",
        verified: true,
        fields: {
          dimensions: tall ? sheetSize : undefined,
          sku: code + " " + finish,
          name: name.trim(),
          category: "Laminate Finishes",
          finish,
        },
        evidence: tall && sheetSize ? text + "\n" + sheetSize : text,
      });
    }
    return out;
  } finally {
    canvas.width = 0;
  }
}
