# Scout shows you around, round 3: what she says (December 23, 2026)

A drawing, not a build. **Not kept yet.** Issue #1296. Nothing in `js/`, `css/` or `worker/` changes. The light, the bar, Quiet and the practice copy are round 2's (`../round-2/`); this round is the words and their order.

## His words
- 10:59 pm: the full color light, round 2, is the one he takes. Every line as Scout says it: "good start, needs iterative improvement"
- 10:08 pm: "better more direct and natural language choices"; "what if larger tasks must be demonstrated"
- 10:15 pm: "scout needs to talk to you during this tour of course"
- 10:11 pm: "no wordy explanations"; 10:02 pm: "scout can be annoying so needs to be super easy to silence"

| File | What it is |
|---|---|
| `tour-r3-1-lines.png` | The board: the week with its minutes, ten lines before and after, one whole job |
| `tour-r3-lines.html` | Every line with its picture, a box for his own words, one key that copies all his notes |
| `lines.js`, `lines.csv` | The one source of the lines; the same as a table, with what waits and what is spoken live |
| `pic/` | 71 small pictures, cut by `shots.py` from rounds 1 and 2 and from the other boards |

## What changed
| | Round 2 | Round 3 |
|---|---|---|
| Order | By page, 14 chapters | By the week, Monday to the weekend, 10 parts |
| Whole tour on a laptop, same pace | 14.0 min | 5.4 min |
| Lines to say | 214 | 130 |
| Words | 1,602 | 1,113 |
| Lines that open with a question | 46 | 7 |
| Whole jobs | Eight, apart from the tour | Four are the tour: trays, a chef, moving a crop, beans. Two more when asked: a hot house, a new garden |

- **Praise after a press is gone.** The light moving on is the answer.
- **In a job she says "I"** and does it. "You" is only for what he presses.
- **Keys not needed in the first week** are said once, the first time each is met (34 lines), and again when he asks "What's that?".
- **Dropped:** counting seed and putting off a wet day as whole jobs. The first is one line at its key, the second is two presses now.

**Pace:** 150 words a minute, a third of a second at each full stop, 4 seconds for his press, 2.5 for hers and for a look. Five lines spoken before and after with ffmpeg's offline voice (`timing.py`): 18.7 s before and 17.3 after, against 24.4 and 21.4 worked out, so the worked-out times run long. No sound is kept.

## Waits
16 lines are drafts "after the page is kept": Map, Successions, widgets, field sheet. They name what he does, not what it looks like.
22 lines hold a name or number from the farm. They are spoken live from his plan and never recorded.

## Real and made up
Real: the crops, the four August weeks with no beans, the two sowings and their beds and pounds. Made up: the kitchens and the order, what is picked, the house readings, the wrong bed for the carrots. The chef's pictures show 5.75 lb packed where she says she approved five: they come from two drawings.
Some pictures still show the bar's old word "Growing".

## Feature off
| Off | Goes | Closes up |
|---|---|---|
| Houses | The houses, "A house runs hot" | Monday goes from jobs to the walk |
| Water | The water line | The houses keep two lines |
| Pests and the walk | The walk | Monday ends sooner |
| Nursery | Sow the day's trays | Tuesday leaves the route |
| Restaurants | Answer a chef | Wednesday leaves the route |
| Scout's answers | "Stuck on something?" | The last line stands alone |

With all of them off: 6 parts, 24 lines, 2.8 minutes. The lines said at a key go with their key; `lines.js` does not mark those yet, and the walk still says "the houses" on a farm with none.

## Looked at outside
A web search on writing for audio guides and on voice prompts gave titles only; no page was opened, so nothing here rests on one.

## Next
His notes from the page, then the kept lines recorded in "Mary" (not before), then the drafts as each page is kept.

`node check.js` (rules, lengths, `lines.csv`) · `python3 shots.py` · `python3 build.py` · `python3 test.py` (360, 390 and 1280 wide, in Chrome only; not tried on an iPhone) · `python3 board.py`
