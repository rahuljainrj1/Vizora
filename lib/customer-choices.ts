import type { SharedProduct } from "./types";
import type { CustomerDecision } from "./estimates/selection";

export function choiceGroups(products: SharedProduct[], decisions: Record<string, CustomerDecision>) {
  const confirmed: string[] = [], pending: string[] = [], alternatives: string[] = [], excluded: string[] = [];
  for (const { id } of products) {
    switch (decisions[id]) {
      case "confirmed": confirmed.push(id); break;
      case "alternative": alternatives.push(id); break;
      case "excluded": excluded.push(id); break;
      default: pending.push(id);
    }
  }
  return { confirmed, pending, alternatives, excluded };
}

export function comparisonSummary(products: SharedProduct[]) {
  const differences: string[] = [], shared: string[] = [], missing: string[] = [];
  for (const [key, label] of [["material_type", "Material"], ["finish_color", "Finish"]] as const) {
    const values = products.map(product => product[key]?.trim());
    if (values.some(value => !value)) missing.push(label);
    const distinct = new Set(values.filter(Boolean).map(value => value?.toLowerCase()));
    if (distinct.size > 1) differences.push(label);
    else if (values.every(Boolean)) shared.push(label);
  }
  return [
    differences.length && "Different " + differences.join(" and ").toLowerCase(),
    shared.length && "Same " + shared.join(" and ").toLowerCase(),
    missing.length && missing.join(" and ").toLowerCase().replace(/^./, char => char.toUpperCase()) + " details incomplete",
  ].filter(Boolean).join(" · ");
}
