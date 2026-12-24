# Putting off a job, round 3 (Dec 23, 2026)

His words: 8:01 pm "putting off work still needs a bit more polish, but general concept is fine, simplify more if anything"; 10:01 pm, on `../round-3/pd2.webp`: "putting off a job still overcomplicated but good". State: drawn, waits for his word. `python3 pic.py putoff-r3 1.12` draws it, from round 4's parts.

**What changed.** The card is gone. In the job's own card (round 4, Tasks and Nursery) the key "Put it off" becomes three keys: Tomorrow, Monday, Pick a day. A press does it, the row folds, one line at the bottom has Undo. In the Nursery's three-dots menu the same three stand at its head.

| | Before (`pd2`) | After |
|---|---|---|
| Presses, to tomorrow | 3 | 2 |
| Presses, when it has to ask | 4 | 3 |
| Presses, any other day | 3 | 3 |
| Presses, two late jobs | 6 | 1 |
| Words, calendar dates left out | 53 | 13 |

Presses count from the job's row; words are counted by the drawing itself.

## Rules
- **Which days.** Counted from today, or from the job's day if that is still ahead. Monday is the next one; when tomorrow is Monday, the second key is the Monday after.
- **What it says.** Nothing for a day or two inside the same selling week. The first pick only when it moves to another week (Forecast's weeks). A kitchen's live tray always says its new ready day.
- **When it asks.** Less to pick this season ("About 14 lb less this season", an invented figure), or the next crop is in the way. One line, two keys, and "Why", which opens `pd2`'s season bar.
- **Pick a day.** The day pressed is the answer. Days that don't fit are struck and say why when pressed.
- **All to tomorrow** stands on the late group. A job that can't go stays, and the line names it.
- **Keep picking longer** uses the same three keys.
- **By voice.** Scout says the date back and "yes" does it, as decided (a task is changed after he confirms, with Undo).

## Found: the next crop in the way is not rare
On the example farm (`tests/farm`), with the planner's own check (`App.delayCheck`) on every open job of April to June:

| | Goes at once | Refused, the next crop has the ground | Changes the season's amount |
|---|---|---|---|
| Tomorrow, 564 jobs | 356 | 202 (93 are tower sowings) | 6 |
| Next Monday, 564 jobs | 331 | 224 | 9 |

So "Move them all" needs a new rule: the crops behind move by the same days, after a yes. Today the planner refuses such a day and hides its key (#759). That changes saved plans, so it is T3 and needs his word. How often it happens on his own plan was not counted; his tower rounds leave no day between them.

## A smaller farm

| Off | What goes |
|---|---|
| Scout | The voice line, the microphone by a note |
| Live trays | The ready-day line |
| Towers | Nothing here; a bed with a crop close behind still asks |

## Real and made up
Real: April 15's jobs, Donato's bed, first radishes May 6, May 8 the last day that fits, the six lettuce rounds in seven towers. Worked out day for day (the example farm's first picks moved by exactly the days a direct sowing did): May 10, May 13, basil ready May 21. Made up: what is late, done or said. That Monday leaves Donato's 188 lb unchanged is taken from the week's delay worked out in round 1, not run for four days.

On the phone the calendar's days are 48 by 48 with 6 px between them, not 8: seven don't fit across 390 otherwise.
