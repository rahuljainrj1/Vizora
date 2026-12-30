import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildKitchen, buildPhotoKitchen } from "./geometry";

import { createAssignments } from "./surface-materials";

const views = {
  main: { focalLength: 41, eye: [2.58, 1.59, 6.24], target: [-0.04, 1.25, -1.10] },
  front: { focalLength: 41, eye: [-0.12, 1.51, 7.10], target: [-0.12, 1.22, -1.16] },
  cabinet: { focalLength: 44, eye: [-0.95, 1.56, 1.33], target: [-1.67, 1.42, -1.77] },
  worktop: { focalLength: 42, eye: [-0.68, 1.66, 0.60], target: [-1.68, 1.07, -1.72] },
  backsplash: { focalLength: 45, eye: [-0.95, 1.41, 0.65], target: [-1.68, 1.26, -1.97] },
};

const cornerViews = {
  main: { focalLength: 39, eye: [-0.84, 1.51, 3.12], target: [0.37, 1.30, -1.56] },
  front: { focalLength: 38, eye: [-0.27, 1.52, 2.52], target: [0.08, 1.31, -1.76] },
  cabinet: { focalLength: 44, eye: [-0.2, 1.56, 0.45], target: [0.05, 1.61, -1.73] },
  worktop: { focalLength: 39, eye: [-0.77, 1.55, 0.7], target: [0.73, 1.0, -0.65] },
  backsplash: { focalLength: 44, eye: [0, 1.42, 0.21], target: [0.05, 1.26, -1.99] },
};

const galleryViews = {
  main: { focalLength: 36, eye: [-1.08,1.58,3.48], target: [0.1,0.99,0.08] },
  front: { focalLength: 37, eye: [0,1.39,3.63], target: [0,0.97,0.12] },
  cabinet: { focalLength: 48, eye: [-1.13,1.64,0.51], target: [0,1.45,0.12] },
  worktop: { focalLength: 48, eye: [0.95,0.74,0.87], target: [0.48,0.46,0.12] },
  backsplash: { focalLength: 44, eye: [-0.8,1.3,1.25], target: [0,1.01,0.12] },
};

const lighting = {
  daylight: { direct: 2.1, window: 2.45, fill: 0.30, bounce: 0.26, environment: 0.96, lamp: 0.14, exposure: 0.72, sunPosition: [-5.8, 3.75, 2.25] },
  warm: { direct: 0.55, window: 0.65, fill: 0.22, bounce: 0.35, environment: 0.94, lamp: 0.82, exposure: 0.74, sunPosition: [-2.3, 4.6, 2.5] },
  showroom: { direct: 0.8, window: 1.8, fill: 0.35, bounce: 0.56, environment: 1.02, lamp: 0.25, exposure: 0.62, sunPosition: [-2.3, 5.0, 3.2] },
};

