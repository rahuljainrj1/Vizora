import type { Choice } from "./catalog";

// Gross slab metres are quoted. The fabricated preview keeps 60 mm at either end.
export function assembly(metres: number, c: Choice) {
  const length = metres - 0.12;
  const bays = Math.ceil(length / 1.1);
  const span = length / bays;
  const frameless = c[0] === 4;
  const posts = frameless ? 0 : bays + 1;
  const panels = c[0] >= 3 ? bays : 0;
  const frame = (15 + c[6]) / 1000;
  const panelWidth = span - (frameless ? 0.012 : frame + 0.024);
  const panelHeight =
    1 +
    c[4] / 1000 -
    (frameless ? (c[3] === 1 ? -0.08 : 0.024) : frame + 0.114);
  return {
    length,
    bays,
    span,
    posts,
    panels,
    panelWidth,
    panelHeight,
    clamps: c[0] === 3 ? 4 * bays : 0,
    bolts: posts * 4 + (frameless && c[3] === 1 ? 2 * bays : 0),
    channel: frameless ? length : 0,
    handrail: frameless ? 0 : length + frame,
  };
}
