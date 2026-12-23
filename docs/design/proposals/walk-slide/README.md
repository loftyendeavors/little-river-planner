# Walk: in the house (round 8, third pass, and round 9, Dec 23, 2026)

**He likes this look very much; round 9 below refines it and waits for his answer. Do not build from it yet.** `what-changed.png` is round 8's board with the changes marked, the form he wants from now on.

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

## Round 9: drawn, sent Dec 23, 2026, about 11:45 am. Bar settled 11:46 am; the look is held for the design direction
Everything is in `round-9/`. `what-changed.webp` is the board (29 numbered changes, before and now). The page to press is `src.html` with the pictures put in by `bake.py`; `mk.py` makes `src.html` from round 8's, so the difference can be read. **Not "keep it" yet: don't build.**

### His words during the round
- 11:31 am, on where a find is: "the bed door middle thing needs work, something more simple. maybe just allow user to click approximate location and display the actual beds"
- 11:35: "a map the resemble the main app map with division to indicate position of varieties would be most useful dont need to waste time on photorealistic renderings"

### What changed
1. **Words and light.** Bar words 17 px (were 13), narrow cut of the same typeface (`font-stretch`, already in the font file); question 18 px semibold; dark ink on lighter colors; a 2.5 px dark ring on the handle and on pressed signs, so the choice shows without color. Contrast read off the picture: question 7.4 to 14.3, bar words 4.5 to 6.5 up to 9.0 to 12.7, line under the answer 7.5 to 11.6 (`contrast.py`). With sun imitated the gain is small (about 2.7 to 3.2): size and the ring carry it there, not color.
2. **Pictures.** The five sign pictures are the 1,024 px originals out of the Figma file (`37IH7940kGHyxGSSatOaAL`, frames 3:16 to 3:20). The stem is less striped. Cherry, cucumber and pepper strips are rendered at 900 px a frame; the cucumber and pepper leaves are new. House B has its own aisle, floor and leak picture. New Figma frames: 12:2, 13:2, 13:3, 15:2, 15:3.
3. **Where is it?** The house from above in the Map's look: beds in map order (bed 1 on the right), crop colors, a division and a name for each variety. Press drops a pin, slide moves it, a press on it takes it off; several pins are allowed. It says bed, feet from the nearer door (to 5 ft) and the variety. The beds and varieties are his plan's, from phone layout round 5. Along the bed the varieties stand in the order the Map draws them, sized by their feet.
4. **The rest of the walk** is in the same look: first page, soil, last Monday's problem, Anything new?, which one, amount, what got done, did it work, the move, the list, leaks, lab result. Round 7's questions, order and rules stand.
5. **Movement.** Going on, the photo fades over 0.26 s and the words come from the right; going back, from the left. The bar and the key stay put. On a page with nothing chosen the bar wipes in from the left once. Reduced motion turns all of it off.

### The bar: all five words (his word, 11:46 am)
"all five words on bar, just improve the font / style padding on them please." Done the same hour (`the-words-on-the-bar.webp`, before and now): each word gets room for its own length, so the space around every word is equal; the pill takes the width of its word; near-regular letter width (`font-stretch` 86 to 100% by the number of words, 80% at 360 px); one lettering on every bar, 17 or 18 px semibold, bold when chosen; millimeters lighter than the words.

### Held until the design direction is settled
Same message: "we are doing some general design direction work, should wait on final [build] until thats determined as it may influence these cards?" **Yes, for the look only.** Likely to be touched by board 2 and the phone's kit: header, key, list rows, type sizes, how much the first page and the list say. Not likely: one photo, one bar, the spoken stem, the beds map. Nothing with a look is built until then. Records and the engine go on. Needed before the first walk of House A, planted in late March 2027.

### For the build, once kept
- **Where needs a change to the saved record (T3, `js/walklog.js`):** a place is `{ bedId, spot }` with door, middle or back. It needs feet along the bed, and older rows still read. Both houses have a door at each end (`js/housesdata.js`), so "door" was never one place. The soil squeeze and the soil meters use the same three words; they are not changed here.
- The Map keeps no exact position for a variety inside a shared bed unless it has been placed; where it hasn't, the name is the Map's guess.
- **Weight:** the five plant strips are 5.2 MB. AVIF saves only about 18%. Fewer frames (17 to 9 for wilting, 13 to 9 for the others) would save about a third; to be judged by eye in the build.
- No stem sizes for cherry, cucumber or pepper.
- Not drawn: Other ways, photos, Feeding's two questions, fruit set, the lab's figures. They follow the same page.

