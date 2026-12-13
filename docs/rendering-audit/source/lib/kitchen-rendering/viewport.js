import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildKitchen, buildPhotoKitchen } from "./geometry";
import { createPostprocessing } from "./postprocessing";
import { createAssignments } from "./surface-materials";

const views = {
  main: { focalLength: 38, eye: [3.72, 2.38, 6.47], target: [-0.10, 1.20, -1.10] },
  front: { focalLength: 38, eye: [-0.12, 1.95, 7.53], target: [-0.12, 1.22, -1.16] },
  cabinet: { focalLength: 44, eye: [-0.95, 1.56, 1.33], target: [-1.67, 1.42, -1.77] },
  worktop: { focalLength: 42, eye: [-0.68, 1.66, 0.60], target: [-1.68, 1.07, -1.72] },
  backsplash: { focalLength: 45, eye: [-0.95, 1.41, 0.65], target: [-1.68, 1.26, -1.97] },
};

const cornerViews = {
  main: { focalLength: 41, eye: [-0.96, 1.62, 3.02], target: [0.52, 1.20, -1.56] },
  front: { focalLength: 38, eye: [-0.27, 1.52, 2.52], target: [0.08, 1.31, -1.76] },
  cabinet: { focalLength: 44, eye: [-0.2, 1.56, 0.45], target: [0.05, 1.61, -1.73] },
  worktop: { focalLength: 39, eye: [-0.77, 1.55, 0.7], target: [0.73, 1.0, -0.65] },
  backsplash: { focalLength: 44, eye: [0, 1.42, 0.21], target: [0.05, 1.26, -1.99] },
};

const lighting = {
  daylight: { direct: 2.1, window: 2.45, fill: 0.30, bounce: 0.26, environment: 0.96, lamp: 0.14, exposure: 0.72, sunPosition: [-5.8, 3.75, 2.25] },
  warm: { direct: 0.55, window: 0.65, fill: 0.22, bounce: 0.35, environment: 0.94, lamp: 0.82, exposure: 0.74, sunPosition: [-2.3, 4.6, 2.5] },
  showroom: { direct: 0.8, window: 1.8, fill: 0.35, bounce: 0.56, environment: 1.02, lamp: 0.25, exposure: 0.62, sunPosition: [-2.3, 5.0, 3.2] },
};

