import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { buildKitchen } from "@/lib/kitchen-rendering/geometry";
import { acquireMaterial } from "@/lib/kitchen-rendering/surface-materials";
import { products, dimensions } from "./catalog";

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

export function mount(host, select, report) {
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
  const kitchen = buildKitchen("island");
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
  const spots = [-2.1, 1.2].map((x) => {
    const light = new T.SpotLight(0xffdbad, 4, 5, 1, 0.8);
    light.position.set(x, 2.73, -0.65);
    light.target.position.set(x, 1, -1.8);
    scene.add(light, light.target);
    return light;
  });
  let disposed = false,
    frame = 0,
    transition,
    selected,
    mode = "Overview",
    ortho = false;
  new HDRLoader().load(
    "/environments/poly_haven_studio_1k.hdr",
    (texture) => {
      if (disposed) return texture.dispose();
      texture.mapping = T.EquirectangularReflectionMapping;
      scene.environment = texture;
      draw();
    },
    undefined,
    () => report("Studio reflections unavailable"),
  );
  const perspective = new T.PerspectiveCamera(52, 1, 0.025, 70);
  const plan = new T.OrthographicCamera(-4, 4, 4, -4, 0.01, 80);
  const controls = new OrbitControls(perspective, canvas);
  controls.enableDamping = true;
  controls.minDistance = 0.35;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minZoom = 0.4;
  controls.maxZoom = 12;
  controls.addEventListener("change", draw);
  controls.addEventListener("start", () => {
    transition = null;
  });
  const knob = new T.SphereGeometry(0.018, 20, 14);
  const lip = new T.BoxGeometry(0.21, 0.008, 0.035);
  const { nodes, picks } = bindProducts(kitchen);
  const outline = new T.Box3Helper(new T.Box3(), 0xc8995e);
  outline.material.transparent = true;
  outline.material.opacity = 0.68;
  outline.visible = false;
  scene.add(outline);
  function bounds(id) {
    const box = new T.Box3();
    for (const mesh of nodes.get(id).meshes) box.expandByObject(mesh);
    return box;
  }
  function assign(p, c) {
    const node = nodes.get(p.id);
    if (node.choice === c) return;
    const [index, finish, tint, handle] = c;
    const previous = node.choice;
    node.choice = c;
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
      previous &&
      previous[0] === index &&
      previous[1] === finish &&
      previous[2] === tint
    )
      return;
    const asset = p.options[index];
    const next = acquireMaterial(
      asset,
      4,
      ["floor", "wall"].includes(p.id),
      Boolean(node.group) || p.id === "tower" || p.id === "panels",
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
        mat.roughness = [0.95, 0.58, 0.16, 0.88, 0.08, 0.45][finish];
        if (mat.isMeshPhysicalMaterial)
          mat.clearcoat = finish === 4 ? 0.65 : finish === 2 ? 0.4 : 0;
        if (finish === 3) mat.normalScale.multiplyScalar(3);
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
    if (!disposed && !frame) frame = requestAnimationFrame(render);
  }
  function render() {
    frame = 0;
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
    controls.update();
    const ceiling = kitchen.root.getObjectByName("Ceiling");
    ceiling.visible = camera.position.y < 2.79;
    renderer.render(scene, camera);
  }
  function view(next, parallel, snap = false) {
    mode = next;
    ortho = parallel;
    const aspect = perspective.aspect;
    const camera = parallel || mode === "Plan" ? plan : perspective;
    const changed = camera !== controls.object;
    controls.object = camera;
    const { eye, target, span } = cameraPose(
      mode,
      aspect,
      selected,
      mode === "Focus" && selected ? bounds(selected) : null,
    );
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
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(2100000 / (w * h))),
    );
    renderer.setSize(w, h);
    perspective.aspect = w / h;
    perspective.updateProjectionMatrix();
    view(mode, ortho, true);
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
    return ray.intersectObjects(picks, false)[0]?.object.userData.product;
  }
  let start;
  canvas.onpointerdown = (e) => {
    start = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (e.buttons) return;
    const id = hit(e);
    canvas.title = products.find((p) => p.id === id)?.name ?? "Drag to orbit";
    canvas.style.cursor = id ? "pointer" : "grab";
  };
  canvas.onclick = (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
      return;
    const id = hit(e);
    if (id) select(products.findIndex((p) => p.id === id));
  };
  return {
    update(items, index, light) {
      products.forEach((p, i) => assign(p, items[i]));
      selected = products[index].id;
      kitchen.root.updateMatrixWorld(true);
      outline.box.copy(bounds(selected));
      outline.visible = !["floor", "wall"].includes(selected);
      sun.intensity = [2.1, 0.25, 0][light];
      ambient.intensity = [1, 1.2, 0.35][light];
      scene.environmentIntensity = [0.65, 0.95, 0.26][light];
      spots.forEach((s) => (s.intensity = [3, 5, 11][light]));
      renderer.shadowMap.needsUpdate = true;
      draw();
    },
    view,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      for (const node of nodes.values()) {
        node.active?.release();
        node.pending?.release();
        node.mat?.dispose();
        node.pulls.forEach(({ obj, bar }) => (obj.geometry = bar));
      }
      knob.dispose();
      lip.dispose();
      outline.dispose();
      sun.shadow.dispose();
      kitchen.dispose();
      scene.environment?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function cameraPose(mode, aspect, selected, selectedBounds) {
  const target = new T.Vector3(-0.15, 1.15, -0.45);
  let eye = new T.Vector3(-1.1, 1.74, Math.max(4.7, 6.4 / aspect - 0.45));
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
