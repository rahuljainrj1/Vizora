import { fitAppliances, leafMap } from "./details";
import {
  architecturalLight,
  createInteriorPass,
  finishResponse,
} from "./lighting";
import { buildEnvironment, terrace } from "./environment";
import { walkingCamera } from "./walk";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { bindSpace, replaceRailing } from "./space-scene";
import {
  buildKitchen,
  buildPhotoKitchen,
} from "@/lib/kitchen-rendering/geometry";
import { acquireMaterial } from "@/lib/kitchen-rendering/surface-materials";
import { products, dimensions, catalog } from "./catalog";

export function bindProducts(kitchen) {
  const nodes = new Map(products.map((p) => [p.id, { meshes: [], pulls: [] }]));
  const picks = [];
  const counters = { upper: 0, base: 0, island: 0 };
  const groups = {
    "Wall cabinet": "upper",
    "Main base cabinet": "base",
    "Island cabinet": "island",
  };
  const faces = new Set(kitchen.surfaces.cabinet);
  for (const part of kitchen.root.children) {
    const kind = groups[part.name];
    if (!kind) continue;
    const id = kind + counters[kind]++;
    const node = nodes.get(id);
    node.group = part;
    part.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.userData.product = id;
      picks.push(obj);
      if (faces.has(obj)) node.meshes.push(obj);
      if (obj.name === "Handle") node.pulls.push({ obj, bar: obj.geometry });
    });
  }
  for (const [key, list] of Object.entries(kitchen.surfaces)) {
    for (const mesh of list) {
      if (mesh.userData.product) continue;
      const id =
        key === "cabinet"
          ? mesh.name.startsWith("Island")
            ? "panels"
            : "tower"
          : key === "worktop"
            ? mesh.name.startsWith("Island")
              ? "slab"
              : "counter"
            : key === "backsplash"
              ? "splash"
              : key;
      const node = nodes.get(id);
      if (node) {
        node.meshes.push(mesh);
        mesh.userData.product = id;
        picks.push(mesh);
      }
    }
  }
  for (const obj of kitchen.root.children) {
    if (!obj.isMesh || !/sink|tap base|faucet|mixer|aerator/i.test(obj.name))
      continue;
    const id = /sink/i.test(obj.name) ? "sink" : "tap";
    obj.userData.product = id;
    nodes.get(id).meshes.push(obj);
    picks.push(obj);
  }
  return { nodes, picks };
}

