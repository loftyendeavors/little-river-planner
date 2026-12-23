# Walk: one photo, one big slider (round 8, Dec 23, 2026)

**A proposal. Not kept yet: do not build from it.**

## His words, Dec 23, in order
- 9:56 am, on the built round 7: "I actually dont like this walk style with the three pictures, I think a more glove hand friendly slide or swap mechanic would be better. I do think we regressed in this polish version"
- 10:16 am, on the first slide drawing: "the one large photo and multiple buttons underneath that show that state are fine for. just display it more elegantly for clusmy handed quick phone walk. but make it look beautiful". 10:17: "the slider was almost great, just too small and jumpy"
- 10:19: "the stem sketch is clumsy". 10:28: "just a MM entry for stems thats entered by voice, also make qualititive description (spindly, thin, etc.) correspond with MM readings"
- 10:31: "the "I see this" is clumsy"

## The page
- The photo runs edge to edge, 514 px high at 390 x 844 (426 in the first slide drawing). Below it: the question, the answer in large type, one bar, Back and Next.
- **The bar is the buttons and the slider in one,** 84 px high (76 on a short phone). Press a word, or slide the handle or the photo. A finger that lands moves nothing; the handle goes on from where it is. A state changes only past 58% of the way, so a shaky thumb doesn't flicker it. Nothing changes place.
- **Signs:** the same bar with three words. A press marks it and shows its photo; a second press takes it off. Sliding the photo only looks.
- **Midday:** large is 1 pm, small is 7 pm. No answer until he presses or slides.

## The stem
- One page for the three plants. It listens as it opens: "twelve", or all three at once. "Scratch that" takes the last one off. A press on a box types it instead. The middle of the three is the reading, as now.
- **Words and millimeters are one scale:** Spindly under 8, Lean 8 to under 10, Balanced 10 to 12, Lush over 12 to under 15, Bullish 15 and up. 8, 10 and 12 are the crop guide's and the engine's (`G.crops.tomato.plant.stem`, `STEM_LEAN_MM`); **15 is ours.** The plant strip was modeled at 6.9, 8.9, 11.0, 13.1 and 15.2 mm, so the pictures already agree.
- **For the build (T3, `js/farmcore.js`):** after two readings of a variety the engine compares it with that variety's own normal (`readPlant`), so its word can differ from this scale. One of them has to give.
- **For the build:** listening goes through Scout's ear (#1210, #1216), not the browser's own, which this drawing uses. Full-size tomatoes only: no figure for cherries, cucumbers or peppers.

## Files
`look.webp` (13 frames) and `wilt.webp` (17 frames), 900 px each, rendered by `render.py` with `turgor.py` and `kit.py` in `docs/design/water-and-steering/source/round23/`. The sign photos are the 448 px ones enlarged; the build should have larger ones. `build.py` makes the one-file page from `src.html`; `shot.py` and `mic.py` press, slide and talk through it. Paths are the design chat's own.

Not checked: a real iPhone, Safari, a real voice, fans running, gloves, sun.
