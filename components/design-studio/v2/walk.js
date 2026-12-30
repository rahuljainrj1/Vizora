import { outsideCut } from "../../../lib/kitchen-rendering/footprint";
// Coordinates in metres, with clearance around the rear worktop, stools and island.
export function walkStep(position, yaw, forward, right, room, obstacles = []) {
  const dx = right * Math.cos(yaw) - forward * Math.sin(yaw);
  const dz = -forward * Math.cos(yaw) - right * Math.sin(yaw);
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  let { x, z } = position;
  const clear = (a, b) => walkable(a, b, room, obstacles);
  for (let i = 0; i < count; i++) {
    if (clear(x + dx / count, z)) x += dx / count;
    if (clear(x, z + dz / count)) z += dz / count;
  }
  return { x, z };
}

export function walkingCamera(
  canvas,
  camera,
  draw,
  space,
  obstacles = () => [],
) {
  const keys = new Set();
  let yaw = 0,
    pitch = -0.13,
    drag = null,
    last = 0,
    active = false;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", `${space?.type ?? "Kitchen"} 3D viewport`);
  function aim() {
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    draw();
  }
  function move(forward, right) {
    if (!active) return;
    const { x, z } = walkStep(
      camera.position,
      yaw,
      forward,
      right,
      space?.room,
      obstacles(),
    );
    camera.position.set(x, 1.58, z);
    aim();
  }
  canvas.onkeydown = (e) => {
    if (
      !active ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      ![
        "KeyW",
        "KeyS",
        "KeyA",
        "KeyD",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].includes(e.code)
    )
      return;
    e.preventDefault();
    keys.add(e.code);
    draw();
  };
  function clear() {
    keys.clear();
    drag = null;
    last = 0;
  }
  canvas.onblur = clear;
  canvas.onkeyup = (e) => keys.delete(e.code);
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null;
  };
  return {
    enter(place) {
      active = true;
      clear();
      yaw = 0;
      pitch = -0.13;
      camera.position.set(0, 1.58, 3.35);
      if (place === "Dining") {
        camera.position.set(2.05, 1.58, 2.8);
        yaw = -0.8;
        pitch = -0.24;
      }
      if (place === "Terrace") {
        camera.position.set(0, 1.58, 5.22);
        yaw = Math.PI;
        pitch = -0.24;
      }
      if (space) {
        const r = space.room;
        yaw = space.edges.length ? Math.PI : 0;
        search: for (let j = 0; j < 16; j++)
          for (let i = 0; i < 16; i++) {
            const z =
                (space.edges.length ? -1 : 1) * (0.42 - j * 0.055) * r.depth,
              x = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * r.width) / 18;
            if (
              canStand(r, x, z) &&
              !obstacles().some(
                (p) =>
                  Math.abs(x - p.x) < p.width / 2 + 0.16 &&
                  Math.abs(z - p.z) < p.depth / 2 + 0.16,
              )
            ) {
              camera.position.set(x, 1.58, z);
              break search;
            }
          }
      }
      canvas.focus({ preventScroll: true });
      aim();
    },
    leave() {
      active = false;
      clear();
    },
    start(e) {
      if (!active) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    },
    look(e) {
      if (!active || !drag) return false;
      yaw = drag.yaw - (e.clientX - drag.x) * 0.005;
      pitch = Math.max(
        -1.3,
        Math.min(0.9, drag.pitch - (e.clientY - drag.y) * 0.005),
      );
      aim();
      return true;
    },
    move,
    tick(time) {
      if (!keys.size) {
        last = 0;
        return;
      }
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0.016;
      last = time;
      const held = (a, b) => Number(keys.has(a) || keys.has(b));
      move(
        (held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown")) * dt * 1.65,
        (held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft")) * dt * 1.65,
      );
    },
  };
}

export function canStand(room, x, z) {
  return (
    !outsideCut(room, { x, z, width: 0.3, depth: 0.3 }) &&
    Math.abs(x) < room.width / 2 - 0.15 &&
    Math.abs(z) < room.depth / 2 - 0.15 &&
    !room.parts.some(
      (p) =>
        p.y < 1.8 &&
        Math.abs(x - p.x) < p.width / 2 + 0.15 &&
        Math.abs(z - p.z) < p.depth / 2 + 0.15,
    )
  );
}

export function walkable(a, b, room, obstacles = []) {
  if (
    obstacles.some(
      (p) =>
        Math.abs(a - p.x) < p.width / 2 + 0.16 &&
        Math.abs(b - p.z) < p.depth / 2 + 0.16,
    )
  )
    return false;
  if (room) return canStand(room, a, b);
  return (
    a > -2.92 &&
    a < 5.69 &&
    b > -1.08 &&
    b < 7.23 &&
    (Math.abs(b - 4.7) > 0.22 || Math.abs(a) < 0.9) &&
    (a < -1.15 || a > 1.57 || b < -0.1 || b > 1.98)
  );
}
