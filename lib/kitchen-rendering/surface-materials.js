import * as T from "three";
import { supportsSurface } from "../product-assets/materials";

const bindings = {
  albedo: "map", normal: "normalMap", roughness: "roughnessMap",
  metalness: "metalnessMap", ao: "aoMap", height: "bumpMap",
};

// Shared by mounted views. Zero-use entries are evicted, including loads
// that finish after a superseding selection or an unmount.
const cache = new Map();
const loader = new T.TextureLoader();

export function acquireMaterial(asset, anisotropy) {
  const key = JSON.stringify([asset.id, asset.maps, asset.metres, asset.rotation, asset.tint,
    asset.roughness, asset.metalness, asset.relief, anisotropy]);
  let entry = cache.get(key);
  if (!entry) {
    const material = new T.MeshStandardMaterial({
      name: asset.id,
      color: asset.tint ?? 0xffffff,
      roughness: asset.roughness,
      metalness: asset.metalness,
      normalScale: new T.Vector2(asset.relief, asset.relief),
      bumpScale: asset.relief * 0.003,
      aoMapIntensity: 0.65,
    });
    entry = { users: 0, material, disposed: false, ready: null };
    const resource = entry;
    entry.ready = Promise.all(Object.entries(asset.maps)
      .filter(([, url]) => url)
      .map(async ([kind, url]) => {
        const texture = await loader.loadAsync(url);
        if (resource.disposed) {
          texture.dispose();
          return;
        }
        texture.name = url;
        texture.colorSpace = kind === "albedo" ? T.SRGBColorSpace : T.NoColorSpace;
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.repeat.set(1 / asset.metres[0], 1 / asset.metres[1]);
        texture.rotation = asset.rotation;
        texture.anisotropy = anisotropy;
        material[bindings[kind]] = texture;
      })).then(() => {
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

export function createAssignments(surfaces, fallback, anisotropy, invalidate, onStatus) {
  const assignments = new Map();
  let disposed = false;
  function notify() {
    const statuses = [...assignments.values()];
    const failed = statuses.filter(({ state }) => state === "error");
    onStatus(failed.length ? "error" : statuses.some(({ state }) => state === "loading") ? "loading" : "ready",
      failed.map(({ asset }) => asset.label));
  }
  return {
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
        const pending = acquireMaterial(asset, anisotropy);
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
