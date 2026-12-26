import type { EstimateRequest } from "../types";
import type { ProductSnapshot } from "./calculation";
import type { SelectionRow } from "./selection";

// A pricing request is not a purchase confirmation. Reject stale requests as
// a whole instead of silently dropping a line or substituting a different SKU.
export function requestProducts(
  items: EstimateRequest["items"],
  rows: SelectionRow[],
  snapshots: Map<string, ProductSnapshot>,
) {
  const current = new Map(rows.map(row => [row.id, row]));
  const products: ProductSnapshot[] = [];
  for (const item of items) {
    const row = current.get(item.id);
    const product = snapshots.get(item.id);
    if (!row?.selected || row.question || row.status === "excluded" || row.status === "alternative" ||
      !product || product.name !== item.name || product.sku !== (item.sku ?? "").trim() || product.finish !== (item.finish ?? "")) {
      return { conflict: item.name, products: [] };
    }
    products.push(product);
  }
  return { conflict: null, products };
}
