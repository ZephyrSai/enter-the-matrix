import * as THREE from 'three';
import { ACTIVE_CHARSET } from './characters.js';
import { getSharedGlyphAtlas } from './glyph-atlas.js';

/**
 * image-rain.js
 *
 * Renders an arbitrary image *entirely out of falling code*. A single quad and
 * one fragment shader: the plane is divided into a character grid, each cell
 * picks a glyph from the atlas and animates down its column, and the underlying
 * image only ever contributes colour and coverage.
 *
 * This is the vehicle for every concept artifact in the world — the spoon, the
 * white rabbit, the déjà-vu cat, the pills, the Agent — because "a thing that
 * is actually made of the code" is exactly the idea the film is built on.
 *
 * Sources may be a URL *or* a live canvas, which is how the procedurally drawn
 * silhouettes in world/silhouettes.js get in.
 */

const FONT_SIZE = 32;
const TRAIL_LENGTH = 30;
const GLOW_MAX_BLUR = 5;

/**
 * @param {THREE.Scene} scene
 * @param {Object} options
 * @param {string|HTMLCanvasElement} options.source Image URL or canvas
 * @param {number} [options.density] Higher = smaller glyphs = finer image
 * @param {number} [options.colorProminence] 0 = pure matrix green, 1 = source colour
 * @param {boolean} [options.contrastBoost]
 * @param {number} [options.brightness]
 * @param {number} [options.fadeInDuration] Seconds
 * @param {number} [options.edgeDissolve] 0 = hard silhouette, 1 = fully eaten edges
 * @param {[number,number,number]} [options.tint] Base glyph colour
 * @param {number} [options.maxSize] Longest side in world units
 * @param {number} [options.intensity] Overall alpha multiplier
 * @returns {{update:Function, mesh:THREE.Group, dispose:Function, dismiss:Function, isGone:Function, setTint:Function, setDetail:Function, setIntensity:Function}}
 */
