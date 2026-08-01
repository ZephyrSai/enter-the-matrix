/**
 * score.js
 *
 * A generative score for the Matrix, written entirely in code — no audio files,
 * no samples, no MIDI assets. Everything is MIDI note numbers driven through a
 * lookahead scheduler into Web Audio voices.
 *
 * The target is the cold, patient, slightly sick feeling of a Black Mirror cue:
 * a low drone that never resolves, a 16th-note arpeggio that repeats a few
 * notes too long, glassy bells with far too much reverb, and a bass that sits
 * under everything like a server room you can hear through the floor.
 *
 * Harmony: A natural minor with a Phrygian b2 leaned on for unease. The
 * progression cycles i - VI - iv - V and deliberately never lands on I.
 *
 * The score reads world state every frame, so bullet time detunes and slows it,
 * an Agent infection bends it through a waveshaper and adds a tritone, and the
 * Construct strips it back to almost nothing.
 */

/** MIDI note -> frequency in Hz. */
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Chord roots (MIDI) and the scale degrees available over each. */
const PROGRESSION = [
  { root: 45, chord: [45, 48, 52, 57], name: 'i' },    // Am
  { root: 41, chord: [41, 45, 48, 53], name: 'VI' },   // F
  { root: 50, chord: [50, 53, 57, 60], name: 'iv' },   // Dm
  { root: 40, chord: [40, 44, 47, 52], name: 'V' }     // E
];

/** Arpeggio shapes, in scale-step indices into the current chord. */
const PATTERNS = [
  [0, 1, 2, 3, 2, 1, 0, 1],
  [0, 2, 1, 3, 0, 2, 1, 3],
  [3, 2, 1, 0, 1, 2, 3, 2],
  [0, 0, 2, 1, 0, 3, 2, 1],
  [0, 3, 1, 2, 3, 1, 2, 0]
];

const MOODS = {
  boot:      { tempo: 76,  filter: 420,  wet: 0.55, arp: 0.20, bells: 0.10, pad: 0.10, bass: 0.35, detune: 0,   drive: 0 },
  choice:    { tempo: 72,  filter: 900,  wet: 0.68, arp: 0.35, bells: 0.30, pad: 0.28, bass: 0.45, detune: 0,   drive: 0 },
  matrix:    { tempo: 84,  filter: 2600, wet: 0.42, arp: 0.85, bells: 0.22, pad: 0.34, bass: 0.60, detune: 0,   drive: 0 },
  bullet:    { tempo: 42,  filter: 700,  wet: 0.85, arp: 0.55, bells: 0.45, pad: 0.55, bass: 0.75, detune: -14, drive: 0 },
  infected:  { tempo: 96,  filter: 3200, wet: 0.34, arp: 0.95, bells: 0.12, pad: 0.45, bass: 0.85, detune: -1,  drive: 0.75 },
  construct: { tempo: 60,  filter: 5200, wet: 0.95, arp: 0.25, bells: 0.55, pad: 0.18, bass: 0.20, detune: 12,  drive: 0 },
  unplug:    { tempo: 50,  filter: 180,  wet: 0.9,  arp: 0.0,  bells: 0.05, pad: 0.10, bass: 0.15, detune: -24, drive: 0 }
};

/**
 * Builds a plausible room impulse response without shipping a file:
 * exponentially decaying noise, darkened over time.
 * @param {AudioContext} ctx
 * @param {number} seconds
 * @param {number} decay
 * @returns {AudioBuffer}
 */
function makeImpulseResponse(ctx, seconds = 4.2, decay = 2.6) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);

  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let lowpassState = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const envelope = Math.pow(1 - t, decay);
      const noise = Math.random() * 2 - 1;
      // one-pole lowpass that closes as the tail decays -> darker reverb
      lowpassState += (noise - lowpassState) * (0.32 - 0.26 * t);
      data[i] = lowpassState * envelope;
    }
  }
  return impulse;
}

/**
 * Soft asymmetric clipping curve. Used only when Smith is rewriting the world.
 * @param {number} amount 0..1
 * @returns {Float32Array}
 */
function makeDriveCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = amount * 60;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

