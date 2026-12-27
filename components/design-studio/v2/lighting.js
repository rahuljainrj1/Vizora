import * as T from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { createPostprocessing } from "@/lib/kitchen-rendering/postprocessing";

// Each source has a physical opening or fixture. Keep the high cost passes
// out of the frame loop during a walk, camera move or material drag.
export function architecturalLight(scene, room) {
  if (!T.UniformsLib.LTC_FLOAT_1) RectAreaLightUniformsLib.init();
  const sources = [];
  function area(name, colour, size, position, target, levels) {
    const lamp = new T.RectAreaLight(colour, 0, ...size);
    lamp.name = name;
    lamp.position.set(...position);
    if (position[0] === target[0] && position[2] === target[2])
      lamp.up.set(0, 0, 1);
    lamp.lookAt(...target);
    scene.add(lamp);
    sources.push({ lamp, levels });
  }
  if (!room) {
    area(
      "Window sky",
      0xe3efff,
      [4.48, 2.47],
      [-3.11, 1.4, 0.98],
      [0, 1, -1.25],
      [2.75, 1.8, 0.24, 1.15],
    );
    area(
      "Terrace bounce",
      0xfff4e4,
      [4.8, 2.4],
      [1, 1.44, 4.58],
      [0, 1, -1],
      [1.55, 2.3, 0.28, 1.1],
    );
    area(
      "Dining glazing",
      0xeaf3ff,
      [4.9, 2.14],
      [5.82, 1.44, 1.27],
      [3.2, 1, 0.7],
      [2.5, 1.9, 0.24, 1.2],
    );
    for (const [x, w] of [
      [-1.65, 2.88],
      [1.42, 0.75],
    ]) {
      area(
        "Cabinet strip",
        0xffd09a,
        [w, 0.045],
        [x, 1.535, -1.82],
        [x, 1.27, -2.05],
        [24, 19, 26, 22],
      );
    }
    for (const x of [-0.49, 0.21, 0.91])
      area(
        "Island pendant",
        0xffdaaa,
        [0.11, 0.11],
        [x, 1.86, 0.61],
        [x, 0.92, 0.61],
        [9, 17, 48, 26],
      );
  } else {
    for (const p of room.parts.filter((p) => p.kind === "window").slice(0, 3)) {
      const side = p.depth > p.width;
      const x = side ? p.x - Math.sign(p.x) * (p.width / 2 + 0.03) : p.x;
      const z = side ? p.z : p.z - Math.sign(p.z) * (p.depth / 2 + 0.03);
      area(
        "Window sky",
        0xe3efff,
        [Math.max(p.width, p.depth), p.height],
        [x, p.y + p.height / 2, z],
        [side ? 0 : x, 1, side ? z : 0],
        [5, 3, 0.4, 1.8],
      );
    }
    area(
      "Ceiling bounce",
      0xffebd0,
      [room.width * 0.68, room.depth * 0.68],
      [0, room.height - 0.06, 0],
      [0, 0, 0],
      [0.7, 1.6, 1.1, 1],
    );
  }
  return (level) =>
    sources.forEach(({ lamp, levels }) => {
      lamp.intensity = levels[level];
    });
}

export function finishResponse(mat, asset, index) {
  const finish = [0.89, 0.52, 0.18, 0.87, 0.11, 0.36][index];
  // Source roughness varies across a surface. Preserve differences between
  // veneer, honed stone and metal rather than applying one plastic coating.
  mat.roughness = T.MathUtils.clamp(
    finish * (0.67 + 0.44 * asset.roughness),
    0.085,
    1,
  );
  if (mat.isMeshPhysicalMaterial) {
    mat.clearcoat = [0, 0.055, 0.32, 0, 0.48, 0.06][index];
    mat.clearcoatRoughness = Math.max(0.09, mat.roughness * 0.68);
  }
  if (index === 3) mat.normalScale.multiplyScalar(2);
  if (index === 4) mat.normalScale.multiplyScalar(0.48);
}

export function createInteriorPass(
  renderer,
  scene,
  camera,
  outline,
  draw,
  room,
) {
  let effects = null,
    probe = null,
    hdr = null,
    timer,
    settle,
    dirty = true,
    failed = false;
  const supported = renderer.extensions.has("EXT_color_buffer_float");
  let enabled = supported;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      dirty = true;
      draw();
    }, 180);
  }
  function capture() {
    dirty = false;
    if (!hdr || failed || room) return;
    const generator = new T.PMREMGenerator(renderer);
    const shown = outline.visible,
      intensity = scene.environmentIntensity;
    try {
      outline.visible = false;
      scene.environment = hdr;
      scene.environmentIntensity = 0.34;
      const next = generator.fromScene(scene, 0, 0.04, 35, {
        position: new T.Vector3(-0.36, 1.34, -0.83),
        size: 128,
      });
      probe?.dispose();
      probe = next;
    } catch {
      failed = true;
    } finally {
      scene.environment = probe?.texture ?? hdr;
      scene.environmentIntensity = intensity;
      outline.visible = shown;
      generator.dispose();
    }
  }
  return {
    refresh,
    get hdr() {
      return hdr;
    },
    setHDR(texture) {
      hdr = texture;
      scene.environment = texture;
      refresh();
    },
    resize(w, h, ratio) {
      if (!enabled) return;
      try {
        effects ??= createPostprocessing(renderer, scene, camera, draw);
        effects?.resize(w, h, ratio);
      } catch {
        enabled = false;
        effects?.dispose();
        effects = null;
        renderer.setRenderTarget(null);
      }
    },
    render(current, moving) {
      if (moving) {
        clearTimeout(settle);
        settle = setTimeout(draw, 135);
      }
      if (!moving && enabled && current === camera && effects) {
        try {
          if (dirty) capture();
          effects.render();
          return;
        } catch {
          enabled = false;
          renderer.setRenderTarget(null);
        }
      }
      renderer.render(scene, current);
    },
    dispose() {
      clearTimeout(timer);
      clearTimeout(settle);
      effects?.dispose();
      probe?.dispose();
      hdr?.dispose();
    },
  };
}
