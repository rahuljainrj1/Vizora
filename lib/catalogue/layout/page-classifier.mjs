const lower = geometry => geometry.lines.map(line => line.text).join(" ").toLowerCase();
export function classifyPage(geometry) {
  const text = lower(geometry), imageCount = geometry.images.length, words = geometry.words.length;
  const rows = new Map();
  for (const word of geometry.words) { const y = word.bbox ? Math.round((word.bbox[1] + word.bbox[3]) / 2 / 8) : 0; rows.set(y, (rows.get(y) ?? 0) + 1); }
  const checks = [
    ["contents-keyword-and-folio", /\b(contents|index)\b/.test(text) && /\b\d{1,3}\b/.test(text), "contents", 0.86],
    ["reference-keyword", /\b(installation|install|dimensions?|measuring guide|technical data)\b/.test(text), "reference", 0.79],
    ["price-table-keywords-and-amount", /\b(price|list price|retail|sku|product code)\b/.test(text) && /\b\d+[.,]\d{2}\b/.test(text), "table", 0.8],
    ["six-or-more-images-and-12-words", imageCount >= 6 && words >= 12, "swatch-grid", 0.72],
    ["three-to-15-images", imageCount >= 3 && imageCount <= 15, "product-grid", 0.7],
    ["image-with-sparse-text", imageCount > 0 && words < 40, "brochure-photo", 0.66],
    ["text-dense-no-images", words > 0 && rows.size > 5 && imageCount === 0, "text", 0.63],
    ["any-text", words > 0, "product-sheet", 0.58],
  ];
  const fired = checks.find(([, ok]) => ok);
  return fired ? { rule: fired[0], type: fired[2], confidence: fired[3] } : { rule: "fallback-no-text-or-matching-layout", type: "other", confidence: 0.5 };
}