/**
 * Creates the generative score. Nothing is audible until `start()` is called
 * from a user gesture (browsers require it, and the pill click is the gesture).
 * @returns {Object}
 */
export function createScore() {
  let ctx = null;
  let running = false;
  let muted = false;

  // graph nodes
  let master, masterFilter, drive, compressor, reverb, reverbGain, delay, delayFeedback, delayGain;
  let padBus, arpBus, bassBus, bellBus, noiseBus;

  // musical state
  let mood = MOODS.boot;
  let moodName = 'boot';
  let tempo = 76;
  let step = 0;              // 16th-note counter
  let nextNoteTime = 0;
  let patternIndex = 0;
  let barCount = 0;
  let schedulerTimer = null;
  let intensity = 1;         // scaled by world events

  const LOOKAHEAD_MS = 25;
  const SCHEDULE_AHEAD = 0.14; // seconds

  /* ------------------------------------------------------------------ */
  /* Voices                                                              */
  /* ------------------------------------------------------------------ */

  /**
   * Sustained detuned pad — the drone that holds the whole cue together.
   * @param {number} midi
   * @param {number} time
   * @param {number} duration
   * @param {number} level
   */
  function voicePad(midi, time, duration, level) {
    const freq = mtof(midi + mood.detune / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), time + duration * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4, time);
    filter.frequency.linearRampToValueAtTime(freq * 2.2, time + duration);
    filter.Q.value = 3.5;

    for (const cents of [-9, 0, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    }

    filter.connect(gain);
    gain.connect(padBus);
  }

  /**
   * Plucked arpeggio voice. Short, dry-ish, mechanical.
   * @param {number} midi
   * @param {number} time
   * @param {number} level
   */
  function voiceArp(midi, time, level) {
    const freq = mtof(midi + mood.detune / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.30);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 7, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 1.6), time + 0.28);
    filter.Q.value = 6;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = freq;
    sub.detune.value = -1200;

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(arpBus);

    osc.start(time); osc.stop(time + 0.36);
    sub.start(time); sub.stop(time + 0.36);
  }

  /**
   * Sub bass. Sits an octave and a half below everything else.
   * @param {number} midi
   * @param {number} time
   * @param {number} duration
   * @param {number} level
   */
  function voiceBass(midi, time, duration, level) {
    const freq = mtof(midi - 12 + mood.detune / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const grit = ctx.createOscillator();
    grit.type = 'sawtooth';
    grit.frequency.value = freq;
    const gritGain = ctx.createGain();
    gritGain.gain.value = 0.18;

    osc.connect(filter);
    grit.connect(gritGain);
    gritGain.connect(filter);
    filter.connect(gain);
    gain.connect(bassBus);

    osc.start(time); osc.stop(time + duration + 0.05);
    grit.start(time); grit.stop(time + duration + 0.05);
  }

  /**
   * Two-operator FM bell. Long tail, drowned in reverb.
   * @param {number} midi
   * @param {number} time
   * @param {number} level
   */
  function voiceBell(midi, time, level) {
    const freq = mtof(midi + mood.detune / 12);
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = freq;

    const modulator = ctx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.value = freq * 2.41; // inharmonic -> metallic

    const modDepth = ctx.createGain();
    modDepth.gain.setValueAtTime(freq * 3.2, time);
    modDepth.gain.exponentialRampToValueAtTime(freq * 0.05, time + 1.6);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 3.2);

    modulator.connect(modDepth);
    modDepth.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(bellBus);

    modulator.start(time); modulator.stop(time + 3.3);
    carrier.start(time); carrier.stop(time + 3.3);
  }

  /**
   * Filtered noise gesture — risers, impacts, static.
   * @param {number} time
   * @param {Object} opts
   */
  function voiceNoise(time, { duration = 1.2, from = 200, to = 6000, level = 0.12, q = 8 } = {}) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), time + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(noiseBus);
    src.start(time);
    src.stop(time + duration + 0.05);
  }

  /* ------------------------------------------------------------------ */
  /* Sequencer                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Schedules everything that falls on a single 16th note.
   * @param {number} index Absolute 16th-note index
   * @param {number} time AudioContext time
   */
  function scheduleStep(index, time) {
    const sixteenth = 60 / tempo / 4;
    const bar = Math.floor(index / 16);
    const beatInBar = index % 16;

    const chordIndex = Math.floor(bar / 2) % PROGRESSION.length;
    const { root, chord } = PROGRESSION[chordIndex];

    // --- new bar: rotate the arpeggio figure ---------------------------
    if (beatInBar === 0) {
      barCount = bar;
      if (bar % 2 === 0) patternIndex = (patternIndex + 1 + Math.floor(Math.random() * 2)) % PATTERNS.length;

      // pad chord, held across the bar
      if (mood.pad > 0.01) {
        for (const note of chord) {
          voicePad(note + 12, time, sixteenth * 16 * 1.05, 0.055 * mood.pad * intensity);
        }
      }

      // bass root
      if (mood.bass > 0.01) {
        voiceBass(root, time, sixteenth * 12, 0.30 * mood.bass * intensity);
      }
    }

    // --- bass pulse on the half bar -------------------------------------
    if (beatInBar === 8 && mood.bass > 0.01) {
      voiceBass(root, time, sixteenth * 6, 0.18 * mood.bass * intensity);
    }

    // --- arpeggio -------------------------------------------------------
    if (mood.arp > 0.02) {
      const pattern = PATTERNS[patternIndex];
      const slot = pattern[beatInBar % pattern.length];
      // Leave holes in the figure: a fully dense arp sounds like a game, not a score.
      const play = (beatInBar % 2 === 0) || Math.random() < 0.35 * mood.arp;
      if (play) {
        let note = chord[slot % chord.length] + 24;
        // Occasional Phrygian b2 or tritone stab, more likely under infection.
        const sourness = moodName === 'infected' ? 0.22 : 0.05;
        if (Math.random() < sourness) note += Math.random() < 0.5 ? 1 : 6;
        const accent = beatInBar % 4 === 0 ? 1.0 : 0.62;
        voiceArp(note, time, 0.075 * mood.arp * accent * intensity);
      }
    }

    // --- bells, sparse and off the grid ----------------------------------
    if (mood.bells > 0.02 && beatInBar % 4 === 2 && Math.random() < mood.bells * 0.45) {
      const note = chord[Math.floor(Math.random() * chord.length)] + 36;
      voiceBell(note, time, 0.055 * mood.bells * intensity);
    }

    // --- room tone every few bars ----------------------------------------
    if (beatInBar === 0 && bar % 8 === 4) {
      voiceNoise(time, { duration: 3.0, from: 300, to: 90, level: 0.045, q: 3 });
    }
  }

  function scheduler() {
    if (!running || !ctx) return;
    const sixteenth = 60 / tempo / 4;
    while (nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
      scheduleStep(step, nextNoteTime);
      nextNoteTime += sixteenth;
      step++;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  /** Builds the audio graph and starts the sequencer. Requires a user gesture. */
  function start() {
    if (running) return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;

    ctx = new AudioCtor();

    master = ctx.createGain();
    master.gain.value = 0.0001;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 24;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.28;

    drive = ctx.createWaveShaper();
    drive.curve = makeDriveCurve(0);
    drive.oversample = '2x';

    masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 420;
    masterFilter.Q.value = 0.8;

    reverb = ctx.createConvolver();
    reverb.buffer = makeImpulseResponse(ctx);
    reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.5;

    delay = ctx.createDelay(1.5);
    delay.delayTime.value = (60 / tempo) * 0.75; // dotted eighth
    delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.34;
    delayGain = ctx.createGain();
    delayGain.gain.value = 0.28;

    padBus = ctx.createGain();
    arpBus = ctx.createGain();
    bassBus = ctx.createGain();
    bellBus = ctx.createGain();
    noiseBus = ctx.createGain();

    // dry path
    for (const bus of [padBus, arpBus, bassBus, bellBus, noiseBus]) {
      bus.connect(masterFilter);
    }
    // send path — bass stays dry so the low end does not turn to mud
    for (const bus of [padBus, arpBus, bellBus, noiseBus]) {
      bus.connect(reverbGain);
    }
    arpBus.connect(delay);
    bellBus.connect(delay);

    delay.connect(delayFeedback);
    delayFeedback.connect(delay);
    delay.connect(delayGain);
    delayGain.connect(reverbGain);

    reverbGain.connect(reverb);
    reverb.connect(masterFilter);

    masterFilter.connect(drive);
    drive.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    running = true;
    step = 0;
    nextNoteTime = ctx.currentTime + 0.08;
    schedulerTimer = setInterval(scheduler, LOOKAHEAD_MS);

    // slow fade in from silence
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.85, ctx.currentTime + 3.5);
  }

  /**
   * Cross-fades the score to a named mood.
   * @param {keyof MOODS} name
   */
  function setMood(name) {
    if (!MOODS[name] || name === moodName) return;
    moodName = name;
    mood = MOODS[name];
    if (!ctx) return;

    const now = ctx.currentTime;
    masterFilter.frequency.cancelScheduledValues(now);
    masterFilter.frequency.setTargetAtTime(mood.filter, now, 0.6);
    reverbGain.gain.setTargetAtTime(mood.wet, now, 0.8);
    drive.curve = makeDriveCurve(mood.drive);
    delay.delayTime.setTargetAtTime((60 / mood.tempo) * 0.75, now, 1.2);
  }

  /**
   * One-shot sound effects tied to world events.
   * @param {'glitch'|'impact'|'ring'|'chime'|'riser'|'hangup'} type
   */
  function hit(type) {
    if (!running || !ctx) return;
    const t = ctx.currentTime + 0.01;

    switch (type) {
      case 'glitch':
        voiceNoise(t, { duration: 0.22, from: 5200, to: 320, level: 0.22, q: 1.4 });
        voiceArp(PROGRESSION[0].root + 25, t, 0.09);
        break;
      case 'impact':
        voiceBass(PROGRESSION[0].root - 5, t, 2.4, 0.5);
        voiceNoise(t, { duration: 1.6, from: 900, to: 60, level: 0.2, q: 2 });
        break;
      case 'ring':
        // an old analog handset: two tones, pulsed
        for (let i = 0; i < 4; i++) {
          voiceBell(69, t + i * 0.11, 0.09);
          voiceBell(76, t + i * 0.11 + 0.045, 0.07);
        }
        break;
      case 'chime':
        voiceBell(PROGRESSION[0].chord[2] + 36, t, 0.10);
        break;
      case 'riser':
        voiceNoise(t, { duration: 2.6, from: 120, to: 8000, level: 0.16, q: 5 });
        break;
      case 'hangup':
        voiceNoise(t, { duration: 0.9, from: 4000, to: 40, level: 0.28, q: 1 });
        voiceBass(PROGRESSION[0].root - 12, t, 3.0, 0.42);
        break;
    }
  }

  /**
   * Per-frame reactivity. Pulls tempo and intensity from world state.
   * @param {number} dt Seconds
   * @param {Object} world
   */
  function update(dt, world) {
    if (!running || !ctx) return;

    // Ease tempo toward the mood target so transitions glide.
    tempo += (mood.tempo - tempo) * Math.min(1, dt * 1.2);

    // Glitch energy briefly opens the filter and pushes the mix.
    intensity = 1 + world.glitch * 0.5;
    const wobble = 1 + Math.sin(world.elapsed * 0.7) * 0.04;
    masterFilter.frequency.setTargetAtTime(
      mood.filter * wobble * (1 + world.glitch * 0.8),
      ctx.currentTime, 0.15
    );
  }

  /** @param {boolean} value */
  function setMuted(value) {
    muted = value;
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(muted ? 0.0001 : 0.85, ctx.currentTime, 0.25);
  }

  return {
    start,
    setMood,
    setMuted,
    hit,
    update,
    isRunning: () => running,
    isMuted: () => muted,
    /** Exposed for metering and debugging; nothing in the app uses these. */
    getContext: () => ctx,
    getMaster: () => master,
    toggleMute() { setMuted(!muted); return muted; },
    dispose() {
      running = false;
      if (schedulerTimer) clearInterval(schedulerTimer);
      if (ctx) ctx.close();
    }
  };
}
