import { fixtureLevel, lightingPresets } from "./light-presets";
import { dressBed, dressVanity, cafeSetting, windowDressing, paddedPanel, cushionGeometry, livingRoom, diningDetails } from "./interiors";
import { buildExterior } from "./exterior";
import { breakfast } from "./courtyard";
import { leafMap, landscape } from "./details";
import { furnishings } from "./furnishings";
import * as T from "three";
import { metricBox } from "@/lib/kitchen-rendering/geometry";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadPlant } from "@/lib/kitchen-rendering/staging";
import { acquireMaterial } from "@/lib/kitchen-rendering/surface-materials";
import {
  cabinetFinishes,
  floorFinishes,
  worktopFinishes,
} from "@/lib/product-assets/materials";

export const terrace = { width: 9.2, depth: 2.8, x: 1.45, z: 6.12 };

function loadSalon() {
  return new GLTFLoader().loadAsync("/models/salon.glb");
}

export function buildEnvironment(space, refresh, sofaLoader = typeof document === "undefined" ? null : loadSalon) {
  const root = new T.Group(),
    decor = new T.Group(),
    shell = new T.Group(),
    slider = new T.Group(),
    roof = new T.Group();
  root.add(shell, decor);
  shell.add(slider, roof);
  const obstacles = [],
    resources = new Set(),
    releases = [],
    plants = [];
  let disposed = false;
  const cutaways = [];
  const outdoor = space && ["Balcony", "Terrace"].includes(space.type);
  const material = (color, options = {}) => {
    const m = new T.MeshStandardMaterial({
      color,
      roughness: 0.76,
      ...options,
    });
    resources.add(m);
    return m;
  };
  const plaster = material(0xede5d6),
    trim = material(0xf3eee5),
    metal = material(0x332f2a, { metalness: 0.65, roughness: 0.32 }),
    timber = material(0x714a32),
    stone = material(0xd5bfa2),
    cloth = material(0xd5c5aa),
    green = material(0x62684c),
    brass = material(0xc5995c, { metalness: 0.75, roughness: 0.31 }),
    porcelain = material(0xf3e9d6, { roughness: 0.24 }),
    glass = material(0xcae0de, {
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0.5,
    }),
    glow = material(0xffe2ba, { emissive: 0xffcc89, emissiveIntensity: 1.3 });
  // A repeating physical weave, scaled by the metre-space UVs on upholstery.
  const data = new Uint8Array(128 * 128 * 4);
  let seed = 9;
  for (let i = 0; i < 128 * 128; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = i % 128,
      y = Math.floor(i / 128);
    const thread = ((x >> 2) + (y >> 2)) % 2 ? x : y;
    const value =
      202 +
      Math.round(
        26 * Math.sin(thread * Math.PI * 0.5) + (24 * seed) / 4294967296,
      );
    data.set([value, value, value, 255], 4 * i);
  }
  const textile = new T.DataTexture(data, 128, 128);
  textile.wrapS = textile.wrapT = T.RepeatWrapping;
  textile.repeat.set(13, 13);
  textile.generateMipmaps = true;
  textile.minFilter = T.LinearMipmapLinearFilter;
  textile.magFilter = T.LinearFilter;
  textile.needsUpdate = true;
  resources.add(textile);
  cloth.map = textile;
  cloth.bumpMap = textile;
  cloth.bumpScale = 0.00045;
  const geometry = new Map();
  function shape(parent, g, m, x, y, z) {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow =
      m !== glass && m !== glow && parent !== shell && parent !== roof;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(parent, m, x, y, z, w, h, d, r = 0) {
    const key = [w, h, d, r].join();
    if (!geometry.has(key)) geometry.set(key, metricBox(w, h, d, r));
    return shape(parent, geometry.get(key), m, x, y, z);
  }
  function disc(parent, m, x, y, z, r, h, lower = r) {
    const key = "round" + [r, h, lower].join();
    if (!geometry.has(key))
      geometry.set(key, new T.CylinderGeometry(r, lower, h, 40));
    return shape(parent, geometry.get(key), m, x, y, z);
  }
  function block(x, z, width, depth) {
    obstacles.push({ x, z, width, depth, y: 0 });
  }
  const veins = leafMap();
  resources.add(veins);
  const foliage = material(0xffffff, {
    map: veins,
    side: T.DoubleSide,
    roughness: 0.52,
    bumpMap: veins,
    bumpScale: 0.00035,
  });
  function plant(x, z, h) {
    const planter = new T.Group();
    planter.position.set(x, 0, z);
    planter.scale.setScalar(h / 1.48);
    decor.add(planter);
    plants.push(planter);
    const pot = disc(planter, stone, 0, 0.21, 0, 0.2, 0.42, 0.155);
    const leaves = new T.Group();
    planter.add(leaves);
    const blade = new T.PlaneGeometry(0.105, 0.85, 6, 18);
    resources.add(blade);
    const pos = blade.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const v = blade.attributes.uv.getY(i),
        x = pos.getX(i);
      pos.setXYZ(
        i,
        x * (0.12 + Math.sin(Math.PI * v) ** 0.65),
        0.4 + 0.85 * v,
        0.23 * v * v + Math.abs(x) * 0.37,
      );
    }
    blade.computeVertexNormals();
    for (let i = 0; i < 15; i++) {
      const leaf = shape(leaves, blade, foliage, 0, 0, 0);
      leaf.rotation.order = "YXZ";
      leaf.rotation.y = i * 2.4;
      leaf.rotation.x = (i % 5) * 0.095;
      leaf.scale.y = 0.83 + (i % 4) * 0.12;
    }
    planter.userData.placeholder = [pot, leaves];
    block(x, z, (0.42 * h) / 1.48, (0.42 * h) / 1.48);
  }
  function chair(x, z, angle) {
    const group = new T.Group();
    group.position.set(x, 0, z);
    group.rotation.y = angle;
    decor.add(group);
    box(group, cloth, 0, 0.445, 0, 0.48, 0.104, 0.47, 0.05);
    const back = new T.BoxGeometry(0.49, 0.344, 0.07, 28, 8, 2);
    const pos = back.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / 0.245,
        v = pos.getY(i) / 0.172;
      pos.setXYZ(
        i,
        pos.getX(i) * (1 - 0.07 * v ** 6),
        pos.getY(i) - 0.022 * u * u,
        pos.getZ(i) + 0.066 * u * u - 0.024 * v,
      );
    }
    back.computeVertexNormals();
    resources.add(back);
    shape(group, back, cloth, 0, 0.69, -0.209).name = "Curved chair back";
    box(group, timber, 0, 0.392, 0, 0.457, 0.035, 0.443, 0.015);
    for (const side of [-1, 1])
      box(
        group,
        timber,
        side * 0.173,
        0.57,
        -0.211,
        0.024,
        0.322,
        0.032,
        0.008,
      ).rotation.x = -0.095;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const leg = disc(
          group,
          timber,
          0.18 * a,
          0.21,
          0.175 * b,
          0.025,
          0.42,
          0.016,
        );
        leg.rotation.set(-0.09 * b, 0, 0.09 * a);
      }
  }
  function cafe(x, z) {
    disc(decor, timber, x, 0.71, z, 0.32, 0.045);
    disc(decor, metal, x, 0.35, z, 0.04, 0.7);
    disc(decor, metal, x, 0.018, z, 0.23, 0.035);
    for (const side of [-1, 1]) {
      chair(x, z + 0.55 * side, side < 0 ? 0 : Math.PI);
      cafeSetting(kit, x, z + 0.17 * side, side);
    }
    block(x, z, 0.74, 1.64);
  }
  function curtains(parent, x, z, height) {
    for (let i = 0; i < 10; i++)
      box(
        parent,
        cloth,
        x + i * 0.045,
        height / 2,
        z + 0.029 * Math.sin(i * 2.5),
        0.06,
        height - 0.04,
        0.075,
        0.025,
      );
  }
  let salon;
  function seating(x, z) {
    const first = decor.children.length;
    // Coarser yarn and grazing-angle sheen keep the fabric distinct at room scale.
    const weave = textile.clone();
    weave.repeat.set(2.25, 2.25);
    const fibres = data.slice();
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const i = (y * 128 + x) * 4;
        const slub = 14 * Math.sin(y * y * 1.03) + 9 * Math.sin(x * x * 0.76 + Math.sin(y * 0.22));
        const value = Math.min(255, 201 + slub + 0.7 * (data[i] - 214) + 22 * Math.sin(i * i * 0.013));
        fibres.fill(value, i, i + 3);
      }
    }
    weave.source = new T.TextureSource({ data: fibres, width: 128, height: 128 });
    weave.needsUpdate = true;
    resources.add(weave);
    const upholstery = new T.MeshPhysicalMaterial({
      name: "Sofa • woven petrol blue",
      color: 0x476971,
      map: weave,
      bumpMap: weave,
      bumpScale: 0.0012,
      roughness: 0.96,
      specularIntensity: 0.18,
      sheen: 0.55,
      sheenColor: 0xb4cfca,
      sheenRoughness: 0.85,
    });
    const pillow = upholstery.clone();
    pillow.name = "Sofa • ochre cushions";
    pillow.color.set(0xc58a52);
    pillow.sheenColor.set(0xffdfb3);
    resources.add(upholstery);
    resources.add(pillow);

    // Tailored piping around the upper edge of each seat cushion.
    const outline = new T.Shape();
    const w = 0.395,
      d = 0.33,
      r = 0.056;
    outline.moveTo(-w + r, -d);
    outline.lineTo(w - r, -d);
    outline.quadraticCurveTo(w, -d, w, -d + r);
    outline.lineTo(w, d - r);
    outline.quadraticCurveTo(w, d, w - r, d);
    outline.lineTo(-w + r, d);
    outline.quadraticCurveTo(-w, d, -w, d - r);
    outline.lineTo(-w, -d + r);
    outline.quadraticCurveTo(-w, -d, -w + r, -d);
    const seam = new T.TubeGeometry(
      new T.CatmullRomCurve3(
        outline
          .getPoints(8)
          .slice(0, -1)
          .map(({ x, y }) => new T.Vector3(x, 0, y * (1 + 0.036 * (1 - (x / w) ** 2)))),
        true,
      ),
      128,
      0.004,
      6,
      true,
    );
    resources.add(seam);
    const piping = material(0x34515a, { roughness: 0.98 });
    box(decor, timber, x, 0.165, z, 1.85, 0.15, 0.78, 0.035);
    box(decor, upholstery, x, 0.54, z - 0.32, 1.86, 0.68, 0.18, 0.078);
    for (const side of [-1, 1]) {
      shape(decor, seam, piping, x + side * 0.404, 0.386, z + 0.065);
      box(decor, upholstery, x + side * 0.89, 0.425, z, 0.16, 0.52, 0.84, 0.07);
      const seat = paddedPanel(0.8, 0.2, 0.67, 0.062, side, true);
      const back = paddedPanel(0.792, 0.49, 0.21, 0.082, side);
      resources.add(seat);
      resources.add(back);
      shape(decor, seat, upholstery, x + side * 0.404, 0.33, z + 0.065);
      shape(decor, back, upholstery, x + side * 0.4, 0.655, z - 0.144)
        .rotation.set(-0.15, -side * 0.018, side * 0.012);
      const cushion = cushionGeometry(side);
      resources.add(cushion);
      const scatter = shape(
        decor,
        cushion,
        pillow,
        x + (side < 0 ? -0.58 : 0.51),
        side < 0 ? 0.617 : 0.579,
        z + 0.117,
      );
      scatter.name = "Soft scatter cushion";
      scatter.rotation.set(-0.23, side * 0.22, side * (side < 0 ? 0.2 : 0.11));
      for (const end of [-1, 1])
        disc(
          decor,
          timber,
          x + side * 0.805,
          0.054,
          z + end * 0.302,
          0.038,
          0.108,
          0.028,
        );
    }
    if (space?.type === "Living room" || space?.type === "Terrace")
      salon = { x, z, weave, placeholder: decor.children.slice(first) };
    block(x, z, 1.96, 0.88);
  }
  function downlights(width, depth, height) {
    for (const x of [-width * 0.31, width * 0.31])
      for (const z of [-depth * 0.32, depth * 0.32]) {
        disc(roof, metal, x, height - 0.009, z, 0.064, 0.015);
        disc(roof, glow, x, height - 0.02, z, 0.048, 0.01);
      }
  }
  const kit = {
    decor,
    box,
    disc,
    shape,
    material,
    resources,
    block,
    stone,
    metal,
    timber,
    brass,
    cloth,
    porcelain,
    textile,
    obstacles,
    green,
    glass,
    foliage,
  };
  if (!space) {
    // Complete the existing kitchen shell and open its front onto the terrace.
    box(shell, plaster, 4.32, 1.4, -1.99, 3.11, 2.8, 0.14);
    box(shell, trim, 4.32, 0.062, -1.91, 3.11, 0.124, 0.025);
    box(shell, plaster, -3.22, 1.405, 4.22, 0.16, 2.81, 1.04);
    box(shell, trim, -3.125, 0.062, 4.22, 0.03, 0.124, 1.04);
    for (const z of [-1.72, 4.34])
      box(shell, plaster, 5.98, 1.405, z, 0.16, 2.81, 0.78);
    for (const y of [0.14, 2.66])
      box(shell, plaster, 5.98, y, 1.3, 0.16, 0.3, 5.3);
    for (let i = 0; i < 5; i++)
      box(shell, metal, 5.96, 1.4, -1.34 + i * 1.32, 0.08, 2.38, 0.043);
    box(shell, glass, 5.97, 1.4, 1.3, 0.018, 2.33, 5.26);
    for (const [x, w] of [
      [-2.12, 2.04],
      [3.5, 4.8],
    ]) {
      box(slider, glass, x, 1.35, 4.7, w, 2.7, 0.016);
      for (const side of [-1, 1])
        box(slider, metal, x + (side * w) / 2, 1.36, 4.7, 0.05, 2.72, 0.075);
    }
    for (const x of [2.7, 4.3])
      box(slider, metal, x, 1.36, 4.7, 0.044, 2.72, 0.06);
    for (const y of [0.013, 2.72])
      box(slider, metal, 1.4, y, 4.7, 9.08, 0.026, 0.12);
    curtains(slider, -3.05, 4.54, 2.77);
    curtains(slider, 5.4, 4.54, 2.77);
    for (const x of [-3.1, 6])
      box(shell, plaster, x, 0.57, 6.13, 0.12, 1.14, 2.82);
    box(shell, stone, 1.45, -0.086, 6.12, 9.2, 0.17, 2.8);
    box(shell, stone, 1.45, -0.715, 6.12, 9.19, 1.1, 2.78);
    for (const x of [-3.1, 6])
      box(shell, stone, x, 1.153, 6.13, 0.17, 0.04, 2.84, 0.005);
    downlights(7.9, 5.6, 2.81);
    // Dining area. Leave the path from the island to the open doors clear.
    box(decor, green, 4.25, 0.009, 0.65, 2.72, 0.017, 3.22, 0.008);
    box(decor, timber, 4.25, 0.762, 0.65, 1.08, 0.065, 2.04, 0.03);
    for (const side of [-1, 1]) {
      disc(decor, timber, 4.25, 0.375, 0.65 + side * 0.57, 0.17, 0.73, 0.26);
      for (const z of [0.15, 1.15]) {
        chair(4.25 + side * 0.79, z, side < 0 ? Math.PI / 2 : -Math.PI / 2);
      }
    }
    diningDetails(kit);
    block(4.25, 0.65, 2.1, 2.1);
    disc(decor, metal, 4.25, 2.43, 0.65, 0.008, 0.76);
    disc(decor, brass, 4.25, 2.02, 0.65, 0.14, 0.19, 0.36);
    disc(decor, glow, 4.25, 1.918, 0.65, 0.335, 0.012);
    // A recessed timber shelving bay connects the refrigerator to the dining wall.
    box(decor, timber, 3.1, 1.23, -1.85, 0.6, 2.46, 0.045);
    for (const x of [2.79, 3.41])
      box(decor, timber, x, 1.23, -1.67, 0.036, 2.46, 0.42);
    for (let i = 0; i < 6; i++) {
      const y = 0.35 + i * 0.41;
      box(decor, timber, 3.1, y, -1.67, 0.61, 0.032, 0.42);
      if (i === 5) continue;
      box(decor, glow, 3.1, y + 0.388, -1.56, 0.52, 0.006, 0.008);
      if (i === 1 || i === 3) {
        for (let j = 0; j < 5; j++)
          box(
            decor,
            [cloth, green, metal, timber, porcelain][j],
            3.0 + j * 0.045,
            y + 0.122,
            -1.6,
            0.041,
            0.212,
            0.172,
            0.002,
          );
        continue;
      }
      for (let j = 0; j < 3; j++) {
        const h = 0.13 + 0.045 * ((j + i) % 3);
        disc(
          decor,
          i % 2 ? stone : porcelain,
          2.94 + 0.16 * j,
          y + 0.016 + h / 2,
          -1.63,
          0.052,
          h,
          0.067,
        );
        disc(decor, brass, 2.94 + 0.16 * j, y + 0.022 + h, -1.63, 0.056, 0.012);
      }
    }
    block(3.1, -1.67, 0.66, 0.44);
    breakfast({
      decor,
      box,
      disc,
      shape,
      material,
      resources,
      timber,
      porcelain,
      metal,
      cloth,
    });
    for (const x of [3.98, 4.86]) {
      box(decor, timber, x, 1.58, -1.89, 0.77, 1.16, 0.045);
      box(decor, porcelain, x, 1.58, -1.862, 0.714, 1.104, 0.014);
      const print = landscape(x > 4);
      resources.add(print);
      const canvas = new T.PlaneGeometry(0.63, 0.945);
      resources.add(canvas);
      shape(
        decor,
        canvas,
        material(0xffffff, {
          map: print,
          roughness: 0.91,
          bumpMap: textile,
          bumpScale: 0.00022,
        }),
        x,
        1.58,
        -1.854,
      ).name = "Canvas landscape";
    }
  } else {
    const r = space.room;
    if (!outdoor) {
      box(roof, trim, 0, r.height + 0.05, 0, r.width, 0.1, r.depth);
      downlights(r.width, r.depth, r.height);
      // Complete only unobserved boundaries. Never cover a known door gap or glazing.
      for (const axis of ["x", "z"])
        for (const sign of [-1, 1]) {
          const side = axis === "x",
            edge = (side ? r.width : r.depth) / 2;
          if (
            space.doors?.some(p=>sign*p[axis]+(side?p.width:p.depth)/2>edge-.26) ||
            r.parts.some(
              (p) =>
                (p.kind === "wall" || p.kind === "window") &&
                (side ? p.depth >= p.width : p.width >= p.depth) &&
                sign * p[axis] + (side ? p.width : p.depth) / 2 > edge - 0.26,
            )
          )
            continue;
          const group = new T.Group();
          decor.add(group);
          const x = side ? sign * (edge + 0.06) : 0,
            z = side ? 0 : sign * (edge + 0.06);
          box(
            group,
            plaster,
            x,
            r.height / 2,
            z,
            side ? 0.12 : r.width,
            r.height,
            side ? r.depth : 0.12,
          );
          box(
            group,
            trim,
            side ? sign * (edge - 0.01) : 0,
            0.055,
            side ? 0 : sign * (edge - 0.01),
            side ? 0.02 : r.width,
            0.11,
            side ? r.depth : 0.02,
          );
          cutaways.push({ axis, sign, edge, group });
        }
    }
    for (const p of r.parts) {
      if (p.kind !== "wall" || p.y > 0.02) continue;
      const side = p.depth > p.width;
      box(
        shell,
        trim,
        p.x - (side ? Math.sign(p.x) * (p.width / 2 + 0.01) : 0),
        0.05,
        p.z - (side ? 0 : Math.sign(p.z) * (p.depth / 2 + 0.01)),
        side ? 0.02 : p.width,
        0.1,
        side ? p.depth : 0.02,
      );
    }
    if (outdoor) {
      // Split broad glazed openings into sliding panels with a recessed track.
      for (const p of r.parts) {
        if (p.kind !== "window" || p.width < 1.8 || p.height < 1.9) continue;
        const z = p.z - Math.sign(p.z || -1) * (p.depth / 2 + 0.021);
        box(
          shell,
          metal,
          p.x,
          p.y + p.height / 2,
          z,
          0.052,
          p.height,
          0.048,
          0.003,
        );
        // Separate runners, weather seals and a raised pull on the sliding leaf.
        for (const side of [-1, 1]) {
          const jamb = p.x + side * (p.width / 2 - .03);
          box(shell, metal, jamb, p.y+p.height/2, z, .06, p.height, .084, .004);
          box(shell, timber, jamb-side*.044, p.y+p.height/2, z, .023, p.height, .065, .003);
          box(shell, metal, p.x, p.y+.057, z+side*.031, p.width, .014, .009, .002);
        }
        box(shell, metal, p.x, p.y+p.height-.036, z, p.width, .072, .098, .004);
        for (const dy of [.88, 1.22])
          box(shell, metal, p.x+.081, p.y+dy, z+.032, .027, .025, .082, .004);
        box(shell, brass, p.x+.081, p.y+1.05, z+.078, .023, .365, .022, .005).name = "Sliding door pull";
        box(shell, metal, p.x, p.y + 0.025, z, p.width, 0.05, 0.095, 0.003);
        box(shell, metal, p.x + 0.072, p.y + 1, z, 0.035, 0.34, 0.062, 0.005);
      }
      buildExterior(space, { shell, box, disc, material, stone, timber, metal, trim, glow });
    }
  }
  const placements = furnishings(space);
  for (const { kind, x, z, height } of placements) {
    if (kind === "plant") plant(x, z, height);
    if (kind === "cafe") cafe(x, z);
    if (kind === "seating") seating(x, z);
    if (kind === "lowTable") {
      const rug = material(0xa4997c, { map: textile, roughness: 0.94 });
      box(decor, rug, x, 0.005, z - 0.26, 2.24, 0.01, 1.76, 0.004);
      disc(decor, stone, x, 0.38, z, 0.385, 0.042);
      disc(decor, timber, x, 0.184, z, 0.186, 0.35, 0.23);
      disc(decor, metal, x, 0.403, z, 0.204, 0.009);
      disc(decor, porcelain, x - 0.084, 0.472, z, 0.057, 0.132, 0.046);
      disc(decor, porcelain, x + 0.065, 0.451, z + 0.04, 0.042, 0.086, 0.035);
      block(x, z, 0.78, 0.78);
    }
    if (kind === "bed") dressBed(kit, x, z, space.room);
  }
  if (space?.type === "Bedroom") windowDressing(space, kit);
  if (space?.type === "Bathroom") dressVanity(space.room, kit);
  if (space?.type === "Living room")
    livingRoom(
      space,
      kit,
      placements.find((p) => p.kind === "seating"),
    );
  const media = decor.getObjectByName("Media wall");
  const staging = [];
  if (salon && sofaLoader) {
    staging.push(
      sofaLoader()
        .then(({ scene: model }) => {
          model.traverse((part) => {
            if (!part.isMesh) return;
            const { geometry, material: finish } = part;
            if (disposed) {
              geometry.dispose();
              finish.dispose();
              return;
            }
            resources.add(geometry);
            resources.add(finish);
            part.castShadow = part.receiveShadow = true;
            if (["Velour", "Flax", "Clay linen"].includes(finish.name)) {
              const cloth = new T.MeshPhysicalMaterial({
                name: finish.name, color: finish.color,
                roughness: finish.roughness,
                sheen: finish.name === "Velour" ? 0.54 : 0.25,
                sheenColor: finish.color.clone().multiplyScalar(1.6),
                sheenRoughness: 0.79,
                map: salon.weave, bumpMap: salon.weave, bumpScale: 0.0007,
              });
              part.material = cloth;
              resources.add(cloth);
            }
          });
          if (disposed) return;
          model.name = "Salon sofa";
          model.position.set(salon.x, 0, salon.z);
          decor.remove(...salon.placeholder);
          decor.add(model);
          refresh();
        })
        .catch(() => {}), // Keep the upholstered fallback if loading fails.
    );
  }
  if (typeof document !== "undefined") {
    const rug = decor.getObjectByName("Woven area rug");
    if (rug) {
      staging.push(new T.TextureLoader().loadAsync("/showroom/salon-wool.webp")
        .then(texture => {
          if (disposed) return texture.dispose();
          resources.add(texture);
          texture.colorSpace = T.SRGBColorSpace;
          texture.anisotropy = 4;
          rug.material.color.set(0xffffff);
          rug.material.map = texture;
          rug.material.bumpMap = textile;
          rug.material.bumpScale = 0.0008;
          rug.material.needsUpdate = true;
          refresh();
        }).catch(() => {})); // Retain the woven fallback offline.
    }
    const art = decor.getObjectByName("River study");
    if (art) {
      staging.push(
        new T.TextureLoader().loadAsync("/showroom/river-study.webp")
          .then((texture) => {
            if (disposed) return texture.dispose();
            resources.add(texture);
            texture.colorSpace = T.SRGBColorSpace;
            const book = decor.getObjectByName("Landscape monograph");
            if (book) {
              book.material.map = texture;
              book.material.needsUpdate = true;
            }
            art.material.map = texture;
            art.material.needsUpdate = true;
            refresh();
          })
          .catch(() => {
            if (disposed) return;
            // Keep the framed print populated on an offline asset miss.
            const fallback = landscape(false);
            resources.add(fallback);
            art.material.map = fallback;
            art.material.needsUpdate = true;
            refresh();
          }),
      );
    }
    if (plants.length) {
      const holder = new T.Group();
      staging.push(
        loadPlant(holder, "gallery")
          .then((asset) => {
            if (disposed) return asset.dispose();
            asset.mount();
            releases.push(() => asset.dispose());
            const model = holder.children[0];
            plants.forEach((p) => {
              p.userData.placeholder.forEach((m) => (m.visible = false));
              const clone = model.clone();
              clone.position.add(new T.Vector3(0.94, 0, 0.86));
              p.add(clone);
            });
            refresh();
          })
          .catch(() => {}),
      ); // Geometric foliage stays visible if the GLTF is unavailable.
    }
    const table = decor.getObjectByName("Oval coffee table");
    for (const [asset, mat] of [
      [cabinetFinishes.walnut, timber],
      [floorFinishes.limestone, stone],
      ...(table ? [[worktopFinishes.marble, table.material]] : []),
    ]) {
      const ref = acquireMaterial(asset, 4, false, false);
      releases.push(ref.release);
      staging.push(
        ref.ready
          .then((source) => {
            if (disposed) return;
            mat.color.set(0xffffff);
            mat.map = source.map;
            mat.normalMap = source.normalMap;
            mat.normalScale.setScalar(0.2);
            mat.needsUpdate = true;
            refresh();
          })
          .catch(() => {}),
      );
    }
  }
  const lamps = [];
  root.traverse(item => {
    if (item.isPointLight) item.userData.nominalPower = item.intensity;
    if (item.isLight || item.name === "Voile diffuser") lamps.push(item);
  });
  return {
    ready: Promise.all(staging),
    dressStool(stool) {
      for (const part of stool.children) {
        if (
          [
            "Bentwood rail",
            "Back support",
            "Tapered leg",
            "Seat base",
          ].includes(part.name)
        )
          part.material = timber;
        if (part.name === "Leather seat") part.material = cloth;
        if (part.name === "Steel hoop") part.material = brass;
      }
    },
    root,
    decor,
    shell,
    obstacles,
    setMode(mode) {
      decor.visible = mode === "styled";
      shell.visible = mode !== "original" || !space;
    },
    cutaway(camera, walking) {
      for (const { axis, sign, edge, group } of cutaways)
        group.visible = camera.position[axis] * sign < edge;
      if (media)
        media.visible =
          walking || camera.position.z < space.room.depth / 2 - 0.45;
      roof.visible = camera.position.y < (space?.room.height ?? 2.8);
      slider.visible =
        walking || camera.position.z < 4.63 || camera.position.y > 3;
    },
    light(level) {
      glow.emissiveIntensity = lightingPresets[level].glow;
      for (const item of lamps) {
        if (item.userData.levels)
          item.intensity = fixtureLevel(item.userData.levels,level);
        else if (item.name === "Voile diffuser")
          item.material.emissiveIntensity = fixtureLevel([0.32, 0.27, 0.025, 0.16],level);
        else if (item.isPointLight)
          item.intensity = item.userData.nominalPower * fixtureLevel([.6,.85,1.45,1.12],level);
      }
    },
    dispose() {
      disposed = true;
      root.removeFromParent();
      releases.forEach((fn) => fn());
      resources.forEach((m) => m.dispose());
      geometry.forEach((g) => g.dispose());
    },
  };
}
