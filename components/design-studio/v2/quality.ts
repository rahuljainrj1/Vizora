import type { Space } from "../../../lib/kitchen-rendering/space";
import { footprint } from "../../../lib/kitchen-rendering/footprint";

type Part = Space["room"]["parts"][number];
type Rect = Pick<Part, "x" | "z" | "width" | "depth">;
function overlaps(a: Rect, b: Rect, tolerance = 0.005) {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 - tolerance &&
    Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - tolerance
  );
}

export function edgeConflicts(space: Space) {
  return footprint(space.room).runs.filter((run) => {
    if (!space.edges.some((e) => e === run.edge)) return false;
    const strip = {
      x: run.x,
      z: run.z,
      width: run.horizontal ? run.length - 0.12 : 0.16,
      depth: run.horizontal ? 0.16 : run.length - 0.12,
    };
    if (space.doors?.some((door) => overlaps(strip, door))) return true;
    return space.room.parts.some(
      (p) =>
        (p.kind === "wall" || p.kind === "window") &&
        p.y < 1.35 &&
        (run.horizontal
          ? Math.abs(p.z - run.z) <= p.depth / 2 + 0.025 &&
            Math.abs(p.x - run.x) < (p.width + run.length) / 2 - 0.16
          : Math.abs(p.x - run.x) <= p.width / 2 + 0.025 &&
            Math.abs(p.z - run.z) < (p.depth + run.length) / 2 - 0.16),
    );
  });
}

const floorKinds = ["fixture", "appliance", "cabinet"];
// Only close small reconstruction gaps in newly estimated floor objects.
// Do not move wall units or stack an appliance through a plinth.
export function alignFloor(space: Space) {
  const parts = space.room.parts;
  const adjusted: number[] = [];
  const next = parts.map((p, i) => {
    if (
      !floorKinds.includes(p.kind) ||
      p.y <= 0 ||
      p.y > 0.015 ||
      parts.some((other) => other !== p && other.y < p.y && overlaps(p, other))
    )
      return p;
    adjusted.push(i + 1);
    return { ...p, y: 0 };
  });
  return {
    space: adjusted.length
      ? { ...space, room: { ...space.room, parts: next } }
      : space,
    adjusted,
  };
}

export function inspectLayout(space: Space) {
  const { room, doors = [] } = space;
  const issues: string[] = [];
  const label = (i: number) => room.parts[i].kind + " " + (i + 1);
  for (const run of edgeConflicts(space))
    issues.push(
      run.edge +
        " railing crosses a wall, glazing or doorway. Check the exposed edges.",
    );
  for (const [i, p] of room.parts.entries()) {
    const title = label(i);
    const solid = floorKinds.includes(p.kind);
    if (
      p.y + p.height > room.height + 0.002 ||
      (solid &&
        (Math.abs(p.x) + p.width / 2 > room.width / 2 + 0.005 ||
          Math.abs(p.z) + p.depth / 2 > room.depth / 2 + 0.005))
    )
      issues.push(
        title + " extends outside the room. Check its position and size.",
      );
    if (
      solid &&
      p.y > 0.002 &&
      p.y < 0.35 &&
      !room.parts.some(
        (other) =>
          other !== p &&
          overlaps(p, other) &&
          Math.abs(other.y + other.height - p.y) < 0.006,
      ) &&
      !room.parts.some(
        (other) => other.kind === "wall" && overlaps(p, other, -0.025),
      )
    )
      issues.push(
        title +
          " sits " +
          Math.round(p.y * 1000) +
          " mm above the floor. Confirm its support.",
      );
    for (const [k, door] of doors.entries()) {
      if (p.y < door.height && overlaps(door, p))
        issues.push(
          title + " obstructs doorway " + (k + 1) + ". Check the opening.",
        );
    }
    for (let j = 0; j < i; j++) {
      const q = room.parts[j];
      if (!solid && !floorKinds.includes(q.kind)) continue;
      if (p.kind === "backsplash" || q.kind === "backsplash") continue;
      const penetration =
        Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
      if (penetration > 0.01 && overlaps(p, q, 0.01))
        issues.push(
          title + " overlaps " + label(j) + ". Check their positions.",
        );
    }
  }
  return issues;
}

export const reviewViews = [
  "Overview",
  "Front",
  "Left",
  "Right",
  "Eye level",
  "Product detail",
] as const;
export type ReviewView = (typeof reviewViews)[number];
export type ReviewImage = { view: ReviewView; src: string; warning: string };
export function inspectPixels(pixels: Uint8Array | Uint8ClampedArray) {
  let sum = 0,
    squared = 0,
    dark = 0,
    bright = 0;
  const n = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const y =
      0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    sum += y;
    squared += y * y;
    if (y < 18) dark++;
    if (y > 247) bright++;
  }
  if (!n || squared / n - (sum / n) ** 2 < 12)
    return "Very little detail. Check for an obstructed view.";
  if (dark / n > 0.65) return "Heavy shadow. Check this view in daylight.";
  if (bright / n > 0.6) return "Clipped highlights. Check the lighting.";
  return "";
}
