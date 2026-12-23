# Pests and diseases: the rules

Design, December 22, 2026. No app code. **Not kept yet:** the page and these rules wait for the owner's word. The Septoria line was mended December 23 for the kept Climate drawing (`docs/design/proposals/climate-charts/README.md` says why). Data and sources: `docs/data/pests-and-diseases/`.

His words, December 22, 2026. 7:59 pm: "The disease risk should be a more complex model factoring in all available data and predictions ... an engine that can fit into our existing modules". 8:00 pm: "It should likely even be it's own module and interface and check conditions on all crops and predict arrival times and conditions for pests and diseases intelligently based on on farm data". 8:08 pm: "you need to make a rich repository of well validate data for pest and disease monitoring relevant to our area and style of farming". 8:32 pm: "tomato powdery mildew, botrytis, leaf mold, bacterial speck and spot biggest issues", "some septoria as well", "basil downy mildew is an issue we face", "cucumber downy mildew and powdery mildew", "big problems with thrips, aphids, and cucumber beetles". 8:33 pm: "minimal flea beetle issues".

## Five answers, never one score
| Part | Asks | Reads | Answers |
|---|---|---|---|
| Crop | Is a crop that can catch it standing? | The plan | Standing, coming on a date, or gone |
| Weather | Has it suited the threat? | House hours, outside weather, the forecast | Suits it, partly, no, **No reading**, or **No rule yet** |
| Is it about? | Is it here or near? | Finds on the walk, last year's finds, heat sums, reports | Found here, was here last year, near, due on a date, not reported, or **not known** |
| Defences | What makes this planting more or less open? | Variety, cuts, net, crowding | Reasons only. None moves the level yet |
| What next | When would it show, and where? | The threat's own delay | A date and a place for the walk |

An input changes the level only when a published figure or his own record says by how much. **Machine learning** (his word, December 23, 2026) starts gathering with the season, is tracked and scored beside these rules, and is factored in as it proves more useful. Until then no rule tunes itself. One season and one dated outbreak are too little to train on, which is why it is scored first.

## His own list comes first
`his_record.csv` orders each crop's threats; a published list only fills in behind it. What the rules can honestly say about each:

| His problem | What the module can say | What it can't |
|---|---|---|
| Powdery mildew, tomato and cucumber | Look every week, and where | When. The sources disagree on the humidity it likes, so no step on the Climate page may claim to lower it |
| Gray mold | Which nights were wet enough | Whether that is right here: he gets it, but no date is recorded |
| Leaf mold | The two-week average and his five-night line | A canopy reading |
| Bacterial speck and spot | Seed lot, plugs, wet handling, and where to look | A weather line, or which of the two it is from a leaf |
| Septoria | Wet-leaf points over the last seven nights, once the season has reached 35 (July 23, 2026 in House A) | Wet days. Only nights are counted |
| Downy mildew, cucumber and basil | Weather, held back until a report is near | A reading in the Cuke Tunnel or at the towers, where these crops are |
| Thrips, aphids | How fast a round goes at that house's temperature: thrips 14 to 21 days in House B, by the month | How many there are. Only sticky cards and the walk count them |
| Cucumber beetles | The usual weeks (late May to mid June, then early to mid August) and which cucumbers have no net | An exact date: no heat sum was found, and 2026's first report came about 3 weeks before the fact sheet's date. Nor how many: the line to act is 1 beetle for every 2 plants, counted by hand |
| Flea beetles | Dated, and sorted low: he has few | |

## The level
| Is it about? | Weather suits it | Partly | Doesn't |
|---|---|---|---|
| Found here this season | High | High | Medium until it is marked gone |
| Near, or here last year | High | Medium | Low |
| Always about (gray mold) | High | Medium | Low |
| Not reported near | **Weather suits it, none near** | Low | Low |
| Not known | **Not known here** | Not known here | Not known here |

- A dated pest has no level before its date. It says the date, then "Look now" for its weeks.
- Powdery mildew is a weekly look. It never has a level.
- **No rule yet** and **No reading** are shown as those words, never as Low, and sort below High and above Low.
- "Near" is a report in Massachusetts, Rhode Island, Connecticut or Long Island this season. That list is a choice, not a published figure.

