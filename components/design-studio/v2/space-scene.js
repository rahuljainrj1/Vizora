import { runFor } from "../../../lib/kitchen-rendering/footprint";
import { assembly } from "./assembly";
import * as T from "three";
import { metricBox } from "../../../lib/kitchen-rendering/geometry";
import { metalFinish, railingGlass, paneThickness } from "./materials";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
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
  const run = runFor(room,edge);
  const {horizontal:front,sign}=run;
  const schedule=assembly(run.length,c);
  const {length,bays:n,span}=schedule;
  const h = 1 + c[4] / 1000,
    t = (15 + c[6]) / 1000;

  const [style, finish, tint, mount] = c;
  const face = mount === 1;
  const frameless = style === 4;
  const aluminium = style === 2;
  if (node.group) {
    for (const mesh of node.meshes) {
      const at = picks.indexOf(mesh);
      if (at >= 0) picks.splice(at, 1);
      mesh.geometry.dispose();
    }
    node.group.removeFromParent();
    node.mat.dispose();
    node.glass.dispose();
    node.trim.forEach((material) => material.dispose());
  }
  const group = new T.Group();
  const gauge = frameless ? 0.072 : t;
  const offset = sign*(face ? gauge / 2 + .012 : -.06);
  group.position.set(run.x+(front?0:offset),0,run.z+(front?offset:0));
  group.userData.schedule=schedule;
  group.rotation.y = front ? 0 : Math.PI / 2;
  group.name = edge + " balustrade";
  root.add(group);
  node.group = group;
  node.meshes = [];
  node.mat = metalFinish(aluminium ? "Aluminium" : "Rail finish",
    aluminium ? (finish===4 || finish===5 ? 0xc3c7cb : 0x494d50) : 0xd9dcdd, tint, finish, aluminium);
  node.glass = railingGlass(c[5]);
  const seal = new T.MeshStandardMaterial({
    name: "Rubber seals",
    color: 0x1b1c1b,
    roughness: 0.8,
  });
  const steel = new T.MeshStandardMaterial({
    name: "Satin hardware",
    color: 0xbfc0bb,
    metalness: 0.9,
    roughness: 0.26,
  });
  const rim = new T.MeshStandardMaterial({
    name: "Polished glass edge",
    color: 0x568e83,
    transparent: true,
    opacity: Math.min(0.92, 1 - node.glass.transmission + 0.32),
    roughness: 0.16,
    metalness: 0,
  });
  node.trim = [seal, steel, rim];

  // Bake repeated fittings by finish. Even a long run stays under six draw
  // calls, and every part still selects its own edge in the configurator.
  const batches = new Map();
  let component = "channel";
  const counts = new Map();
  function place(g, material, x, y, z) {
    const geometry = g.index ? g.toNonIndexed() : g;
    if (g !== geometry) g.dispose();
    const index = counts.get(component) ?? 0;
    counts.set(component,index+1);
    geometry.userData.component = id+"/"+component+"/"+index;
    geometry.translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function bar(x, y, z, w, height, depth, material = node.mat, radius = 0) {
    const g = metricBox(w, height, depth, radius, [x,y,z]);
    if (material === node.mat && finish === 5 && height > w) {
      // Rotate the texture basis on posts so the grain follows their length.
      const uv = g.attributes.uv;
      for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),-uv.getX(i));
    }
    place(g, material, x, y, z);
  }
  function pin(x, y, z, radius, depth, material, horizontal = false) {
    const g = new T.CylinderGeometry(radius, radius, depth, 12);
    if (horizontal) g.rotateX(Math.PI / 2);
    place(g, material, x, y, z);
  }
  function anchor(x) {
    component="mount";
    if (face) {
      // The plate sits flush against the outside of the slab on every edge.
      const z = -sign * (t / 2 + 0.006);
      bar(x, -0.06, z, 0.112, 0.108, 0.012, node.mat, 0.003);
      for (const dx of [-0.046, 0.046])
        for (const y of [-0.092, -0.028])
          pin(x + dx, y, z + sign * 0.009, 0.006, 0.006, steel, true);
    } else {
      bar(x, 0.002, 0, 0.106, 0.004, 0.106, seal);
      bar(x, 0.01, 0, 0.104, 0.012, 0.104, node.mat, 0.003);
      bar(x, 0.021, 0, t + 0.009, 0.012, t + 0.009, node.mat, 0.002);
      for (const dx of [-0.043, 0.043])
        for (const dz of [-0.043, 0.043])
          pin(x + dx, 0.018, dz, 0.005, 0.004, steel);
    }
  }

  const bottom = face ? -0.112 : 0.016;
  if (frameless) {
    const top = face ? 0.008 : 0.112;
    bar(0, top - 0.103, 0, length, 0.018, gauge, node.mat, 0.002);
    for (const side of [-1, 1]) {
      bar(0, top - 0.048, side * 0.022, length, 0.096, 0.028, node.mat, 0.002);
      bar(0, top, side * 0.011, length, 0.008, 0.006, seal);
      bar(0, top - 0.016, side * 0.036, length, 0.002, 0.001, seal);
    }
    if (face) {
      bar(0, -0.06, -sign * 0.042, length, 0.07, 0.012, seal);
      for (let j = 0; j < 2 * n; j++)
        pin(
          -length / 2 + ((j + 0.5) * span) / 2,
          -0.06,
          sign * 0.038,
          0.009,
          0.005,
          steel,
          true,
        );
    }
  } else {
    component="handrail";
    const cap = aluminium ? t * 0.72 : t;
    bar(
      0,
      h - cap / 2,
      0,
      length + t,
      cap,
      t + 0.008,
      node.mat,
      aluminium ? 0.003 : 0.009,
    );
    if (aluminium) bar(0, h - cap - 0.002, 0, length, 0.004, t * 0.82, seal);
    for (let i = 0; i <= n; i++) {
      component="post";
      const x = -length / 2 + i * span;
      bar(
        x,
        (bottom + h - cap) / 2,
        0,
        t,
        h - cap - bottom,
        t,
        node.mat,
        0.002,
      );
      bar(x, h - cap - 0.005, 0, t + 0.003, 0.01, t + 0.003, node.mat, 0.002);
      anchor(x);
    }
  }
  for (let i = 0; i < n; i++) {
    component="infill";
    const center = -length / 2 + (i + 0.5) * span;
    if (style >= 3) {
      const w = schedule.panelWidth;
      const low = frameless ? (face ? -0.08 : 0.024) : 0.082;
      const high = frameless ? h : h - t - 0.032;
      const mid = (low + high) / 2;
      component="panel";
      bar(center, mid, 0, w, high - low, paneThickness, node.glass, 0.001);
      component="rim";
      bar(center, high - 0.001, 0, w, 0.002, 0.0142, rim);
      for (const side of [-1, 1]) {
        const x = center + (side * w) / 2;
        component="rim";
        bar(x, mid, 0, 0.0016, high - low, 0.0142, rim);
        if (frameless) continue;
        component="clamp";
        for (const y of [low + 0.15, high - 0.15]) {
          bar(x + side * 0.006, y, 0, 0.012, 0.05, 0.032, steel);
          for (const f of [-1, 1]) {
            bar(x - side * 0.018, y, f * 0.008, 0.038, 0.046, 0.002, seal);
            bar(
              x - side * 0.014,
              y,
              f * 0.013,
              0.044,
              0.052,
              0.008,
              steel,
              0.003,
            );
            pin(x - side * 0.022, y, f * 0.017, 0.005, 0.002, seal, true);
          }
        }
      }
    } else if (style === 1) {
      for (let j = 1; j < 7; j++) {
        const y = ((h - t) * j) / 7;
        const tube = new T.CylinderGeometry(0.009, 0.009, span - t, 12);
        place(tube.rotateZ(Math.PI / 2), node.mat, center, y, 0);
        for (const side of [-1, 1]) {
          const socket = new T.CylinderGeometry(0.012, 0.012, 0.012, 12);
          place(
            socket.rotateZ(Math.PI / 2),
            node.mat,
            center + side * ((span - t) / 2 - 0.006),
            y,
            0,
          );
        }
      }
    } else {
      const count = Math.ceil(span / 0.11);
      const top = h - (aluminium ? t * 0.72 : t);
      bar(center, 0.085, 0, span - t, 0.028, 0.028, node.mat, 0.002);
      for (let j = 1; j < count; j++) {
        const x = center + (j / count - 0.5) * span;
        if (aluminium)
          bar(
            x,
            (top + 0.099) / 2,
            0,
            0.038,
            top - 0.099,
            0.022,
            node.mat,
            0.0015,
          );
        else pin(x, (top + 0.099) / 2, 0, 0.008, top - 0.099, node.mat);
      }
    }
  }
  for (const [material, pieces] of batches) {
    const geometry = mergeGeometries(pieces);
    // Face ranges preserve part identity for raycasting after batching.
    let faceStart=0;
    geometry.userData.components=pieces.map(piece=>{
      const start=faceStart;
      faceStart+=piece.attributes.position.count/3;
      return {id:piece.userData.component,start,end:faceStart};
    });
    pieces.forEach((piece) => piece.dispose());
    const mesh = new T.Mesh(geometry, material);
    mesh.name = material.name;
    mesh.castShadow = mesh.receiveShadow = !material.transparent && !material.transmission;
    mesh.userData.product = id;
    group.add(mesh);
    node.meshes.push(mesh);
    picks.push(mesh);
  }
}
