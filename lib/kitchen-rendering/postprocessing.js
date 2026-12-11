import { DepthTexture, HalfFloatType, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";

export function createPostprocessing(renderer, scene, camera) {
  if (!renderer.extensions.has("EXT_color_buffer_float")) return null;

  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    depthTexture: new DepthTexture(1, 1),
  });
  const composer = new EffectComposer(renderer, target);
  // Share the beauty pass depth. Reconstructing normals avoids a second scene draw
  // and respects the depth-write setting on glazing and feathered contact shadows.
  const ao = new GTAOPass(scene, camera, 1, 1, { depthTexture: composer.readBuffer.depthTexture },
    { radius: 0.30, thickness: 0.13, samples: 8 }, { radius: 4, samples: 8 });
  ao.blendIntensity = 0.53;
  // Keep denoising stable when the same saved view is mounted again.
  const noise = ao.pdNoiseTexture.image.data;
  let seed = 7253;
  for (let index = 0; index < noise.length; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[index] = seed >>> 24;
  }
  const fxaa = new ShaderPass(FXAAShader);
  for (const pass of [new RenderPass(scene, camera), ao, new OutputPass(), fxaa]) {
    composer.addPass(pass);
  }

  return {
    resize(width, height, ratio) {
      // Size the composer in drawing-buffer pixels. AO runs at half that size.
      const pixelsWide = Math.max(1, Math.floor(width * ratio));
      const pixelsHigh = Math.max(1, Math.floor(height * ratio));
      composer.setSize(pixelsWide, pixelsHigh);
      ao.setSize(Math.max(1, Math.floor(pixelsWide / 2)), Math.max(1, Math.floor(pixelsHigh / 2)));
      fxaa.uniforms.resolution.value.set(1 / pixelsWide, 1 / pixelsHigh);
    },
    render() {
      if (ao.depthTexture !== composer.readBuffer.depthTexture) {
        ao.setGBuffer(composer.readBuffer.depthTexture);
      }
      composer.render();
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose();
      // r187 omits these two materials from GTAOPass.dispose().
      ao.gtaoMaterial.dispose();
      ao.blendMaterial.dispose();
      composer.dispose();
    },
  };
}
