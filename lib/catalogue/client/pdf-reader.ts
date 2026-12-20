import "pdfjs-dist/build/pdf.worker.mjs";
import { getDocument, OPS, Util, type PDFPageProxy } from "pdfjs-dist";

export type Box = [number, number, number, number];
export type Line = { text: string; box: Box; size: number; quality?: number };
export type Layout = {
  page: number;
  lines: Line[];
  images: Box[];
  scan: boolean;
  inset?: Box;
  missedCaptions?: number;
};
export const base = location.origin + "/catalogue-engine/";
// Match PDF.js base fallback when SVG filters are unavailable in workers.
class WorkerFilters {
  addFilter() {
    return "none";
  }
  addHCMFilter() {
    return "none";
  }
  addAlphaFilter() {
    return "none";
  }
  addLuminosityFilter() {
    return "none";
  }
  addHighlightHCMFilter() {
    return "none";
  }
  destroy() {}
}
export function openPdf(data: ArrayBuffer) {
  return getDocument({
    data,
    FilterFactory: WorkerFilters,
    useWorkerFetch: true,
    disableFontFace: true,
    useSystemFonts: false,
    ownerDocument: { createElement: () => new OffscreenCanvas(1, 1) } as unknown as HTMLDocument,
    wasmUrl: base + "wasm/",
    standardFontDataUrl: base + "standard_fonts/",
    cMapUrl: base + "cmaps/",
    cMapPacked: true,
    maxImageSize: 32_000_000,
    canvasMaxAreaInBytes: 64_000_000,
  }).promise;
}
export const clamp = (v: number) => Math.min(1000, Math.max(0, Math.round(v)));
export async function analyse(page: PDFPageProxy, embedded?: Map<string, string>): Promise<Layout> {
  const view = page.getViewport({ scale: 1 });
  const lines: Line[] = [],
    images: Box[] = [];
  for (const item of (await page.getTextContent()).items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const m = Util.transform(view.transform, item.transform);
    const size = (Math.hypot(m[2], m[3]) * 1000) / view.height;
    const x = (m[4] * 1000) / view.width,
      y = (m[5] * 1000) / view.height;
    lines.push({
      text: item.str.trim(),
      size: Math.round(size),
      box: [
        clamp(x),
        clamp(y - size * 0.8),
        clamp(x + (item.width * 1000) / view.width),
        clamp(y + size * 0.2),
      ],
    });
  }
  const ops = await page.getOperatorList();
  const stack: number[][] = [];
  let matrix = view.transform;
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i];
    if (fn === OPS.save || fn === OPS.paintFormXObjectBegin) stack.push(matrix);
    if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) matrix = stack.pop() ?? view.transform;
    if (fn === OPS.transform || (fn === OPS.paintFormXObjectBegin && args[0]))
      matrix = Util.transform(matrix, fn === OPS.transform ? args : args[0]);
    if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const [a, b, c, d, e, f] = matrix;
      const box: Box = [
        clamp(((e + Math.min(a, 0) + Math.min(c, 0)) * 1000) / view.width),
        clamp(((f + Math.min(b, 0) + Math.min(d, 0)) * 1000) / view.height),
        clamp(((e + Math.max(a, 0) + Math.max(c, 0)) * 1000) / view.width),
        clamp(((f + Math.max(b, 0) + Math.max(d, 0)) * 1000) / view.height),
      ];
      if (fn === OPS.paintImageXObject && a > 0 && d < 0 && !b && !c && typeof args[0] === "string")
        embedded?.set(box.join(), args[0]);
      if (box[2] - box[0] > 12 && box[3] - box[1] > 10) images.push(box);
    }
  });
  const text = lines.map((l) => l.text).join("");
  return {
    page: page.pageNumber,
    lines,
    images,
    scan: text.length < 12 || text.split("�").length > text.length * 0.1 + 1,
  };
}
export async function render(page: PDFPageProxy, edge: number) {
  const v = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: edge / Math.max(v.width, v.height) });
  const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  return canvas;
}

// Render only the selected area at display resolution. A full-page canvas at
// this scale would exhaust the memory budget on dense parts sheets.
export async function detail(page: PDFPageProxy, [x, y, r, b]: Box) {
  const v = page.getViewport({ scale: 1 });
  const scale = Math.min(
    9000 / Math.max(v.width, v.height),
    1050000 / Math.max((r - x) * v.width, (b - y) * v.height),
  );
  const viewport = page.getViewport({ scale });
  const w = viewport.width / 1000,
    h = viewport.height / 1000;
  const canvas = new OffscreenCanvas(Math.ceil((r - x) * w), Math.ceil((b - y) * h));
  try {
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
      transform: [1, 0, 0, 1, -x * w, -y * h],
    }).promise;
    return await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
  } finally {
    canvas.width = 0;
  }
}