// Use the slab outline so the sink and inset hob never receive a reflection.
// A small filtered target is sufficient for a satin surface at grazing angles.
function counterReflection(counter) {
  const shape = new T.ShapeGeometry(counter.geometry.userData.counterOutline);
  const reflector = new Reflector(shape, {
    textureWidth: 512, textureHeight: 384, multisample: 0, clipBias: 0.002,
    shader: {
      ...Reflector.ReflectorShader,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec3 color;
        varying vec4 vUv;
        void main() {
          vec2 uv = vUv.xy / vUv.w;
          vec2 blur = vec2(0.002,0.003) * color.g;
          vec3 reflected = texture2D(tDiffuse, uv).rgb * 0.4;
          reflected += texture2D(tDiffuse, uv + blur).rgb * 0.15;
          reflected += texture2D(tDiffuse, uv - blur).rgb * 0.15;
          reflected += texture2D(tDiffuse, uv + vec2(blur.x,-blur.y)).rgb * 0.15;
          reflected += texture2D(tDiffuse, uv - vec2(blur.x,-blur.y)).rgb * 0.15;
          gl_FragColor = vec4(reflected, color.r);
        }`,
    },
  });
  reflector.name = "Countertop reflections";
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.9253;
  reflector.material.transparent = true;
  reflector.material.depthWrite = false;
  reflector.visible = false;
  return reflector;
}

/**
 * @param {import("./photo-layout").PhotoRoom} [room]
 * @param {(url: string|null)=>void} [preview]
 * @param {boolean} [customer]
 * @param {()=>void} [onPaint]
 */
export function mountKitchen(container, layout, onStatus, room, system = "CBP-01", spare = "", preview, customer = false, onPaint) {
  const reference = (layout === "corner" || layout === "gallery") && !room;
  const inspecting = layout === "gallery" && !!spare;
  const presets = layout === "gallery" ? galleryViews : reference ? cornerViews : views;
  const limited = customer || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4;
  const renderer = new T.WebGLRenderer({ antialias: !limited, alpha: false, powerPreference:"high-performance" });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", layout === "gallery" ? "Interactive 3D railing" : "Interactive 3D kitchen");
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
  if (layout === "gallery") controls.minAzimuthAngle = -1.35;
  controls.maxTargetRadius = 2.3;
  controls.cursor.set(-0.7, 1.2, -0.6);
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.66;

  if (inspecting) {
    controls.minDistance = 0.095;
    controls.minPolarAngle = 0.02;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    camera.near = 0.01;
  }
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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const pmrem = new T.PMREMGenerator(renderer);
  const lightRoom = new RoomEnvironment();
  let environment = pmrem.fromScene(lightRoom, 0.055, 0.1, 100, {size:customer?64:256});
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
  key.shadow.mapSize.setScalar(coarsePointer || limited ? 1024 : 2048);
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.00012;
  key.shadow.radius = coarsePointer ? 5 : 9;
  key.shadow.intensity = room ? 0.82 : 0.97;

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
  if (!room) windowLight.color.set(0xe3efff);
  windowLight.lookAt(0, 1.05, room ? 0 : -1.25);
  const fill = new T.HemisphereLight(0xf2f7ff, 0xe3cdb5, 0);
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
  const cove = room || layout === "gallery" ? null : new T.RectAreaLight(0xffdfb0, 0, 2.91, 0.052);
  if (cove) {
    cove.position.set(reference ? 0.05 : -1.65, 1.531, -1.81);
    cove.lookAt(cove.position.x, 1.24, -2.047);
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

  // Broad sky contribution through the glazing. The area emitter supplies the
  // specular shape, while this light accounts for obstructions in the room.
  const sky = room ? null : new T.SpotLight(0xe6efff, 0, 12, 1.19, 0.78, 1.6);
  if (sky) {
    sky.position.set(reference ? 2.52 : -4.2, 2.35, reference ? 0.48 : -0.1);
    sky.target.position.set(reference ? -0.55 : 0.05, 0.98, -1.65);
    sky.castShadow = !coarsePointer;
    sky.shadow.mapSize.set(1024, 1024);
    sky.shadow.normalBias = 0.003;
    sky.shadow.bias = -0.00009;
    sky.shadow.radius = 12;
    sky.shadow.camera.near = 0.45;
    scene.add(sky, sky.target);
  }

  const kitchen = room ? buildPhotoKitchen(room) : buildKitchen(layout, system, spare);
  scene.add(kitchen.root);
  const counter = kitchen.root.getObjectByName("Main countertop");
  let reflection = null;
  // Capture the fitted room only on a finish or light change. The camera can
  // orbit without another six draws. Use the HDR for the first indirect bounce.
  let probe = null;
  let dirtyProbe = true;
  function captureRoom() {
    dirtyProbe = false;
    const generator = new T.PMREMGenerator(renderer);
    const intensity = scene.environmentIntensity;
    const backdrop = scene.background;
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.32;
    // A graduated bounce card on the camera side of the open set gives
    // curved metal and flat glass a highlight without illuminating the room.
    const card = new T.Mesh(new T.PlaneGeometry(5.2, 2.7), new T.ShaderMaterial({
      vertexShader: `varying vec2 coord;
        void main() { coord = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec2 coord;
        void main() {
          float aperture = smoothstep(0.09,0.22,coord.y) * (1.0 - smoothstep(0.70,0.9,coord.y));
          float softbox = aperture * smoothstep(0.16,0.24,coord.x) * (1.0 - smoothstep(0.32,0.41,coord.x));
          vec3 bounce = mix(vec3(0.032,0.025,0.02),vec3(0.41,0.39,0.36),coord.y);
          gl_FragColor = vec4(bounce + vec3(1.55,1.62,1.72) * softbox,1.);
        }`,
    }));
    card.position.set(reference ? 0.0 : -0.9, 1.35, 2.35);
    card.rotation.y = Math.PI;
    scene.add(card);
    scene.background = new T.Color(0x918776);
    try {
      const next = generator.fromScene(scene, 0, 0.035, 22, {
        position: new T.Vector3(reference ? 0.02 : -0.32, 1.34, -0.88),
        size: 256,
      });
      probe?.dispose();
      probe = next;
    } finally {
      scene.remove(card);
      card.material.dispose();
      card.geometry.dispose();
      scene.environmentIntensity = intensity;
      scene.background = backdrop;
      scene.environment = probe?.texture ?? environment.texture;
      generator.dispose();
    }
  }
  let frame = 0;
  let closed = false;
  let view = "main";
  let capture;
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
  let activeLighting = "daylight";
  let photo = null;
  function stopPhoto(message = null) {
    if (!photo) return;
    const current = photo;
    photo = null;
    current.dispose?.();
    controls.enabled = true;
    current.report(message);
    invalidate();
  }
  async function photograph(report) {
    if (photo || closed || state !== "ready") return;
    const task = { report, dispose: null };
    photo = task;
    controls.enabled = false;
    report(0);
    const fail = error => {
      if (photo !== task) return;
      console.error("Photo render failed", error);
      stopPhoto(-1);
    };
    try {
      if (!renderer.extensions.has("EXT_color_buffer_float")) throw Error("Floating-point buffers unavailable");
      const [{ startPhoto }] = await Promise.all([import("./path-tracing"),environmentReady,stagingReady]);
      if (photo !== task) return;
      camera.updateMatrixWorld();
      task.dispose = startPhoto(renderer, camera, kitchen.root, layout, activeLighting, report, fail, room, hdr);
    } catch (error) {
      fail(error);
    }
  }
  function render(time) {
    frame = 0;
    if (photo) return;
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
    if (reflection) reflection.visible = false;
    if (dirtyProbe && !room && postprocessing && !interaction && state === "ready") {
      try {
        captureRoom();
      } catch (error) {
        console.warn("Using studio environment instead of room reflections", error);
      }
    }
    if (postprocessing && !interaction && !moving) {
      if (counter?.geometry.userData.counterOutline && state === "ready" && camera.position.y > 0.93) {
        if (!reflection) {
          reflection = counterReflection(counter);
          scene.add(reflection);
        }
        const roughness = counter.material.clearcoatRoughness ?? counter.material.roughness;
        const grazing = 1 - Math.min(1, (camera.position.y - 0.925) / camera.position.distanceTo(controls.target));
        reflection.material.uniforms.color.value.setRGB(
          (1 - roughness) * (0.05 + 0.36 * grazing ** 5), 0.5 + 5 * roughness, 0,
        );
        reflection.visible = true;
      }
      postprocessing.render();
    }
    else renderer.render(scene, camera);
    canvas.dataset.renderState = state;
    if(finishStartup && state==="ready"){
      const done=finishStartup;
      finishStartup=undefined;
      requestAnimationFrame(()=>requestAnimationFrame(()=>done()));
    }
    if(onPaint){
      onPaint();
      onPaint=undefined;
    }
    // Read the settled frame before WebGL releases the draw buffer. Persist
    // only a small local thumbnail when the customer keeps a configuration.
    const snapshot=capture??preview;
    if (snapshot && !moving && !interaction && state === "ready" && canvas.width && canvas.height) {
      const thumb = document.createElement("canvas");
      thumb.width = customer?768:240;
      thumb.height = customer?Math.round(768*canvas.height/canvas.width):128;
      capture=undefined;
      const ratio = Math.max(thumb.width/canvas.width, thumb.height/canvas.height);
      const width = canvas.width*ratio, height = canvas.height*ratio;
      try {
        thumb.getContext("2d")?.drawImage(canvas,(thumb.width-width)/2,(thumb.height-height)/2,width,height);
        snapshot(thumb.toDataURL("image/jpeg",0.78));
      } catch { snapshot(null); }
    }
  }
  function invalidate() {
    if (!frame && !closed && !contextLost) frame = requestAnimationFrame(render);
  }
  let hdr = null;
  // Keep the procedural light rig interactive while optional detail loads.
  // Avoid competing with the first textured frame for GPU work and bandwidth.
  let finishStartup;
  const afterFirstFrame=customer?new Promise(resolve=>{finishStartup=resolve;}):Promise.resolve();
  const environmentReady = afterFirstFrame.then(()=>closed?null:new HDRLoader().loadAsync("/environments/poly_haven_studio_1k.hdr")).then((panorama) => {
    if(!panorama)return;
    if (closed || contextLost) {
      panorama.dispose();
      return;
    }
    panorama.mapping = T.EquirectangularReflectionMapping;
    hdr = panorama;
    const filter = new T.PMREMGenerator(renderer);
    try {
      const interior = filter.fromEquirectangular(panorama);
      interior.texture.name = "Poly Haven Studio";
      dirtyProbe = true;
      scene.environment = interior.texture;
      environment.dispose();
      environment = interior;
      invalidate();
    } finally {
      filter.dispose();
    }
  }).catch(() => {
    // The procedural environment remains active if the local HDR is unavailable.
  });
  // Diffuse studio glazing keeps the room evenly lit without an exterior image.
  const windowMaterial = kitchen.root.getObjectByName(room ? "window" : "Exposed window glazing")?.material;
  if(windowMaterial?.color)windowMaterial.color.setRGB(2.1,2.16,2.28);
  let staging = null;
  const stagingReady = (layout === "gallery" && !inspecting || layout === "corner") && !room
    ? afterFirstFrame.then(()=>import("./staging")).then(async ({ loadPlant }) => {
        const plant = await loadPlant(kitchen.root, layout);
        if (closed || contextLost) return plant.dispose();
        staging = plant.dispose;
        plant.mount();
        dirtyProbe = true;
        renderer.shadowMap.needsUpdate = true;
        invalidate();
      }).catch(error => console.warn("Plant unavailable", error))
    : Promise.resolve();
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
    stopPhoto();
    view = preset;
    presetFraming = true;
    const { eye, target, focalLength } = presets[view];
    updateLens(focalLength);
    controls.target.set(...target);
    camera.position.set(...eye);
    if (room) {
      const focus = kitchen.surfaces[preset]?.[0];
      if (preset === "main") {
        const eyeHeight = Math.min(1.52, room.height * 0.6);
        const closed = room.parts.some(p => p.kind === "wall" && p.z > room.depth * 0.35 && p.width > p.depth);
        controls.target.set(0,eyeHeight*0.78,-room.depth*0.28);
        camera.position.set(openSide*room.width*0.065,eyeHeight,closed ? room.depth*0.42 : room.depth*0.51);
        updateLens(24);
      } else if (focus) {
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
    if (inspecting) {
      const bounds = new T.Box3().setFromObject(kitchen.root.getObjectByName("Gallery balustrade"));
      bounds.getCenter(controls.target);
      const extent = bounds.getSize(new T.Vector3()).length();
      const fit = extent / Math.tan(T.MathUtils.degToRad(camera.fov/2)) / Math.min(1, camera.aspect);
      const angle = { main: 0.99, front: Math.PI/2, worktop: -0.9, cabinet: 0, backsplash: 0 }[preset];
      const elevation = { main: 0.32, front: 0, worktop: 0.28, cabinet: 0, backsplash: 12 }[preset];
      camera.position.set(Math.sin(angle),elevation,Math.cos(angle)).setLength(fit*0.75).add(controls.target);
      controls.update();
      invalidate();
      return;
    }
    const distance = camera.position.distanceTo(controls.target);
    if (reference && (preset === "main" || preset === "front")) {
      // Keep enough vertical field for the entire cabinet run on wide tablets.
      camera.fov = T.MathUtils.clamp(camera.fov, 31, 46);
      camera.updateProjectionMatrix();
      camera.position.sub(controls.target).setLength(distance * T.MathUtils.clamp(1.44 / camera.aspect, 1.08, 1.29)).add(controls.target);
    }
    if (!reference && !room && (preset === "main" || preset === "front")) {
      // Keep the run in frame without backing through the end of the room.
      const fit = Math.min(1.22, Math.max(1, 1.39 / camera.aspect));
      camera.position.sub(controls.target).multiplyScalar(fit).add(controls.target);
    }
    controls.update();
    invalidate();
  }
  function updateResolution(width, height) {
    const ratio = Math.min(maxRatio(),Math.sqrt((limited?750000:2200000)/Math.max(1,width*height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    postprocessing?.resize(width, height, ratio);
  }
  let effectsRequested=false;
  function updateEffects() {
    if (desktopEffects.matches && !limited && container.clientWidth>=600) {
      if (!postprocessing) dirtyProbe = true;
      if(!postprocessing&&!effectsRequested){
        effectsRequested=true;
        import("./postprocessing").then(({createPostprocessing})=>{
          if(closed||contextLost||!desktopEffects.matches||container.clientWidth<600)return;
          postprocessing=createPostprocessing(renderer,scene,camera,invalidate);
          if(postprocessing){
            updateResolution(container.clientWidth,container.clientHeight);
            invalidate();
          }
        }).catch(()=>{/* Keep the direct renderer when effects cannot load. */})
          .finally(()=>{effectsRequested=false;});
      }
    } else if (postprocessing) {
      scene.environment = environment.texture;
      probe?.dispose();
      probe = null;
      postprocessing.dispose();
      postprocessing = null;
    }
  }
  function resize() {
    stopPhoto();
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
    if (nextState === "loading") dirtyProbe = true;
    state = nextState;
    invalidate();
    onStatus(nextState, failed);
  }
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const assignments = createAssignments(kitchen.surfaces, kitchen.fallback, Math.min(8, maxAnisotropy), invalidate, report,
    Math.min(coarsePointer ? 8 : 16, maxAnisotropy));
  function lost(event) {
    stopPhoto();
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
  controls.addEventListener("end", () => {
    interaction = false;
    if (resolutionScale < 1) {
      slowFrames = 0;
      resolutionScale = 1;
      updateResolution(container.clientWidth, container.clientHeight);
    }
    invalidate();
  });
  let down;
  function startPick(e) { down = e.isPrimary ? [e.clientX,e.clientY] : null; }
  function pick(e) {
    if (!down || !e.isPrimary || Math.hypot(e.clientX-down[0],e.clientY-down[1])>5) return;
    const rect=canvas.getBoundingClientRect();
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    const hit=ray.intersectObjects(Object.values(kitchen.surfaces).flat(),false)[0];
    const field=hit && Object.keys(kitchen.surfaces).find(key=>kitchen.surfaces[key].includes(hit.object));
    if(field) container.dispatchEvent(new CustomEvent("kitchen-pick",{bubbles:true,detail:field}));
  }
  canvas.addEventListener("pointerdown",startPick);
  canvas.addEventListener("pointerup",pick);
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  resize();
  setView(view);

  return {
    photograph,
    stopPhoto,
    warm:assignments.warm,
    capture(callback) {
      capture=callback;
      invalidate();
      return ()=>{if(capture===callback)capture=undefined;};
    },
    assign(assets) {
      stopPhoto();
      assignments.assign(assets);
    },
    setView,
    setLighting(preset) {
      stopPhoto();
      activeLighting = preset;
      dirtyProbe = true;
      const values = lighting[preset];
      if (sky) sky.intensity = (reference ? 5.4 : 10) * (preset === "daylight" ? 1 : preset === "warm" ? 0.18 : 0.48);
      kitchen.windowSurround.forEach((piece) => { piece.castShadow = preset === "daylight"; });
      renderer.toneMappingExposure = room ? values.exposure : 0.78;
      bounce.intensity = room ? values.bounce : values.bounce * 0.38;
      windowLight.intensity = room && preset === "daylight" ? 3.2 : room ? values.window : values.window * 1.04;
      const windowSun = !room && preset === "daylight";
      key.color.setRGB(1, 0.973, 0.942);
      if (!windowSun) key.color.set(0xffffff);
      floorBounce.intensity = windowSun ? 0.12 : room ? 0 : 0.18;
      if (roomBounce) roomBounce.intensity = preset === "daylight" ? 0.44 : 0.62;
      key.intensity = room && preset === "daylight" ? 1.05
        : windowSun ? 2.75 : values.direct;
      key.position.set(...(reference && preset === "daylight" ? [5.3, 3.40, 1.58] : room && preset === "daylight" ? [-5.8, 2.26, -1.68] : values.sunPosition));
      fill.intensity = room && preset === "daylight" ? 0.28 : room ? values.fill : values.fill * 0.48;
      scene.environmentIntensity = room ? values.environment : values.environment * 0.62;
      kitchen.emitter.emissiveIntensity = reference ? 0.8 : values.lamp * 0.6;
      if (cove) cove.intensity = 18 + values.lamp * 6;
      lamps.forEach(({ light, power }) => { light.intensity = power * values.lamp; });
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    dispose() {
      closed = true;
      finishStartup?.();
      stopPhoto();
      cancelAnimationFrame(frame);
      observer.disconnect();
      desktopEffects.removeEventListener("change", resize);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      canvas.removeEventListener("pointerdown",startPick);
      canvas.removeEventListener("pointerup",pick);
      controls.dispose();
      assignments.dispose();
      kitchen.dispose();
      reflection?.geometry.dispose();
      reflection?.dispose();
      sky?.shadow.dispose();
      probe?.dispose();
      key.shadow.dispose();
      environment.dispose();
      hdr?.dispose();
      staging?.();
      postprocessing?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
