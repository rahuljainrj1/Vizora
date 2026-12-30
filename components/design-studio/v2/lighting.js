import { fixtureLevel, lightingPresets } from "./light-presets";
import * as T from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";


// Each source has a physical opening or fixture. Keep the high cost passes
// out of the frame loop during a walk, camera move or material drag.
export function architecturalLight(scene, room, outdoor = false, splitWindow = false) {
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
    sources.push({ lamp, levels, base: lamp.color.clone() });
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
        [9, 17, 96, 32],
      );
  } else if (outdoor) {
    // Sky and reflected facade light, without an imaginary illuminated ceiling.
    area("Open sky", 0xe1edff, [room.width, room.depth],
      [0, room.height * 1.25, room.depth * .65], [0, 0, 0], [1.12, 1.45, .14, .78]);
    area("Facade bounce", 0xffdfbd, [room.width * .76, room.height * .62],
      [0, room.height * .54, -room.depth * .43], [0, .7, 0], [.38, .62, 1.25, .86]);
  } else {
    for (const p of openings(room).slice(0, 3)) {
      const side = p.depth > p.width;
      const x = side ? p.x - Math.sign(p.x) * (p.width / 2 + 0.03) : p.x;
      const z = side ? p.z : p.z - Math.sign(p.z) * (p.depth / 2 + 0.03);
      if (splitWindow) {
        // Keep both panels coplanar with the glazing. The sky occupies the
        // upper field, while the ground returns softer, warmer light below.
        const span = Math.max(p.width, p.depth);
        const lower = p.height * 0.35;
        const panel = (name, tint, bottom, height, levels) => {
          const y = p.y + bottom + height / 2;
          area(name, tint, [span, height], [x, y, z],
            [side ? x - Math.sign(p.x || -1) : x, y, side ? z : z - Math.sign(p.z || -1)], levels);
        };
        panel("Window sky", 0xdceaff, lower, p.height - lower, [4.75, 2.65, 0.23, 1.52]);
        panel("Ground reflection", 0xffe1c0, 0, lower, [1.32, 1.54, 0.12, 0.93]);
        continue;
      }
      area(
        "Window sky",
        0xe3efff,
        [Math.max(p.width, p.depth), p.height],
        [x, p.y + p.height / 2, z],
        [side ? 0 : x, 1, side ? z : 0],
        [2.75, 2.1, 0.2, 1.12],
      );
    }
    area(
      "Ceiling bounce",
      0xffebd0,
      [room.width * 0.68, room.depth * 0.68],
      [0, room.height - 0.06, 0],
      [0, 0, 0],
      !room.parts.some(p => p.kind === "window") ? [1.45, 1.8, 1.22, 1.32]
        : splitWindow ? [0.28, 1.12, 1.1, 0.64] : [.45, 1.24, 1.1, .78],
    );
  }
  return (level) =>
    sources.forEach(({ lamp, levels, base }) => {
      lamp.intensity = fixtureLevel(levels, level);
      const preset = lightingPresets[level];
      const sky = ["Window sky", "Open sky", "Dining glazing"].includes(lamp.name);
      const bounce = ["Terrace bounce","Ground reflection","Facade bounce"].includes(lamp.name);
      if(sky || bounce) lamp.color.copy(base).lerp(new T.Color(sky ? preset.sky : preset.ground), .72);
    });
}

// Pick the largest real opening as the daylight direction. No direct sun
// through a closed room. A grazing ray keeps long shadows on exterior decks.
function openings(room) {
  const area = p => p.height * Math.max(p.width,p.depth);
  return room.parts.filter(p=>p.kind==="window").sort((a,b)=>area(b)-area(a));
}
export function daylightRig(space) {
  const outdoor = !!space && ["Balcony", "Terrace"].includes(space.type);
  const opening = space && openings(space.room)[0];
  const direction = new T.Vector3(-5, 2.12, 2.35);
  if (outdoor) {
    const edges=space.edges;
    if (!edges.length || edges.includes("Front")) direction.set(-3, 3.8, 4);
    else if (edges.includes("Back")) direction.set(-3,3.8,-4);
    else direction.set(edges.includes("Right") ? 4 : -4,3.8,3);
  }
  else if (opening) {
    if (opening.depth > opening.width) direction.set(Math.sign(opening.x || -1)*5, 2.6, 1.6);
    else direction.set(-1.6, 2.6, Math.sign(opening.z || -1)*5);
  }
  return { outdoor, measured: !!space, direction, power: !space ? 4.1 : outdoor ? 2.05 : opening ? 2.45 : 0 };
}