### Checked, and not
Pressed through both houses at 390x844, 390x664 and 360x640, and with reduced motion: no script error, nothing changes place after a press, nothing to press under 48 px, a finger that lands doesn't move the handle. **Not checked:** a real iPhone, Safari, a glove, real sun, a real voice. The pictures are AI made and not checked by a plant lab.

## Round 10: the bar and the type round it, three ways (Dec 23, 2026, 12:10 pm). He picked B
His word at 12:00 pm, on the bar's lettering: "this needs to look better". Round 9's black ring and strong wash are dropped: they were added for glare and made it clumsier than round 8, which he liked. `round-10/three-ways.webp`; `mk10.py` makes `src.html` from round 9's.
- **A (recommended):** sage track, the pill carries the state's own color. **B:** white pill on a paler scale. **C:** words over a colored scale.
- **In all three:** the answer at 52 px semibold, the question and the line under it at 17 px in a quieter ink; bar 76 high with 28 px corners, pill 22, key 26, so they are one family. The press area stays 96 high.
- The words, their spacing, their order and what a press does are round 9's.

## Round 11: look B refined (Dec 23, 2026). Waiting for his word
His words at 12:06 pm: "I like choice b, though it still needs refinement particulary on padding, font, etc". `round-11/look-b-refined.webp`; `mk11.py` makes `src.html` from round 10's.
- **Lettering:** every bar at 16 px, width 94%, weight 500, the chosen word 600 (15 px on phones 380 px wide and under). Before, five words were set at 86% and three at 100%. The second line on the stem bar is 15 px, weight 400.
- **Pill:** 54 high in a 64 bar, 5 px inset, corners 19 in 24. Never narrower than 60, so always wider than tall; the rest of the width is shared evenly among the longer words. Soft two-step shadow.
- **Page:** question 17/500, answer 48/600, line under it 17/400, with space between all three; bar to key 16 px; the key is 64 high with 24 px corners, like the bar. The press area is 88 high.
- **Given up:** the bar's letters are 1 px smaller than in round 9, though wider. Not yet read in real sun.
- Pressed through both houses at 390x844, reduced motion, 390x664 and 360x640: no errors, nothing moves after a press, nothing under 48 px.
- His word at 12:17 pm: "you fixed the text and padding issues in z1 but it didnt make into the boards" (z1 was a working sheet of whole phones). The drawing was the same; the board had cut the pages into strips, put number badges on them and shrunk the phones. Boards are now `1-before-and-now`, `2-house-a` and `3-jobs-and-house-b`: **whole phones, two across, nothing drawn on top of them, the changes in words underneath.** Keep to that.

## Round 12: the last polish (start here). His word, Dec 23, 2026, 12:27 pm: "its all looks great and just needs another polish"
**Settled, don't redraw:** the large photo with the words under it, the white pill on the pale scale with round 11's lettering and spacing, the bed map, one key at the bottom. Fix what is listed, on the pages it is listed for, and leave the rest.

**Faults seen at full size on round 11, worst first**
1. **Where (both houses):** the pin covers the variety's name ("Hot" of Hot Streak). "Marmango" runs out of its piece on a 360 px phone.
2. **Moist:** the hand's photo ends in a hard line near the top; the wrist is cut straight across.
3. **What got done:** the top half is empty and the three jobs sit low. He gave a 5 to a tick after which the row folds away.
4. **Which pest?:** it asks twice ("Which one do you see?", "Which pest?"). With nothing chosen the bar reads as a strip of text, and the pale key looks broken.
5. **Pill at the red end** (Found one, Didn't, Worse): the last of the scale shows as a thin red rim round the pill, like an error.
6. **Chosen is shown two ways:** a white pill on the bar, a dark ring round Plant 3 on Stem. One way.
7. **Anything new:** the top two pictures sit under the round keys.
8. **Amount:** nothing says what the dots are (plants in a bed).
9. **Not yet shown to him in this look:** Houses, Lab result, Other ways, Photo, Add one, and the end of a house. Put them on a board.
10. **Movement:** the pill following the thumb and pages sliding both ways (each a 5) have not been judged as movement, only pressed by a script. Nothing moves for show ("useless").

**From his ratings, only where it fits:** the small map with numbers tied to a list (5) could join the bed map to the week's jobs. `docs/design/library/rating-board-1/ratings.md` and `rating-board-2/ratings.md` (branch `docs/widget-board-2` until merged).

**Then stop drawing.** What is left after this can't be found in a drawing: a real iPhone, Safari, gloves, sun in the house. Ask him to walk round 12 on his own phone, then for "keep it".

**How:** `round-11/build.py` makes the page from this repository alone (proved the same as the page he has). `round-11/test.py <page>` presses through both houses at four settings. `shot12.py` and `board12.py` make the boards: whole phones, two across, nothing drawn on them, what changed in words underneath, no board over 8,000 px tall.
