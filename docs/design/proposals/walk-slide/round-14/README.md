# The farm walk, round 14. Start here (parked Dec 23, 2026, about 10:45 pm)

Rounds 12 and 13 stand ("the walk is nice"), except the two pieces below. Neither is drawn yet. Then: his "keep it", then build issues.

## 1. Lean and lower: a new illustration, and a different question (do this first)
His words, 10:37 pm: "lean and lower new illustration. also this a grower guided tasks asked about and entered when done, no nudge since you have no knowledge of vine height, although once you see the rhythm of the activity done by the grower you should learn that and feed into prediction engine".

- **A new illustration from scratch.** Round 13's is not the start. Facts and sources that still hold: `../round-13/README.md`. `stem3d.py` here and `kit.py` (`docs/design/water-and-steering/source/round23/`) render plants if a picture is wanted.
- **Goes:** "At the wire", "Room left", "Close", and putting the job on the list. In `../round-13/mk13.py`: `wire()`, pages `wire` and `wireB`, `S.wire` in `jobsA()`, "Lower the tomatoes" in `JOB`. `bedArt()` and `lower()` go with the old picture.
- **The walk asks "Lowered this week?"** Yes records date, rows and feet. No moves on. Round 13's rows page (all rows at 1 ft, press off what was not done) can take the entry.
- **No reminder and no suggested date.** The planner does not know the vine's height.
- **The rhythm is learned,** per house and crop, and feeds the prediction of coming work. Shown as "expected", never as late.
- **How many entries** (my proposal, not his word): 4 lowerings, so 3 gaps, by their median. `walkBudget` in `js/farmcore.js` also starts to trust his own times at three. Before that it shows nothing.
- For the build: a new saved record and a prediction, both T3.

## 2. Stem size: one wheel
His words, 10:31 pm: "stem size looks like unfinish work, simplify". Redo this part only.

- **One screen, one gesture.** Stems side by side at true size, 6 to 16 mm by 1 mm (half steps only if they earn it). He slides sideways. The middle one is sharp and lit, its neighbors pale and slightly back. It settles on a size with a soft stop. A tap on a neighbor moves to it.
- Under it a big number ("12 mm") and one word (Balanced). One key, "Next plant". Three small dots for the three plants. Nothing else.
- **Pressing the number** types or says a caliper reading. No "By eye" page.
- **The stems are beautiful and believable:** one light, fine hairs, soft shadow, clean ground, a different stem at each width, never one stretched. As good as round 12's plants. Check at 390 and 360 wide, full size.
- **Once per phone, before the first use:** one screen, "Lay a bank card here"; slide its edge to meet the card; "It fits". A card is 53.98 mm on its short edge, 85.60 on its long one.
- **Goes:** coin check, wrenches, battery, dollar bill, Thinner and Thicker, lane, comparisons.
- **Where to measure** is one small mark, "6 in. below the tip", in the picture on the question before. That picture is 19 in. a side, so the mark can stand true.
- **After the third plant:** the middle reading, one line on what it means, Next.
- Deliver `walk-r14-stem.png` (at most 4 phones: card, wheel, sliding, the three together; hardly any words) and put it in `walk-r13-press-through.html`, same name.

**Found while planning, to settle in the drawing**
- An untouched wheel must not save a size. Proposal: on plant 1 the key says "Skip stems" until he slides or taps; on plants 2 and 3 it says "Same, 12 mm".
- Someone with no card must get past the card screen. Proposal: a small white "Skip".
- True size and "slightly back" pull against each other: a neighbor drawn smaller is no longer true. Proposal: paler and softer, same size.
- What the engine does with a reading (`asks` in `js/farmcore.js`): under 8 mm counts toward leaf, over 12 toward fruit, when the plant's look says the same. 8 to 12 counts for neither. The line must not promise more.
- Keep `MMPX()`, `keepMM()` and `KEY()` from `mk13.py`: a millimeter kept per phone, screen and zoom.

## Where it stands
| | |
|---|---|
| `stem3d.py` | Makes the stems. A trial at 8 and 12 mm looked right; the shoot in the leaf joint was a blunt stub and is tapered now and looks right at 11 mm |
| `stems/` | The finished ones, see the list at the end |
| The wheel, the card, the three together | Not written |
| `/home/claude/shared/out/walk-r13-*` | Round 13 as he saw it. Its stem board is turned down |

## How to run
```sh
python3 -m venv --system-site-packages v && v/bin/pip install bpy==5.1.2     # Blender as a module, numpy with it
v/bin/python stem3d.py 6,7,8 OUTDIR 380 28      # sizes, folder, px an inch, samples; about 1.5 min each on 2 cores
```
A picture is 2.6 x 4.4 in., stem in the middle, clear ground. Measure each stem's own width in its alpha below the leaf joint and scale by that, so 12 mm is 12 mm.

The page: `../round-13/mk13.py` makes `src.html` from round 12's, `build.py out.html` puts the pictures in, `test.py out.html` presses through it (about 3 min; its stem lines need rewriting for the wheel), `shots.py` and `boards.py` make the boards. Work from a `mk14.py` over round 13's `src.html` in the same way.

## Open questions for him
1. How high is the wire, and which way does each row lean? Only for the picture.
2. Are the cucumbers leaned, or coiled at the bag?
3. Will he measure ten stems by the phone and by calipers before it is built? How exact it is has only been estimated, about 1 mm.

## After these two
Outside's rows open a photo and a spot; one press to silence Scout on the walk; `BRIEF.md`'s "every figure must change what he does next". Main is not merged into this branch: `docs/design/README.md` conflicts.

## Finished stems
11, 12 mm. Still to make: 6, 7, 8, 9, 10, 13, 14, 15, 16 mm.
