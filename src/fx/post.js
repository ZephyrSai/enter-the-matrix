/**
 * post.js
 *
 * Post-processing chain. Kept in one place so main.js only ever calls
 * `render()` and pushes a handful of mood values in.
 *
 * RenderPass -> UnrealBloom (phosphor halo) -> OutputPass (colour space)
 *            -> CRTPass (glass, grade, scanlines, glitch)
 *
 * Note: three's AfterimagePass was tried here for phosphor persistence and
 * removed. Its max() accumulation lifts the black floor into a grey veil, and
 * a grey floor is the one thing this look cannot survive — the Matrix is
 * mostly black. Persistence is faked by the horizontal bleed in the CRT shader
 * instead, which smears energy sideways without inventing any.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CRTShader } from './crt-shader.js';

/**
 * Builds the post chain.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @returns {{render:Function, resize:Function, setCamera:Function, crt:Object, bloom:Object, setQuality:Function}}
 */
export function setupPost(renderer, scene, camera) {
  const size = new THREE.Vector2();
  renderer.getSize(size);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(size.x, size.y);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(size.x, size.y),
    0.45,  // strength
    0.45,  // radius
    0.62   // threshold — only the glyph heads bloom, not the whole tail
  );
  composer.addPass(bloom);

  composer.addPass(new OutputPass());

  const crtPass = new ShaderPass(CRTShader);
  crtPass.renderToScreen = true;
  crtPass.uniforms.uResolution.value = [size.x, size.y];
  composer.addPass(crtPass);

  const crt = crtPass.uniforms;

  return {
    /**
     * @param {number} deltaSeconds Wall-clock delta (not affected by bullet time)
     */
    render(deltaSeconds) {
      crt.uTime.value += deltaSeconds;
      composer.render(deltaSeconds);
    },

    resize(width, height) {
      composer.setSize(width, height);
      composer.setPixelRatio(renderer.getPixelRatio());
      bloom.setSize(width, height);
      crt.uResolution.value = [width, height];
    },

    setCamera(cam) {
      renderPass.camera = cam;
    },

    /**
     * Drops the expensive passes on weak hardware.
     * @param {'high'|'low'} level
     */
    setQuality(level) {
      const low = level === 'low';
      bloom.enabled = !low;
      crt.uBleed.value = low ? 0.0 : 0.5;
      crt.uNoise.value = low ? 0.03 : 0.055;
    },

    crt,
    bloom
  };
}
