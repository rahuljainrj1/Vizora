import * as T from "three";
import { firedClay } from "./details";
import { settleThrow, polishMap } from "./salon-details";


// Project a subdivided box onto a rounded core, then shape the filling.
// The folds follow the stitched edges and fade toward the middle of each panel.
export function paddedPanel(w, h, d, radius, side, seat = false) {
  const g = new T.BoxGeometry(w, h, d, w > 1.6 && seat ? 112 : 38, seat ? 8 : 24, seat ? (w > 1.6 ? 84 : 24) : 8);
  const { position, uv } = g.attributes;
  const limit = new T.Vector3(w, h, d).multiplyScalar(0.5).subScalar(radius);
  const min = limit.clone().negate();
  const p = new T.Vector3(), core = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    core.copy(p).clamp(min, limit);
    p.sub(core).normalize().multiplyScalar(radius).add(core);
    const u = 2 * p.x / w, v = seat ? 2 * p.z / d : 2 * p.y / h;
    const edge = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v);
    const phase = 33 * u + 5 * v + side * 2;
    const folds = (Math.sin(phase) + 0.6 * Math.sin(phase * 1.68)) *
      Math.exp(-((Math.abs(v) - 0.78) ** 2) * 21) * (1 - u * u);
    if (seat) {
      const pressure = Math.exp(-8 * ((u - side * 0.48) ** 2 + (v + 0.06) ** 2));
      p.y += Math.max(0, 2 * p.y / h) * (0.021 * edge - 0.026 * pressure + 0.004 * folds);
      p.z += 0.012 * (1 - u * u) * (2 * p.z / d);
    } else {
      p.z += (2 * p.z / d) * (0.049 * edge + 0.008 * folds);
      p.y += v * (0.017 * (1 - u * u) + 0.005 * Math.sin(9 * u + side));
    }
    position.setXYZ(i, p.x, p.y, p.z);
    // BoxGeometry faces have different segment counts. Use the original
    // face normal to keep the fabric scale consistent across the panels.
    const normal = g.attributes.normal;
    uv.setXY(i, uv.getX(i) * (normal.getX(i) ? d : w),
      uv.getY(i) * (normal.getY(i) ? d : h));
  }
  g.computeVertexNormals();
  return g;
}

// A single rug-sized texture keeps the dyed bands and slubs visible in stills.
function rugTexture() {
  const n = 512, pixels = new Uint8Array(n * n * 4);
  let seed = 23;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5);
  for (let y = 0; y < n; y++) {
    const yarn = noise() * 32;
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      const edge = Math.min(u, 1-u, v * 0.72, (1-v) * 0.72);
      const diamond = Math.abs((u * 7) % 1 - 0.5) + Math.abs((v * 5) % 1 - 0.5);
      const line = Math.abs(diamond - 0.5 + noise() * 0.035);
      const band = edge < 0.009 || Math.abs(edge - 0.035) < 0.005 || Math.abs(edge - 0.05) < 0.002;
      const dye = band ? 0.44 : line < 0.035 ? 0.66 : line < 0.061 ? 0.84 : 1;
      const shade = (202 + yarn + noise() * 54 + 8 * Math.sin(x * 1.57)) * dye;
      pixels.set([shade, shade * 0.92, shade * 0.83, 255], (y*n+x)*4);
    }
  }
  const map = new T.DataTexture(pixels, n, n);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Soft, pinched edges and a shallow indentation at the top of each cushion.
export function cushionGeometry(side) {
  const g = new T.SphereGeometry(1, 72, 48);
  const { position: p, uv } = g.attributes;
  const round = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.63);
  for (let i = 0; i < p.count; i++) {
    const x = round(p.getX(i)),
      y = round(p.getY(i)),
      z = round(p.getZ(i));
    const crease =
      Math.exp(-((x - 0.18 * side) ** 2) * 42) * Math.max(0, y) ** 6;
    const puff =
      0.113 * (1 - 0.47 * (x * x + y * y)) +
      0.009 * Math.cos(x * 24 + side * y * 7) * (x*x + y*y);
    p.setXYZ(i, x * 0.207, y * (side < 0 ? 0.211 : 0.165) - 0.041 * crease, z * puff);
    uv.setXY(i, x * 0.2, y * 0.2);
  }
  g.computeVertexNormals();
  return g;
}

function turned(kit, mat, x, y, z, profile, name) {
  const g = new T.LatheGeometry(
    profile.map(([r, v]) => new T.Vector2(r, v)),
    name === "Oval coffee table" ? 96 : 40,
  );
  kit.resources.add(g);
  const item = kit.shape(kit.decor, g, mat, x, y, z);
  item.name = name;
  return item;
}

