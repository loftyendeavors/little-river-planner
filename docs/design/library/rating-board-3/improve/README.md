# Board 3, the improvement round

December 23, 2026, evening. He asked for "a round of improvement" on the five redrawn pieces (`../redraw/`). Each picture shows before and after side by side, the changes numbered. **Nothing here is kept yet: waiting for his word on each.** Only the shaded months are kept (#1269).

| Picture | Goes on from | What changed |
|---|---|---|
| `cal.webp`, the calendar bar | B, which he chose "but it needs improvement" | The heading names the pressed day and counts its jobs. "Week" is a key on both, green when pressed. Blocks one line high on the laptop, two and two on the phone, photos kept. Drawn: today, partly done, finished, late, free, one kind, all six kinds. A press on a block goes to those jobs. Heading, dates and work together: 221 px on the laptop (286 before), 291 on the phone (371 before) |
| `crops.webp`, the crop list | B, the sheet slides out beside the list | Every figure of today's sheet; the price typed again, with its unit; the open list keeps price, plantings and season; the circle for a confirmed price; months named and shaded |
| `delay.webp`, putting off a job | As drawn | The phone's card fits one screen, its keys at the bottom. Red only for a day that doesn't fit. Asked: two presses always (recommended), or #1239's one press where no amount changes |
| `forecast.webp`, Forecast | A, every figure stays | Four cards become one line; a gap of three weeks or more is said in its own row and can be hidden as on purpose; shaded months; the arrow to varieties, Orders and "?" back. 17 crops on a screen (15 before) |
| `timeline.webp`, Timeline | B, each garden says where its room is | Shaded months; every bed's bar names its variety; the comes-out mark, − and + and Openings list back; houses, towers, crates and live trays drawn; towers stand in the groups planted together. 20 beds on a screen (21 before, a section heading is back) |

**The same on all five** (`sys.css`): heading 30, keys 40 (44 on a phone), chips 36, page 24 and cards 12 apart on a laptop, page 16 and 8 apart on a phone.

**What is real.** `../redraw/data.js`, and what was read again on December 23, 7:20 to 7:35 pm on the laptop, looking only (content key `r9clix-14qiixp-tejh` before and after): the houses' beds and openings, the towers' plantings, the crates, the live trays a week, the eight confirmed prices, Lettuce's whole sheet. The last two rounds of Tower Row 1's third group are filled in from its 28-day rhythm. Made up: what is ticked or late and which day is Today, in `cal`. Four lettuce varieties stand as a letter because the drawing has no copy of their photos.

**To make one:** `python3 pic.py cal [scale]` writes `cal.png` (not kept) and `cal.webp`, and lists what spills. `python3 before.py` pictures the versions they go on from into `before/`.
