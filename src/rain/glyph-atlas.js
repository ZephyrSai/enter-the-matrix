/**
 * glyph-atlas.js
 *
 * Generates an offscreen Canvas sprite atlas containing every permutation of
 * (character x trail depth).
 *
 * The atlas is deliberately rendered in GREYSCALE (white glyphs, varying alpha
 * + bloom). All colour is applied at draw time in the fragment shader, which
 * lets the whole world be re-tinted at runtime — green (Matrix), red (Smith
 * infection), cold blue (bullet time) or near-black (the Construct) — without
 * ever rebuilding the texture.
 *
 * The alpha ramp is modelled on the 1999 film's title-sequence rain rather than
 * a naive linear fade: a blown-out head, two or three near-full-bright glyphs
 * behind it, then a long low-energy phosphor decay that never quite reaches
 * zero until the very tail.
 */

/**
 * Film-accurate brightness ramp for a glyph at depth `j` in a trail of length `n`.
 * @param {number} j Depth index (0 = leading head glyph)
 * @param {number} n Total trail length
 * @returns {number} Alpha in the range 0..1
 */
export function trailRamp(j, n) {
  if (j === 0) return 1.0;                       // the head: blown out
  const t = j / (n - 1);                          // 0..1 along the tail
  if (j <= 2) return 0.92 - j * 0.06;             // hot shoulder right behind the head
  // Long phosphor decay. pow() > 1 keeps the mid-tail dim, the way film stock
  // crushes the greens, instead of the flat linear gradient of a naive fade.
  const decay = Math.pow(1.0 - t, 2.4);
  return Math.max(0.0, decay * 0.7);
}

/**
 * Glow radius for a glyph at depth `j`. Only the first few glyphs bloom;
 * the rest are flat so the tail stays crisp and readable.
 * @param {number} j Depth index
 * @param {number} n Total trail length
 * @param {number} maxBlur Maximum shadow blur in px
 * @returns {number} Blur radius in px
 */
function trailGlow(j, n, maxBlur) {
  if (j === 0) return maxBlur * 1.8;
  const t = j / (n - 1);
  if (t > 0.35) return 0;
  return maxBlur * Math.pow(1.0 - t / 0.35, 2.5);
}

/**
 * Builds the greyscale glyph atlas.
 *
 * @param {string[]|{type:'image',length:number,src:string}} charSet Glyph source
 * @param {number} cellWidth  Atlas cell width in px
 * @param {number} cellHeight Atlas cell height in px
 * @param {number} fontSize   Font size used for text charsets
 * @param {number} trailLength Number of depth rows to bake
 * @param {number} maxGlowBlur Maximum glow radius in px
 * @param {Function|null} onUpdate Called once an image charset finishes loading
 * @returns {{atlasCanvas: HTMLCanvasElement, getSourceCoords: Function}}
 */