function books(kit, x, y, z, angle = 0) {
  const { decor, box, green, cloth, material } = kit;
  const paper = material(0xe2d5b9, { roughness: 0.95 });
  const linen = material(0x965a3d, { roughness: 0.87, map: kit.textile });
  for (const [i, m] of [green, linen, cloth].entries()) {
    const w = 0.245 - i * 0.014;
    const book = new T.Group();
    book.position.set(x + [0, -.009, .003][i], y + i*.025, z + [0, .004, -.006][i]);
    book.rotation.y = angle + [0, -.082, .058][i];
    decor.add(book);
    box(book, m, -w/2+.002, .0125, 0, .005, .025, .168, .002).name = "Bound spine";
    for (const dy of [.009, .015])
      box(book, linen, 0, dy, .0801, w-.011, .00045, .0004).name = "Page signature";
    for (const [dy, h, cover] of [
      [0.0125, 0.017, false],
      [0.002, 0.004, true],
      [0.023, 0.004, true],
    ]) {
      box(
        book,
        cover ? m : paper,
        0, dy, 0,
        w - (cover ? 0 : 0.008),
        h,
        0.168 - (cover ? 0 : 0.008),
        0.001,
      );

      if (dy === 0.023 && i === 2 && angle === 0.19) {
        const print = new T.PlaneGeometry(w * 0.84, 0.096);
        kit.resources.add(print);
        const inset = kit.shape(book, print, kit.material(0xede0ca), 0, .0253, 0);
        inset.name = "Landscape monograph";
        inset.rotation.order = "YXZ";
        inset.rotation.x = -Math.PI / 2;
      }
    }
  }
}

// Hide the emitter just below the lip so the wood and ceramics catch the light.
function accent(kit, name, x, y, z, width, throwDepth, levels) {
  const light = new T.RectAreaLight(0xffd6a2, levels[0], width, 0.026);
  light.position.set(x, y, z);
  light.lookAt(x, y - 0.36, z - throwDepth);
  light.name = name;
  light.userData.levels = levels;
  kit.decor.add(light);
}

function displayCabinet(kit, x, z) {
  const { box, decor, timber, brass, material, porcelain, cloth, green } = kit;
  const bronze = material(0x453329, { metalness: 0.74, roughness: 0.38 });
  const fired = firedClay();
  kit.resources.add(fired);
  const glaze = material(0x587a70, {
    map: fired, bumpMap: fired, bumpScale: .00025, roughness: .19,
  });
  const walnut = material(0x483326, { roughness: 0.57 });
  box(decor, bronze, x, 0.038, z, 0.69, 0.076, 0.28, 0.004);
  box(decor, timber, x, 1.15, z - 0.156, 0.76, 2.16, 0.028);
  for (const side of [-1, 1]) {
    box(decor, timber, x + side * 0.366, 1.15, z, 0.028, 2.16, 0.34, 0.003);
    box(decor, timber, x + side * 0.176, 0.355, z + 0.152, 0.348, 0.51, 0.032, 0.003);
    box(decor, brass, x + side * 0.02, 0.49, z + 0.176, 0.008, 0.145, 0.016, 0.002);
  }
  const shelves = [0.085, 0.629, 0.995, 1.425, 1.92, 2.215];
  for (const y of shelves) {
    box(decor, timber, x, y, z, 0.704, 0.03, 0.338, 0.003);
    if (y < 0.99) continue;
    box(decor, bronze, x, y - 0.022, z + 0.149, 0.69, 0.014, 0.012);
    accent(kit, "Shelf wash", x, y - 0.025, z + 0.112, 0.626, 0.135, [19, 22, 31, 26]);
  }
  const base = shelves[1] + 0.015;
  let left = x - 0.31;
  for (const [i, w] of [0.036, 0.052, 0.029, 0.033, 0.061, 0.046].entries()) {
    const h = [0.258, 0.24, 0.203, 0.22, 0.278, 0.27][i];
    const front = z + 0.114 - (i % 3) * 0.008;
    const cover = [green, walnut, porcelain, cloth, bronze, green][i];
    box(decor, cover, left + w / 2, base + h / 2, front - 0.095, w, h, 0.19, 0.003);
    for (const dy of [0.023, h - 0.036])
      box(decor, brass, left + w / 2, base + dy, front, w - 0.005, 0.002, 0.001);
    left += w + 0.002;
  }
  const bowl = [[0,0],[0.048,0],[0.05,0.012],[0.084,0.028],[0.111,0.056],
    [0.12,0.082],[0.115,0.083],[0.1,0.053],[0.07,0.03],[0,0.021]];
  turned(kit, glaze, x + 0.16, base, z, bowl, "Glazed bowl");
  books(kit, x + 0.14, 1.01, z, -0.18);
  const bottle = [[0,0],[0.062,0],[0.064,0.012],[0.092,0.036],[0.102,0.082],
    [0.1,0.125],[0.079,0.163],[0.04,0.197],[0.031,0.219],[0.028,0.28],
    [0.033,0.286],[0.033,0.293],[0.025,0.293],[0.02,0.226],[0,0.19]];
  turned(kit, porcelain, x - 0.168, 1.01, z, bottle, "Porcelain bottle");
  turned(kit, glaze, x + 0.064, 1.44, z - 0.021, bottle, "Celadon vase")
    .scale.set(1.23, 1.3, 1.23);
  turned(kit, porcelain, x - 0.142, 1.44, z + 0.04, bottle, "Bud vase")
    .scale.set(0.65, 0.55, 0.65);
  turned(kit, walnut, x - 0.025, 1.935, z, bowl, "Carved bowl").scale.x = 1.62;
  kit.block(x, z, 0.76, 0.35);
}

