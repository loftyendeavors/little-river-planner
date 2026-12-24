# The bed card and the crop card, design round 11

December 23, 2026, evening. **A drawing. He has not rated it, so build nothing from here.** Round 10 (kept December 22, #1123, #1192) stays the base: its two pictures, its figures in their places, Scout at the foot. This round sets it in tonight's look and draws the states round 10 left out.

**His words.** 8:29 pm: "well also need to address main navigation bar, seperation of categories, the bed card, saving, everything. dont want to leave any stones unturned". On the season bars: "the line near end of pills and lines between are odd and its not clear what you are indicating". 8:27 pm: "remember to incorporate scout and autopilot everywhere appropriate". 8:36 pm: "remember for mobile, farmers have fat fingers". 8:01 pm, on putting off: "simplify more if anything".

| Picture | What is on it |
|---|---|
| `bed-card-1.webp` | A crop in its bed: today, round 10 and now; on the map at true size; before sowing, with drip lines, every figure, "More" |
| `bed-card-2.webp` | The bed itself: three ways to show its year; open ground with what fits; out of use; dry; shared beds, a house bed, a tower, crates |
| `bed-card-3.webp` | Move, copy, split, put off, record a harvest, take out, Undo; the phone |

**Recommended for a bed's year: A,** one track with a list under it. B (the year standing up) fills the card with one bed. C (dates only) does not show how full the year is.

## Kept from round 10, and not reopened

- A pressed bed opens on the crop in it on the map's day. The bed itself is one press further: its name on the crop's card. A bed with nothing in it opens as the bed.
- The season's list of a bed is not on the crop's card. It is on the bed's.
- What shows with nothing pressed; the bed on its side, true to scale, plants as dots; arrows at both ends of a distance; drip lines with their inches.

## Changed

| Round 10 | Now | Why |
|---|---|---|
| Stripes for turnover, a white end grip, a line for the nursery, ticks for the other sowings | One rounded piece, pale then full; "Nursery" named in a dashed outline; the other sowings as one strip and one sentence | His word on the Timeline's bars |
| An unnamed orange line for the map's day | The date on it; the line stops short of the names | Never a mark to guess |
| Figures under the revenue open below the pictures, and scroll | They take the pictures' place | Less scrolling. The longest card is still about 15 px taller than an 842-high window allows |
| "⋯" in the head | Three keys over Scout, the last one "More" | A word, not dots; #1213 needs a place |
| Pulls on the bars | Still there, with no mark; a press on a date does the same | Nothing needs a drag |

**The three keys follow the day.** Not yet sown or planted: Put off, Move. Growing: Take out, Next sowing. Picking: Record harvest, Take out. Always More, which lists everything and says why a thing can't be done today. #1213 said to stop if the button did not fit without moving something: it is a new line of 40 px, so it is his to keep or not.

## Where every control goes

From `js/card.js`, `js/panels.js`, `js/map.js` on main at `9af97a2`, round 10, and the reading of #1192 (its finding 8 names controls that build lost).

| Today | In this drawing |
|---|---|
| **A planting:** photo, name, crop, link to its bed | Head. The link is back (lost in #1192) |
| Variety | The name (laptop); its own line in the whole card (phone) |
| Life bar, dates, "Comes out · next here" | The year and the four dates. "Next here" is the next crop on the track, or "After it" |
| "Find a crop for this bed" | The bed's card: Open, with what fits |
| Pounds, price, revenue | The money line. Price, a bed foot, each thing sold: under it |
| Date and its calendar | Press the date, or Put off |
| Tape lines 1 to 6; their places | Drip lines: "Add", or the inches in the picture |
| Rows, spacings, length, free from | Four figures under the bed; length and "Bed free" under the money |
| Grown for sale, "?" , "as its bed" | Under the money, for a crop; in the bed's second line, for a bed |
| Work: Record…, Take back, "your day", Sown on…, seeds used, late words | "Its work" under the money. A step's ring records it |
| Mark as failed…, Take the mark off, buyers at risk | Take out, "It failed"; buyers at risk under it. The mark comes off on the failed crop's card (not drawn) |
| Share of the bed: length, growing space, rows, mates, Make them equal, Share the bed between them, several varieties | More, Split the bed; Growing space under the money. "Make them equal" belongs in Split (not drawn) |
| Days and yield: days to harvest, harvest days, Use Crop data's days, stand planted in, this planting is for | Under the money. The last two show only where a crop has them (not drawn) |
| In the nursery: seeds, cells, trays, seedling bench, which rows | Under the money |
| Plan a succession of this | Next sowing |
| Send to To place, Remove planting | Take out |
| Crop data | More |
| Season notes (frost, summer gap), To settle 1 of N with its mends | Scout at the foot, one at a time, as in round 10 |
| Sowing n of N | The stepper, unchanged |
| **A bed:** name, garden, size, area, kind | Head: size in feet. Area is left out (Edit layout has it) |
| Add planting, its crop and date form | Add a crop. The form is not redrawn |
| Tape lines, year, "n plantings, free" | Figures, track, the open rows |
| Plantings and openings as rows, "Growing", "Open on" | The list, with "In now" |
| What fits, "+37 more" | The suggestion rows of Forecast; "All that fits" |
| Next: crop on date | The next row in the list |
| Edit layout, Plan a succession here, Water and feed history | Edit layout; More |
| Bed top (Edit layout) | A figure on the bed |
| The figure of the map's lens | Under the name, as in #1123 (not drawn) |
| **Containers:** how many a planting fills | A figure, pressed to change |
| **A tray batch, a bench, a planting waiting for a bed** | Keep the cards they have |
| Right-click menu, Delete, Escape, arrow keys, Shift | Unchanged. The right-click menu holds what More holds |
| A window that only reads; a crop that can't be worked out | The same card without its keys; the card it has (not drawn) |

## Real, made up, not checked

- **Real:** beds, crops, dates, plants, spacings, pounds and dollars, from `map/farm.js` and the reading of December 22. What a move, a split and a failure change was answered by the planner itself (the #1192 build) on the Map agent's copy of his plan; each step was undone. Contessa's four drip lines are his count; the planner's own rule puts them 4 in either side of a row. "5 rows need 48 in" is the planner's own remark about his Donato.
- **The suggestions** are the kept Forecast's, worked out on his live plan. Fennel's figures belong to Extension 2, which is the same size and free two days later.
- **Worked out here:** $280, $3,060 and $1,004 are sums. Lily's $351 and 117 stems are a quarter of the crop's season.
- **Made up, and labeled:** the dry bed and Autopilot's 60 minutes, the harvest amounts, the bed out of use, and that Mocha's planting has been recorded.
- **Dates are chosen:** April 12, July 12 and, for the split, March 1, 2027.
- The live plan was not opened. Changes to it since December 22 are not here.
- **What the app lacks today:** setting one bed out of use (the engine reads `active: false`, no control sets it); soil tests are kept by bed in Water and shown nowhere on the card; a bed's `note` exists in the plan and no screen shows it, so it is not drawn.

## Looked at, outside farming

Links only. Taken: ideas, no artwork.

| Example | Taken | Where it stands |
|---|---|---|
| [Cloudbeds, hotel calendar](https://myfrontdesk.cloudbeds.com/hc/en-us/articles/48372183498907-Getting-Started-with-the-New-Cloudbeds-Calendar) | A room is one row, guest after guest, and "Painting" stands in the row like a guest | A bed's year; "Out of use" as a piece of the track |
| [Things, an open to-do and "When?"](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/) | The thing opens in place; Move, delete and more stand apart from its facts; a few named answers over the calendar | The line of three keys; each action takes the card's place |
| [Airbnb, Trips](https://www.macstories.net/news/airbnbs-redesigned-app-combines-stays-with-services-and-unique-experiences/) | A stay as dated rows with a picture each | The list under the track; idea C |
| [Apple Maps, place card](https://www.macstories.net/news/apple-maps-for-ios-and-ipados-15-and-macos-monterey-the-macstories-overview/) | One line of four facts, label over figure | The four figures, kept from round 10 |
| [Google Maps, iPhone sheet](https://9to5google.com/2025/03/07/google-maps-iphone-sheet-redesign/) | The map stays in sight over the sheet with the place marked | The phone's card, with the bed ringed above it |
| [Flighty, flight detail](https://thesweetsetup.com/flightys-beautiful-design-fast-push-notifications-make-it-one-of-the-best-flight-tracking-apps-on-the-app-store/) | Planned beside changed, in plain rows | "July 12, not November 9" before he says yes |
| [Linear, peek](https://linear.app/changelog/2019-09-23-improved-peek) | A small card that leaves its row in sight | Nothing new; it agrees with the floating card |
| [WebRezPro, a booking's pop-up](https://webrezpro.com/getting-know-webrezpro-interactive-tape-chart/) | What not to do: seven icons to guess, a second page for the rest | Keys are words |

The V&A's page on object labels was read, not looked at. Notion Calendar's event card was not seen: its help page has no pictures.

## Not drawn

Benches, live tray batches, a planting waiting for a bed, Add a crop's form, a failed crop's own card, a perennial stand, a crop that sells two things, a reading-only window, "Other beds" and "All that fits" opened, Move and Split on the phone.

## To make one again

`python3 pic.py bed-card-1 1.27` writes the PNG and lists what spills, what is under 13 px, and on the phone what is under 48 px or closer than 8. `card.js` and `card.css` are the card; `map/` is the Map drawing's code and ground, copied from the branch of its board 4 with two changes: the day can be set, and resting beds are plain. `before/` is the running planner on the copy of his plan.
