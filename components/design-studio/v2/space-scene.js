import * as T from "three";
import { catalog } from "./catalog";

export function bindSpace(kitchen, space) {
  const nodes = new Map(
    catalog(space).map((p) => [p.id, { meshes: [], pulls: [] }]),
  );
  const picks = [];
  for (const mesh of Object.values(kitchen.surfaces).flat()) {
    const i = mesh.userData.partIndex;
    const id = i < 0 ? "floor" : "part" + i;
    const node = nodes.get(id);
    if (!node) continue;
    mesh.userData.product = id;
    node.meshes.push(mesh);
    picks.push(mesh);
  }
  return { nodes, picks };
}

export function replaceRailing(root, room, node, picks, id, c) {
  const edge = id.slice(4);
  const front = edge === "Front" || edge === "Back";
  const sign = edge === "Front" || edge === "Right" ? 1 : -1;
  const length = (front ? room.width : room.depth) - 0.12;
  const h = 1 + c[4] / 1000,
    t = (15 + c[6]) / 1000;
  const n = Math.ceil(length / 1.1);
  const glass = c[0] >= 3,
    frameless = c[0] === 4;
  if (node.group) {
    for (const mesh of node.meshes) {
      picks.splice(picks.indexOf(mesh), 1);
      mesh.geometry.dispose();
    }
    node.group.removeFromParent();
    node.mat.dispose();
    node.glass.dispose();
  }
  const group = new T.Group();
  const offset = (front ? room.depth : room.width) / 2 + (c[3] ? 0.028 : -0.06);
  group.position.set(front ? 0 : sign * offset, 0, front ? sign * offset : 0);
  group.rotation.y = front ? 0 : Math.PI / 2;
  root.add(group);
  node.group = group;
  node.meshes = [];
  node.mat = new T.MeshStandardMaterial({
    color: new T.Color(c[2]).multiplyScalar(c[0] === 2 ? 0.12 : 0.76),
    metalness: 0.82,
    roughness: [0.7, 0.4, 0.13, 0.8, 0.08, 0.3][c[1]],
  });
  node.glass = new T.MeshPhysicalMaterial({
    color: 0xb6dee3,
    roughness: 0.08,
    transparent: true,
    opacity: 1 - c[5] / 100,
    depthWrite: false,
  });
  function add(x, y, w, height, d, mat = node.mat) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, height, d), mat);
    mesh.position.set(x, y, 0);
    mesh.castShadow = mat === node.mat;
    mesh.receiveShadow = true;
    mesh.userData.product = id;
    group.add(mesh);
    node.meshes.push(mesh);
    picks.push(mesh);
  }
  if (!frameless) add(0, h - t / 2, length, t, t);
  if (frameless) add(0, c[3] ? -0.03 : 0.06, length, 0.12, t + 0.025);
  for (let i = 0; i <= n; i++) {
    const x = -length / 2 + (i * length) / n;
    if (!frameless) {
      add(x, (h - 0.14 * c[3]) / 2, t, h + 0.14 * c[3], t);
      add(x, c[3] ? -0.065 : 0.012, 0.1, c[3] ? 0.1 : 0.024, 0.1);
    }
    if (i === n) break;
    const span = length / n;
    if (glass)
      add(
        x + span / 2,
        h / 2,
        span - (frameless ? 0.012 : t + 0.01),
        h - (frameless ? 0.02 : 0.14),
        0.014,
        node.glass,
      );
    else if (c[0] === 1) {
      for (let j = 1; j < 7; j++)
        add(x + span / 2, (j * h) / 7, span, 0.018, 0.018);
    } else {
      const count = Math.ceil(span / 0.11);
      for (let j = 1; j < count; j++)
        add(
          x + (j * span) / count,
          h / 2,
          c[0] === 2 ? 0.038 : 0.015,
          h,
          0.018,
        );
    }
  }
}
