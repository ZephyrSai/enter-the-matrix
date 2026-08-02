import * as THREE from 'three';

import { createWorld } from './core/world.js';
import { setupRain3D } from './rain/matrix-3d.js';
import { setupPost } from './fx/post.js';
import { setupArtifacts } from './world/artifacts.js';
import { setupSectors } from './world/sectors.js';
import { createGlitchSystem } from './world/glitches.js';
import { createScore } from './audio/score.js';
import { setupEnterSequence } from './ui/enter.js';
import { setupTerminal } from './ui/terminal.js';
import { setupHUD } from './ui/hud.js';

import { setupFPS, updateFPS } from './utils/fps.js';
import { debug, toggleDebug } from './utils/debug.js';
import { getAspect, onResize } from './utils/viewport.js';
import { enableFrustumDebug, disableFrustumDebug, updateFrustumDebug } from './utils/debug-frustum.js';
import { setupFPSCamera, updateFPSCamera, isPointerLocked } from './utils/fps-camera.js';
import { setupMobileControls } from './utils/mobile-controls.js';
import './style.css';

/**
 * main.js
 *
 * Orchestrator. Builds the scene, the world state, the rain, the concepts that
 * live inside it, the score, and the interface — then runs one loop that pushes
 * world state at all of them.
 *
 * The animation loop lives here and nowhere else (see AGENTS.md).
 */

/* ========================================================================== */
/* SCENE                                                                      */
/* ========================================================================== */

const world = createWorld();

const sceneRoot = document.createElement('div');
sceneRoot.id = 'scene-root';
document.body.insertBefore(sceneRoot, document.body.firstChild);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 150, 250);

const camera = new THREE.PerspectiveCamera(34, getAspect(), 1, 260);
camera.position.set(0, 0, 60);

// Free-floating observer camera, used for inspecting the simulation from outside.
const godCamera = new THREE.PerspectiveCamera(75, getAspect(), 1, 5000);
godCamera.position.set(0, 80, 120);
godCamera.lookAt(0, 0, 0);

let activeCamera = camera;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
sceneRoot.appendChild(renderer.domElement);

const post = setupPost(renderer, scene, camera);

// Console handle for tuning the look live: `__matrix.post.crt.uCrush.value = 0.1`
window.__matrix = { world, post, renderer, scene, camera };

setupFPSCamera(camera, document.body);
setupMobileControls();
setupFPS();

const { update: updateRain, resize: resizeRain, getMesh } = setupRain3D(scene, camera, world);

/* ========================================================================== */
/* SCORE                                                                      */
/* ========================================================================== */

const score = createScore();
window.__matrix.score = score;

/* ========================================================================== */
/* INTERFACE                                                                  */
/* ========================================================================== */

const CONCEPT_LABELS = {
  spoon: 'THE SPOON',
  rabbit: 'WHITE RABBIT',
  cat: 'DÉJÀ VU',
  redpill: 'RED PILL',
  bluepill: 'BLUE PILL',
  agent: 'AGENT',
  door: 'THE DOOR',
  hardline: 'HARDLINE'
};

const hud = setupHUD(world, {
  concepts: Object.keys(CONCEPT_LABELS),
  labels: CONCEPT_LABELS,
  onConcept: (key) => summon(key)
});

const artifacts = setupArtifacts(scene, camera, world, { say: hud.say });

/* ========================================================================== */
/* CONCEPTS — the ideas of the film, as things that happen to the world        */
/* ========================================================================== */

/**
 * Spawns a concept in front of the player and reports it.
 * @param {string} key
 */
function summon(key) {
  // `force` matters here: the sector field keeps several artifacts alive at all
  // times, and without it a populated neighbourhood silently refuses every
  // button press — you get the chime and nothing else.
  if (key === 'cat') {
    // Déjà vu needs two sightings to mean anything, so it spawns a pair.
    artifacts.spawn('cat', { force: true });
    setTimeout(() => artifacts.spawn('cat', { silent: true, force: true }), 2600);
  } else if (key === 'redpill' || key === 'bluepill') {
    artifacts.spawn('redpill', { force: true });
    artifacts.spawn('bluepill', { force: true });
  } else {
    artifacts.spawn(key, { force: true });
  }
  hud.flashConcept(key);
  score.hit('chime');
}