export function setupImageRain(scene, options = {}) {
  const {
    source,
    density = 2.0,
    colorProminence = 0.95,
    contrastBoost = true,
    brightness = 1.5,
    fadeInDuration = 4.0,
    edgeDissolve = 1.0,
    tint = [0.0, 1.0, 0.26],
    maxSize = 80,
    intensity = 1.0
  } = options;

  const charW = 0.5 / density;
  const charH = 0.5 / density;

  const atlasCellWidth = FONT_SIZE + GLOW_MAX_BLUR * 2 + 4;
  const atlasCellHeight = FONT_SIZE + GLOW_MAX_BLUR * 2 + 4;

  // Shared across every artifact in the world — see glyph-atlas.js. Owned by
  // that module, so this instance must never dispose it.
  const { texture: glyphTexture } = getSharedGlyphAtlas(
    THREE, ACTIVE_CHARSET, atlasCellWidth, atlasCellHeight,
    FONT_SIZE, TRAIL_LENGTH, GLOW_MAX_BLUR
  );

  const uniforms = {
    imageTex:        { value: null },
    glyphTex:        { value: glyphTexture },
    time:            { value: 0 },
    age:             { value: 0 },
    fadeInDuration:  { value: fadeInDuration },
    atlasCells:      { value: new THREE.Vector2(ACTIVE_CHARSET.length, TRAIL_LENGTH) },
    gridSize:        { value: new THREE.Vector2(1, 1) },
    colorProminence: { value: colorProminence },
    contrastBoost:   { value: contrastBoost ? 1.0 : 0.0 },
    brightness:      { value: brightness },
    edgeDissolve:    { value: edgeDissolve },
    baseTint:        { value: new THREE.Vector3(tint[0], tint[1], tint[2]) },
    intensity:       { value: intensity },
    fadeOut:         { value: 1.0 }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D imageTex;
      uniform sampler2D glyphTex;
      uniform float time;
      uniform float age;
      uniform float fadeInDuration;
      uniform vec2  atlasCells;
      uniform vec2  gridSize;
      uniform float colorProminence;
      uniform float contrastBoost;
      uniform float brightness;
      uniform float edgeDissolve;
      uniform vec3  baseTint;
      uniform float intensity;
      uniform float fadeOut;

      varying vec2 vUv;

      float random(vec2 st) {
        return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
      }

      void main() {
        vec2 cell = floor(vUv * gridSize);
        vec2 cellUv = fract(vUv * gridSize);

        vec2 imgSampleUv = (cell + 0.5) / gridSize;
        vec4 imgColor = texture2D(imageTex, imgSampleUv);
        if (imgColor.a < 0.05) discard;

        // Source alpha modulates the output, it does not merely gate it. The
        // silhouettes in world/silhouettes.js are drawn with a soft outer halo,
        // so treating every texel above the discard threshold as fully lit
        // would render that halo as a slab of full-brightness code rain instead
        // of the gentle falloff it is meant to be. Photographs are opaque, so
        // this is a no-op for the residual self images.
        float coverage = smoothstep(0.05, 0.6, imgColor.a);

        vec3 imgRgb = imgColor.rgb * brightness;
        if (contrastBoost > 0.5) {
          imgRgb = clamp(((imgRgb - 0.5) * 1.5) + 0.5, 0.0, 1.0);
        }

        float colRand  = random(vec2(cell.x, 0.0));
        float charRand = random(cell);
        float charIndex = floor(charRand * atlasCells.x);

        float speed = 0.3 + colRand * 0.7;
        float totalDrops = gridSize.y / 20.0;
        float fallPhase = fract((cell.y / gridSize.y) * totalDrops + time * speed + colRand);

        float trailVisibility = 0.6;
        vec2 atlasCellSize = 1.0 / atlasCells;

        vec3  finalColor = vec3(0.0);
        float finalAlpha = 0.0;

        if (fallPhase <= trailVisibility) {
          float normalizedTrailPos = fallPhase / trailVisibility;
          float tIndex = floor(normalizedTrailPos * atlasCells.y);
          float atlasY = atlasCells.y - 1.0 - tIndex;

          vec2 glyphUv = vec2(
            (charIndex + cellUv.x) * atlasCellSize.x,
            (atlasY + cellUv.y) * atlasCellSize.y
          );

          vec4 atlasColor = texture2D(glyphTex, glyphUv);
          if (atlasColor.a > 0.05) {
            // Head of each drop blows out toward white, like the main rain.
            vec3 base = mix(baseTint, vec3(1.0, 1.0, 0.88),
                            max(0.0, 1.0 - normalizedTrailPos * 10.0));
            finalColor = mix(base, imgRgb, colorProminence) * atlasColor.rgb;
            finalAlpha = atlasColor.a;
          }
        } else {
          // Between drops, hold the image faintly so the shape never vanishes.
          vec2 glyphUv = vec2(
            (charIndex + cellUv.x) * atlasCellSize.x,
            cellUv.y * atlasCellSize.y
          );

          vec4 atlasColor = texture2D(glyphTex, glyphUv);
          if (atlasColor.a > 0.05) {
            // The still frames between drops hold the shape together. Without
            // them a silhouette only exists where a drop happens to be falling.
            finalColor = mix(baseTint * 0.55, imgRgb * 0.6, colorProminence) * atlasColor.rgb;
            finalAlpha = atlasColor.a * 0.55;
          }
        }

        // Organic edge erosion — used for the character portraits, disabled for
        // the hard-edged concept silhouettes.
        if (edgeDissolve > 0.001) {
          vec2 fromCenter = imgSampleUv - vec2(0.5);
          float dist = length(fromCenter * 2.0);
          float angle = atan(fromCenter.y, fromCenter.x);
          float blobNoise = sin(angle * 3.0) * 0.05 + cos(angle * 7.0) * 0.05;
          float modifiedDist = dist + blobNoise;

          float densityThreshold = smoothstep(0.6, 1.0, modifiedDist) * edgeDissolve;
          if (charRand < densityThreshold) discard;
          finalAlpha *= 1.0 - smoothstep(0.8, 1.0, modifiedDist) * edgeDissolve;
        }

        finalAlpha *= coverage * clamp(age / fadeInDuration, 0.0, 1.0) * fadeOut * intensity;
        if (finalAlpha <= 0.01) discard;

        gl_FragColor = vec4(finalColor, finalAlpha);
      }
    `
  });

  let geometry = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;

  // Quad size in world units, remembered so detail can be re-derived later.
  let quadW = 1;
  let quadH = 1;
  let detailScale = 1;

  /**
   * Level of detail. The glyph grid is the only thing that scales with cost
   * here — a coarser grid means fewer, larger characters and far less fragment
   * work — so LOD is a single uniform write with no rebuild and no pop.
   * @param {number} scale 1 = full, 0.5 = half-resolution glyph grid
   */
  function setDetail(scale) {
    const clamped = Math.max(0.15, Math.min(1, scale));
    if (Math.abs(clamped - detailScale) < 0.01) return;
    detailScale = clamped;
    uniforms.gridSize.value.set(
      (quadW / charW) * detailScale,
      (quadH / charH) * detailScale
    );
  }

  /** Sizes the quad to the source's aspect ratio and hands it to the shader. */
  function applyTexture(texture, imgW, imgH) {
    let finalW = imgW;
    let finalH = imgH;

    if (finalW > maxSize || finalH > maxSize) {
      if (finalW > finalH) {
        finalH = (maxSize / finalW) * finalH;
        finalW = maxSize;
      } else {
        finalW = (maxSize / finalH) * finalW;
        finalH = maxSize;
      }
    }

    geometry.dispose();
    geometry = new THREE.PlaneGeometry(finalW, finalH);
    mesh.geometry = geometry;

    quadW = finalW;
    quadH = finalH;
    uniforms.gridSize.value.set(
      (finalW / charW) * detailScale,
      (finalH / charH) * detailScale
    );
    uniforms.imageTex.value = texture;
    mesh.visible = true;
  }

  let sourceTexture;
  if (source instanceof HTMLCanvasElement) {
    sourceTexture = new THREE.CanvasTexture(source);
    sourceTexture.minFilter = THREE.LinearFilter;
    sourceTexture.magFilter = THREE.LinearFilter;
    applyTexture(sourceTexture, source.width, source.height);
  } else {
    sourceTexture = new THREE.TextureLoader().load(source, (texture) => {
      applyTexture(texture, texture.image.width, texture.image.height);
    });
  }

  const group = new THREE.Group();
  group.add(mesh);

  let dismissing = false;

  return {
    /** @param {number} dt Milliseconds (already time-scaled) */
    update(dt) {
      const seconds = dt / 1000;
      uniforms.time.value += seconds;
      uniforms.age.value += seconds;
      if (dismissing) {
        uniforms.fadeOut.value = Math.max(0, uniforms.fadeOut.value - seconds * 0.9);
      }
    },
    mesh: group,
    /** Starts a graceful dissolve rather than an instant pop-out. */
    dismiss() { dismissing = true; },
    isGone: () => dismissing && uniforms.fadeOut.value <= 0.001,
    setTint(r, g, b) { uniforms.baseTint.value.set(r, g, b); },
    setDetail,
    setIntensity(v) { uniforms.intensity.value = v; },
    dispose() {
      geometry.dispose();
      material.dispose();
      sourceTexture.dispose();
      // glyphTexture is shared and outlives this artifact.
    }
  };
}
