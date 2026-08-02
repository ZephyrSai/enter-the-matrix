/**
 * world.js
 *
 * The single mutable "reality" object. Every subsystem reads from it and a few
 * write to it; nothing is a module-level global, the object is created once in
 * main.js and passed explicitly (see AGENTS.md).
 *
 * It also carries the eased values — time dilation, glitch energy, whiteout —
 * so that effects always ramp instead of snapping, which is what makes a
 * simulated world feel like it is *being simulated* rather than switched.
 */

import * as THREE from 'three';

/** Colour identities the rain can take on. */
export const PALETTES = {
  // Standard code rain. Blown-out pale head, saturated body, deep dead tail.
  matrix: {
    head:  new THREE.Color(0xd9ffdc),
    body:  new THREE.Color(0x00ff41),
    tail:  new THREE.Color(0x004a12),
    fog:   new THREE.Color(0x000000),
    clear: new THREE.Color(0x000000),
    tint:  new THREE.Vector3(0.82, 1.06, 0.86),
    bloom: 0.42,
    invert: 0.0
  },
  // Bullet time: the simulation is being out-run, so it cools and hardens.
  bullet: {
    head:  new THREE.Color(0xe8fbff),
    body:  new THREE.Color(0x4fe8ff),
    tail:  new THREE.Color(0x06303f),
    fog:   new THREE.Color(0x000306),
    clear: new THREE.Color(0x000000),
    tint:  new THREE.Vector3(0.86, 0.98, 1.12),
    bloom: 0.70,
    invert: 0.0
  },
  // Agent infection: Smith rewriting the code from the inside.
  infected: {
    head:  new THREE.Color(0xffe3e3),
    body:  new THREE.Color(0xff2d2d),
    tail:  new THREE.Color(0x4a0000),
    fog:   new THREE.Color(0x060000),
    clear: new THREE.Color(0x000000),
    tint:  new THREE.Vector3(1.14, 0.82, 0.84),
    bloom: 0.60,
    invert: 0.0
  },
  // The Construct: infinite white loading space. Code goes dark on light.
  construct: {
    head:  new THREE.Color(0x050505),
    body:  new THREE.Color(0x0d2415),
    tail:  new THREE.Color(0x7d9484),
    fog:   new THREE.Color(0xf2f6f2),
    clear: new THREE.Color(0xf2f6f2),
    tint:  new THREE.Vector3(1.0, 1.0, 1.0),
    bloom: 0.08,
    invert: 0.0
  }
};

/**
 * Exponential-ish easing that is stable across variable frame rates.
 * @param {number} current
 * @param {number} target
 * @param {number} rate Higher = snappier
 * @param {number} dt Seconds
 * @returns {number}
 */
export function approach(current, target, rate, dt) {
  const t = 1 - Math.exp(-rate * dt);
  return current + (target - current) * t;
}

/**
 * Creates the world state.
 * @returns {Object} world
 */
