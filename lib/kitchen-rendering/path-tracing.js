import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { DenoiseMaterial, GradientEquirectTexture, WebGLPathTracer } from "three-gpu-pathtracer";

// Build an independent transport scene. Screen-space shadows, the reflection
// plane and raster fill lights would count the same energy twice.
function prepare(root, layout, lighting, resources) {
  const scene = new T.Scene();
  const corner = layout === "corner";
  const day = lighting === "daylight";
  const warm = lighting === "warm";
  const materials = new Map();
  const geometries = new Map();
  const sky = new GradientEquirectTexture(128);
  resources.push(sky);
  sky.topColor.setRGB(0.74, 0.84, 1);
  sky.bottomColor.setRGB(0.3, 0.24, 0.17);
  sky.update();
  scene.environment = sky;
  scene.environmentIntensity = day ? 0.34 : 0.17;
  scene.background = new T.Color(0xd9d4ce);
  root.updateMatrixWorld(true);
  root.traverseVisible(object => {
    if (!object.isMesh || object.material.isShaderMaterial) return;
    const original = object.material;
    if (!materials.has(original)) {
      const mat = original.isMeshBasicMaterial
        ? new T.MeshStandardMaterial({ color: 0, emissive: original.color, emissiveMap: original.map })
        : original.clone();
      mat.side = T.DoubleSide;
      if (object.name === "Exposed window glazing") {
        mat.castShadow = false;
        mat.emissiveIntensity = day ? 1.7 : 0.65;
      }
      mat.aoMap = null;
      if (mat.map) { console.log(mat.name, mat.color.getHexString(),mat.map.image.width,mat.map.rotation); mat.map=null; }
      mat.normalMap = mat.clearcoatNormalMap = mat.roughnessMap = mat.metalnessMap = null;
      materials.set(original, mat);
      resources.push(mat);
    }
    const material = materials.get(original);
    const source = object.geometry;
    if (!geometries.has(source)) {
      const geometry = source.clone();
      const channel = original.map?.channel;
      if (channel && geometry.hasAttribute("uv"+channel)) geometry.setAttribute("uv", geometry.getAttribute("uv"+channel));
      geometries.set(source, geometry);
      resources.push(geometry);
    }
    // The path tracer merges ordinary meshes. Expand the leaves, fruit and
    // hardware with their individual world transforms and colours.
    for (let i = 0; i < (object.isInstancedMesh ? object.count : 1); i++) {
      const mesh = new T.Mesh(geometries.get(source), material);
      mesh.matrixAutoUpdate = false;
      if (object.isInstancedMesh) {
        object.getMatrixAt(i, mesh.matrix);
        if (object.instanceColor) {
          mesh.material = material.clone();
          const tint = new T.Color();
          object.getColorAt(i, tint);
          mesh.material.color.multiply(tint);
          resources.push(mesh.material);
        }
      }
      mesh.matrix.premultiply(object.matrixWorld);
      scene.add(mesh);
    }
  });

  function area(color, power, width, height, position, target) {
    const light = new T.RectAreaLight(color, power, width, height);
    light.position.set(...position);
    light.lookAt(...target);
    scene.add(light);
  }
  const x = corner ? 1.53 : -3.12;
  const z = corner ? 0.02 : -0.44;
  area(0xe5efff, day ? 6.4 : warm ? 1.6 : 4, corner ? 2.20 : 1.84, 1.4,
    [x,1.72,z], [0,1.72,z]);
  if (day) {
    const sun = new T.DirectionalLight(0xffedcc, 1.95);
    sun.position.set(corner ? 5.6 : -5.5, 2.9, 2.3);
    scene.add(sun);
  }
  const run = corner ? 0.05 : -1.65;
  area(0xffdbac, warm ? 15 : 8, 2.85, 0.032, [run,1.537,-1.77], [run,0.95,-2.04]);
  if (!corner) area(0xffdbac, 8, 0.7, 0.032,[1.42,1.537,-1.77],[1.42,0.95,-2.04]);
  if (!day) area(warm ? 0xffdab0 : 0xffffff, 2, 2.3, 1.1, [0,2.56,0.8], [0,0,-0.2]);
  return scene;
}

export function startPhoto(renderer, camera, root, layout, lighting, report, fail) {
  const resources = [];
  let frame;
  const dispose = () => {
    cancelAnimationFrame(frame);
    for (const resource of resources.splice(0).reverse()) resource.dispose();
  };
  try {
    const scene = prepare(root, layout, lighting, resources);
    const tracer = new WebGLPathTracer(renderer);
    resources.push(tracer);
    tracer.renderDelay = 0;
    tracer.fadeDuration = 0;
    tracer.rasterizeScene = false;
    tracer.renderToCanvas = false;
    tracer.bounces = 6;
    tracer.filterGlossyFactor = 0.35;
    tracer.multipleImportanceSampling = true;
    tracer.tiles.set(2,2);
    const pixels = renderer.domElement.width * renderer.domElement.height;
    tracer.renderScale = Math.min(1, Math.sqrt(300000 / pixels));
    tracer.textureSize.set(1024,1024);
    tracer.setScene(scene, camera);
    const filter = new DenoiseMaterial();
    const quad = new FullScreenQuad(filter);
    resources.push(quad, filter);
    let last = 0;
    function step() {
      try {
        tracer.renderSample();
        const samples = Math.floor(tracer.samples);
        if (samples > last) {
          last = samples;
          filter.map = tracer.target.texture;
          filter.sigma = samples < 32 ? 3 : 2;
          filter.threshold = Math.max(0.045, 0.45 / Math.sqrt(samples));
          quad.render(renderer);
          report(samples);
        }
        if (samples < 20) frame = requestAnimationFrame(step);
      } catch (error) {
        fail(error);
      }
    }
    frame = requestAnimationFrame(step);
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
