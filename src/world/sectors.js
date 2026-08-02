import * as THREE from 'three';

/**
 * sectors.js
 *
 * A procedurally generated, effectively infinite world.
 *
 * The rain always fell around the camera, so flying anywhere produced the same
 * view, and concepts appeared on a timer — which meant movement was not
 * exploration. This divides the world into a grid of sectors and gives each one
 * content derived deterministically from its own coordinates.
 *
 * Two consequences matter:
 *
 *  1. The world is *stable*. Sector (3, 0, -7) holds the same thing every time
 *     you go back to it, forever, without anything being stored. Somewhere to
 *     return to is what turns a space into a place.
 *  2. The world is *unbounded*. There is no content list to exhaust; fly far
 *     enough and you keep finding things.
 *
 * Only a small neighbourhood is resident at once, on a short LOD: the sector
 * you are in renders at full glyph density, its neighbours at roughly half.
 * Everything else is unloaded, which is what keeps the cost flat no matter how
 * far you travel.
 */

/** Sector dimensions in world units. Y is taller — the rain falls vertically,
 *  so horizontal travel is what should feel varied. */
const SECTOR_X = 150;
const SECTOR_Y = 220;
const SECTOR_Z = 150;

/** Chebyshev radius of the resident set, per axis. */
const RADIUS_XZ = 1;
const RADIUS_Y = 0;

/**
 * Deterministic 32-bit hash of a sector coordinate.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number} Unsigned 32-bit integer
 */
