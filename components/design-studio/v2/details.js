import * as T from "three";
import { metricBox } from "@/lib/kitchen-rendering/geometry";

function pigment(width, height, sample) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  let seed = 127;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed / 4294967296 - 0.5) * 18;
      const rgb = sample(i / width, j / height);
      const k = (j * width + i) * 4;
      for (let c = 0; c < 3; c++) pixels[k + c] = rgb[c] + noise;
      pixels[k + 3] = 255;
    }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function leafMap() {
  return pigment(128, 256, (u, v) => {
    const x = Math.abs(2 * u - 1);
    const vein = Math.abs(Math.sin(31 * (v - 0.17 * x)));
    const shade =
      24 * (1 - x) +
      18 * v +
      9 * Math.sin(v * 45 + x * 7) +
      (x < 0.026 ? 58 : vein < 0.13 ? 19 : 0);
    return [53 + shade, 82 + shade, 30 + shade * 0.52];
  });
}

export function landscape(right) {
  return pigment(384, 576, (u, v) => {
    const x = u + Number(right);
    const y = v + 0.003 * Math.sin(83 * x) + 0.002 * Math.cos(137 * x);
    let color =
      Math.hypot((x - 0.68) * 0.67, y - 0.71) < 0.113
        ? [198, 105, 65]
        : [237, 222, 195];
    const hills = [
      [191, 172, 139],
      [144, 149, 130],
      [88, 119, 110],
      [48, 78, 76],
      [41, 57, 59],
    ];
    for (let i = 0; i < hills.length; i++) {
      if (
        y <
        0.55 -
          i * 0.1 +
          0.088 * Math.cos(4 * x + i * 2) +
          0.026 * Math.sin(9 * x + i)
      )
        color = hills[i];
    }
    return color;
  });
}

// Appliance state belongs to this mounted kitchen, separate from finish selections.
export function fitAppliances(root, picks) {
  const owned = new Set(),
    actions = new Map();
  function surface(options) {
    const mat = new T.MeshStandardMaterial(options);
    owned.add(mat);
    return mat;
  }
  function part(parent, name, mat, position, size) {
    const mesh = new T.Mesh(metricBox(...size, 0.001), mat);
    mesh.name = name;
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }
  const charcoal = surface({
    color: 0x222426,
    metalness: 0.45,
    roughness: 0.29,
  });
  const enamel = surface({ color: 0x45494b, roughness: 0.38 });
  const steel = root.getObjectByName("Oven handle").material;
  const fridge = steel.clone();
  owned.add(fridge);
  fridge.color.set(0x60666a);
  fridge.roughness = 0.32;
  const hood = root.getObjectByName("Extractor canopy");
  hood.material = steel;
  root.getObjectByName("Extractor chimney").material = steel;
  const lamp = part(
    hood,
    "Task light",
    surface({ color: 0xf4e4cf }),
    [0, -0.045, 0.176],
    [0.56, 0.006, 0.018],
  );
  const light = new T.SpotLight(0xffe4bc, 0, 1.6, 0.68, 0.65);
  light.position.set(0, -0.06, 0.17);
  light.target.position.set(0, -0.8, 0.1);
  hood.add(light, light.target);
  const oven = root.getObjectByName("Oven glass");
  const pane = part(
    oven,
    "Oven interior",
    surface({ color: 0x39271c, roughness: 0.18, metalness: 0.35 }),
    [0, 0, 0.007],
    [0.416, 0.314, 0.002],
  );
  const rack = surface({ color: 0x443326, metalness: 0.8 });
  for (const y of [-0.094, -0.024, 0.046])
    part(pane, "Oven rack", rack, [0, y, 0.002], [0.39, 0.005, 0.002]);
  const door = root.getObjectByName("Refrigerator upper door");
  const panel = part(
    door,
    "Fridge controls",
    charcoal,
    [-0.28, 0.23, 0.04],
    [0.112, 0.185, 0.006],
  );
  const led = surface({ color: 0x142022 });
  // Seven-segment 4°C readout.
  for (const [x, y, w, h] of [
    [-0.025, 0.026, 0.004, 0.027],
    [0.002, 0.026, 0.004, 0.027],
    [0.002, -0.003, 0.004, 0.027],
    [-0.011, 0.011, 0.03, 0.004],
    [0.021, 0.035, 0.011, 0.01],
  ])
    part(panel, "Temperature display", led, [x, y, 0.004], [w, h, 0.002]);
  const rings = root.getObjectByName("Hob ring").material;
  const plate = part(
    root,
    "Appliance switches",
    charcoal,
    [1.35, 1.187, -2.034],
    [0.224, 0.094, 0.009],
  );
  const settings = [
    [
      "Oven",
      (on) => {
        pane.visible = on;
        pane.material.emissive.set(0xff902d);
        pane.material.emissiveIntensity = 0.48;
      },
    ],
    ["Hob", (on) => rings.emissive.set(on ? 0xff3508 : 0)],
    [
      "Hood light",
      (on) => {
        light.intensity = on ? 3 : 0;
        lamp.material.emissive.set(on ? 0xffdfac : 0);
      },
    ],
    ["Fridge display", (on) => led.emissive.set(on ? 0x87edff : 0)],
  ];
  settings.forEach(([name, apply], i) => {
    const x = (i - 1.5) * 0.05;
    const rocker = part(
      plate,
      name + " switch",
      enamel,
      [x, 0, 0.008],
      [0.046, 0.072, 0.013],
    );
    const indicator =
      name === "Oven" || name === "Hob"
        ? part(
            rocker,
            name + " indicator",
            surface({ color: 0x570909, roughness: 0.22 }),
            [0, 0.022, 0.0066],
            [0.013, 0.003, 0.001],
          )
        : null;
    let on = false;
    const set = (value) => {
      on = value;
      rocker.rotation.x = on ? -0.115 : 0.115;
      indicator?.material.emissive.set(on ? 0xff0000 : 0);
      apply(on);
    };
    set(i === 3);
    actions.set(name, () => {
      set(!on);
      return name + (on ? " on" : " off");
    });
    const targets = [
      /^(Oven |Dial |Clock separator)/,
      /^(Induction glass|Hob ring)/,
      /^Extractor /,
      /^(Refrigerator (upper door|freezer door|pull)|Fridge controls)/,
    ];
    root.traverse((obj) => {
      if (!obj.isMesh || (!targets[i].test(obj.name) && obj !== rocker)) return;
      if (i === 3 && obj.name.endsWith("door")) obj.material = fridge;
      obj.userData.switchName = name;
      if (!picks.includes(obj)) picks.push(obj);
    });
  });
  return {
    toggle: (name) => actions.get(name)?.(),
    dispose: () => owned.forEach((item) => item.dispose()),
  };
}
