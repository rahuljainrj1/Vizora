import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const faceAxes = [[2, 1, -1, 1], [2, 1, 1, 1], [0, 2, 1, -1], [0, 2, 1, 1], [0, 1, 1, 1], [0, 1, -1, 1]];

function windowGlass() {
  return new T.MeshBasicMaterial({ color: new T.Color(2.45, 2.61, 2.82) });
}

function brushedSteelRoughness() {
  const pixels = new Uint8Array(512 * 4);
  for (let row = 0; row < 512; row++) {
    const grain = 172 + ((Math.imul(row, 73) ^ Math.imul(row, row + 17)) & 63);
    pixels.set([grain, grain, grain, 255], row * 4);
  }
  const map = new T.DataTexture(pixels, 1, 512);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// A local halo gives the exposed glazing a soft edge without a screen pass.
function windowHalo(width, height, spill) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { edge: { value: new T.Vector2(width, height) }, spill: { value: spill } },
    vertexShader: `
      varying vec2 paneUv;
      void main() {
        paneUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 edge;
      uniform float spill;
      varying vec2 paneUv;
      void main() {
        vec2 inset = abs(paneUv - 0.5) * (edge + 2.0 * spill) - edge * 0.5;
        float distanceToFrame = max(inset.x, inset.y);
        float glow = 1.0 - smoothstep(0.0, spill, abs(distanceToFrame));
        gl_FragColor = vec4(0.57, 0.68, 0.85, 0.13 * glow * glow);
      }
    `,
  });
}

// Box UVs describe their face in metres. Using room origins aligns adjoining slab pieces.
export function metricBox(width, height, depth, radius = 0, origin = [0, 0, 0]) {
  const geometry = radius
    ? new RoundedBoxGeometry(width, height, depth, 1, radius)
    : new T.BoxGeometry(width, height, depth);
  // RoundedBoxGeometry normalizes each axis by its planar length plus both
  // half-bevel arcs. Undo that normalization to keep both sections in metres.
  const bevel = geometry.parameters.radius ?? 0;
  const dimensions = [width, height, depth].map((size) => size + bevel * (Math.PI / 2 - 2));
  const uv = geometry.attributes.uv;
  for (const { start, count, materialIndex } of geometry.groups) {
    const [u, v, uSign, vSign] = faceAxes[materialIndex];
    const visited = new Set();
    for (let index = start; index < start + count; index++) {
      const vertex = geometry.index ? geometry.index.getX(index) : index;
      if (visited.has(vertex)) continue;
      visited.add(vertex);
      uv.setXY(vertex,
        (uv.getX(vertex) - 0.5) * dimensions[u] + origin[u] * uSign,
        (uv.getY(vertex) - 0.5) * dimensions[v] + origin[v] * vSign,
      );
    }
  }
  geometry.clearGroups();
  return geometry;
}

