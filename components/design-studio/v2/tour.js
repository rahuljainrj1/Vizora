import { Vector3, Box3, MathUtils, Ray } from "three";
import { walkable } from "./walk";

const v = (...xyz) => new Vector3(...xyz);
function detail(node, kinds, center) {
  for (const kind of kinds) {
    const points = [];
    for (const mesh of node.meshes) {
      const g = mesh.geometry;
      for (const part of g.userData.components ?? []) {
        if (!part.id.includes("/" + kind + "/")) continue;
        const box = new Box3(),
          point = v();
        for (let i = part.start * 3; i < part.end * 3; i++)
          box.expandByPoint(
            point.fromBufferAttribute(g.attributes.position, i),
          );
        if (kind === "panel") box.max.x = box.min.x;
        points.push(box.getCenter(v()).applyMatrix4(mesh.matrixWorld));
      }
    }
    if (points.length)
      return points.sort(
        (a, b) => a.distanceToSquared(center) - b.distanceToSquared(center),
      )[0];
  }
}

// All travel uses the same clearance as Explore. A cut keeps disconnected
// viewpoints usable without flying through a wall or a piece of furniture.
export function planTour(room, obstacles, items, selected, showcase) {
  const shots = [];
  const clear = (p) => walkable(p.x, p.z, room, obstacles);
  const blocks = [...obstacles, ...(room?.parts ?? [])].map(
    (p) =>
      new Box3(
        v(p.x - p.width / 2, p.y ?? 0, p.z - p.depth / 2),
        v(
          p.x + p.width / 2,
          (p.y ?? 0) + (p.height ?? 1.15),
          p.z + p.depth / 2,
        ),
      ),
  );
  function visible(eye, target) {
    const ray = new Ray(eye, target.clone().sub(eye).normalize());
    return !blocks.some((box) => {
      if (box.clone().expandByScalar(0.03).containsPoint(target)) return false;
      const hit = ray.intersectBox(box, v());
      return hit && hit.distanceTo(eye) < eye.distanceTo(target) - 0.04;
    });
  }
  function add(label, eye, target, fov = 62) {
    if (!clear(eye) || !visible(eye, target)) return;
    const prev = shots.at(-1);
    let cut = !prev;
    if (prev) {
      const steps = Math.ceil(prev.eye.distanceTo(eye) / 0.04);
      for (let i = 1; i < steps; i++) {
        const p = prev.eye.clone().lerp(eye, i / steps),
          aim = prev.target.clone().lerp(target, i / steps);
        if (!clear(p) || p.distanceTo(aim) < 0.18 || !visible(p, aim)) {
          cut = true;
          break;
        }
      }
    }
    shots.push({ label, eye, target, fov, cut });
    return true;
  }
  const rail =
    items.find((i) => i.id === "railFront") ??
    items.find((i) => i.id.startsWith("rail"));
  const chosen = items.find((i) => i.id === selected);
  const focus = (showcase && chosen) || rail || chosen || items[0];
  if (!focus) return shots;
  const center = focus.box.getCenter(v());
  const size = focus.box.getSize(v());
  const isRail = focus.id.startsWith("rail");
  const front = room ? room.depth / 2 : 7.4;
  const width = room?.width ?? 6,
    depth = room?.depth ?? 8;
  const home = room ? v(0, 1.52, -front + 0.43) : v(0, 1.56, 3.35);
  if (!showcase && !room) {
    add("Living area", home, v(0, 1.39, 5.8));
    add("Sliding door", v(0, 1.54, 4.24), v(0, 1.29, 6.6));
    add("Terrace", v(0, 1.49, 5.32), v(0.21, 1, 7.39));
  }
  function frame(label, target, radius, height, fov) {
    const base = Math.atan2(home.x - target.x, home.z - target.z);
    for (const scale of [1, 0.76, 0.52, 0.32, 1.3]) {
      for (const n of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
        const angle = base + (n * Math.PI) / 8;
        const eye = v(
          target.x + Math.sin(angle) * radius * scale,
          height,
          target.z + Math.cos(angle) * radius * scale,
        );
        if (add(label, eye, target, fov)) return true;
      }
    }
  }
  const distance = Math.min(
    Math.hypot(width, depth) * 0.75,
    Math.max(1.4, size.x * 0.79, size.z * 0.79),
  );
  if (!showcase && room)
    frame("Room view", center, Math.max(width, depth) * 0.75, 1.56, 73);
  if (!showcase && room && !rail) {
    for (const item of items) {
      if (shots.length >= 3) break;
      if (
        item === focus ||
        item.id === "floor" ||
        room.parts[Number(item.id.slice(4))]?.kind === "wall"
      )
        continue;
      frame(
        item.name,
        item.box.getCenter(v()),
        Math.min(2.3, depth * 0.6),
        1.46,
        64,
      );
    }
  }
  // Stay beyond the sliding door for the rail sequence, including the pullback.
  if (!(isRail && !room && add(focus.name, v(0.48, 1.32, 5.64), center, 68)))
    frame(focus.name, center, distance, 1.32, 62);
  if (isRail) {
    const edge = detail(focus.node, ["panel"], center);
    const mount = detail(
      focus.node,
      ["mount", "channel", "clamp", "post"],
      center,
    );
    if (edge) frame("Glass edge", edge, 0.76, edge.y + 0.18, 40);
    if (mount)
      frame("Mounting detail", mount, 0.58, Math.max(0.31, mount.y + 0.26), 36);
  } else {
    const point = focus.box.clampPoint(home, v());
    frame("Finish detail", point, 0.85, Math.max(0.54, point.y + 0.24), 39);
  }
  if (shots.length) {
    const first = shots.find((s) => s.label === "Terrace") ?? shots[0];
    add("Wide view", first.eye.clone(), first.target.clone(), 74);
  }
  return shots;
}

export const shotTime = 2700;
export function poseTour(camera, shots, ms) {
  const index = Math.min(shots.length - 1, Math.floor(ms / shotTime));
  const next = shots[index],
    prev = next.cut ? next : shots[index - 1];
  const t = MathUtils.smootherstep(ms / shotTime - index, 0, 0.88);
  camera.position.lerpVectors(prev.eye, next.eye, t);
  camera.lookAt(prev.target.clone().lerp(next.target, t));
  camera.fov = Math.min(
    86,
    MathUtils.lerp(prev.fov, next.fov, t) + Math.max(0, 1 - camera.aspect) * 22,
  );
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return next.label;
}
