import { samples } from "../tests/fixtures/browser-truth.mjs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/\s/g, "");
const area = ([x, y, r, b]) => Math.max(0, r - x) * Math.max(0, b - y);
function overlap(a, b) {
  if (!a || !b) return !a && !b;
  const intersection = area([
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ]);
  return intersection / (area(a) + area(b) - intersection) >= 0.65;
}
export function score(file, pages, expected = samples[file]) {
  if (!expected) return { file, status: "No annotations" };
  const remaining = pages.flatMap((p) => p.records.map((r, i) => ({ ...r, bytes: p.sizes[i]?.[0] })));
  const detected = remaining.length,
    failures = [];
  let matches = 0,
    passed = 0,
    images = 0;
  for (const row of expected) {
    const i = remaining.findIndex(
      (r) =>
        r.page === row.page &&
        (row.sku
          ? norm(r.fields.sku) === norm(row.sku)
          : norm(r.fields.name) === norm(row.name) && norm(r.fields.material) === norm(row.attributes?.material)),
    );
    if (i < 0) {
      failures.push([row.page, row.sku ?? row.name, "missing"]);
      continue;
    }
    const r = remaining.splice(i, 1)[0];
    matches++;
    const errors = [];
    if (row.name && norm(r.fields.name) !== norm(row.name)) errors.push("name");
    if (row.parent && r.parent !== row.parent) errors.push("parent");
    if (
      row.prices &&
      JSON.stringify(r.fields.price ? [Number(r.fields.price)] : r.options?.map((o) => Number(o.price))) !==
        JSON.stringify(row.prices)
    )
      errors.push("options");
    if (row.variants?.length && norm(r.fields.variants) !== norm(row.variants.join("\n"))) errors.push("variants");
    if (row.point && row.photo === undefined) {
      const contains = ([x, y]) =>
        r.photo && x >= r.photo[0] && x <= r.photo[2] && y >= r.photo[1] && y <= r.photo[3];
      if (
        contains(row.point) &&
        r.bytes > 0 &&
        !expected.some((o) => o !== row && o.page === row.page && o.point && contains(o.point))
      )
        images++;
      else errors.push("image");
    }
    if (row.photo !== undefined) {
      if (overlap(row.photo, r.photo) && (!row.photo || r.bytes > 0)) images++;
      else errors.push("image");
    }
    for (const [k, v] of Object.entries(row.attributes ?? {})) if (norm(r.fields[k]) !== norm(v)) errors.push(k);
    if (!r.eligible) errors.push("unresolved", ...r.warnings);
    if (errors.length) failures.push([row.page, row.sku ?? row.name, errors.join(", ")]);
    else passed++;
  }
  return {
    file,
    expected: expected.length,
    detected,
    matches,
    passed,
    images,
    imageChecks: expected.filter((r) => r.photo !== undefined || r.point).length,
    precision: detected ? matches / detected : 0,
    recall: expected.length ? matches / expected.length : 0,
    annotatedPassRate: expected.length ? passed / expected.length : 0,
    failedPages: pages.filter((p) => p.issues?.some((s) => s.startsWith("Page failed"))).map((p) => p.page),
    unmatched: remaining.map((r) => [r.page, r.fields.sku ?? r.fields.name]),
    failures,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const file of Object.keys(samples)) {
    const { failures, unmatched, ...counts } = score(
      file,
      JSON.parse(await readFile("tmp/client-benchmark/" + file + ".json")),
    );
    console.log(counts, failures.slice(0, 3), unmatched.slice(0, 3));
  }
}
