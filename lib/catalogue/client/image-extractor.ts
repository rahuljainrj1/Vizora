import type { Box } from "./pdf-reader";
export function crop(c: OffscreenCanvas, [x, y, r, b]: Box, scale = 1, enhance = false) {
  const w = c.width / 1000,
    h = c.height / 1000;
  const tile = new OffscreenCanvas(
    Math.max(1, Math.round((r - x) * w * scale)),
    Math.max(1, Math.round((b - y) * h * scale)),
  );
  const ctx = tile.getContext("2d")!;
  if (enhance) ctx.filter = "grayscale(1) contrast(170%)";
  ctx.drawImage(c, x * w, y * h, (r - x) * w, (b - y) * h, 0, 0, tile.width, tile.height);
  return tile;
}

// Find a closed, thin frame around a product inset. A dark photograph by
// itself must not qualify, so both horizontal and vertical edges must agree.
export function framedInset(canvas: OffscreenCanvas): Box | undefined {
  const tile = crop(canvas, [0, 0, 1000, 1000], 1000 / canvas.height);
  const w = tile.width,
    h = tile.height;
  const pixels = tile.getContext("2d")!.getImageData(0, 0, w, h).data;
  tile.width = 0;
  const dark = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return pixels[i] + pixels[i + 1] + pixels[i + 2] < 460;
  };
  const segments: { x: number; y: number; end: number }[] = [];
  for (let y = 100; y < 800; y++) {
    let start = -1;
    for (let x = Math.floor(0.45 * w); x < w; x++) {
      if (dark(x, y)) {
        if (start < 0) start = x;
        continue;
      }
      if (start >= 0 && x - start > w * 0.19 && x - start < w * 0.47 && x > w * 0.85)
        segments.push({ x: start, y, end: x });
      start = -1;
    }
  }
  for (const b of segments.reverse()) {
    if (b.y < 450) break;
    for (const a of segments) {
      if (b.y - a.y < 190 || Math.abs(a.end - b.end) > 5) continue;
      const vertical = (x: number) => {
        let count = 0;
        for (let y = a.y; y <= b.y; y++) if (dark(x - 1, y) || dark(x, y) || dark(x + 1, y)) count++;
        return count / (b.y - a.y) > 0.92;
      };
      if (vertical(b.x) && vertical(b.end - 1))
        return [Math.round((b.x * 1000) / w) + 2, a.y + 2, Math.round((b.end * 1000) / w) - 2, b.y - 2];
    }
  }
}

// Projection profiles recover repeated dark-background photos on flattened pages.
export function rasterCells(c: OffscreenCanvas, finishes = false) {
  const w = c.width,
    h = c.height;
  const pixels = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const dark = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return pixels[i] + pixels[i + 1] + pixels[i + 2] < (finishes ? 726 : 540);
  };
  function runs(n: number, test: (i: number) => boolean) {
    const result: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      if (!test(i)) continue;
      const start = i;
      while (i < n && test(i)) i++;
      if (i - start > n * 0.07 && i - start < n * 0.46) result.push([start, i]);
    }
    return result;
  }
  const bands = runs(h, (y) => {
    let count = 0;
    for (let x = 0; x < w; x += 4) if (dark(x, y)) count++;
    return count * 4 > w * (finishes ? 0.095 : 0.13);
  });
  const boxes: Box[] = [];
  for (const [top, bottom] of bands) {
    const spans = runs(w, (x) => {
      let count = 0;
      for (let y = top; y < bottom; y += 3) if (dark(x, y)) count++;
      return count * 3 > (bottom - top) * 0.36;
    });
    for (const [left, right] of spans)
      boxes.push([
        Math.round((left * 1000) / w),
        Math.round((top * 1000) / h),
        Math.round((right * 1000) / w),
        Math.round((bottom * 1000) / h),
      ]);
  }
  return boxes
    .filter(
      ([x, y, r, b]) =>
        boxes.filter(([a, t, c, d]) => Math.abs(c - a - r + x) < 14 && Math.abs(d - t - b + y) < 14).length >=
        4,
    )
    .slice(0, 48);
}