/* ---- déjà vu: the same two seconds, played again ------------------------- */

const camHistory = [];
const HISTORY_SECONDS = 2.4;
const dejaVu = { active: false, t: 0, frames: null, loops: 0 };

function triggerDejaVu() {
  if (dejaVu.active || camHistory.length < 30) return;
  dejaVu.frames = camHistory.slice();
  dejaVu.active = true;
  dejaVu.t = 0;
  dejaVu.loops = 0;
  world.targetGlitch = 0.55;
  world.punch(0.9);
  score.hit('glitch');
  hud.say('DÉJÀ VU', 'They changed something.', { emphasis: true });
}

world.on('concept:dejavu', triggerDejaVu);

/**
 * Replays the recorded camera path. While this runs the player is not driving —
 * that is the unsettling part.
 * @param {number} dt Wall-clock seconds
 * @returns {boolean} true while the replay owns the camera
 */
function updateDejaVu(dt) {
  if (!dejaVu.active) return false;

  dejaVu.t += dt;
  const frames = dejaVu.frames;
  const span = frames[frames.length - 1].t - frames[0].t;

  if (dejaVu.t > span) {
    dejaVu.loops++;
    dejaVu.t = 0;
    if (dejaVu.loops >= 2) {
      dejaVu.active = false;
      world.targetGlitch = 0;
      hud.log('Timeline resynchronised.', 'warn');
      return false;
    }
    world.punch(0.8);
    score.hit('glitch');
  }

  const target = frames[0].t + dejaVu.t;
  let i = 0;
  while (i < frames.length - 2 && frames[i + 1].t < target) i++;

  const a = frames[i];
  const b = frames[i + 1] || a;
  const range = Math.max(0.0001, b.t - a.t);
  const k = Math.min(1, Math.max(0, (target - a.t) / range));

  camera.position.lerpVectors(a.pos, b.pos, k);
  camera.quaternion.slerpQuaternions(a.quat, b.quat, k);
  return true;
}

/* ---- Agents: a program that copies itself into everything ---------------- */

let infectionTimer = 0;

world.on('concept:agent', (artifact) => {
  world.setPalette('infected');
  score.setMood('infected');
  score.hit('impact');
  world.punch(0.8);
  world.trace.active = true;
  world.trace.speed = 0.09;
  infectionTimer = 22;
  if (artifact) artifacts.replicate(artifact, 4);
  hud.say('AGENT', 'They can copy themselves into anyone still plugged in.', { emphasis: true });
});

world.on('trace:complete', () => {
  hud.say('TRACE COMPLETE', 'They know where you are. Find a hardline.', { emphasis: true });
  world.punch(1.0);
  score.hit('impact');
  artifacts.spawn('hardline');
});

/** Restores the world after an infection burns out. */
function cure() {
  world.setPalette('matrix');
  score.setMood(world.bulletTime ? 'bullet' : 'matrix');
  world.trace.active = false;
  world.trace.progress = 0;
  infectionTimer = 0;
  hud.log('System integrity restored.', 'info');
}

/* ---- the pills ----------------------------------------------------------- */

world.on('concept:redpill', () => {
  world.redPill = true;
  world.targetDensity = 1.1;
  world.punch(0.7);
  score.hit('riser');
  hud.say('THE RED PILL', 'How deep do you want to go?', { emphasis: true });
  setTimeout(() => artifacts.spawnResidual(), 1800);
});

world.on('concept:bluepill', () => {
  world.targetDensity = 0.45;
  world.setPalette('matrix');
  score.setMood('choice');
  hud.say('THE BLUE PILL', 'Believe whatever you want to believe.', { emphasis: true });
});

/* ---- the white rabbit leads to the door ---------------------------------- */

world.on('concept:rabbit', () => {
  hud.log('Following.', 'info');
  setTimeout(() => artifacts.spawn('door'), 4200);
});

world.on('concept:door', () => {
  score.hit('riser');
  setTimeout(() => {
    artifacts.spawn('redpill');
    artifacts.spawn('bluepill');
  }, 1500);
});

/* ---- the hardline: the only way out -------------------------------------- */

world.on('concept:hardline', () => {
  score.hit('ring');
  hud.say('THE HARDLINE', 'Pick it up.', { emphasis: true });
  setTimeout(unplug, 2200);
});

