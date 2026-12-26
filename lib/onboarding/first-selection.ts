export type FirstProduct = { id: string; name: string; sku: string | null };

export function firstSelection(added: FirstProduct[], recent: FirstProduct[], changes: Record<string, boolean>) {
  const rows = new Map<string, FirstProduct>();
  for (const product of [...added, ...recent]) {
    if (!rows.has(product.id)) rows.set(product.id, product);
  }
  const defaults = new Set(added.map(product => product.id));
  return [...rows.values()].map(product => ({
    ...product, checked: changes[product.id] ?? defaults.has(product.id),
  }));
}
