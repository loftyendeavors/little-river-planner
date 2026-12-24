# Print-outs, round 1

December 23, 2026. Design only: nothing in the planner changes. Waiting for his word.

His words: "I also loved the full detail nursery print outs that showed the trays, although the more condensed version was nice as well. proper print outs will be very much important" (9:13 pm). "remember this app has to be easy to scale down and strip entires features off seamlessly and easily" (9:14 pm). Earlier: sowing is read on the phone or on print-outs; he loves how trays and part-filled trays are shown.

| File | What it is |
|---|---|
| `print-sheets-sample.pdf` | Eight letter pages at true size, to print. Print at 100%, not "fit to page" |
| `print-1-nursery.png` | The two nursery sheets and the stakes, before and after |
| `print-2-field-pick-week.png` | Field, Pick and pack, Week, before and after |
| `print-3-printing.png` | The Print key, Scout, the list of sheets, a smaller farm |
| `sheets.js`, `sheets.css`, `build.py` | The sheets, laid out page by page and printed by Chrome. `build.py` also checks for words cut off, type under 9 pt, labels that touch, and that the two nursery sheets agree (11 sowings, 536 seeds, 8 live trays) |
| `board.js`, `board.css`, `board.py` | The boards. Need `build.py` first |
| `gather.py DATE`, `orders.py`, `lib.py`, `data/` | The figures, written by the planner's own functions |
| `before/` | Today's print-outs of the same days, and the made-up tired printer |

## The family

US Letter, upright, black only (color adds nothing yet). Left margin 0.75 in for holes, top 0.5 in, right 0.5 in, bottom 0.4 in. Instrument Sans.

| Points | Used for |
|---|---|
| 24 | The day |
| 13 to 15 | A name read at arm's length: variety, bed, crop, amount to pick |
| 12 | Variety on the one-page nursery sheet |
| 11 | All other words and figures |
| 10 | The crop under a variety on the one-page sheet, so that it fits |
| 9 | Row numbers, column heads, garden names on the map, the foot |

- A black tab names the sheet; the day stands beside it; "Page 1 of 2" is on every page. The foot says when it was printed, so an old sheet shows itself.
- Boxes to tick are 12 to 14 points. White is always empty. Varieties take turns: light gray, dark gray, slanted lines, level lines. Tried on a made-up worn printer: the tones stay apart.
- A block (a tray with its labels, a bed, a day) never breaks over two pages. A sheet that is full starts a second page.
- More than two full trays of one variety are drawn once, with a small tray to tick for each (tested on March 9, ten trays; not in the sample).

## Everything printed today, and what becomes of it

Pages are for the sample days on the made-up farm.

| Today | Pages | Becomes | Pages | Held where, read from | Written on it |
|---|---|---|---|---|---|
| Print sowing report (Nursery) | 2 | **Sow**, trays drawn | 2 | Wet bench, arm's length | Ticks, a line where sowing stopped, name, time |
| Print week list (Nursery) | 3 | **Nursery**, one page | 1 | Clipboard, greenhouse door | Ticks, name, time |
| Print the week (Tasks) | 3; more when jobs are late | **Week** | 1 | Wall, two steps | Ticks, notes |
| Print for the crew (Map) | 2 | **Field** | 1 | Clipboard outdoors | Ticks, notes |
| Harvest sheet (Orders) | 1 | **Pick and pack**, with crate slips | 2 | Field, cooler, truck | What was picked, packed by, crates, received by |
| Order sheet (Seeds) | 3 | Stays, in this look. Not drawn | | Desk | |
| A list to send (Forecast) | 1 | Sent, not printed: its Print key goes. His word needed | | | |
| Nothing | | **Stakes**, with the sowing | 1 | In the tray | |

The chef planning sheet belongs to the chef link and is not touched.