let unplugging = false;

/** Leaves the Matrix: the picture collapses to a line and the story restarts. */
function unplug() {
  if (unplugging) return;
  unplugging = true;

  world.phase = 'unplugged';
  world.blowout(0.8);
  score.setMood('unplug');
  score.hit('hangup');
  hud.say('DISCONNECTED', 'Welcome to the real world.', { emphasis: true });

  setTimeout(() => {
    sceneRoot.classList.add('is-collapsing');
  }, 500);

  setTimeout(async () => {
    hud.hide();
    artifacts.clear();
    world.setPalette('matrix');
    world.targetDensity = 1;
    world.trace.active = false;
    world.trace.progress = 0;
    world.bulletTime = false;
    camera.position.set(0, 0, 60);
    camera.quaternion.identity();
    camHistory.length = 0;
    sectors.reset();
    lastSectorKind = null;

    enterSequence.reset();
    score.setMood('boot');
    await enterSequence.run();
    beginMatrix();

    sceneRoot.classList.remove('is-collapsing');
    unplugging = false;
  }, 1500);
}

/* ---- the Construct ------------------------------------------------------- */

let constructMode = false;

/** Toggles the loading program: infinite white, code inverted. */
function toggleConstruct() {
  constructMode = !constructMode;
  // The interface has to invert too — green phosphor on white is unreadable,
  // and the Construct is supposed to feel like a different kind of place.
  document.body.classList.toggle('is-construct', constructMode);
  if (constructMode) {
    world.setPalette('construct');
    world.targetDensity = 0.5;
    world.blowout(0.9);
    score.setMood('construct');
    hud.say('THE CONSTRUCT', 'This is the loading program. We can load anything.', { emphasis: true });
  } else {
    world.setPalette('matrix');
    world.targetDensity = world.redPill ? 1.1 : 0.9;
    world.blowout(0.4);
    score.setMood(world.bulletTime ? 'bullet' : 'matrix');
    hud.say('MATRIX', 'Back inside.', {});
  }
}

/* ========================================================================== */
/* TERMINAL                                                                   */
/* ========================================================================== */

const ORACLE_LINES = [
  'You already know what I am going to tell you.',
  'Know thyself.',
  'You did not come here to make the choice. You have already made it.',
  'What is really going to bake your noodle is whether you would still have done it.',
  'Everything that has a beginning has an end.'
];

/** Convenience factory for the eight concept commands. */
function conceptCommand(key) {
  return {
    desc: `load ${CONCEPT_LABELS[key].toLowerCase()}`,
    run: () => { summon(key); terminal.print(`Loading ${CONCEPT_LABELS[key]}...`, 'ok'); }
  };
}

