# Walk: in the house (round 8, third pass, Dec 23, 2026)

**He likes this look very much; it gets a round of refinement (round 9) before "keep it". Do not build from it yet.** `what-changed.png` is the board with the changes marked, the form he wants from now on.

## His words, Dec 23, in order
- 9:56 am, on the built round 7: "I actually dont like this walk style with the three pictures, I think a more glove hand friendly slide or swap mechanic would be better. I do think we regressed in this polish version"
- 10:16 am, on the first slide drawing: "the one large photo and multiple buttons underneath that show that state are fine for. just display it more elegantly for clusmy handed quick phone walk. but make it look beautiful". 10:17: "the slider was almost great, just too small and jumpy"
- 10:19: "the stem sketch is clumsy". 10:28: "just a MM entry for stems thats entered by voice, also make qualititive description (spindly, thin, etc.) correspond with MM readings"
- 10:31: "the "I see this" is clumsy"
- 10:38, on the second pass: "this is a better direction but needs to be made more attractive"
- 10:53, on the third: "I like this look very much, it just needs refinement"

## The page
- The plant stands in a soft-focus greenhouse aisle (`room.webp`), edge to edge. The photo fades into the controls: no sheet, no slab.
- One centered column: the question, the answer at 46 px, one line of what it looks like, the bar, one key. Back and Close are 52 px glass circles at the top; House A and the five parts are one small capsule between them.
- **The bar is the buttons and the slider in one,** 88 px high (74 on a short phone). Its color is the scale: straw to deep green for lean to bullish, green to clay for firm to limp. The handle is plain white. Press a word, or slide the handle or the photo; the large answer glides with the thumb. A finger that lands moves nothing. A state changes only past 58% of the way. Nothing changes place.
- Off `DESIGN.md` on purpose, to settle on "keep it": type at 46 and 34 px, glass, full-round corners, a color scale in a control.
- **Signs:** the same bar with three words. A press marks it and shows its photo; a second press takes it off. Sliding the photo only looks.
- **Midday:** the whole photo is 1 pm; the round one, in evening light, is 7 pm. No answer until he presses or slides.

## The stem
- One page for the three plants, over a photo of a stem with no marks on it. The microphone is beside the key. It listens as it opens: "twelve", or all three at once. "Scratch that" takes the last one off. A press on a box types it instead. The middle of the three is the reading, as now.
- **Words and millimeters are one scale:** Spindly under 8, Lean 8 to under 10, Balanced 10 to 12, Lush over 12 to under 15, Bullish 15 and up. 8, 10 and 12 are the crop guide's and the engine's (`G.crops.tomato.plant.stem`, `STEM_LEAN_MM`); **15 is ours.** The plant strip was modeled at 6.9, 8.9, 11.0, 13.1 and 15.2 mm, so the pictures already agree.
- **For the build (T3, `js/farmcore.js`):** after two readings of a variety the engine compares it with that variety's own normal (`readPlant`), so its word can differ from this scale. One of them has to give.
- **For the build:** listening goes through Scout's ear (#1210, #1216), not the browser's own, which this drawing uses. Full-size tomatoes only: no figure for cherries, cucumbers or peppers.

## Files
`room.webp` and `dusk.webp` come from `room.py`, `stem.webp` from `stems.py`. `look.webp` (13 frames) and `wilt.webp` (17 frames), 900 px each, rendered by `render.py` with `turgor.py` and `kit.py` in `docs/design/water-and-steering/source/round23/`. The sign photos are the 448 px ones enlarged; the build should have larger ones. `build.py` makes the one-file page from `src.html`; `shot.py` and `mic.py` press, slide and talk through it. Paths are the design chat's own.

Not checked: a real iPhone, Safari, a real voice, fans running, gloves, sun.

## Round 9: refine, not redraw
Keep: the greenhouse photo, the fade, one centered column, the colored bar with a white handle, one key, the spoken stem. Claude's list, not his, weakest first:
1. **The five words on the bar are 13 px,** the smallest thing on the page and the one a gloved hand aims at. "Balanced" nearly touches its neighbors. Try larger words, or only the ends and the chosen one named.
2. **Glare.** The question, the line under the answer and the bar's words are soft on soft. Check contrast in figures and against a washed-out photo.
3. **The three sign photos** are 448 px and look soft. Make larger ones; the stem close-up is a little too striped.
4. **The other crops:** cherry, cucumber and pepper have plant strips (`pictures/look-*.webp`, 560 px a frame) but have not been seen in this setting. House B has never been drawn in it. No stem sizes exist for them.
5. **The rest of the walk in this look,** so it is one thing from the first page to the last: the first page with the two houses, leaks and where, Anything new?, last Monday's problems, what got done, this week's move, the week's list, the lab result.
6. **How it moves:** from page to page, the bar's first appearance on Midday (nothing chosen), the big word gliding, reduced motion.
7. **Weight:** four pictures here are 2.9 MB; the app must open them with no signal.