export function createGlyphAtlas(
  charSet,
  cellWidth,
  cellHeight,
  fontSize,
  trailLength,
  maxGlowBlur,
  onUpdate = null
) {
  const canvas = document.createElement('canvas');
  const isImageMode = charSet && charSet.type === 'image';
  const charLength = charSet.length;

  // Dimensions: X axis = characters, Y axis = trail depth
  canvas.width = charLength * cellWidth;
  canvas.height = trailLength * cellHeight;
  const ctx = canvas.getContext('2d', { alpha: true });

  const drawAtlas = (baseImage = null) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let imgData = null;
    let tempCanvas = null;
    let tempCtx = null;

    if (isImageMode && baseImage) {
      tempCanvas = document.createElement('canvas');
      tempCanvas.width = canvas.width;
      tempCanvas.height = cellHeight;
      tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
      tempCtx.drawImage(
        baseImage,
        0, 0, baseImage.width, baseImage.height,
        0, 0, charLength * cellWidth, cellHeight
      );
      imgData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
    }

    if (!isImageMode) {
      ctx.font = `${fontSize}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    for (let j = 0; j < trailLength; j++) {
      const alpha = trailRamp(j, trailLength);
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = trailGlow(j, trailLength, maxGlowBlur);

      if (isImageMode && imgData) {
        const rowData = tempCtx.createImageData(tempCanvas.width, tempCanvas.height);

        for (let p = 0; p < imgData.data.length; p += 4) {
          // Source sheet is black glyphs on white: darker pixel = more glyph.
          const brightness = (imgData.data[p] + imgData.data[p + 1] + imgData.data[p + 2]) / 3;
          const coverage = Math.max(0, 1.0 - brightness / 255.0);

          if (coverage > 0.04) {
            rowData.data[p] = 255;
            rowData.data[p + 1] = 255;
            rowData.data[p + 2] = 255;
            rowData.data[p + 3] = Math.floor(alpha * 255 * coverage);
          } else {
            rowData.data[p + 3] = 0;
          }
        }

        tempCtx.putImageData(rowData, 0, 0);
        ctx.drawImage(tempCanvas, 0, j * cellHeight);
      } else if (!isImageMode) {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        for (let i = 0; i < charLength; i++) {
          const x = i * cellWidth + cellWidth / 2 + 2;
          const y = j * cellHeight + cellHeight / 2 + 2;
          ctx.fillText(charSet[i], x, y);
        }
      }
    }
  };

  if (isImageMode) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawAtlas(img);
      if (onUpdate) onUpdate();
    };
    img.src = charSet.src;
  } else {
    drawAtlas();
  }

  /**
   * Source coordinates of a specific (char, depth) cell.
   * @param {number} charIndex
   * @param {number} trailIndex
   * @returns {{sx:number, sy:number}}
   */
  const getSourceCoords = (charIndex, trailIndex) => ({
    sx: charIndex * cellWidth,
    sy: trailIndex * cellHeight
  });

  return { atlasCanvas: canvas, getSourceCoords };
}

/* ==========================================================================
   Shared atlas
   ==========================================================================

   Every code-rain surface in the project — the main InstancedMesh and each
   image-rain artifact — wants the same atlas built from the same parameters.
   Building it per instance meant a fresh offscreen canvas and a fresh GPU
   texture for every spoon, rabbit and Agent copy, which put a hard practical
   ceiling on how many concepts could exist at once.

   One atlas, one texture, shared. That ceiling is what the procedural sector
   world needs removed.
*/

/** @type {Map<string, {atlasCanvas: HTMLCanvasElement, texture: Object, listeners: Function[]}>} */
const sharedAtlases = new Map();

/**
 * Returns the shared atlas + texture for a parameter set, building it once.
 *
 * The texture is owned by this module and must never be disposed by a caller.
 *
 * @param {Object} THREE Three.js namespace (kept as a param so this module has no import cycle)
 * @param {string[]|{type:'image',length:number,src:string}} charSet
 * @param {number} cellWidth
 * @param {number} cellHeight
 * @param {number} fontSize
 * @param {number} trailLength
 * @param {number} maxGlowBlur
 * @returns {{atlasCanvas: HTMLCanvasElement, texture: Object}}
 */
export function getSharedGlyphAtlas(THREE, charSet, cellWidth, cellHeight, fontSize, trailLength, maxGlowBlur) {
  const key = [
    charSet && charSet.type === 'image' ? `img:${charSet.src}:${charSet.length}` : `txt:${charSet.length}`,
    cellWidth, cellHeight, fontSize, trailLength, maxGlowBlur
  ].join('|');

  let entry = sharedAtlases.get(key);
  if (!entry) {
    const listeners = [];
    const { atlasCanvas } = createGlyphAtlas(
      charSet, cellWidth, cellHeight, fontSize, trailLength, maxGlowBlur,
      () => { for (const fn of listeners) fn(); }
    );

    const texture = new THREE.CanvasTexture(atlasCanvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    // An image charset finishes loading asynchronously; flag the upload then.
    listeners.push(() => { texture.needsUpdate = true; });

    entry = { atlasCanvas, texture, listeners };
    sharedAtlases.set(key, entry);
  }

  return { atlasCanvas: entry.atlasCanvas, texture: entry.texture };
}
