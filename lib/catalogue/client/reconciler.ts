import { key, type RecordInput } from "./types";
import { fieldsSchema } from "../model.mjs";
import { evaluate } from "./confidence";

export function reconcile(pages: RecordInput[][]) {
  const seen = new Map<string, RecordInput>();
  const codes = new Map<string, RecordInput>();
  let duplicates = 0;
  const records = pages.map((rows) =>
    rows.filter((row) => {
      const f = row.fields;
      const parsed = fieldsSchema.safeParse(f);
      if (!parsed.success)
        for (const issue of parsed.error.issues) {
          const field = issue.path[0] as keyof typeof f;
          if (field) {
            f[field] = null;
            (row.warnings ??= []).push("Unsupported field length · " + field);
          }
        }
      if (row.evidence.length > 16000) {
        row.evidence = row.evidence.slice(0, 16000);
        (row.warnings ??= []).push("Source exceeds evidence limit");
      }
      const id = JSON.stringify([
        row.method,
        f.sku?.toLowerCase(),
        f.name?.toLowerCase(),
        f.variants,
        f.material,
        f.collection,
        f.finish,
        f.dimensions,
        f.price,
        row.options,
      ]);
      const prev = seen.get(id);
      if (
        prev &&
        (f.sku ||
          f.variants ||
          row.method === "tile-panel" ||
          (prev.page === row.page && String(prev.box) === String(row.box))) &&
        key(prev.evidence) === key(row.evidence)
      ) {
        duplicates++;
        return false;
      }
      seen.set(id, row);
      if (f.sku) {
        const sku = f.sku.toLowerCase().trim(),
          prior = codes.get(sku);
        if (prior) for (const r of [prior, row]) (r.warnings ??= []).push("Conflicting product code");
        codes.set(sku, row);
      }
      return true;
    }),
  );
  return { records: records.map((rows) => rows.map(evaluate)), duplicates };
}
