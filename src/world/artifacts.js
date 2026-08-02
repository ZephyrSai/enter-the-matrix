import * as THREE from 'three';
import { setupImageRain } from '../rain/image-rain.js';
import { SILHOUETTES } from './silhouettes.js';

/**
 * artifacts.js
 *
 * The concepts of the Matrix, placed *inside* the Matrix.
 *
 * Every idea the film runs on gets a physical manifestation floating in the
 * rain, built out of the rain: the spoon that isn't there, the white rabbit you
 * are supposed to follow, the cat you see twice, the two pills, the Agent that
 * copies itself, the hardline you leave through. Flying close to one is the
 * interaction — proximity fires the concept's effect on the world and speaks its
 * line.
 */

/** @type {Object<string, Object>} */
export const CONCEPTS = {
  spoon: {
    title: 'THE SPOON',
    line: 'There is no spoon.',
    hint: 'It is not the spoon that bends.',
    build: () => ({
      source: SILHOUETTES.spoon(),
      tint: [0.65, 1.0, 0.75],
      colorProminence: 0.3,
      edgeDissolve: 0.0,
      density: 1.7,
      brightness: 2.4,
      intensity: 1.9,
      maxSize: 62
    }),
    radius: 60,
    /** The code physically yields around it — the whole point of the scene. */
    enter(artifact, world) {
      world.bend.owner = 'artifact';
      world.bend.point.copy(artifact.group.position);
      world.bend.radius = 40;
      world.bend.target = 9;
      world.bend.ripple = 1;
      world.bend.rippleRadius = 0;
    },
    leave(artifact, world) {
      world.bend.owner = 'gaze';
      world.bend.target = 0;
    }
  },

  rabbit: {
    title: 'THE WHITE RABBIT',
    line: 'Follow the white rabbit.',
    hint: 'It is running. Keep up.',
    build: () => ({
      source: SILHOUETTES.rabbit(),
      tint: [0.9, 1.0, 0.95],
      colorProminence: 0.45,
      edgeDissolve: 0.0,
      density: 1.7,
      brightness: 2.6,
      intensity: 2.1,
      maxSize: 56
    }),
    radius: 55,
    drift: new THREE.Vector3(0, 0, -14), // it always runs ahead of you
    enter(artifact, world) {
      world.punch(0.25);
      world.emit('concept:rabbit');
    }
  },

  cat: {
    title: 'DÉJÀ VU',
    line: 'A glitch in the Matrix.',
    hint: 'It happens when they change something.',
    build: () => ({
      source: SILHOUETTES.cat(),
      tint: [0.55, 1.0, 0.7],
      colorProminence: 0.35,
      edgeDissolve: 0.0,
      density: 1.7,
      brightness: 2.4,
      intensity: 1.9,
      maxSize: 54
    }),
    radius: 55,
    /** Seeing it is the trigger: the world stutters and repeats itself. */
    enter(artifact, world) {
      world.emit('concept:dejavu', artifact);
    }
  },

  redpill: {
    title: 'THE RED PILL',
    line: 'You stay in Wonderland.',
    hint: 'I show you how deep the rabbit hole goes.',
    build: () => ({
      source: SILHOUETTES.redpill(),
      tint: [1.0, 0.2, 0.2],
      colorProminence: 0.8,
      edgeDissolve: 0.0,
      density: 2.0,
      brightness: 2.6,
      intensity: 2.2,
      maxSize: 42
    }),
    radius: 45,
    enter(artifact, world) {
      world.emit('concept:redpill');
    }
  },

  bluepill: {
    title: 'THE BLUE PILL',
    line: 'The story ends.',
    hint: 'You believe whatever you want to believe.',
    build: () => ({
      source: SILHOUETTES.bluepill(),
      tint: [0.2, 0.55, 1.0],
      colorProminence: 0.8,
      edgeDissolve: 0.0,
      density: 2.0,
      brightness: 2.6,
      intensity: 2.2,
      maxSize: 42
    }),
    radius: 45,
    enter(artifact, world) {
      world.emit('concept:bluepill');
    }
  },

  agent: {
    title: 'AGENT',
    line: 'They are the gatekeepers.',
    hint: 'Anyone still plugged in is one of them.',
    build: () => ({
      source: SILHOUETTES.agent(),
      tint: [1.0, 0.3, 0.3],
      colorProminence: 0.7,
      edgeDissolve: 0.0,
      density: 1.6,
      brightness: 2.4,
      intensity: 1.6,
      maxSize: 58
    }),
    radius: 62,
    /** An Agent is a program that copies itself into everything it touches. */
    enter(artifact, world) {
      world.emit('concept:agent', artifact);
    }
  },

  door: {
    title: 'THE DOOR',
    line: 'The problem is choice.',
    hint: 'One leads on. One goes back.',
    build: () => ({
      source: SILHOUETTES.door(),
      tint: [0.6, 1.0, 0.72],
      colorProminence: 0.35,
      edgeDissolve: 0.0,
      density: 1.6,
      brightness: 2.4,
      intensity: 1.9,
      maxSize: 68
    }),
    radius: 50,
    enter(artifact, world) {
      world.blowout(0.35);
      world.emit('concept:door');
    }
  },

  hardline: {
    title: 'THE HARDLINE',
    line: 'The only way out.',
    hint: 'Pick it up.',
    build: () => ({
      source: SILHOUETTES.phone(),
      tint: [0.7, 1.0, 0.8],
      colorProminence: 0.35,
      edgeDissolve: 0.0,
      density: 1.7,
      brightness: 2.4,
      intensity: 2.0,
      maxSize: 58
    }),
    radius: 48,
    enter(artifact, world) {
      world.emit('concept:hardline');
    }
  }
};

