import type { Layout, Box } from "../pdf-reader";
import { ordered, type RecordInput } from "../types";
import { recognize } from "../ocr";
import { PSM } from "tesseract.js";

export function accessorySheet({ lines }: Layout) {
  return lines.some((l) => /HANDRAIL[ &]+ACCESSORIES|HANDRAIL PIPE/i.test(l.text));
}

export async function accessories({ page, lines }: Layout, canvas: OffscreenCanvas) {
  const out: RecordInput[] = [];
  const titles = ordered(lines.filter((l) => /HANDRAIL CONNECTOR.*CORNER CONNECTOR/i.test(l.text)));
  // Infer the row pitch and use the repeated profile size as a consistency check.
  if (titles.length >= 3) {
    const pitch = Math.round((titles.at(-1)!.box[1] - titles[0].box[1]) / (titles.length - 1));
    if (pitch < 90 || pitch > 180) return out;
    for (const title of titles) {
      const y = title.box[1];
      const codes = lines.find((l) => l.box[1] < y && y - l.box[1] < 25 && /HR\s*\d+.*HC\s*\d+/.test(l.text));
      if (!codes) continue;
      const sizes = [...codes.text.matchAll(/\b[A-Z]{2}\s*-?\s*(\d{2,5})/g)].map((m) => m[1]);
      const size = sizes.find((v) => sizes.filter((s) => s === v).length >= 3);
      if (!size) continue;
      const names = title.text.match(/HANDRAIL CONNECTOR|CORNER CONNECTOR|END CAP|WALL CONCEALED|HANDRAIL/g);
      if (!names) continue;
      const prefixes: Record<string, string> = {
        HANDRAIL: "HR",
        "HANDRAIL CONNECTOR": "HC",
        "CORNER CONNECTOR": "CC",
        "END CAP": "EC",
        "WALL CONCEALED": "WC",
      };
      for (const name of names) {
        const prefix = prefixes[name],
          col = Object.keys(prefixes).indexOf(name);
        const mid = 260 + col * 159;
        const region: Box = [mid - 67, y - 19, mid + 67, y + 1];
        const [read] = await recognize(canvas, region, PSM.SINGLE_LINE, true);
        const sku = prefix + " " + size;
        const verified = codes.text.includes(sku) || read?.text.replace(/\s/g, "") === prefix + size;
        const photo: Box = [mid - 72, Math.max(0, y - pitch + 19), mid + 72, y - 14];
        out.push({
          page,
          method: "scan-card",
          verified,
          box: [photo[0], photo[1], photo[2], title.box[3]],
          photo,
          parent: prefix !== "HR" && codes.text.includes("HR "+size) ? "HR "+size : undefined,
          fields: { name, sku, category: "Hardware" },
          evidence: [codes.text, title.text, codes.text.includes(sku) ? "" : read?.text].join("\n"),
        });
      }
    }
  }
  const pipe = lines.find((l) => /^HANDRAIL PIPE$/i.test(l.text));
  const fittings = lines.find((l) => /^FITTING ACCESSORIES$/i.test(l.text));
  const anchor = lines.find((l) => /^ANCHOR FASTENER/i.test(l.text));
  if (!pipe || !fittings || !anchor) return out;
  const labels = ordered(
    lines.filter(
      (l) => l.box[1] > fittings.box[3] && l.box[1] < anchor.box[1] && /Band|Connector/i.test(l.text),
    ),
  );
  if (labels.length !== 2) return out;
  const dims = lines.filter(
    (l) => l.box[1] > pipe.box[3] && l.box[1] < fittings.box[1] && /mm/i.test(l.text),
  );
  if (!dims.length) return out;
  for (let j = 0; j < 3; j++) {
    const x = Math.round((j * 1000) / 3),
      right = Math.round(((j + 1) * 1000) / 3),
      bottom = Math.min(...dims.map((l) => l.box[1]));
    const region: Box = [x, bottom - 5, right, fittings.box[1] - 4];
    const text = (await recognize(canvas, region, PSM.SINGLE_BLOCK, false, "0123456789.xm"))
      .map((l) => l.text)
      .join("\n");
    const sizes = text.match(/\d+(?:[.x]\d+)?\s*mm/gi) ?? [];
    out.push({
      page,
      method: "scan-card",
      verified: sizes.length >= 2,
      box: [x, pipe.box[3], right, region[3]],
      photo: [x + 7, pipe.box[3] + 8, right - 7, bottom - 3],
      fields: { name: pipe.text, dimensions: sizes.join(", "), category: "Hardware" },
      evidence: pipe.text + "\n" + text,
    });
  }
  for (const [i, l] of labels.entries()) {
    const names = l.text.match(
      /(?:Adjustable|90 Degree Fix|Customize Degree Fix) Band|Handrail Connector|Handrail End Cap|Wall Concealed/gi,
    );
    if (names?.length !== 3) continue;
    names.forEach((name, j) => {
      const x = Math.round((j * 1000) / 3),
        r = Math.round(((j + 1) * 1000) / 3),
        y = (i ? labels[0] : fittings).box[3] + 9;
      out.push({
        page,
        method: "scan-card",
        verified: true,
        box: [x, y, r, l.box[3]],
        photo: [x + 6, y, r - 6, l.box[1] - 6],
        fields: { name, category: "Hardware" },
        evidence: l.text,
      });
    });
  }
  const caption = lines.find((l) => l.box[1] > anchor.box[3] && /Anchor\s*-/.test(l.text));
  const names = caption?.text.match(/Anchor\s*-\s*\d+/gi);
  if (caption && names?.length === 2)
    names.forEach((name, j) => {
      const x = 300 + j * 210;
      out.push({
        page,
        method: "scan-card",
        verified: true,
        box: [x, anchor.box[3], x + 200, caption.box[3]],
        photo: [x, anchor.box[3] + 10, x + 200, caption.box[1] - 3],
        fields: { name, category: "Hardware" },
        evidence: caption.text,
      });
    });
  return out;
}
