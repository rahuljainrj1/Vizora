import { createWorker, OEM, PSM } from "tesseract.js";
import { base, type Box, type Line } from "./pdf-reader";
import { crop } from "./image-extractor";
let reader: ReturnType<typeof createWorker> | undefined;
export async function recognize(
  canvas: OffscreenCanvas,
  box: Box = [0, 0, 1000, 1000],
  mode = PSM.AUTO,
  enhance = false,
  alphabet = "",
) {
  const worker = await (reader ??= createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: base + "worker.min.js",
    workerBlobURL: false,
    langPath: base,
    corePath: base.slice(0, -1),
    errorHandler: () => {
      /* recognize rejects the page task */
    },
  }));
  const [x, y, r, b] = box;
  const tile = crop(canvas, box, enhance ? 2 : 1, enhance);
  try {
    await worker.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: alphabet });
    const { data } = await worker.recognize(await tile.convertToBlob(), {}, { blocks: true, text: true });
    const X = (n: number) => Math.round(x + (n * (r - x)) / tile.width),
      Y = (n: number) => Math.round(y + (n * (b - y)) / tile.height);
    const lines: Line[] = [];
    for (const block of data.blocks ?? [])
      for (const p of block.paragraphs)
        for (const l of p.lines) {
          const { x0, x1, y0, y1 } = l.bbox;
          if (l.text.trim())
            lines.push({
              text: l.text.trim(),
              quality: l.confidence,
              size: Y(y1) - Y(y0),
              box: [X(x0), Y(y0), X(x1), Y(y1)],
            });
        }
    return lines;
  } finally {
    tile.width = 0;
  }
}

export async function scannedCards(canvas: OffscreenCanvas, cells: Box[], lines: Line[]) {
  const result: import("./types").RecordInput[] = [];
  const seen = new Map<string, string>();
  // A full-row OCR pass supplies independent evidence and locates captions
  // below pale cards that the contrast detector did not segment.
  for (const line of lines) {
    const matches = [...line.text.matchAll(/([A-Z][A-Z &]{2,60}?)\s*-\s*([A-Z]{1,6}\s*\d{2,6})/g)];
    if (!matches.length) continue;
    const row = cells.filter((p) => Math.abs(p[3] - line.box[1]) < 17);
    const reference = row[0] ?? cells[0];
    const columns = [...new Set(cells.map((p) => p[0]))]
      .sort((a, b) => a - b)
      .filter((x, i, a) => !i || x - a[i - 1] > 12);
    const y = row[0]?.[3] ?? line.box[1] - 7,
      height = reference[3] - reference[1];
    if (y < height) continue;
    for (const [i, m] of matches.entries()) {
      const x =
        matches.length === columns.length
          ? columns[i]
          : columns.find((a) => a < line.box[0] && a + reference[2] - reference[0] > line.box[2]);
      if (x === undefined) continue;
      if (!row.some((p) => Math.abs(p[0] - x) < 10))
        cells.push([x, y - height, Math.min(1000, x + reference[2] - reference[0]), y]);
      seen.set(m[2].replace(/\s/g, ""), m[1].trim());
    }
  }
  const finishes = lines.some((l) => /FINISH/i.test(l.text));
  const metalFinish = lines.find(l=>l.box[1]<100 && /(?:alumini?um|stainless steel) finish/i.test(l.text));
  for (const photo of cells) {
    const [x, y, r, b] = photo;
    const bottom = Math.min(
      1000,
      b + 28,
      ...cells.filter((c) => c[1] > b && Math.abs(c[0] - x) < 15).map((c) => c[1]),
    );
    if (bottom - b < 10) continue;
    const region: Box = [Math.max(0, x - 4), b + 1, Math.min(1000, r + 4), bottom - 1];
    for (const enhance of [true, false]) {
      const [line] = await recognize(canvas, region, PSM.SINGLE_LINE, enhance);
      const m = line?.text.match(/^([A-Za-z][A-Za-z &]{2,60}?)\s*-\s*([A-Z]{1,6}\s*\d{2,6})$/);
      if (!m) {
        if (finishes && line && (line.quality ?? 0) >= 60 && /^[A-Za-z][\w -]{1,35}$/.test(line.text)) {
          const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");
          const second = enhance ? (await recognize(canvas, region, PSM.SINGLE_LINE, false))[0] : undefined;
          const best =
            second &&
            (second.quality ?? 0) > (line.quality ?? 0) &&
            /^[A-Za-z][\w -]{1,35}$/.test(second.text)
              ? second
              : line;
          const match = second && normalize(line.text) === normalize(second.text);
          const corroborated = lines.some(
            (t) => Math.abs(t.box[1] - b) < 20 && normalize(t.text).includes(normalize(best.text)),
          );
          // Re-read a centred caption without neighbouring borders.
          let agreement = false;
          if (!match && !corroborated && (best.quality ?? 0) < 92) {
            const [tight] = await recognize(
              canvas,
              [Math.max(0, best.box[0] - 10), b + 2, Math.min(1000, best.box[2] + 10), bottom - 1],
              PSM.SINGLE_LINE,
              true,
              /^[a-z ]+$/i.test(best.text) ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz " : "",
            );
            agreement =
              !!tight &&
              normalize(tight.text) === normalize(best.text) &&
              ((tight.quality ?? 0) >= 60 ||
                lines.some(
                  (l) =>
                    Math.abs(l.box[1] - b) < 18 &&
                    best.text.split(" ").every((t) => t.length >= 2 && l.text.split(" ").includes(t)),
                ));
          }
          const verified =
            !!(agreement || match || corroborated || (best.quality ?? 0) >= 92) &&
            !/-\s*[a-z]$/i.test(best.text);
          result.push({
            method: "scan-swatch",
            page: 0,
            photo,
            box: [x, y, r, bottom],
            evidence: metalFinish ? metalFinish.text+"\n"+best.text : best.text,
            verified,
            fields: { name: best.text, finish: best.text, category: metalFinish ? "Metal Finishes" : "Cabinet Finishes" },
          });
          break;
        }
        continue;
      }
      const corroborated = seen.get(m[2].replace(/\s/g, "")) === m[1].trim();
      result.push({
        method: "scan-card",
        page: 0,
        photo,
        box: [x, y, r, bottom],
        evidence: line.text,
        verified: corroborated || (line.quality ?? 0) >= 90,
        fields: { name: m[1].trim(), sku: m[2], category: "Hardware" },
      });
      break;
    }
  }
  return result;
}
