# Feed and tanks, round 5: the kept page on the shared parts

December 24, 2026. Copies `../round-3/feed.webp`, which he kept. No new idea, nothing built, no controller touched. Board: `feed.webp`, `feed.png`.

`dosatron.js` holds the Dosatron, its tank and the colors in the tanks, as round 3 drew them. They are the picture's own colors, so they are loaded with `//use`.

## Not on the new page
| Gone | Why |
|---|---|
| "Saved", the 3 on Today, the arrow beside 2027 | The shared bar has none |
| Round 2 as "Before", the blue numbers and their 6 notes | They told what round 3 had changed |

New in the frame only: Pests in the row of places.

## Changed by the parts
- **Smaller: a tank with one product shows its weight at 64 px, was 76.** 64 is the largest letter the parts allow. With two products it went from 60 to 64. When Scout asks on the phone it is 48, was 44.
- The phone's title stands left, beside the back key, as on the other pages.
- Mended: "58%" stood on the line of the liquid; it now stands in it.

## Left as it was
- The step of minus and plus is 1 gallon, a guess he has not answered.
- "Thu 15, four in one trip" with 56 lb of 17-5-17: one of the first four, House A, does not use 17-5-17. The words do not say which four. An example, not changed.

## Parts missed
A Dosatron and a tank, a number to set with large keys (`nmb`, `gl`), two tabs on the phone (`tb`), rows on the phone (`pl`), minus and plus as icons.

## Draw it again
`flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/growing/round-5-feed/feed.js 1.12`
