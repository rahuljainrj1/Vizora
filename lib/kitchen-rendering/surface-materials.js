import * as T from "three";
import { supportsSurface } from "../product-assets/materials";

const bindings = {
  albedo: "map", normal: "normalMap", roughness: "roughnessMap",
  metalness: "metalnessMap", ao: "aoMap", height: "bumpMap",
};

// Shared by mounted views. Zero-use entries are evicted, including loads
// that finish after a superseding selection or an unmount.
const cache = new Map();
import { takeImage } from "./preview-images";
const loader = new T.TextureLoader();

// The bundled limestone atlas is ten square tiles across. Reorder whole
// tiles to break up the repeating marks without moving grout or scaling UVs.
function reorderLimestoneTiles(shader) {
  const maps = [
    ["map_fragment", "map", "vMapUv"],
    ["normal_fragment_maps", "normalMap", "vNormalMapUv"],
    ["roughnessmap_fragment", "roughnessMap", "vRoughnessMapUv"],
  ];
  shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
    vec2 tileOffset = vec2(0.0);
    #ifdef USE_MAP
      vec2 cell = floor(vMapUv * 10.0);
      vec2 atlasCell = floor(10.0 * vec2(
        surfaceHash(vec3(cell, 1.0)), surfaceHash(vec3(cell, 2.0))
      ));
      tileOffset = (atlasCell - cell) * 0.1;
    #endif
    #include <map_fragment>
    diffuseColor.rgb = mix(vec3(0.64), diffuseColor.rgb, 0.82);
  `);
  for (const [chunk, map, uv] of maps) {
    shader.fragmentShader = shader.fragmentShader.replace(
      `#include <${chunk}>`,
      T.ShaderChunk[chunk].replaceAll(
        `texture2D( ${map}, ${uv} )`,
        `textureGrad( ${map}, ${uv} + tileOffset, dFdx(${uv}), dFdy(${uv}) )`,
      ),
    );
  }
  // Keep the matte stone finish while retaining the atlas's roughness detail.
  // The raw atlas leans glossy and makes individual tiles reflect as bright patches.
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", `
    float roughnessGrain = surfaceNoise(surfaceMetres * 22.0) - 0.5;
    roughnessFactor = clamp(mix(roughnessFactor, roughness, 0.46) + roughnessGrain * 0.07, 0.0, 1.0);
    #include <normal_fragment_begin>
  `);
}

function addSurfaceVariation(material, varyAlbedo, reorderTiles, honedStone, plaster) {
  material.customProgramCacheKey = () => `surface-variation:${varyAlbedo}:${reorderTiles}:${honedStone}:${plaster}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 surfaceMetres;")
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        surfaceMetres = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `
        #include <common>
        varying vec3 surfaceMetres;

        float surfaceHash(vec3 cell) {
          vec3 p = fract(cell * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float surfaceNoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec4 nearPlane = vec4(
            surfaceHash(i), surfaceHash(i + vec3(1.0, 0.0, 0.0)),
            surfaceHash(i + vec3(0.0, 1.0, 0.0)), surfaceHash(i + vec3(1.0, 1.0, 0.0))
          );
          i.z += 1.0;
          vec4 farPlane = vec4(
            surfaceHash(i), surfaceHash(i + vec3(1.0, 0.0, 0.0)),
            surfaceHash(i + vec3(0.0, 1.0, 0.0)), surfaceHash(i + vec3(1.0, 1.0, 0.0))
          );
          vec4 corners = mix(nearPlane, farPlane, f.z);
          return mix(mix(corners.x, corners.y, f.x), mix(corners.z, corners.w, f.x), f.y);
        }
      `)
      .replace("#include <roughnessmap_fragment>", `
        #include <roughnessmap_fragment>
        float macroVariation = surfaceNoise(surfaceMetres * 1.9) - 0.5;
        roughnessFactor = clamp(roughnessFactor + macroVariation * ${honedStone ? "0.0" : "0.10"}, 0.0, 1.0);
        ${honedStone ? "roughnessFactor = mix(roughness, roughnessFactor, 0.45);" : ""}
        ${plaster ? "diffuseColor.rgb = min(diffuseColor.rgb * 1.14, vec3(1.0));" : ""}
        ${varyAlbedo ? "diffuseColor.rgb *= 1.0 + macroVariation * 0.13;" : ""}
      `);
    if (reorderTiles) reorderLimestoneTiles(shader);
  };
}

