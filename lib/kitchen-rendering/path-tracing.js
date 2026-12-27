import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { GradientEquirectTexture, WebGLPathTracer } from "three-gpu-pathtracer/src/index.js";

// Build an independent transport scene. Screen-space shadows, the reflection
// plane and raster fill lights would count the same energy twice.
export function prepare(root, layout, lighting, resources, room, hdr) {
  const scene = new T.Scene();
  const gallery = layout === "gallery";
  const corner = layout === "corner" || gallery;
  const day = lighting === "daylight";
  const warm = lighting === "warm" || lighting === "sunset";
  const materials = new Map();
  const geometries = new Map();
  if (hdr) {
    // The tracer samples the radiance panorama directly, not the raster PMREM.
    scene.environment = hdr;
    scene.environmentIntensity = day ? 0.85 : warm ? 0.24 : 0.56;
  } else {
    const sky = new GradientEquirectTexture(128);
    resources.push(sky);
    sky.topColor.setRGB(0.74, 0.84, 1);
    sky.bottomColor.setRGB(0.3, 0.24, 0.17);
    sky.update();
    scene.environment = sky;
    scene.environmentIntensity = day ? 0.34 : 0.17;
  }
  scene.background = root.background?.isTexture ? root.background : new T.Color(0xd9d4ce);
  scene.backgroundIntensity=root.backgroundIntensity??1;
  root.updateMatrixWorld(true);
  root.traverseVisible(object => {
    if (!object.isMesh || object.material.isShaderMaterial) return;
    const original = object.material;
    if (!materials.has(original)) {
      const mat = original.isMeshBasicMaterial
        ? new T.MeshStandardMaterial({ color: 0, emissive: original.color, emissiveMap: original.map })
        : original.isMeshPhysicalMaterial ? original.clone() : new T.MeshStandardMaterial().copy(original);
      mat.side = T.DoubleSide;
      if (original.name === "Laminated glass") {
        // Approximate thin glazing with stochastic alpha at each interface.
        // Each face reflects ~4% at normal incidence. Keep polished edges.
        Object.assign(mat, {
          opacity: 0.045, transparent: true, metalness: 1, roughness: 0.055,
          color: new T.Color(0xe5faf6), castShadow: false,
        });
      }
      if (!root.isScene && original.name === "subway") mat.roughness = 0.32;
      if (!root.isScene && original.name === "oak") mat.roughness = 0.5;
      if (object.name === "Oven glass") {
        mat.color.set(0x343938);
        mat.metalness = 0.6;
        mat.roughness = 0.078;
      }
      if (object.name === "Exposed window glazing" || object.name === "window") {
        mat.castShadow = false;
        mat.emissiveIntensity = day ? 1.35 : 0.58;
      }
      mat.aoMap = null;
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
      mesh.name = object.name;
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
  // Studio 2.0 already places calibrated emitters on the live architecture.
  if(root.isScene){
    // Preserve lights mounted on appliances, including the hood's local target.
    root.traverseVisible(source => {
      if (!(source.isRectAreaLight || source.isDirectionalLight || source.isSpotLight || source.isPointLight) || !source.intensity) return;
      const light = source.clone(false);
      source.matrixWorld.decompose(light.position, light.quaternion, light.scale);
      if (source.target) {
        source.target.getWorldPosition(light.target.position);
        scene.add(light.target);
      }
      scene.add(light);
    });
    return scene;
  }
  if (room) {
    // Light the inside face of each opening, including openings backed by
    // solid estimated walls. Avoid placing preset kitchen lights in the room.
    const windows = room.parts.filter(part => part.kind === "window");
    for (const {x,y,z,width,height,depth} of windows) {
      const side = depth > width;
      const middle = y + height / 2;
      const inset = Math.min(width,depth)/2 + 0.025;
      const position = [side ? x - Math.sign(x)*inset : x, middle, side ? z : z - Math.sign(z)*inset];
      area(0xe3efff, day ? 7 : warm ? 1.8 : 4, Math.max(width,depth)*0.94, height*0.94,
        position, [side ? 0 : x, middle, side ? z : 0]);
    }
    const uppers = room.parts.filter(part => part.kind === "cabinet" && part.y > 1.25);
    for (const unit of uppers.slice(0,8)) {
      const {x,y,z,width,depth} = unit;
      const side = depth > width;
      const direction = (side ? x : z) > 0 ? -1 : 1;
      const inset = direction * Math.min(width,depth)*0.27;
      const light = new T.RectAreaLight(0xffdbad, warm ? 18 : 11, Math.max(width,depth)*0.95, 0.045);
      light.position.set(side ? x+inset : x,y-0.015,side ? z : z+inset);
      light.up.set(side ? 1 : 0,0,side ? 0 : 1);
      light.lookAt(x,y-0.55,z);
      scene.add(light);
    }
    area(warm ? 0xffd5a2 : 0xfff5e5, windows.length && day ? 1.6 : 3.2,
      room.width*0.75, room.depth*0.65, [0,room.height-0.025,0.01], [0,0,0]);
    return scene;
  }
  const x = corner ? 1.53 : -3.12;
  const z = corner ? 0.02 : -0.44;
  area(0xe5efff, day ? 5.2 : warm ? 1.6 : 4, corner ? 2.20 : 1.84, 1.4,
    [x,1.72,z], [0,1.72,z]);
  if (day) {
    const sun = new T.DirectionalLight(0xffe5bf, gallery ? 4.1 : 3.1);
    sun.position.set(corner ? 4.6 : -4.6, 2.25, 5.3);
    scene.add(sun);
  }
  const run = corner ? 0.05 : -1.65;
  if (gallery) area(0xffd99e, 22, 1.98, 0.036,[0.48,2.583,-1.925],[0.48,1.31,-2.07]);
  if (!gallery) area(0xffdbac, warm ? 21 : 13, 2.85, 0.055, [run,1.537,-1.84], [run,1.12,-2.06]);
  if (!corner) area(0xffdbac, 8, 0.7, 0.032,[1.42,1.537,-1.77],[1.42,0.95,-2.04]);
  if (day) area(0xfff7eb, 1.6, 2.7, 2.1, [0,1.5,4.6], [0,1,-1]);
  if (!day) area(warm ? 0xffdab0 : 0xffffff, 2, 2.3, 1.1, [0,2.56,0.8], [0,0,-0.2]);
  return scene;
}

export function startPhoto(renderer, camera, root, layout, lighting, report, fail, room, hdr) {
  const resources = [];
  let frame;
  const dispose = () => {
    cancelAnimationFrame(frame);
    for (const resource of resources.splice(0).reverse()) resource.dispose();
  };
  try {
    const scene = prepare(root, layout, lighting, resources, room, hdr);
    const tracer = new WebGLPathTracer(renderer);
    resources.push(tracer);
    tracer.renderDelay = 0;
    tracer.fadeDuration = 0;
    tracer.rasterizeScene = false;
    tracer.renderToCanvas = false;
    tracer.bounces = 6;
    tracer.transmissiveBounces = 8;
    tracer.filterGlossyFactor = 0.35;
    tracer.multipleImportanceSampling = true;
    tracer.tiles.set(2,2);
    const pixels = renderer.domElement.width * renderer.domElement.height;
    tracer.renderScale = root.isScene ? 1 : Math.min(1, Math.sqrt(1100000 / pixels));
    tracer.textureSize.set(1024,1024);
    tracer.setScene(scene, camera);
    // A clean raster guide keeps the filter from blending adjacent finishes.
    const guide = new T.WebGLRenderTarget(Math.round(renderer.domElement.width * tracer.renderScale),
      Math.round(renderer.domElement.height * tracer.renderScale));
    resources.push(guide);
    const previous = renderer.getRenderTarget();
    const fill = new T.AmbientLight(0xffffff, 1.6);
    scene.add(fill);
    try {
      renderer.setRenderTarget(guide);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
      scene.remove(fill);
    }
    const filter = new T.ShaderMaterial({
      uniforms: { radiance: { value: null }, guide: { value: guide.texture } },
      vertexShader: `
        varying vec2 coord;
        void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }
      `,
      fragmentShader: `
        uniform sampler2D radiance, guide;
        varying vec2 coord;
        void main(){
          vec2 pixel=1./vec2(textureSize(radiance,0));
          vec3 base=sqrt(texture2D(guide,coord).rgb);
          vec3 center=sqrt(max(vec3(0.),texture2D(radiance,coord).rgb));
          vec3 sum=vec3(0.);
          float total=0.;
          for(int i=-3;i<=3;i++) for(int j=-3;j<=3;j++){
            vec2 delta=vec2(i,j);
            vec2 p=coord+pixel*delta;
            vec3 diff=sqrt(texture2D(guide,p).rgb)-base;
            vec3 value=max(vec3(0.),texture2D(radiance,p).rgb);
            vec3 range=sqrt(value)-center;
            float w=exp(-dot(delta,delta)*0.32-dot(diff,diff)*160.-min(2.,dot(range,range)*12.));
            sum+=w*value;
            total+=w;
          }
          gl_FragColor=vec4(sum/total,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const quad = new FullScreenQuad(filter);
    resources.push(quad, filter);
    let last = 0;
    function step() {
      try {
        tracer.renderSample();
        const samples = Math.floor(tracer.samples);
        if (samples > last) {
          last = samples;
          filter.uniforms.radiance.value = tracer.target.texture;
          // The modal displays the proof while the still converges. Filter just
          // the finished frame instead of running 49 taps per pixel every pass.
          if (!root.isScene || samples === 64) quad.render(renderer);
          report(samples);
        }
        if (samples < (root.isScene ? 64 : 128)) frame = requestAnimationFrame(step);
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