/** Photographic "residual self images" — the mental projection of the self. */
const RESIDUALS = [
  { src: new URL('../assets/images/neo.png', import.meta.url).href, title: 'RESIDUAL SELF IMAGE', line: 'The mental projection of your digital self.' },
  { src: new URL('../assets/images/morpheus.png', import.meta.url).href, title: 'RESIDUAL SELF IMAGE', line: 'What is real? How do you define real?' },
  { src: new URL('../assets/images/trinity.jpg', import.meta.url).href, title: 'RESIDUAL SELF IMAGE', line: 'The Matrix cannot tell you who you are.' },
  { src: new URL('../assets/images/smith.png', import.meta.url).href, title: 'ANOMALY DETECTED', line: 'It is the sound of inevitability.' },
  { src: new URL('../assets/images/smith2.png', import.meta.url).href, title: 'ANOMALY DETECTED', line: 'Never send a human to do a machine\'s job.' },
  { src: new URL('../assets/images/matrix.jpg', import.meta.url).href, title: 'SOURCE FRAGMENT', line: 'This is your last chance.' }
];

/**
 * Creates the artifact manager.
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {Object} world
 * @param {{say:Function}} ui
 * @returns {Object}
 */
export function setupArtifacts(scene, camera, world, ui) {
  /** @type {Array<Object>} */
  const active = [];

  const _dir = new THREE.Vector3();
  const _spawnPos = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();

  let residualBag = [];

  /**
   * Artifacts the *player* is responsible for. Sector-owned ones are managed by
   * the world and must not count against a summon, or a full neighbourhood
   * silently refuses every button press.
   * @returns {number}
   */
  function unmanagedCount() {
    let n = 0;
    for (const a of active) if (!a.managed) n++;
    return n;
  }

  /**
   * A position directly ahead, ignoring clearance. The last resort for an
   * explicit request: the player asked for this, so it has to appear.
   * @param {number} distance
   * @returns {THREE.Vector3}
   */
  function placeAhead(distance = 72) {
    _dir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    return camera.position.clone().addScaledVector(_dir, distance);
  }

  /**
   * Finds a clear position in front of the camera.
   * @param {number} minDist
   * @param {number} spread
   * @param {number} clearance
   * @returns {THREE.Vector3|null}
   */
  function findSpawnPosition(minDist = 62, spread = 0.5, clearance = 52) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const distance = minDist + Math.random() * 38;
      // Keep concepts inside the frame. An idea the player never sees is not
      // in the world as far as they are concerned.
      _dir.set(
        (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * spread * 0.5,
        -1
      ).normalize().applyQuaternion(camera.quaternion);

      _spawnPos.copy(camera.position).addScaledVector(_dir, distance);

      let clear = true;
      for (const a of active) {
        if (_spawnPos.distanceTo(a.group.position) < clearance) { clear = false; break; }
      }
      if (clear) return _spawnPos.clone();
    }
    return null;
  }

  /**
   * Spawns a named concept artifact.
   * @param {string} name Key of CONCEPTS
   * @param {{position?:THREE.Vector3, silent?:boolean, ttl?:number, overrides?:Object,
   *          managed?:boolean, detail?:number, faceCamera?:boolean}} [opts]
   * @returns {Object|null}
   */
  function spawn(name, opts = {}) {
    const def = CONCEPTS[name];
    if (!def) return null;
    // Sector-owned artifacts carry their own budget and lifetime, so they are
    // exempt from the ambient cap and from the timed cull below.
    if (!opts.managed && !opts.force && unmanagedCount() >= 6) return null;

    const position = opts.position
      || findSpawnPosition()
      || findSpawnPosition(58, 0.7, 26)
      || (opts.force ? placeAhead() : null);
    if (!position) return null;

    const rain = setupImageRain(scene, { ...def.build(), fadeInDuration: 1.8, ...(opts.overrides || {}) });
    rain.mesh.position.copy(position);
    rain.mesh.lookAt(camera.position);
    scene.add(rain.mesh);

    if (opts.detail !== undefined) rain.setDetail(opts.detail);

    const artifact = {
      name,
      def,
      rain,
      group: rain.mesh,
      born: world.elapsed,
      ttl: opts.ttl ?? 42,
      encountered: false,
      silent: !!opts.silent,
      managed: !!opts.managed,
      faceCamera: opts.faceCamera !== false,
      drift: def.drift ? def.drift.clone() : null
    };

    active.push(artifact);
    if (!opts.silent) ui.say(def.title, def.hint);
    return artifact;
  }

  /**
   * Spawns a photographic residual self image (the original image-rain feature).
   * @returns {Object|null}
   */
  function spawnResidual(opts = {}) {
    if (!opts.force && unmanagedCount() >= 5) return null;
    const position = findSpawnPosition(66, 0.85, 62)
      || findSpawnPosition(70, 0.6, 30)
      || (opts.force ? placeAhead(82) : null);
    if (!position) return null;
    return buildResidual(position, {});
  }

  /**
   * Places a residual at an exact point — how the sector field seeds them, so
   * a given sector always holds the same face.
   * @param {THREE.Vector3} position
   * @param {{index?:number, managed?:boolean, detail?:number}} [opts]
   * @returns {Object|null}
   */
  function spawnResidualAt(position, opts = {}) {
    return buildResidual(position, opts);
  }

  /**
   * @param {THREE.Vector3} position
   * @param {{index?:number, managed?:boolean, detail?:number}} opts
   * @returns {Object|null}
   */
  function buildResidual(position, opts) {
    let pick;
    if (opts.index !== undefined) {
      // Deterministic: the same sector yields the same face every visit.
      pick = RESIDUALS[Math.abs(opts.index) % RESIDUALS.length];
    } else {
      if (residualBag.length === 0) {
        residualBag = [...RESIDUALS];
        for (let i = residualBag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [residualBag[i], residualBag[j]] = [residualBag[j], residualBag[i]];
        }
      }
      pick = residualBag.pop();
    }

    const infected = world.paletteName === 'infected';
    const rain = setupImageRain(scene, {
      source: pick.src,
      density: 2.0,
      colorProminence: 0.95,
      contrastBoost: true,
      brightness: 1.6,
      fadeInDuration: 3.2,
      edgeDissolve: 1.0,
      intensity: 1.35,
      tint: infected ? [1.0, 0.15, 0.15] : [0.0, 1.0, 0.26]
    });

    rain.mesh.position.copy(position);
    rain.mesh.lookAt(camera.position);
    scene.add(rain.mesh);
    if (opts.detail !== undefined) rain.setDetail(opts.detail);

    const artifact = {
      name: 'residual',
      def: { title: pick.title, line: pick.line, radius: 55 },
      rain,
      group: rain.mesh,
      born: world.elapsed,
      ttl: 40,
      encountered: false,
      silent: false,
      managed: !!opts.managed,
      faceCamera: true,
      drift: null
    };
    active.push(artifact);
    return artifact;
  }

  /**
   * Agent replication: one Smith becomes many.
   * Copies are deliberately dimmer and pushed further out than the original —
   * a screen full of equally bright silhouettes reads as noise, and the idea is
   * that the copies are echoes of the one that got you.
   * @param {Object} artifact
   * @param {number} count
   */
  function replicate(artifact, count = 4) {
    if (!artifact) return;
    const base = artifact.group.position;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.6;
      const pos = base.clone().add(new THREE.Vector3(
        Math.cos(angle) * (46 + i * 9),
        Math.sin(angle) * (26 + i * 5),
        (Math.random() - 0.5) * 34
      ));
      const copy = spawn('agent', {
        position: pos,
        silent: true,
        ttl: 24,
        overrides: { intensity: 0.75 - i * 0.11, maxSize: 48 }
      });
      if (copy) copy.encountered = true; // copies do not re-trigger the effect
    }
  }

  /** Removes everything currently in the world. */
  function clear() {
    for (const a of active) {
      scene.remove(a.group);
      a.rain.dispose();
    }
    active.length = 0;
    world.bend.owner = 'gaze';
    world.bend.target = 0;
  }

  /**
   * @param {number} scaledDelta Milliseconds after time dilation
   * @param {number} realDelta Milliseconds of wall clock
   */
  function update(scaledDelta, realDelta) {
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    const dtSeconds = scaledDelta / 1000;

    for (let i = active.length - 1; i >= 0; i--) {
      const a = active[i];
      a.rain.update(scaledDelta);

      // Artifacts turn to face the observer — nothing in here exists except in
      // relation to the person looking at it.
      if (a.faceCamera) a.group.lookAt(camera.position);

      if (a.drift) {
        a.group.position.addScaledVector(a.drift, dtSeconds);
      }

      const dist = a.group.position.distanceTo(camera.position);

      if (!a.encountered && dist < (a.def.radius || 50)) {
        a.encountered = true;
        ui.say(a.def.title, a.def.line, { emphasis: true });
        if (a.def.enter) a.def.enter(a, world);
      }

      const age = world.elapsed - a.born;
      const plane = a.group.children[0];
      plane.updateMatrixWorld();

      if (a.managed) {
        // The sector field decides when this one goes; only the encounter
        // logic above applies here. The dissolve is bounded: a graceful fade
        // is worth waiting for, but travelling fast must not let released
        // artifacts pile up faster than they retire.
        if (a.dismissing) {
          const stale = world.elapsed - a.releasedAt > 2.5;
          if (a.rain.isGone() || stale || dist > 420) {
            scene.remove(a.group);
            a.rain.dispose();
            active.splice(i, 1);
          }
        }
        continue;
      }

      const outOfView = age > 3 && !frustum.intersectsObject(plane);
      const tooFar = dist > 260;
      const expired = age > a.ttl;

      if ((outOfView || tooFar || expired) && !a.dismissing) {
        a.dismissing = true;
        a.rain.dismiss();
        if (a.encountered && a.def.leave) a.def.leave(a, world);
      }

      if (a.dismissing && (a.rain.isGone() || tooFar || age > a.ttl + 6)) {
        scene.remove(a.group);
        a.rain.dispose();
        active.splice(i, 1);
      }
    }
  }

  /**
   * Hands an artifact back for a graceful dissolve. Used by the sector field
   * when a sector leaves the resident set.
   * @param {Object} artifact
   */
  function release(artifact) {
    if (!artifact || artifact.dismissing) return;
    artifact.dismissing = true;
    artifact.releasedAt = world.elapsed;
    artifact.rain.dismiss();
    if (artifact.encountered && artifact.def.leave) artifact.def.leave(artifact, world);

    // Backstop for fast travel: if releases are outrunning the dissolve, retire
    // the longest-waiting ones now rather than letting the scene grow.
    const dismissing = active.filter((a) => a.dismissing);
    if (dismissing.length > 12) {
      dismissing
        .sort((a, b) => a.releasedAt - b.releasedAt)
        .slice(0, dismissing.length - 12)
        .forEach((a) => { a.releasedAt = -Infinity; });
    }
  }

  /**
   * @param {Object} artifact
   * @param {number} scale 1 = full glyph grid, lower = coarser and cheaper
   */
  function setDetail(artifact, scale) {
    if (artifact && artifact.rain.setDetail) artifact.rain.setDetail(scale);
  }

  return {
    spawn, spawnResidual, spawnResidualAt, replicate, clear, update,
    release, setDetail, active, CONCEPTS
  };
}
