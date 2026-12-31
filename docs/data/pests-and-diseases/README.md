# Pests and diseases: the data for this farm

Gathered December 22, 2026, for Little River Farm in Osterville: heated poly houses on drip, tomatoes leaned and lowered, peppers and cucumbers in bags, lettuce towers, raised beds outside, crates of cut flowers, and beneficial insects in place of sprays. Nothing here is loaded by the app. The rules that use it are in `docs/design/pests-and-diseases/rules.md`, and the heat sums are built in `js/insectheat.js`, which holds its own copy of the five insects' figures.

| File | What it holds |
|---|---|
| `crops_in_plan_2026-12-22.csv` | The 602 plantings in the 2027 plan, as 39 crops, each with its threats, main ones first |
| `his_record.csv` | His own list, December 22, 2026: how big each problem is here. It sets the order; dates are still missing |
| `threats.csv` | 52 threats: how big he says it is, where on the farm, when, what weather, where to look, what is missing, how far to trust it |
| `figures.csv` | 79 lines of figures and gaps, each with its source, a second look and a grade |
| `reports_ma_2026.csv` | 41 dated reports from the 27 issues of UMass Vegetable Notes in 2026 |
| `degree_days_hyannis.csv` | The dates 13 heat sums were reached at Hyannis airport in 2021, 2022, 2023, 2024 and 2026 |
| `walk_codes.csv` | Which of the 52 the walk can already name, by its code in `js/cropguide.js`. A photo or a find joins to a threat here |
| `sources.csv` | 88 sources, and whether the page itself was read or only a search extract |
| `replay/` | The 2026 replay: script, day-by-day results, the outside sums, and how fast thrips, mites and Septoria weather ran in each house. `hyannis_seasons.py` makes the table of past seasons in `js/insectheat.js` |

## What each threat is marked
- **Can be dated (17):** a heat sum, or a usual few weeks that 2026's reports in Massachusetts did not contradict.
- **Weather only (13):** weather decides, but it needs a humidity or wetness reading, and often a report that the disease is near.
- **Watch for it (22):** no honest date and no weather line. The walk is the instrument.

Fifteen threats say **No rule yet** where a weather line would go. That is not "Low".

## Grades in `figures.csv`
- **A:** two sources agree, or a source and 2026's reports agree. For `dw` figures the second source is in `js/diseaseweather.js`.
- **B:** one source.
- **C:** fitted to 2026, or read with an assumption.
- **none:** looked for, not found.

## What the checking turned up
1. **Hyannis runs behind every station UMass lists.** By May 20, 2026 it had 574 degree days (base 40 °F); UMass's 15 stations had 665 (New Bedford) to 848. When UMass said onion maggot was past its peak on May 21, Hyannis reached that sum on May 29. State-wide dates must not be used as they are.
2. **No report in the 27 issues names Barnstable County.** The nearest were Bristol County and "southeast Massachusetts".
3. **Weather alone cries wolf outside.** Late blight's 18 points were reached at Hyannis on June 28, 2026, and 90 points, five times the line, by September 30. No Massachusetts case was found in the notes; UMass gives 2017 as the last.
4. **Cucumber downy mildew was first confirmed in Massachusetts on September 16, 2026,** in South Deerfield (Vegetable Notes 38:24). An earlier project note gave August 28, from a New Hampshire report that was not opened again here. UMass confirms the state's cases, and on September 3 it still listed none in Massachusetts.
5. **Basil downy mildew** was first confirmed the week of September 17, 2026, two months after its usual mid July.
6. **Tomato leaf mold was in Massachusetts tunnels by June 11, 2026,** eleven weeks before it was seen in House A. Its spores last up to a year, so House A starts 2027 with it.
7. **Gray mold's five wet hours is the shortest figure published.** UMass and Penn State give 8 to 12 unbroken hours for greenhouse crops. He does get gray mold, so House A's 42 nights over 8 hours are untested, not false.
8. **Two sources disagree on basil downy mildew:** UMass has spores forming over 85% humidity, the planner's file at 95% with almost none at 85%. The stricter one is kept.
9. **Allium leafminer and swede midge** are not known on Cape Cod from these sources.
10. **`js/diseaseweather.js` calls cucumber downy mildew too soon in a cool house.** It takes 2 wet hours at any temperature from 46 to 81 °F. Ontario gives 2 hours only from 68 °F, 6 at 59 to 66 and 12 at 50 to 59. House B's wet nights in May 2026 were 61 to 64 °F. The replay uses Ontario's hours; the file is to be mended when this is built.
11. **The walk can name 17 of the 52 outright,** 10 more in part, and 25 not at all. Most of the 25 are field pests: maggots, beetles, leafhopper, fruit fly. A find or a photo of those has nowhere to go yet.
12. **Weather speaks for only two of his five biggest tomato diseases:** leaf mold and gray mold. Powdery mildew is a weekly look, and bacterial speck and spot have no hours published in the pages read.
13. **Four sources disagree on the humidity tomato powdery mildew likes:** 85 to 95% (UConn), 75 to 85% (Ohio), 80% or less (INRAE), and most spores sprouting at 99% (Jacob 2008). So drying a house for leaf mold must not be shown as lowering it.
14. **Speck and spot look the same on leaves** (Ohio State). Neither a photo of a leaf nor the walk can separate them; a green fruit or a lab can.

