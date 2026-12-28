# Seed by photo, a bin at a time, round 1 (December 28, 2026)

Answered "Change" (Dec 28, 2026, 11:48 am: "cool concept, needs more visual polish and thought"); round 2 follows. It was in the review book as "A bin of seed in one photo". Part of #1384. It takes over from the drawing of December 24, which had four packets a photo and a press on every packet.

**The ask** (owner, Dec 28, 2026, 11:37 am): "id really like to use my meta glasses, take a whole crate or bin of seeds, spread them out on table and do them through visual photo ID as quickly as possible". And at 11:39 am: "we can weight if needed, would prefer close enough visual estimates".

**The page's question:** what is really in the bins, against what the planner has?

## The way recommended
1. Four printed cards lie across the table: Full, 3/4, 1/2, 1/4. A bin is tipped out and each packet laid under the card for how full it is. That is the only step per packet, and no press is owed.
2. One photo a bin, from about a foot above, with the glasses or the phone. No talking, no app open.
3. All the photos are chosen at once in the planner. The packet's own code and print say what it is; the column it lies in says how much is left. An amount from a column is kept as an estimate and shown as "About 500".
4. One page at the end: what it couldn't read, what is on the list but in no photo, what is new, what matched. One key saves it all, one Undo takes it back. A lot in no photo is kept as it is until "None left" is pressed, and only crops whose bin was photographed are checked for missing lots.

The four levels are the ones Count seed already uses (`COUNT_LEVELS` in `js/seedlib.js`).

## Why not another way
| Way | Verdict |
|---|---|
| The whole table in one photo | No. Print and codes stop reading below about 400 pixels a packet |
| A slow video pass | No. A frame has fewer pixels than a photo and is blurred by moving; nothing is gained over one photo a bin |
| Saying each packet aloud | No. It is per-packet work, and lot numbers are what speech gets wrong |
| The planner reading the glasses' camera live | Not possible from a web page today. Meta's toolkit is for phone apps, gives at most 720 x 1280, and its public release was not open in the latest sources found (October 2026) |

## What was tested, and what wasn't
On six of the owner's packets (four Johnny's, two High Mowing), photographed with a phone, shrunk and softened by software to stand for a smaller or worse photo. Free programs only: zxing for codes, Tesseract for print. Both can run in the browser, so no photo leaves the device and nothing is paid for.

| Packet's width in the photo | Codes read | Name, lot and germination all read |
|---|---|---|
| 600 pixels, sharp | 6 of 6 | 6 of 6 |
| 600 pixels, slightly soft | 6 of 6 | 3 of 6; lot 6 of 6 |
| 400 pixels, sharp | 6 of 6 | 2 of 6; lot 5 of 6 |
| 400 pixels, slightly soft | 3 of 6 | 1 of 6 |

So the aim is 600 pixels a packet: about 12 packets of 83 x 114 mm in a 3024 x 4032 photo.
- **Not tested: the glasses.** No source gives how close they focus. With the 100 degree view reported for the Gen 3, taken here to be corner to corner, 600 pixels a packet means about 12 inches away and 400 means about 17. If they are soft that near, the phone does the same job with the same cards.
- **Not tested:** foil, handwriting, pellet bottles, brown envelopes, iPhone Safari, the time it takes on a phone (a packet took 1 to 2 seconds on the test machine).
- **A danger found:** read loosely, one packet took the germination of the packet beside it. The build must cut each packet out by its own edges before reading, and leave a value empty rather than guess.
- A variety the planner can't match is asked once; its product code is then remembered.

**Pictures:** `phone.webp`, `computer.webp`, made by the planner itself on the made-up farm with `seedphotos.js` and `photos.css`. The drawing reads no photo and saves nothing.

**Asked of the owner:** one photo of one bin with the glasses, from a foot above, and the same from a foot and a half.
