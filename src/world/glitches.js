/**
 * glitches.js
 *
 * Ambient malfunctions in the simulation.
 *
 * A glitch in the Matrix is not decoration in this fiction, it is evidence: it
 * happens when they change something. So these fire unprompted while you fly,
 * they are short, and none of them announces itself the way a scripted event
 * would. You are meant to half-catch them.
 *
 * Every effect is expressed through knobs that already exist on the world
 * object, which keeps this module free of any rendering knowledge.
 */

/**
 * @param {Object} world
 * @param {Object} deps
 * @param {Object} deps.artifacts Artifact manager, for phantom sightings
 * @param {Object} deps.score
 * @param {Object} deps.hud
 * @param {Function} deps.rewind Triggers the déjà-vu camera replay
 * @returns {Object}
 */
export function createGlitchSystem(world, deps) {
  const { artifacts, score, hud, rewind } = deps;

  /** Short-lived phantoms this system owns and must clean up. */
  const phantoms = [];

  const EVENTS = [
    {
      name: 'tear',
      weight: 22,
      run() {
        world.punch(0.45 + Math.random() * 0.35);
        score.hit('glitch');
      }
    },
    {
      name: 'stutter',
      weight: 16,
      run() {
        world.stutter(0.03, 0.12 + Math.random() * 0.14);
        world.punch(0.25);
      }
    },
    {
      name: 'dropout',
      weight: 14,
      // The code briefly stops being rendered. The most unsettling one,
      // because for a moment there is simply nothing there.
      run() {
        world.pulseDensity(0.06);
        world.punch(0.3);
        hud.log('Signal degradation.', 'warn');
      }
    },
    {
      name: 'surge',
      weight: 10,
      run() {
        world.pulseDensity(2.1);
        world.punch(0.2);
      }
    },
    {
      name: 'flicker',
      weight: 12,
      // A single frame of inverted reality.
      run() {
        world.invert = 0.85;
        world.targetInvert = 0;
        world.punch(0.5);
        score.hit('glitch');
      }
    },
    {
      name: 'phantom',
      weight: 12,
      // Something is there, and then the record of it is gone.
      run() {
        const names = ['cat', 'rabbit', 'agent', 'spoon'];
        const pick = names[Math.floor(Math.random() * names.length)];
        const artifact = artifacts.spawn(pick, {
          silent: true, managed: true, ttl: 3, detail: 0.55
        });
        if (artifact) {
          artifact.encountered = true; // never fires its concept effect
          phantoms.push({ artifact, life: 1.1 + Math.random() * 0.8 });
          world.punch(0.35);
        }
      }
    },
    {
      name: 'rewind',
      weight: 8,
      run() {
        if (rewind) rewind();
      }
    },
    {
      name: 'blackout',
      weight: 6,
      run() {
        world.stutter(0.0, 0.09);
        world.pulseDensity(0.02);
        world.punch(0.8);
        score.hit('impact');
        hud.log('Carrier lost.', 'warn');
      }
    }
  ];

  const TOTAL = EVENTS.reduce((sum, e) => sum + e.weight, 0);

  let timer = 0;
  let nextAt = 9 + Math.random() * 12;
  let rate = 1;

  /**
   * Fires one glitch, either named or drawn from the weighted table.
   * @param {string} [name]
   */
  function fire(name) {
    const event = name
      ? EVENTS.find((e) => e.name === name)
      : (() => {
          let roll = Math.random() * TOTAL;
          for (const e of EVENTS) { roll -= e.weight; if (roll <= 0) return e; }
          return EVENTS[0];
        })();

    if (!event) return null;
    event.run();
    return event.name;
  }

  /**
   * @param {number} dt Wall-clock seconds
   */
  function update(dt) {
    // Retire phantoms on their own short clock.
    for (let i = phantoms.length - 1; i >= 0; i--) {
      phantoms[i].life -= dt;
      if (phantoms[i].life <= 0) {
        artifacts.release(phantoms[i].artifact);
        phantoms.splice(i, 1);
      }
    }

    if (world.phase !== 'matrix') return;

    timer += dt * rate;
    if (timer < nextAt) return;

    timer = 0;
    nextAt = 9 + Math.random() * 14;
    fire();
  }

  return {
    update,
    fire,
    /** Anomalous sectors run hot; quiet ones run cold. */
    setRate(value) { rate = Math.max(0, value); },
    names: EVENTS.map((e) => e.name)
  };
}
