import { Box3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function loadPlant(root, layout) {
  const {scene} = await new GLTFLoader().loadAsync("/models/plant/potted_plant_01_1k.gltf");
  const gallery = layout === "gallery";
  const bounds = new Box3().setFromObject(scene);
  const scale = (gallery ? 1.48 : 0.32) / bounds.getSize(new Vector3()).y;
  const center = bounds.getCenter(new Vector3());
  center.y = bounds.min.y;
  scene.scale.multiplyScalar(scale);
  scene.position.set(...(gallery ? [-0.94,0,-0.86] : [1.35,0.926,-0.64])).addScaledVector(center,-scale);
  const resources = new Set();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    for (const map of Object.values(mesh.material)) if (map?.isTexture) resources.add(map);
  });
  return {
    mount() {
      const placeholder = root.getObjectByName("Window-side plant");
      if (placeholder) placeholder.visible = false;
      root.add(scene);
    },
    dispose() {
      scene.removeFromParent();
      resources.forEach(resource => resource.dispose());
    },
  };
}