function branches(kit, x, y, z) {
  const { decor, resources, shape, material, foliage } = kit;
  const bark = material(0x59442b, { roughness: 0.92 });
  const leaves = [foliage, ...[0xb9cc88, 0xe6dba2].map(color =>
    material(color, { map: foliage.map, side: T.DoubleSide, roughness: .62,
      bumpMap: foliage.map, bumpScale: .00032 }))];
  const leaf = new T.PlaneGeometry(1, 1, 8, 14);
  const { position, uv } = leaf.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = uv.getX(i) * 2 - 1, t = uv.getY(i);
    const width = Math.sin(Math.PI * t) ** 0.83;
    position.setXYZ(i, x * width + 0.22 * t * t, 2 * t - 1,
      0.28 * Math.abs(x) * width - 0.65 * t * t + 0.17 * x * t);
  }
  leaf.computeVertexNormals();
  const sprig = new T.Group();
  sprig.name = "Olive arrangement";
  sprig.position.set(x, y, z);
  sprig.scale.set(0.88, 0.77, 0.9);
  decor.add(sprig);
  resources.add(leaf);
  for (const [i, dx] of [-0.18, 0.06, 0.213].entries()) {
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0, -0.05, 0),
      new T.Vector3(dx * 0.13, 0.088, 0.012),
      new T.Vector3(dx * 0.63, 0.172, -0.035 * i),
      new T.Vector3(dx, [0.28, 0.363, 0.229][i], 0.048 * (i - 1)),
    ]);
    const stem = new T.TubeGeometry(path, 18, 0.0022, 5);
    resources.add(stem);
    shape(sprig, stem, bark, 0, 0, 0);
    for (let j = 0; j < 9; j++) {
      const p = path.getPoint(0.42 + j * 0.072);
      const blade = shape(sprig, leaf, leaves[(i+j)%3], p.x, p.y, p.z);
      blade.name = "Olive leaf";
      blade.scale.set(0.012 + 0.002 * Math.sin(i+j), 0.044 - 0.0019 * j, 0.016);
      blade.rotation.set(0.4 * Math.sin(j+i), 1.13 * j + i,
        (j % 2 ? 1 : -1) * (1.23 - .083*j + .16*Math.cos(i+j)));
      blade.translateY(blade.scale.y);
    }
  }
}