// Grid phase follows the authored tile atlases, including the alternating
// half-tile offset in the subway layout. UV scale and rotation still come from the finish.
function addTileGlaze(material, subway, relief) {
  material.customProgramCacheKey = () => `tile-glaze:${subway}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groutRelief = { value: relief * 0.00065 };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float groutRelief;")
      .replace("#include <roughnessmap_fragment>", `
        #include <roughnessmap_fragment>
        vec2 tile = vMapUv * ${subway ? "vec2(4.0, 6.0)" : "8.0"};
        ${subway ? "tile.x += mod(floor(tile.y), 2.0) * 0.5;" : ""}
        vec2 edge = abs(fract(tile + 0.5) - 0.5);
        float grout = 1.0 - smoothstep(0.008, 0.026 + min(fwidth(tile.x + tile.y), 0.02), min(edge.x, edge.y));
        vec2 cell = floor(tile);
        float glaze = (fract(sin(dot(cell, vec2(41.17, 79.27))) * 4375.48) - 0.5)
          * (1.0 - smoothstep(0.12, 0.55, max(fwidth(tile.x), fwidth(tile.y))));
        roughnessFactor = clamp(roughnessFactor + glaze * 0.05 + grout * 0.10, 0.0, 1.0);
        float groutHeight = -grout * groutRelief;
        vec3 groutDx = dFdx(-vViewPosition);
        vec3 groutDy = dFdy(-vViewPosition);
      `)
      .replace("#include <normal_fragment_maps>", `
        #include <normal_fragment_maps>
        vec3 groutAcross = cross(groutDy, nonPerturbedNormal);
        vec3 groutAlong = cross(nonPerturbedNormal, groutDx);
        float groutDet = dot(groutDx, groutAcross);
        vec3 groutGradient = (dFdx(groutHeight) * groutAcross + dFdy(groutHeight) * groutAlong)
          * sign(groutDet) / max(abs(groutDet), 1e-12);
        normal = normalize(normal - groutGradient);
      `)
      .replace("#include <clearcoat_normal_fragment_maps>", `
        #include <clearcoat_normal_fragment_maps>
        clearcoatNormal = normalize(clearcoatNormal - groutGradient);
      `)
      .replace("#include <lights_physical_fragment>", `
        #include <lights_physical_fragment>
        material.clearcoatRoughness = clamp(material.clearcoatRoughness + glaze * 0.08 + grout * 0.23, 0.045, 1.0);
      `)
      .replace("#include <aomap_fragment>", `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 1.0 - grout * 0.09;
      `);
  };
}

function veneerOrientation(image) {
  // Compare luminance changes across and along the grain on a small copy.
  // A vertical grain fluctuates more across U than along V.
  const size = 64;
  const step = 3;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  let pixels;
  try {
    context.drawImage(image, 0, 0, size, size);
    pixels = context.getImageData(0, 0, size, size).data;
  } catch {
    return null;
  }
  const luminance = (pixel) => {
    const offset = pixel * 4;
    return 0.2126 * pixels[offset] + 0.7152 * pixels[offset + 1] + 0.0722 * pixels[offset + 2];
  };
  let across = 0, along = 0;
  for (let y = 0; y < size - step; y++) {
    for (let x = 0; x < size - step; x++) {
      const pixel = y * size + x;
      const value = luminance(pixel);
      across += Math.abs(value - luminance(pixel + step));
      along += Math.abs(value - luminance(pixel + step * size));
    }
  }
  if (across > along * 1.12) return 1;
  if (along > across * 1.12) return 2;
  return null;
}

export function acquireMaterial(asset, anisotropy, broadSurface = false, cabinet = supportsSurface(asset, "cabinet"), floor = false) {
  const veneer = cabinet && /\b(wood|veneer|oak|walnut|ash|maple|birch|teak)\b/i.test(`${asset.category} ${asset.label}`);
  const demoSurface = broadSurface && asset.identity?.kind === "demo";
  const reorderTiles = demoSurface && asset.source === "Tiles036";
  const plaster = demoSurface && asset.source === "Plaster001";
  const varyAlbedo = demoSurface && !reorderTiles && !plaster;
  const honedStone = asset.identity.kind === "demo" && asset.source === "Marble021";
  const glazed = /\bglazed\b/i.test(asset.finish);
  const polished = /\bpolished\b/i.test(asset.finish);
  const tileAtlas = glazed && asset.maps.albedo && ["Tiles107", "Tiles010"].includes(asset.source) ? asset.source : null;
  const key = JSON.stringify([asset.id, asset.crop, asset.maps, asset.metres, asset.rotation, asset.tint,
    asset.roughness, asset.metalness, asset.relief, anisotropy, broadSurface, varyAlbedo, reorderTiles, glazed, polished, tileAtlas, veneer, floor, honedStone, plaster]);
  let entry = cache.get(key);
  if (!entry) {
    const properties = {
      name: asset.id,
      color: asset.tint ?? 0xffffff,
      roughness: veneer ? Math.min(asset.roughness, 0.64) : asset.roughness,
      metalness: asset.metalness,
      normalScale: new T.Vector2(asset.relief * (veneer ? 1.65 : 1), asset.relief * (veneer ? 1.65 : 1)),
      bumpScale: asset.relief * 0.003,
      aoMapIntensity: tileAtlas ? 1 : 0.65,
    };
    const material = glazed || polished || floor || veneer || honedStone
      ? new T.MeshPhysicalMaterial({
        ...properties,
        clearcoat: glazed ? 0.43 : polished ? 0.34 : honedStone ? 0.46 : veneer ? 0.24 : 0.22,
        clearcoatRoughness: glazed ? 0.24 : polished ? 0.19 : honedStone ? 0.21 : veneer ? 0.39 : 0.36,
        clearcoatNormalScale: properties.normalScale,
      })
      : new T.MeshStandardMaterial(properties);
    if (broadSurface || honedStone) addSurfaceVariation(material, varyAlbedo, reorderTiles, honedStone, plaster);
    if (tileAtlas) addTileGlaze(material, tileAtlas === "Tiles010", asset.relief);
    entry = { users: 0, material, disposed: false, ready: null };
    const resource = entry;
    entry.ready = Promise.all(Object.entries(asset.maps)
      .filter(([, url]) => url)
      .map(async ([kind, url]) => {
        const prepared=takeImage(asset,url);
        const image=prepared?await prepared:null;
        if(resource.disposed)return;
        const texture=image?new T.Texture(image):await loader.loadAsync(url);
        if(image)texture.needsUpdate=true;
        if (resource.disposed) {
          texture.dispose();
          return;
        }
        if(asset.crop && kind==="albedo"){
          const [x,y,w,h]=asset.crop;
          const image=texture.image;
          const tile=document.createElement("canvas");
          tile.width=Math.min(1024,Math.max(1,Math.round(w*image.width)));
          tile.height=Math.min(1024,Math.max(1,Math.round(h*image.height)));
          const context=tile.getContext("2d");
          if(!context){texture.dispose();throw Error("Cannot prepare material sample");}
          context.drawImage(image,x*image.width,y*image.height,w*image.width,h*image.height,0,0,tile.width,tile.height);
          texture.image=tile;
          texture.needsUpdate=true;
        }
        texture.name = url;
        texture.colorSpace = kind === "albedo" ? T.SRGBColorSpace : T.NoColorSpace;
        // All finish maps, including AO, share the metre-space base UVs.
        texture.channel = veneer ? 1 : 0;
        texture.wrapS = texture.wrapT = asset.source.startsWith("sample:") ? T.MirroredRepeatWrapping : T.RepeatWrapping;
        texture.repeat.set(1 / asset.metres[0], 1 / asset.metres[1]);
        texture.rotation = asset.rotation;
        texture.generateMipmaps = true;
        texture.minFilter = T.LinearMipmapLinearFilter;
        texture.anisotropy = anisotropy;
        material[bindings[kind]] = texture;
        if (kind === "normal" && (glazed || polished)) material.clearcoatNormalMap = texture;
      })).then(() => {
      if (veneer && !resource.disposed && material.map?.image) {
        const channel = veneerOrientation(material.map.image);
        if (channel) {
          // Preserve the finish's head-to-tail direction in half turns.
          const rotation = Math.round((asset.rotation + (channel === 2 ? Math.PI / 2 : 0)) / Math.PI) * Math.PI;
          for (const binding of Object.values(bindings)) {
            const texture = material[binding];
            if (!texture) continue;
            texture.channel = channel;
            texture.rotation = rotation;
          }
        }
      }
      material.needsUpdate = true;
      return material;
    }).catch((error) => {
      if (cache.get(key) === resource) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
  }
  entry.users++;
  let released = false;
  return {
    ready: entry.ready,
    release() {
      if (released) return;
      released = true;
      if (--entry.users !== 0) return;
      if (cache.get(key) === entry) cache.delete(key);
      entry.disposed = true;
      Object.values(bindings).forEach((binding) => entry.material[binding]?.dispose());
      entry.material.dispose();
    },
  };
}

export function createAssignments(surfaces, fallback, anisotropy, invalidate, onStatus, floorAnisotropy = anisotropy) {
  const assignments = new Map();
  let disposed = false;
  function notify() {
    const statuses = [...assignments.values()];
    const failed = statuses.filter(({ state }) => state === "error");
    onStatus(failed.length ? "error" : statuses.some(({ state }) => state === "loading") ? "loading" : "ready",
      failed.map(({ asset }) => asset.label));
  }
  const lease=(surface,asset)=>acquireMaterial(asset, surface === "floor" ? floorAnisotropy : anisotropy,
          surface === "floor" || surface === "wall", surface === "cabinet", surface === "floor");
  return {
    warm(views) {
      const held=[];
      for(const view of views)for(const [surface,asset] of Object.entries(view)){
        if(!asset||!surfaces[surface]||!supportsSurface(asset,surface))continue;
        const handle=lease(surface,asset);
        held.push(handle);
        handle.ready.catch(()=>handle.release());
      }
      return ()=>held.forEach(handle=>handle.release());
    },
    assign(assets) {
      if (disposed) return;
      for (const [surface, asset] of Object.entries(assets)) {
        if (!surfaces[surface]) continue;
        const previous = assignments.get(surface);
        if (asset === null) {
          if (previous) {
            surfaces[surface].forEach((mesh) => { mesh.material = fallback; });
            previous.current?.release();
            previous.pending?.release();
            assignments.delete(surface);
            invalidate();
          }
          continue;
        }
        if (!supportsSurface(asset, surface)) continue;
        if (previous?.asset === asset && previous.state !== "error") continue;
        previous?.pending?.release();
        if(previous?.current && (asset.identity.kind==="catalogue" || previous.asset.identity.kind==="catalogue")){
          surfaces[surface].forEach(mesh=>{mesh.material=fallback;});
          invalidate();
        }
        const pending = lease(surface,asset);
        const assignment = { asset, pending, current: previous?.current, state: "loading" };
        assignments.set(surface, assignment);
        pending.ready.then((material) => {
          if (disposed || assignments.get(surface) !== assignment) return;
          surfaces[surface].forEach((mesh) => { mesh.material = material; });
          assignment.current?.release();
          assignment.current = pending;
          assignment.pending = undefined;
          assignment.state = "ready";
          invalidate();
          notify();
        }).catch(() => {
          if (disposed || assignments.get(surface) !== assignment) return;
          pending.release();
          assignment.pending = undefined;
          surfaces[surface].forEach(mesh=>{mesh.material=fallback;});
          assignment.current?.release();
          assignment.current=undefined;
          invalidate();
          assignment.state = "error";
          notify();
        });
      }
      notify();
    },
    dispose() {
      disposed = true;
      for (const { current, pending } of assignments.values()) {
        current?.release();
        pending?.release();
      }
      assignments.clear();
    },
  };
}
