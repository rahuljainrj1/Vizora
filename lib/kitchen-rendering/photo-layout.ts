import { z } from "zod";

export const maxRoomPhotos = 4;
export const maxRoomPhotoBytes = 800_000;
export const roomPhotoTypes = ["image/jpeg", "image/png", "image/webp"];

const roomPartSchema = z.object({
  kind: z.enum(["wall", "window", "cabinet", "worktop", "backsplash", "appliance", "fixture"]),
  x: z.number().min(-8).max(8),
  y: z.number().min(0).max(4.5),
  z: z.number().min(-8).max(8),
  width: z.number().min(0.01).max(16),
  height: z.number().min(0.01).max(4.5),
  depth: z.number().min(0.01).max(16),
});

export const photoFinishSchema = z.object({
  cabinet: z.enum(["oak", "sage", "charcoal", "walnut"]),
  worktop: z.enum(["quartz", "stone", "walnut", "marble"]),
  backsplash: z.enum(["subway", "ceramic", "marble"]),
  floor: z.enum(["limestone", "timber", "concrete"]),
});

export const photoRoomOutputSchema = z.object({
  finishes: photoFinishSchema.nullable(),
  room: z.object({
    width: z.number().min(1.5).max(16),
    depth: z.number().min(1.5).max(16),
    height: z.number().min(2).max(4.5),
    parts: z.array(roomPartSchema).min(1).max(90),
  }).nullable(),
});

type RoomBounds = { width: number; depth: number; height: number };

function fitsRoom(part: z.infer<typeof roomPartSchema>, { width, depth, height }: RoomBounds) {
  return Math.abs(part.x) + part.width / 2 <= width / 2 + 0.16 &&
    Math.abs(part.z) + part.depth / 2 <= depth / 2 + 0.16 &&
    part.y + part.height <= height + 0.05;
}

export const photoRoomSchema = photoRoomOutputSchema.shape.room.unwrap().refine(
  (room) => room.parts.every((part) => fitsRoom(part, room)),
  "Room features must fit within the estimated room dimensions.",
);

export type PhotoRoom = z.infer<typeof photoRoomSchema>;

export type PhotoLayout = { room: PhotoRoom; finishes: z.infer<typeof photoFinishSchema> };

// Keep small estimation errors from invalidating the entire room. Trim the
// overhang so wall and counter runs retain their photographed anchor points.
export function fitPhotoRoom(room: z.infer<typeof photoRoomOutputSchema.shape.room>) {
  if (!room) return null;

  const parts = room.parts.map((part) => {
    if (fitsRoom(part, room)) return part;
    const left = Math.max(part.x - part.width / 2, -room.width / 2 - 0.06);
    const right = Math.min(part.x + part.width / 2, room.width / 2 + 0.06);
    const back = Math.max(part.z - part.depth / 2, -room.depth / 2 - 0.06);
    const front = Math.min(part.z + part.depth / 2, room.depth / 2 + 0.06);
    const width = right - left;
    const depth = front - back;
    const height = Math.min(part.height, room.height - part.y);
    if (width < part.width - 0.5 || depth < part.depth - 0.5 || height < part.height - 0.25) return part;
    return { ...part, x: (left + right) / 2, z: (back + front) / 2, width, depth, height };
  });

  return { ...room, parts };
}
