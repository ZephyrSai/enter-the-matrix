import * as THREE from 'three';

let isLocked = false;
let pitch = 0;
let yaw = 0;

export let isMobileActive = false;

export function setMobileActive(active) {
  isMobileActive = active;
}

const _dir = new THREE.Vector3();

export const keys = {
  w: false,
  a: false,
  s: false,
  d: false,
  space: false,
  shift: false,
};

/**
 * Analog input, written by the on-screen touch sticks. Kept separate from
 * `keys` so a thumb at 30% deflection moves at 30% speed instead of being
 * rounded up to a full key press.
 */
export const axes = {
  moveX: 0,   // -1 left .. +1 right
  moveZ: 0,   // -1 forward .. +1 back
  moveY: 0,   // -1 down .. +1 up
  lookX: 0,   // -1 .. +1, applied per frame as a turn rate
  lookY: 0
};

/** Radians per second at full stick deflection. */
const LOOK_RATE = 2.1;

// Movement speed
const speed = 30.0;
// Mouse sensitivity
const sensitivity = 0.002;

/**
 * Initializes the FPS camera controls.
 * @param {THREE.Camera} camera The main camera to control
 * @param {HTMLElement} domElement The element to attach pointer lock
 */
let mainCamera;

export function setupFPSCamera(camera, domElement) {
  mainCamera = camera;
  // Extract initial rotation
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  euler.setFromQuaternion(camera.quaternion);
  pitch = euler.x;
  yaw = euler.y;

  // Request pointer lock on click
  domElement.addEventListener('click', (event) => {
    // Ignore clicks on UI elements
    if (event.target.closest('a') || event.target.closest('button') || event.target.closest('.help-modal-content')) return;
    
    // Ignore if modal is open
    const helpModal = document.getElementById('help-modal');
    if (helpModal && !helpModal.classList.contains('hidden')) return;

    if (!isLocked) {
      domElement.requestPointerLock();
    }
  });

  document.addEventListener('pointerlockchange', () => {
    isLocked = document.pointerLockElement === domElement;
  });

  document.addEventListener('mousemove', (event) => {
    if (!isLocked) return;

    const movementX = event.movementX || 0;
    const movementY = event.movementY || 0;

    simulateMouseMove(movementX, movementY);
  });

  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'w') keys.w = true;
    if (key === 'a') keys.a = true;
    if (key === 's') keys.s = true;
    if (key === 'd') keys.d = true;
    if (key === ' ') keys.space = true;
    if (key === 'shift') keys.shift = true;
  });

  // A key held while the window loses focus never reports its keyup, which
  // would leave the camera drifting forever.
  window.addEventListener('blur', () => {
    keys.w = keys.a = keys.s = keys.d = false;
    keys.space = keys.shift = false;
  });

  document.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'w') keys.w = false;
    if (key === 'a') keys.a = false;
    if (key === 's') keys.s = false;
    if (key === 'd') keys.d = false;
    if (key === ' ') keys.space = false;
    if (key === 'shift') keys.shift = false;
  });
}

/**
 * Updates the camera position based on active keys.
 * @param {number} deltaTime Time elapsed since last frame in milliseconds
 * @param {THREE.Camera} camera The camera to move
 */
export function updateFPSCamera(deltaTime, camera) {
  // Movement deliberately does NOT require pointer lock. Looking does, because
  // there is no mouse delta without it, but a player who presses W before
  // clicking anywhere — or who clicked a concept chip, which is a button and so
  // never grabs the lock — should still fly. Refusing to move is indis-
  // tinguishable from being broken.

  // Cap deltaTime to avoid massive jumps during lag spikes
  const dt = Math.min(deltaTime / 1000, 0.1);
  const currentSpeed = speed * dt;

  // Touch look is a rate, not a delta, because the stick holds a position
  // rather than reporting movement the way a mouse does.
  if (axes.lookX !== 0 || axes.lookY !== 0) {
    simulateMouseMove(
      (axes.lookX * LOOK_RATE * dt) / sensitivity,
      (axes.lookY * LOOK_RATE * dt) / sensitivity
    );
  }

  const direction = _dir;
  direction.set(0, 0, 0);

  if (keys.w) direction.z -= 1;
  if (keys.s) direction.z += 1;
  if (keys.a) direction.x -= 1;
  if (keys.d) direction.x += 1;
  if (keys.space) direction.y += 1;
  if (keys.shift) direction.y -= 1;

  // Clamp so a keyboard press and a full stick deflection cannot stack into
  // double speed.
  direction.x = Math.max(-1, Math.min(1, direction.x + axes.moveX));
  direction.z = Math.max(-1, Math.min(1, direction.z + axes.moveZ));
  direction.y = Math.max(-1, Math.min(1, direction.y + axes.moveY));

  const magnitude = Math.min(1, direction.length());
  if (magnitude > 0.001) {
    direction.normalize().multiplyScalar(magnitude);
    camera.translateX(direction.x * currentSpeed);
    camera.translateY(direction.y * currentSpeed);
    camera.translateZ(direction.z * currentSpeed);
  }
}

/** @returns {boolean} whether the mouse currently drives the view */
export function isPointerLocked() {
  return isLocked;
}

export function simulateMouseMove(movementX, movementY) {
  if (!mainCamera) return;

  yaw -= movementX * sensitivity;
  pitch -= movementY * sensitivity;

  // Constrain pitch to avoid flipping over
  const maxPitch = Math.PI / 2 - 0.01;
  pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch));

  const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
  mainCamera.quaternion.setFromEuler(euler);
}
