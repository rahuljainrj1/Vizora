import { footprint } from "./footprint";
import { assembleRail } from "./railings.js";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const faceAxes = [[2, 1, -1, 1], [2, 1, 1, 1], [0, 2, 1, -1], [0, 2, 1, 1], [0, 1, 1, 1], [0, 1, -1, 1]];

function windowGlass() {
  return new T.MeshBasicMaterial({ color: new T.Color(2.45, 2.61, 2.82) });
}

// A softly focused exterior gives the glass a daylight view without a second scene.
function gardenBackdrop() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const sky = context.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, "#eaf2f5");
  sky.addColorStop(0.72, "#f5f3dc");
  sky.addColorStop(1, "#d6ddad");
  context.fillStyle = sky;
  context.fillRect(0, 0, 512, 384);
  let seed = 723;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function branch(x, y, angle, length, depth) {
    const tipX = x + Math.cos(angle) * length;
    const tipY = y + Math.sin(angle) * length;
    context.strokeStyle = "#9a967a";
    context.lineWidth = depth * 1.15;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(tipX, tipY);
    context.stroke();
    if (depth > 1) {
      branch(tipX, tipY, angle - 0.67, length * 0.70, depth - 1);
      branch(tipX, tipY, angle + 0.53, length * 0.74, depth - 1);
    } else {
      for (let leaf = 0; leaf < 9; leaf++) {
        context.fillStyle = random() > 0.5 ? "#bec79877" : "#d0d5a577";
        context.beginPath();
        context.ellipse(tipX + (random() - 0.5) * 46, tipY + (random() - 0.5) * 31,
          4 + random() * 7, 3 + random() * 5, random(), 0, Math.PI * 2);
        context.fill();
      }
    }
  }
  // Soft clusters behind the foreground branches break up the horizon.
  context.filter = "blur(5px)";
  for (let i = 0; i < 540; i++) {
    const x = random() * 512;
    const y = 142 + Math.sin(x / 56) * 48 + random() * 275;
    context.fillStyle = ["#71894a66", "#b9c88388", "#f7efbb77", "#51653655"][i % 4];
    context.beginPath();
    context.arc(x, y, 3 + random() * 23, 0, 2 * Math.PI);
    context.fill();
  }
  context.filter = "blur(3px)";
  branch(100, 439, -1.38, 168, 5);
  branch(270, 440, -1.89, 164, 5);
  branch(454, 420, -1.78, 141, 5);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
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
function addVeneerUv(geometry, panel) {
  const base = geometry.attributes.uv;
  const veneer = base.clone();
  const crossVeneer = base.clone();
  // Irrational steps keep neighboring panels from sampling the same band.
  const uOffset = ((panel + 1) * 0.61803398875 % 1) * 2.6;
  const vOffset = ((panel + 1) * 0.75487766625 % 1) * 2.6;
  const angle = (((panel + 1) * 0.41421356237 % 1) - 0.5) * 0.055;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (let vertex = 0; vertex < base.count; vertex++) {
    const u = base.getX(vertex), v = base.getY(vertex);
    const across = u * cos - v * sin + uOffset;
    const up = u * sin + v * cos + vOffset;
    veneer.setXY(vertex, across, up);
    // A cross-grain source needs its U direction mapped to the panel's
    // vertical axis. Turn the metre-space basis before applying map repeats.
    crossVeneer.setXY(vertex, up, -across);
  }
  geometry.setAttribute("uv1", veneer);
  geometry.setAttribute("uv2", crossVeneer);
}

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
function sinkCounterGeometry(left, right, back, front, sinkX, sinkZ, sinkWidth, sinkDepth, returnRun, hob) {
  const bevel = 0.002;
  function rectangle(path, x1, x2, z1, z2) {
    path.moveTo(x1, -z1);
    path.lineTo(x2, -z1);
    path.lineTo(x2, -z2);
    path.lineTo(x1, -z2);
    path.closePath();
    return path;
  }
  const outline = new T.Shape();
  if (returnRun) {
    outline.moveTo(left + bevel, -(back + bevel));
    outline.lineTo(right - bevel, -(back + bevel));
    outline.lineTo(right - bevel, -(returnRun.end - bevel));
    outline.lineTo(returnRun.inside + bevel, -(returnRun.end - bevel));
    outline.lineTo(returnRun.inside + bevel, -(front - bevel));
    outline.lineTo(left + bevel, -(front - bevel));
    outline.closePath();
  } else {
    rectangle(outline, left + bevel, right - bevel, back + bevel, front - bevel);
  }
  if (hob) outline.holes.push(rectangle(new T.Path(),
    hob.x - 0.274 - bevel, hob.x + 0.274 + bevel,
    hob.z + 0.194 + bevel, hob.z - 0.194 - bevel,
  ));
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
  geometry.userData.counterOutline = outline;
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

function addVase(root, materials, x, y, z, scale = 1) {
  const stoneware = new T.MeshStandardMaterial({ color: 0x49433b, roughness: 0.54 });
  const olive = new T.MeshStandardMaterial({ color: 0x617046, roughness: 0.74 });
  materials.push(stoneware, olive);
  const arrangement = new T.Group();
  arrangement.position.set(x,y,z);
  arrangement.scale.setScalar(scale);
  root.add(arrangement);
  const profile = [
    [0,0],[0.065,0],[0.076,0.01],[0.099,0.084],[0.1,0.122],[0.094,0.16],
    [0.053,0.22],[0.042,0.25],[0.042,0.29],[0.035,0.29],[0.035,0.21],[0,0.18],
  ];
  const body = new T.Mesh(new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)),48),stoneware);
  body.name = "Stoneware vase";
  body.castShadow = body.receiveShadow = true;
  const sprigs = new T.Group();
  sprigs.name = "Olive sprigs";
  sprigs.position.y = 0.27;
  arrangement.add(body, sprigs);
  const leaf = new T.PlaneGeometry(2,2,6,12);
  const vertices = leaf.attributes.position;
  for (let i=0; i<vertices.count; i++) {
    const x=vertices.getX(i), y=vertices.getY(i);
    const taper=0.02+Math.pow(1-y*y,0.78);
    vertices.setXYZ(i, x*taper,y, 0.9*Math.abs(x)*taper-1.8*y*y+x*y);
  }
  leaf.computeVertexNormals();
  olive.side = T.DoubleSide;
  const leaves = new T.InstancedMesh(leaf, olive, 56);
  const pose = new T.Object3D();
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    const end = new T.Vector3(Math.cos(angle)*0.24, 0.16 + (i%3)*0.095, Math.sin(angle)*0.125);
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(), new T.Vector3(end.x*0.27, end.y*0.76, 0), end);
    const twig = new T.Mesh(new T.TubeGeometry(curve, 8, 0.0016, 4), stoneware);
    twig.castShadow = true;
    sprigs.add(twig);
    for (let j = 0; j < 8; j++) {
      const tilt = angle + j * 2.4;
      const axis = new T.Vector3(Math.cos(tilt), 0.45 + 0.5*Math.sin(j), Math.sin(tilt)).normalize();
      pose.position.copy(curve.getPoint(0.24+j*0.108)).addScaledVector(axis, 0.036);
      pose.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), axis);
      pose.scale.set(0.012,0.043+0.006*Math.sin(i+j),0.005);
      pose.updateMatrix();
      leaves.setMatrixAt(i*8+j, pose.matrix);
      leaves.setColorAt(i*8+j, new T.Color().setScalar(0.62 + (j%4)*0.23));
    }
  }
  leaves.castShadow = leaves.receiveShadow = true;
  sprigs.add(leaves);
}

