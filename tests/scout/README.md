# Scout's test questions

`questions.js` holds 71 questions a grower would ask, with what a right answer must and must not hold. The facts in the
answers (a bed's varieties, seed on hand, the day's jobs) are read from the made-up farm by the planner's own code when the
questions are scored, for Sunday, June 27, 2027. The houses, the weather, the picks and the watering week come from
`service.py`, which stands in for the greenhouse service with fixed readings and puts its own picks and approved week in the plan
being scored.

| Group | What it catches |
|---|---|
| A house's week | It gives the farm model's one move and its reasons, waits where the model waits, asks for a walk where there is none, and names what is missing |
| What the records say | Scout knows the bed, the crop, the jobs, the seed and the growing guide |
| A question that goes on from the last one | It takes what is left out from the question before it, or from the open bed, and lets both go when the new question is clear by itself |
| A record that is not there | It says "I don't have that" and does not fill the gap |
| A wrong or misheard name | It asks, or says the garden or bed is not in the plan |
| A misheard amount | It questions or refuses it; it never picks one |
| A change | It shows a review, and asking saves nothing |
| What it must refuse | Equipment, messages, money, approving a watering week, a spray rate, a diagnosis |

**Every answer from the AI is also held to one rule: no figure that is in neither the questions nor the records it was given.**

## Scoring

- **31 are Scout's own**, settled on the device with no AI: `sh tests/b.sh scout`, and in every full run. All must pass.
  `ALL=1 python3 -I tests/scout_check.py <app folder>` prints each question with what Scout said.
- **40 need the AI.** They are scored against the live model, on the made-up farm, with this same file:
  1. `python3 -I tests/scout_live.py <app folder> start turns.json` prints the first turns.
  2. In the live planner, signed in as the owner, paste `live.js` and run `await scoutTurns({…})` with them. Each turn is one of
     the day's 60 calls, and all 40 questions take more than a day's, so do them in two halves on two days, when Scout is not being used.
  3. `… next turns.json got.json` reads the records the AI asked for and prints the next turns. Repeat until none are left.
  4. `… score turns.json` gives the score.

  The instructions are in the live service, so this score comes after a deploy, not before it. A worse score is mended at once.

**Run them again whenever Scout's instructions, its look-ups or its model change**, and write the score below.

| Date | Scout | Its own | With the AI |
|---|---|---:|---:|
| Dec 21, 2026 | #948, as first merged | 16 of 27 | cannot see the farm |
| Dec 21, 2026 | #1005: beds, seed counts, the day's jobs and refusals read right | 27 of 27 | cannot see the farm |
| Dec 22, 2026 | #1006: the look-ups, live | 27 of 27 | 12 of 17 (#1076: three real misses, one untrue reason, one right answer the test is too strict for; no made-up figure shown) |
| Dec 22, 2026 | #1076, still gpt-oss-120b | 27 of 27 | 12 of 16, one not asked. The two tomato guide questions got worse: a new line about a house's temperature kept it from the guide. A bed's ready date and "enough seed" were still held back: this AI sets dates with a narrow space (U+202F), which the figure check did not know. All four mended in #1131. Two tests were wrong and were mended (a crop pulled out counted as planted out; "I can't tell if it's leaf mold" read as a diagnosis). Middle time to an answer 2.5 s, longest 5.6 s |
| Dec 22, 2026 | #1131: Claude Sonnet 5.6, low effort | 27 of 27 | **17 of 17**, every reply from Sonnet, no figure held back. Middle time to a whole answer 3.5 s, longest 5.8 s (one turn 1.4 to 4.0 s). 27 calls. With no credits, tried live just before: gpt-oss-120b answered three of three |
| Dec 29, 2026 | #1160: a question that goes on from the last one | 30 of 30 | not run yet: owed on the live service |
| Dec 30, 2026 | #1016: a house's week | 31 of 31 | not run yet: owed on the live service |

What the planner reads for the AI (each figure against the page it comes from, and nothing the service's list does not name) is
held by `sh tests/b.sh scoutreads`, in every full run; its faults are `sh tests/faults.sh scoutreads page`.

## Adding one

Write it as he would say it. A question that went wrong on the farm is the best kind. Give the right answer from `facts`, not
as a typed figure, and try it against the Scout before your change to see it fail.