## Rules with a weather line
| Threat | Suits it | Partly | About? |
|---|---|---|---|
| Leaf mold, tomato | 10 or more damp hours a day over two weeks (85% or more at 50 to 90 °F). **Fitted to 2026** | 7 to 10 | House A had it in 2026, so yes from planting |
| Gray mold, tomato | 8 or more wet-leaf hours in a night at 55 to 75 °F | 5 to 8 | Always |
| Downy mildew, cucumber | Wet-leaf hours in a night: 2 from 68 °F, 6 at 59 to 68, 12 at 50 to 59 (Ontario) | Half of those hours, a choice | By report only |
| Downy mildew, basil | 4 wet-leaf hours in a row, or 7.5 dark hours over 95% (`js/diseaseweather.js`; UMass says 85%) | As in that file | By report only |
| Downy mildew, lettuce | 3 wet-leaf hours in a night at 41 to 75 °F | 2 to 3 | Not settled whether it winters here |
| Septoria and early blight, tomato | Once 35 points since planting and five weeks in the field: more than 11 in the last seven nights (FAST, 1978, made for early blight) | 6 to 11, a choice | Old crop, stakes and clips; not settled for each bed |
| Late blight | 18 severity points since planting | 9 to 18, a choice | By report only |
| Purple blotch, onion | Wet over 16 hours at 77 to 85 °F | 12 to 16 | Old onion leaves |
| Gray mold, cut flowers | Blooms wet 8 hours at 55 to 65 °F | none given | Always |

**No rule yet:** gray mold and powdery mildew on peppers, gray mold on cucumbers and on berries, bacterial speck, bacterial spot, cucumber leaf spots, brassica leaf spots, white mold, carrot leaf blight, rust and downy mildew on flowers, damping-off, broad mite, swede midge, carrot rust fly.

Humidity inside a house is not forecast (his Dec 19 decision). So the weather part looks back, and forward only as "if the nights stay like this". Heat sums do use the forecast.

