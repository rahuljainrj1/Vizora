import * as T from "three";
import { runFor } from "../../../lib/kitchen-rendering/footprint";
import { inspectPixels, reviewViews } from "./quality";

// Part identifiers survive material batching. Read only the vertices in
// each component's range, in the rail's own frame, so side rails work too.
function componentBoxes(node, kind) {
  const boxes = [];
  for (const mesh of node.meshes) {
    const geometry = mesh.geometry;
    for (const range of geometry.userData.components ?? []) {
      if (!range.id.includes("/" + kind + "/")) continue;
      const box = new T.Box3(),
        point = new T.Vector3();
      for (let i = range.start * 3; i < range.end * 3; i++)
        box.expandByPoint(
          point.fromBufferAttribute(geometry.attributes.position, i),
        );
      boxes.push(box);
    }
  }
  return boxes;
}
export function inspectMeshes(products, nodes, space) {
  const issues = [];
  for (const product of products) {
    const node = nodes.get(product.id);
    if (
      !node?.meshes.length ||
      node.meshes.some((m) => !m.geometry.attributes.position?.count)
    ) {
      issues.push(product.name + " has no rendered surface.");
      continue;
    }
    if (!node.mat) issues.push(product.name + " finish has not loaded.");
    if (!product.id.startsWith("rail")) continue;
    const schedule = node.group?.userData.schedule;
    if (!schedule) {
      issues.push(product.name + " has no assembly.");
      continue;
    }
    const panels = componentBoxes(node, "panel"),
      posts = componentBoxes(node, "post");
    if (
      panels.length !== schedule.panels ||
      posts.length !== schedule.posts * 2
    )
      issues.push(product.name + " has a missing or extra panel or post.");
    if (panels.some((glass) => posts.some((post) => glass.intersectsBox(post))))
      issues.push(product.name + " has glass intersecting a post.");
    if (!space) continue;
    const run = runFor(space.room, product.id.slice(4));
    const { x, y, z } = node.group.position;
    const offset = run.sign * (run.horizontal ? z - run.z : x - run.x);
    const face = node.choice[3] === 1;
    const expected = face
      ? (schedule.channel ? 0.072 : (15 + node.choice[6]) / 1000) / 2 + 0.012
      : -0.06;
    if (
      Math.abs(offset - expected) > 0.002 ||
      Math.abs(y) > 0.002 ||
      Math.abs(run.horizontal ? x - run.x : z - run.z) > 0.002 ||
      Math.abs(schedule.length + 0.12 - run.length) > 0.002
    )
      issues.push(
        product.name +
          " is misaligned with the slab. Review the mounting edge.",
      );
    const mounts = componentBoxes(node, schedule.channel ? "channel" : "mount");
    if (
      !mounts.length ||
      !mounts.some((b) => b.min.y <= 0.002 && b.max.y >= -0.12)
    )
      issues.push(product.name + " has no contact with the slab.");
  }
  return issues;
}

export function reviewCamera(view, space, bounds) {
  const room = space?.room ?? { width: 6.2, depth: 6.7, height: 2.8 };
  const { width: w, depth: d, height: h } = room;
  const outside = ["Balcony", "Terrace"].includes(space?.type);
  const center = new T.Vector3(0, h * 0.42, space ? -d * 0.16 : -0.55);
  const aspect = 16 / 9;
  const eye = new T.Vector3(
    0,
    Math.min(1.55, h * 0.56),
    space ? d * 0.43 : 4.25,
  );
  let camera = new T.PerspectiveCamera(60, aspect, 0.02, 100);
  const span = Math.max(h * 1.18, (w * 1.14) / aspect);
  if (view === "Front") {
    camera = new T.OrthographicCamera(
      (-span * aspect) / 2,
      (span * aspect) / 2,
      span / 2,
      -span / 2,
      0.02,
      100,
    );
    eye.y = center.y = h / 2;
    if (outside) eye.z = d / 2 + 2;
  } else if (view === "Product detail" && !bounds.isEmpty()) {
    const size = bounds.getSize(new T.Vector3());
    bounds.getCenter(center);
    const distance = Math.min(
      Math.max(0.55, size.y * 1.2, Math.max(size.x, size.z) * 0.48),
      Math.max(w, d) * 0.65,
    );
    const side = size.z > size.x;
    eye.copy(center);
    if (side) eye.x += center.x > 0 ? -distance : distance;
    else eye.z += center.z > 0 ? -distance : distance;
    eye.y = Math.min(h - 0.12, center.y + Math.min(distance * 0.34, 0.5));
  } else if (view === "Overview") {
    eye.set(w * 0.18, h * 0.84, outside ? d / 2 + span : eye.z);
  } else if (view === "Left" || view === "Right") {
    eye.x = (view === "Left" ? -1 : 1) * w * 0.41;
    if (outside) eye.z = d / 2 + span * 0.58;
  } else if (outside) {
    eye.z = -d * 0.32;
    center.set(0, 0.83, d / 2);
  }
  camera.position.copy(eye);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return camera;
}

export async function reviewScene({
  renderer,
  scene,
  space,
  bounds,
  signal,
  invalid,
  cutaway,
  restore,
  onImage,
}) {
  const w = 480,
    h = 270;
  const target = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType });
  if (!renderer.extensions.has("EXT_color_buffer_float"))
    target.texture.type = T.UnsignedByteType;
  const half = target.texture.type === T.HalfFloatType;
  const raw = half ? new Uint16Array(w * h * 4) : new Uint8Array(w * h * 4);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h);
  try {
    for (const view of reviewViews) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      signal.throwIfAborted();
      if (invalid() || renderer.getContext().isContextLost())
        throw Error("Scene changed");
      const camera = reviewCamera(view, space, bounds);
      const previous = renderer.getRenderTarget();
      try {
        cutaway(camera);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, w, h, raw);
      } finally {
        renderer.setRenderTarget(previous);
        restore();
      }
      // Offscreen targets are linear and bottom-up. Apply a filmic curve
      // before testing exposure or encoding a small browser preview.
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const from = ((h - y - 1) * w + x) * 4,
            to = (y * w + x) * 4;
          for (let k = 0; k < 3; k++) {
            const value = half
              ? T.DataUtils.fromHalfFloat(raw[from + k])
              : raw[from + k] / 255;
            const v = Math.max(0, value * renderer.toneMappingExposure * 0.78);
            const linear =
              (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
            image.data[to + k] =
              255 *
              (linear < 0.0031308
                ? linear * 12.92
                : 1.055 * linear ** (1 / 2.4) - 0.055);
          }
          image.data[to + 3] = 255;
        }
      ctx.putImageData(image, 0, 0);
      onImage({
        view,
        src: canvas.toDataURL("image/jpeg", 0.87),
        warning: inspectPixels(image.data),
      });
    }
  } finally {
    target.dispose();
  }
}
