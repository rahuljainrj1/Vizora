import { detail } from "./pdf-reader";
import { tiles, panels, decorIndex, anchors } from "./parsers/panels";
import { accessories, accessorySheet } from "./parsers/accessories";
import { seamlessSample } from "./image-extractor";
import { PSM } from "tesseract.js";
import { openPdf, analyse, render, type Layout, type Box } from "./pdf-reader";
import { recognize, scannedCards } from "./ocr";
import {
  crop,
  framedInset,
  rasterCells,
  ruledRows,
  separatedRendering,
  originalImage,
} from "./image-extractor";
import { checkpoints } from "./checkpoint-store";
import { context, documentMap } from "./document-analyser";
import { verifyImage } from "./model-runtime";
import { detect } from "./layout-detector";
import { reconcile } from "./reconciler";
import { key, type PageResult, type RecordInput } from "./types";
import { maxPdfBytes } from "../model.mjs";

type Request = { buffer: ArrayBuffer; hash: string; pages?: number[]; benchmark?: boolean; model?: boolean };
const full: Box = [0, 0, 1000, 1000];
function progress(stage: string, page: number, total: number, percent: number) {
  postMessage({ stage, page, total, percent: Math.round(percent) });
}
async function jpeg(canvas: OffscreenCanvas, box: Box, scale = 1) {
  const tile = crop(canvas, box, scale);
  try {
    return await tile.convertToBlob({ type: "image/jpeg", quality: 0.92 });
  } finally {
    tile.width = 0;
  }
}
async function run({ buffer, hash, pages, benchmark, model }: Request) {
  if (buffer.byteLength > maxPdfBytes || new TextDecoder().decode(buffer.slice(0, 5)) !== "%PDF-")
    throw Error("Invalid PDF or larger than 20 MB.");
  const pdf = await openPdf(buffer);
  const total = pdf.numPages;
  if (total > 300) throw Error("A maximum of 300 pages is supported.");
  const numbers = pages ?? Array.from({ length: total }, (_, i) => i + 1);
  const cache = checkpoints(hash);
  const layouts: Layout[] = [];
  const errors = new Map<number, string>();
  for (const i of numbers) {
    progress("Understanding catalogue", i, total, (45 * (i - 1)) / total);
    const cached = benchmark ? undefined : await cache.read<Layout>("layout" + i);
    if (cached) {
      layouts.push(cached);
      continue;
    }
    try {
      const page = await pdf.getPage(i);
      const layout = await analyse(page);
      if (layout.scan && anchors(layout).length < 2) {
        progress("Reading scanned text", i, total, (45 * (i - 1)) / total);
        const canvas = await render(page, 1800);
        try {
          layout.lines = await recognize(canvas);
          layout.inset = framedInset(canvas);
          if (!layout.inset || layout.lines.some((l) => / - ?[A-Z]+ ?\d{2,}/.test(l.text))) {
            const cells = rasterCells(
              canvas,
              layout.lines.some((l) => /FINISH/i.test(l.text)),
            );
            if (cells.length >= 4) {
              layout.inset = undefined;
              layout.images.push(...cells);
            }
          }
        } finally {
          canvas.width = 0;
        }
      }
      page.cleanup();
      layouts.push(layout);
      if (!benchmark) await cache.write("layout" + i, layout);
    } catch (e) {
      errors.set(i, String(e));
      layouts.push({ page: i, lines: [], images: [], scan: false });
    }
  }
  const index = decorIndex(layouts);
  const declaredSizes = new Set(
    layouts.flatMap((l) =>
      l.lines.flatMap(({ text }) =>
        [...text.matchAll(/\b(\d+\s*x\s*\d+\s+feet) size of laminate/gi)].map((m) => m[1]),
      ),
    ),
  );
  const sheetSize = declaredSizes.size === 1 ? [...declaredSizes][0] : undefined;
  const map = documentMap(layouts);
  const proposals: RecordInput[][] = [];
  for (const layout of layouts) {
    const i = layout.page;
    progress("Detecting products", i, total, 45 + (10 * (i - 1)) / total);
    try {
      const saved = benchmark ? undefined : await cache.read<RecordInput[]>("regions" + i);
      if (saved) {
        proposals.push(saved);
        continue;
      }
      const ctx = context(layout, map);
      if (
        layout.scan &&
        (layout.inset ||
          ctx.index ||
          layout.lines.some((l) => /glass thickness|mounted bracket/i.test(l.text)))
      ) {
        const page = await pdf.getPage(i);
        const canvas = await render(page, 2500);
        try {
          for (let retry = 1; retry <= 2; retry++) {
            progress("Checking header · retry " + retry, i, total, 45 + (10 * (i - 1)) / total);
            const [line] = await recognize(canvas, [0, 0, 440, 73], PSM.SINGLE_LINE, retry === 2);
            if (line && /\d/.test(line.text)) {
              layout.lines.unshift(line);
              if (ctx.index && key(line.text).replace(/^i(?=[a-z]{2})/, "") === key(ctx.index.sku)) break;
            }
          }
          // A scanned S in the alphabetic prefix often reads as 5 in the index.
          // Require two independent crops, plus the full number and suffix in the index.
          const ref = map.index.get(i);
          if (ref?.raw && ref === ctx.index) {
            const headers = layout.lines
              .filter((l) => l.box[1] < 75 && l.box[2] < 440 && (l.quality ?? 0) >= 70)
              .map((l) => l.text.replace(/^[^A-Z]+/, ""))
              .filter((t) => /^[A-Z]{2,8} *\d+(?: *\([A-Z]\))?$/.test(t));
            const header = headers[0];
            if (header && headers.filter((h) => h === header).length >= 2) {
              const prefix = header.match(/^[A-Z]+/)![0];
              const printed = ref.raw.replace(/\s/g, "");
              const code = header.replace(/\s/g, "");
              const candidate =
                printed.slice(0, prefix.length).replaceAll("5", "S") + printed.slice(prefix.length);
              if (
                candidate.startsWith(code) &&
                !/[\d(]/.test(candidate[code.length] ?? "") &&
                printed.slice(0, prefix.length).includes("5")
              )
                ref.sku = header;
            }
          }
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
      }
      if (layout.scan && !layout.inset && layout.lines.some((l) => /glass thickness/i.test(l.text))) {
        // Recover a partially obscured border only when adjacent pages share the same inset.
        const peers = layouts.filter(
          (l) => l.inset && Math.abs(l.page - i) <= 5 && l.lines.some((t) => /glass thickness/i.test(t.text)),
        );
        const template = peers.find(
          (l) => peers.filter((p) => p.inset!.every((v, j) => Math.abs(v - l.inset![j]) < 12)).length >= 3,
        );
        if (template) layout.inset = template.inset;
      }
      const rows = detect(ctx);
      if (!rows.length) rows.push(...tiles(layout));
      if (!rows.length && (index.size || anchors(layout).length)) {
        const page = await pdf.getPage(i);
        try {
          rows.push(...(await panels(layout, index, page, sheetSize)));
        } finally {
          page.cleanup();
        }
      }
      if (layout.scan && accessorySheet(layout)) {
        const page = await pdf.getPage(i);
        const canvas = await render(page, 3000);
        try {
          rows.push(...(await accessories(layout, canvas)));
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
      }
      if (!rows.length && !anchors(layout).length && layout.scan && !layout.lines.length && !layout.inset) {
        const page = await pdf.getPage(i);
        const canvas = await render(page, 2500);
        try {
          const edges = ruledRows(canvas);
          if (edges.length) {
            const [title] = await recognize(canvas, [30, 15, 750, 65], PSM.SINGLE_LINE);
            for (const [n, y] of edges.slice(0, -1).entries()) {
              const b = edges[n + 1];
              const [label] = await recognize(canvas, [10, y + 6, 100, y + 64], PSM.SINGLE_LINE, true);
              if (!label || !title || !/^\w{1,6}-\d+$/.test(label.text)) continue;
              const photo: Box = [104, y + 10, 464, b - 10];
              const confirmed = separatedRendering(canvas, photo) && (label.quality ?? 0) >= 70;
              rows.push({
                method: "scan",
                page: i,
                box: [0, y, 1000, b],
                photo,
                fields: { name: title.text.replace(/^\W+/, ""), sku: label.text, category: "Hardware" },
                evidence: title.text + " " + label.text,
                verified: confirmed,
                warnings: confirmed ? [] : ["Check drawing and product boundaries"],
              });
            }
            const codes = rows.map((r) => r.fields.sku?.split("-"));
            if (
              codes.length !== edges.length - 1 ||
              codes.some((c, n) => !c || c[0] !== codes[0]?.[0] || Number(c[1]) !== Number(codes[0]?.[1]) + n)
            )
              for (const row of rows) {
                row.verified = false;
                row.warnings = ["Check row sequence"];
              }
          }
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
      }
      if (
        !rows.length &&
        !anchors(layout).length &&
        layout.scan &&
        !layout.inset &&
        layout.images.filter((p) => p[2] - p[0] < 470).length >= 4
      ) {
        const cells = layout.images.filter((p) => p[2] - p[0] < 470);
        const page = await pdf.getPage(i);
        const canvas = await render(page, 2600);
        try {
          const cards = await scannedCards(canvas, cells, layout.lines);
          rows.push(...cards.map((c) => ({ ...c, page: i })));
          if (cards.length < cells.length) layout.missedCaptions = cells.length - cards.length;
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
      }
      // Reject OCR near-misses in recurring colour/finish families. Never autocorrect a supplier value.
      const swatches = rows.filter((r) => r.method === "scan-swatch");
      for (const r of swatches) {
        const [name, last] = r.fields.name?.split(/\s+(?=\S+$)/) ?? [];
        if (!name || !last || name.length < 6) continue;
        const other = swatches.some((s) => {
          const candidate = s.fields.name?.split(/\s+(?=\S+$)/)[0] ?? "";
          if (candidate.length + 1 !== name.length) return false;
          return [...name].some((_, j) => name.slice(0, j) + name.slice(j + 1) === candidate);
        });
        if (
          other &&
          !layout.lines.some(
            (l) =>
              Math.abs(l.box[1] - r.photo![3]) < 18 &&
              (l.quality ?? 0) >= 85 &&
              l.text.includes(r.fields.name!),
          )
        ) {
          r.verified = false;
          r.warnings = ["Conflicting finish spelling"];
        }
      }
      if (rows.length > 150) throw Error("Too many regions on one page");
      proposals.push(rows);
      if (!benchmark && !errors.has(i)) await cache.write("regions" + i, rows);
    } catch (e) {
      errors.set(i, String(e));
      proposals.push([]);
    }
  }
  const { records, duplicates } = reconcile(proposals);
  for (const [n, layout] of layouts.entries()) {
    const i = layout.page;
    progress("Extracting images and verifying products", i, total, 55 + (44 * n) / total);
    const result: PageResult = { page: i, records: records[n], issues: [], images: [] };
    if (errors.has(i)) result.issues.push("Page failed · " + errors.get(i));
    if (layout.missedCaptions) result.issues.push(layout.missedCaptions + " unreadable image captions");
    const amounts = layout.lines.reduce((n, l) => n + (l.text.match(/₹/g)?.length ?? 0), 0);
    const extracted = result.records.reduce((n, r) => n + (r.fields.price ? 1 : (r.options?.length ?? 0)), 0);
    if (amounts > extracted) result.issues.push("Unmatched printed prices");
    const reference = map.index.get(i);
    if (reference && !result.records.some((r) => key(r.fields.sku ?? "") === key(reference.sku)))
      result.issues.push("Missing index reference " + reference.sku);
    const count = layout.lines.filter(
      (l) => /^(?:code|sku)\s*:/i.test(l.text) || /^\d{3,}\s+[A-Z]{2}$/.test(l.text),
    ).length;
    if (count > result.records.length) result.issues.push("Unmatched printed codes");
    if (
      !result.records.length &&
      (layout.scan || layout.images.length > 2 || layout.lines.some((l) => /₹|\bMRP\b/.test(l.text)))
    )
      result.issues.push("Check page for missed entries");
    try {
      const page = await pdf.getPage(i);
      const embedded = new Map<string, string>();
      if (!layout.scan && result.records.length) await analyse(page, embedded);
      const canvas = await render(page, result.records.length ? 2100 : 850);
      const extract = async (box: Box) => {
        const original = await originalImage(page, embedded.get(box.join()), box, canvas);
        if (original) return original;
        if (Math.max(box[2] - box[0], box[3] - box[1]) < 430) {
          const blob = await detail(page, box).catch(() => undefined);
          if (blob && blob.size <= 4 * 1024 * 1024) return blob;
        }
        return jpeg(canvas, box);
      };
      try {
        result.preview = await jpeg(canvas, full, Math.min(1, 950 / Math.max(canvas.width, canvas.height)));
        for (const r of result.records) {
          const blobs: Blob[] = [];
          if (r.photo) {
            // Lighting strips may be painted separately on top of the profile bitmap.
            const image =
              /\bLED\b/i.test(r.fields.sku ?? "") && r.method === "component"
                ? await jpeg(canvas, r.photo)
                : await extract(r.photo);
            const veto =
              model && !r.eligible
                ? await verifyImage(image).catch(() => {
                    result.issues.push("Local classifier unavailable");
                    return null;
                  })
                : null;
            if (veto) {
              r.warnings.push("Image classified as " + veto);
              r.photo = undefined;
              r.secondary = undefined;
            } else {
              blobs.push(image);
              if (r.secondary) blobs.push(await extract(r.secondary));
              else if (
                r.eligible &&
                (["option", "swatch", "tile-panel"].includes(r.method) ||
                  (r.method === "grid" && r.fields.category === "Flooring"))
              ) {
                const repeat = await seamlessSample(image, r.method === "option");
                if (repeat) {
                  blobs.push(repeat);
                  r.texture = true;
                }
              }
            }
          }
          result.images.push(blobs);
        }
      } finally {
        canvas.width = 0;
        page.cleanup();
      }
    } catch (e) {
      result.issues.push("Page failed · " + String(e));
      for (const r of result.records) {
        r.eligible = false;
        r.warnings.push("Could not render page");
        r.photo = undefined;
        r.secondary = undefined;
      }
      result.images = result.records.map(() => []);
    }
    // The last successful save is the completion barrier. PDF.js teardown
    // can block in some browsers and is unnecessary when the owner terminates us.
    const last = n === layouts.length - 1;
    postMessage({ result, layout: benchmark ? layout : undefined, total, last, duplicates });
    if (last && !benchmark) return;
    if (!benchmark)
      await new Promise<void>((resolve) => {
        self.onmessage = () => resolve();
      });
  }
  postMessage({ done: true, duplicates, total });
  await pdf.destroy();
}
self.onmessage = ({ data }) => {
  self.onmessage = null;
  run(data).catch((e) => postMessage({ error: String(e) }));
};
