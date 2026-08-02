# AGENTS.md — Matrix Rain (Three.js)

## Project Goal
A progressive 3D Matrix code rain built with vanilla JS + Three.js, extended
into an interactive world: a period-correct CRT image, an entry sequence ending
in the red/blue pill choice, and the ideas of the film manifested as objects
made out of the rain itself.
Learning project — code must be readable and educational, not just functional.

## Tech Stack
- Three.js r170+ (ES module via import map or npm), incl. examples/jsm post-processing
- Vite 8+ for dev/build
- Vanilla JS only — no React, Vue, or other frameworks
- Web Audio for the score; Canvas2D for concept silhouettes. No audio or art
  assets ship — both are generated in code.
- Target: modern browsers (Chrome/Firefox/Safari latest)
- Deploy: GitHub Pages or Cloudflare Pages (static build)

## Milestones (do not skip ahead)
1. CanvasTexture 2D rain on a flat plane
2. InstancedMesh true 3D rain columns
3. First-person WASD + mouse-look camera
4. Display an image encoded in a dense shower of code rain
5. Enter The Matrix — CRT post chain, entry sequence + the choice, the concepts
   as in-world objects, generative score, operator console
6. A procedurally generated unbounded world on a short LOD, ambient glitches,
   twin-stick touch controls

## Architecture Rules
- Each milestone lives in its own module under src/ unless if it doesn't makes logical sense to do so
- No global variables — pass state explicitly. Shared mutable state lives in the
  `world` object (`src/core/world.js`), created once in main.js and handed to
  whoever needs it. `window.__matrix` is a read-only debug handle, not an API.
- Animation loop lives ONLY in main.js
- Geometry and materials are created ONCE, mutated each frame
- Never use `new THREE.Vector3()` inside requestAnimationFrame
- Colour identity belongs in shader uniforms, never baked into the glyph atlas —
  the whole world must stay re-gradeable at runtime
- Nothing may lift the black floor. The Matrix is mostly black; any effect that
  raises it (see the AfterimagePass note in devlog/devlog_milestone_5.md) is a
  bug, not a style choice.
- World content is derived from coordinates, never stored. A sector must render
  identically on every visit, and cost must not grow with distance travelled.
- Prefer verifying pure logic (world generation, distributions) in Node over
  eyeballing screenshots. See devlog/devlog_milestone_6.md.

## Current Milestone
Milestone 1: CanvasTexture 2D rain on a flat plane — COMPLETED
Milestone 2: InstancedMesh true 3D rain columns — COMPLETED
Milestone 3: First-person WASD + mouse-look camera — COMPLETED
Milestone 4: Display an image encoded in a dense shower of code rain — COMPLETED
Milestone 5: Enter The Matrix — COMPLETED
Milestone 6: Procedural sector world, glitches, touch controls — COMPLETED

## Code Style
- ES Modules (import/export), no CommonJS
- JSDoc comments on every exported function
- Prefer typed arrays (Float32Array, Uint8Array) for bulk data
- No external dependencies beyond Three.js

# DO
- Use rules from .antigravity/rules folder. Prompt if new requirement is not compatible with a rule. I can change the rule if needed.
- Follow the guidelines of devlog and documentation from core.md

## Do NOT
- Install extra npm packages without asking
- Use React, jQuery, or any DOM framework
- Write code that only works with a bundler (keep it ESM-importable)
- Generate placeholder/TODO code — implement or leave out