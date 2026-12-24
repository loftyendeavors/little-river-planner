# Scout film, third cut: the real app (in progress, Dec 23, 2026)

**Not for merging.** No film exists yet. These are the tools that open the real planner on Joshua's own plan so it can be filmed, and what they proved.

## His words
- 7:30 pm, on the second cut: "its great but use real live farm app footage, you can also work in some of the new designs weve been making that will go live soon. also make sure the generative steering and crop health features are part of it, but I want real footage"
- 7:36 pm: "look all the recent redesign cards"

Keep from the second cut: the voices (Mary and Joseph), the jazz bed, real cuts, natural talk. Change the pictures.

## Open the app here
1. `git worktree add ../live origin/main`, then `sh tests/setup.sh` in it. It needs the full history (`git fetch --unshallow`) and commits 245210b, ade8ff9, 0f7cb8a.
2. `mkdir -p /tmp/real`, copy these files there, and copy the app folder setup made to `/tmp/real/site`.
3. `node plan.cjs <live> <the made-up farm's plan.json> /tmp/real` writes `plan.json`; put it in `/tmp/real/site/data/`.
4. `rig.py` serves the folder and opens the app with its clock set. Paths in the scripts are fixed: `/tmp/real` and `/home/claude/live`.

| File | What it does |
|---|---|
| `rig.py` | `serve(dir)`, `boot(pw, w, h, scale, now, phone)`; waits for the app to be ready |
| `prep.py` | `CATCH` records every job before the film day as done, so nothing shows late. `PHOTO` does not work: the map stays plain green, which also leaves the house and pool out |
| `plan.cjs` | His 132 beds, 309 plantings and 93 varieties, read from his live plan on Dec 21; prices left out |
| `clim.py` | A stand-in for the greenhouse service, fed with his 2026 hourly record moved to 2027. `clim.link(p)` before opening Climate. It never reaches a greenhouse |
| `walk_look.py`, `scout_look.py` | Press through the live walk, and a harvest told to Scout |
| `steering_look.py`, `walk11_look.py`, `phone_look.py` | Open the water and steering drawings, walk round 11 and phone layout round 5 |

## The film day: Monday, July 5, 2027, about 7:40 am
| Screen | What it really says |
|---|---|
| Today | Nothing is late. Sow cabbage: Caraflex and Rosé, 5 trays of 72. "Seed short" shows unless seed is entered |
| Scout | "I picked 22 lb of cucumbers in Cuke Tunnel bed 1" gives a Record harvest card, then "Applied to the plan" |
| Walk, live | `LRFWalkView.open('g-production-house-a')`: how the plants look, signs, stems, cherry, anything new |
| Climate, live | House A 74°, "Warming fast: about 89°F in two hours.", Autopilot: vents 74° to 68°, "Use it" |

Map, Timeline, Nursery, Forecast and Crop data also open with no errors.

## Which redesigns to use
| Design | Where | Use |
|---|---|---|
| Walk, new look (round 11) | `docs/design/proposals/walk-slide/round-11/` on `main`; `build.py` makes a page that can be pressed | Lead with it. It holds crop health **and** steering: "Drier beds. Did last week's move work?", then "More fruit: leave 5 on each new cluster". He said it "looks great and just needs another polish"; use round 12 if it exists |
| Forecast | `design/board-3-improve` | "nice work", but it shows revenue. Only a crop with dollars out of frame |
| Crop list and drawer | same | "very good", same limit on dollars |
| Seed count by voice | `rating-board-3/count` | "looks fantastic just needs a polish" |
| Full-screen tray | `rating-board-3/tray` | Kept |
| Crop card, round 10 | `design/crop-card-round-3` | Shows revenue; crop it out |
| Scout's screen, round 1 | `design/scout-next-round-1` | Kept |
| Phone layout, round 5 | `design/phone-layout-round-1` | Its page can be pressed; Today for July 5 is in it |
| Calendar bar on the phone, Timeline bars | board 3 | **Leave out**: he said the first "fails" on mobile and the second "still needs work" |

The live walk and the new look say different things, so the voice must match whichever is on screen. Round 11 is dated June 28: change its date and last week's reading in the copy that is filmed, never in the drawing.

## Limits
- "Real footage" means the real app on his plan. Anything not live carries "Coming soon" on screen.
- No revenue, price, restaurant or order; no house or pool. The end says it is still being built and some readings are samples.

## Voices already recorded
Three scripts, two takes each, on flow `zkXxgUoYABhTFWXLr5Qv`; `takes.txt` has the start and end of every line in seconds. Nobody has heard them. The first line, "Morning, Scout. What've we got today?", is the approved audition take (Joseph `U2nM8I9lKD6dyLthI42u`). Still to record: "Thanks, Scout." and "Anytime. See you in the morning." can be reused from the second cut (`../second-cut/`).

The lines follow the walk's new look, so the filmed copy must show: this week Lush, stems 13, 14, 13, thrips in bed 2 by the door, last week Bullish so "Partly" is the honest answer to "did it work", then "Leave 5 on each new cluster, not 4".