export function livingRoom(space, kit, sofa) {
  const {
    decor,
    box,
    disc,
    shape,
    material,
    resources,
    block,
    metal,
    timber,
    brass,
    porcelain,
    textile,
    obstacles,
  } = kit;
  const { width, depth, height, parts } = space.room;
  const back = -depth / 2;

  if (!sofa) return;
  const clear = (x, z, w, d, top = 2) =>
    Math.abs(x) + w / 2 < width / 2 &&
    Math.abs(z) + d / 2 < depth / 2 &&
    ![...parts, ...obstacles].some(
      (p) =>
        p.y < top &&
        Math.abs(x - p.x) < (w + p.width) / 2 + 0.035 &&
        Math.abs(z - p.z) < (d + p.depth) / 2 + 0.035,
    );
  // A continuous woven throw folds around the arm and hangs down its side.
  const throwMesh = new T.PlaneGeometry(1, 1, 56, 72);
  const { position, uv: coords } = throwMesh.attributes;
  // Trace the rounded arm from the backrest over the front and down.
  const drape = new T.CatmullRomCurve3([
    new T.Vector3(0.89, 0.718, -0.064),
    new T.Vector3(0.89, 0.709, 0.18),
    new T.Vector3(0.89, 0.705, 0.35),
    new T.Vector3(0.89, 0.687, 0.406),
    new T.Vector3(0.89, 0.638, 0.452),
    new T.Vector3(0.89, 0.515, 0.467),
    new T.Vector3(0.89, 0.248, 0.49),
  ]);
  const columns = 57;
  for (let row = 0; row <= 72; row++) {
    const t = row / 72;
    const p = drape.getPointAt(t);
    const tangent = drape.getTangentAt(t);
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column, u = column / (columns - 1);
      const x = u * 2 - 1;
      // Ease the unsupported sides around the arm rather than creasing the hem.
      const sag = Math.max(0, Math.abs(x) - 0.38) ** 1.7 * (1 - 0.78*t**3);
      // Gather at the bend, then let the folds fan out under gravity.
      const bend = Math.exp(-60 * (t - 0.55) ** 2);
      const phase = u + 0.048 * Math.sin(5*t + 2*x) + 0.04*x*t + 0.023*Math.sin(10*u + 3*t);
      const hem = Math.exp(-((t - 0.986) ** 2) * 7000);
      const ripple = (0.008 + 0.008*bend + 0.004*t) * Math.sin(17*phase)
        + 0.004 * Math.sin(31*phase - 3*t) + 0.002*Math.sin(53*u + 12*t)
        + bend * 0.004 * Math.sin(62*t + 10*x) + 0.003 * hem;
      const tail = t ** 6 * (0.032*x + 0.006*Math.sin(13*u) - 0.043*(1-x*x));
      position.setXYZ(i, p.x + x*(0.162 + 0.018*t) + 0.012*Math.sin(t*8 + x),
        p.y + tangent.z*ripple - sag*0.23 + tail,
        p.z - tangent.y*ripple + 0.013*Math.sin(x*4 + t*3)*t + 0.018*t**5);
      coords.setXY(i, u*0.36, t*0.98);
    }
  }
  settleThrow(position, columns);
  throwMesh.computeVertexNormals();
  // Bound hem follows the final simulated edge.
  const edge = Array.from({ length: columns }, (_, i) =>
    new T.Vector3().fromBufferAttribute(position, position.count - columns + i));
  const binding = new T.TubeGeometry(new T.CatmullRomCurve3(edge), 64, 0.002, 6);
  resources.add(binding);
  shape(decor, binding, material(0xb19b7b, { roughness: 1 }), sofa.x, 0, sofa.z).name = "Throw binding";
  resources.add(throwMesh);
  shape(
    decor,
    throwMesh,
    material(0xcdb99d, { map: textile, bumpMap: textile, bumpScale: 0.001, side: T.DoubleSide, roughness: 1 }),
    sofa.x,
    0,
    sofa.z,
  ).name = "Woven throw";
  const claySkin = firedClay();
  resources.add(claySkin);
  const rust = material(0xa6603d, { map: claySkin, bumpMap: claySkin,
    bumpScale: .00065, roughness: 0.74 });
  const dark = material(0x292622, { roughness: 0.67 });
  const tableZ = sofa.z + 1.27;
  if (clear(0, tableZ, 1.06, 0.69, 0.52)) {
    const rw = Math.min(2.74, width - 0.46),
      rd = Math.min(2.02, depth - 1.4);
    if (
      tableZ + rd / 2 < depth / 2 &&
      !parts.some(
        (p) =>
          p.y < 0.02 &&
          Math.abs(p.x) < (p.width + rw) / 2 &&
          Math.abs(p.z - tableZ) < (rd + p.depth) / 2,
      )
    ) {
      const pile = rugTexture();
      resources.add(pile);
      const wool = material(0xc9bba3, {
        map: pile, bumpMap: pile, bumpScale: 0.002, roughness: 1,
      });
      const rug = new T.BoxGeometry(rw, 0.014, rd);
      resources.add(rug);
      shape(decor, rug, wool, 0, 0.007, tableZ).name = "Woven area rug";
    }
    const polish = polishMap();
    resources.add(polish);
    const marble = material(0xe0d9ca, { roughness: 0.39, roughnessMap: polish });
    // Polished bullnose with planar stone UVs across the top and a narrow
    // eased edge. The grain continues around the edge instead of stretching.
    const slab = turned(kit, marble, 0, 0.366, tableZ, [
      [0, -0.027], [0.503, -0.027], [0.512, -0.025], [0.518, -0.02],
      [0.52, -0.014], [0.52, 0.018], [0.518, 0.023], [0.514, 0.026],
      [0.51, 0.027], [0, 0.027],
    ], "Oval coffee table");
    const { position: points, uv: stoneUV } = slab.geometry.attributes;
    for (let i = 0; i < points.count; i++) {
      const wrap = 1 + (0.027 - points.getY(i)) * 2;
      stoneUV.setXY(i, 0.5 + points.getX(i) * wrap * 0.8,
        0.5 + points.getZ(i) * wrap * 0.52);
    }
    slab.scale.z = 0.65;
    const rim = new T.TorusGeometry(0.518, 0.003, 8, 96);
    rim.rotateX(Math.PI / 2);
    resources.add(rim);
    shape(decor, rim, brass, 0, 0.35, tableZ).scale.z = 0.65;
    const pedestal = new T.CylinderGeometry(0.13, 0.143, 0.301, 224, 1, true);
    const pos = pedestal.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const theta = pedestal.attributes.uv.getX(i) * Math.PI * 2;
      const fluting = 1 - 0.036 * ((1 + Math.cos(28 * theta)) / 2) ** 2;
      pos.setXYZ(i, pos.getX(i) * fluting, pos.getY(i), pos.getZ(i) * fluting);
    }
    pedestal.computeVertexNormals();
    resources.add(pedestal);
    for (const side of [-1, 1]) {
      const x = side * 0.25;
      disc(decor, brass, x, 0.024, tableZ, 0.143, 0.021).scale.z = 1.32;
      shape(decor, pedestal, timber, x, 0.185, tableZ).scale.z = 1.32;
      // Recessed neck and matching upper brass collar below the slab.
      disc(decor, brass, x, 0.329, tableZ, 0.131, 0.009).scale.z = 1.32;
      disc(decor, dark, x, 0.336, tableZ, 0.124, 0.006).scale.z = 1.32;
    }
    books(kit, -0.16, 0.393, tableZ, 0.19);
    const vessel = turned(
      kit,
      rust,
      0.205,
      0.393,
      tableZ,
      [
        [0, 0],
        [0.056, 0],
        [0.059, 0.008],
        [0.078, 0.02],
        [0.093, 0.039],
        [0.1, 0.059],
        [0.1, 0.078],
        [0.094, 0.096],
        [0.083, 0.112],
        [0.071, 0.123],
        [0.045, 0.134],
        [0.043, 0.185],
        [0.034, 0.185],
        [0.032, 0.13],
        [0, 0.12],
      ],
      "Terracotta vase",
    );
    // Subtle wheel marks follow the clay, including the shoulder and foot.
    const clay = vessel.geometry;
    const rings = new T.SplineCurve(clay.parameters.points).getPoints(144);
    const thrown = new T.LatheGeometry(rings, 64);
    const vertices = thrown.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      const angle = Math.atan2(z, x);
      const ripple = 1 + 0.005 * Math.sin(y * 570 + 0.44 * Math.sin(angle)) +
        0.009 * Math.cos(3 * angle + y * 10);
      vertices.setXYZ(i, x * ripple, y + y * 0.006 * Math.sin(2 * angle), z * ripple);
    }
    thrown.computeVertexNormals();
    resources.add(thrown);
    vessel.geometry = thrown;
    resources.delete(clay);
    clay.dispose();
    branches(kit, 0.205, 0.578, tableZ);
    block(0, tableZ, 1.06, 0.69);
  }
  // Hang the print only on an uninterrupted rear wall.
  const rear = parts.find(
    (p) =>
      p.kind === "wall" &&
      p.width > 1.7 &&
      p.z < back + 0.23 &&
      p.y < 1 &&
      p.y + p.height > 2.06 &&
      p.width / 2 - Math.abs(p.x) > 0.82,
  );
  if (
    rear &&
    !parts.some(
      (p) =>
        p !== rear &&
        p.z - p.depth / 2 < back + 0.27 &&
        Math.abs(p.x) < 0.82 + p.width / 2 &&
        p.y < 2.06 &&
        p.y + p.height > 1,
    )
  ) {
    const z = rear.z + rear.depth / 2 + 0.029;
    if (height > 2.27 && rear.y + rear.height > 2.22 &&
        !parts.some((p) => p !== rear && p.y < 2.22 && p.y + p.height > 2.12 &&
          Math.abs(p.x) < p.width / 2 + 0.45 &&
          Math.abs(p.z - z - 0.10) < p.depth / 2 + 0.11)) {
      box(decor, brass, 0, 2.17, z, 0.115, 0.065, 0.056, 0.006);
      box(decor, brass, 0, 2.17, z + 0.089, 0.013, 0.013, 0.16, 0.004);
      box(decor, brass, 0, 2.17, z + 0.176, 0.86, 0.033, 0.043, 0.009);
      accent(kit, "Picture light", 0, 2.149, z + 0.176, 0.808, 0.088, [4, 7, 14, 10]);
    }
    // A stepped plaster bead gives the wall a shallow shadow reveal.
    if (rear.width / 2 - Math.abs(rear.x) > 1.055 && height > 2.5 &&
        rear.height + rear.y > 2.48 && !parts.some(p => p !== rear &&
          p.z - p.depth / 2 < back + 0.16 && Math.abs(p.x) < 1.055 + p.width / 2 &&
          p.y < 2.48 && p.y + p.height > 0.18)) {
      const bead = material(0xe1d7c7, { roughness: 0.84 });
      for (const [half, relief, gauge] of [[1.031, 0.011, 0.028], [1.004, 0.007, 0.009]]) {
        for (const sign of [-1, 1]) {
          box(decor, bead, sign * half, 1.32, z - 0.029 + relief / 2,
            gauge, half * 2 + 0.2 + gauge, relief, 0.003);
          box(decor, bead, 0, 1.32 + sign * (half + 0.1), z - 0.029 + relief / 2,
            half * 2 - gauge, gauge, relief, 0.003);
        }
      }
    }
    box(decor, timber, 0, 1.56, z, 1.61, 0.96, 0.052, 0.006);
    box(decor, porcelain, 0, 1.56, z + 0.03, 1.565, 0.915, 0.009);
    const canvas = new T.PlaneGeometry(1.428, 0.78);
    resources.add(canvas);
    shape(decor, canvas, material(0xf4efe6, {
      roughness: 0.86, bumpMap: textile, bumpScale: 0.00036,
    }), 0, 1.56, z + 0.036).name = "River study";
  }
  const lx = -1.32,
    lz = sofa.z + 0.21;
  if (clear(lx, lz, 0.5, 0.5, 1.76)) {
    disc(decor, metal, lx, 0.022, lz, 0.156, 0.044);
    disc(decor, brass, lx, 0.81, lz, 0.012, 1.58);
    linenShade(kit, lx, 1.53, lz, 1);
    const bulb = new T.PointLight(0xffc07a, 1.55, 2.65, 2);
    bulb.name = "Reading light";
    bulb.position.set(lx, 1.36, lz);
    decor.add(bulb);
    block(lx, lz, 0.48, 0.48);
  }
  const sx = 1.49,
    sz = back + 0.37;
  if (clear(sx, sz, 0.76, 0.35, 2.26) && height > 2.3) {
    displayCabinet(kit, sx, sz);
  }
  // Leave the camera and entry path clear of a low, wall-hung console.
  const mz = depth / 2 - 0.22;
  if (depth >= 3.9 && clear(0, mz, 1.94, 0.34, 1.88)) {
    const media = new T.Group();
    media.name = "Media wall";
    decor.add(media);
    box(media, timber, 0, 0.335, mz, 1.94, 0.31, 0.34, 0.012);
    for (const side of [-1, 0, 1])
      box(
        media,
        timber,
        side * 0.643,
        0.338,
        mz - 0.18,
        0.636,
        0.29,
        0.024,
        0.004,
      );
    box(media, dark, 0, 1.23, mz + 0.126, 1.48, 0.853, 0.053, 0.012);
    box(
      media,
      material(0x14171a, { roughness: 0.18, metalness: 0.49 }),
      0,
      1.23,
      mz + 0.097,
      1.45,
      0.819,
      0.008,
    );
    box(media, dark, 0, 0.53, mz - 0.03, 0.87, 0.079, 0.109, 0.018);
    block(0, mz, 1.94, 0.37);
  }
  windowDressing(space, kit);
}

