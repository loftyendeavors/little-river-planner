# Climate page: charts, round 6 (drawn, waiting for his word)

December 22, 2026. Design only: no app code, nothing sent to a controller. **Not to be built until he says keep it.** Round 5 is whole in `round-5/`.

`drawing.html`: four moments, computer and phone. Tonight and the hot July day are round 5's screens on real outside air. The two damp nights are new: House A with tomatoes (August 21, 2026), House B with cucumbers and peppers (May 24, 2026). The House A and House B tabs switch between them.

## What changed from round 5
- **"Leaf mold risk" is now "Disease risk", and it is the large graph.** The diseases of the crops standing in that house are a list on the left; the one picked has one sentence, one graph and one line on how far to trust it. Claude's change to the plan: it was to be a small tile under humidity; a list of five needs the room, and it is what the round is about.
- **His order, not worst first** (his list, 8:32 pm): powdery mildew, gray mold, leaf mold, speck and spot, Septoria. House B: downy mildew, powdery mildew, then gray mold and bacterial spot on the peppers. It opens on the first one that tonight's weather can change.
- **Powdery mildew is always "Weekly look".** Ticking a step says "These steps aren't for powdery mildew". `check.py` fails if its word ever moves.
- **"No rule yet" is an outlined word, never green,** and its trust line says "No rule yet is not a low risk". `check.py` tests it.
- **"Why, and where to look"** opens the five answers beside the walk's own plant picture, ringed where to look. The rings show a place, never a symptom. "I found it" and "Photo for Scout" are drawn, not built (#1092).
- The dew tile counts hours only; gray mold is said once. It opens to 14 nights, hour by hour.
- The weather boxes are the hours Hyannis airport recorded.

| Disease | Word | Graph |
|---|---|---|
| Powdery mildew, both houses | Weekly look | The next two Mondays, and how fast a round can show |
| Gray mold, tomatoes | High from 8 wet hours, Medium from 5 | 13 nights and tonight on those bands |
| Leaf mold | High from 10 damp hours a day, two weeks | The average, and the week ahead |
| Speck and spot | No rule yet | The two on a green fruit, the one place they can be told apart |
| Septoria | High from 15 points | Points since April 1, past the line June 23 |
| Downy mildew, cucumbers | Weather suits it, none near | When the cucumbers stand against when it is usually near |
| Gray mold, cucumbers and peppers | No rule yet | The same nights, with no line to judge them by |
| Bacterial spot, peppers | No rule yet | The house's warmth against the 75 to 86 °F it likes |

## Figures, on the real Hyannis hours (`node round6.cjs`)
| | House A, Aug 21, 9:10 pm | House B, May 24, 9:10 pm |
|---|---|---|
| Now | 68 °F, 95% | 62 °F, 96% |
| Damp, as it is | 22 of the last 24 hours, until 11 am | 22 of the last 24 hours, until 1 pm |
| Wet-leaf hours, as it is | 12 | 12 |
| With the vents or louvers | 10 | 4.5 |
| With heat | 1.5 (to 72 °F) | 4 (to 65 °F) |
| With both | 1.5 | 2 |
| Humidity at 4 am, the same four | 97, 94.9, 84.6, 81.4% | 98, 91, 89, 75% |
| Gas, vents shut, then open | $2 to 2.20, $2.40 to 4.70 | about $1.50 to 1.60, $2.30 to 6.90 |

- **How much heat is enough** (`need`: the dampest hour from 11 pm to 8 am, vents or louvers cracked). House A: 72 °F is the first setting under 85%, by less than a point (84.3%); 74 °F leaves room for a sensor 4 points off. House B: 62 °F already clears it (83.7%) and 63 °F leaves that room, so the step's 65 °F is more than the sum asks for. The slider says both.
- **Heat alone in House A** takes 7 of the 12 damp hours, so leaf mold drops under 10 for three days. Round 5 counted it as nothing.
- **Leaf mold**, two-week average: 10.21 now. One dry night 9.58, back over 10 on day 5. Seven dry nights 6.43.
- **July 3:** 101.8 °F inside, 91 outside at 2 pm. Doors take off up to 11°. Tomorrow's peak goes from 100 to 93 °F; the morning gains one hour, not three.
- **Septoria:** 68 points by August 20. Points only add up, so it stays High once passed. That is a weakness of the rule, not of the drawing.

Assumed: vents without heat cool the house half way to outside; each step takes an hour; the crop's own moisture is not counted, so every "with the step" figure is at best. Tonight is what each house did next in 2026. Equipment positions are marked "Stand-in".

## Which leaf mold measure, and why
The two-week average. A round of the disease takes 10 to 12 days, one dry night doesn't wipe it out, and the steps move it. His five-night line stays the only alert: the replay didn't beat it in a way to trust (July peaked at 9.93 against 10).

## To run
`node round6.cjs`, then `python3 build.py` (needs Pillow; set `LRF` for another checkout), then `python3 check.py`: 810 screens at six windows, 360 to 2560 wide: every mix of steps, every disease, everything that opens. Clean. `shot.py damp-d-110` for a picture. Not opened on a real phone. Not drawn: All houses, the glass house, disease risk on the hot day.