/** @param {import("./photo-layout").PhotoRoom} [room] */
export function mountKitchen(container, layout, onStatus, room) {
  const reference = layout === "corner" && !room;
  const presets = reference ? cornerViews : views;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "Interactive 3D kitchen");
  canvas.setAttribute("role", "img");
  canvas.tabIndex = 0;
  canvas.dataset.renderState = "loading";
  container.append(canvas);

  const scene = new T.Scene();
  scene.background = new T.Color(0xe3ddd2);
  const camera = new T.PerspectiveCamera(40, 1, 0.055, 35);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.listenToKeyEvents(canvas);
  controls.minDistance = 0.72;
  controls.maxDistance = 11.5;
  controls.minPolarAngle = 0.68;
  controls.maxPolarAngle = 1.58;
  controls.minAzimuthAngle = -0.35;
  controls.maxAzimuthAngle = 1.10;
  controls.maxTargetRadius = 2.3;
  controls.cursor.set(-0.7, 1.2, -0.6);
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.66;

  const sideWalls = room?.parts.filter((part) => part.kind === "wall" && part.depth > part.width);
  const wallCoverage = (side) => sideWalls?.reduce((length, wall) =>
    length + (wall.x * side > 0 ? wall.depth * wall.height : 0), 0) ?? 0;
  const openSide = wallCoverage(1) > wallCoverage(-1) ? -1 : 1;
  if (room) {
    const span = Math.hypot(room.width, room.depth, room.height);
    camera.far = span * 5;
    controls.maxDistance = span * 3;
    controls.maxTargetRadius = span;
    controls.cursor.set(0, room.height * 0.4, 0);
    controls.minPolarAngle = 0.2;
    controls.minAzimuthAngle = -Math.PI / 2;
    controls.maxAzimuthAngle = Math.PI / 2;
  }

  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const pmrem = new T.PMREMGenerator(renderer);
  const lightRoom = new RoomEnvironment();
  let environment = pmrem.fromScene(lightRoom, 0.055);
  lightRoom.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;

  const key = new T.DirectionalLight();
  key.castShadow = true;
  key.target.position.set(-0.3, 0.65, -0.7);
  Object.assign(key.shadow.camera, { left: -4.3, right: 4.3, top: 3.85, bottom: -3.85, near: 0.2, far: 16 });
  if (room) {
    const span = Math.hypot(room.width, room.depth, room.height);
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 2 });
  }
  key.shadow.camera.updateProjectionMatrix();
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  key.shadow.mapSize.setScalar(coarsePointer ? 1024 : 2048);
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.00012;
  key.shadow.radius = coarsePointer ? 6 : 12;
  key.shadow.intensity = reference ? 0.97 : 0.82;

  // Three owns these lookup tables across renderers. Reuse the built-in tables
  // instead of allocating a new set for every mount.
  if (!T.UniformsLib.LTC_FLOAT_1) RectAreaLightUniformsLib.init();
  const windowLight = new T.RectAreaLight(0xffffff, 0, 1.85, 1.42);
  windowLight.position.set(-3.06, 1.68, -0.44);
  if (reference) {
    windowLight.position.set(1.51, 1.72, 0.02);
    windowLight.width = 2.22;
    windowLight.height = 1.50;
  }
  if (room) {
    const opening = room.parts.find((part) => part.kind === "window");
    if (opening) {
      windowLight.position.set(opening.x, opening.y + opening.height / 2, opening.z);
      windowLight.width = Math.max(opening.width, opening.depth);
      windowLight.height = opening.height;
    } else {
      windowLight.position.set(0, room.height * 0.72, room.depth * 0.6);
    }
  }
  windowLight.lookAt(0, 1.05, room ? 0 : -1.25);
  const fill = new T.HemisphereLight(0xffffff, 0xc1c1c1, 0);
  const bounce = new T.DirectionalLight(0xffffff, 0);
  bounce.position.set(2.2, 3.7, 4.0);
  const floorBounce = new T.DirectionalLight(0xffffff, 0);
  floorBounce.position.set(0.4, -2.8, 0.55);
  scene.add(key, key.target, windowLight, fill, bounce, floorBounce);
  const roomBounce = room ? null : new T.RectAreaLight(0xffffff, 0, reference ? 2.9 : 5.4, 3.8);
  if (roomBounce) {
    roomBounce.position.set(0.1, 0.22, 0.4);
    roomBounce.up.set(0, 0, 1);
    roomBounce.lookAt(0.1, 2.7, -0.2);
    scene.add(roomBounce);
  }
  const cove = reference ? new T.RectAreaLight(0xffe6be, 0, 2.96, 0.045) : null;
  if (cove) {
    cove.position.set(0.05, 1.531, -1.77);
    cove.lookAt(0.05, 1.29, -2.047);
    scene.add(cove);
  }
  const lamps = (room || reference ? [] : [
    [-2.04, 1.52, -1.72, 0.9], [-0.75, 1.52, -1.72, 0.65],
    [1.41, 1.52, -1.72, 0.6], [-0.39, 2.19, 0.61, 1.4], [0.81, 2.19, 0.61, 1.4],
  ]).filter((_, index) => index < 3 || layout === "island").map(([x, y, z, power]) => {
    const underCabinet = z < 0;
    const light = new T.SpotLight(0xffead7, 0, 2.8, Math.PI / 3, 0.65);
    light.position.set(x, y, z);
    light.target.position.set(x, y - 1, z + (underCabinet ? 0.4 : 0));
    scene.add(light, light.target);
    return { light, power };
  });

  const kitchen = room ? buildPhotoKitchen(room) : buildKitchen(layout);
  scene.add(kitchen.root);
  let frame = 0;
  let closed = false;
  let view = "main";
  let state = "loading";
  let interaction = false;
  let contextLost = false;
  let presetFraming = true;
  let slowFrames = 0;
  let lastFrame = 0;
  const desktopEffects = window.matchMedia("(width >= 1025px) and (pointer: fine)");
  let postprocessing = null;
  let resolutionScale = 1;
  const maxRatio = () => Math.min(devicePixelRatio, coarsePointer ? 1.25 : 1.5) * resolutionScale;
  function render(time) {
    frame = 0;
    if (interaction && lastFrame && time - lastFrame > (coarsePointer ? 37 : 24)) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames >= 12 && resolutionScale > 0.7) {
      resolutionScale = Math.max(0.7, resolutionScale - 0.15);
      updateResolution(container.clientWidth, container.clientHeight);
      slowFrames = 0;
    }
    lastFrame = time;
    // OrbitControls invalidates while damping, including the frame that settles.
    const moving = controls.update();
    if (postprocessing && !interaction && !moving) postprocessing.render();
    else renderer.render(scene, camera);
    canvas.dataset.renderState = state;
  }
  function invalidate() {
    if (!frame && !closed && !contextLost) frame = requestAnimationFrame(render);
  }
  new HDRLoader().loadAsync("/environments/poly_haven_studio_1k.hdr").then((panorama) => {
    if (closed || contextLost) {
      panorama.dispose();
      return;
    }
    const { fromHalfFloat, toHalfFloat } = T.DataUtils;
    // Integrate measured light in linear RGB before PMREM filtering.
    const data = panorama.image.data;
    for (let offset = 0; offset < data.length; offset += 4) {
      const luminance = 0.2126 * fromHalfFloat(data[offset])
        + 0.7152 * fromHalfFloat(data[offset + 1])
        + 0.0722 * fromHalfFloat(data[offset + 2]);
      const neutral = toHalfFloat(luminance);
      data[offset] = data[offset + 1] = data[offset + 2] = neutral;
    }
    const filter = new T.PMREMGenerator(renderer);
    try {
      const interior = filter.fromEquirectangular(panorama);
      interior.texture.name = "Poly Haven Studio";
      scene.environment = interior.texture;
      environment.dispose();
      environment = interior;
      invalidate();
    } finally {
      filter.dispose();
      panorama.dispose();
    }
  }).catch(() => {
    // The procedural environment remains active if the local HDR is unavailable.
  });
  function updateLens(focalLength) {
    // Fit a 36 × 24 mm exposure gate to the viewport. Narrow touch layouts
    // widen the vertical field to keep details available without moving the camera into a wall.
    const gateHeight = Math.min(24, 36 / camera.aspect);
    const opticalField = 2 * T.MathUtils.radToDeg(Math.atan(gateHeight / (2 * focalLength)));
    const touchField = Math.min(62, 2 * T.MathUtils.radToDeg(Math.atan(0.43 / camera.aspect)));
    camera.fov = camera.aspect < 1 ? Math.max(opticalField, touchField) : opticalField;
    camera.updateProjectionMatrix();
  }
  function setView(preset) {
    view = preset;
    presetFraming = true;
    const { eye, target, focalLength } = presets[view];
    updateLens(focalLength);
    controls.target.set(...target);
    camera.position.set(...eye);
    if (room) {
      const focus = kitchen.surfaces[preset]?.[0];
      if (focus) {
        controls.target.copy(focus.position);
        camera.position.copy(focus.position).add(new T.Vector3(0.45 * openSide, 0.55, 1.65));
      } else {
        const vertical = T.MathUtils.degToRad(camera.fov / 2);
        const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
        const radius = Math.hypot(room.width, room.depth, room.height) / 2;
        const fitDistance = radius / Math.sin(Math.min(vertical, horizontal));
        controls.target.set(0, room.height * 0.4, 0);
        camera.position.set(preset === "front" ? 0 : openSide * 0.28, preset === "front" ? 0.28 : 0.7, 1)
          .setLength(fitDistance).add(controls.target);
      }
    }
    const distance = camera.position.distanceTo(controls.target);
    if (!room && (preset === "main" || preset === "front") && camera.aspect < 1.45) {
      camera.position.sub(controls.target).setLength(distance * Math.min(1.45, 1.45 / camera.aspect)).add(controls.target);
    }
    controls.update();
    invalidate();
  }
  function updateResolution(width, height) {
    const ratio = maxRatio();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    postprocessing?.resize(width, height, ratio);
  }
  function updateEffects() {
    if (desktopEffects.matches) {
      postprocessing ??= createPostprocessing(renderer, scene, camera, invalidate);
    } else if (postprocessing) {
      postprocessing.dispose();
      postprocessing = null;
    }
  }
  function resize() {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    updateEffects();
    camera.aspect = clientWidth / clientHeight;
    updateResolution(clientWidth, clientHeight);
    if (presetFraming) setView(view);
    else updateLens(presets[view].focalLength);
    invalidate();
  }
  function report(nextState, failed = []) {
    if (contextLost && nextState !== "unavailable") return;
    state = nextState;
    invalidate();
    onStatus(nextState, failed);
  }
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const assignments = createAssignments(kitchen.surfaces, kitchen.fallback, Math.min(8, maxAnisotropy), invalidate, report,
    Math.min(coarsePointer ? 8 : 16, maxAnisotropy));
  function lost(event) {
    event.preventDefault();
    contextLost = true;
    canvas.dataset.renderState = "unavailable";
    report("unavailable");
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function restored() {
    report("unavailable");
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  desktopEffects.addEventListener("change", resize);
  controls.addEventListener("change", invalidate);
  controls.addEventListener("start", () => { interaction = true; presetFraming = false; lastFrame = 0; });
  controls.addEventListener("end", () => { interaction = false; invalidate(); });
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  resize();
  setView(view);

  return {
    assign: assignments.assign,
    setView,
    setLighting(preset) {
      const values = lighting[preset];
      kitchen.windowSurround.forEach((piece) => { piece.castShadow = preset === "daylight"; });
      renderer.toneMappingExposure = reference ? (preset === "daylight" ? 0.73 : 0.65) : values.exposure;
      bounce.intensity = reference ? values.bounce * 0.34 : values.bounce;
      windowLight.intensity = room && preset === "daylight" ? 3.2 : reference ? values.window * 0.48 : values.window;
      const windowSun = !room && preset === "daylight";
      key.color.setRGB(1, 0.973, 0.942);
      if (!windowSun) key.color.set(0xffffff);
      floorBounce.intensity = windowSun ? 0.35 : room ? 0 : 0.18;
      if (roomBounce) roomBounce.intensity = preset === "daylight" ? 2.15 : 1.55;
      key.intensity = room && preset === "daylight" ? 1.05
        : reference && windowSun ? 2.6 : values.direct;
      key.position.set(...(reference && preset === "daylight" ? [5.3, 4.85, 0.85] : room && preset === "daylight" ? [-5.8, 2.26, -1.68] : values.sunPosition));
      fill.intensity = room && preset === "daylight" ? 0.28 : reference ? values.fill * 0.5 : values.fill;
      scene.environmentIntensity = reference ? values.environment * 0.65 : values.environment;
      kitchen.emitter.emissiveIntensity = reference ? 0.8 : values.lamp * 0.6;
      if (cove) cove.intensity = 8 + values.lamp * 4;
      lamps.forEach(({ light, power }) => { light.intensity = power * values.lamp; });
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    dispose() {
      closed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      desktopEffects.removeEventListener("change", resize);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      controls.dispose();
      assignments.dispose();
      kitchen.dispose();
      key.shadow.dispose();
      environment.dispose();
      postprocessing?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
