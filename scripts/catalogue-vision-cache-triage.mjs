import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const files = ["samples/02_tile-catalogue_grid.pdf", "samples/05_decor-swatch-sheet.pdf",
  "tmp/pdfs/vizora-catalog-sample.pdf", "samples/kitchenbook-2.pdf"];
const cache = join("docs/import-audit/runs/vision");
const counts = Object.fromEntries(files.map((file, index) => [index, { product: 0, uncertain: 0, none: 0 }]));
for (const name of (await readdir(cache)).filter(name => /^\d+-\d+\.json$/.test(name)).sort((a, b) => {
  const [af, ap] = a.slice(0, -5).split("-").map(Number);
  const [bf, bp] = b.slice(0, -5).split("-").map(Number);
  return af - bf || ap - bp;
})) {
  const [index, page] = name.slice(0, -5).split("-").map(Number);
  if (!files[index]) continue;
  const entry = JSON.parse(await readFile(join(cache, name), "utf8"));
  const result = entry.result;
  const region = result.regions[0];
  const focus = region?.kind ?? "grid";
  const triage = { layout: result.layout, grid: result.grid, focus,
    name: region?.fields.find(field => field.key === "name")?.value ?? "" };
  if (triage.grid in counts[index]) counts[index][triage.grid]++;
  const disagreesWithS1 = triage.layout !== "cards" || triage.grid !== "product" || triage.focus !== "grid" || triage.name !== "";
  console.log(JSON.stringify({ file: files[index], page, ...triage, disagreesWithS1 }));
}
for (const [index, byGrid] of Object.entries(counts))
  console.log(JSON.stringify({ file: files[index], counts: byGrid }));