## Leaf mold: which measure
There were three: two nights running (`js/diseaseweather.js`), five nights running (his alert, #1018), and damp hours a day over two weeks (the Climate drawing).
- **The tile shows the two-week average.** The disease takes 10 to 12 days a round, so two weeks is about one round. One dry night doesn't wipe it out, and it moves when he dries the house.
- **His five-night line is the leaf mold alert,** until a replay beats it and he agrees. It is no longer the only alert (his word, December 23, 2026).
- **The two-night rule goes** when this is built: it would have alerted 15 times in 2026.

## Replay of 2026
Each day used only the readings and reports there were by that day. He saw leaf mold about August 25. A warning counts as a hit within 36 days before that (three rounds of 12 days), and as false if earlier.

| House A leaf mold | Hits | False alarms | Days on before July 20 |
|---|---|---|---|
| His five nights running | Jul 25, Aug 21 | May 22, Jun 29, Jul 10 | 7 |
| Two-week average, 10 hours | Jul 29, Aug 21 | none | 0 |
| The same, humidity read half a point higher | Jul 28, Aug 21 | Jul 2, Jul 6, Jul 18 | 8 |
| Five nights, sensor 4 points higher | Jul 20, Aug 21 | Apr 18, May 2, May 12, Jun 26, Jul 10 | 32 |
| Two-week average, sensor 4 points higher | none | May 8, Jun 26 | 51 |

| The others | Nights the weather suited it | What followed |
|---|---|---|
| House A gray mold, 5 hours | 77 of 240 | He gets gray mold, but no dates are recorded. Untested |
| House A gray mold, 8 hours | 42 of 240 | The same |
| House A Septoria and early blight | 6: August 1 to 4, 23 and 24. The season reached 35 points on July 23 | He gets some Septoria, no dates recorded. Untested |
| House B cucumber downy mildew, to Jul 5 | 18 of 85 | None near until September. With reports counted: 0 alarms |
| Late blight, outside | Over the line from Jun 28 on | No Massachusetts case found |

**The new model does not beat his line in a way to trust.** On paper it has the same hits and no false alarm. But July's peak was 9.93 against a line of 10, so half a point of humidity brings three false alarms back. Both lines were fitted to one outbreak. What clearly helps is asking whether the disease is about. What would settle it is a second humidity reading in the canopy: 4 points of sensor error move every row above.

Two cautions. The crops are 2027's plan laid over 2026's weather; what stood in House B in spring 2026 is not in this record. And "none reported" is not "none there": gray mold was first written here as a false alarm, until he said he has it.

## Where the readings are not
The cucumbers that will meet downy mildew are in the Cuke Tunnel (to October 25) and Pool Garden (to September 14). Neither has a humidity reading. House B, which has one, is out of cucumbers by July 6. The lettuce and basil towers and the crates have none in this record either. A temperature and humidity sensor in the Cuke Tunnel and one at the towers would do more for this module than any further rule.

## Photos
His word, 8:22 pm: "this should connect to photo disease pest identification engine". That engine is "Photo for Scout" on the walk. It is drawn and kept, not built, and waits on #1092 (may photos leave the planner, and the cost). The same names and codes serve both: `walk_codes.csv`.

| Direction | What passes | Rule |
|---|---|---|
| This module to the photo engine | Every threat to the crop in that bed, with its look-alikes | The whole list, in no order. Not what is expected, and not the level |
| The photo engine back | Up to three names with reasons, or "I can't tell" | A guess moves nothing |
| His press, or a lab's answer | "Found here", with bed, spot, date and photo | Only this raises the level, on every page at once |
| A photo he corrects or leaves unnamed | Kept beside that day's weather | The record that shows how often the guesses are right |

- **Why the photo is read blind.** If it were told "leaf mold, High", yellow spots would be read as leaf mold, the find would raise the level, and the next photo would be surer still. What was expected is shown beside the guesses, after they are made, on its own line: "Leaf mold is due in this house" or "Not reported near".
- **An odd one out is good news.** A guess that isn't on the list, or isn't due, is shown as such and never dropped. It asks for one more photo or a sample.
- **A look on the walk can ask for the photo.** On the look date the walk opens on that threat, that spot, with the camera one press away.
- **To mend first:** the walk can name 17 of the 52 threats, 10 more in part, and 25 not at all, mostly field pests. The walk keeps a photo at 240 px, too small to read (#1092).

## What it gives the other modules
`threatsFor(place, date)` returns, for each threat: the crop and beds, the five answers, the level or the words in its place, the look date, what is missing, how far to trust it, and its source ids.

| Module | Gets | Never |
|---|---|---|
| The engine (`farmcore.js`) | A reason, such as "drier air at night", with its evidence | A second move. It still picks one move a house a week |
| Climate | The house's threats, worst first, for one tile | A rule of its own |
| The walk | "Look for this, here", on the look date. A find goes back as "found here" | A diagnosis he has not confirmed |
| Today | At most one line a day, the worst new thing | Leaf mold apart from #1018's line |
| Crop card | What threatens that planting, and its next look | A score for the bed |
| Seeds | "House A had leaf mold in 2026" beside a variety's resistance, once varieties have a place for it | A guess at resistance |
| Photo for Scout | The crop's full list and look-alikes | What is expected, before it has answered |
| Scout | The five answers to read out | A line or a cause of its own |

**Changed December 23, 2026, at his word:** products are named, but only materials and beneficials on his own list; releases and sprays are logged, with REI and PHI plain to see; releases are suggested; phone alerts go out from the start. This line used to rule all of that out. Nothing is sent to a controller. How it is drawn: `page/README.md` in this folder, on the branch `design/pests-page-round-1` until he keeps it.

## Before a build
1. First-seen dates for his main problems, even to the week. Without them only leaf mold can be tested.
2. Read steady 99% humidity as wet, not as a stuck sensor (#1018).
3. A place for a variety's resistance (leaf mold, downy and powdery mildew).
4. A one-press "reported near", with the place and date.
5. Cucumber downy mildew by temperature in `js/diseaseweather.js`: it takes 2 wet hours at any temperature, which is too soon in a cool house.
6. Run it silently beside the five-night line through 2027, then compare.