export function windowDressing(space, kit) {
  const { height, parts } = space.room;
  const { box, decor, timber, metal, material, textile, resources, shape } = kit;
  for (const p of parts.filter(
    (p) => p.kind === "window" && p.depth > p.width && p.x < 0,
  )) {
    const reveal = p.x + p.width / 2;
    const middle = p.y + p.height / 2;
    box(decor, timber, reveal + 0.012, p.y + 0.014, p.z, 0.138, 0.039, p.depth, 0.005);
    if (p.depth >= 1.8) {
      for (const side of [-1, 1])
        box(decor, metal, reveal, middle, p.z + side * p.depth / 6,
          0.057, p.height, 0.031, 0.003).name = "Window mullion";
      box(decor, metal, reveal, p.y + p.height * 0.74, p.z,
        0.054, 0.026, p.depth, 0.002);
    }
    box(decor, metal, p.x + 0.2, height - 0.024, p.z, 0.036, 0.033, p.depth, 0.004);
    // A separate voile layer transmits the softbox while the heavier
    // side drapes frame the opening. Keep the hem clear of the sill.
    const voile = material(0xfaf4e9, {
      map: textile, transparent: true, opacity: 0.76, side: T.DoubleSide,
      emissive: 0xfff6e5, emissiveIntensity: 0.64, roughness: 0.96,
    });
    const sheer = new T.PlaneGeometry(p.depth, height - 0.06, 192, 24);
    const verts = sheer.attributes.position;
    const pleatTint = [];
    for (let i = 0; i < verts.count; i++) {
      const u = sheer.attributes.uv.getX(i), v = sheer.attributes.uv.getY(i);
      const phase = u * 38 * Math.PI + 0.85 * Math.sin(u * 27 + v * 2.8);
      const transmission = 0.75 + 0.19 * Math.cos(phase + 0.6) + 0.045 * Math.cos(phase*2);
      // Cooler light toward the head, warm reflected light near the floor.
      const sky = Math.exp(-5*(v-0.73)**2 - 2*(u-0.48)**2);
      const light = transmission * (0.38 + 0.52*sky);
      pleatTint.push(light, light*(0.91+0.09*v), light*(0.82+0.23*v), 1);
      verts.setZ(i, 0.021 * Math.sin(phase) + 0.004 * Math.cos(2 * phase) +
        0.009 * Math.sin(11 * u + 5 * v));
    }
    sheer.setAttribute("color", new T.Float32BufferAttribute(pleatTint, 4));
    voile.vertexColors = true;
    sheer.computeVertexNormals();
    resources.add(sheer);
    const panel = shape(decor, sheer, voile, p.x + 0.168, height / 2, p.z);
    panel.name = "Voile diffuser";
    panel.rotation.y = Math.PI / 2;
    panel.castShadow = false;
    const curtain = material(0xe7dac4, {
      map: textile,
      side: T.DoubleSide,
      bumpMap: textile, bumpScale: 0.0011,
      roughness: 1,
    });
    for (const side of [-1, 1]) {
      const g = new T.PlaneGeometry(
        Math.min(0.54, p.depth * 0.22),
        height - 0.08,
        96,
        32,
      );
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = g.attributes.uv.getX(i),
          v = g.attributes.uv.getY(i);
        pos.setXYZ(
          i,
          pos.getX(i) * (1.24 - 0.35 * v) + 0.022 * Math.sin(v * 5 + side),
          pos.getY(i) + 0.011 * (1 - v) ** 8 * Math.cos(37 * u),
          (0.061 + 0.017 * v) * Math.cos(u * 29 + side * 0.76 * Math.sin(4 * v + 8 * u)) +
            0.013 * Math.sin(v * 6 + u * 12) +
            0.014 * Math.sin(58 * u + 2 * v) + 0.013 * Math.sin(76 * u) * (1-v)**5,
        );
      }
      g.computeVertexNormals();
      resources.add(g);
      shape(
        decor,
        g,
        curtain,
        p.x + 0.329,
        height / 2,
        p.z + side * (p.depth / 2 - 0.1),
      ).rotation.y = Math.PI / 2;
    }
  }
}

