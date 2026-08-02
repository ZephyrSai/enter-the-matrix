# Milestone 6: A world, not a backdrop

Milestone 5 put the ideas of the film inside the rain, but they arrived on a
timer. Fly for a minute in any direction and you got the same thing you would
have got standing still, which meant flying was not really going anywhere. This
milestone fixes that.

## Sectors

I split the world into a grid of cells, 150 by 220 by 150 units, and made each
cell decide its own contents from a hash of its own coordinates. No storage, no
level data. Sector 3.0.-7 holds the same thing every time I go back to it, and
there is no end to the grid, so I can keep flying and keep finding things.

I verified the generator in Node rather than by eye, since it is a pure function
and eyes are bad at spotting bias. Two thousand coordinates gave identical
results on repeat, and over 6400 cells the distribution matched my weights. The
one I cared about was neighbours: 19.5 percent of adjacent cells share a kind
against a random baseline of about 19 percent. No banding, which is what a weak
hash would have given me.

About a third of sectors are empty, and some are just a character the rain takes
on while I am inside them. A world where every cell has a prop in it reads as a
showroom.

## LOD, and the leak it exposed

Only nine sectors are resident at once, the one I am in at full glyph density
and its neighbours at half. Changing detail is a single uniform write, since
glyph grid size is the only thing that scales with cost.

Building this made me find something I should have caught earlier: every
artifact was constructing its own glyph atlas, a whole offscreen canvas and GPU
texture each. One shared atlas now, which is what made continuous spawning
affordable.

Then I measured travel and found artifacts climbing 6, 12, 17, 24, 29 and never
coming down. Released ones were waiting on a fade that never got a chance to
finish. Bounding the dissolve fixed it: flying through nine sectors now holds
between five and nine live, and settles back to five. Flat cost however far I go.

## Glitches

Eight of them, firing every ten seconds or so, all short. Tears, clock hitches,
the code dropping out entirely for a moment, a single inverted frame, phantoms
gone before I can confirm them. Anomalous sectors run them three times as often.
None of them needed new rendering code; they push on knobs the world object
already had.

## Touch

Two thumbsticks, always visible, kept faint. The old mobile path summoned a
stick wherever you pressed and then rounded the result to WASD booleans, so it
was invisible until touched and all or nothing once it was. Analog values go
straight to the camera now.

The first layout I shipped was unreadable. Every panel and chip stacked on top of
each other above the sticks. Both readouts moved to the top, the concept list
became one scrolling row, and the panels went nearly opaque, because at that size
the rain runs straight through the text.
