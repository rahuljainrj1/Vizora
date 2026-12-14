const center = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const intersectsX = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
export function groupCells(geometry) {
  const seenObjects = new Set();
  const seenPlacements = new Set();
  const rejected = [];
  const images = geometry.images.filter(image => {
    const width = image.bbox[2] - image.bbox[0], height = image.bbox[3] - image.bbox[1];
    if (image.src && seenObjects.has(image.src)) { rejected.push({ image, reason: "duplicate-image-object-id" }); return false; }
    if (image.src) seenObjects.add(image.src);
    if (width < 24 || height < 24) { rejected.push({ image, reason: "image-bbox-below-24pt-minimum" }); return false; }
    const placement = image.bbox.map(value => Math.round(value * 10) / 10).join(",");
    if (seenPlacements.has(placement)) { rejected.push({ image, reason: "duplicate-image-object-id-same-placement" }); return false; }
    seenPlacements.add(placement);
    return true;
  });
  const cells = images.map(image => {
    const [cx, cy] = center(image.bbox);
    const nearby = geometry.lines.map(line => {
      const [lx, ly] = center(line.bbox); const xOverlap = intersectsX(image.bbox, line.bbox);
      const belowGap = line.bbox[1] - image.bbox[3], besideGap = Math.max(image.bbox[0] - line.bbox[2], line.bbox[0] - image.bbox[2]);
      const dy = Math.abs(ly - cy);
      return { line, score: xOverlap > 0 && belowGap >= -24 && belowGap < 70 ? Math.max(0, belowGap) + (1 - xOverlap / Math.max(1, image.bbox[2] - image.bbox[0])) * 10 : dy < 60 && besideGap >= 0 && besideGap < 55 ? besideGap + dy * 0.4 : Infinity };
    }).filter(x => Number.isFinite(x.score)).sort((a,b) => a.score - b.score);
    const labelLines = nearby.length ? [nearby[0].line] : [];
    const codeLine = nearby.find(item => item.line !== labelLines[0] && item.score <= (nearby[0]?.score ?? 0) + 28 && /^(?=.*\d)[A-Z0-9][A-Z0-9._/-]{1,24}$/i.test(item.line.text.trim()));
    if (codeLine) labelLines.push(codeLine.line);
    const text = labelLines.map(x => x.text).join(" ");
    const reject = !text ? "no-text-within-label-proximity" :
      /^(?:materials?|handles?|colou?rs?|finishes?|types of wood|without handles|bar handles?|ceramic|quartz worktops?\*?|\*this is just a selection of the surfaces available)$/i.test(text.trim()) ? "section-heading-only" :
      text.length > 80 || /[.!?].{8,}/.test(text) ? "paragraph-or-caption-not-product-label" : null;
    return { image, bbox: [...image.bbox], text, labelLines, center: [cx, cy], rejectedReason: reject };
  });
  const sorted = [...cells].sort((a,b) => a.center[1]-b.center[1] || a.center[0]-b.center[0]);
  const headings = geometry.lines.filter(line => line.bbox[3] < (sorted[0]?.bbox[1] ?? Infinity));
  const accepted = [];
  for (const cell of cells) {
    const [cx, cy] = cell.center;
    cell.categoryHeading = headings.filter(line => line.bbox[3] < cy).sort((a,b) => cy-a.bbox[3] - (cy-b.bbox[3]))[0]?.text ?? null;
    const bits = cell.text.split(/\s{2,}|\s+(?=[A-Z0-9-]{2,}$)/).filter(Boolean);
    const codeIndex = bits.findIndex(value => /^(?=.*\d)[A-Z0-9][A-Z0-9._/-]{1,24}$/i.test(value));
    cell.fields = { name: bits.filter((_,i)=>i!==codeIndex).join(" ").trim() || null, sku: codeIndex >= 0 ? bits[codeIndex] : null,
      productType: "finish option", category: cell.categoryHeading };
    const key = (cell.fields.name ?? "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
    if (!cell.rejectedReason && accepted.some(other => (other.fields.name ?? "").toLocaleLowerCase().replace(/\s+/g, " ").trim() === key)) {
      cell.rejectedReason = "duplicate-label-for-repeated-image-or-cell";
    }
    if (!cell.rejectedReason) accepted.push(cell);
  }
  return { cells: cells.filter(cell => !cell.rejectedReason), rejected: [...rejected, ...cells.filter(cell => cell.rejectedReason).map(cell => ({ image: cell.image, text: cell.text, reason: cell.rejectedReason }))] };
}
