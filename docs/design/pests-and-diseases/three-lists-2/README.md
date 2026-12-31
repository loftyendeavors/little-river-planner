# The Pests page as three lists, round 2: large photos

**Kept** on December 31, 2026, at 12:46 pm; the build is the page itself. Issue #1307. The owner picked large photos of the signs from the three rough forms of round 1 (December 31, 2026). This is that form drawn in full, over the planner's own Pests page, on the owner's plan for Monday, May 3, 2027.

## What changed since round 1

| Roughest in round 1 | Now |
|---|---|
| The onion tile showed onions, not the sign | A picture of the sign: a row of white dots near the leaf tip |
| The page stood apart from the pest record (#1551) | It is one page with it: the season and What Was Done stand under the photos, unchanged |
| Wide gray keys that looked like empty fields | The rows and keys Do Today already has |
| "Not before May 27" for a maggot | "Flies peak about May 30". The published sum is for the peak, and the first flies come before it |

- A photo opens large, with how to look and two keys, Found It and Nothing There. A photo that was answered is ticked.
- A quiet day says so, and names the next look.

## Made up or not checked

- The spring of 2026 at Hyannis airport stands in for 2027. The dates say when to look, not that a pest is there.
- The pest record is an example, held in the window and never saved.
- The onion picture was made with Figma AI, as the walk's own problem pictures were (file `37IH7940kGHyxGSSatOaAL`, frame 17:2), from [Cornell's description](https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/allium-leafminer). Allium leafminer is not known to be on Cape Cod.
- Not seen on a real phone. Looked at 360, 390, 1280 and 1440 px wide: nothing cut, no key under 48 px on a phone.

## What a build must settle

- Which looks a day gets, and how many. They are chosen by hand here.
- How long before the peak the cover is asked for, with a source. Cover is of use only on ground where the pest did not overwinter.
- Found It goes on to the record's own page for a find (how many, which beds, a photo). The drawing only ticks it.
- Where a cover is kept: the record has looks, sprays and releases, and no covers.
- Pictures of the signs of the other field insects.

The build settled them; `docs/decisions/2026-12-31-pests-page-large-photos.md` names each choice. The cover comes as its own change.

## To run it

`NODE_PATH=$(npm root -g) node shots.cjs <copy of the app> <folder for the stills>`, with `SCALE=2` for stills that are shown and `W=390` for one width. The stills are not kept here, because they hold the farm's own crop photos.