function hashSector(x, y, z) {
  let h = (x | 0) * 73856093 ^ (y | 0) * 19349663 ^ (z | 0) * 83492791;
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Small, fast, seedable PRNG. Same seed always yields the same stream, which is
 * the whole basis of the world being reproducible.
 * @param {number} seed
 * @returns {() => number} Generator returning 0..1
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * What a sector can contain. Weights are relative; `empty` is deliberately the
 * heaviest, because a world where every cell holds something reads as a
 * showroom rather than somewhere you are lost in.
 */
const SECTOR_TABLE = [
  { kind: 'empty',    weight: 34 },
  { kind: 'concept',  weight: 22, names: ['spoon', 'rabbit', 'cat', 'door', 'hardline', 'agent'] },
  { kind: 'pills',    weight: 6 },
  { kind: 'residual', weight: 12 },
  { kind: 'cluster',  weight: 6,  names: ['cat', 'agent', 'spoon'] },
  { kind: 'dense',    weight: 8 },
  { kind: 'void',     weight: 6 },
  { kind: 'anomaly',  weight: 6 }
];

const TABLE_TOTAL = SECTOR_TABLE.reduce((sum, e) => sum + e.weight, 0);

/**
 * Rolls a sector's contents from its coordinates alone.
 * @param {number} cx
 * @param {number} cy
 * @param {number} cz
 * @returns {{kind:string, name?:string, count:number, offsets:Array<{x:number,y:number,z:number}>, seed:number}}
 */
export function describeSector(cx, cy, cz) {
  const seed = hashSector(cx, cy, cz);
  const rand = mulberry32(seed);

  let roll = rand() * TABLE_TOTAL;
  let entry = SECTOR_TABLE[0];
  for (const candidate of SECTOR_TABLE) {
    roll -= candidate.weight;
    if (roll <= 0) { entry = candidate; break; }
  }

  // The sector you arrive in is never empty. An unbounded world is only
  // interesting once you believe there is something out there, and the first
  // thing you see has to make that case.
  if (cx === 0 && cy === 0 && cz === 0) {
    entry = SECTOR_TABLE.find((e) => e.kind === 'residual');
  }

  const name = entry.names
    ? entry.names[Math.floor(rand() * entry.names.length)]
    : undefined;

  const count = entry.kind === 'cluster' ? 2 + Math.floor(rand() * 2)
    : entry.kind === 'pills' ? 2
    : 1;

  // Offsets are in normalised sector space (-0.35..0.35) so nothing lands on a
  // boundary and pops as you cross it.
  const offsets = [];
  for (let i = 0; i < count; i++) {
    offsets.push({
      x: (rand() - 0.5) * 0.7,
      y: (rand() - 0.5) * 0.5,
      z: (rand() - 0.5) * 0.7
    });
  }

  return { kind: entry.kind, name, count, offsets, seed };
}

/**
 * Creates the sector field.
 * @param {THREE.Camera} camera
 * @param {Object} world
 * @param {Object} artifacts Artifact manager (see artifacts.js)
 * @param {{log?:Function}} [ui]
 * @returns {Object}
 */
export function setupSectors(camera, world, artifacts, ui = {}) {
  /** @type {Map<string, {cx:number, cy:number, cz:number, desc:Object, handles:Array}>} */
  const resident = new Map();

  let currentKey = null;
  const _pos = new THREE.Vector3();

  const key = (x, y, z) => `${x},${y},${z}`;

  /** World position -> sector coordinate. */
  const sectorOf = (v) => ({
    cx: Math.floor(v.x / SECTOR_X),
    cy: Math.floor(v.y / SECTOR_Y),
    cz: Math.floor(v.z / SECTOR_Z)
  });

  /**
   * Detail scale for a sector at a given Chebyshev distance.
   * A short ramp: full in the cell you occupy, halved next door.
   * @param {number} distance
   * @returns {number}
   */
  const detailFor = (distance) => (distance <= 0 ? 1.0 : 0.5);

  /**
   * Instantiates a sector's contents.
   * @param {number} cx
   * @param {number} cy
   * @param {number} cz
   * @param {number} distance
   */
  function load(cx, cy, cz, distance) {
    const desc = describeSector(cx, cy, cz);
    const handles = [];

    if (desc.kind !== 'empty' && desc.kind !== 'dense' && desc.kind !== 'void' && desc.kind !== 'anomaly') {
      const detail = detailFor(distance);

      for (let i = 0; i < desc.count; i++) {
        const off = desc.offsets[i];
        _pos.set(
          (cx + 0.5 + off.x) * SECTOR_X,
          (cy + 0.5 + off.y) * SECTOR_Y,
          (cz + 0.5 + off.z) * SECTOR_Z
        );

        let handle = null;
        if (desc.kind === 'residual') {
          handle = artifacts.spawnResidualAt(_pos.clone(), {
            index: desc.seed + i, managed: true, detail
          });
        } else if (desc.kind === 'pills') {
          handle = artifacts.spawn(i === 0 ? 'redpill' : 'bluepill', {
            position: _pos.clone(), silent: true, managed: true, detail
          });
        } else {
          handle = artifacts.spawn(desc.name, {
            position: _pos.clone(), silent: true, managed: true, detail
          });
        }

        if (handle) handles.push(handle);
      }
    }

    resident.set(key(cx, cy, cz), { cx, cy, cz, desc, handles });
  }

  /**
   * Releases a sector's contents back to the artifact manager to dissolve.
   * @param {string} k
   */
  function unload(k) {
    const sector = resident.get(k);
    if (!sector) return;
    for (const handle of sector.handles) artifacts.release(handle);
    resident.delete(k);
  }

  /**
   * Recomputes the resident set for the camera's position.
   * @returns {boolean} true if the player changed sector this call
   */
  function refresh() {
    const { cx, cy, cz } = sectorOf(camera.position);
    const here = key(cx, cy, cz);
    if (here === currentKey) return false;

    const previous = currentKey;
    currentKey = here;

    const wanted = new Set();
    for (let dx = -RADIUS_XZ; dx <= RADIUS_XZ; dx++) {
      for (let dy = -RADIUS_Y; dy <= RADIUS_Y; dy++) {
        for (let dz = -RADIUS_XZ; dz <= RADIUS_XZ; dz++) {
          wanted.add(key(cx + dx, cy + dy, cz + dz));
        }
      }
    }

    // Drop what fell out of range.
    for (const k of [...resident.keys()]) {
      if (!wanted.has(k)) unload(k);
    }

    // Load what came into range, and re-grade the LOD of what stayed.
    for (const k of wanted) {
      const [sx, sy, sz] = k.split(',').map(Number);
      const distance = Math.max(Math.abs(sx - cx), Math.abs(sy - cy), Math.abs(sz - cz));
      const existing = resident.get(k);
      if (!existing) {
        load(sx, sy, sz, distance);
      } else {
        const detail = detailFor(distance);
        for (const handle of existing.handles) artifacts.setDetail(handle, detail);
      }
    }

    return previous !== null;
  }

  /** The sector the player currently occupies. */
  function current() {
    const { cx, cy, cz } = sectorOf(camera.position);
    return resident.get(key(cx, cy, cz)) || null;
  }

  /**
   * Per-frame. Applies the ambient character of whichever sector the player is
   * standing in — this is what makes travelling feel like the world has
   * texture rather than being uniformly full of rain.
   * @param {number} dt Wall-clock seconds
   * @returns {{changed:boolean, sector:Object|null}}
   */
  function update(dt) {
    const changed = refresh();
    const sector = current();

    if (sector && world.phase === 'matrix') {
      const base = world.redPill ? 1.1 : 0.9;
      if (sector.desc.kind === 'dense') world.targetDensity = base * 1.6;
      else if (sector.desc.kind === 'void') world.targetDensity = base * 0.25;
      else world.targetDensity = base;
    }

    return { changed, sector };
  }

  /** Rebuilds everything — used after a disconnect resets the camera. */
  function reset() {
    for (const k of [...resident.keys()]) unload(k);
    currentKey = null;
  }

  return {
    update,
    reset,
    current,
    sectorOf,
    residentCount: () => resident.size,
    /** Human-readable coordinate for the HUD. */
    label() {
      const { cx, cy, cz } = sectorOf(camera.position);
      return `${cx >= 0 ? '+' : ''}${cx}.${cy >= 0 ? '+' : ''}${cy}.${cz >= 0 ? '+' : ''}${cz}`;
    },
    kind() {
      const sector = current();
      return sector ? sector.desc.kind : 'unmapped';
    }
  };
}
