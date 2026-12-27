import { DepthTexture, HalfFloatType, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

export function createPostprocessing(renderer, scene, camera, invalidate) {
  if (!renderer.extensions.has("EXT_color_buffer_float")) return null;

  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    depthTexture: new DepthTexture(1, 1),
  });
  const composer = new EffectComposer(renderer, target);
  // resize() below already converts CSS dimensions to physical pixels.
  composer.setPixelRatio(1);
  // Share the beauty pass depth. Reconstructing normals avoids a second scene draw
  // and respects the depth-write setting on glazing and feathered contact shadows.
  const ao = new GTAOPass(scene, camera, 1, 1, { depthTexture: composer.readBuffer.depthTexture },
    { radius: 0.48, thickness: 0.22, samples: 12, scale: 1.6 }, { radius: 4, samples: 8 });
  ao.blendIntensity = 1;
  // Keep denoising stable when the same saved view is mounted again.
  const noise = ao.pdNoiseTexture.image.data;
  let seed = 7253;
  for (let index = 0; index < noise.length; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[index] = seed >>> 24;
  }
  const smaa = new SMAAPass();
  // Three loads the embedded lookup images asynchronously. Request one
  // settled redraw after both are ready so this works without a frame loop.
  const lookups = [smaa._areaTexture.image, smaa._searchTexture.image];
  function updateSmaa() {
    smaa.enabled = lookups.every((image) => image.complete && image.naturalWidth > 0);
    if (smaa.enabled) invalidate();
  }
  for (const image of lookups) image.addEventListener("load", updateSmaa);
  updateSmaa();
  for (const pass of [new RenderPass(scene, camera), ao, smaa, new OutputPass()]) {
    composer.addPass(pass);
  }

  return {
    resize(width, height, ratio) {
      // Size the composer in drawing-buffer pixels. AO runs at half that size.
      const pixelsWide = Math.max(1, Math.floor(width * ratio));
      const pixelsHigh = Math.max(1, Math.floor(height * ratio));
      composer.setSize(pixelsWide, pixelsHigh);
      ao.setSize(Math.max(1, Math.floor(pixelsWide / 2)), Math.max(1, Math.floor(pixelsHigh / 2)));
    },
    render() {
      if (ao.depthTexture !== composer.readBuffer.depthTexture) {
        ao.setGBuffer(composer.readBuffer.depthTexture);
      }
      composer.render();
    },
    dispose() {
      for (const image of lookups) {
        image.removeEventListener("load", updateSmaa);
        image.onload = null;
      }
      for (const pass of composer.passes) pass.dispose();
      // r187 omits these two materials from GTAOPass.dispose().
      ao.gtaoMaterial.dispose();
      ao.blendMaterial.dispose();
      composer.dispose();
    },
  };
}
