# Seed packets, by photo (December 24, 2026, idea 30)
Drawn, not kept. Look at `seeds.png` (or `.webp`). `flock /tmp/chrome.lock python3 pic.py` draws it again; `python3 photo.py` prints the figures below.

## His words
Idea 30, a 4: "strong concept but youll have to flesh it out more". Both counting and adding by camera. Old, partial and open lots are entered by hand before January 18, 2027. The kept count: "doesn't have to be fractions, more visual". "farmers have fat fingers", "no wordy explanations".

## The idea
Four packets on the table, one picture, then one press each for how full, on that same picture. Each packet is handled once. The press does not wait for the reading: the photo already shows which packet it is, so it also works with no signal. The label fills in variety, size, year, lot and germination.

## Why four at a time
A 12 megapixel picture is 4032 x 3024. Small print is 1.2 to 1.5 mm high and needs about 20 pixels a letter. At 1.2 mm that is 16.8 pixels a millimeter, so one picture covers 242 x 181 mm. Common packets (83 x 114 mm) laid 4 mm apart:

| In one picture | 1.2 mm print | 1.5 mm print |
|---|---|---|
| 1 | 40 px | 50 px |
| **4, two by two** | **20 px** | **25 px** |
| 6 | 15 | 19 |
| 12 | 10 | 13 |
| 150 | 3 | 4 |

Four just reaches it at the smallest print, with no room to spare. Large packets (4.5 x 6 inches): two. One photo of everything can't work.
- **A live picture inside a web page is often smaller than a photo.** At 4K (3840 x 2160) only two packets fit at 1.2 mm; at full HD not even one. So the page must get the phone's full photo, or it is two at a time (75 pictures), or the phone's own camera opens (three presses a picture in place of one, and no green outlines).
- **Each packet is cut out of the photo before it is read.** Reading models shrink a large picture, which would undo all this.

## When it asks, and when it doesn't
| What it finds | What happens |
|---|---|
| Matches one entered lot (variety, size, year) | That lot gets what is left. Not asked |
| The entered lot has no year (65 of them) | The packet's year is filled in. Not asked |
| Matches an order on the way | The order is cleared, so it isn't counted twice. Not asked, not drawn |
| Germination can't be read | Left empty. Not asked |
| A lot down to two readings | Asked, with the piece of the photo. Otherwise left empty |
| Not in his varieties | Asked: add it, one of mine, leave it out |
| Another year than the one entered | Asked: a second lot, or the same seed |
| Same lot in two photos, just as full | Asked: one or two. Differently full: two packets |

Later leaves a question for the end. Undo takes back the last press while counting, and the whole count at the end. "9 packets were in no photo" catches lots entered at full size that are gone.

## 150 packets: estimates, none timed
| Way | Presses | Minutes |
|---|---|---|
| Photos: 38 pictures, 150 levels, 12 questions | 200 | 15 |
| The same through the phone's own camera | 276 | 18 |
| The kept count, unsorted pile (4 letters, the row, the level; the year on 65) | 965 | 24, without lot or germination |
| Typing every field | 3,600 | 56 |

Assumed: 12 s to lay out and shoot four, 2.5 s to look in a packet and press, 6 s a question, 0.35 s a key, 1.2 s to read one field. One packet in 12 asks something: a guess. A pile already in A to Z order makes the kept count nearly as quick as photos.

## Real and made up
- **From his plan, through the earlier Seeds rounds:** varieties, crops, packet sizes, suppliers where shown, seeds to sow and first sowings; 159 rows, 47 short.
- **Made up:** all lot numbers and germination, some years, Cannes Mix's and Kardinata's packet sizes, Kardinata's 2026 lot, Chameleon's sowing date, Shishito, that Deltastar's two are both full, every level pressed, and the totals at the end (9 short is the kept count's example).
- The packets are plain white with labels set for this drawing, to scale. No company's design is copied.
- **Before** is cut from `../../rating-board-3/round-4/seeds.webp`.

## What the planner needs
- The phone's full photo from inside the page, and a check of size and sharpness before the shutter goes green.
- Finding the packets in a photo and cutting them out, on the phone, with no signal.
- A model that reads print from a picture and says how sure it is of each letter; two readings where it is not.
- Matching to a variety, a lot and an order; a lot number, germination and photo piece on the seed lot, if they aren't there yet.
- Photos kept on the phone until read, then dropped. One Undo for a whole count.

## Weak
- Untested. Before building: photograph 20 of his real packets, four at a time, on his phone. Glare on foil, handwriting and faded ink are not drawn, and his real packets may carry the lot on the back; the camera asks for the side with the lot up.
- Seed bags and large packets are only named, not drawn. Several unopened packets of one lot are each laid down.
- It changes the kept count's foot: Find, Add one and Photo stand where Find a packet and Add one were.

## Settled
A lot number that can't be read is asked only when it is down to two readings; otherwise it stays empty (main chat, December 24: too small to bring to him).

## Needed from him before a build
Twenty of his real packets photographed four at a time with his phone.