export function diningDetails(kit) {
  const {
    decor,
    box,
    disc,
    brass,
    cloth,
    porcelain,
    glass,
    green,
    material,
    resources,
    shape,
  } = kit;
  const runner = material(0xa3987c, { map: kit.textile, roughness: 0.96 });
  box(decor, runner, 4.25, 0.797, 0.65, 0.34, 0.005, 2.01, 0.002);
  for (const side of [-1, 1])
    for (const z of [0.15, 1.15]) {
      const x = 4.25 + side * 0.34;
      turned(
        kit,
        porcelain,
        x,
        0.795,
        z,
        [
          [0, 0.003],
          [0.085, 0.003],
          [0.137, 0.022],
          [0.138, 0.026],
          [0.126, 0.026],
          [0.083, 0.009],
          [0, 0.009],
        ],
        "Dinner plate",
      );
      box(decor, cloth, x, 0.815, z, 0.151, 0.017, 0.089, 0.007).rotation.y =
        0.085 * side;
      for (const dir of [-1, 1]) {
        const place = z + dir * 0.171;
        box(
          decor,
          brass,
          x + side * 0.03,
          0.8,
          place,
          0.128,
          0.008,
          0.013,
          0.003,
        );
        if (dir > 0)
          box(
            decor,
            brass,
            x - side * 0.072,
            0.802,
            place,
            0.094,
            0.009,
            0.022,
            0.004,
          );
        else
          for (let i = 0; i < 4; i++)
            box(
              decor,
              brass,
              x - side * 0.064,
              0.8,
              place + (i - 1.5) * 0.006,
              0.066,
              0.005,
              0.003,
            );
      }
      turned(
        kit,
        glass,
        x - side * 0.17,
        0.796,
        z + side * 0.212,
        [
          [0, 0],
          [0.037, 0],
          [0.04, 0.11],
          [0.037, 0.11],
          [0.033, 0.009],
          [0, 0.009],
        ],
        "Water tumbler",
      );
    }
  turned(
    kit,
    green,
    4.25,
    0.8,
    0.65,
    [
      [0, 0],
      [0.075, 0],
      [0.117, 0.097],
      [0.11, 0.161],
      [0.049, 0.225],
      [0.045, 0.27],
      [0.035, 0.27],
      [0, 0.19],
    ],
    "Dining centrepiece",
  );
  const leaf = new T.SphereGeometry(1, 10, 6);
  resources.add(leaf);
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4;
    const stem = disc(
      decor,
      green,
      4.25 + 0.062 * Math.sin(a),
      1.192,
      0.65 + 0.062 * Math.cos(a),
      0.003,
      0.36,
    );
    stem.rotation.order = "YXZ";
    stem.rotation.set(0.39, a, 0);
    for (let i = 0; i < 5; i++) {
      const t = 0.072 + i * 0.023;
      const m = shape(
        decor,
        leaf,
        kit.foliage,
        4.25 + t * Math.sin(a),
        1.16 + i * 0.047,
        0.65 + t * Math.cos(a),
      );
      m.scale.set(0.024, 0.006, 0.064);
      m.rotation.set(-0.54, a + (i % 2 ? 1 : -1) * 0.8, 0, "YXZ");
    }
  }
  const pendant = new T.PointLight(0xffd6a1, 1.8, 2.55, 2);
  pendant.name = "Dining light";
  pendant.position.set(4.25, 1.87, 0.65);
  decor.add(pendant);
}

