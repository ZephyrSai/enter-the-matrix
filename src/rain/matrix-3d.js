import * as THREE from 'three';
import { ACTIVE_CHARSET } from './characters.js';
import { createGlyphAtlas } from './glyph-atlas.js';
import { Trail } from './trails.js';

/**
 * matrix-3d.js
 *
 * The code rain itself — a single InstancedMesh of billboarded glyph quads fed
 * from a sparse pool of falling trails.
 *
 * Three things changed in the revamp:
 *
 *  1. Colour moved off the texture and into the shader, so the whole world can
 *     be re-graded at runtime (green -> red under Agent infection, dark-on-white
 *     inside the Construct, cold blue in bullet time).
 *  2. A world-space *bend field* now displaces instances in the vertex shader.
 *     That is the "there is no spoon" mechanic: the code physically yields
 *     around whatever the player is looking at.
 *  3. Density roughly doubled, because the film's rain is a wall, not a drizzle.
 */

// Atlas / glyph configuration
const FONT_SIZE = 32;
const TRAIL_LENGTH = 30;
const GLOW_MAX_BLUR = 5;

// Rain behaviour
const MIN_SPEED = 9;
const MAX_SPEED = 26;
const MIN_CAMERA_DISTANCE = 5.0; // stop glyphs from smearing across the lens

// Grid
const CHAR_WIDTH = 1.0;
const CHAR_HEIGHT = 1.0;
const SPACING_Z = 1.0;

const NUM_TRAILS = 900;
const MAX_INSTANCES = 62000;
const SPAWN_RANGE = 250;

/**
 * Builds the 3D rain.
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} initialCamera
 * @param {Object} world Shared world state (see core/world.js)
 * @returns {{update:Function, resize:Function, getMesh:Function, setDensity:Function}}
 */
