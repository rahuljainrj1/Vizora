// FROZEN COPY of the original harness comparison logic (the compare.mjs that shipped with the
// first audit), wrapped in a function. It exists ONLY so tests/selftest.mjs can show which
// cases the old logic gets wrong. Do not use it to score real runs.
export function legacyCompare(result, truth) {
  const norm = value => String(value ?? "").trim().toLowerCase();
  const predicted = result.products ?? [];
  const expected = truth.products ?? [];
  const used = new Set();
  const matches = expected.map(item => {
    const index = predicted.findIndex((candidate, i) => !used.has(i) && norm(candidate.fields?.name) === norm(item.name) && (!item.sku || norm(candidate.fields?.sku) === norm(item.sku)));
    if (index >= 0) used.add(index);
    return index >= 0 ? predicted[index] : null;
  });
  const fields = new Set(["name", "sku", ...expected.flatMap(item => Object.keys(item.keyAttributes ?? {})), "price"]);
  const accuracy = {};
  for (const field of fields) {
    let correct = 0, total = 0;
    expected.forEach((item, index) => {
      const expectedValue = field === "name" || field === "sku" || field === "price" ? item[field] : item.keyAttributes?.[field];
      if (expectedValue === undefined) return;
      total++;
      if (norm(matches[index]?.fields?.[field]) === norm(expectedValue)) correct++;
    });
    accuracy[field] = { correct, total, rate: total ? correct / total : null };
  }
  const images = (result.assets ?? []).filter(asset => asset.kind === "image");
  const imageEntries = expected.filter(item => item.imageSha256 !== undefined);
  let mismatches = 0;
  for (const item of imageEntries) {
    const candidate = predicted.find(row => norm(row.fields?.name) === norm(item.name) && (!item.sku || norm(row.fields?.sku) === norm(item.sku)));
    const selected = candidate?.image ? images.find(image => image.ref === candidate.image) : null;
    if (!selected || norm(selected.sha256) !== norm(item.imageSha256)) mismatches++;
  }
  const keys = predicted.map(row => `${norm(row.fields?.name)}|${norm(row.fields?.sku)}`);
  return {
    precision: predicted.length ? used.size / predicted.length : 0,
    recall: expected.length ? used.size / expected.length : 0,
    perFieldAccuracy: accuracy,
    imageToProductMismatchRate: imageEntries.length ? mismatches / imageEntries.length : null,
    duplicateRate: keys.length ? (keys.length - new Set(keys).size) / keys.length : 0,
  };
}