function linenShade({ decor, shape, textile, material, resources }, lx, y, lz, scale) {
    const shade = material(0xffe1aa, {
      map: textile,
      side: T.DoubleSide,
      emissive: 0xffc581,
      emissiveIntensity: 0.5,
    });
    const pleats = new T.CylinderGeometry(0.148, 0.232, 0.32, 112, 1, true);
    const p = pleats.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = (i % 113) % 2 ? 1 : 0.956;
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    pleats.computeVertexNormals();
    resources.add(pleats);
    const mesh = shape(decor, pleats, shade, lx, y, lz);
    mesh.name = "Pleated linen shade";
    mesh.scale.setScalar(scale);
}

export function dressBed(kit, x, z, room) {
  const { decor, box, timber, shape, material, textile, resources, block } = kit;
  const linen = color => material(color, {
    map: textile, bumpMap: textile, bumpScale: .00065, roughness: .96,
  });
  const cotton = linen(0xfff5de), moss = linen(0x78846a), flax = linen(0xb69a79);
  box(decor, timber, x, .16, z, 1.5, .28, 1.98, .025);
  box(decor, timber, x, .294, z, 1.69, .095, 2.14, .018);
  for (let i = -3; i <= 3; i++)
    box(decor, flax, x+i*.24, .84, z-1.01, .238, 1.08, .12, .043).name = "Channel headboard";
  box(decor, cotton, x, .475, z+.046, 1.64, .27, 1.98, .081);
  for (const side of [-1, 1]) {
    const pillow = paddedPanel(.75, .44, .17, .079, side);
    resources.add(pillow);
    const item = shape(decor, pillow, cotton, x+side*.392, .795, z-.72);
    item.name = "Linen pillow";
    item.rotation.set(-.43, -.036*side, .024*side);
    const bolster = cushionGeometry(side);
    resources.add(bolster);
    shape(decor, bolster, flax, x+side*.31, .781, z-.465).rotation.x = -.24;
  }
  // Wrap the fabric over the mattress. Preserve the cloth thickness along
  // the curved edge by bending both faces around the same seam.
  function layer(depth, thickness, center, height, finish, name) {
    const g = paddedPanel(1.84, thickness, depth, thickness * .46, 1, true);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getZ(i) + center;
      const ripple = .008*Math.sin(16*u + 3*Math.sin(4*v)) +
        .004*Math.sin(39*u - 7*v + Math.sin(9*v)) +
        .002*Math.cos(75*u + 23*v);
      const crease = .021*Math.exp(-((v-.53+.24*u+.052*Math.sin(8*u))**2)/.002);
      const edge = Math.max(0, Math.abs(u)-.77);
      const angle = Math.min(Math.PI/2, edge/.069);
      const radius = .069 + pos.getY(i);
      const width = Math.min(.77, Math.abs(u)) + radius*Math.sin(angle);
      const drop = .069 - radius*Math.cos(angle) + Math.max(0,edge-.069*Math.PI/2);
      pos.setXYZ(i, Math.sign(u)*width, ripple-crease-drop, v-center+.007*Math.sin(13*u+v));
    }
    g.computeVertexNormals();
    resources.add(g);
    shape(decor, g, finish, x, height, z+center).name = name;
  }
  layer(1.34, .088, .376, .657, moss, "Woven duvet");
  layer(.265, .034, -.156, .718, cotton, "Folded linen");
  block(x, z, 1.7, 2.15);
  const { disc, brass, porcelain, obstacles } = kit;
  for (const side of [-1, 1]) {
    const nx = x + side * 1.18, nz = z - .79;
    if (Math.abs(nx) + .27 >= room.width / 2 || Math.abs(nz) + .24 >= room.depth / 2 ||
        [...room.parts, ...obstacles].some(p => p.y < 1.1 &&
          Math.abs(nx - p.x) < p.width / 2 + .265 &&
          Math.abs(nz - p.z) < p.depth / 2 + .235)) continue;
    box(decor, timber, nx, .19, nz, .35, .38, .32, .014);
    box(decor, timber, nx, .435, nz, .46, .16, .4, .012);
    box(decor, brass, nx, .435, nz + .207, .12, .009, .017, .003);
    disc(decor, porcelain, nx, .62, nz, .063, .21, .098);
    disc(decor, brass, nx, .765, nz, .014, .08);
    linenShade(kit, nx, .89, nz, .72);
    const light = new T.PointLight(0xffca90, .36, 1.35, 2);
    light.position.set(nx, .89, nz);
    decor.add(light);
    block(nx, nz, .46, .4);
  }
}