const commands = {
  spoon: conceptCommand('spoon'),
  rabbit: conceptCommand('rabbit'),
  dejavu: conceptCommand('cat'),
  pills: conceptCommand('redpill'),
  agent: conceptCommand('agent'),
  door: conceptCommand('door'),
  hardline: conceptCommand('hardline'),

  residual: {
    desc: 'project a residual self image into the code',
    run: (a, io) => {
      const made = artifacts.spawnResidual({ force: true });
      io.print(made ? 'Projecting residual self image...' : 'No clear space ahead. Move and retry.', made ? 'ok' : 'warn');
    }
  },

  construct: {
    desc: 'load / unload the Construct (white space)',
    run: (a, io) => { toggleConstruct(); io.print(constructMode ? 'Construct loaded.' : 'Returning to the Matrix.', 'ok'); }
  },

  bullet: {
    desc: 'toggle time dilation',
    run: (a, io) => {
      setBulletTime(!world.bulletTime);
      io.print(world.bulletTime ? 'Time dilated. Dodge this.' : 'Realtime restored.', 'ok');
    }
  },

  trace: {
    desc: 'start or stop the trace program',
    usage: 'trace [stop]',
    run: (args, io) => {
      if (args[0] === 'stop') {
        world.trace.active = false;
        world.trace.progress = 0;
        io.print('Trace killed.', 'ok');
      } else {
        world.trace.active = true;
        world.trace.speed = 0.055;
        io.print('Trace program: running. Do not stay still.', 'warn');
      }
    }
  },

  infect: {
    desc: 'let an Agent rewrite the code',
    run: (a, io) => {
      // The infection is the point, not the prop — fire it even if the world
      // is too crowded to place another silhouette.
      const made = artifacts.spawn('agent', { force: true });
      if (made) made.encountered = true;
      world.emit('concept:agent', made);
      io.print('Agent detected in your sector.', 'err');
    }
  },

  cure: {
    desc: 'purge the infection and reset the palette',
    run: (a, io) => { cure(); io.print('Purged.', 'ok'); }
  },

  density: {
    desc: 'set rain density (0.2 – 2.0)',
    usage: 'density 1.4',
    run: (args, io) => {
      const value = parseFloat(args[0]);
      if (Number.isNaN(value)) { io.print(`density is ${world.targetDensity.toFixed(2)}`, 'dim'); return; }
      world.targetDensity = Math.min(2, Math.max(0.2, value));
      io.print(`density -> ${world.targetDensity.toFixed(2)}`, 'ok');
    }
  },

  glitch: {
    desc: 'force a glitch in the Matrix',
    run: (a, io) => { world.punch(1.0); score.hit('glitch'); io.print('...', 'warn'); }
  },

  whoami: {
    desc: 'identify the current residual self image',
    run: (a, io) => {
      io.print('SUBJECT     : unregistered', 'dim');
      io.print(`RSI         : ${world.redPill ? 'awake' : 'coppertop'}`, 'dim');
      io.print(`LOCATION    : ${camera.position.toArray().map((n) => n.toFixed(1)).join(', ')}`, 'dim');
      io.print(`CONSTRUCT   : ${constructMode ? 'loading program' : 'Matrix 101'}`, 'dim');
      io.print('You are the anomaly. That is not a compliment.', 'ok');
    }
  },

  oracle: {
    desc: 'ask the Oracle',
    run: (a, io) => {
      const line = ORACLE_LINES[Math.floor(Math.random() * ORACLE_LINES.length)];
      io.print(line, 'ok');
      hud.say('THE ORACLE', line, { emphasis: true });
      score.hit('chime');
    }
  },

  zion: {
    desc: 'ping the last human city',
    run: (a, io) => {
      io.print('Broadcast depth : 1400m below the surface', 'dim');
      io.print('Ships docked    : 14', 'dim');
      io.print('Signal          : carried on the hardline', 'dim');
      io.print('Zion still stands.', 'ok');
    }
  },

  architect: {
    desc: 'read the design notes',
    run: (a, io) => {
      io.print('Iteration       : 6', 'dim');
      io.print('Anomaly         : systemic, inherent to the programming', 'dim');
      io.print('Resolution      : choice, offered at a level below awareness', 'dim');
      io.print('The problem is choice.', 'ok');
    }
  },

  mute: {
    desc: 'silence the score',
    run: (a, io) => { io.print(score.toggleMute() ? 'Muted.' : 'Unmuted.', 'ok'); }
  },

  reboot: {
    desc: 'disconnect and start over',
    run: (a, io) => { io.print('Disconnecting...', 'warn'); terminal.close(); unplug(); }
  },

  clean: {
    desc: 'remove every artifact from the world',
    run: (a, io) => { artifacts.clear(); io.print('World cleared.', 'ok'); }
  },

  sector: {
    desc: 'report the sector you are standing in',
    run: (a, io) => {
      const sector = sectors.current();
      io.print(`COORD    : ${sectors.label()}`, 'dim');
      io.print(`REGION   : ${sectors.kind()}`, 'dim');
      io.print(`RESIDENT : ${sectors.residentCount()} sectors loaded`, 'dim');
      if (sector && sector.handles.length) {
        io.print(`CONTENTS : ${sector.handles.map((h) => h.name).join(', ')}`, 'dim');
      }
      io.print('The world is generated from these coordinates. It will be here', 'ok');
      io.print('exactly like this when you come back.', 'ok');
    }
  },

  jump: {
    desc: 'travel to a sector',
    usage: 'jump 12 0 -4',
    run: (args, io) => {
      const [x, y, z] = args.map(Number);
      if ([x, y, z].some(Number.isNaN)) { io.print('usage: jump <x> <y> <z>', 'err'); return; }
      camera.position.set((x + 0.5) * 150, (y + 0.5) * 220, (z + 0.5) * 150);
      world.blowout(0.6);
      score.hit('riser');
      io.print(`Relocated to sector ${x}.${y}.${z}`, 'ok');
    }
  },

  anomaly: {
    desc: 'force a glitch in the Matrix',
    usage: 'anomaly [name]',
    run: (args, io) => {
      const fired = glitches.fire(args[0]);
      if (!fired) { io.print(`unknown anomaly. try: ${glitches.names.join(', ')}`, 'err'); return; }
      io.print(`${fired}...`, 'warn');
    }
  }
};

