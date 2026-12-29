import { z } from "zod";
import {
  photoRoomSchema,
  photoRoomOutputSchema,
  photoFinishSchema,
} from "./photo-layout";

export const spaces = [
  "Balcony",
  "Kitchen",
  "Living room",
  "Bedroom",
  "Bathroom",
  "Terrace",
] as const;
import { footprint, perimeter, outsideCut } from "./footprint";
export const edges = perimeter;
const cut = z.object({
  width: z.number().min(0.35).max(15.65),
  depth: z.number().min(0.35).max(15.65),
});
const source = z.enum(["Estimated", "Label", "Scale", "Entered", "Sample"]);
const sources = z.object({ width: source, depth: source, height: source });
const measuredRoom = photoRoomOutputSchema.shape.room
  .unwrap()
  .extend({
    left: cut.nullish(),
    right: cut.nullish(),
  })
  .refine((r) => photoRoomSchema.safeParse(r).success)
  .refine(
    (r) =>
      footprint(r).strips.every(
        (p) => p.width >= 0.34999 && p.depth >= 0.34999,
      ) && !r.parts.some((p) => outsideCut(r, p)),
  );
const doors = z
  .array(
    z.object({
      x: z.number().min(-8).max(8),
      z: z.number().min(-8).max(8),
      width: z.number().min(0.01).max(16),
      depth: z.number().min(0.01).max(16),
      height: z.number().min(0.2).max(4.5),
    }),
  )
  .max(16);
export const analysisSchema = photoRoomOutputSchema.extend({
  doors,
  left: cut.nullable(),
  right: cut.nullable(),
  sources: z.object({
    width: z.enum(["Estimated", "Label", "Scale"]),
    depth: z.enum(["Estimated", "Label", "Scale"]),
    height: z.enum(["Estimated", "Label", "Scale"]),
  }),
  edges: z.array(z.enum(edges)).max(8),
  review: z.string().max(600),
});
export const spaceSchema = z
  .object({
    type: z.enum(spaces),
    room: measuredRoom,
    doors: doors.optional(),
    sources: sources.optional(),
    finishes: photoFinishSchema,
    edges: z
      .array(z.enum(edges))
      .max(8)
      .refine((a) => new Set(a).size === a.length),
    review: z.string().max(600),
  })
  .refine(
    (s) =>
      !s.doors ||
      s.doors.every(
        (d) =>
          Math.abs(d.x) + d.width / 2 <= s.room.width / 2 + 0.16 &&
          Math.abs(d.z) + d.depth / 2 <= s.room.depth / 2 + 0.16 &&
          d.height <= s.room.height + 0.001 &&
          !outsideCut(s.room, d),
      ),
  )
  .refine((s) =>
    s.edges.every((e) => footprint(s.room).runs.some((r) => r.edge === e)),
  );
export type Space = z.infer<typeof spaceSchema>;
export const balcony: Space = {
  type: "Balcony",
  review:
    "Sample dimensions. Confirm exposed edges and measurements before specifying a railing.",
  edges: ["Front", "Left", "Right"],
  finishes: {
    cabinet: "oak",
    floor: "limestone",
    backsplash: "marble",
    worktop: "quartz",
  },
  room: {
    width: 4.8,
    depth: 2.2,
    height: 2.9,
    parts: [
      {
        kind: "wall",
        x: 0,
        y: 0,
        z: -1.08,
        width: 4.8,
        height: 2.9,
        depth: 0.1,
      },
      {
        kind: "window",
        x: 0,
        y: 0.05,
        z: -1,
        width: 3.4,
        height: 2.55,
        depth: 0.05,
      },
      {
        kind: "wall",
        x: 0,
        y: 2.6,
        z: -0.95,
        width: 4.8,
        height: 0.3,
        depth: 0.33,
      },
    ],
  },
};
export function resizeSpace(
  space: Space,
  width: number,
  depth: number,
  height: number,
): Space {
  const { room } = space;
  const sx = width / room.width,
    sy = height / room.height,
    sz = depth / room.depth;
  return spaceSchema.parse({
    ...space,
    doors: space.doors?.map((d) => ({
      ...d,
      x: d.x * sx,
      z: d.z * sz,
      width: d.width * sx,
      depth: d.depth * sz,
      height: d.height * sy,
    })),
    room: {
      ...room,
      width,
      height,
      depth,
      parts: room.parts.map((p) => ({
        ...p,
        x: p.x * sx,
        y: p.y * sy,
        z: p.z * sz,
        width: p.width * sx,
        height: p.height * sy,
        depth: p.depth * sz,
      })),
    },
  });
}
