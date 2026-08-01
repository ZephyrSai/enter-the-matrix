/**
 * silhouettes.js
 *
 * Procedurally drawn shapes for the concept artifacts that float inside the
 * Matrix. Each returns a canvas that `image-rain.js` re-renders entirely out of
 * falling glyphs, so a spoon in this world is literally made of code — which is
 * rather the point.
 *
 * No external art assets: everything here is Canvas2D paths, which also keeps
 * the build free of binary dependencies.
 */

const SIZE = 384;

/**
 * @param {(ctx: CanvasRenderingContext2D, s: number) => void} draw
 * @param {string} fill
 * @returns {HTMLCanvasElement}
 */
function makeCanvas(draw, fill = '#c8ffd4') {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Two passes. The first is a heavily blurred halo, which widens the shape's
  // coverage so more glyph cells belong to it — without that, a thin silhouette
  // disappears into a screen that is already full of falling green. The second
  // is the crisp shape on top.
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.shadowColor = fill;
  ctx.shadowBlur = SIZE * 0.055;
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  draw(ctx, SIZE);
  draw(ctx, SIZE);
  ctx.restore();

  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  draw(ctx, SIZE);
  return canvas;
}

/** The spoon. "Do not try and bend the spoon — that's impossible." */
export function spoonCanvas() {
  return makeCanvas((ctx, s) => {
    const cx = s * 0.5;
    ctx.save();
    ctx.translate(cx, s * 0.5);
    ctx.rotate(-0.35);

    // bowl
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.24, s * 0.115, s * 0.165, 0, 0, Math.PI * 2);
    ctx.fill();

    // neck
    ctx.lineWidth = s * 0.045;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.09);
    ctx.quadraticCurveTo(s * 0.012, s * 0.02, 0, s * 0.10);
    ctx.stroke();

    // handle
    ctx.lineWidth = s * 0.062;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.08);
    ctx.quadraticCurveTo(-s * 0.02, s * 0.24, 0, s * 0.36);
    ctx.stroke();

    ctx.restore();
  });
}

/** The white rabbit. Follow it. */
export function rabbitCanvas() {
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.58);

    // body
    ctx.beginPath();
    ctx.ellipse(s * 0.02, s * 0.10, s * 0.20, s * 0.155, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // head
    ctx.beginPath();
    ctx.ellipse(-s * 0.17, -s * 0.06, s * 0.098, s * 0.085, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // ears
    ctx.save();
    ctx.translate(-s * 0.19, -s * 0.12);
    for (const [rot, len] of [[-0.45, 1.0], [-0.16, 0.92]]) {
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.13 * len, s * 0.035, s * 0.145 * len, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // legs
    ctx.beginPath();
    ctx.ellipse(-s * 0.06, s * 0.21, s * 0.075, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s * 0.12, s * 0.21, s * 0.072, s * 0.042, 0, 0, Math.PI * 2);
    ctx.fill();

    // tail
    ctx.beginPath();
    ctx.arc(s * 0.215, s * 0.04, s * 0.048, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, '#f2fff5');
}

/** The black cat. Seeing it twice is a glitch in the Matrix. */
export function catCanvas() {
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.48, s * 0.60);

    // haunches + body
    ctx.beginPath();
    ctx.moveTo(-s * 0.10, s * 0.24);
    ctx.quadraticCurveTo(-s * 0.20, s * 0.05, -s * 0.115, -s * 0.10);
    ctx.quadraticCurveTo(-s * 0.04, -s * 0.20, s * 0.035, -s * 0.10);
    ctx.quadraticCurveTo(s * 0.12, s * 0.05, s * 0.115, s * 0.24);
    ctx.closePath();
    ctx.fill();

    // head
    ctx.beginPath();
    ctx.ellipse(-s * 0.038, -s * 0.185, s * 0.088, s * 0.078, 0, 0, Math.PI * 2);
    ctx.fill();

    // ears
    ctx.beginPath();
    ctx.moveTo(-s * 0.115, -s * 0.225);
    ctx.lineTo(-s * 0.126, -s * 0.325);
    ctx.lineTo(-s * 0.038, -s * 0.245);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(s * 0.038, -s * 0.225);
    ctx.lineTo(s * 0.052, -s * 0.322);
    ctx.lineTo(-s * 0.028, -s * 0.248);
    ctx.closePath();
    ctx.fill();

    // tail, curled up behind
    ctx.lineWidth = s * 0.042;
    ctx.beginPath();
    ctx.moveTo(s * 0.10, s * 0.235);
    ctx.quadraticCurveTo(s * 0.28, s * 0.20, s * 0.235, s * 0.01);
    ctx.stroke();

    // base
    ctx.beginPath();
    ctx.ellipse(0, s * 0.245, s * 0.135, s * 0.030, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, '#bfffd0');
}

/**
 * A pill. The whole film in one prop.
 * @param {'red'|'blue'} kind
 */
export function pillCanvas(kind = 'red') {
  const fill = kind === 'red' ? '#ff4a4a' : '#4aa8ff';
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.5);
    ctx.rotate(-0.5);

    const w = s * 0.135;
    const h = s * 0.33;
    ctx.beginPath();
    ctx.moveTo(-w, -h + w);
    ctx.arc(0, -h + w, w, Math.PI, 0);
    ctx.lineTo(w, h - w);
    ctx.arc(0, h - w, w, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    // seam between the two halves
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(-w * 1.2, -s * 0.012, w * 2.4, s * 0.024);
    ctx.restore();
  }, fill);
}