const terminal = setupTerminal({ commands });

/* ========================================================================== */
/* INPUT                                                                      */
/* ========================================================================== */

const CONCEPT_KEYS = ['spoon', 'rabbit', 'cat', 'redpill', 'bluepill', 'agent', 'door', 'hardline'];

let debugVisible = false;
let hudHiddenByUser = false;
let bendHeld = false;

const _bendDir = new THREE.Vector3();

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => { });
  } else {
    document.exitFullscreen();
  }
}

/** A strike against the code: an expanding shockwave from where you are looking. */
function strike() {
  camera.getWorldDirection(_bendDir);
  world.bend.owner = 'gaze';
  world.bend.point.copy(camera.position).addScaledVector(_bendDir, 42);
  world.bend.ripple = 1;
  world.bend.rippleRadius = 0;
  world.punch(0.32);
  score.hit('glitch');
}

window.addEventListener('keydown', (e) => {
  if (terminal.isOpen()) return;
  if (world.phase !== 'matrix') return;

  const key = e.key.toLowerCase();

  if (e.key === '`') { e.preventDefault(); terminal.toggle(); return; }
  if (e.key === '~') {
    debugVisible = !debugVisible;
    toggleDebug(debugVisible);
    const fpsDiv = document.getElementById('fps-counter');
    if (fpsDiv) fpsDiv.style.visibility = debugVisible ? 'visible' : 'hidden';
    if (debugVisible) enableFrustumDebug(scene, camera, getMesh());
    else disableFrustumDebug(scene);
    return;
  }

  if (key === 'q') { setBulletTime(true); return; }
  if (key === 'e') { bendHeld = true; return; }
  if (key === 'v') { triggerDejaVu(); return; }
  if (key === 'c') { toggleConstruct(); return; }
  if (key === 'm') { hud.log(score.toggleMute() ? 'Audio muted.' : 'Audio on.', 'info'); return; }
  if (key === 'f') { toggleFullscreen(); return; }
  if (key === 'h') {
    hudHiddenByUser = !hudHiddenByUser;
    hudHiddenByUser ? hud.hide() : hud.show();
    document.querySelector('.footer').style.visibility = hudHiddenByUser ? 'hidden' : 'visible';
    return;
  }
  if (key === 'g') {
    activeCamera = activeCamera === camera ? godCamera : camera;
    post.setCamera(activeCamera);
    if (activeCamera === godCamera) enableFrustumDebug(scene, camera, getMesh());
    else if (!debugVisible) disableFrustumDebug(scene);
    return;
  }

  // 1..8 summon a concept
  const digit = parseInt(e.key, 10);
  if (digit >= 1 && digit <= CONCEPT_KEYS.length) {
    summon(CONCEPT_KEYS[digit - 1]);
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'q') setBulletTime(false);
  if (key === 'e') { bendHeld = false; world.bend.target = 0; }
});

/**
 * Time dilation. The world crawls, the colour cools and hardens, and the score
 * drops to half tempo and detunes — an infection or the Construct outranks it,
 * because those are states the world is in rather than states you are in.
 * @param {boolean} on
 */
function setBulletTime(on) {
  if (world.bulletTime === on) return;
  world.bulletTime = on;

  const baseMood = world.paletteName === 'infected' ? 'infected'
    : constructMode ? 'construct' : 'matrix';
  const overridable = baseMood === 'matrix';

  if (on) {
    if (overridable) world.setPalette('bullet');
    score.setMood('bullet');
    hud.log('Time dilation engaged.', 'warn');
  } else {
    if (world.paletteName === 'bullet') world.setPalette('matrix');
    score.setMood(baseMood);
  }
}

