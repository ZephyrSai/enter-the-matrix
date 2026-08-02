/**
 * hud.js
 *
 * The operator's view of the simulation: ship telemetry, a trace program that
 * can actually find you, a scrolling event log, subtitles for the concepts you
 * fly into, and a tappable rail of every idea in the world.
 *
 * The readouts are deliberately written the way the Nebuchadnezzar's screens
 * are — mostly meaningless numbers moving at speed, with the two or three lines
 * that matter buried in them.
 */

const HEX = '0123456789ABCDEF';

/**
 * @param {number} n
 * @returns {string}
 */
function randomHex(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += HEX[Math.floor(Math.random() * 16)];
  return out;
}

/**
 * Creates the HUD.
 * @param {Object} world
 * @param {{concepts:string[], onConcept:Function, labels:Object}} options
 * @returns {Object}
 */
export function setupHUD(world, options) {
  const root = document.getElementById('hud');
  const statusEl = document.getElementById('hud-status');
  const systemEl = document.getElementById('hud-system');
  const logEl = document.getElementById('hud-log');
  const subtitleEl = document.getElementById('subtitle');
  const subtitleTitle = document.getElementById('subtitle-title');
  const subtitleLine = document.getElementById('subtitle-line');
  const traceBlock = document.getElementById('trace-block');
  const traceFill = document.getElementById('trace-fill');
  const traceReadout = document.getElementById('trace-readout');
  const conceptBar = document.getElementById('concept-bar');
  const hintEl = document.getElementById('hud-hint');

  let visible = false;
  let subtitleTimer = 0;
  let readoutTimer = 0;
  const logLines = [];

  /* ---- concept rail -------------------------------------------------- */
  for (const key of options.concepts) {
    const chip = document.createElement('button');
    chip.className = 'concept-chip';
    chip.dataset.concept = key;
    chip.textContent = options.labels[key] || key;
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      chip.blur();
      options.onConcept(key);
    });
    conceptBar.appendChild(chip);
  }

  /**
   * Prints a line into the operator log.
   * @param {string} text
   * @param {'info'|'warn'|'alert'} [kind]
   */
  function log(text, kind = 'info') {
    logLines.push({ text, kind });
    while (logLines.length > 7) logLines.shift();
    logEl.innerHTML = logLines
      .map((l, i) => {
        const fade = (i + 1) / logLines.length;
        return `<div class="log-line log-${l.kind}" style="opacity:${(0.25 + fade * 0.75).toFixed(2)}">
                  <span class="log-tick">${randomHex(4)}</span> ${l.text}
                </div>`;
      })
      .join('');
  }

  /**
   * Shows a concept subtitle.
   * @param {string} title
   * @param {string} line
   * @param {{emphasis?:boolean, duration?:number}} [opts]
   */
  function say(title, line, opts = {}) {
    subtitleTitle.textContent = title || '';
    subtitleLine.textContent = line || '';
    subtitleEl.classList.add('is-visible');
    subtitleEl.classList.toggle('is-emphasis', !!opts.emphasis);
    subtitleTimer = opts.duration ?? (opts.emphasis ? 6.5 : 4.5);
    if (title) log(title, opts.emphasis ? 'alert' : 'info');
  }

  /**
   * @param {number} dt Wall-clock seconds
   * @param {import('three').Camera} camera
   * @param {{sector?:string, sectorKind?:string, resident?:number}} [extras]
   */
  function update(dt, camera, extras = {}) {
    if (!visible) return;

    if (subtitleTimer > 0) {
      subtitleTimer -= dt;
      if (subtitleTimer <= 0) subtitleEl.classList.remove('is-visible');
    }

    // Telemetry only refreshes 8x/sec — enough to look alive, cheap enough
    // to keep off the frame budget.
    readoutTimer -= dt;
    if (readoutTimer <= 0) {
      readoutTimer = 0.125;

      const p = camera.position;
      const heading = ((-camera.rotation.y * 180) / Math.PI + 360) % 360;

      statusEl.innerHTML = `
        <div><span>SIGNAL</span><b class="ok">LOCKED</b></div>
        <div><span>CARRIER</span><b>${randomHex(8)}</b></div>
        <div><span>X / Y / Z</span><b>${p.x.toFixed(0)} ${p.y.toFixed(0)} ${p.z.toFixed(0)}</b></div>
        <div><span>HEADING</span><b>${heading.toFixed(0)}°</b></div>
        <div><span>SECTOR</span><b class="ok">${extras.sector || '—'}</b></div>
        <div><span>REGION</span><b class="${extras.sectorKind === 'anomaly' ? 'bad' : extras.sectorKind === 'void' ? 'warn' : ''}">${
          (extras.sectorKind || 'unmapped').toUpperCase()
        }</b></div>
      `;

      const dilation = world.timeScale < 0.9;
      systemEl.innerHTML = `
        <div><span>CONSTRUCT</span><b>${world.paletteName === 'construct' ? 'LOADED' : 'MATRIX 101'}</b></div>
        <div><span>INTEGRITY</span><b class="${world.paletteName === 'infected' ? 'bad' : 'ok'}">${
          world.paletteName === 'infected' ? 'COMPROMISED' : (100 - Math.round(world.glitch * 40)) + '%'
        }</b></div>
        <div><span>TIME</span><b class="${dilation ? 'warn' : ''}">${
          dilation ? 'DILATED ×' + (1 / Math.max(0.05, world.timeScale)).toFixed(1) : 'REALTIME'
        }</b></div>
        <div><span>DENSITY</span><b>${(world.density * 100).toFixed(0)}%</b></div>
      `;

      const traceState = world.trace.active ? 'is-running'
        : world.trace.progress >= 1 ? 'is-found'
        : 'is-idle';
      traceBlock.classList.remove('is-running', 'is-found', 'is-idle');
      traceBlock.classList.add(traceState);

      traceReadout.textContent =
        traceState === 'is-running'
          ? `${randomHex(2)}.${randomHex(2)}.${randomHex(2)}.${randomHex(2)} — ${Math.round(world.trace.progress * 100)}%`
          : traceState === 'is-found' ? 'LOCATION ACQUIRED'
          : 'STANDBY';
      traceFill.style.width = `${world.trace.progress * 100}%`;
    }
  }

  return {
    say,
    log,
    update,
    show() { visible = true; root.classList.remove('is-hidden'); },
    hide() { visible = false; root.classList.add('is-hidden'); },
    toggle() { visible ? this.hide() : this.show(); return visible; },
    isVisible: () => visible,
    setHint(html) { hintEl.innerHTML = html; },
    flashConcept(key) {
      const chip = conceptBar.querySelector(`[data-concept="${key}"]`);
      if (!chip) return;
      chip.classList.add('is-active');
      setTimeout(() => chip.classList.remove('is-active'), 1200);
    }
  };
}
