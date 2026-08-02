# Enter The Matrix (using Three.js)

<p>
  <a href="https://zephyrsai.github.io/enter-the-matrix/">
    <img src="https://img.shields.io/badge/▶_Live_Demo-00FF66?style=for-the-badge&labelColor=003311&color=00FF66" alt="Live Demo" />
  </a>
  &nbsp;
  <a href="https://zephyrsai.github.io/enter-the-matrix/3d-navigation-only/">
    <img src="https://img.shields.io/badge/3D_with_Navigation-22272e?style=for-the-badge&labelColor=1b1f23&color=adbac7" alt="3D with Navigation" />
  </a>
  &nbsp;
  <a href="https://zephyrsai.github.io/enter-the-matrix/3d/">
    <img src="https://img.shields.io/badge/3D_Parallax_Rain-22272e?style=for-the-badge&labelColor=1b1f23&color=adbac7" alt="3D Parallax Rain" />
  </a>
  &nbsp;
  <a href="https://zephyrsai.github.io/enter-the-matrix/2d/">
    <img src="https://img.shields.io/badge/2D_Rain-22272e?style=for-the-badge&labelColor=1b1f23&color=adbac7" alt="2D Rain" />
  </a>
  &nbsp;
  <a href="https://anshulsharma.org/posts/matrix-rain/">
    <img src="https://img.shields.io/badge/Devlog-22272e?style=for-the-badge&labelColor=1b1f23&color=adbac7" alt="Devlog" />
  </a>
</p>

