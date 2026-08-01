# Thread: Enter The Matrix

Running notes from the thread where I revamped the project from a code rain
into something you enter.

## What I asked for

Three things, in the order I thought of them. Make it look like the early 2000s
film rather than a web page. Make it interactive. Put the actual concepts of the
Matrix inside the world instead of only the rain. Then partway through I added
two more: make the start feel like entering the Matrix, and give it a generative
score with a Black Mirror sort of mood.

## What I changed and why

**Post chain.** New `src/fx/` with a CRT shader and an EffectComposer chain.
The reasoning was that the film look is a pipeline (monitor, film, telecine,
grade) so I should build a pipeline, not a filter.

**Greyscale atlas.** Moved colour out of `glyph-atlas.js` and into shader
uniforms. This was the pivot the whole milestone turned on. Once the atlas has
no opinion about colour, the world can change identity at runtime.

**New `core/world.js`.** One mutable state object holding phase, palette, time
scale, glitch energy, the bend field and the trace program, with everything
eased rather than switched. Passing it explicitly keeps the no-globals rule.

**Bend field.** A world space displacement in the rain vertex shader. This is
the "there is no spoon" mechanic and it turned out to be the cheapest big idea
in the build, since those instances are already being transformed.

**`world/` folder.** Procedural Canvas2D silhouettes plus an artifact manager.
Proximity fires a concept's effect. No art assets ship.

**`audio/score.js`.** Generative Web Audio. No files ship there either.

**`ui/` folder.** Entry sequence, operator console, HUD.

## Outcomes

Everything works and it runs at 120fps. The entry sequence into the pill choice
into the whiteout is the part I am happiest with, because it makes the rain feel
like somewhere you went rather than something you loaded.

## What I learned

- Bloom threshold is the control that matters, not strength.
- three's AfterimagePass uses max() and will destroy a dark scene.
- Additive blending cannot survive a light background, which is why the
  Construct needed a blending swap and an alpha gamma lift.
- Replaying a recorded camera path is a much stronger deja vu than any visual
  glitch, because taking the controls away is the actual unsettling part.
- A fully dense sixteenth note arpeggio sounds like a video game. Leaving holes
  in it is what makes it sound like a score.

## Still open

- Real device mobile testing, only viewport sizes so far.
- The photo portraits could use the same halo trick as the silhouettes.
- Some functions in `main.js` are past the 30 line rule and want splitting.
