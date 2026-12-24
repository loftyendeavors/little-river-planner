# The corners, round 2: no signal, and a save that failed (December 24, 2026)

A drawing, not a build. **Not kept yet.** Look at `no-signal.png` (or `.webp`). Round 1 is `../corners-1/corners-1-offline.png`.

## His words
- On round 1: "Maybe thise rolls into scout?"
- Idea 36, What Scout is doing: a 4. White, one line, the steps only when pressed; dark messages turned down; no progress bar.
- "scout can be annoying so needs to be super easy to silence". A house setting waiting over an hour asks again: yes.

## The rules drawn
1. **One place.** Laptop: Scout's place at the right end of the bar for what lasts, her line over the list for what has just happened. Phone: her line under the days, fixed while the list scrolls.
2. **For hours, one small mark:** "No signal, 3 waiting". No offers, no voice. On the phone it is 48 px high and the list begins below it, so the last row is never covered. No key on the page is blocked.
3. **Her line comes only when something changes:** the signal drops (8 seconds), it is back (8 seconds), the question, a failed save (both until pressed). The page makes room for it; it lies over nothing.
4. **Silenced:** the same place and words, without her head, her voice or the Silence key. The mark has a crossed-out signal. The question and the failed save still show.
5. **One line at a time, in this order:** failed save, question, signal back, signal drops, her job, her offer. The next comes when the first is answered.
6. **A save fails while she is on a job:** the job stops at its step, because it could not be saved either. It waits as one gray row in the same line and goes on by itself once the save holds. On a tour the same: the light goes out, her line at the foot turns into the failed save, and the tour goes on after. (The tour is written here, not drawn.)
7. **Old readings go gray** with the time they were read; the house's warning loses its orange.

## Words that must stay true
| Said | Only when |
|---|---|
| "kept on this laptop" | The device has stored it. Never "saved" or "safe" while there is no signal |
| "Not sent" | Nothing has answered yet. Also after the signal is back, until the house or the water clock has answered |
| "2 sent" | Both have answered. It names them |
| "isn't saved" | The device itself could not store it. "Everything before it is saved" is shown only after the planner has read it back |

Waiting water is sent when the signal is back, however late (decided in round 1). A house setting under an hour old is sent by itself. **Leave it** drops the setting and the house keeps what it has. If "Save it" fails a second time a copy goes to Downloads and the line says so (shell round 2; not drawn again).

## Dropped from round 1
Two people with one bed, and the white message against the dark one. They are not about this and were not drawn again. The five-second card over the bar and the strip at the foot of the phone are replaced.

## Real and examples
His plan: jobs, beds, plants. Examples: the signal, all times and temperatures, what waits, 12 changes, the 20 lb.

## Weak
- Only Today is drawn. On a page with no slot over the list (Harvest, the Map) the line would push the page down 76 px; on the phone's Map 56 px go for as long as there is no signal.
- On the laptop the mark is in the bar and the line is over the list: two spots for one voice. The mark is 42 px high, under the 48 of other keys.
- Her offer to go through the jobs goes away without signal, taken for granted because her voice needs it. Not checked in the app.
- The phone's sub-line in orange ("2 late") and the page's other late marks stay orange beside the failed save.

## Switched off
Greenhouses off: no house setting, no question. Irrigation off: no water row. Scout off: always the silenced form, without the pale head.

## Draw it again
`python3 shots.py` (pictures into `shots/`), then `python3 pic.py`, each through `flock /tmp/chrome.lock`. The pages come through `../../scout-tour/round-4/frame.py` from `today-widgets/round-1` and `round-4`. `page.js` holds the lines, the mark and the list.