export function dressVanity(room, kit) {
  const { decor, box, disc, porcelain, brass, material, shape, resources } = kit;
  const top = room.parts.find(p => p.kind === "worktop" && p.width >= 1.08 && p.depth >= .55 && p.z < 0);
  if (!top) return;
  const { x, z } = top, y = top.y + top.height;
  if (room.height < y + .36 || room.parts.some(p => p !== top && p.y < y+.36 &&
    p.y+p.height > y+.001 && Math.abs(p.x-x) < p.width/2+.51 &&
    Math.abs(p.z-z) < p.depth/2+.25)) return;
  turned(kit, porcelain, x,y,z+.048, [
    [0,0],[.12,0],[.124,.009],[.164,.043],[.2,.11],[.204,.135],
    [.202,.14],[.192,.14],[.187,.115],[.151,.057],[.1,.026],[0,.023],
  ], "Vessel basin").scale.x = 1.34;
  disc(decor, brass, x,y+.028,z+.048,.028,.006);
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0,0,0), new T.Vector3(0,.22,0),
    new T.Vector3(0,.29,.028), new T.Vector3(0,.29,.146),
    new T.Vector3(0,.25,.17),
  ]);
  const tap = new T.TubeGeometry(path, 36, .013, 16);
  resources.add(tap);
  shape(decor,tap,brass,x,y,z-.213).name = "Basin mixer";
  disc(decor,brass,x,y+.015,z-.213,.031,.03);
  box(decor,brass,x+.032,y+.117,z-.213,.065,.013,.017,.005);
  const amber = material(0x70462f, { roughness: .25 });
  disc(decor,amber,x+.38,y+.079,z-.065,.041,.158);
  disc(decor,brass,x+.38,y+.174,z-.065,.016,.032);
  box(decor,brass,x+.362,y+.193,z-.065,.061,.009,.013,.004);
  const splash = room.parts.find(p => p.kind === "backsplash" && p.height >= 1.2 &&
    p.width >= .8 && Math.abs(p.x-x) < .05 && Math.abs(p.y-y) < .02 && p.z < z);
  if (!splash) return;
  const face = splash.z + splash.depth / 2;
  const mirror = material(0xdbe0df, { metalness: 1, roughness: .065 });
  for (const [r, finish, offset] of [[.37, brass, .016], [.359, mirror, .034]]) {
    const panel = new T.CylinderGeometry(r,r,.022,80);
    resources.add(panel);
    const item = shape(decor,panel,finish,x,y+.779,face+offset);
    item.rotation.x = Math.PI/2;
    item.name = finish === mirror ? "Vanity mirror" : "Mirror frame";
  }
}

export function cafeSetting(kit, x, z, side) {
  const { decor, shape, resources, porcelain, material } = kit;
  turned(kit, porcelain, x,.733,z, [[0,0],[.05,0],[.086,.01],[.086,.014],[.053,.009],[0,.009]], "Saucer");
  turned(kit, porcelain, x,.742,z, [[0,0],[.032,0],[.041,.025],[.045,.084],
    [.041,.084],[.038,.066],[.029,.014],[0,.012]], "Porcelain cup");
  const handle = new T.TorusGeometry(.024,.0045,8,24);
  resources.add(handle);
  shape(decor,handle,porcelain,x+side*.052,.787,z);
  kit.disc(decor,material(0x412516,{roughness:.22}),x,.811,z,.039,.002);
}