export function createWorld() {
  const listeners = new Map();

  const world = {
    /** 'boot' | 'choice' | 'jackin' | 'matrix' | 'unplugged' */
    phase: 'boot',

    /** Whether the player took the red pill. Gates the deeper programs. */
    redPill: false,

    /* ---- time dilation -------------------------------------------------- */
    timeScale: 1,
    targetTimeScale: 1,
    bulletTime: false,

    /* ---- colour --------------------------------------------------------- */
    paletteName: 'matrix',
    palette: {
      head: PALETTES.matrix.head.clone(),
      body: PALETTES.matrix.body.clone(),
      tail: PALETTES.matrix.tail.clone(),
      fog: PALETTES.matrix.fog.clone(),
      clear: PALETTES.matrix.clear.clone(),
      tint: PALETTES.matrix.tint.clone(),
      bloom: PALETTES.matrix.bloom
    },

    /* ---- screen energy -------------------------------------------------- */
    glitch: 0, targetGlitch: 0,
    flash: 0,
    invert: 0, targetInvert: 0,
    density: 1, targetDensity: 1,

    /** Transient multipliers driven by glitch events, always easing back to 1. */
    densityMul: 1,
    hitch: 1,
    hitchTimer: 0,

    /* ---- "there is no spoon": the bend field ---------------------------- */
    bend: {
      /** 'gaze' while the player drives it, 'artifact' while a concept owns it. */
      owner: 'gaze',
      point: new THREE.Vector3(),
      strength: 0,
      target: 0,
      radius: 26,
      ripple: 0,          // 0..1 shockwave envelope
      rippleRadius: 0
    },

    /* ---- trace program -------------------------------------------------- */
    trace: { active: false, progress: 0, speed: 0.055 },

    /* ---- misc ----------------------------------------------------------- */
    elapsed: 0,
    dejaVu: { active: false, t: 0 },

    /**
     * Subscribe to a world event.
     * @param {string} name
     * @param {Function} fn
     */
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
    },

    /**
     * Emit a world event.
     * @param {string} name
     * @param {*} payload
     */
    emit(name, payload) {
      const fns = listeners.get(name);
      if (fns) for (const fn of fns) fn(payload);
    },

    /**
     * Cross-fade the whole world to a named palette.
     * @param {keyof PALETTES} name
     */
    setPalette(name) {
      if (!PALETTES[name]) return;
      world.paletteName = name;
      world.targetInvert = PALETTES[name].invert;
    },

    /**
     * Kick a one-off glitch burst.
     * @param {number} amount 0..1
     */
    punch(amount = 0.6) {
      world.glitch = Math.max(world.glitch, amount);
    },

    /**
     * Full-screen white blowout (jacking in, hardline exit).
     * @param {number} amount 0..1
     */
    blowout(amount = 1) {
      world.flash = Math.max(world.flash, amount);
    },

    /**
     * A hitch in the simulation's clock. Distinct from bullet time: that is a
     * thing you do, this is a thing the world does to you.
     * @param {number} amount Time multiplier while hitched
     * @param {number} duration Seconds
     */
    stutter(amount = 0.04, duration = 0.16) {
      world.hitch = amount;
      world.hitchTimer = duration;
    },

    /**
     * Momentarily thins or thickens the rain.
     * @param {number} multiplier
     */
    pulseDensity(multiplier) {
      world.densityMul = multiplier;
    },

    /**
     * Per-frame easing of every continuous value.
     * @param {number} dt Wall-clock seconds
     */
    update(dt) {
      world.elapsed += dt;

      world.targetTimeScale = world.bulletTime ? 0.12 : 1;
      world.timeScale = approach(world.timeScale, world.targetTimeScale, 6, dt);

      const target = PALETTES[world.paletteName];
      const rate = 2.2;
      world.palette.head.lerp(target.head, 1 - Math.exp(-rate * dt));
      world.palette.body.lerp(target.body, 1 - Math.exp(-rate * dt));
      world.palette.tail.lerp(target.tail, 1 - Math.exp(-rate * dt));
      world.palette.fog.lerp(target.fog, 1 - Math.exp(-rate * dt));
      world.palette.clear.lerp(target.clear, 1 - Math.exp(-rate * dt));
      world.palette.tint.lerp(target.tint, 1 - Math.exp(-rate * dt));
      world.palette.bloom = approach(world.palette.bloom, target.bloom, rate, dt);

      if (world.hitchTimer > 0) {
        world.hitchTimer -= dt;
        if (world.hitchTimer <= 0) world.hitch = 1;
      } else {
        world.hitch = approach(world.hitch, 1, 9, dt);
      }
      world.densityMul = approach(world.densityMul, 1, 2.4, dt);

      world.glitch = approach(world.glitch, world.targetGlitch, 3.2, dt);
      world.flash = approach(world.flash, 0, 4.0, dt);
      world.invert = approach(world.invert, world.targetInvert, 3.0, dt);
      world.density = approach(world.density, world.targetDensity, 1.6, dt);

      world.bend.strength = approach(world.bend.strength, world.bend.target, 5, dt);
      if (world.bend.ripple > 0) {
        world.bend.ripple = Math.max(0, world.bend.ripple - dt * 0.55);
        world.bend.rippleRadius += dt * 55;
      }

      if (world.trace.active) {
        world.trace.progress = Math.min(1, world.trace.progress + dt * world.trace.speed);
        if (world.trace.progress >= 1) {
          world.trace.active = false;
          world.emit('trace:complete');
        }
      }
    }
  };

  return world;
}