export function buildKitchen(layout, system = "CBP-01", spare = "", courtyard = false) {
  const root = new T.Group();
  const gallery = layout === "gallery";
  const reference = layout === "corner" || gallery;
  const contact = createContactShadows();
  const surfaces = { cabinet: [], worktop: [], backsplash: [], floor: [], wall: [] };
  const fallback = new T.MeshStandardMaterial({ color: 0xada59a, roughness: 0.82 });
  const ceilingPaint = new T.MeshStandardMaterial({ color: 0xf9f8f5, roughness: 0.97 });
  const painted = new T.MeshStandardMaterial({ color: 0xe8e1d3, roughness: 0.85 });
  const shadow = new T.MeshStandardMaterial({ color: 0x39332a, roughness: 0.89 });
  const hardware = new T.MeshStandardMaterial({ color: 0x252420, metalness: 0.7, roughness: 0.36 });
  const steel = new T.MeshStandardMaterial({ color: 0xa6a7a4, metalness: 0.88, roughness: 0.22 });
  const brushedRoughness = brushedSteelRoughness();
  const brushedSteel = new T.MeshPhysicalMaterial({
    color: 0x9b9d9f, metalness: 0.91, roughness: 0.39, roughnessMap: brushedRoughness, anisotropy: 0.62,
  });
  const brass = new T.MeshStandardMaterial({ color: 0xc28c51, metalness: 0.9, roughness: 0.23 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x101317, metalness: 0.38, roughness: 0.115, clearcoat: 0.85, clearcoatRoughness: 0.07, envMapIntensity: 1.6 });
  const markings = new T.MeshStandardMaterial({ color: 0x6e7271, roughness: 0.62 });
  // A dark enamel border around the smoked inner glazing, with a soft
  // gradient behind the racks. Keep the outer coat reflective across both.
  const ovenGlass = glass.clone();
  ovenGlass.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 pane;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\npane = position;"
    );
    shader.fragmentShader = "varying vec3 pane;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", `
        #include <color_fragment>
        vec2 edge = smoothstep(vec2(0.204,0.156), vec2(0.214,0.166), abs(pane.xy));
        float interior = (1.0-edge.x)*(1.0-edge.y);
        diffuseColor.rgb *= mix(0.18, 1.6 + 5.0 * pane.y, interior);
      `
    );
  };
  const garden = courtyard ? null : gardenBackdrop();
  const outside = windowGlass();
  if (garden) {
    outside.map = garden;
    outside.color.setRGB(1.82, 1.95, 2.03);
  }
  const reveal = new T.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.7 });
  const emitter = new T.MeshStandardMaterial({ color: 0xffe7bd, emissive: 0xffbc72, emissiveIntensity: 0.25 });
  const materials = [fallback, ceilingPaint, painted, shadow, hardware, steel, brushedSteel, brass, glass, ovenGlass, markings, outside, reveal, emitter];

  function mesh(parent, name, geometry, material, at, casts = true) {
    const surface = typeof material === "string" ? material : null;
    const object = new T.Mesh(geometry, surface ? fallback : material);
    object.name = name;
    object.position.set(...at);
    object.castShadow = casts;
    object.receiveShadow = true;
    parent.add(object);
    if (surface === "cabinet") addVeneerUv(geometry, surfaces.cabinet.length);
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
    // The dark reveal behind each face keeps the joint legible at oblique angles.
    box(parent, "Recessed reveal", [x, y, z - 0.009], [width + 0.004, height + 0.004, 0.004], shadow, 0, false);
    box(parent, name, [x, y, z], [width, height, 0.022], "cabinet", 0.0024,
      true, [x + parent.position.x, y, z + parent.position.z]);
    if (reference && gripY === undefined) {
      const high = y > 1.5;
      const lip = y + (high ? -1 : 1)*(height/2-0.01);
      box(parent,"Folded edge pull",[x,lip,z+0.022],[0.135,0.005,0.027],brass);
      box(parent,"Pull return",[x,lip+(high ? 0.004 : -0.004),z+0.034],[0.135,0.01,0.003],brass);
    }
    if (gripY !== undefined) {
      const handle = new T.Group();
      handle.position.x = x;
      parent.add(handle);
      pulls(handle, gripY, z + 0.032);
    }
  }

  const frontGap = 0.0045;

  function base(name, x, z, width, kind = "drawers", angle = 0, depth = 0.61) {
    const part = group(name, [x, 0, z], angle);
    box(part, "Recessed kickboard", [0, 0.052, -0.025], [width, 0.104, depth - 0.10], shadow, 0.002);
    contact.floor(part, 0, -0.025, width, depth - 0.10);
    // Allow for basins that span two modules.
    const underBasin = angle === -Math.PI / 2 && Math.abs(z - sinkZ) < (width + sinkD) / 2;
    const carcassHeight = kind === "sink" || underBasin ? 0.63 : 0.78;
    box(part, "Cabinet carcass", [0, 0.104 + carcassHeight / 2, -0.014],
      [width - 0.004, carcassHeight, depth - 0.032], "cabinet", 0.001);
    const face = depth / 2 - 0.005;
    if (kind === "oven") {
      box(part, "Oven trim", [0, 0.489, face], [width - 0.012, 0.758, 0.032], hardware, 0.005);
      box(part, "Oven glass", [0, 0.474, face + 0.022], [width - 0.062, 0.48, 0.013], ovenGlass, 0.006);
      box(part, "Oven handle", [0, 0.727, face + 0.042], [width - 0.11, 0.024, 0.033], brushedSteel, 0.007);
      for (const offset of [-0.20, 0.20]) {
        const dial = mesh(part, "Oven dial", new T.CylinderGeometry(0.024, 0.024, 0.017, 24), steel, [offset, 0.815, face + 0.027]);
        dial.rotation.x = Math.PI / 2;
      }
      for (const x of [-0.20,0.20]) {
        const rim = mesh(part, "Dial bezel", new T.TorusGeometry(0.028,0.002,8,36), brushedSteel,[x,0.815,face+0.019]);
        rim.castShadow = false;
        box(part, "Dial index", [x,0.831,face+0.036],[0.002,0.012,0.001],hardware,0,false);
      }
      const display = new T.MeshBasicMaterial({ color: 0xdce8de });
      materials.push(display);
      const digits = new T.InstancedMesh(new T.BoxGeometry(), display, 20);
      const segmentPose = new T.Object3D();
      let segmentIndex = 0;
      for (const [i,segments] of ["bc","abged","abcdef","abcdef"].entries()) {
        const x = [-0.032,-0.015,0.012,0.029][i];
        for (const segment of segments) {
          const [dx,dy] = {a:[0,2], b:[1,1], c:[1,-1], d:[0,-2], e:[-1,-1], f:[-1,1], g:[0,0]}[segment];
          segmentPose.position.set(x + dx * 0.005, 0.815 + dy * 0.005, face + 0.021);
          segmentPose.scale.set(dx ? 0.0013 : 0.009, dx ? 0.009 : 0.0013, 0.0005);
          segmentPose.updateMatrix();
          digits.setMatrixAt(segmentIndex++, segmentPose.matrix);
        }
      }
      digits.count = segmentIndex;
      part.add(digits);
      for (const y of [0.811,0.819]) box(part,"Clock separator",[0,y,face+0.021],[0.002,0.002,0.0005],display,0,false);
      box(part, "Oven display", [0, 0.815, face + 0.018], [0.15, 0.033, 0.005], glass);
      if (reference) {
        box(part, "Oven lower trim", [0, 0.201, face + 0.025], [width - 0.019, 0.024, 0.008], brushedSteel);
        for (const y of [0.354, 0.423, 0.492]) {
          box(part, "Rack seen through smoked glass", [0, y, face + 0.03], [width - 0.16, 0.002, 0.003], hardware);
        }
      }
    } else if (kind === "door" || kind === "sink") {
      door(part, "Base cabinet door", 0, 0.496, face, width - frontGap, 0.772, reference ? undefined : 0.797);
    } else {
      for (const [name, bottom, top] of [["Bottom", 0.108, 0.382], ["Middle", 0.382, 0.680], ["Top", 0.680, 0.880]]) {
        const y = (bottom + top) / 2;
        const height = top - bottom - frontGap;
        door(part, `${name} drawer front`, 0, y, face, width - frontGap, height, reference ? undefined : y + height * 0.27);
      }
    }
    return part;
  }

  function upper(x, width) {
    const part = group("Wall cabinet", [x, 0, -1.95]);
    box(part, "Upper carcass", [0, 1.984, 0.142], [width - 0.003, 0.86, 0.324], "cabinet", 0.002);
    door(part, "Upper cabinet door", 0, 1.984, 0.311, width - frontGap, 0.86 - frontGap, reference ? undefined : 1.643);
    box(part, "Under-cabinet LED diffuser", [0, 1.551, 0.21], [width - 0.09, 0.005, 0.015], emitter);
  }

  const ceiling = reference ? 2.65 : 2.81;
  const centre = courtyard ? 1.38 : reference ? 0 : 0.4;
  const span = courtyard ? 9.36 : reference ? 3.48 : 12;
  box(root, "Foundation floor", [courtyard ? centre : 0, -0.068, 2.6], [courtyard ? span : reference ? 3.35 : 12, 0.136, 10], "floor", 0, false);
  box(root, "Rear plaster wall", [centre, ceiling / 2, -2.15], [span, ceiling, 0.16], "wall", 0, false);
  box(root, "Ceiling", [centre, ceiling + 0.06, 2.39], [span, 0.12, 10.0], ceilingPaint, 0, false);

  if (reference) {
    box(root, "Left alcove return", [-1.58, ceiling / 2, 0.81], [0.22, ceiling, 5.78], "wall", 0, false);
    box(root, "Left alcove skirting", [-1.455, 0.061, 0.81], [0.029, 0.122, 5.78], painted);
  }
  // Build the opening in local coordinates so the corner layout can use the other wall.
  const windowWall = new T.Group();
  if (reference) windowWall.scale.x = -1;
  root.add(windowWall);
  const wallX = reference ? -1.64 : -3.22;
  const windowZ = courtyard ? 0.98 : reference ? 0.02 : -0.44;
  const windowBottom = courtyard ? 0.145 : 0.97;
  const windowTop = courtyard ? 2.655 : reference ? 2.47 : 2.39;
  const windowWidth = courtyard ? 4.52 : reference ? 2.22 : 1.86;
  const wallStart = -2.07;
  const wallEnd = 3.70;
  const windowStart = windowZ - windowWidth / 2;
  const windowEnd = windowZ + windowWidth / 2;
  const windowSurround = [];
  windowSurround.push(box(windowWall, "Window wall below sill", [wallX, windowBottom / 2, windowZ], [0.16, windowBottom, windowWidth], "wall", 0, false));
  windowSurround.push(box(windowWall, "Window wall header", [wallX, (ceiling + windowTop) / 2, windowZ], [0.16, ceiling - windowTop, windowWidth], "wall", 0, false));
  for (const [start, end] of [[wallStart, windowStart], [windowEnd, wallEnd]]) {
    windowSurround.push(box(windowWall, "Window wall return", [wallX, ceiling / 2, (start + end) / 2], [0.16, ceiling, end - start], "wall", 0, false));
  }
  const midY = (windowTop + windowBottom) / 2;
  const openingHeight = windowTop - windowBottom;
  const exterior = mesh(windowWall, "Exposed window glazing", new T.PlaneGeometry(windowWidth + 0.025, openingHeight + 0.025), outside,
    [wallX - 0.081, midY, windowZ], false);
  exterior.rotation.y = Math.PI / 2;
  exterior.receiveShadow = false;
  const spill = 0.075;
  const halo = windowHalo(windowWidth, openingHeight, spill);
  materials.push(halo);
  const bloom = mesh(windowWall, "Window highlight spill", new T.PlaneGeometry(windowWidth + 2 * spill, openingHeight + 2 * spill),
    halo, [wallX + 0.081, midY, windowZ], false);
  bloom.rotation.y = Math.PI / 2;
  bloom.receiveShadow = false;
  bloom.renderOrder = 2;
  for (const z of [...(courtyard ? Array.from({length:6},(_,i)=>windowStart+i*windowWidth/5) : reference ? [windowStart, windowZ - windowWidth / 6, windowZ + windowWidth / 6, windowEnd] : [windowStart, windowZ, windowEnd])]) {
    box(windowWall, "Window mullion", [wallX - 0.047, midY, z], [0.058, openingHeight, 0.044], hardware, 0.002);
  }
  for (const y of courtyard ? [windowBottom, 1.02, 1.94, windowTop] : [windowBottom, windowTop]) {
    box(windowWall, "Window rail", [wallX - 0.047, y, windowZ], [0.058, 0.043, windowWidth], hardware, 0.002);
  }
  for (const z of [windowStart + 0.006, windowEnd - 0.006]) {
    box(windowWall, "Plaster window jamb", [wallX + 0.032, midY, z], [0.094, openingHeight, 0.012], reveal);
  }
  box(windowWall, "Plaster window head", [wallX + 0.032, windowTop - 0.006, windowZ],
    [0.094, 0.012, windowWidth], reveal);
  box(windowWall, "Window sill", [wallX + 0.054, windowBottom - 0.023, windowZ], [0.27, 0.04, windowWidth + 0.085], reveal, 0.003);
  box(windowWall, "Skirting", [wallX + 0.093, 0.064, 0.81], [0.035, 0.128, 5.72], painted, 0.003);
  box(root, "Rear skirting", [0, 0.064, -2.055], [reference ? 3.03 : 6.46, 0.128, 0.035], painted, 0.003);
  contact.floor(windowWall, wallX, 0.81, 0.16, 5.72);
  contact.floor(root, 0, -2.065, 6.46, 0.16);

  function result() {
    return {
      root, surfaces, fallback, emitter, windowSurround,
      dispose() {
        root.traverse((object) => {
          object.geometry?.dispose();
          if (object.isInstancedMesh) object.dispose();
        });
        contact.dispose();
        brushedRoughness.dispose();
        garden?.dispose();
        materials.forEach((material) => material.dispose());
        root.removeFromParent();
      },
    };
  }
  if (gallery) {
    const pane = new T.MeshPhysicalMaterial({
      name: "Laminated glass", color: 0xf0fffa, roughness: 0.035, metalness: 0,
      transparent: true, opacity: 0.095, depthWrite: false, side: T.DoubleSide,
    });
    const gasket = new T.MeshStandardMaterial({ color: 0x151514, roughness: 0.76 });
    materials.push(pane, gasket);
    // Raised gallery with a lower landing visible through the glass.
    box(root, "Landing", [0,0.19,2.2], [3.13,0.38,4.4], "worktop");
    box(root, "Stairwell lining", [0,0.18,-0.013], [3.12,0.36,0.025], "cabinet");
    box(root, "Batten backing", [-1.014,1.32,-2.05], [0.91,2.64,0.033], shadow);
    box(root, "Rear wall inset", [0.483,1.315,-2.016], [2.034,2.63,0.084], "backsplash");
    box(root, "Recessed brass return", [-0.548,1.32,-2.018], [0.023,2.64,0.016], brass);
    box(root, "Wall washer housing", [0.48,2.619,-1.908], [2.04,0.052,0.14], painted);
    box(root, "Diffuser", [0.48,2.591,-1.925], [1.98,0.004,0.032], emitter);
    for (let i=0; i<3; i++) {
      const book = group("Bound volume", [0.7,0.472+i*0.032,-1.69], [0.08,-0.04,0.19][i]);
      for (const y of [0.002,0.03]) box(book,"Book cover",[0,y,0],[0.31-i*0.018,0.004,0.225], [hardware,shadow,painted][i]);
      box(book,"Paper block",[0,0.016,0],[0.302-i*0.018,0.024,0.221],reveal);
    }
    addVase(root, materials, 0.31,0.472,-1.69,0.95);
    for (let i=0; i<20; i++) {
      box(root, "Oak batten", [-1.436+i*0.045,1.318,-2.01], [0.03,2.636,0.049], "cabinet");
    }
    box(root, "Bench top", [0.09,0.44,-1.69], [2.37,0.063,0.45], "worktop");
    for (const x of [-0.85,1.03]) box(root, "Bench end", [x,0.205,-1.69], [0.07,0.41,0.43], "worktop");
    const rail = group("Gallery balustrade", [0,0.38,0.12]);
    const edge = new T.MeshStandardMaterial({color: 0x508078, roughness: 0.15, metalness: 0.5});
    const anodized = brushedSteel.clone();
    anodized.color.set(system === "CBP-01" ? 0x47413b : 0xc3c6c8);
    anodized.roughness = system === "CBP-01" ? 0.32 : 0.24;
    materials.push(edge, anodized);
    assembleRail(rail, system, spare, anodized, gasket, pane, edge, box);
    return result();
  }

  // Main bank starts at the return wall and ends at the refrigerator enclosure.
  const start = reference ? -1.46 : -3.12;
  const end = reference ? 1.56 : 1.82;
  const back = -2.057;
  const front = -1.385;
  const z = -1.744;
  const sinkX = reference ? 1.235 : -1.91;
  const sinkZ = reference ? 0.20 : -1.73;
  const sinkW = reference ? 0.43 : 0.56;
  const sinkD = reference ? 0.76 : 0.39;

  const hob = { x: reference ? 0.06 : 0.58, z: -1.72 };
  const returnRun = reference ? { inside: 0.90, end: 1.57 } : null;
  const mainModules = reference ? [
    [-1.15, 0.62, "door"], [-0.54, 0.60, "door"], [hob.x, 0.60, "oven"],
    [0.63, 0.54, "drawers"],
  ] : [
    [-2.82, 0.6, "door"], [-2.18, 0.68, "sink"], [-1.51, 0.66, "sink"],
    [-0.86, 0.64, "drawers"], [-0.17, 0.74, "drawers"],
    [0.58, 0.76, "oven"], [1.38, 0.84, "drawers"],
  ];
  for (const [x, width, kind] of mainModules) {
    base("Main base cabinet", x, z, width, kind);
  }
  function slab(name, x1, x2, z1, z2, radius = 0.003) {
    box(root, name, [(x1 + x2) / 2, 0.905, (z1 + z2) / 2], [x2 - x1, 0.04, z2 - z1], "worktop", radius);
  }
  mesh(root, "Main countertop", sinkCounterGeometry(start, end, back, front + 0.008, sinkX, sinkZ, sinkW, sinkD, returnRun, reference ? hob : null),
    "worktop", [0, 0, 0]);
  box(root, "Rear backsplash", [(start + end) / 2, 1.245, -2.054], [end - start, 0.64, 0.022], "backsplash", 0, false);
  if (!reference) box(root, "Hob backsplash extension", [0.58, 1.63, -2.054], [0.84, 0.13, 0.022], "backsplash", 0, false);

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
  const tapZ = reference ? sinkZ : -1.991;
  const tapX = reference ? 1.503 : sinkX;
  const tapMetal = reference ? brass : steel;
  mesh(root, "Tap base", new T.CylinderGeometry(0.034, 0.037, 0.017, 24), tapMetal, [tapX, 0.935, tapZ]);
  const tap = new T.CatmullRomCurve3([
    [0.938, 0], [1.166, 0], [1.251, 0.07], [1.243, 0.163], [1.186, 0.202],
  ].map(([y, reach]) => new T.Vector3(tapX - (reference ? reach : 0), y, tapZ + (reference ? 0 : reach))));
  mesh(root, "Gooseneck faucet", new T.TubeGeometry(tap, 64, 0.014, 32), tapMetal, [0, 0, 0]);
  function turned(name, profile, material, at) {
    const geometry = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), 48);
    return mesh(root, name, geometry, material, at);
  }
  turned("Mixer swivel housing", [[0.031,0],[0.031,0.006],[0.026,0.009],[0.026,0.074],
    [0.024,0.079],[0.018,0.082],[0.018,0.092],[0.014,0.094]], tapMetal, [tapX,0.943,tapZ]);
  const outlet = tap.getPoint(1);
  const nozzle = turned("Threaded aerator", [[0,0],[0.015,0],[0.016,0.002],[0.016,0.012],
    [0.015,0.013],[0.016,0.014],[0.016,0.025],[0.014,0.026]], tapMetal, outlet.toArray());
  nozzle.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), tap.getTangent(1).negate());
  box(root, "Mixer lever", reference ? [tapX, 0.968, tapZ - 0.045] : [sinkX + 0.045, 0.968, tapZ],
    reference ? [0.048, 0.011, 0.032] : [0.066, 0.011, 0.016], tapMetal, 0.004);

  if (reference) {
    box(root, "Sink bowl divider", [sinkX, 0.83, sinkZ], [sinkW - 0.032, 0.15, 0.017], steel);
    mesh(root, "Second sink drain", new T.CylinderGeometry(0.029, 0.029, 0.008, 24),
      steel, [sinkX, 0.78, sinkZ + 0.17]);
  }

  box(root, "Induction glass", [hob.x, 0.931, hob.z], reference ? [0.57, 0.013, 0.42] : [0.665, 0.013, 0.501], glass, 0.003);
  const burners = reference
    ? [[-0.16, -0.105, 0.078], [0.16, -0.105, 0.088], [-0.16, 0.105, 0.082], [0.16, 0.105, 0.067]]
    : [[-0.17, -0.11, 0.078], [0.16, -0.11, 0.093], [-0.17, 0.12, 0.091], [0.16, 0.12, 0.067]];
  for (const [offsetX, offsetZ, radius] of burners) {
    const ring = mesh(root, "Hob ring", new T.RingGeometry(radius, radius + 0.002, 32), markings,
      [hob.x + offsetX, 0.938, hob.z + offsetZ], false);
    ring.rotation.x = -Math.PI / 2;
  }

  if (reference) {
    for (const x of [-1.158, -0.554, 0.05, 0.654, 1.258]) upper(x, 0.604);
    contact.wall(root, 0.05, 1.574, -2.041, 3.02, 0.21);
    box(root, "Concealed extractor intake", [hob.x, 1.552, -1.787], [0.51, 0.024, 0.22], hardware);
    box(root, "Extractor duct behind cabinet front", [hob.x, 1.78, -1.833], [0.26, 0.43, 0.17], steel);
    for (const [position, width, kind] of [[-1.09, 0.59, "drawers"], [-0.43, 0.73, "door"],
      [0.36, 0.85, "sink"], [1.173, 0.776, "drawers"]]) {
      base("Window-side cabinet", 1.235, position, width, kind, -Math.PI / 2);
    }
    box(root, "Corner cabinet backing", [1.24, 0.495, -1.74], [0.58, 0.78, 0.58], "cabinet");
    box(root, "Window return backsplash", [1.545, 0.948, 0.132], [0.022, 0.052, 2.87], "backsplash", 0, false);
    // A few countertop pieces establish scale without covering the configurable surfaces.
    const wood = new T.MeshStandardMaterial({ color: 0x976540, roughness: 0.68 });
    const ceramic = new T.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.58 });
    const foliage = new T.MeshStandardMaterial({ color: 0x425529, roughness: 0.86 });
    materials.push(wood, ceramic, foliage);
    // Bake the end-grain variation into a real map so the two renderers
    // see the same cutting boards.
    const grain = new Uint8Array(512*512*4);
    for (let i=0; i<512*512; i++) {
      const x=i%512, y=Math.floor(i/512);
      const ring=x+3*Math.sin(y*0.014+x*0.07)+1.2*Math.sin(y*0.052);
      const value=201+22*Math.sin(ring*0.35)+14*Math.sin(ring*1.14)+12*Math.cos(2.7*ring);
      grain.set([value,value,value,255],i*4);
    }
    wood.map = new T.DataTexture(grain,512,512);
    wood.map.generateMipmaps = true;
    wood.map.minFilter = T.LinearMipmapLinearFilter;
    wood.map.needsUpdate = true;
    materials.push(wood.map);
    // A pair of salt and pepper mills with turned shoulders and metal crowns.
    for (const [x,h,finish] of [[0.48,0.19,wood],[0.565,0.143,hardware]]) {
      turned("Mill",[[0,0],[0.034,0],[0.035,0.009],[0.032,0.016],[0.03,0.045],
        [0.021,h-0.07],[0.022,h-0.05],[0.03,h-0.04],[0.03,h-0.036],
        [0.027,h-0.034],[0.031,h-0.031],[0.031,h-0.014],[0.025,h-0.005],[0.012,h],[0,h]],
        finish,[x,0.926,-1.927]);
      turned("Grind adjustment",[[0.008,0],[0.008,0.006],[0,0.007]],brass,[x,0.926+h,-1.927]);
    }
    for (const [x, height, width] of [[0.82, 0.32, 0.23], [0.70, 0.215, 0.17]]) {
      const board = group("Leaning timber board", [x, 0.926, height > 0.25 ? -1.979 : -1.923]);
      board.rotation.x = -0.12;
      mesh(board, "Board body", new RoundedBoxGeometry(width, height, 0.024, 4, 0.011), wood, [0,height/2,0]);
      if (height > 0.25) {
        mesh(board, "Board grip", new RoundedBoxGeometry(0.05, 0.09, 0.02, 4, 0.009), wood, [0,height+0.031,0]);
        const eye = mesh(board, "Handle inset", new T.CircleGeometry(0.008,24), shadow, [0,height+0.05,0.0102]);
        eye.castShadow = false;
      }
    }
    const pot = new T.CylinderGeometry(0.064, 0.048, 0.102, 24);
    turned("Stoneware cup", [[0,0],[0.032,0],[0.033,0.004],[0.039,0.008],[0.043,0.024],
      [0.045,0.095],[0.044,0.098],[0.041,0.098],[0.04,0.095],[0.038,0.024],
      [0.034,0.014],[0,0.012]], ceramic, [-1.25,0.927,-1.83]);
    mesh(root, "Cup handle", new T.TorusGeometry(0.029,0.005,12,40,Math.PI),
      ceramic, [-1.21,0.978,-1.83]).rotation.z = -Math.PI / 2;
    const plant = group("Window-side plant", [1.35, 0.927, -0.64]);
    mesh(plant, "Plant pot", pot.clone(), ceramic, [0, 0.051, 0]);
    const blade = new T.SphereGeometry(1, 12, 8);
    const leaves = new T.InstancedMesh(blade, foliage, 34);
    const pose = new T.Object3D();
    for (let index = 0; index < leaves.count; index++) {
      const angle = index * 2.399963;
      const radial = 0.015 + (index % 5) * 0.012;
      pose.position.set(Math.cos(angle) * radial, 0.137 + (index % 4) * 0.016, Math.sin(angle) * radial);
      pose.rotation.set(0, -angle, -0.28 - (index % 5) * 0.22);
      pose.scale.set(0.021, 0.052 + (index % 3) * 0.011, 0.004);
      pose.updateMatrix();
      leaves.setMatrixAt(index, pose.matrix);
    }
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    plant.add(leaves);
    const fridge = group("Integrated refrigerator tower", [1.23, 0, 2.10], -Math.PI / 2);
    box(fridge, "Fridge tower enclosure", [0, 1.18, -0.043], [0.85, 2.36, 0.61], "cabinet");
    door(fridge, "Refrigerator panel", 0, 1.51, 0.282, 0.822, 1.27, undefined);
    door(fridge, "Freezer panel", 0, 0.43, 0.282, 0.822, 0.65, undefined);
    box(fridge, "Refrigerator pull", [-0.33, 1.35, 0.305], [0.014, 0.36, 0.025], hardware);
    box(fridge, "Freezer pull", [0, 0.72, 0.305], [0.33, 0.014, 0.025], hardware);
  } else {
    for (const [x, width] of [[-2.75, 0.73], [-2.02, 0.73], [-1.29, 0.73], [-0.56, 0.73], [1.42, 0.8]]) upper(x, width);
    if (courtyard) {
      // Ceiling-height storage above the wall units, including the duct enclosure.
      for (const [x,w] of [[-2.75,.73],[-2.02,.73],[-1.29,.73],[-.56,.73],[.11,.61],[.7175,.605],[1.42,.8]]) {
        box(root,"Loft door",[x,2.61,-1.81],[w-.004,.367,.35],"cabinet",.002);
      }
      box(root,"Loft shadow gap",[-.648,2.42,-1.84],[4.94,.011,.30],hardware);
      box(root,"Fridge loft",[2.29,2.621,-1.713],[.933,.348,.68],"cabinet",.002);
      for(const x of [-2.75,-2.02,-1.29,-.56,1.42])
        box(root,"Recessed strip",[x,1.549,-1.681],[x===1.42?.77:.728,.004,.015],emitter,0,false);
    }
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
    if (courtyard) {
      // Split leaves with a dark gasket set behind the reveal.
      box(root, "Refrigerator gasket", [2.288, 1.479, -1.446], [0.025, 1.341, 0.02], hardware);
      for (const side of [-1, 1]) {
        const cx = 2.288 + side * 0.213;
        const hx = 2.288 + side * 0.046;
        box(root, "Refrigerator upper door", [cx, 1.479, -1.453], [0.42, 1.352, 0.076], brushedSteel, 0.006);
        box(root, "Refrigerator pull", [hx, 1.38, -1.361], [0.021, 0.65, 0.024], brushedSteel, 0.007);
        for (const y of [1.09, 1.67])
          box(root, "Refrigerator pull mount", [hx, y, -1.393], [0.019, 0.025, 0.045], hardware);
      }
      for (const x of [2.026, 2.55])
        box(root,"Freezer mount",[x,0.703,-1.393],[0.031,0.018,0.045],hardware);
      box(root,"Freezer pull",[2.288,0.703,-1.361],[0.59,0.022,0.025],brushedSteel,0.006);
    } else {
      box(root, "Refrigerator upper door", [2.288, 1.479, -1.453], [0.846, 1.352, 0.076], brushedSteel, 0.012);
      box(root, "Refrigerator pull", [1.944, 1.374, -1.399], [0.021, 0.43, 0.033], hardware, 0.008);
      box(root, "Freezer pull", [2.288, 0.703, -1.399], [0.59, 0.018, 0.031], hardware, 0.007);
    }
    box(root, "Refrigerator freezer door", [2.288, 0.425, -1.453], [0.846, 0.725, 0.076], brushedSteel, 0.012);
  }
  // Wheel-thrown stoneware, with a continuous inner wall and rounded lip.
  const island = layout === "island";
  const porcelain = new T.MeshStandardMaterial({ color: 0xddd4bd, roughness: 0.38 });
  materials.push(porcelain);
  function vessel(name, x, z, material, profile) {
    const body = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 48);
    return mesh(root, name, body, material, [x, 0.925, z]);
  }
  const vaseX = reference ? -0.84 : island ? -0.48 : -0.73;
  const vaseZ = island ? 0.67 : -1.63;
  addVase(root,materials,vaseX,0.925,vaseZ);
  const bowlX = reference ? -0.5 : island ? 0.49 : 1.35;
  const bowlZ = island ? 0.75 : -1.7;
  vessel("Serving bowl", bowlX, bowlZ, porcelain, [
    [0,0],[0.073,0],[0.074,0.012],[0.12,0.025],[0.155,0.049],[0.178,0.084],
    [0.181,0.096],[0.175,0.098],[0.15,0.057],[0.111,0.035],[0.065,0.024],[0,0.024],
  ]);
  const peel = courtyard ? new T.MeshStandardMaterial({color:0xfff0cb, roughness:.63}) : porcelain;
  if (courtyard) materials.push(peel);
  const fruit = new T.InstancedMesh(new T.SphereGeometry(0.046, 24, 16), peel, 7);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI / 3;
    const r = i === 6 ? 0 : 0.096;
    fruit.setMatrixAt(i, new T.Matrix4().makeTranslation(bowlX+r*Math.cos(a), i === 6 ? 0.998 : 1.012, bowlZ+r*Math.sin(a)));
    if (courtyard) {
      const pose = new T.Object3D();
      pose.position.set(bowlX+r*Math.cos(a), i===6 ? 1.045 : 1.011+.005*Math.sin(i*3.4), bowlZ+r*Math.sin(a));
      pose.rotation.z = i*1.3;
      pose.scale.set(.98,1.08+.09*Math.cos(i),.93+.06*Math.sin(i));
      pose.updateMatrix();
      fruit.setMatrixAt(i, pose.matrix);
    }
    fruit.setColorAt(i, new T.Color((courtyard ? [0xe99320,0xeec042,0xb6af33,0xd78722,0xefbb29,0x8b9c34,0xffc938] : [0xe49327,0xf1b33a,0xd87512])[courtyard ? i : i%3]));
  }
  fruit.castShadow = fruit.receiveShadow = true;
  root.add(fruit);

  if (layout === "island") {
    for (const x of [-0.49, 0.21, 0.91]) base("Island cabinet", x, 0.62, 0.70, "drawers", Math.PI, 0.86);
    for (const x of [-0.49, 0.21, 0.91]) {
      if (courtyard) {
        // Recessed reeds cut into the face. Keep continuous metric UVs and one
        // pick target per panel so the grain and finish follow the whole door.
        const width = .70 - frontGap;
        const panel = new T.BoxGeometry(width, .8, .026, 18 * 8);
        const { position, uv } = panel.attributes;
        for (let i = 0; i < position.count; i++) {
          const u = position.getX(i);
          const groove = (.5 + .5 * Math.cos(u / width * 36 * Math.PI)) ** 4;
          if (position.getZ(i) > 0) position.setZ(i, .013 - .005 * groove);
          uv.setXY(i, u + x, position.getY(i) + .488);
        }
        panel.computeVertexNormals();
        mesh(root, "Island rear panel", panel, "cabinet", [x,.488,1.053]);
      } else box(root, "Island rear panel", [x, 0.488, 1.053], [0.70 - frontGap, 0.8, 0.026], "cabinet", 0.002);
    }
    for (const x of [-0.851, 1.271]) {
      box(root, "Island end panel", [x, 0.487, 0.628], [0.024, 0.798, 0.887], "cabinet", 0.003);
    }
    slab("Island countertop", -0.90, 1.32, 0.153, 1.34);
    if (courtyard) {
      // Unfold the slab UVs over the mitres so the veins follow the stone down.
      for (const x of [-0.882, 1.302]) {
        const side = box(root, "Island waterfall", [x, 0.4425, 0.7465], [0.036, 0.885, 1.187], "worktop", 0.002);
        const {position, normal, uv} = side.geometry.attributes;
        const edge = x < 0 ? -0.90 : 1.32;
        for (let i = 0; i < position.count; i++) {
          if (Math.abs(normal.getX(i)) < 0.5) continue;
          uv.setXY(i, edge + Math.sign(x) * (0.4825 - position.getY(i)), -0.7465 - position.getZ(i));
        }
      }
    }
    const leather = new T.MeshStandardMaterial({ color: 0x835035, roughness: 0.63 });
    materials.push(leather);
    for (const x of [-0.28, 0.70]) {
      const stool = group("Counter stool", [x, 0, 1.47]);
      mesh(stool, "Leather seat", new T.LatheGeometry([
        [0,0.611],[0.185,0.611],[0.197,0.617],[0.2,0.64],[0.196,0.655],[0.18,0.661],[0,0.665],
      ].map(([r,h]) => new T.Vector2(r,h)), 48), leather, [0,0,0]);
      if (courtyard) {
        stool.rotation.y = x < 0 ? -0.13 : 0.065;
        stool.position.z += x < 0 ? 0.07 : 0;
        const welting = mesh(stool, "Seat piping", new T.TorusGeometry(0.198, 0.0026, 6, 64), leather, [0,0.649,0]);
        welting.rotation.x = Math.PI / 2;
        mesh(stool, "Seat base", new T.CylinderGeometry(.191,.183,.022,48),hardware,[0,.603,0]);
        // Steam-bent walnut shell, swept around the seat with a gently
        // flared top and rounded ends. Map the veneer by arc length.
        const shell = new T.BoxGeometry(.54, .124, .023, 48, 8, 2);
        const { position, uv } = shell.attributes;
        for (let i = 0; i < position.count; i++) {
          const u = position.getX(i), v = position.getY(i);
          const t = u / .54 * 2;
          const a = t * 1.19 * (1 - .042 * (v / .062) ** 6);
          const r = .221 + position.getZ(i) + v * .16;
          position.setXYZ(i, Math.sin(a)*r, v + .034*(1-t*t), Math.cos(a)*r);
          uv.setXY(i, u, v);
        }
        shell.computeVertexNormals();
        mesh(stool, "Bentwood rail", shell, brass, [0,.79,0]);
        for (const side of [-1,1]) {
          const post = box(stool,"Back support",[side*.134,.705,.155],[.028,.215,.026],brass);
          post.rotation.x = .16;
          const stud = mesh(stool,"Brass pin",new T.CylinderGeometry(.005,.005,.007,16),brass,[side*.134,.787,.19]);
          stud.rotation.x = Math.PI/2;
        }
      }
      for (const height of [0.21, 0.607]) {
        const ring = new T.TorusGeometry(height < 0.3 ? 0.205 : 0.17, 0.009, 8, 48);
        mesh(stool, "Steel hoop", ring, hardware, [0,height,0]).rotation.x = Math.PI / 2;
      }
      for (const angle of [0.25, 0.75, 1.25, 1.75]) {
        const axis = new T.Vector3(Math.cos(angle*Math.PI), 0, Math.sin(angle*Math.PI));
        const leg = mesh(stool, "Tapered leg", new T.CylinderGeometry(courtyard ? .022 : .014,0.009,0.614,16),
          hardware, [axis.x*0.197,0.306,axis.z*0.197]);
        leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), axis.clone().multiplyScalar(-0.09).setY(1).normalize());
        if (courtyard) {
          mesh(stool,"Brass ferrule",new T.CylinderGeometry(.0105,.0102,.043,12),brass,[axis.x*.222,.024,axis.z*.222]).quaternion.copy(leg.quaternion);
          mesh(stool,"Felt glide",new T.CylinderGeometry(.0102,.0102,.004,12),hardware,[axis.x*.224,.002,axis.z*.224]);
        }
        contact.floor(stool, axis.x*0.224, axis.z*0.224, 0.012, 0.012);
      }
    }
    if (courtyard) {
      const crystal=new T.MeshPhysicalMaterial({color:0xffeed6,roughness:.09,transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide,clearcoat:1});
      materials.push(crystal);
      for(const x of [-.49,.21,.91]) {
        mesh(root,"Pendant rose",new T.CylinderGeometry(.052,.052,.022,32),brass,[x,2.798,.61],false);
        mesh(root,"Pendant flex",new T.CylinderGeometry(.003,.003,.68,10),hardware,[x,2.45,.61],false);
        mesh(root,"Pendant socket",new T.CylinderGeometry(.059,.06,.075,36),brass,[x,2.1,.61],false);
        mesh(root,"Pendant glass",new T.CapsuleGeometry(.062,.213,8,32),crystal,[x,1.97,.61],false);
        mesh(root,"Pendant filament",new T.CapsuleGeometry(.011,.18,6,16),emitter,[x,1.965,.61],false);
      }
    } else for (const x of [-0.39, 0.81]) {
      mesh(root, "Pendant ceiling plate", new T.CylinderGeometry(0.063, 0.063, 0.026, 24), hardware, [x, 2.785, 0.61], false);
      mesh(root, "Pendant drop", new T.CylinderGeometry(0.005, 0.005, 0.42, 12), hardware, [x, 2.569, 0.61], false);
      mesh(root, "Pendant shade", new T.CylinderGeometry(0.073, 0.173, 0.15, 32, 1, true), brass, [x, 2.289, 0.61], false);
      mesh(root, "Pendant diffuser", new T.CylinderGeometry(0.157, 0.157, 0.012, 32), emitter, [x, 2.221, 0.61], false);
    }
  }

  // Contact penumbrae for objects smaller than the shadow-map footprint.
  const occlusion = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader: `varying vec2 vPoint;
      void main(){ vPoint = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vPoint;
      void main(){ gl_FragColor = vec4(0.01,0.007,0.004,0.79 * (1.0-smoothstep(0.34,1.0,length(vPoint)))); }`,
  });
  materials.push(occlusion);
  function footprint(x,z,w,d) {
    const patch = mesh(root,"Contact penumbra",new T.PlaneGeometry(w,d),occlusion,[x,0.9256,z],false);
    patch.rotation.x=-Math.PI/2;
    patch.renderOrder=3;
  }
  footprint(vaseX,vaseZ,0.28,0.26);
  footprint(bowlX,bowlZ,0.43,0.39);
  if (reference) {
    footprint(-1.25,-1.83,0.19,0.18);
    footprint(1.35,-0.64,0.19,0.19);
    footprint(0.79,-1.957,0.51,0.15);
  }
  return result();
}

