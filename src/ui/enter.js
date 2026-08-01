/**
 * enter.js
 *
 * The way in.
 *
 * A cold CRT boot, the operator's log header, a trace that locks digit by
 * digit, four lines typed at you by someone who already knows your name — and
 * then the only interaction that has ever mattered in this story: which pill.
 *
 * Resolves with 'red' or 'blue'. Blue loops back to the beginning, because the
 * blue pill means the story ends and you wake up believing whatever you want
 * to believe.
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {{score: Object}} deps
 * @returns {{run: Function, element: HTMLElement}}
 */
export function setupEnterSequence(deps) {
  const root = document.getElementById('enter');
  const scroll = document.getElementById('enter-scroll');
  const choice = document.getElementById('enter-choice');
  const redBtn = document.getElementById('pill-red');
  const blueBtn = document.getElementById('pill-blue');

  let skipRequested = false;
  let awaitingChoice = false;

  const requestSkip = () => { if (!awaitingChoice) skipRequested = true; };
  root.addEventListener('click', requestSkip);
  window.addEventListener('keydown', (e) => {
    if (root.classList.contains('is-done')) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') requestSkip();
  });

  /** Waits, unless the viewer has asked to skip ahead. */
  async function pause(ms) {
    if (skipRequested) return;
    const stepMs = 16;
    for (let t = 0; t < ms; t += stepMs) {
      if (skipRequested) return;
      await sleep(stepMs);
    }
  }

  /**
   * Types a line character by character.
   * @param {string} text
   * @param {{speed?:number, className?:string, newline?:boolean}} [opts]
   */
  async function type(text, opts = {}) {
    const { speed = 42, className = '', newline = true } = opts;
    const span = document.createElement('span');
    if (className) span.className = className;
    scroll.appendChild(span);

    if (skipRequested) {
      span.textContent = text;
    } else {
      for (let i = 0; i < text.length; i++) {
        span.textContent += text[i];
        if (skipRequested) { span.textContent = text; break; }
        // Human-ish irregularity; a perfectly even crawl reads as a progress bar.
        await sleep(speed * (0.55 + Math.random() * 0.9));
      }
    }

    if (newline) scroll.appendChild(document.createTextNode('\n'));
    scroll.scrollTop = scroll.scrollHeight;
    return span;
  }

  /** The trace: digits scramble, then lock left to right. */
  async function traceLock(label, target) {
    const span = await type(label + ' ', { speed: 22, newline: false });
    const digits = document.createElement('span');
    digits.className = 'enter-trace';
    scroll.appendChild(digits);

    const chars = target.split('');
    const locked = chars.map(() => false);
    const pool = '0123456789';

    for (let pass = 0; pass < chars.length; pass++) {
      const spins = skipRequested ? 1 : 7;
      for (let s = 0; s < spins; s++) {
        digits.textContent = chars
          .map((c, i) => (locked[i] || c === '-' || c === '.' ? c : pool[Math.floor(Math.random() * 10)]))
          .join('');
        await pause(28);
      }
      locked[pass] = true;
      if (deps.score && !skipRequested && pass % 2 === 0) deps.score.hit('chime');
    }

    digits.textContent = target;
    scroll.appendChild(document.createTextNode('\n'));
    return span;
  }

  function clearScroll() {
    scroll.textContent = '';
  }

  /** One full pass of the opening. */
  async function playIntro() {
    skipRequested = false;
    clearScroll();
    root.classList.remove('is-done', 'is-bluepill');
    root.classList.add('is-active');
    choice.classList.add('is-hidden');

    scroll.classList.add('has-cursor');

    await pause(700);
    await type('Call trans opt: received.  2-19-98  13:24:18  REC:Log>', { speed: 26, className: 'enter-dim' });
    await pause(320);
    await traceLock('Trace program:', '0-1-3-741-96-2-2-1');
    await pause(240);
    await type('Searching...', { speed: 40, className: 'enter-dim' });
    await pause(500);
    await type('Anomaly found.  Subject is watching.', { speed: 30, className: 'enter-dim' });
    await pause(900);

    clearScroll();
    await pause(500);

    await type('Wake up, Neo...', { speed: 90 });
    await pause(1100);
    await type('The Matrix has you...', { speed: 80 });
    await pause(1000);
    await type('Follow the white rabbit.', { speed: 70 });
    await pause(1200);
    await type('Knock, knock, Neo.', { speed: 70 });
    await pause(900);

    scroll.classList.remove('has-cursor');
    await pause(300);
    clearScroll();

    await type('There is a difference between knowing the path', { speed: 24, className: 'enter-dim' });
    await type('and walking it.', { speed: 24, className: 'enter-dim' });
    await pause(1400);
    // Clear before the choice so the two pills sit alone in the middle of the
    // screen. Nothing else should be competing for attention at that moment.
    clearScroll();
  }

  /**
   * Runs the sequence.
   * @returns {Promise<'red'|'blue'>} The pill taken
   */
  async function run() {
    for (;;) {
      await playIntro();

      choice.classList.remove('is-hidden');
      awaitingChoice = true;

      const pill = await new Promise((resolve) => {
        const pick = (which) => () => {
          redBtn.removeEventListener('click', onRed);
          blueBtn.removeEventListener('click', onBlue);
          resolve(which);
        };
        const onRed = pick('red');
        const onBlue = pick('blue');
        redBtn.addEventListener('click', onRed);
        blueBtn.addEventListener('click', onBlue);
      });

      awaitingChoice = false;
      // The click is the user gesture browsers demand before audio may play.
      if (deps.score) {
        deps.score.start();
        deps.score.setMood(pill === 'red' ? 'choice' : 'unplug');
      }

      choice.classList.add('is-hidden');

      if (pill === 'red') {
        clearScroll();
        scroll.classList.add('has-cursor');
        await type('Remember: all I am offering is the truth. Nothing more.', { speed: 26, className: 'enter-dim' });
        await pause(700);
        await type('Jacking in.', { speed: 60, className: 'enter-hot' });
        if (deps.score) deps.score.hit('riser');
        await pause(1400);

        root.classList.add('is-jacking');
        await sleep(1100);
        root.classList.remove('is-active', 'is-jacking');
        root.classList.add('is-done');
        return 'red';
      }

      // Blue pill: the story ends, and it starts again anyway.
      root.classList.add('is-bluepill');
      clearScroll();
      await sleep(900);
      await type('...you wake up in your bed', { speed: 70, className: 'enter-dim' });
      await type('and believe whatever you want to believe.', { speed: 70, className: 'enter-dim' });
      await sleep(2600);
      root.classList.remove('is-bluepill');
      if (deps.score) deps.score.setMood('boot');
      // and around we go
    }
  }

  /** Brings the overlay back for a reboot from inside the world. */
  function reset() {
    root.classList.remove('is-done');
    clearScroll();
  }

  return { run, reset, element: root };
}
