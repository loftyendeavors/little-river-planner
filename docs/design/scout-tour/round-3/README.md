# Scout's tour, round 3 (December 29, 2026)

**Kept** (review book, page 212, approved Dec 29, 2026, 11:15 am). To be built with #1296. Rounds 1 and 2 are on the branch `design/scout-tour-round-1`, in the look before the redesign.

**The page's question:** what do I press first?

**The ask** on round 2: "tour looks nice but what about just highlighting the area instead of frosting the background, what if larger tasks must be demonstrated. I like the animation and concept a lot. just needs refinement and better more direct and natural language choices".

- **Five stops, on the real pages:** tick a job, undo it, open the Map, open a garden, open Harvest. Round 2 had 61 stops in 14 chapters.
- **Then the other pages, one at a time:** Plan, Nursery, Houses, Field, Water, Seed. The grower picks one or stops there.
- **The thing she names lifts off the page** with a white edge and a green line. Everything else keeps its full color.
- **The grower presses the real control and she follows.** Next presses it for them, so the page answers the same either way, and a larger job is shown by its being done.
- **One sentence a stop,** written to be heard.
- **Quiet** silences her in one press, the X ends the tour, Back goes back.
- **It runs on a practice copy** (`js/putaway.js`), with the band that says so.

**What she says**

| Stop | Line |
|---|---|
| Offer | Want me to show you around? It's five presses, and nothing you do is saved. |
| 1 | These are today's jobs. When you've done one, tick it off here. |
| 2 | If you tick the wrong one, press Undo and it comes right back. |
| 3 | Now press Map, and you'll see the whole farm. |
| 4 | Press a garden to see its beds up close. |
| 5 | Last one. Press Harvest to see what you'll be picking. |
| End | That's what you'll use every day. Pick a page and I'll show you that one too. |

**References:** Scout's day card (`docs/design/library/scout-guide-4/`) for the ring, the crest and the keys; the lifted marker kept on December 24.

**Not drawn:** her voice, talking back to her, picking up where the grower left off, what a farm without a page skips, and the six further tours. Quiet only shows as pressed.

**Weak:** on a small phone (320 wide) her card covers most of the page behind the stop. On a computer it covers part of House A at the last stop. Looked at 1707, 1280, 402 and 320 wide on the made-up farm; not tried on a real phone.

**Pictures:** `walk.webp` (the whole tour), `tick.webp`, `end.webp`, `phones.webp`.

**To see it work:** `git apply docs/design/scout-tour/round-3/drawing.patch`, add `css/tour.css` and `js/tour.js` to `index.html` after the planner's own, open the practice copy on Today and run `LRFTour.offer()`. The patch is a drawing and is not for merging.