> Built on [anshs/matrix-rain](https://github.com/anshs/matrix-rain) by
> [Anshul](https://anshulsharma.org/). Milestones 1 to 4 (the 2D rain, the
> InstancedMesh 3D rain, the FPS camera and the image-encoded rain) are his
> work. Milestone 5, everything under `src/fx`, `src/world`, `src/audio`,
> `src/ui` and `src/core`, and milestone 6 (the procedural sector world) are this
> repo's additions.

![There is no Spoon](public/matrix-rain-cover.webp)

> "What is real? How do you define real?" — Morpheus, The Matrix

An "almost" faithful reproduction of the iconic Matrix code rain, built with
vanilla JS and Three.js — and then extended into a place you can be inside.

You wake up to a trace program and four typed lines. You take a pill. The screen
blows out and you are flying through the code, on a CRT that curves, hums and
occasionally drops a scanline. The ideas the film is built on are in there with
you as objects made out of the rain itself: a spoon that bends the code around
it, a white rabbit that runs ahead of you, a cat you see twice, two pills, an
Agent that copies itself, and a ringing hardline that is the only way out.

The original was Anshul's passion project since he was 14, and he journals the
process [on his blog](https://anshulsharma.org/posts/matrix-rain/). The devlog
entries for milestones 1 to 4 are his, in his voice; the later ones are
written the same way to keep the record continuous.

---

## Controls

| | |
|---|---|
| **Click** | take control (pointer lock) |
| **W A S D** | fly · **Space / Shift** up / down |
| **Touch** | twin thumbsticks — left moves, right looks, **▲ ▼** climb and dive |
| **Hold E** | bend the code around your gaze |
| **Hold Q** *or* right-click | bullet time |
| **Click** (in world) | strike the code — expanding shockwave |
| **1 – 8** | summon a concept |
| **V** | déjà vu · **C** the Construct |
| **`** | operator console · **H** hide HUD |
| **M** mute · **F** fullscreen · **~** stats · **G** god camera |
| **Mobile** | two fingers dilate time, long press hides the HUD, double tap for fullscreen |

Everything is also reachable from the concept rail along the bottom of the
screen, or from the console — type `help`.

## The world

Fly in any direction and you keep finding things. The world is divided into
sectors and each one derives its contents from a hash of its own coordinates, so
nothing is stored and nothing repeats on a timer:

- **It is stable.** Sector `3.0.-7` holds the same thing every time you return
  to it. Somewhere you can go back to is what makes a space a place.
- **It is unbounded.** There is no content list to exhaust.
- **It is cheap.** Nine sectors are resident at a time, the one you occupy at
  full glyph density and its neighbours at half. Cost stays flat however far you
  travel.

About a third of sectors are empty. Some hold no object at all, only a character
the rain takes on while you are inside — *dense*, *null*, or *anomalous*, where
the simulation malfunctions three times as often.

`sector` reports where you are standing; `jump 12 0 -4` takes you somewhere far.

Glitches fire on their own as you move: tears, clock hitches, the code dropping
out entirely for a moment, a single inverted frame, phantoms that are gone before
you can confirm them. `anomaly` forces one.

## The concepts, and what each one does to the world

| Concept | Effect |
|---|---|
| **The spoon** | the rain physically bends around it |
| **The white rabbit** | drifts away from you; follow it and a door appears |
| **Déjà vu** | records 2.4s of your camera path and replays it twice — you are not driving |
| **The red pill** | density up, and a residual self image is projected into the code |
| **The blue pill** | everything thins out and calms down |
| **The Agent** | the world turns red, the trace program starts, and it replicates |
| **The door** | the choice — produces the two pills |
| **The hardline** | rings, then disconnects you; the picture collapses to a scanline and the story starts again |

Let the trace program finish and the Agents will find you. There is a way out.

## Project Goals

- Stay true to the original aesthetic as much as possible, then experiment
- Highly performant across most modern desktop and mobile browsers. Target p99.
  Use the GPU where available.
- Learn vector math, especially for 3D
- It has been solved (see [rezmason](https://github.com/Rezmason/matrix)), so
  give it a new twist at the end — here, that twist is putting the *ideas* of
  the film inside the rain rather than only the rain itself

## Tech Stack

- **Three.js** (r170+) — 3D rendering, plus `examples/jsm` post-processing
- **Vite** (8+) — dev server and build
- **Vanilla JS** — no React, Vue or any framework
- **Web Audio** — the score is generated in code; no audio files ship
- **Canvas2D** — every concept silhouette is drawn procedurally; no art assets
- **Deployment:** static build, GitHub Pages or Cloudflare Pages

## Milestones

- [x] **Milestone 1:** CanvasTexture 2D rain on a flat plane
- [x] **Milestone 2:** InstancedMesh true 3D rain columns
- [x] **Milestone 3:** First-person WASD + mouse-look camera, and a glitch in the Matrix
- [x] **Milestone 4:** An image encoded in a dense shower of code rain
- [x] **Milestone 5:** Enter The Matrix — CRT post chain, entry sequence and the
      choice, the concepts as in-world objects, generative score, operator console
- [x] **Milestone 6:** A procedurally generated, unbounded world on a short LOD,
      ambient glitches, and twin-stick touch controls

## TODO

- Browser check: compatibility across p99 browsers
- Real-device touch testing (verified at mobile viewport sizes only)
- Give the photographic portraits the same halo treatment as the silhouettes
- Vertical sectors are one layer deep; flying far up or down is currently plain

---

## Architecture

```
src/
  main.js              orchestrator — scene, wiring, and the only animation loop
  core/world.js        the shared mutable "reality": phase, palettes, time
                       dilation, glitch energy, bend field, trace program
  fx/
    post.js            EffectComposer chain
    crt-shader.js      the CRT: curvature, scanlines, mask, aberration, grade
  rain/
    matrix-3d.js       InstancedMesh rain, bend field, runtime palettes
    glyph-atlas.js     greyscale glyph atlas + the film's brightness ramp
    image-rain.js      renders any image (or canvas) out of falling code
    characters.js      glyph sets
    trails.js          a falling column of drops
  world/
    sectors.js         the procedural world: coordinate-hashed content + LOD
    glitches.js        ambient malfunctions in the simulation
    silhouettes.js     procedurally drawn Canvas2D concept shapes
    artifacts.js       the concepts, their placement, and their effects
  audio/score.js       generative score — MIDI note numbers into Web Audio
  ui/
    enter.js           boot, trace, the four lines, the choice
    terminal.js        operator console
    hud.js             telemetry, trace program, subtitles, concept rail
  utils/
    mobile-controls.js twin analog thumbsticks for touch devices
    fps-camera.js      pointer-lock look + keyboard and analog movement
    ...                viewport, FPS, debug helpers
```

State is passed explicitly — `world` is created once in `main.js` and handed to
whoever needs it. Geometries and materials are created once and mutated; no
allocations inside `requestAnimationFrame`.

### How the look is built

The film's rain was shot on a monitor, filmed, and colour timed, so the post
chain reproduces that chain rather than trying to fake the end result:

```
RenderPass → UnrealBloomPass → OutputPass → CRTShader (renderToScreen)
```

The glyph atlas is **greyscale**; all colour lives in the fragment shader behind
three uniforms. That is what lets the entire world be re-graded at runtime —
green normally, cold cyan in bullet time, red under an Agent infection, and dark
code on white inside the Construct (where the material also switches from
additive to alpha blending, since additive erases itself against white).

Two hard-won details are written up in
[`devlog/devlog_milestone_5.md`](devlog/devlog_milestone_5.md): why three's
`AfterimagePass` had to be removed, and why the bloom *threshold* matters far
more than its strength.

### The score

`src/audio/score.js` ships no audio. A 25 ms lookahead scheduler drives MIDI
note numbers into Web Audio voices — detuned saw pad, plucked square arp, sine
sub bass, two-operator FM bells, filtered noise — through a convolver whose
impulse response is generated at runtime from decaying noise. A natural minor
i–VI–iv–V that never resolves, with a Phrygian ♭2 leaned on for unease. Seven
moods, cross-faded from world state: bullet time drops the tempo to 42 BPM and
detunes everything down; an infection pushes the mix through a waveshaper and
raises the chance of a tritone stab.

Press **M**, or type `mute`, if you would rather have silence.

## Live tuning

`window.__matrix` exposes `{ world, post, renderer, scene, camera, score }`, so
the look can be dialled in from the console without a reload:

```js
__matrix.post.crt.uCurvature.value = 0.14   // full fishbowl
__matrix.post.bloom.threshold = 0.4         // more of the tail blooms
__matrix.world.targetDensity = 1.8          // wall of code
__matrix.sectors.label()                    // where am I
__matrix.glitches.fire('dropout')           // make the code stop existing
```

Append `?touch=1` to the URL to force the thumbsticks on for layout checking
from a desktop browser.

## Credits

Inspiration and a great deal of learning from the OG "Architect",
[rezmason](https://github.com/Rezmason/matrix) — the most complete bible on the
Matrix digital code rain.
