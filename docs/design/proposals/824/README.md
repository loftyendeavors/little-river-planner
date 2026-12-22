# Doors, shade cloth and bug screen on the Climate page

**Round 3, December 22, 2026.** Round 2: the owner, 12:49 pm, "this looks good", and "this will need another polish round before proceeding". Not to be built until he says keep it.

`drawing.html` is the real Climate page, captured for three days (Dec 22 as read; July 2 and August 28 of the 2026 record, put on 2027's calendar), for all houses, House A and House B, at 390, 1280 and 1707 wide, with the new parts put into it in the page's own classes. Open it in a browser; nothing else is needed. The bar at the top is the drawing's, not the page's.

| File | What it is |
|---|---|
| `drawing.html` | The drawing, made by `build.py` |
| `parts.js`, `own.css` | The new tiles, editors, door cards, the line on each house's card, and the cloth on the house |
| `capture.py`, `page.json.gz` | Captures the real page on the checks' made-up farm (`sh tests/setup.sh` first), and what it captured |
| `season.css` | The Season page's styles (#1043), for the date track |
| `roof.json` | The roof's cross-section, from `js/climatescene.js` |
| `shell.html`, `build.py`, `shot.py` | The bar at the top; make the drawing; take pictures of it |

**Made up in it:** who opened which door and when; the wind and the outside temperature by the hour on the two example days (between the real low and high at Hyannis).

**Corrected in it:** the 2026 hour log runs an hour slow until November 1 (the middle of the warm part of the day jumps 0.9 to 1.1 h against the sun on that day, in both houses). By farm time 57% of House A's hours at 90 °F or more came before 1 pm, not 76%, and 37% of House B's, not 55%. So one piece of cloth does more on House B's west side than on its east.

What it holds, his words and what the 2026 record says: project doc `claude/doors-and-shade-cloth-spec-2026-12-22.md`. Issue: #824.
