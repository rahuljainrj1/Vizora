import { footprint,runFor } from "../../../lib/kitchen-rendering/footprint";
import { spaceSchema, type Space } from "@/lib/kitchen-rendering/space";
import {
  catalogueReferenceSchema,
  cabinetFinishes,
  worktopFinishes,
  backsplashFinishes,
  floorFinishes,
  wallFinish,
  type MaterialAsset,
} from "@/lib/product-assets/materials";
import { z } from "zod";

const granite = {
  ...worktopFinishes.stone,
  id: "granite",
  label: "Black granite",
  source: "Granite001A",
  tint: "#494949",
  maps: {
    albedo: "/materials/Granite001A/albedo.jpg",
    normal: "/materials/Granite001A/normal.jpg",
    roughness: "/materials/Granite001A/roughness.jpg",
  },
};
const wood = [
  ...Object.values(cabinetFinishes),
  {
    ...cabinetFinishes.sage,
    id: "cashmere",
    label: "Cashmere",
    tint: "#c9b89e",
    relief: 0.035,
    roughness: 0.76,
  },
];
const floorOptions: MaterialAsset[] = [
  ...Object.values(floorFinishes),
  {
    ...floorFinishes.concrete,
    id: "sand-concrete",
    label: "Sand concrete",
    tint: "#cfbfa9",
    metres: [3.6, 3.6],
    relief: 0.17,
  },
];
const stone = [
  { ...worktopFinishes.quartz, label: "Ivory quartz" },
  granite,
  worktopFinishes.marble,
  worktopFinishes.stone,
];
const metals = ["Steel", "Brass", "Graphite"].map((label, i) => ({
  ...wallFinish,
  category: "Metal",
  source: "Procedural metal",
  id: label,
  label,
  tint: ["#dedbd5", "#d6ad65", "#484849"][i],
  metalness: 0.85,
  relief: 0.02,
}));
function product(
  id: string,
  name: string,
  options: MaterialAsset[],
  price: number,
  size: number[] = [],
  handles = false,
) {
  return { id, name, options, price, size, handles };
}
export const products = [
  ...[730, 730, 730, 730, 800].map((w, i) =>
    product(
      "upper" + i,
      "Wall cabinet " + (i + 1),
      wood,
      12400,
      [w, 860, 342],
      true,
    ),
  ),
  ...[600, 680, 660, 640, 740, 760, 840].map((w, i) =>
    product(
      "base" + i,
      i === 5 ? "Oven housing" : "Base cabinet " + (i + 1),
      wood,
      16200,
      [w, 884, 610],
      i !== 5,
    ),
  ),
  ...[0, 1, 2].map((i) =>
    product(
      "island" + i,
      "Island drawers " + (i + 1),
      wood,
      19500,
      [700, 884, 860],
      true,
    ),
  ),
  product("panels", "Island cladding", wood, 15800),
  product("tower", "Loft and fridge surround", wood, 11200),
  product("counter", "Countertop", stone, 32500, [4940, 40, 680]),
  product("slab", "Island top", stone, 28400, [2220, 40, 1187]),
  product(
    "splash",
    "Backsplash",
    Object.values(backsplashFinishes),
    14900,
    [4940, 640, 22],
  ),
  product("floor", "Floor", floorOptions, 46500),
  product(
    "wall",
    "Walls",
    [wallFinish, ...Object.values(backsplashFinishes)],
    18200,
  ),
  product("sink", "Sink", metals, 8300, [560, 160, 390]),
  product("tap", "Mixer tap", metals, 5800),
];
export type Product = (typeof products)[number];
export const finishes = [
  "Matte",
  "Satin",
  "Glossy",
  "Textured",
  "Polished",
  "Brushed",
];
export const handles = ["Bar", "Knob", "Edge pull", "Handleless"];
const choice = z.tuple([
  z.int().min(0).max(4),
  z.int().min(0).max(5),
  z.string().regex(/^#[a-f0-9]{6}$/i),
  z.int().min(0).max(3),
  z.int().min(0).max(350),
  z.int().min(0).max(350),
  z.int().min(0).max(120),
]);
export type Choice = z.infer<typeof choice>;
const supplierSchema = z.object({
  reference: catalogueReferenceSchema,
  label: z.string().max(260),
});
export type Supplier = z.infer<typeof supplierSchema>;
export type Project = {
  supplier?: Record<string, Supplier>;
  name: string;
  items: Choice[];
  space?: Space;
  budget?: number;
  extras?: string[];
};
const railOptions = [
  "Vertical steel",
  "Horizontal bars",
  "Aluminium",
  "Glass",
  "Frameless",
].map((label, i) => ({ ...metals[i === 2 ? 2 : 0], label, id: "rail" + i }));
export function catalog(space?: Space): Product[] {
  if (!space)
    return [
      ...products,
      product(
        "railFront",
        "Terrace railing",
        railOptions,
        35880,
        [9200, 1100, 45],
      ),
    ];
  const { room } = space;
  const list = space.edges.map((edge) => {
    const length = runFor(room,edge).length;
    return product(
      "rail" + edge,
      edge + " railing",
      railOptions,
      Math.round(3900 * length),
      [Math.round(length * 1000), 1100, 40],
    );
  });
  list.push(
    product(
      "floor",
      "Floor",
      floorOptions,
      Math.round(footprint(room).area * 1400),
    ),
  );
  room.parts.forEach((part, i) => {
    const { kind, width, height, depth } = part;
    const options =
      kind === "cabinet"
        ? wood
        : kind === "wall"
          ? [wallFinish, ...Object.values(backsplashFinishes)]
          : kind === "worktop"
            ? [...stone, cabinetFinishes.walnut]
            : kind === "backsplash"
              ? Object.values(backsplashFinishes)
              : null;
    if (!options) return;
    const area =
      kind === "worktop" ? width * depth : Math.max(width, depth) * height;
    list.push(
      product(
        "part" + i,
        kind[0].toUpperCase() + kind.slice(1) + " " + (i + 1),
        options,
        Math.round(
          area *
            { cabinet: 18000, worktop: 8600, wall: 650, backsplash: 2400 }[
              kind as "wall"
            ],
        ),
        [width, height, depth].map((n) => Math.round(n * 1000)),
      ),
    );
  });
  return list;
}
export function fromSpace(space: Space): Project {
  return {
    name: space.type,
    space,
    items: catalog(space).map((p): Choice => {
      if (p.id.startsWith("rail")) return [1, 1, "#ffffff", 0, 100, 65, 30];
      const kind =
        p.id === "floor"
          ? "floor"
          : space.room.parts[Number(p.id.slice(4))].kind;
      const id =
        kind === "wall"
          ? "plaster"
          : space.finishes[kind as keyof Space["finishes"]];
      return [
        Math.max(
          0,
          p.options.findIndex((a) => a.id === id),
        ),
        1,
        "#ffffff",
        0,
        0,
        0,
        0,
      ];
    }),
  };
}
function existingRail(): Choice {
  return [1, 1, "#ffffff", 0, 100, 65, 30];
}
export function initial(): Project {
  return {
    name: "Courtyard kitchen",
    items: catalog().map((p): Choice => {
      if (p.id === "railFront") return existingRail();
      if (p.options === wood) {
        const island = p.id.startsWith("island") || p.id === "panels";
        return [
          island ? 0 : 1,
          1,
          island ? "#ffffff" : "#d2b89c",
          p.handles ? 2 : 0,
          0,
          0,
          0,
        ];
      }
      if (p.id === "floor") return [1, 1, "#ffffff", 0, 0, 0, 0];
      return [
        p.id === "splash" ? 3 : p.options === stone ? 2 : 0,
        p.options === stone ? 4 : 1,
        "#ffffff",
        0,
        0,
        0,
        0,
      ];
    }),
  };
}
export function decode(raw: string): Project {
  const data = z
    .object({
      name: z.string().max(60),
      items: z.array(choice).max(99),
      space: spaceSchema.optional(),
      supplier: z
        .record(z.string().regex(/^[a-z]+[0-9]*$/), supplierSchema)
        .optional(),
      extras: z.array(z.string().max(24)).max(12).optional(),
      budget: z.number().min(0).max(1e9).optional(),
    })
    .parse(JSON.parse(raw));
  const products = catalog(data.space);
  if (
    data.supplier &&
    Object.keys(data.supplier).some((id) => !products.some((p) => p.id === id))
  )
    throw Error("Invalid product");
  // Older kitchen links predate the adjoining terrace.
  if (!data.space && data.items.length === products.length - 1)
    data.items.push(existingRail());
  if (data.items.length !== products.length) throw Error("Incomplete design");
  data.items.forEach(([m, , , h, x, y, d], i) => {
    const p = products[i];
    if (p.id.startsWith("rail")) {
      if (h > 1 || y > 100 || d > 60) throw Error("Invalid railing");
      return;
    }
    if (
      !p.options[m] ||
      (!p.handles && h) ||
      (!p.id.startsWith("upper") && (x || y || d))
    )
      throw Error("Invalid configuration");
  });
  return data;
}
export function dimensions(p: Product, c: Choice) {
  if (p.id.startsWith("rail")) return [p.size[0], 1000 + c[4], 15 + c[6]];
  return p.size.map((v, i) => v - Number(c[4 + i]));
}
export function price(p: Product, c: Choice) {
  if (
    p.name === "Terrace railing" &&
    existingRail().every((v, i) => v === c[i])
  )
    return 0;
  if (p.id.startsWith("rail"))
    return Math.round(
      p.price *
        [1, 1.1, 1.22, 1.65, 2.1][c[0]] *
        (1 + c[4] / 1500 + c[6] / 600 + c[3] * 0.12),
    );
  const ratio = dimensions(p, c).reduce((a, v, i) => (a * v) / p.size[i], 1);
  return Math.round(
    p.price *
      ratio *
      (1 +
        [0, 0.18, 0.12, 0.08, 0.23][c[0]] +
        [0, 0.03, 0.09, 0.06, 0.12, 0.07][c[1]]) +
      (p.handles ? [450, 250, 650, 0][c[3]] : 0),
  );
}
export const money = (amount: number) => "₹" + amount.toLocaleString("en-IN");