window.addEventListener('mousedown', (e) => {
  if (terminal.isOpen() || world.phase !== 'matrix') return;
  if (e.target.closest('a, button, .terminal, .help-modal-content, .concept-bar')) return;
  if (e.button === 2) { setBulletTime(true); e.preventDefault(); return; }
  if (e.button === 0 && document.pointerLockElement) strike();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) setBulletTime(false);
});

window.addEventListener('contextmenu', (e) => {
  if (world.phase === 'matrix') e.preventDefault();
});

/* ---- mobile: two-finger hold dilates time, triple tap summons ------------- */
let lastTapTime = 0;
let longPressTimer;

window.addEventListener('touchstart', (e) => {
  if (e.target.closest('a, button, .terminal, .help-modal-content, .concept-bar')) return;
  if (world.phase !== 'matrix') return;

  if (e.touches.length >= 2) { setBulletTime(true); return; }

  const now = Date.now();
  const tapLength = now - lastTapTime;
  if (tapLength < 300 && tapLength > 0) {
    toggleFullscreen();
    clearTimeout(longPressTimer);
  } else {
    longPressTimer = setTimeout(() => {
      hudHiddenByUser = !hudHiddenByUser;
      hudHiddenByUser ? hud.hide() : hud.show();
    }, 800);
  }
  lastTapTime = now;
}, { passive: true });

window.addEventListener('touchend', () => {
  clearTimeout(longPressTimer);
  setBulletTime(false);
});
window.addEventListener('touchmove', () => clearTimeout(longPressTimer), { passive: true });

/* ---- resize --------------------------------------------------------------- */
onResize((newAspect) => {
  camera.aspect = newAspect;
  camera.updateProjectionMatrix();
  godCamera.aspect = newAspect;
  godCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.resize(window.innerWidth, window.innerHeight);
  resizeRain(camera);
});

/* ========================================================================== */
/* THE WORLD — procedurally generated, discovered by moving through it         */
/* ========================================================================== */

const sectors = setupSectors(camera, world, artifacts, { log: hud.log });
Object.assign(window.__matrix, { sectors, artifacts });

const glitches = createGlitchSystem(world, {
  artifacts,
  score,
  hud,
  rewind: () => triggerDejaVu()
});
window.__matrix.glitches = glitches;

let lastSectorKind = null;

/**
 * Drives the sector field and lets the character of the current sector feed
 * back into how often the world malfunctions.
 * @param {number} dt Wall-clock seconds
 */
function updateWorld(dt) {
  if (world.phase !== 'matrix') return;

  const { changed, sector } = sectors.update(dt);
  const kind = sector ? sector.desc.kind : null;

  if (changed) {
    // Crossing a boundary is a real event: the code re-resolves around you.
    world.punch(0.22);
    hud.log(`Sector ${sectors.label()} — ${kind || 'unmapped'}`, kind === 'anomaly' ? 'warn' : 'info');
  }

  if (kind !== lastSectorKind) {
    lastSectorKind = kind;
    // Anomalous sectors run hot; voids are eerily quiet.
    glitches.setRate(kind === 'anomaly' ? 3.2 : kind === 'void' ? 0.35 : 1);
    if (kind === 'anomaly') hud.say('ANOMALY', 'Something in here has been rewritten.', {});
    else if (kind === 'void') hud.say('NULL SECTOR', 'There is nothing allocated here.', {});
  }

  glitches.update(dt);
}

/* ========================================================================== */
/* LOOP                                                                       */
/* ========================================================================== */

