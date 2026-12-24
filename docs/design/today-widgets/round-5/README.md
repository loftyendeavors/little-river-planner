# Today and its widgets, round 5: the work, and the farm beside it (December 24, 2026)
Drawn, not kept. Look at `today.webp` (or `.png`). Draw it again: `flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/today-widgets/round-5/today.js 1.12`.

## His words
- Round 4, 1:09 pm: Change, "polish the padding / way the widgets fit together and do another iteration".
- Before: "I like this concept, should probably go hand in hand with scout, polish more"; "pending tasks and suggestions for action matter more than weather".
- 5: the dial with the suggestion on it, numbers tied to a list, work leads. 4: a bar a crop, the driest zone by day, benches from above, projected revenue.

## Which drawing it starts from
| Round | Better at | Taken |
|---|---|---|
| 1 | The day's totals with photos | The totals, now on top of the list they add up |
| 4 | Which widgets, their order, a figure as the title, Scout in one line | The base |
| 2, 3 | Nothing he liked: a picture for each job, the list in a drawer | No |

## What changed from round 4
- **One work card in place of two stacks:** three totals, then a line a job with its photo, amount and how far it is. What is late is on top. The lines share the height, so 8 jobs fill it.
- **The screen is full and closed at 1707 x 842:** three columns, all ending on one line, 12 between cards.
- **The lower widgets are a page of their own, "Rest of the farm",** one press from the date, with the count of what needs him. Seven widgets, whole on one screen. The key "Whole week" became the third word there.
- **The calendar bar is a 48 px strip.** Its little pictures became words: "2 late", "8 jobs".
- **New:** crops that run out, on the year, with the weeks that are missing drawn in place; the hours House A's leaves were wet; open beds as beds.
- **Gone:** the map strip and its list (the Map is drawn elsewhere, and its four places are on the widgets).
- **A short day:** the list goes on to the next sowings. January 11 has no job and no hole.
- **Arrange:** a widget is on the day or on the rest of the farm. Drag, or "Bring here" and "Put away". No sizes: the page fits them.

## Mended after the first drawing: crops that run out
The card said to sow radish on July 8. The planner's own library keeps radish (June 15 to August 20) and turnips (June 20 to August 20) out of the heat; carrots and bush beans have no such days.
- Weeks left out for the heat are a quiet outline, "too hot". Only the others are orange and counted, and on July 8 only those still ahead.
- July 8: carrots 6 weeks, turnips 9, radish 3, bush beans 4. January 11: 6, 9, 6, 4.
- **Carrots lead,** the beans being his open question. Sown July 8 in North 10 (open all season), the first pick is September 4: 9 days sooner than September 13, so the hole is shortened, not closed. In January the sowing is June 5, picked August 2 to 31.
- All worked out in `today.js` from the forecast and bed table; the engine adds no days for the season.
- The phone never showed this card: it comes under the four lines drawn.

## The other arrangement, and why it lost
The work as three blocks (pick, set out and sow, late) above a row of three widgets, the dial at the right. Its blocks had holes with one or two jobs and broke past three, and the farm's cards were too low.

## Real and made up
- **His plan:** jobs, amounts, the week's forecast, seed, open beds, crops that run out, benches, projected revenue, 8 of 47 prices confirmed, January's sowings. Carrots at 58 days to the first pick, 29 days of picking, are his Gold Star sowing's (North 14, April 19).
- **His house, 2026:** the wet hours of the seven nights to July 8.
- **Made up:** temperatures and settings, the lines with doors shut and open, water, what is picked or late, Harbor Café's order, the thrips, the walk's finds.

## Weak
- Seed stands on the job's line and again on the rest of the farm.
- A day with more than 8 jobs scrolls inside the work card; not drawn (April 12 has 14).
- Many orange marks on July 8, because the example has five things wrong at once.
- The planner cannot yet work out what open doors do to a house's peak, or split a catch-up over days. Both need a rule before a build.
- Whole week, an alarm, arranging on the phone and the phone's widget opened second are not drawn.

## Parts missed, drawn here
`tot` (a total with its photos), `band` (a temperature on the range it is held in), `gapW` (a season with the missing weeks), `bench` (trays from above), `water` (days against a floor; `cols` only marks what is over a line), a week strip (`places` restyled), a phone line with a photo or icon (`ln1`).
