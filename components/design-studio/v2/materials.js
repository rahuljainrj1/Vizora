import * as T from "three";

// Linear roughness data. Each row follows an extrusion. Mipmaps average
// fine lines at distance, avoiding shimmering highlights in walk mode.
function microfinish(brushed) {
  const n = 128;
  const bytes = new Uint8Array(n * n * 4);
  let seed = 1907;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let y = 0; y < n; y++) {
    const line = random();
    for (let x = 0; x < n; x++) {
      const variation = brushed ? line * 0.86 + random() * 0.14 : random();
      const v = Math.round(166 + 89 * variation);
      const i = 4 * (y * n + x);
      bytes[i] = bytes[i + 1] = bytes[i + 2] = v;
      bytes[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(bytes, n, n);
  map.name = brushed ? "Directional grain" : "Powder coating";
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(brushed ? 2 : 12, 12);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function metalFinish(name, base, tint, finish, aluminium = false) {
  const brushed = finish === 5;
  const powder = finish === 3 || (aluminium && !brushed && finish !== 4);
  const textured = brushed || powder;
  const material = new T.MeshPhysicalMaterial({
    name,
    color: new T.Color(base).multiply(new T.Color(tint)),
    roughness:
      [0.58, 0.31, 0.17, 0.64, 0.105, 0.32][finish] * (textured ? 1.18 : 1),
    metalness: powder ? 0.045 : 0.96,
    clearcoat: powder ? [0.035, 0.16, 0.42, 0.025][finish] : 0,
    clearcoatRoughness: finish === 2 ? 0.14 : 0.36,
    anisotropy: brushed ? 0.68 : 0,
  });
  if (textured) {
    const map = microfinish(brushed);
    material.roughnessMap = map;
    material.addEventListener("dispose", () => map.dispose());
  }
  return material;
}

export const paneThickness = 0.014;
export function railingGlass(transparency) {
  // Use a solid dielectric volume. Alpha blending would attenuate the
  // transmitted image a second time and remove grazing reflections.
  return new T.MeshPhysicalMaterial({
    name: "Balustrade glass",
    color: 0xf3fbfa,
    transmission: transparency / 100,
    thickness: paneThickness,
    ior: 1.52,
    attenuationColor: 0x79b9ac,
    attenuationDistance: 0.36,
    metalness: 0,
    roughness: 0.045,
  });
}