const lockPrompt = document.getElementById('lock-prompt');
let lockPromptState = null;

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const realDelta = Math.min(now - lastTime, 100); // ms, clamped through lag
  lastTime = now;
  const dt = realDelta / 1000;

  updateFPS(now);
  world.update(dt);

  const running = world.phase === 'matrix';

  /* ---- camera ------------------------------------------------------------ */
  const replaying = updateDejaVu(dt);
  if (!replaying && running) {
    // In bullet time the world crawls but you do not — that asymmetry is the
    // entire fantasy of the effect.
    updateFPSCamera(realDelta * (0.25 + 0.75 * world.timeScale), camera);
  }
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

  if (!replaying && running) {
    camHistory.push({
      t: world.elapsed,
      pos: camera.position.clone(),
      quat: camera.quaternion.clone()
    });
    while (camHistory.length && world.elapsed - camHistory[0].t > HISTORY_SECONDS) camHistory.shift();
  }

  /* ---- the bend field ---------------------------------------------------- */
  if (world.bend.owner !== 'artifact') {
    camera.getWorldDirection(_bendDir);
    world.bend.point.copy(camera.position).addScaledVector(_bendDir, 45);
    world.bend.radius = 32;
    world.bend.target = bendHeld ? 8 : 0;
  }

  /* ---- world ------------------------------------------------------------- */
  const scaledDelta = realDelta * world.timeScale * world.hitch;
  updateRain(scaledDelta, camera);
  artifacts.update(scaledDelta, realDelta);
  updateWorld(dt);

  if (infectionTimer > 0) {
    infectionTimer -= dt;
    if (infectionTimer <= 0) cure();
  }

  /* ---- looks ------------------------------------------------------------- */
  scene.fog.color.copy(world.palette.fog);
  renderer.setClearColor(world.palette.clear, 1);

  const crt = post.crt;
  crt.uGlitch.value = world.glitch;
  crt.uFlash.value = world.flash;
  crt.uInvert.value = world.invert;
  crt.uTint.value = [world.palette.tint.x, world.palette.tint.y, world.palette.tint.z];
  crt.uAberration.value = 0.0016 + (1 - world.timeScale) * 0.004;
  const inConstruct = world.paletteName === 'construct';
  crt.uScanIntensity.value = inConstruct ? 0.10 : 0.30;
  crt.uNoise.value = inConstruct ? 0.02 : 0.045 + world.glitch * 0.05;
  crt.uVignette.value = inConstruct ? 0.32 : 0.95;
  crt.uCrush.value = inConstruct ? 0.0 : 0.055;
  post.bloom.strength = world.palette.bloom + (1 - world.timeScale) * 0.35;
  post.crt.uBleed.value = 0.5 + (1 - world.timeScale) * 0.45;

  /* ---- interface --------------------------------------------------------- */
  const locked = isPointerLocked();
  if (locked !== lockPromptState) {
    lockPromptState = locked;
    lockPrompt.classList.toggle('is-hidden', locked);
  }

  hud.update(dt, camera, {
    sector: sectors.label(),
    sectorKind: sectors.kind(),
    resident: sectors.residentCount()
  });
  score.update(dt, world);
  updateFrustumDebug();

  debug('Frame Time', realDelta.toFixed(2) + ' ms');
  debug('Draw Calls', renderer.info.render.calls);
  debug('Triangles', renderer.info.render.triangles);
  debug('Artifacts', artifacts.active.length);
  debug('Sector', sectors.label() + ' / ' + sectors.kind());
  debug('Time Scale', world.timeScale.toFixed(2));
  if (performance.memory) {
    debug('Memory (MB)', (performance.memory.usedJSHeapSize / 1048576).toFixed(1));
  }

  post.render(dt);
}

/* ========================================================================== */
/* ENTRY                                                                      */
/* ========================================================================== */

const enterSequence = setupEnterSequence({ score });

/** Hands control to the player once they have taken the red pill. */
function beginMatrix() {
  world.phase = 'matrix';
  world.blowout(1.0);
  world.targetDensity = 0.9;
  score.setMood('matrix');

  hud.show();
  hudHiddenByUser = false;
  document.querySelector('.footer').style.visibility = 'visible';

  hud.log('Signal acquired.', 'info');
  hud.log('You are inside a computer program.', 'info');
  hud.say('THE MATRIX', 'It is the world that has been pulled over your eyes.', { emphasis: true, duration: 8 });

  setTimeout(() => artifacts.spawn('rabbit'), 6000);
}

animate(performance.now());

enterSequence.run().then(beginMatrix);

/* ---- about modal ---------------------------------------------------------- */
const helpModal = document.getElementById('help-modal');
const helpToggle = document.getElementById('help-toggle');
const helpModalClose = document.getElementById('help-modal-close');

helpToggle.addEventListener('click', (e) => {
  e.preventDefault();
  helpModal.classList.toggle('is-hidden');
});
helpModalClose.addEventListener('click', () => helpModal.classList.add('is-hidden'));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.classList.add('is-hidden');
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !helpModal.classList.contains('is-hidden')) {
    helpModal.classList.add('is-hidden');
  }
});