export function mount(host, select, report, space) {
  const products = catalog(space);
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  host.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color(0xf0ece5);
  const kitchen = space
    ? buildPhotoKitchen(space.room)
    : buildKitchen("island", undefined, undefined, true);
  scene.add(kitchen.root);
  const sun = new T.DirectionalLight(0xfff0db, 2.1);
  sun.position.set(-4, 5, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -5,
    right: 5,
    top: 5,
    bottom: -5,
    near: 0.1,
    far: 17,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.004;
  const ambient = new T.HemisphereLight(0xfffaf2, 0xe7c9aa, 1);
  scene.add(sun, ambient);
  const setLights = architecturalLight(scene, space?.room);
  let presenting = false,
    activeLight = 0,
    outlineTimer,
    trace = null,
    dragging = false,
    lastCameraChange = 0;
  sun.shadow.bias = -0.00007;
  sun.shadow.radius = 3;
  if (!space) {
    kitchen.root.traverse((obj) => {
      if (obj.name === "Handle" || obj.name === "Handle mount") {
        obj.material.color.set(0x87582d);
      }
      if (obj.name === "Leather seat") {
        obj.material.color.set(0xbba78c);
        obj.material.roughness = 0.8;
      }
    });
    for (const piece of kitchen.windowSurround) piece.castShadow = true;
    for (const name of ["Window mullion", "Window rail", "Window sill"]) {
      kitchen.root.traverse((o) => {
        if (o.name === name) o.castShadow = true;
      });
    }
  }
  let disposed = false,
    frame = 0,
    transition,
    selected,
    mode = "Overview",
    ortho = false;
  const environment = buildEnvironment(space, () => {
    renderer.shadowMap.needsUpdate = true;
    interior.refresh();
    draw();
  });
  scene.add(environment.root);
  const accents = kitchen.root.children.filter(
    (o) =>
      o.name === "Counter stool" ||
      o.name === "Serving bowl" ||
      o.name === "Contact penumbra" ||
      o.getObjectByName("Stoneware vase") ||
      (o.isInstancedMesh && o.count === 7),
  );
  const staging = [environment.ready];
  if (!space || ["Balcony", "Terrace"].includes(space.type)) {
    staging.push(
      new T.TextureLoader()
        .loadAsync("/environments/forest-slope.jpg")
        .then((texture) => {
          if (disposed) return texture.dispose();
          texture.colorSpace = T.SRGBColorSpace;
          texture.mapping = T.EquirectangularReflectionMapping;
          scene.background = texture;
          scene.backgroundBlurriness = 0;
          const windowPane = kitchen.root.getObjectByName(
            "Exposed window glazing",
          );
          if (windowPane) windowPane.visible = false;
          interior.refresh();
          draw();
        })
        .catch(() => report("Garden view unavailable")),
    );
  }
  staging.push(
    new HDRLoader().loadAsync("/environments/poly_haven_studio_1k.hdr").then(
      (texture) => {
        if (disposed) return texture.dispose();
        texture.mapping = T.EquirectangularReflectionMapping;
        interior.setHDR(texture);
        draw();
      },
      () => report("Studio reflections unavailable"),
    ),
  );
  const perspective = new T.PerspectiveCamera(52, 1, 0.025, 70);
  const walk = walkingCamera(canvas, perspective, draw, space, () =>
    environment.decor.visible ? environment.obstacles : [],
  );
  const plan = new T.OrthographicCamera(-4, 4, 4, -4, 0.01, 80);
  const controls = new OrbitControls(perspective, canvas);
  controls.enableDamping = true;
  controls.minDistance = 0.35;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.5;
  controls.minZoom = 0.4;
  controls.maxZoom = 12;
  controls.addEventListener("change", () => {
    lastCameraChange = performance.now();
    draw();
  });
  controls.addEventListener("end", () => {
    dragging = false;
    draw();
  });
  controls.addEventListener("start", () => {
    dragging = true;
    transition = null;
  });
  const knob = new T.SphereGeometry(0.018, 20, 14);
  const lip = new T.BoxGeometry(0.21, 0.008, 0.035);
  const { nodes, picks } = space
    ? bindSpace(kitchen, space)
    : bindProducts(kitchen);
  if (!space) nodes.set("railFront", { meshes: [], pulls: [] });
  const appliances = space ? null : fitAppliances(kitchen.root, picks);
  const sprigs = kitchen.root.getObjectByName("Olive sprigs");
  const veins = sprigs ? leafMap() : null;
  sprigs?.traverse((obj) => {
    if (!obj.isInstancedMesh) return;
    const mat = obj.material;
    mat.map = mat.bumpMap = veins;
    mat.bumpScale = 0.0002;
    mat.color.set(0xffffff);
    mat.roughness = 0.5;
  });
  const outline = new T.Box3Helper(new T.Box3(), 0xc8995e);
  outline.material.transparent = true;
  outline.material.opacity = 0.68;
  outline.visible = false;
  scene.add(outline);
  const interior = createInteriorPass(
    renderer,
    scene,
    perspective,
    outline,
    draw,
    space?.room,
  );
  function bounds(id) {
    const box = new T.Box3();
    for (const mesh of nodes.get(id).meshes) box.expandByObject(mesh);
    return box;
  }
  function assign(p, c, override) {
    const node = nodes.get(p.id);
    const changed = node.override !== override;
    if (node.choice === c && !changed) return;
    node.override = override;
    const [index, finish, tint, handle] = c;
    const previous = node.choice;
    node.choice = c;
    if (p.id.startsWith("rail")) {
      replaceRailing(
        kitchen.root,
        space?.room ?? terrace,
        node,
        picks,
        p.id,
        c,
      );
      if (!space) {
        node.group.position.x += terrace.x;
        node.group.position.z += terrace.z;
      }
      return;
    }
    if (p.id.startsWith("upper")) {
      const [w, h, d] = dimensions(p, c);
      node.group.scale.set(w / p.size[0], h / 860, d / 342);
      node.group.position.y = 1.554 * (1 - h / 860);
      node.group.position.z = -1.95 - 0.02 * (1 - d / 342);
    }
    for (const { obj, bar } of node.pulls) {
      obj.parent.visible = handle !== 3;
      obj.geometry = [bar, knob, lip, bar][handle];
      for (const item of obj.parent.children)
        if (item !== obj) item.visible = handle === 0;
    }
    if (
      !changed &&
      previous &&
      previous[0] === index &&
      previous[1] === finish &&
      previous[2] === tint
    )
      return;
    const asset = override ?? p.options[index];
    const next = acquireMaterial(
      asset,
      4,
      ["floor", "wall"].includes(p.id),
      Boolean(node.group) ||
        (space &&
          asset.surfaces.includes("cabinet") &&
          p.name.startsWith("Cabinet")) ||
        p.id === "tower" ||
        p.id === "panels",
      p.id === "floor",
    );
    node.pending?.release();
    node.pending = next;
    next.ready
      .then((source) => {
        if (disposed || node.pending !== next) return;
        const mat = source.clone();
        mat.onBeforeCompile = source.onBeforeCompile;
        mat.customProgramCacheKey = source.customProgramCacheKey;
        mat.color.multiply(new T.Color(tint));
        finishResponse(mat, asset, finish);
        interior.refresh();
        node.meshes.forEach((mesh) => {
          mesh.material = mat;
        });
        node.mat?.dispose();
        node.active?.release();
        node.mat = mat;
        node.active = next;
        node.pending = null;
        draw();
      })
      .catch(() => {
        if (!disposed && node.pending === next)
          report("Could not load " + asset.label);
      });
  }
  function draw() {
    if (!disposed && !frame && !trace) frame = requestAnimationFrame(render);
  }
  function render(time) {
    frame = 0;
    if (trace) return;
    const camera = controls.object;
    if (transition) {
      camera.position.lerp(transition.eye, 0.14);
      controls.target.lerp(transition.target, 0.14);
      if (
        camera.position.distanceTo(transition.eye) +
          controls.target.distanceTo(transition.target) <
        0.003
      )
        transition = null;
      else draw();
    }
    if (mode === "Walk") walk.tick(time);
    else controls.update();
    const ceiling = kitchen.root.getObjectByName("Ceiling");
    if (ceiling) ceiling.visible = camera.position.y < 2.79;
    environment.cutaway(camera, mode === "Walk");
    if (!space) {
      const rail = nodes.get("railFront").group;
      if (rail)
        rail.visible = camera.position.z < 7.45 || camera.position.y > 3;
    }
    interior.render(
      camera,
      dragging ||
        !!transition ||
        time - lastCameraChange < 110 ||
        Boolean(frame),
    );
  }
  function view(next, parallel, snap = false) {
    perspective.fov =
      !space && ["Overview", "Elevation", "Eye level"].includes(next)
        ? T.MathUtils.clamp(
            (2 * Math.atan(18 / (29 * perspective.aspect)) * 180) / Math.PI,
            41,
            56,
          )
        : 52;
    perspective.updateProjectionMatrix();
    if (["Walk", "Dining", "Terrace"].includes(next)) {
      mode = "Walk";
      ortho = false;
      transition = null;
      controls.enabled = false;
      controls.object = perspective;
      walk.enter(next);
      return;
    }
    if (mode === "Walk") {
      walk.leave();
      controls.enabled = true;
      snap = true;
    }
    mode = next;
    ortho = parallel;
    const aspect = perspective.aspect;
    const camera = parallel || mode === "Plan" ? plan : perspective;
    const changed = camera !== controls.object;
    controls.object = camera;
    let { eye, target, span } = cameraPose(
      mode,
      aspect,
      selected,
      mode === "Focus" && selected ? bounds(selected) : null,
    );
    if (space && (mode !== "Focus" || selected === "floor")) {
      const { width, depth, height } = space.room;
      target.set(0, mode === "Plan" ? 0 : height * 0.36, 0);
      span = Math.max(depth * 1.25, (width * 1.3) / aspect, height * 1.4);
      eye.set(
        0,
        mode === "Plan" ? 18 : mode === "Eye level" ? 1.58 : height * 0.88,
        mode === "Plan"
          ? 0.001
          : mode === "Eye level"
            ? depth * 0.42
            : depth / 2 + Math.max(height * 1.1, (width * 0.64) / aspect),
      );
    }
    if (space && mode === "Elevation") eye.x = space.room.width * 0.34;
    if (!space && mode === "Plan") {
      target.set(1.45, 0, 2.7);
      eye.set(1.45, 14, 2.701);
      span = Math.max(10.5, 10 / aspect);
    }
    if (!space && mode === "Focus" && selected === "railFront") {
      eye.set(1.45, 1.58, 5.06);
      target.set(1.45, 0.8, 7.4);
    }
    plan.top = span / 2;
    plan.bottom = -span / 2;
    plan.left = (-span * aspect) / 2;
    plan.right = (span * aspect) / 2;
    plan.zoom = 1;
    plan.updateProjectionMatrix();
    transition = { eye, target };
    if (
      changed ||
      snap ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      camera.position.copy(eye);
      controls.target.copy(target);
      transition = null;
    }
    draw();
  }
  function resize() {
    trace?.();
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(
      presenting
        ? Math.min(2, Math.sqrt(4200000 / (w * h)))
        : Math.min(devicePixelRatio, 1.6, Math.sqrt(2100000 / (w * h))),
    );
    renderer.setSize(w, h);
    interior.resize(w, h, renderer.getPixelRatio());
    perspective.aspect = w / h;
    perspective.updateProjectionMatrix();
    if (mode === "Walk") draw();
    else view(mode, ortho, true);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const ray = new T.Raycaster();
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      controls.object,
    );
    return ray
      .intersectObjects(picks, false)
      .find(({ object }) => object.visible && object.parent.visible)?.object
      .userData;
  }
  let start;
  canvas.onpointerdown = (e) => {
    walk.start(e);
    start = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (presenting) return;
    if (walk.look(e)) {
      lastCameraChange = performance.now();
      return;
    }
    if (e.buttons) return;
    const { product: id, switchName } = hit(e) ?? {};
    canvas.title = switchName
      ? ""
      : (products.find((p) => p.id === id)?.name ?? "Drag to orbit");
    canvas.style.cursor = id || switchName ? "pointer" : "grab";
  };
  canvas.onclick = (e) => {
    if (
      presenting ||
      !start ||
      Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5
    )
      return;
    const { product: id, switchName } = hit(e) ?? {};
    if (switchName && appliances) {
      select(-1);
      outline.visible = false;
      appliances.toggle(switchName);
      interior.refresh();
      draw();
      return;
    }
    if (!id) outline.visible = false;
    select(id ? products.findIndex((p) => p.id === id) : -1);
    draw();
  };
  return {
    present(value) {
      presenting = value;
      canvas.title = "";
      canvas.style.cursor = "grab";
      outline.visible = false;
      resize();
    },
    update(items, index, light, maps, stage = "styled") {
      products.forEach((p, i) => assign(p, items[i], maps?.[p.id]));
      environment.setMode(stage);
      environment.light(light);
      accents.forEach((o) => (o.visible = stage === "styled"));
      for (const [id, node] of nodes)
        if (id.startsWith("rail"))
          node.group.visible = stage !== "original" || !space;
      const previous = selected;
      selected = products[index].id;
      kitchen.root.updateMatrixWorld(true);
      outline.box.copy(bounds(selected));
      if (presenting || stage === "original") outline.visible = false;
      else if (
        previous &&
        previous !== selected &&
        !["floor", "wall"].includes(selected)
      ) {
        clearTimeout(outlineTimer);
        outline.visible = true;
        const start = performance.now();
        function fade() {
          if (disposed) return;
          outline.material.opacity =
            0.55 * Math.max(0, 1 - (performance.now() - start - 320) / 420);
          outline.visible = outline.visible && outline.material.opacity > 0;
          draw();
          if (outline.visible) outlineTimer = setTimeout(fade, 32);
        }
        fade();
      }
      activeLight = light;
      setLights(light);
      interior.refresh();
      renderer.toneMappingExposure = [0.85, 0.98, 1.04, 0.95][light];
      sun.intensity = [3.3, 0.32, 0, 3.05][light];
      sun.position.set(-5, light === 3 ? 1.38 : 2.7, 2.35);
      sun.color.set(light === 3 ? 0xffb577 : 0xffedcf);
      scene.backgroundIntensity = [1.64, 1.2, 0.12, 0.82][light];
      ambient.intensity = [0.23, 0.64, 0.21, 0.36][light];
      scene.environmentIntensity = [0.72, 0.81, 0.32, 0.51][light];
      renderer.shadowMap.needsUpdate = true;
      draw();
    },
    view,
    move: walk.move,
    async photograph(signal, progress) {
      await Promise.all([
        ...staging,
        ...[...nodes.values()].map((node) => node.pending?.ready),
      ]);
      signal.throwIfAborted();
      if (
        disposed ||
        trace ||
        [...nodes.values()].some((n) => n.pending || !n.mat)
      )
        throw Error("Scene unavailable");
      const camera = controls.object.clone();
      camera.updateMatrixWorld();
      const encode = () =>
        new Promise((resolve, reject) =>
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(Error("Capture failed"))),
            "image/png",
          ),
        );
      if (progress) {
        if (!renderer.extensions.has("EXT_color_buffer_float"))
          throw Error("Unsupported GPU");
        const { startPhoto } =
          await import("@/lib/kitchen-rendering/path-tracing");
        signal.throwIfAborted();
        if (disposed) throw Error("Studio closed");
        return new Promise((resolve, reject) => {
          const size = renderer.getSize(new T.Vector2());
          const ratio = renderer.getPixelRatio();
          const scale = photoScale(
            size.x,
            size.y,
            renderer.capabilities.maxTextureSize,
          );
          let stop, timeout;
          function finish(error) {
            if (!trace) return;
            trace = null;
            clearTimeout(timeout);
            signal.removeEventListener("abort", cancel);
            stop?.();
            renderer.setDrawingBufferSize(size.x, size.y, ratio);
            if (error) reject(error);
            draw();
          }
          function cancel() {
            finish(Error("Cancelled"));
          }
          trace = cancel;
          signal.addEventListener("abort", cancel, { once: true });
          timeout = setTimeout(() => finish(Error("Timed out")), 600000);
          try {
            renderer.setDrawingBufferSize(size.x, size.y, scale);
            stop = startPhoto(
              renderer,
              camera,
              scene,
              space ? "photos" : "island",
              ["daylight", "studio", "warm", "sunset"][activeLight],
              (samples) => {
                progress(samples);
                if (samples === 64) {
                  resolve(encode());
                  finish();
                }
              },
              finish,
              space?.room,
              interior.hdr,
            );
          } catch (error) {
            finish(error);
          }
        });
      }
      signal.throwIfAborted();
      const size = renderer.getSize(new T.Vector2()),
        ratio = renderer.getPixelRatio();
      const visible = outline.visible;
      try {
        outline.visible = false;
        const scale = Math.min(
          3200 / Math.max(size.x, size.y),
          Math.sqrt(4200000 / (size.x * size.y)),
        );
        renderer.setDrawingBufferSize(size.x, size.y, scale);
        interior.resize(size.x, size.y, scale);
        interior.render(controls.object, false);
        return encode();
      } finally {
        outline.visible = visible;
        renderer.setDrawingBufferSize(size.x, size.y, ratio);
        interior.resize(size.x, size.y, ratio);
        draw();
      }
    },
    dispose() {
      disposed = true;
      trace?.();
      clearTimeout(outlineTimer);
      interior.dispose();
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      for (const node of nodes.values()) {
        node.active?.release();
        node.pending?.release();
        node.mat?.dispose();
        node.glass?.dispose();
        node.pulls.forEach(({ obj, bar }) => (obj.geometry = bar));
      }
      knob.dispose();
      lip.dispose();
      outline.dispose();
      sun.shadow.dispose();
      environment.dispose();
      veins?.dispose();
      appliances?.dispose();
      kitchen.dispose();

      if (scene.background?.isTexture) scene.background.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

// Keep the full camera crop, even when the designer works in a small window.
export function photoScale(width, height, maxSize) {
  return Math.min(
    Math.min(2560, maxSize) / Math.max(width, height),
    Math.sqrt(3200000 / (width * height)),
  );
}

export function cameraPose(mode, aspect, selected, selectedBounds) {
  const target = new T.Vector3(-0.15, 1.15, -0.45);
  let eye = new T.Vector3(0.1, 1.49, 4.48);
  if (mode === "Overview" || mode === "Elevation") {
    const angle = mode === "Overview" ? Math.min(1, aspect / 1.3) : 0;
    eye.set(0.15 + angle * 2.65, 1.27, 4.52);
    target.set(0.14 - angle * 0.47, 1.27, -0.4);
  }
  let span = Math.max(4.8, 6.7 / aspect);
  if (mode === "Plan") {
    target.set(0, 0, 0);
    eye.set(0, 8, 0.001);
  }
  if (mode === "Eye level") eye.set(-0.6, 1.55, 3.35);
  if (mode === "Focus" && selected) {
    const box = selectedBounds;
    box.getCenter(target);
    const size = box.getSize(new T.Vector3());
    span = Math.max(0.85, size.y * 1.5, (size.x * 1.32) / aspect);
    const back = selected.startsWith("island");
    if (selected === "floor" || selected === "wall") {
      target.set(0, 0.65, -0.6);
      eye.set(0, 2.55, 4);
      span = 6;
    } else
      eye
        .copy(target)
        .add(
          new T.Vector3(
            0.12,
            Math.min(0.85, span * 0.34),
            (back ? -1 : 1) * Math.min(back ? 1.35 : 8, span),
          ),
        );
  }
  return { eye, target, span };
}
