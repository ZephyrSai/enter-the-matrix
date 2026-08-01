/**
 * crt-shader.js
 *
 * The look of the 1999 film was not "green text on black". It was green text
 * on black, shot off a curved CRT, telecined to film, and then colour-timed
 * until the shadows went green too. This pass reproduces that chain:
 *
 *   barrel distortion -> aperture-grille scanlines -> shadow mask ->
 *   chromatic aberration -> analog noise -> rolling sync bar -> vignette ->
 *   green colour timing -> bezel glow
 *
 * Everything is uniform-driven so the same pass can render the normal Matrix
 * (green), an Agent infection (red), bullet time (cold blue) or the Construct
 * (inverted white void).
 */

export const CRTShader = {
  name: 'CRTShader',

  uniforms: {
    tDiffuse:      { value: null },
    uTime:         { value: 0 },
    uResolution:   { value: [1920, 1080] },

    uCurvature:    { value: 0.06 },   // CRT glass bulge
    uScanIntensity:{ value: 0.30 },   // aperture grille darkness
    uScanCount:    { value: 900.0 },  // scanline density
    uMaskIntensity:{ value: 0.18 },   // RGB shadow-mask strength
    uAberration:   { value: 0.0016 }, // chromatic fringing at the edges
    uNoise:        { value: 0.045 },  // analog grain
    uVignette:     { value: 0.95 },
    uRoll:         { value: 0.028 },  // vertical sync bar brightness
    uCrush:        { value: 0.055 },  // how hard the blacks are crushed
    uContrast:     { value: 1.22 },

    uGlitch:       { value: 0.0 },    // 0..1 block tear + RGB split
    uFlash:        { value: 0.0 },    // 0..1 white blowout
    uInvert:       { value: 0.0 },    // 0..1 Construct whiteout
    uTint:         { value: [0.82, 1.06, 0.86] }, // colour timing multiplier
    uDesaturate:   { value: 0.0 },
    uExposure:     { value: 1.06 },
    uBleed:        { value: 0.5 }     // horizontal phosphor smear
  },

  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2  uResolution;

    uniform float uCurvature;
    uniform float uScanIntensity;
    uniform float uScanCount;
    uniform float uMaskIntensity;
    uniform float uAberration;
    uniform float uNoise;
    uniform float uVignette;
    uniform float uRoll;

    uniform float uGlitch;
    uniform float uFlash;
    uniform float uInvert;
    uniform vec3  uTint;
    uniform float uDesaturate;
    uniform float uExposure;
    uniform float uBleed;
    uniform float uCrush;
    uniform float uContrast;

    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453123);
    }

    // Bulge the image as if it were painted on the inside of a picture tube.
    vec2 curve(vec2 uv) {
      uv = uv * 2.0 - 1.0;
      vec2 offset = abs(uv.yx) / vec2(6.0, 4.0);
      uv += uv * offset * offset * uCurvature * 6.0;
      return uv * 0.5 + 0.5;
    }

    void main() {
      vec2 uv = curve(vUv);

      // ---- horizontal block tear (analog dropout) -------------------------
      if (uGlitch > 0.001) {
        float band = floor(uv.y * 28.0);
        float seed = hash(vec2(band, floor(uTime * 14.0)));
        if (seed > 1.0 - uGlitch * 0.55) {
          uv.x += (hash(vec2(band, floor(uTime * 21.0))) - 0.5) * uGlitch * 0.22;
        }
        // whole-frame jitter
        uv.y += (hash(vec2(floor(uTime * 30.0), 3.0)) - 0.5) * uGlitch * 0.015;
      }

      // Off-screen area is the black plastic surrounding the tube.
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }

      // ---- chromatic aberration, stronger toward the glass edges ----------
      vec2 fromCenter = uv - 0.5;
      float edge = dot(fromCenter, fromCenter) * 2.0;
      float ab = uAberration * (0.35 + edge * 2.2) + uGlitch * 0.012;

      vec3 col;
      col.r = texture2D(tDiffuse, uv + fromCenter * ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - fromCenter * ab).b;

      // ---- horizontal phosphor bleed --------------------------------------
      // A weighted average, not a max: the beam smears energy sideways, it
      // does not manufacture any.
      if (uBleed > 0.001) {
        vec2 px = vec2(1.0 / uResolution.x, 0.0);
        vec3 smear = (texture2D(tDiffuse, uv - px * 2.0).rgb * 0.18
                    + texture2D(tDiffuse, uv - px).rgb * 0.30
                    + col * 0.34
                    + texture2D(tDiffuse, uv + px).rgb * 0.18);
        col = mix(col, smear, uBleed * 0.5);
      }

      // ---- crush the blacks -----------------------------------------------
      // Everything above happens before the grade so the lift below never has
      // a milky floor to work against. This is the single most important line
      // for the film look: the Matrix is mostly black.
      col = max(col - uCrush, 0.0) / max(0.001, 1.0 - uCrush);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.4);

      // ---- aperture grille + shadow mask ----------------------------------
      float scan = sin(uv.y * uScanCount * 3.14159) * 0.5 + 0.5;
      col *= 1.0 - uScanIntensity * scan;

      float maskIndex = mod(gl_FragCoord.x, 3.0);
      vec3 mask = vec3(1.0 - uMaskIntensity);
      if (maskIndex < 1.0)      mask.r = 1.0 + uMaskIntensity;
      else if (maskIndex < 2.0) mask.g = 1.0 + uMaskIntensity;
      else                      mask.b = 1.0 + uMaskIntensity;
      col *= mask;

      // ---- rolling vertical sync bar --------------------------------------
      float roll = fract(uv.y + uTime * 0.11);
      col += uRoll * smoothstep(0.985, 1.0, roll) * vec3(0.55, 1.0, 0.65);

      // ---- analog grain ----------------------------------------------------
      float grain = hash(uv * uResolution + fract(uTime) * 137.0);
      col += (grain - 0.5) * uNoise;

      // ---- colour timing ---------------------------------------------------
      col *= uExposure;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma), uDesaturate);
      col *= uTint;

      // A whisper of green in the shadows — present enough to read as a colour
      // timing, faint enough that the frame still looks black.
      col += vec3(0.0, 0.010, 0.004) * (1.0 - luma) * (1.0 - luma);

      // ---- vignette --------------------------------------------------------
      float vig = 1.0 - dot(fromCenter, fromCenter) * uVignette * 1.6;
      col *= clamp(vig, 0.0, 1.0);

      // ---- Construct whiteout / flash --------------------------------------
      col = mix(col, vec3(1.0) - col, uInvert);
      col = mix(col, vec3(1.0), uFlash);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};
