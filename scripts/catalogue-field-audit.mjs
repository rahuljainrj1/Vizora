import { readFile } from "node:fs/promises";
import { samples } from "../tests/fixtures/browser-truth.mjs";
import { score } from "./catalogue-browser-score.mjs";
const counts = {};
for (const [file, rows] of Object.entries(samples)) {
  const pages = JSON.parse(
    await readFile(
      "tmp/client-benchmark/" + file + (process.argv.includes("--live") ? ".live" : "") + ".json",
    ),
  );
  const result = score(file, pages);
  console.log(file, result.passed, result.expected, result.images, result.failures.slice(0, 6));
  if (result.passed !== result.expected || result.failedPages.length || result.unmatched.length)
    process.exitCode = 1;
  const norm = (v) =>
    String(v ?? "")
      .toLowerCase()
      .replace(/\s/g, "");
  const check = (k, v) => {
    const a = (counts[k] ??= [0, 0]);
    a[1]++;
    if (v) a[0]++;
  };
  const remaining = pages.flatMap((p) => p.records);
  for (const t of rows) {
    const i = remaining.findIndex(
      (r) =>
        r.page === t.page &&
        (t.sku
          ? norm(t.sku) === norm(r.fields.sku)
          : norm(r.fields.name) === norm(t.name) && norm(r.fields.material) === norm(t.attributes?.material)),
    );
    const r = i < 0 ? null : remaining.splice(i, 1)[0];
    for (const [key, value] of Object.entries({ sku: t.sku, name: t.name, ...t.attributes }))
      if (value) check(key, norm(r?.fields[key]) === norm(value));
    if (t.parent) check("parent", r?.parent === t.parent);
    if (t.variants?.length) check("variants", norm(r?.fields.variants) === norm(t.variants.join("\n")));
    if (t.prices) {
      const options = r?.fields.price ? [r.fields] : (r?.options ?? []);
      for (const [j, value] of t.prices.entries()) {
        check("CORE amount", Number(options[j]?.price) === value);
        check("CORE currency", options[j]?.currency === "INR");
        if (/^CBP-\d+$/.test(t.sku)) check("profile unit", options[j]?.pricingUnit === "RFT");
      }
    }
  }
}
console.log(counts);

if (Object.values(counts).some(([matched,total])=>matched!==total)) process.exitCode=1;
