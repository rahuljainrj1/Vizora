import { outsideCut } from "../../../lib/kitchen-rendering/footprint";
import type { Space } from "@/lib/kitchen-rendering/space";

export const pieces = {
  dining: {
    name: "Dining table and four chairs",
    price: 48000,
    width: 2.1,
    depth: 2.1,
  },
  cafe: {
    name: "Bistro table and chairs",
    price: 12500,
    width: 0.74,
    depth: 1.64,
  },
  lowTable: {
    name: "Outdoor table and rug",
    price: 9500,
    width: 0.78,
    depth: 0.78,
  },
  seating: { name: "Two-seat sofa", price: 32000, width: 1.96, depth: 0.88 },
  bed: { name: "Bed and linens", price: 36500, width: 1.7, depth: 2.15 },
  plant: { name: "Potted plant", price: 2400, width: 0.56, depth: 0.56 },
};
type Kind = keyof typeof pieces;
type Placement = {
  kind: Kind;
  x: number;
  z: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  id: string;
  name: string;
  price: number;
};
export function furnishings(space?: Space) {
  const list: Placement[] = [];
  function add(kind: Kind, x: number, z: number, height = 1) {
    const piece = pieces[kind];
    if (space) {
      const { room } = space;
      if (
        space.doors?.some(door=>Math.abs(x-door.x)<(piece.width+door.width)/2+.35 && Math.abs(z-door.z)<(piece.depth+door.depth)/2+.35) ||
        outsideCut(room,{x,z,width:piece.width,depth:piece.depth}) ||
        Math.abs(x) + piece.width / 2 > room.width / 2 - 0.09 ||
        Math.abs(z) + piece.depth / 2 > room.depth / 2 - 0.09
      )
        return;
      if (
        [...room.parts, ...list].some(
          (p) =>
            p.y < 1.85 &&
            Math.abs(x - p.x) < (piece.width + p.width) / 2 + 0.09 &&
            Math.abs(z - p.z) < (piece.depth + p.depth) / 2 + 0.09,
        )
      )
        return;
    }
    list.push({
      ...piece,
      kind,
      x,
      z,
      height,
      y: 0,
      id: kind + list.filter((p) => p.kind === kind).length,
    });
  }
  if (!space) {
    add("dining", 4.25, 0.65);
    add("plant", 5.49, -1.29, 1.57);
    add("plant", -2.73, -0.85, 1.24);
    add("plant", -2.68, 4.07, 1.6);
    add("plant", 5.41, 6.96, 1.54);
    add("cafe", -1.95, 6.08);
    add("seating", 3.54, 5.44);
    return list;
  }
  const { width, depth } = space.room;
  if (["Balcony", "Terrace"].includes(space.type) && width > 2.68)
    add("cafe", -width / 2 + 0.64, 0);
  if (space.type === "Terrace" && width >= 4.2 && depth >= 2.8)
    add("seating", width * 0.14, -depth / 2 + 0.83);
  if (
    space.type === "Terrace" &&
    list.some((p) => p.kind === "seating") &&
    depth >= 3.6
  )
    add("lowTable", width * 0.14, -depth / 2 + 1.96, 0.54);
  if (space.type === "Living room" && depth > 2.88)
    add("seating", 0, -depth / 2 + 0.79);
  if (space.type === "Bedroom") add("bed", 0, -depth / 2 + 1.32);
  if (space.type === "Kitchen" && width > 3.1) add("cafe", -width / 2 + 0.7, 0);
  for (const side of [1, -1]) {
    const x = side * (width / 2 - 0.54),
      z = side * (depth / 2 - 0.54);
    if (Math.abs(x) > 0.45) add("plant", x, z, side > 0 ? 1.48 : 1.08);
  }
  return list;
}
export function selectedFurnishings(project: {
  space?: Space;
  extras?: string[];
}) {
  return furnishings(project.space).filter((p) =>
    project.extras?.includes(p.id),
  );
}