**Left off paper, still on the screen:** the list of everything that stands on the benches (week list); the "done on" column, the varieties and the late jobs of earlier weeks (Tasks' week); "out" date and bed of each sowing (now on its stake); cells of each variety as a separate figure (rows, seeds and seeds a cell say it).

## Starting a print

One Print key on every page that has a sheet, the same panel everywhere. Day or Week; for the Nursery, Trays drawn or One page; the day's other sheets with it; the real pages as preview; Print or Send PDF. The choice is remembered. On the phone the keys that finish are 56 high, all others 48 or more.

Scout: "print Monday's sowing" shows the pages, says what seed is short, and waits for Print. The planner lays out the sheet. She prints nothing by herself.

**For the build:** a browser can print, but it cannot hand over a PDF file by itself. Send PDF needs the PDF made by a small library on the device or by the farm's service. To be decided on the issue.

## Features switched off

| Off | What goes | What closes up |
|---|---|---|
| Towers | Rockwool sheets and their seed, tower rows on Field and Week, tower lines on the map | Sow becomes one page; map numbers start again from 1 |
| Live trays | Their block, their mix, their stakes | The next block moves up |
| Crates and containers | Crates on the map, their beds under "Pick from" | |
| Orders | Kitchen columns and the crate slips. The tab says Pick | The other columns widen; one page |
| Nursery (not a switch today) | Sow, Nursery, Stakes, the Nursery column of Week, "tray 1, sown Apr 7" on Field | Print shows no Trays drawn or One page |

Drawn on board 3 with the first four off. The last row is a rule, not drawn. For the Pick sheet with orders off, the figures are the same made-up orders, to show the shape; a farm without orders takes them from the Forecast.

## Real and made up

- **The made-up farm** (`tests/farm`), not his: every name, bed, tray, seed and date. Counts come from the planner's functions (`LRFTrayMap`, `LRFSowView`, `LRFCrewSheet`, `LRFOrders`). Its seed stock is thin, so most varieties read as short.
- **Made up for the drawing:** the three kitchens and their orders of July 30, passed through the order service's own test; the worn printer; printing times.
- **Not drawn:** the seed order sheet; Nursery by the week (Week covers it); color; stakes on a real stake sheet (the size waits for his choice); more than three kitchens on one Pick and pack sheet; a farm taller than it is wide.
- **Not tested:** a real printer, a real phone's print window.

## Found in the planner on the way (for #189)

- The sowing report leaves out live trays sown that day: on April 19 it says 2 trays and 0.2 cu ft of mix, the Nursery page beside it 10 trays and 1.4 cu ft.
- The crew's sheet calls potato pieces "108 plants" (April 23); Tasks says "108 pieces".
- Tasks' week and the week list can leave a heading alone at the foot of a page.

## Looked at outside farming

| Example | Took | Where |
|---|---|---|
| [Flight progress strip](https://en.wikipedia.org/wiki/Flight_progress_strip) | Each fact has its own fixed place, and empty boxes are part of the form because a pencil will fill them | Pick and pack: Pick, Picked, then a box a kitchen |
| [Orienteering control descriptions](https://www.esoc.org.uk/info/control-description-examples) | A number on the map is a row in the list, in the order walked, on one sheet | Field |
| [Fahrplan](https://muz.li/mcp/showcase/work/fahrplan/), a showcase page on railway timetables | One size for what is looked up, bold only for that, hairlines between rows | Week, Pick and pack |
| [Swiss railways manual, Müller-Brockmann](https://peoplesgdarchive.org/item/17132/swiss-federal-railways-sbb-visual-information-system) | A solid tab and one name beside it, the same on every sheet; hole margin | The head of every sheet |
| [Knitting charts, Brooklyn Tweed](https://brooklyntweed.com/pages/reading-charts) | A cell shows what is done in it; tone tells kinds apart; rows are numbered | Dots for seeds, tones for varieties |
| [NASA's typography for cockpit papers](https://www.smithsonianmag.com/smart-news/here-are-nasas-top-19-typography-tips-180947788/) (read, not seen) | Large lower case for what matters, black on white, no slanted type | 14 point names |
