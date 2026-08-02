import { axes, setMobileActive } from './fps-camera.js';

/**
 * mobile-controls.js
 *
 * Twin analog sticks, permanently visible on touch devices and kept very faint
 * so they sit under the code rather than on top of it.
 *
 * The previous version summoned a stick wherever you happened to press and
 * quantised the result to WASD booleans, so it was both invisible until used
 * and all-or-nothing once it was. Fixed pads in the corners are what a thumb
 * expects to find, and the analog values now go straight through to the camera.
 *
 * Left stick moves, right stick looks, two small pads climb and dive. Keyboard
 * and mouse are untouched.
 */

/** Visual radius of a pad, and how far the knob may travel from centre. */
const PAD_RADIUS = 58;
const KNOB_TRAVEL = 34;
const DEADZONE = 0.14;

/**
 * `?touch=1` forces the controls on so the layout can be checked from a
 * desktop browser, where they would otherwise never appear.
 * @returns {boolean} true if this looks like a touch device
 */
function isTouchDevice() {
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/**
 * Applies a dead zone and rescales the remainder to a full 0..1 range, so the
 * stick neither drifts at rest nor loses its top end.
 * @param {number} value -1..1
 * @returns {number}
 */
function shape(value) {
  const sign = Math.sign(value);
  const magnitude = Math.abs(value);
  if (magnitude < DEADZONE) return 0;
  return sign * ((magnitude - DEADZONE) / (1 - DEADZONE));
}

/**
 * Builds the on-screen controls. No-op on non-touch devices.
 * @returns {Object|null}
 */
export function setupMobileControls() {
  if (!isTouchDevice()) return null;

  setMobileActive(true);
  document.body.classList.add('is-touch');

  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.innerHTML = `
    <div class="touch-pad touch-move" data-stick="move">
      <span class="touch-ring" aria-hidden="true"></span>
      <span class="touch-knob" aria-hidden="true"></span>
      <span class="touch-label">MOVE</span>
    </div>
    <div class="touch-lift">
      <button class="touch-btn" data-lift="up" aria-label="Ascend">▲</button>
      <button class="touch-btn" data-lift="down" aria-label="Descend">▼</button>
    </div>
    <div class="touch-pad touch-look" data-stick="look">
      <span class="touch-ring" aria-hidden="true"></span>
      <span class="touch-knob" aria-hidden="true"></span>
      <span class="touch-label">LOOK</span>
    </div>
  `;
  document.body.appendChild(root);

  /** @type {Map<number, {stick:string, el:HTMLElement, knob:HTMLElement, cx:number, cy:number}>} */
  const activeTouches = new Map();

  /**
   * @param {HTMLElement} pad
   * @returns {{cx:number, cy:number}} Pad centre in client coordinates
   */
  function centreOf(pad) {
    const rect = pad.getBoundingClientRect();
    return { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
  }

  /**
   * @param {Object} entry
   * @param {number} clientX
   * @param {number} clientY
   */
  function applyStick(entry, clientX, clientY) {
    let dx = (clientX - entry.cx) / PAD_RADIUS;
    let dy = (clientY - entry.cy) / PAD_RADIUS;

    const length = Math.hypot(dx, dy);
    if (length > 1) { dx /= length; dy /= length; }

    entry.knob.style.transform =
      `translate(${dx * KNOB_TRAVEL}px, ${dy * KNOB_TRAVEL}px)`;

    if (entry.stick === 'move') {
      axes.moveX = shape(dx);
      axes.moveZ = shape(dy); // screen-down is backwards
    } else {
      axes.lookX = shape(dx);
      axes.lookY = shape(dy);
    }
  }

  /** @param {Object} entry */
  function releaseStick(entry) {
    entry.knob.style.transform = 'translate(0px, 0px)';
    entry.el.classList.remove('is-active');
    if (entry.stick === 'move') { axes.moveX = 0; axes.moveZ = 0; }
    else { axes.lookX = 0; axes.lookY = 0; }
  }

  root.addEventListener('touchstart', (e) => {
    for (const touch of e.changedTouches) {
      const pad = touch.target.closest('.touch-pad');
      if (!pad) continue;
      e.preventDefault();

      const { cx, cy } = centreOf(pad);
      const entry = {
        stick: pad.dataset.stick,
        el: pad,
        knob: pad.querySelector('.touch-knob'),
        cx,
        cy
      };
      pad.classList.add('is-active');
      activeTouches.set(touch.identifier, entry);
      applyStick(entry, touch.clientX, touch.clientY);
    }
  }, { passive: false });

  root.addEventListener('touchmove', (e) => {
    for (const touch of e.changedTouches) {
      const entry = activeTouches.get(touch.identifier);
      if (!entry) continue;
      e.preventDefault();
      applyStick(entry, touch.clientX, touch.clientY);
    }
  }, { passive: false });

  function endTouch(e) {
    for (const touch of e.changedTouches) {
      const entry = activeTouches.get(touch.identifier);
      if (!entry) continue;
      releaseStick(entry);
      activeTouches.delete(touch.identifier);
    }
  }

  root.addEventListener('touchend', endTouch);
  root.addEventListener('touchcancel', endTouch);

  /* ---- climb and dive ---------------------------------------------------- */
  for (const button of root.querySelectorAll('[data-lift]')) {
    const value = button.dataset.lift === 'up' ? 1 : -1;
    const press = (e) => { e.preventDefault(); axes.moveY = value; button.classList.add('is-active'); };
    const lift = (e) => { e.preventDefault(); axes.moveY = 0; button.classList.remove('is-active'); };
    button.addEventListener('touchstart', press, { passive: false });
    button.addEventListener('touchend', lift, { passive: false });
    button.addEventListener('touchcancel', lift, { passive: false });
  }

  // Stop the page itself from scrolling or rubber-banding under the controls.
  document.addEventListener('touchmove', (e) => {
    if (e.target.closest('#touch-controls') || e.target.tagName === 'CANVAS') {
      e.preventDefault();
    }
  }, { passive: false });

  /** Clears every axis — used when the world resets or a modal opens. */
  function reset() {
    for (const entry of activeTouches.values()) releaseStick(entry);
    activeTouches.clear();
    axes.moveX = 0; axes.moveZ = 0; axes.moveY = 0;
    axes.lookX = 0; axes.lookY = 0;
  }

  return {
    reset,
    show() { root.classList.remove('is-hidden'); },
    hide() { reset(); root.classList.add('is-hidden'); },
    element: root
  };
}
