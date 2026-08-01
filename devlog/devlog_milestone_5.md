# Milestone 5: Enter The Matrix

Milestones 1 to 4 gave me a code rain I could fly through. This one was about
making it a place instead of a screensaver: the right picture, a proper way in,
and the ideas of the film actually living inside the world.

## The picture

My rain was accurate but it still looked like green text on a web page. I
realized the film's look is not one effect, it is a chain: shot on a monitor,
filmed, telecined, colour timed. So I built the chain. RenderPass, then bloom,
then output, then a CRT shader doing curvature, scanlines, shadow mask,
chromatic aberration, phosphor bleed, rolling sync bar, grain and a green grade.

Two things cost me real time. I had three's AfterimagePass in there for
persistence and it quietly turned my blacks into grey soup, because its shader
uses max() rather than a blend. Ripping it out fixed everything. Then I learned
that bloom threshold matters far more than bloom strength. At 0.18 every glyph
in the tail glows and the frame fogs over. At 0.62 only the drop heads glow,
which is what the film actually does.

Lesson I want to remember: the Matrix is mostly black. Anything that lifts the
black floor is a bug, not a style.

## Colour left the texture

I used to bake green into the glyph atlas. Now the atlas is greyscale and all
colour comes from three shader uniforms. That one change unlocked the rest of
the milestone, because I can re-grade the entire world at runtime. Green
normally, cold cyan in bullet time, red when an Agent finds me, and dark code on
white inside the Construct. The Construct needed the material to swap from
additive to alpha blending, since additive blending against white erases itself.

## The concepts as objects

My image rain already knew how to draw any image out of falling glyphs. I
pointed it at silhouettes I draw procedurally with Canvas2D instead of at
photos, so the spoon in this world is genuinely made of code. Fly close to one
and it does something to the world. The spoon bends the rain. The cat records
2.4 seconds of my camera path and replays it twice while I cannot steer, which
is a far better deja vu than any shader wobble. The Agent turns everything red
and copies itself.

Adding a blurred halo pass to each silhouette was the fix that made them
readable. A thin shape simply does not own enough glyph cells to survive against
a screen already full of falling green.

## The score

No audio files. MIDI note numbers through a lookahead scheduler into Web Audio
voices, with a reverb impulse response generated from decaying noise. A minor
progression that never resolves. Bullet time halves the tempo and detunes it.

Performance held at 120fps, roughly 12k live instances, one draw call. I did not
expect the post chain to be free, but it more or less was.
