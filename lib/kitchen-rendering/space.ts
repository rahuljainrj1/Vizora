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
export const edges = ["Front", "Left", "Right", "Back"] as const;
export const analysisSchema = photoRoomOutputSchema.extend({
  edges: z.array(z.enum(edges)).max(4),
  review: z.string().max(600),
});
export const spaceSchema = z.object({
  type: z.enum(spaces),
  room: photoRoomSchema,
  finishes: photoFinishSchema,
  edges: z
    .array(z.enum(edges))
    .max(4)
    .refine((a) => new Set(a).size === a.length),
  review: z.string().max(600),
});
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
    room: {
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
