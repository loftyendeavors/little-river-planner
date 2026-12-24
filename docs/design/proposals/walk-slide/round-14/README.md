# The farm walk, round 14 (Dec 23 and 24, 2026)

Rounds 12 and 13 stand ("the walk is nice"). Two pieces were turned down and are drawn new here. Waiting for his word.

| His words | Drawn |
|---|---|
| "stem size looks like unfinish work, simplify" (10:31 pm); earlier: a way to pick the size "with a picture of each size for when he has no calipers" | One wheel of stems, 6 to 16 mm, at true size |
| "lean and lower new illustration. also this a grower guided tasks asked about and entered when done, no nudge ... once you see the rhythm of the activity done by the grower you should learn that and feed into prediction engine" (10:37 pm) | A rendered row that is let down when he says Yes; one question; no date, never late |

| File | |
|---|---|
| `walk-r14-1-stem.webp`, `walk-r14-2-lower.webp` | The boards |
| `mk14.py`, `wheel.js`, `lower.js`, `round14.css` | Make `src.html` from round 13's |
| `build.py out.html` | The one-file page. `test.py out.html [0124]` presses through it, `feel.py` measures the wheel, `shots.py`, `hero.py`, `boards.py` make the boards |
| `stem3d.py`, then `bake.py stems-raw` | The stems. Each is measured on its own outline below the leaf joint |
| `row3d.py`, then `bakerow.py PARTS` | The row's parts: three vine tops, hook, bend, lying vine. Leaves come from `round23/tex.py` |
| `tried/flat.js` | The flat drawing, tried and not used |

## The wheel
- Follows the finger exactly (measured: 0 px off). Let go: the landing size is worked out at once, then one movement at the speed it had, no overshoot. A press on a stem brings it to the middle.
- Nothing is saved until he slides or presses: the key says "Skip the stems". On plants 2 and 3 it says "Same, 12 mm".
- Pressing the number, or "Got calipers? Press here.", types or says a reading. 11.4 stays 11.4.
- The bank card once per phone: pull the green edge, or press beside it for half a pixel. Skip uses a usual phone's millimeter, 6.04 px.
- Neighbors are paler and softer, never smaller. The key's words and the size words are the engine's: under 8 counts toward leaf, over 12 toward fruit, only when the plants' look agrees.
- Left out against the plan: the "6 in. below the tip" mark in the picture before; the words stand on the wheel itself.

## Lean and lower
- **How the job is done:** lowered before the head passes the wire, the hook moved along away from the root, the bare vine ends in an L lying above the floor, the bed's other row goes the other way ([Alabama](https://www.aces.edu/blog/topics/crop-production/greenhouse-tomato-production/)); about 1 ft and one plant ([Johnny's](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw063ce7d1/assets/information/tomatoes-greenhouse-pruning-string-trellis-instructions.pdf)); vines kept off the ground and out of the paths ([Bootstrap Farmer](https://www.bootstrapfarmer.com/blogs/how-to-guides/using-the-lower-and-lean-method-for-indeterminate-tomatoes-in-a-hoop-house)).
- **Three ways tried:** a rendered row seen at an angle (the wire slopes, so "level" is lost), a flat drawing (an icon, not a plant), a rendered row from the side whose vines each move. The last is used.
- Presses: No is one. Yes and Save is two, for every row at the last amount. Other rows or feet: one or two more.
- Cucumbers get the same question with the walk's own cucumber picture: whether he leans or coils them is not known.
- **The rhythm:** per house and crop, the median of the gaps, shown from the 4th entry as "expected". Nothing before that. Never late, never a job on the list. 4 is our proposal.
- **For the build (T3):** a record of date, house, rows and inches, and the prediction. The walk can only give the day it was asked, so the gaps come in weeks; an entry on the day itself, outside the walk, is not drawn.

## Looked at from outside
| Example | Taken | Where |
|---|---|---|
| [Detent](https://tympanus.net/codrops/discover/detent/) | The landing is planned at the moment of letting go; time, not frames | The wheel's coast |
| [Kinetic Input](https://cdn.jsdelivr.net/npm/@tensil/kinetic-input@0.0.6/README.md), read only | A cap on the throw's speed | The same |
| The phone's own date wheel, from memory | One value sharp, neighbors pale, soft stop | The wheel |
| His garden set-up film | Tan ground, white edge, pale bed, white pills | The row |

Fewer than the six the brief asks for: the search gave mostly code libraries.

## Real, made up, not checked
Real: beds, crops, two rows a bed. Made up: dates, readings, "West" and "East", the 9 days. The row is not to scale: leaves near life size on a 66 in. wire, stems thickened, 18 in. and 2 ft shown shorter than they are. Not checked: a real phone, a real card, a real stem beside it, speech.

## Switched off
| Off | Goes | Closes up |
|---|---|---|
| Stems | Card, wheel, the three | Cherry follows Signs |
| Lowering | The question, its rows, "expected" | The next question follows |

## Checked
`test.py` at 390x844, the same with reduced motion, 390x664, 360x780, 360x640: every page of both houses, forward and back, no script error, nothing pressed under 48 px, no cut words.

## Open questions for him
1. Which way does each row lean, and how high is the wire?
2. Are the cucumbers leaned, or coiled at the bag?
3. Will he measure ten stems by the phone and by calipers before it is built?

## Still open from round 13
Outside's rows open a photo and a spot; one press to silence Scout on the walk. The walk's older bed pages (dark green and brown) do not have the Map's new bed look yet.
