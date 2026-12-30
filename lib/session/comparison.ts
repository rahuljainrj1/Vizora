// Public session events are ordered oldest first by selection version.
// Opening a preview is analytics only once the customer has edited Compare.
export function savedComparison(
  events: readonly { event_type: string; metadata: unknown }[],
  productIds: readonly string[],
): string[] {
  let legacy: unknown;
  let current: unknown;
  for (const event of events) {
    if (event.event_type !== "comparison_changed" && event.event_type !== "compare_opened") continue;
    const meta = event.metadata;
    if (!meta || typeof meta !== "object" || !("compareIds" in meta) || !Array.isArray(meta.compareIds)) continue;
    if (event.event_type === "comparison_changed" || ("comparisonEdit" in meta && meta.comparisonEdit === true)) current = meta.compareIds;
    else legacy = meta.compareIds;
  }
  const selected = current ?? legacy;
  if (!Array.isArray(selected)) return [];
  const available = new Set(productIds);
  return [...new Set(selected.filter((id): id is string => typeof id === "string" && available.has(id)))].slice(0, 3);
}