## Heat sums, checked December 31, 2026
`js/insectheat.js` was run over NOAA's daily record of Hyannis airport, 2015 to 2026, which is another record than the one behind `degree_days_hyannis.csv`.

- **The 65 dates of the five seasons agree:** 50 fall on the same day and 15 a day apart. This proves the sums, not that the insects kept to them: no catch from the farm or the Cape is there to test that.
- **How far off a date is before its time,** each season forecast from the other eleven, with no weather forecast to help:

| Weeks before | Days off on average | Within the earliest and latest date given |
|---|---|---|
| On January 1 | 3.1, 19 at most | 85% |
| 8 | 2.5, 14 at most | 88% |
| 4 | 2.3, 11 at most | 89% |
| 2 | 1.6, 8 at most | 91% |
| 1 | 1.1, 5 at most | 94% |

- **Corn borer's first flight harms corn alone** (UMass: it "affects only corn and not pepper"). Peppers, beans and potatoes are for the second, so the rules name no bed of theirs before it.
- **Seedcorn maggot:** the rules name beans, peas and corn, and onions for the first flight only, when they are seedlings. UMass also names early seedlings of spinach, brassicas, tomatoes and cucurbits; those are not named, or nearly every bed would be.
- **Allium leafminer's 350 is in Celsius.** Penn State's paper and Cornell both give 350 over 1 °C from January 1, and Penn State warns against adding it up in Fahrenheit. Rutgers uses 250 over 39 °F instead.
- **Sources disagree on seedcorn maggot.** Wisconsin has first flies at 200 over 39 °F, UMass the peak at 360 over 40 °F. Flies are about before the peak.

## Weak points
- The words in "look for" are a plain description from the pages and general growing knowledge, not measured figures. They should be matched to the walk's own pictures before a build.
- 23 sources were read only as a search extract, a summary or an abstract; `sources.csv` says which. Open the page before a figure that rests on one of them is built.
- Berries and cut flowers are thinner than vegetables. The UMass pages for carrot rust fly, carrot weevil and broad mite opened empty.
- His own record has no dates but leaf mold's. Until a problem has a first-seen date, no line for it can be tested here.
- The thrips and mite speeds are drawn between two published points; the Septoria points count nights only, so a wet day is missed.
- Hyannis airport is not Osterville. `degree_days_hyannis.csv` has no 2025; the table in `js/insectheat.js` does.
- Not checked: whether NEWA, the cucurbit downy mildew network or UMass allow an automatic reading. Until they are asked, a report is marked by hand.

## Keeping it up
A new season adds its own reports file and a column of heat sums. A figure changes only with a source. A find on the walk stays in `js/walklog.js`; it is not copied here.
