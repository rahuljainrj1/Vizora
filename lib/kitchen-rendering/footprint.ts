export type Cut = { width: number; depth: number };
export type Slab = Cut & { left?: Cut | null; right?: Cut | null };
export const perimeter = [
  "Front",
  "Left",
  "Right",
  "Back",
  "Left return",
  "Left recess",
  "Right return",
  "Right recess",
] as const;
export type Edge = (typeof perimeter)[number];
export function footprint({ width: w, depth: d, left, right }: Slab) {
  const x = w / 2,
    z = d / 2,
    l = left?.width ?? 0,
    r = right?.width ?? 0;
  const a = left?.depth ?? 0,
    b = right?.depth ?? 0;
  const strips = [{ x: (l - r) / 2, z: 0, width: w - l - r, depth: d }];
  const runs = [
    {
      edge: "Front",
      x: (l - r) / 2,
      z,
      length: w - l - r,
      horizontal: true,
      sign: 1,
    },
    { edge: "Back", x: 0, z: -z, length: w, horizontal: true, sign: -1 },
  ];
  for (const [side, sign, width, depth] of [
    ["Left", -1, l, a],
    ["Right", 1, r, b],
  ] as const) {
    runs.push({
      edge: side,
      x: sign * x,
      z: -depth / 2,
      length: d - depth,
      horizontal: false,
      sign,
    });
    if (!width) continue;
    const cx = sign * (x - width / 2);
    strips.push({ x: cx, z: -depth / 2, width, depth: d - depth });
    runs.push(
      {
        edge: side + " return",
        x: sign * (x - width),
        z: z - depth / 2,
        length: depth,
        horizontal: false,
        sign,
      },
      {
        edge: side + " recess",
        x: cx,
        z: z - depth,
        length: width,
        horizontal: true,
        sign: 1,
      },
    );
  }
  return { strips, runs, area: w * d - l * a - r * b };
}
export function runFor(room: Slab, edge: string) {
  const run = footprint(room).runs.find((r) => r.edge === edge);
  if (!run) throw Error("Unknown slab edge");
  return run;
}
export function outsideCut(room: Slab, p: Cut & { x: number; z: number }) {
  return [room.left, room.right].some(
    (cut, i) =>
      cut &&
      (i ? 1 : -1) * p.x + p.width / 2 > room.width / 2 - cut.width + 1e-6 &&
      p.z + p.depth / 2 > room.depth / 2 - cut.depth + 1e-6,
  );
}
