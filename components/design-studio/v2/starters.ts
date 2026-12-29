import { balcony, type Space } from "@/lib/kitchen-rendering/space";
import { fromSpace, initial } from "./catalog";

// Use the same editable dimensions and product bindings as photo layouts.
export function startingProject(type: Space["type"] = "Kitchen") {
  if (type === "Kitchen") return initial();
  if (type === "Balcony") return fromSpace(structuredClone(balcony));
  const terrace = type === "Terrace";
  const bath = type === "Bathroom";
  const width = terrace ? 5.8 : bath ? 3.2 : 4.8;
  const depth = bath ? 3 : 4.2;
  const height = 2.85;
  const back = -depth / 2;
  const parts: Space["room"]["parts"] = [
    { kind: "wall", x: 0, y: 0, z: back + 0.05, width, height, depth: 0.1 },
  ];
  if (terrace) {
    parts.push({
      kind: "window",
      x: -1.42,
      y: 0.04,
      z: back + 0.15,
      width: 2.26,
      height: 2.48,
      depth: 0.07,
    });
  } else {
    const x = -width / 2 + 0.05;
    const sill = bath ? 1.55 : 0.38;
    const span = bath ? 1.35 : 2.6;
    parts.push(
      {
        kind: "window",
        x,
        y: sill,
        z: 0,
        width: 0.06,
        height: 2.48 - sill,
        depth: span,
      },
      { kind: "wall", x, y: 0, z: 0, width: 0.1, height: sill, depth: span },
      {
        kind: "wall",
        x,
        y: 2.48,
        z: 0,
        width: 0.1,
        height: height - 2.48,
        depth: span,
      },
    );
    for (const side of [-1, 1])
      parts.push({
        kind: "wall",
        x,
        y: 0,
        z: (side * (depth + span)) / 4,
        width: 0.1,
        height,
        depth: (depth - span) / 2,
      });
  }
  if (bath)
    parts.push(
      {
        kind: "cabinet",
        x: 0,
        y: 0.16,
        z: back + 0.38,
        width: 1.54,
        height: 0.65,
        depth: 0.56,
      },
      {
        kind: "worktop",
        x: 0,
        y: 0.81,
        z: back + 0.4,
        width: 1.58,
        height: 0.045,
        depth: 0.6,
      },
      {
        kind: "backsplash",
        x: 0,
        y: 0.855,
        z: back + 0.112,
        width: 1.58,
        height: 1.35,
        depth: 0.024,
      },
    );
  return fromSpace({
    type,
    room: { width, depth, height, parts },
    edges: terrace ? ["Front", "Left", "Right"] : [],
    finishes: {
      ...balcony.finishes,
      floor: terrace || bath ? "limestone" : "timber",
    },
    review: "Sample room. Check the dimensions before preparing an estimate.",
  });
}
