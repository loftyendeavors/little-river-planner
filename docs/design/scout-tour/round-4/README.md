# Scout's tour, round 4: which one she means (December 24, 2026)

A drawing, not a build. **Not kept yet.** Issue #1296. Look at `tour-marker.png` (or `.webp`) and the film `tour-marker.mp4` (12 seconds, no sound). The words are round 3's (`../round-3/lines.js`), the light's place in the tour is round 2's.

## His words
- "I like this but dont like the solid selector, find a way to do this in a smooth, beautiful and discreet way"
- "instead of the background frosted" (the area highlighted); he took round 2's full color; "something smoother for motion please"; "scout needs to talk to you during this tour of course"; "scout can be annoying so needs to be super easy to silence"

**What was wrong:** a thick green line with a white one round it. On a page of green keys and green chosen days it is one more control, and it cuts across rows.

## What is recommended: it lifts
The thing itself lifts off the page on a soft shadow. Shade is painted only outside its edge, so nothing in it is covered, cut or colored. A thin white rim does the work on a photo, where shade alone is lost. `SOFT` in `mark.js` holds the exact shadow.

| Moment | Time | What |
|---|---|---|
| Leaves | First 36% of the way, about 0.3 s | The last thing settles back |
| Crosses | 0.6 s and 1 s more for each 4,500 px, at most 0.95 s in all | A 60 px light with no edge, straight across. Critically damped spring: slow start, no overshoot, no speed left at the end |
| Arrives | Last half, 0.3 to 0.5 s | The next thing lifts, as she says its name |
| Waits | As long as it takes | Lifted and still. After 10 seconds one breath of 1.4 s; after 30, "Take your time." (round 3) |
| Movement off | 0.15 s | No crossing: the last settles, the next lifts |

The first light of a tour leaves her head. A thing that would stand under her line is first moved up with the page (68 px in the film), in the same time as the crossing.

## Tried, on five hard places
| Way | Verdict |
|---|---|
| It lifts | **Recommended** |
| The page steps back 12%, with a soft opening | On the board. Stands out most, but dulls the page the whole tour |
| A thin dark line draws itself round once and fades | On the board. Nothing is left once it has faded |
| A point beside it | Thrown away: covers the edge of a small key, and he has to work out which thing it means |
| A pale green glow | Thrown away: reads as chosen, lost on the photo and to a color-blind eye |
| A pale yellow surface | Thrown away: washes out the letters, looks like a warning |

## Her line
Silence, Stop, Next. None is green, so the lit thing is the only thing asking to be pressed.
- **Next** does the thing for him and goes on. He can also just press the thing, or say "Next".
- **Silence** stops the voice mid-word; the words and the light go on, and the key says Speak.
- **Stop** ends the tour and keeps his place.
- **Gone:** Pause (she always waits), Your turn (press the page), Back a step (press her head, or say "Back"), Slower (say it). When she does a whole job herself, a press anywhere on the page stops her there; Next goes on.
- "Practice copy" stands in the bar where Saved stood, and under the day on the phone. Round 2's strip across the top is gone.

## Real and examples
His plan: jobs, plants, beds. Examples: temperatures, water, what is picked, Harbor Café, the Harvest orders. The photo is the stand-in map of `../../today-widgets/round-4`; the Map's own look is drawn elsewhere. In "Before", round 2's light and bar are drawn again on today's page, from round 2's own sizes.

## Weak
- **Not timed on people.** "Under a second" is judged by eye. On a photo the thin white rim does most of the work and is the nearest to a selector.
- A solid green key, or a day already in full green, lifts less visibly than a white one: not on the board.
- "Back" and "Slower" by voice are not seen on the page. With no microphone, Slower is lost.
- In the film the wait before the breath is 1 second, not 10, and the last thing is not pressed.
- The color-blind row is a computed filter (Viénot 1999), not a person. Movement off is written, not drawn.

## Switched off
Scout off: no tour, no bar. A feature off: its things leave the route (round 3's table).

## Draw it again
`python3 shots.py` (pictures into `shots/`), `python3 pic.py` (the board), `python3 film.py` (the film; with seconds after it, only those moments into `/tmp/w/f`). Run each through `flock /tmp/chrome.lock`. `frame.py` reads the pages from `today-widgets/round-1`, `today-widgets/round-4` and `chef-and-orders/round-3-harvest`, which must stay. `mark.js` is the marker, `scene.js` her line, `film.js` the film's clock.