// Repeated full-width separators on technical scans. Require evenly spaced
// rows, then let OCR confirm that each row has an actual part code.
export function ruledRows(c: OffscreenCanvas) {
  const { width: w, height: h } = c;
  const pixels = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const edges: number[] = [];
  for (let y = Math.floor(h * 0.13); y < h * 0.89; y++) {
    let count = 0;
    for (let x = 0; x < w; x += 6) {
      const j = (y * w + x) * 4;
      if (pixels[j] + pixels[j + 1] + pixels[j + 2] < 575) count++;
    }
    const v = Math.round((y * 1000) / h);
    if (count * 6 > w * 0.92 && v - (edges.at(-1) ?? 0) > 15) edges.push(v);
  }
  if (edges.length < 3 || edges.length > 10) return [];
  const step = (edges.at(-1)! - edges[0]) / (edges.length - 1);
  if (step < 90 || edges.some((v, i) => i && Math.abs(v - edges[i - 1] - step) > 16)) return [];
  return [
    Math.max(0, Math.round(edges[0] - step)),
    ...edges,
    Math.min(1000, Math.round(edges.at(-1)! + step)),
  ];
}

// Only use an unrotated embedded bitmap with a matching aspect ratio. The
// rendered region is authoritative for clipped, layered or low-res assets.
export async function originalImage(
  page: import("pdfjs-dist").PDFPageProxy,
  id: string | undefined,
  box: Box,
  canvas: OffscreenCanvas,
) {
  if (!id) return;
  const store = id.startsWith("g_") ? page.commonObjs : page.objs;
  if (!store.has(id)) return;
  const img = store.get(id)?.bitmap;
  if (!(img instanceof ImageBitmap)) return;
  const w = ((box[2] - box[0]) * canvas.width) / 1000,
    h = ((box[3] - box[1]) * canvas.height) / 1000;
  if (img.width < w || img.height < h || Math.abs((img.width * h) / (img.height * w) - 1) > 0.04) return;
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = new OffscreenCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
  try {
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await c.convertToBlob({ type: "image/jpeg", quality: 0.93 });
  } finally {
    c.width = 0;
  }
}

// A shaded rendering sits between blank gutters. Thin line drawings are
// retained on the source page and must not overlap the product crop.
export function separatedRendering(canvas: OffscreenCanvas, box: Box) {
  const tile = crop(canvas, box, 0.5);
  const { width: w, height: h } = tile;
  try {
    const pixels = tile.getContext("2d")!.getImageData(0, 0, w, h).data;
    let shaded = 0,
      edge = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const value = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
        if (value < 235 && (x < 3 || x >= w - 3 || y < 3 || y >= h - 3)) edge++;
        if (value > 40 && value < 230) shaded++;
      }
    return edge < (w + h) * 0.025 && shaded > w * h * 0.08 && shaded < w * h * 0.8;
  } finally {
    tile.width = 0;
  }
}

// Reflect the clean interior along both axes so opposite edges match.
// Leave labels at the bottom of printed option cards out of the repeat.
export async function seamlessSample(blob: Blob, caption: boolean) {
  const bitmap = await createImageBitmap(blob);
  const w = Math.min(512, Math.floor(bitmap.width * 0.84)),
    h = Math.min(512, Math.floor(bitmap.height * (caption ? 0.52 : 0.84)));
  if (Math.min(w, h) < 16) {
    bitmap.close();
    return;
  }
  const tile = new OffscreenCanvas(w * 2, h * 2);
  try {
    const ctx = tile.getContext("2d")!;
    for (const x of [1, -1])
      for (const y of [1, -1]) {
        ctx.setTransform(x, 0, 0, y, x < 0 ? w * 2 : 0, y < 0 ? h * 2 : 0);
        ctx.drawImage(
          bitmap,
          bitmap.width * 0.08,
          bitmap.height * 0.08,
          bitmap.width * 0.84,
          bitmap.height * (caption ? 0.52 : 0.84),
          0,
          0,
          w,
          h,
        );
      }
    return await tile.convertToBlob({ type: "image/jpeg", quality: 0.94 });
  } finally {
    bitmap.close();
    tile.width = 0;
  }
}