/** A doorway. Every program in here is about a choice between two doors. */
export function doorCanvas() {
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.5);

    const w = s * 0.21;
    const h = s * 0.36;
    ctx.lineWidth = s * 0.05;
    ctx.strokeRect(-w, -h, w * 2, h * 2);

    // light spilling through the opening
    ctx.globalAlpha = 0.55;
    ctx.fillRect(-w * 0.62, -h * 0.82, w * 1.24, h * 1.82);
    ctx.globalAlpha = 1;

    // handle
    ctx.beginPath();
    ctx.arc(w * 0.62, s * 0.03, s * 0.022, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
}

/** The hardline: an analog handset is the only way out. */
export function phoneCanvas() {
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.5);
    ctx.rotate(-0.6);

    // earpiece + mouthpiece
    for (const y of [-s * 0.235, s * 0.235]) {
      ctx.beginPath();
      ctx.ellipse(0, y, s * 0.115, s * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // arched grip
    ctx.lineWidth = s * 0.072;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.20);
    ctx.quadraticCurveTo(s * 0.16, 0, 0, s * 0.20);
    ctx.stroke();

    // ring waves
    ctx.lineWidth = s * 0.018;
    ctx.globalAlpha = 0.7;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(-s * 0.06, 0, s * (0.20 + i * 0.062), Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
    }

    ctx.restore();
  });
}

/** The Agent. Nothing but the glasses and the earpiece. */
export function agentCanvas() {
  return makeCanvas((ctx, s) => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.5);

    // lenses
    for (const dx of [-s * 0.165, s * 0.165]) {
      ctx.beginPath();
      ctx.moveTo(dx - s * 0.14, -s * 0.05);
      ctx.quadraticCurveTo(dx, -s * 0.10, dx + s * 0.14, -s * 0.05);
      ctx.quadraticCurveTo(dx + s * 0.115, s * 0.075, dx, s * 0.062);
      ctx.quadraticCurveTo(dx - s * 0.115, s * 0.075, dx - s * 0.14, -s * 0.05);
      ctx.closePath();
      ctx.fill();
    }

    // bridge
    ctx.lineWidth = s * 0.026;
    ctx.beginPath();
    ctx.moveTo(-s * 0.028, -s * 0.052);
    ctx.quadraticCurveTo(0, -s * 0.020, s * 0.028, -s * 0.052);
    ctx.stroke();

    // temples
    ctx.lineWidth = s * 0.022;
    ctx.beginPath();
    ctx.moveTo(-s * 0.305, -s * 0.055);
    ctx.lineTo(-s * 0.40, -s * 0.012);
    ctx.moveTo(s * 0.305, -s * 0.055);
    ctx.lineTo(s * 0.40, -s * 0.012);
    ctx.stroke();

    // earpiece coil
    ctx.lineWidth = s * 0.016;
    ctx.beginPath();
    ctx.moveTo(s * 0.40, -s * 0.012);
    ctx.quadraticCurveTo(s * 0.44, s * 0.14, s * 0.36, s * 0.30);
    ctx.stroke();

    ctx.restore();
  }, '#ffd6d6');
}

/** Registry used by the artifact spawner and the terminal. */
export const SILHOUETTES = {
  spoon: spoonCanvas,
  rabbit: rabbitCanvas,
  cat: catCanvas,
  door: doorCanvas,
  phone: phoneCanvas,
  agent: agentCanvas,
  redpill: () => pillCanvas('red'),
  bluepill: () => pillCanvas('blue')
};