/** @param {import("./photo-layout").PhotoRoom} room */
export function buildPhotoKitchen(room, diffuseWindow = false, stageVase = true) {
  const root = new T.Group();
  const contact = createContactShadows();
  const surfaces = { cabinet: [], worktop: [], backsplash: [], floor: [], wall: [] };
  const fallback = new T.MeshStandardMaterial({ color: 0xada59a, roughness: 0.82 });
  const appliance = new T.MeshStandardMaterial({ color: 0x464d52, metalness: 0.65, roughness: 0.35 });
  const fixture = new T.MeshStandardMaterial({ color: 0x969c9d, metalness: 0.75, roughness: 0.25 });
  const glazing = windowGlass();
  glazing.map = diffuseWindow ? null : gardenBackdrop();
  const frame = new T.MeshStandardMaterial({ color: 0x3d3b37, metalness: 0.45, roughness: 0.4 });
  const trimMaterial = new T.MeshStandardMaterial({ color: 0xe8e1d3, roughness: 0.85 });
  const emitter = new T.MeshStandardMaterial();

  let partIndex = -1;
  function add(name, size, center, surface, material = fallback, radius = 0) {

    const mesh = new T.Mesh(metricBox(...size, radius, center), material);
    mesh.name = name;
    mesh.userData.partIndex = partIndex;
    mesh.position.set(...center);
    mesh.receiveShadow = material !== glazing;
    mesh.castShadow = surface !== "floor" && material !== glazing;
    root.add(mesh);
    if (surface === "cabinet") addVeneerUv(mesh.geometry, surfaces.cabinet.length);
    if (surface) surfaces[surface].push(mesh);
  }

  for (const strip of footprint(room).strips)
    add("Room floor", [strip.width, 0.12, strip.depth], [strip.x, -0.06, strip.z], "floor");
  for (const { kind, x, y, z, width, height, depth } of room.parts) {
    partIndex++;
    const size = [width, height, depth];
    const center = [x, y + height / 2, z];
    const surface = Object.hasOwn(surfaces, kind) ? kind : null;
    const material = { appliance, fixture, window: glazing }[kind];
    const eased = kind === "cabinet" || kind === "appliance" || kind === "worktop" || kind === "fixture";
    const radius = eased ? Math.min(0.0025, width / 4, height / 4, depth / 4) : 0;
    add(kind, size, center, surface, material, radius);
    // Subdivide estimated runs along their longest axis. Keep imported bounds
    // as the carcass and fit the fronts on the room-facing side.
    if ((kind === "cabinet" || kind === "appliance") && height > 0.18 && Math.max(width, depth) > 0.2) {
      const side = depth > width;
      const span = side ? depth : width;
      const direction = (side ? x : z) > 0 ? -1 : 1;
      const face = (side ? width : depth) / 2;
      const count = kind === "cabinet" ? Math.max(1, Math.round(span / 0.6)) : 1;
      const bay = span / count;
      function panel(label, u, v, offset, w, h, d, finish, metal) {
        add(label, side ? [d,h,w] : [w,h,d],
          side ? [x+direction*(face+offset), y+v,z+u] : [x+u,y+v,z+direction*(face+offset)],
          finish, metal, 0.002);
      }
      for (let i=0; i<count; i++) {
        const u = (i+0.5)*bay-span/2;
        const toe = y < 0.01 ? 0.085 : 0;
        const rows = kind === "appliance" && height > 1.2 ? 2 : 1;
        const h = (height-toe)/rows;
        for (let j=0; j<rows; j++) {
          const v = toe+(j+0.5)*h;
          panel("Inset front",u,v,0.009,bay-0.005,h-0.007,0.018,surface,material);
          if (bay > 0.16) panel("Edge pull",u,v+(j || y>1 ? -1 : 1)*(h/2-0.034),0.029,
            0.135,0.012,0.023,null,fixture);
        }
      }
    }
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

  // Keep staging clear of estimated appliances, wall units and fixtures.
  const accessories = [];
  const counters = room.parts.filter(p => p.kind === "worktop" && p.width >= 1.1 && p.depth >= 0.48)
    .sort((a,b) => b.depth-a.depth);
  for (const top of stageVase ? counters : []) {
    const x = top.x - top.width*0.24;
    const y = top.y + top.height;
    const z = top.z - top.depth*0.12;
    if (y + 0.55 > room.height || room.parts.some(part =>
      part !== top && part.y + part.height > y && part.y < y + 0.55 &&
      Math.abs(part.x-x) < part.width/2 + 0.25 && Math.abs(part.z-z) < part.depth/2 + 0.16)) continue;
    addVase(root,accessories,x,y,z,0.78);
    break;
  }

  return {
    root, surfaces, fallback, emitter, windowSurround: [],
    dispose() {
      root.traverse((object) => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      accessories.forEach(material => material.dispose());
      contact.dispose();
      glazing.map?.dispose();
      for (const material of [fallback, appliance, fixture, glazing, frame, trimMaterial, emitter]) material.dispose();
      root.removeFromParent();
    },
  };
}
