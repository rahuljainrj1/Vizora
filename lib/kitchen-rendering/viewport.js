import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildKitchen, buildPhotoKitchen } from "./geometry";
import { createAssignments } from "./surface-materials";

const views = {
  main: { eye: [3.22, 2.20, 5.53], target: [-0.10, 1.20, -1.10] },
  front: { eye: [-0.12, 1.85, 6.55], target: [-0.12, 1.22, -1.16] },
  cabinet: { eye: [0.74, 1.51, 0.29], target: [-1.96, 1.36, -1.74] },
  worktop: { eye: [0.24, 1.77, 0.04], target: [-1.67, 0.91, -1.67] },
  backsplash: { eye: [0.15, 1.53, -0.19], target: [-1.61, 1.31, -1.97] },
};

const lighting = {
  daylight: { sky: 0xe8f3ff, sun: 0xfff2db, direct: 1.65, fill: 0.43, environment: 0.8, lamp: 0.1, sunPosition: [-5.8, 2.26, -1.68] },
  warm: { sky: 0xd7dee9, sun: 0xffdcb2, direct: 0.85, fill: 0.17, environment: 0.8, lamp: 2.2, sunPosition: [-2.3, 4.6, 2.5] },
  showroom: { sky: 0xffffff, sun: 0xfff7ed, direct: 1.65, fill: 0.52, environment: 0.8, lamp: 0.75, sunPosition: [-2.3, 5.0, 3.2] },
};

/** @param {import("./photo-layout").PhotoRoom} [room] */
export function mountKitchen(container, layout, onStatus, room) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.toneMapping = T.NeutralToneMapping; // AgXToneMapping if your three is older than r162
renderer.toneMappingExposure = 1.0;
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
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const pmrem = new T.PMREMGenerator(renderer);
  const lightRoom = new RoomEnvironment();
  const environment = pmrem.fromScene(lightRoom, 0.055);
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
  key.shadow.mapSize.setScalar(window.matchMedia("(pointer: coarse)").matches ? 1024 : 2048);
  key.shadow.normalBias = 0.015;
  key.shadow.bias = -0.00015;
  key.shadow.radius = 5.2;

  const fill = new T.HemisphereLight(0xe8f3ff, 0x9c8472, 0.37);
  const bounce = new T.DirectionalLight(0xf1e9df, 0.8);
  bounce.position.set(2.2, 3.7, 4.0);
  scene.add(key, key.target, fill, bounce);
  const lamps = (room ? [] : [
    [-2.04, 1.52, -1.72, 0.9], [-0.75, 1.52, -1.72, 0.65],
    [1.41, 1.52, -1.72, 0.6], [-0.39, 2.19, 0.61, 1.4], [0.81, 2.19, 0.61, 1.4],
  ]).filter((_, index) => index < 3 || layout === "island").map(([x, y, z, power]) => {
    const light = new T.PointLight(0xffc18c, 0, 2.8, 2);
    light.position.set(x, y, z);
    scene.add(light);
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
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  let resolutionScale = 1;
  const maxRatio = () => Math.min(devicePixelRatio, coarsePointer ? 1.25 : 1.5) * resolutionScale;
  function render(time) {
    frame = 0;
    if (interaction && lastFrame && time - lastFrame > (coarsePointer ? 37 : 24)) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames >= 12 && resolutionScale > 0.7) {
      resolutionScale = Math.max(0.7, resolutionScale - 0.15);
      renderer.setPixelRatio(maxRatio());
      slowFrames = 0;
    }
    lastFrame = time;
    controls.update();
    renderer.render(scene, camera);
    canvas.dataset.renderState = state;
  }
  function invalidate() {
    if (!frame && !closed && !contextLost) frame = requestAnimationFrame(render);
  }
  function setView(preset) {
    view = preset;
    presetFraming = true;
    const { eye, target } = views[view];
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
  function resize() {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    camera.aspect = clientWidth / clientHeight;
    camera.fov = Math.min(62, Math.max(40, 2 * T.MathUtils.radToDeg(Math.atan(0.48 / camera.aspect))));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(maxRatio());
    renderer.setSize(clientWidth, clientHeight, false);
    if (presetFraming) setView(view);
    invalidate();
  }
  function report(nextState, failed = []) {
    if (contextLost && nextState !== "unavailable") return;
    state = nextState;
    invalidate();
    onStatus(nextState, failed);
  }
  const assignments = createAssignments(kitchen.surfaces, kitchen.fallback, Math.min(8, renderer.capabilities.getMaxAnisotropy()), invalidate, report);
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
  controls.addEventListener("change", invalidate);
  controls.addEventListener("start", () => { interaction = true; presetFraming = false; lastFrame = 0; });
  controls.addEventListener("end", () => { interaction = false; });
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
      bounce.intensity = preset === "daylight" ? 0.75 : 0.25;
      key.color.setHex(values.sun);
      key.intensity = values.direct;
      key.position.set(...values.sunPosition);
      fill.color.setHex(values.sky);
      fill.intensity = values.fill;
      scene.environmentIntensity = values.environment;
      kitchen.emitter.emissiveIntensity = values.lamp * 0.6;
      lamps.forEach(({ light, power }) => { light.intensity = power * values.lamp; });
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    dispose() {
      closed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      controls.dispose();
      assignments.dispose();
      kitchen.dispose();
      key.shadow.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
