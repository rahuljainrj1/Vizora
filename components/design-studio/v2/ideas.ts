import { selectedFurnishings } from "./furnishings";
import { catalog, price, initial, type Choice, type Project } from "./catalog";
export const palettes = ["Warm natural", "Minimal", "Industrial", "Luxury"];
export function estimate(project: Project) {
  return catalog(project.space).reduce(
    (sum, p, i) => sum + price(p, project.items[i]),
    selectedFurnishings(project).reduce((sum, p) => sum + p.price, 0),
  );
}
// Start with the least expensive compatible specification, then upgrade in
// order of preference without changing geometry or installation dimensions.
export function propose(
  project: Project,
  style: number,
  preferences?: number[],
): Project {
  const products = catalog(project.space);
  const items = products.map((p, i): Choice => {
    if (p.name === "Terrace railing") return initial().items[i];
    const c = project.items[i];
    return [0, 0, "#ffffff", p.handles ? 3 : c[3], c[4], c[5], c[6]];
  });
  const next = { ...project, items };
  delete next.supplier;
  let left = (project.budget ?? Infinity) - estimate(next);
  products.forEach((p, i) => {
    if (p.name === "Terrace railing") return;
    const c = items[i];
    const rail = p.id.startsWith("rail");
    const preferred =
      preferences?.[i] ??
      (rail
        ? [3, 4, 2, 3]
        : p.options[0].id === "oak"
          ? [0, 2, 3, 1]
          : [1, 0, 2, 2])[style];
    const m = Math.min(preferred, p.options.length - 1);
    const tint = ["#ffeacd", "#ffffff", "#bababa", "#fce6cc"][style];
    for (const [option, finish] of [
      [m, [1, 0, 5, 4][style]],
      [m, 0],
      [0, 0],
    ]) {
      const candidate: Choice = [
        option,
        finish,
        tint,
        p.handles ? [0, 3, 2, 1][style] : c[3],
        c[4],
        c[5],
        c[6],
      ];
      const delta = price(p, candidate) - price(p, c);
      if (delta <= left) {
        items[i] = candidate;
        left -= delta;
        break;
      }
    }
  });
  return next;
}