// Extrude one continuous slab so the sink cut-out does not introduce top seams.
function sinkCounterGeometry(left, right, back, front, sinkX, sinkZ, sinkWidth, sinkDepth) {
  const bevel = 0.002;
  function rectangle(path, x1, x2, z1, z2) {
    path.moveTo(x1, -z1);
    path.lineTo(x2, -z1);
    path.lineTo(x2, -z2);
    path.lineTo(x1, -z2);
    path.closePath();
    return path;
  }
  const outline = rectangle(new T.Shape(), left + bevel, right - bevel, back + bevel, front - bevel);
  outline.holes.push(rectangle(new T.Path(),
    sinkX - sinkWidth / 2 - bevel, sinkX + sinkWidth / 2 + bevel,
    sinkZ + sinkDepth / 2 + bevel, sinkZ - sinkDepth / 2 - bevel,
  ));
  const geometry = new T.ExtrudeGeometry(outline, {
    depth: 0.04 - 2 * bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0.887, 0);
  const { position, normal, uv } = geometry.attributes;
  // Use the same room-space projections as metricBox, including on the eased edge.
  for (let index = 0; index < position.count; index += 3) {
    const nx = normal.getX(index), ny = normal.getY(index), nz = normal.getZ(index);
    const axis = Math.abs(ny) >= Math.max(Math.abs(nx), Math.abs(nz)) ? (ny >= 0 ? 2 : 3)
      : Math.abs(nx) >= Math.abs(nz) ? (nx >= 0 ? 0 : 1)
      : nz >= 0 ? 4 : 5;
    const [u, v, uSign, vSign] = faceAxes[axis];
    for (let vertex = index; vertex < index + 3; vertex++) {
      uv.setXY(vertex, position.getComponent(vertex, u) * uSign, position.getComponent(vertex, v) * vSign);
    }
  }
  geometry.clearGroups();
  return geometry;
}

// Feathered contact strips also work in the direct-render path.
function createContactShadows() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 footprint;
      void main() {
        footprint = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 footprint;
      void main() {
        vec2 edge = min(footprint, 1.0 - footprint);
        float shadow = smoothstep(0.0, 0.22, edge.x) * smoothstep(0.0, 0.24, edge.y);
        gl_FragColor = vec4(vec3(0.0), 0.24 * shadow);
      }
    `,
  });

  function add(parent, [x, y, z], width, depth, angle) {
    const contact = new T.Mesh(new T.PlaneGeometry(width, depth), material);
    contact.rotation.x = angle;
    contact.position.set(x, y, z);
    parent.add(contact);
  }
  return {
    floor(parent, x, z, width, depth) {
      add(parent, [x, 0.001, z], width + 0.16, depth + 0.16, -Math.PI / 2);
    },
    wall(parent, x, y, z, width, height) {
      add(parent, [x, y, z], width, height, 0);
    },
    dispose() {
      material.dispose();
    },
  };
}

export function buildKitchen(layout) {
  const root = new T.Group();
  const contact = createContactShadows();
  const surfaces = { cabinet: [], worktop: [], backsplash: [], floor: [], wall: [] };
  const fallback = new T.MeshStandardMaterial({ color: 0xada59a, roughness: 0.82 });
  const painted = new T.MeshStandardMaterial({ color: 0xe8e1d3, roughness: 0.85 });
  const shadow = new T.MeshStandardMaterial({ color: 0x39332a, roughness: 0.89 });
  const hardware = new T.MeshStandardMaterial({ color: 0x252420, metalness: 0.7, roughness: 0.36 });
  const steel = new T.MeshStandardMaterial({ color: 0x999c9a, metalness: 0.76, roughness: 0.36 });
  const brushedRoughness = brushedSteelRoughness();
  const brushedSteel = new T.MeshPhysicalMaterial({
    color: 0x9b9d9f, metalness: 0.91, roughness: 0.39, roughnessMap: brushedRoughness, anisotropy: 0.62,
  });
  const brass = new T.MeshStandardMaterial({ color: 0xaa8050, metalness: 0.74, roughness: 0.31 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x222527, metalness: 0.24, roughness: 0.2, clearcoat: 0.42 });
  const markings = new T.MeshStandardMaterial({ color: 0x6e7271, roughness: 0.62 });
  const outside = windowGlass();
  const reveal = new T.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.7 });
  const emitter = new T.MeshStandardMaterial({ color: 0xffe7bd, emissive: 0xffbc72, emissiveIntensity: 0.25 });
  const materials = [fallback, painted, shadow, hardware, steel, brushedSteel, brass, glass, markings, outside, reveal, emitter];

  function mesh(parent, name, geometry, material, at, casts = true) {
    const surface = typeof material === "string" ? material : null;
    const object = new T.Mesh(geometry, surface ? fallback : material);
    object.name = name;
    object.position.set(...at);
    object.castShadow = casts;
    object.receiveShadow = true;
    parent.add(object);
    if (surface) surfaces[surface].push(object);
    return object;
  }

  function box(parent, name, at, size, material, radius = 0.002, casts = true, uvOrigin = at) {
    const eased = Math.min(radius, 0.003, ...size.map((extent) => extent / 4));
    return mesh(parent, name, metricBox(...size, eased, uvOrigin), material, at, casts);
  }

  function group(name, at, angle = 0) {
    const part = new T.Group();
    part.name = name;
    part.position.set(...at);
    part.rotation.y = angle;
    root.add(part);
    return part;
  }

  function pulls(parent, y, z) {
    box(parent, "Handle", [0, y, z], [0.163, 0.012, 0.016], brass, 0.003);
    for (const x of [-0.063, 0.063]) {
      box(parent, "Handle mount", [x, y, z - 0.011], [0.011, 0.011, 0.023], brass, 0.002);
    }
  }

  function door(parent, name, x, y, z, width, height, gripY) {
    box(parent, name, [x, y, z], [width, height, 0.022], "cabinet", 0.0024,
      true, [x + parent.position.x, y, z + parent.position.z]);
    if (gripY !== undefined) {
      const handle = new T.Group();
      handle.position.x = x;
      parent.add(handle);
      pulls(handle, gripY, z + 0.032);
    }
  }

  const frontGap = 0.0025;

  function base(name, x, z, width, kind = "drawers", angle = 0, depth = 0.61) {
    const part = group(name, [x, 0, z], angle);
    box(part, "Recessed kickboard", [0, 0.052, -0.025], [width, 0.104, depth - 0.10], shadow, 0.002);
    contact.floor(part, 0, -0.025, width, depth - 0.10);
    const carcassHeight = kind === "sink" ? 0.63 : 0.78;
    box(part, "Cabinet carcass", [0, 0.104 + carcassHeight / 2, -0.014],
      [width - 0.004, carcassHeight, depth - 0.032], "cabinet", 0.001);
    const face = depth / 2 - 0.005;
    if (kind === "oven") {
      box(part, "Oven trim", [0, 0.489, face], [width - 0.012, 0.758, 0.032], hardware, 0.005);
      box(part, "Oven glass", [0, 0.474, face + 0.022], [width - 0.062, 0.48, 0.013], glass, 0.006);
      box(part, "Oven handle", [0, 0.727, face + 0.042], [width - 0.11, 0.024, 0.033], steel, 0.007);
      for (const offset of [-0.20, 0.20]) {
        const dial = mesh(part, "Oven dial", new T.CylinderGeometry(0.024, 0.024, 0.017, 24), steel, [offset, 0.815, face + 0.027]);
        dial.rotation.x = Math.PI / 2;
      }
      box(part, "Oven display", [0, 0.815, face + 0.018], [0.15, 0.033, 0.005], glass);
    } else if (kind === "door" || kind === "sink") {
      door(part, "Base cabinet door", 0, 0.496, face, width - frontGap, 0.772, 0.797);
    } else {
      for (const [name, bottom, top] of [["Bottom", 0.108, 0.382], ["Middle", 0.382, 0.680], ["Top", 0.680, 0.880]]) {
        const y = (bottom + top) / 2;
        const height = top - bottom - frontGap;
        door(part, `${name} drawer front`, 0, y, face, width - frontGap, height, y + height * 0.27);
      }
    }
    return part;
  }

  function upper(x, width) {
    const part = group("Wall cabinet", [x, 0, -1.95]);
    box(part, "Upper carcass", [0, 1.984, 0.142], [width - 0.003, 0.86, 0.324], "cabinet", 0.002);
    door(part, "Upper cabinet door", 0, 1.984, 0.311, width - frontGap, 0.86 - frontGap, 1.643);
    box(part, "Under-cabinet LED diffuser", [0, 1.551, 0.21], [width - 0.09, 0.005, 0.015], emitter);
  }

  box(root, "Foundation floor", [0, -0.068, 0.65], [7.4, 0.136, 6.1], "floor", 0, false);
  box(root, "Rear plaster wall", [0.4, 1.405, -2.15], [7.4, 2.81, 0.16], "wall", 0, false);
  box(root, "Ceiling", [0.4, 2.86, 2.39], [7.4, 0.12, 9.14], painted, 0, false);

  // Left wall has a real opening, framed by four plaster sections.
  const wallX = -3.22;
  const windowZ = -0.44;
  const windowBottom = 0.97;
  const windowTop = 2.39;
  const windowWidth = 1.86;
  const wallStart = -2.07;
  const wallEnd = 3.70;
  const windowStart = windowZ - windowWidth / 2;
  const windowEnd = windowZ + windowWidth / 2;
  const windowSurround = [];
  windowSurround.push(box(root, "Window wall below sill", [wallX, windowBottom / 2, windowZ], [0.16, windowBottom, windowWidth], "wall", 0, false));
  windowSurround.push(box(root, "Window wall header", [wallX, (2.81 + windowTop) / 2, windowZ], [0.16, 2.81 - windowTop, windowWidth], "wall", 0, false));
  for (const [start, end] of [[wallStart, windowStart], [windowEnd, wallEnd]]) {
    windowSurround.push(box(root, "Window wall return", [wallX, 1.405, (start + end) / 2], [0.16, 2.81, end - start], "wall", 0, false));
  }
  const midY = (windowTop + windowBottom) / 2;
  const openingHeight = windowTop - windowBottom;
  const exterior = mesh(root, "Exposed window glazing", new T.PlaneGeometry(windowWidth + 0.025, openingHeight + 0.025), outside,
    [wallX - 0.081, midY, windowZ], false);
  exterior.rotation.y = Math.PI / 2;
  exterior.receiveShadow = false;
  const spill = 0.075;
  const halo = windowHalo(windowWidth, openingHeight, spill);
  materials.push(halo);
  const bloom = mesh(root, "Window highlight spill", new T.PlaneGeometry(windowWidth + 2 * spill, openingHeight + 2 * spill),
    halo, [wallX + 0.081, midY, windowZ], false);
  bloom.rotation.y = Math.PI / 2;
  bloom.receiveShadow = false;
  bloom.renderOrder = 2;
  for (const z of [windowStart, windowZ, windowEnd]) {
    box(root, "Window mullion", [wallX - 0.047, midY, z], [0.058, openingHeight, 0.044], hardware, 0.002);
  }
  for (const y of [windowBottom, windowTop]) {
    box(root, "Window rail", [wallX - 0.047, y, windowZ], [0.058, 0.043, windowWidth], hardware, 0.002);
  }
  for (const z of [windowStart + 0.006, windowEnd - 0.006]) {
    box(root, "Plaster window jamb", [wallX + 0.032, midY, z], [0.094, openingHeight, 0.012], reveal);
  }
  box(root, "Plaster window head", [wallX + 0.032, windowTop - 0.006, windowZ],
    [0.094, 0.012, windowWidth], reveal);
  box(root, "Window sill", [wallX + 0.054, windowBottom - 0.023, windowZ], [0.27, 0.04, windowWidth + 0.085], reveal, 0.003);
  box(root, "Skirting", [wallX + 0.093, 0.064, 0.81], [0.035, 0.128, 5.72], painted, 0.003);
  box(root, "Rear skirting", [0, 0.064, -2.055], [6.46, 0.128, 0.035], painted, 0.003);
  contact.floor(root, wallX, 0.81, 0.16, 5.72);
  contact.floor(root, 0, -2.065, 6.46, 0.16);

  // Main bank starts at the return wall and ends at the refrigerator enclosure.
  const start = -3.12;
  const end = 1.82;
  const back = -2.057;
  const front = -1.385;
  const z = -1.744;
  const sinkX = -1.91;
  const sinkZ = -1.73;
  const sinkW = 0.56;
  const sinkD = 0.39;

  for (const [x, width, kind] of [
    [-2.82, 0.6, "door"], [-2.18, 0.68, "sink"], [-1.51, 0.66, "sink"],
    [-0.86, 0.64, "drawers"], [-0.17, 0.74, "drawers"],
    [0.58, 0.76, "oven"], [1.38, 0.84, "drawers"],
  ]) {
    base("Main base cabinet", x, z, width, kind);
  }
  function slab(name, x1, x2, z1, z2, radius = 0.003) {
    box(root, name, [(x1 + x2) / 2, 0.905, (z1 + z2) / 2], [x2 - x1, 0.04, z2 - z1], "worktop", radius);
  }
  mesh(root, "Main countertop", sinkCounterGeometry(start, end, back, front + 0.008, sinkX, sinkZ, sinkW, sinkD),
    "worktop", [0, 0, 0]);
  box(root, "Rear backsplash", [(start + end) / 2, 1.245, -2.054], [end - start, 0.64, 0.022], "backsplash", 0, false);
  box(root, "Hob backsplash extension", [0.58, 1.63, -2.054], [0.84, 0.13, 0.022], "backsplash", 0, false);

  box(root, "Sink bowl bottom", [sinkX, 0.767, sinkZ], [sinkW - 0.02, 0.018, sinkD - 0.02], shadow, 0.007);
  function sinkRim(label, y, w, d, thickness, height) {
    for (const sign of [-1, 1]) {
      box(root, label, [sinkX + sign * (w - thickness) / 2, y, sinkZ], [thickness, height, d], steel, 0.002);
      box(root, label, [sinkX, y, sinkZ + sign * (d - thickness) / 2], [w - 2 * thickness, height, thickness], steel, 0.002);
    }
  }
  sinkRim("Sink inner lip", 0.848, sinkW, sinkD, 0.015, 0.16);
  sinkRim("Inset sink rim", 0.928, sinkW + 0.035, sinkD + 0.032, 0.023, 0.008);
  mesh(root, "Sink drain", new T.CylinderGeometry(0.035, 0.035, 0.008, 24), steel, [sinkX - 0.13, 0.78, sinkZ]);
  const tapZ = -1.991;
  mesh(root, "Tap base", new T.CylinderGeometry(0.034, 0.037, 0.017, 24), steel, [sinkX, 0.935, tapZ]);
  const tap = new T.CatmullRomCurve3([
    [sinkX, 0.938, tapZ], [sinkX, 1.166, tapZ], [sinkX, 1.251, tapZ + 0.07],
    [sinkX, 1.243, tapZ + 0.163], [sinkX, 1.186, tapZ + 0.202],
  ].map((point) => new T.Vector3(...point)));
  mesh(root, "Gooseneck faucet", new T.TubeGeometry(tap, 28, 0.014, 10), steel, [0, 0, 0]);
  box(root, "Mixer lever", [sinkX + 0.045, 0.968, tapZ], [0.066, 0.011, 0.016], steel, 0.004);

  box(root, "Induction glass", [0.58, 0.931, -1.72], [0.665, 0.013, 0.501], glass, 0.008);
  for (const [x, y, radius] of [[0.41, -1.83, 0.078], [0.74, -1.83, 0.093], [0.41, -1.60, 0.091], [0.74, -1.60, 0.067]]) {
    const ring = mesh(root, "Hob ring", new T.RingGeometry(radius, radius + 0.002, 32), markings, [x, 0.938, y], false);
    ring.rotation.x = -Math.PI / 2;
  }

  for (const [x, width] of [[-2.75, 0.73], [-2.02, 0.73], [-1.29, 0.73], [-0.56, 0.73], [1.42, 0.8]]) upper(x, width);
  // The strips sit on the receiver below the cabinet undersides.
  contact.wall(root, -1.655, 1.574, -2.041, 2.96, 0.21);
  contact.wall(root, 1.42, 1.574, -2.041, 0.84, 0.21);
  box(root, "Extractor chimney", [0.58, 2.096, -1.88], [0.38, 0.632, 0.30], steel, 0.005);
  box(root, "Extractor canopy", [0.58, 1.743, -1.815], [0.82, 0.087, 0.44], steel, 0.005);
  box(root, "Extractor filter", [0.58, 1.697, -1.809], [0.53, 0.006, 0.29], hardware);

  box(root, "Refrigerator cabinet side", [1.835, 1.225, -1.717], [0.036, 2.45, 0.685], "cabinet", 0.002);
  box(root, "Refrigerator cabinet side", [2.738, 1.225, -1.717], [0.045, 2.45, 0.685], "cabinet", 0.002);
  box(root, "Refrigerator overhead panel", [2.286, 2.315, -1.71], [0.87, 0.267, 0.66], "cabinet", 0.003);
  box(root, "Refrigerator housing", [2.288, 1.114, -1.774], [0.856, 2.1, 0.61], hardware, 0.014);
  box(root, "Refrigerator upper door", [2.288, 1.479, -1.453], [0.846, 1.352, 0.076], brushedSteel, 0.012);
  box(root, "Refrigerator freezer door", [2.288, 0.425, -1.453], [0.846, 0.725, 0.076], brushedSteel, 0.012);
  box(root, "Refrigerator pull", [1.944, 1.374, -1.399], [0.021, 0.43, 0.033], hardware, 0.008);
  box(root, "Freezer pull", [2.288, 0.703, -1.399], [0.59, 0.018, 0.031], hardware, 0.007);

  if (layout === "corner") {
    for (const runZ of [-1.043, -0.397]) base("Return cabinet", -2.815, runZ, 0.646, "drawers", Math.PI / 2);
    slab("Return counter", -3.12, -2.475, front + 0.009, -0.054);
    box(root, "Return backsplash", [-3.126, 0.946, -0.72], [0.022, 0.045, 1.33], "backsplash");
  }
  if (layout === "island") {
    for (const x of [-0.49, 0.21, 0.91]) base("Island cabinet", x, 0.62, 0.70, "drawers", Math.PI, 0.86);
    for (const x of [-0.49, 0.21, 0.91]) {
      box(root, "Island rear panel", [x, 0.488, 1.053], [0.70 - frontGap, 0.8, 0.026], "cabinet", 0.002);
    }
    for (const x of [-0.851, 1.271]) {
      box(root, "Island end panel", [x, 0.487, 0.628], [0.024, 0.798, 0.887], "cabinet", 0.003);
    }
    slab("Island countertop", -0.90, 1.32, 0.153, 1.235);
    for (const x of [-0.39, 0.81]) {
      mesh(root, "Pendant ceiling plate", new T.CylinderGeometry(0.063, 0.063, 0.026, 24), hardware, [x, 2.785, 0.61], false);
      mesh(root, "Pendant drop", new T.CylinderGeometry(0.005, 0.005, 0.42, 12), hardware, [x, 2.569, 0.61], false);
      mesh(root, "Pendant shade", new T.CylinderGeometry(0.073, 0.173, 0.15, 32, 1, true), brass, [x, 2.289, 0.61], false);
      mesh(root, "Pendant diffuser", new T.CylinderGeometry(0.157, 0.157, 0.012, 32), emitter, [x, 2.221, 0.61], false);
    }
  }

  return {
    root, surfaces, fallback, emitter, windowSurround,
    dispose() {
      root.traverse((object) => object.geometry?.dispose());
      contact.dispose();
      brushedRoughness.dispose();
      materials.forEach((material) => material.dispose());
      root.removeFromParent();
    },
  };
}

/** @param {import("./photo-layout").PhotoRoom} room */
export function buildPhotoKitchen(room) {
  const root = new T.Group();
  const contact = createContactShadows();
  const surfaces = { cabinet: [], worktop: [], backsplash: [], floor: [], wall: [] };
  const fallback = new T.MeshStandardMaterial({ color: 0xada59a, roughness: 0.82 });
  const appliance = new T.MeshStandardMaterial({ color: 0x464d52, metalness: 0.65, roughness: 0.35 });
  const fixture = new T.MeshStandardMaterial({ color: 0x969c9d, metalness: 0.75, roughness: 0.25 });
  const glazing = windowGlass();
  const frame = new T.MeshStandardMaterial({ color: 0x3d3b37, metalness: 0.45, roughness: 0.4 });
  const trimMaterial = new T.MeshStandardMaterial({ color: 0xe8e1d3, roughness: 0.85 });
  const emitter = new T.MeshStandardMaterial();

  function add(name, size, center, surface, material = fallback, radius = 0) {
    const mesh = new T.Mesh(metricBox(...size, radius, center), material);
    mesh.name = name;
    mesh.position.set(...center);
    mesh.receiveShadow = material !== glazing;
    mesh.castShadow = surface !== "floor" && material !== glazing;
    root.add(mesh);
    if (surface) surfaces[surface].push(mesh);
  }

  add("Room floor", [room.width, 0.12, room.depth], [0, -0.06, 0], "floor");
  for (const { kind, x, y, z, width, height, depth } of room.parts) {
    const size = [width, height, depth];
    const center = [x, y + height / 2, z];
    const surface = Object.hasOwn(surfaces, kind) ? kind : null;
    const material = { appliance, fixture, window: glazing }[kind];
    const eased = kind === "cabinet" || kind === "appliance" || kind === "worktop" || kind === "fixture";
    const radius = eased ? Math.min(0.0025, width / 4, height / 4, depth / 4) : 0;
    add(kind, size, center, surface, material, radius);
    if (kind === "cabinet" && y <= 0.005) contact.floor(root, x, z, width, depth);
    if (kind === "wall" && y <= 0.005) {
      const trimHeight = Math.min(0.10, height / 4);
      const trimDepth = 0.018;
      const returns = width < depth;
      const face = (returns ? width : depth) / 2 + trimDepth / 2;
      const trim = returns ? [trimDepth, trimHeight, depth] : [width, trimHeight, trimDepth];
      add("Room skirting", trim,
        [returns ? x - Math.sign(x) * face : x, y + trimHeight / 2, returns ? z : z - Math.sign(z) * face],
        null, trimMaterial, 0.002);
    }
    if (kind !== "window") continue;

    const facesFront = width >= depth;
    const span = facesFront ? width : depth;
    const thickness = Math.min(0.04, span / 5, height / 5);
    const frameDepth = Math.max(thickness, (facesFront ? depth : width) + 0.01);
    for (const railY of [y + thickness / 2, y + height - thickness / 2]) {
      add("Window rail", facesFront ? [span, thickness, frameDepth] : [frameDepth, thickness, span],
        [x, railY, z], null, frame);
    }
    for (const offset of [-(span - thickness) / 2, (span - thickness) / 2]) {
      add("Window jamb", facesFront ? [thickness, height - 2 * thickness, frameDepth] : [frameDepth, height - 2 * thickness, thickness],
        facesFront ? [x + offset, center[1], z] : [x, center[1], z + offset], null, frame);
    }
  }

  return {
    root, surfaces, fallback, emitter, windowSurround: [],
    dispose() {
      root.traverse((object) => object.geometry?.dispose());
      contact.dispose();
      for (const material of [fallback, appliance, fixture, glazing, frame, trimMaterial, emitter]) material.dispose();
      root.removeFromParent();
    },
  };
}