// Index order matches the saved finish choices. The base layer remains
// visible through lacquer, especially on open-grain timber and glazed tile.
const finishesBySubstrate = {
  timber: {rough: [.82,.59,.37,.94,.28,.68], coat:[.02,.16,.42,0,.56,.05], relief:.94},
  stone: {rough: [.79,.49,.24,.92,.14,.55], coat:[0,.04,.21,0,.32,.02], relief:.78},
  ceramic: {rough: [.74,.46,.27,.85,.2,.53], coat:[.09,.31,.58,.04,.69,.12], relief:1},
  mineral: {rough: [.96,.81,.59,1,.45,.83], coat:[0,0,.05,0,.1,0], relief:1.08},
  other: {rough: [.89,.52,.18,.87,.11,.36], coat:[0,.055,.32,0,.48,.06], relief:1},
};
export function finishResponse(mat, asset, index) {
  const category=asset.category.toLowerCase();
  const profile=finishesBySubstrate[
    /wood|veneer|timber/.test(category) ? "timber" :
    /ceramic|porcelain/.test(category) ? "ceramic" :
    /stone|marble|granite|quartz/.test(category) ? "stone" :
    /plaster|concrete/.test(category) ? "mineral" : "other"
  ];
  const mapped=mat.roughnessMap && mat.metalness < .5;
  // Maps multiply roughness. Compensate for the lower mean of the demo
  // atlases, without recalibrating a supplier's measured material maps.
  const compensation=mapped && asset.identity.kind==="demo" ? (index===0?1.22:1.08) : 1;
  mat.roughness=T.MathUtils.clamp(profile.rough[index]*(.67+.44*asset.roughness)*compensation,.085,1);
  const relief=profile.relief*[1,.89,.62,1.75,.38,1.14][index];
  mat.normalScale.multiplyScalar(relief);
  mat.bumpScale*=relief;
  if(mat.isMeshPhysicalMaterial){
    mat.clearcoat=profile.coat[index];
    mat.clearcoatRoughness=Math.max(.085,mat.roughness*.66);
    mat.clearcoatNormalScale.copy(mat.normalScale).multiplyScalar(.55);
  }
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
  let size, requested = false, disposed = false;
  function enhance() {
    if (!enabled || requested || disposed) return;
    requested = true;
    import("@/lib/kitchen-rendering/postprocessing").then(({createPostprocessing}) => {
      if (disposed || !size) return;
      effects = createPostprocessing(renderer, scene, camera, draw);
      effects?.resize(...size);
      draw();
    }).catch(() => {
      enabled = false;
      effects?.dispose();
      effects = null;
    });
  }
  function refresh() {
    dirty = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      dirty = true;
      draw();
    }, 650);
  }
  function capture() {
    dirty = false;
    if (!hdr || failed) return;
    const generator = new T.PMREMGenerator(renderer);
    const shown = outline.visible,
      intensity = scene.environmentIntensity;
    try {
      outline.visible = false;
      scene.environment = hdr;
      scene.environmentIntensity = .4 * (scene.userData.panoramaIntensity ?? .85);
      const next = generator.fromScene(scene, 0, 0.04, 35, {
        position: room ? new T.Vector3(0, Math.min(1.38, room.height * .55), 0) : new T.Vector3(-0.36, 1.34, -0.83),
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
        size = [w,h,ratio];
        effects?.resize(w, h, ratio);
      } catch {
        enabled = false;
        effects?.dispose();
        effects = null;
        renderer.setRenderTarget(null);
      }
    },
    render(current, moving) {
      if (!moving && current === camera) enhance();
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
      disposed = true;
      clearTimeout(timer);
      clearTimeout(settle);
      effects?.dispose();
      probe?.dispose();
      hdr?.dispose();
    },
  };
}

// A shifted lens keeps verticals parallel without losing the original aim.
// Preserve deliberate steep angles, orthographic plans and walk framing.
export function studioProof(source, mode, target, light) {
  const camera = source.clone();
  if (!camera.isPerspectiveCamera || mode === "Walk") return camera;
  const direction = camera.getWorldDirection(new T.Vector3());
  const distance = target.clone().sub(camera.position).dot(direction);
  if (distance < 0.15) return camera;
  camera.filmGauge = 36;
  if (mode === "Overview" && Math.abs(direction.y) < 0.2) {
    const slope = -direction.y / Math.hypot(direction.x, direction.z);
    camera.lookAt(camera.position.x + direction.x, camera.position.y,
      camera.position.z + direction.z);
    // Limit cropping on narrow screens and keep the table feet in frame.
    const focal = camera.getFocalLength() * 0.955;
    camera.setFocalLength(focal);
    const shift = slope * focal / camera.getFilmHeight();
    camera.setViewOffset(camera.aspect, 1, 0, shift, camera.aspect, 1);
  }
  camera.userData.photoLens = {
    focusDistance: distance,
    fStop: mode === "Focus" ? 4 : 7.1,
    exposure: 2 ** lightingPresets[light].proof,
  };
  camera.updateMatrixWorld();
  return camera;
}