export function setupRain3D(scene, initialCamera, world) {
  const atlasCellWidth = FONT_SIZE + GLOW_MAX_BLUR * 2 + 4;
  const atlasCellHeight = FONT_SIZE + GLOW_MAX_BLUR * 2 + 4;

  let texture;
  const { atlasCanvas } = createGlyphAtlas(
    ACTIVE_CHARSET,
    atlasCellWidth,
    atlasCellHeight,
    FONT_SIZE,
    TRAIL_LENGTH,
    GLOW_MAX_BLUR,
    () => { if (texture) texture.needsUpdate = true; }
  );

  texture = new THREE.CanvasTexture(atlasCanvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const geometry = new THREE.PlaneGeometry(CHAR_WIDTH, CHAR_HEIGHT);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  // Uniforms shared with the injected shader chunks. Captured here so the
  // animation loop can push world state straight at the GPU.
  const rainUniforms = {
    atlasCells:    { value: new THREE.Vector2(ACTIVE_CHARSET.length, TRAIL_LENGTH) },
    minCameraDist: { value: MIN_CAMERA_DISTANCE },
    uTime:         { value: 0 },
    uHeadColor:    { value: world.palette.head },
    uBodyColor:    { value: world.palette.body },
    uTailColor:    { value: world.palette.tail },
    uBendPoint:    { value: world.bend.point },
    uBendStrength: { value: 0 },
    uBendRadius:   { value: world.bend.radius },
    uRipple:       { value: 0 },
    uRippleRadius: { value: 0 },
    uFlicker:      { value: 1 },
    // Lifts the low end of the glyph alpha ramp. Left at 1 inside the Matrix;
    // pulled down in the Construct, where dim glyphs over white would otherwise
    // vanish instead of reading as grey.
    uAlphaGamma:   { value: 1.0 }
  };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rainUniforms);

    shader.vertexShader = `
      attribute vec2 instanceUvInfo;
      uniform vec2  atlasCells;
      uniform float minCameraDist;
      uniform float uTime;
      uniform vec3  uBendPoint;
      uniform float uBendStrength;
      uniform float uBendRadius;
      uniform float uRipple;
      uniform float uRippleRadius;
      uniform float uFlicker;
      varying float vVisible;
      varying float vTrail;
      varying float vBright;

      float rainHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
       vVisible = instanceUvInfo.y >= 0.0 ? 1.0 : 0.0;
       if (vVisible > 0.0) {
           float cellX = 1.0 / atlasCells.x;
           float cellY = 1.0 / atlasCells.y;
           float atlasY = atlasCells.y - 1.0 - instanceUvInfo.y;
           vTrail = instanceUvInfo.y / max(1.0, atlasCells.y - 1.0);
           vMapUv.x = (vMapUv.x * cellX) + (instanceUvInfo.x * cellX);
           vMapUv.y = (vMapUv.y * cellY) + (atlasY * cellY);
       } else {
           gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
           return;
       }
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
       vec4 instanceWorldPos = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);

       // ---- the bend field: "there is no spoon" -------------------------
       vec3 toBend = instanceWorldPos.xyz - uBendPoint;
       float bendDist = length(toBend);
       vec3 bendDir = bendDist > 0.0001 ? toBend / bendDist : vec3(0.0, 1.0, 0.0);

       float falloff = 1.0 - smoothstep(0.0, uBendRadius, bendDist);
       instanceWorldPos.xyz += bendDir * falloff * uBendStrength;

       // Expanding shockwave ring when the code is struck.
       if (uRipple > 0.001) {
         float ring = exp(-pow((bendDist - uRippleRadius) * 0.09, 2.0)) * uRipple;
         instanceWorldPos.xyz += bendDir * ring * 16.0;
       }

       // Slow standing wave so the lattice never looks rigid.
       instanceWorldPos.x += sin(instanceWorldPos.y * 0.06 + uTime * 0.4) * 0.18;
       instanceWorldPos.z += cos(instanceWorldPos.y * 0.05 - uTime * 0.33) * 0.18;

       // ---- occasional phosphor flare ----------------------------------
       float flick = rainHash(floor(instanceWorldPos.xz * 1.7) + floor(uTime * 4.0));
       vBright = 1.0 + step(0.988, flick) * 1.9 * uFlicker;

       // ---- Y-axis billboarding -----------------------------------------
       vec3 toCamera = cameraPosition - instanceWorldPos.xyz;
       float distToCam = length(toCamera);
       toCamera.y = 0.0;

       if (length(toCamera) > 0.0001) {
           toCamera = normalize(toCamera);
       } else {
           toCamera = vec3(0.0, 0.0, 1.0);
       }

       vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCamera));
       mat3 rot = mat3(right, vec3(0.0, 1.0, 0.0), toCamera);

       vec3 billboardedPos = rot * transformed;
       vec4 mvPosition = viewMatrix * vec4(billboardedPos + instanceWorldPos.xyz, 1.0);

       if (distToCam < minCameraDist) {
           gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
       } else {
           gl_Position = projectionMatrix * mvPosition;
       }
      `
    );

    shader.fragmentShader = `
      uniform vec3 uHeadColor;
      uniform vec3 uBodyColor;
      uniform vec3 uTailColor;
      uniform float uAlphaGamma;
      varying float vVisible;
      varying float vTrail;
      varying float vBright;
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
       if (vVisible < 0.5) discard;
       vec4 glyphSample = texture2D(map, vMapUv);
       if (glyphSample.a < 0.015) discard;

       // The atlas is greyscale; all colour identity lives here.
       vec3 glyphColor = vTrail < 0.02
         ? uHeadColor
         : mix(uBodyColor, uTailColor, pow(vTrail, 0.55));

       diffuseColor = vec4(glyphColor * vBright, pow(glyphSample.a, uAlphaGamma) * opacity);
      `
    );
  };

  const mesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  const instanceUvInfo = new Float32Array(MAX_INSTANCES * 2);
  const uvAttribute = new THREE.InstancedBufferAttribute(instanceUvInfo, 2);
  uvAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('instanceUvInfo', uvAttribute);

  const _identityMatrix = new THREE.Matrix4();
  for (let i = 0; i < MAX_INSTANCES; i++) {
    mesh.setMatrixAt(i, _identityMatrix);
    instanceUvInfo[i * 2 + 0] = 0;
    instanceUvInfo[i * 2 + 1] = -1;
  }
  uvAttribute.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);

  const trails = [];
  let globalTime = 0;
  let currentBlending = THREE.AdditiveBlending;

  /**
   * Hashes a world grid coordinate into a stable glyph index, with a slice of
   * the grid re-rolling on a timer so the code always looks like it is being
   * rewritten rather than merely scrolling.
   */
  function getCharIndex(cx, cy, cz) {
    const hash = Math.abs(((cx + 1000000) * 73856093) ^ ((cy + 1000000) * 19349663) ^ ((cz + 1000000) * 83492791));

    const flipChance = hash % 100;
    if (flipChance > 68) {
      const flipPeriod = 90 + (hash % 780);
      const timeOffset = Math.floor(globalTime / flipPeriod);
      const dynamicHash = hash ^ (timeOffset * 104729);
      return Math.abs(dynamicHash) % ACTIVE_CHARSET.length;
    }

    return hash % ACTIVE_CHARSET.length;
  }

  const _forward = new THREE.Vector3();
  const _center = new THREE.Vector3();
  const _start = new THREE.Vector3();
  const _fallDir = new THREE.Vector3(0, -1, 0);

  function spawnTrail(index, camera) {
    camera.getWorldDirection(_forward);
    _center.copy(camera.position).addScaledVector(_forward, SPAWN_RANGE / 2);

    _start.set(
      _center.x + (Math.random() - 0.5) * SPAWN_RANGE,
      _center.y + (Math.random() - 0.5) * SPAWN_RANGE + SPAWN_RANGE / 2,
      _center.z + (Math.random() - 0.5) * SPAWN_RANGE
    );

    const speed = Math.random() * (MAX_SPEED - MIN_SPEED) + MIN_SPEED;

    if (trails[index]) {
      trails[index].reset(_start, _fallDir, speed);
    } else {
      trails.push(new Trail(_start, _fallDir, speed));
    }
  }

  for (let i = 0; i < NUM_TRAILS; i++) {
    spawnTrail(i, initialCamera);
  }

  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const sqSpawnRange = SPAWN_RANGE * SPAWN_RANGE;

  const _trailCenter = new THREE.Vector3();
  const _sphere = new THREE.Sphere();
  const _dir = new THREE.Vector3();

  /**
   * @param {number} deltaTime Scaled milliseconds (bullet time already applied)
   * @param {THREE.Camera} camera
   */
  function update(deltaTime, camera) {
    globalTime += deltaTime;

    // Push world mood at the shader.
    rainUniforms.uTime.value = globalTime / 1000;
    rainUniforms.uHeadColor.value = world.palette.head;
    rainUniforms.uBodyColor.value = world.palette.body;
    rainUniforms.uTailColor.value = world.palette.tail;
    rainUniforms.uBendStrength.value = world.bend.strength;
    rainUniforms.uBendRadius.value = world.bend.radius;
    rainUniforms.uRipple.value = world.bend.ripple;
    rainUniforms.uRippleRadius.value = world.bend.rippleRadius;

    // Inside the Construct the background is white, so additive blending would
    // erase the glyphs entirely. Swap to normal alpha compositing.
    const inConstruct = world.paletteName === 'construct';
    rainUniforms.uAlphaGamma.value += ((inConstruct ? 0.42 : 1.0) - rainUniforms.uAlphaGamma.value) * 0.05;

    const wantBlending = inConstruct
      ? THREE.NormalBlending
      : THREE.AdditiveBlending;
    if (wantBlending !== currentBlending) {
      currentBlending = wantBlending;
      material.blending = wantBlending;
      material.needsUpdate = true;
    }

    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    const activeTrails = Math.max(80, Math.floor(trails.length * world.density));
    let instanceCount = 0;

    for (let i = 0; i < trails.length; i++) {
      const trail = trails[i];
      trail.update(deltaTime);

      const distSq = trail.position.distanceToSquared(camera.position);
      if (trail.position.y < camera.position.y - SPAWN_RANGE || distSq > sqSpawnRange * 1.5) {
        spawnTrail(i, camera);
        continue;
      }

      if (i >= activeTrails) continue;

      _trailCenter.copy(trail.position);
      _dir.copy(trail.direction).multiplyScalar(-trail.totalLength / 2);
      _trailCenter.add(_dir);
      _sphere.set(_trailCenter, trail.totalLength / 2 + CHAR_HEIGHT);
      if (!frustum.intersectsSphere(_sphere)) continue;

      for (let d = 0; d < trail.drops.length; d++) {
        const drop = trail.drops[d];
        const samples = Math.floor(drop.length / CHAR_HEIGHT);

        for (let j = 0; j <= samples; j++) {
          if (instanceCount >= MAX_INSTANCES) break;

          const dropOffset = drop.yOffset;
          const px = trail.position.x - trail.direction.x * ((j + dropOffset) * CHAR_HEIGHT);
          const py = trail.position.y - trail.direction.y * ((j + dropOffset) * CHAR_HEIGHT);
          const pz = trail.position.z - trail.direction.z * ((j + dropOffset) * CHAR_HEIGHT);

          const snappedX = Math.round(px / CHAR_WIDTH) * CHAR_WIDTH;
          const snappedY = Math.round(py / CHAR_HEIGHT) * CHAR_HEIGHT;
          const snappedZ = Math.round(pz / SPACING_Z) * SPACING_Z;

          // Direct buffer write — avoids the cost of dummy.updateMatrix().
          const matrixOffset = instanceCount * 16;
          const matrixArray = mesh.instanceMatrix.array;
          matrixArray[matrixOffset + 12] = snappedX;
          matrixArray[matrixOffset + 13] = snappedY;
          matrixArray[matrixOffset + 14] = snappedZ;

          const worldCx = Math.round(px / CHAR_WIDTH);
          const worldCy = Math.round(py / CHAR_HEIGHT);
          const worldCz = Math.round(pz / SPACING_Z);

          instanceUvInfo[instanceCount * 2 + 0] = getCharIndex(worldCx, worldCy, worldCz);
          instanceUvInfo[instanceCount * 2 + 1] = Math.floor((j / samples) * (TRAIL_LENGTH - 1));

          instanceCount++;
        }
      }
    }

    mesh.count = instanceCount;
    mesh.instanceMatrix.needsUpdate = true;
    uvAttribute.needsUpdate = true;
  }

  function resize() { /* grid is camera-relative; nothing to rebuild */ }

  return { update, resize, getMesh: () => mesh };
}
