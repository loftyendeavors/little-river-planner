# Step 1, agent run: calmer rows

December 24, 2026. **Run 1 sent to him; not answered yet.** The main chat's reading: better than round 8 at garden size, worse zoomed in (the marks look like a ruler). `bed-board.webp` (the same picture, smaller, in `bed-board.png`). One direction, nothing to choose between. It starts from `../step-1-round-8`.

His words: "C2 is good, but I still want more polish on how rows are represented in beds, shape, look, etc."; then "tending towads your pick on map soft bands, keep improving and iterating"; then "assign agent to continously iterate and improve the bed design".

| Pass | What was wrong | What was tried | Result |
|---|---|---|---|
| 1 | Row ends at different heights looked cut off; bands shaded like tubes; tomatoes thin as rails | Flat strips, all starting and ending on one line, small corners like the film's beds, as wide as `SPREAD` says. Zoomed in: the strip cut into one piece per plant | Strips kept. Pieces thrown away: they look like film sprockets |
| 2 | Bands too strong against the bed; cucumber strips ran to the bed's edge | Softer green, an even margin inside the bed. Zoomed in: the same strip with a short mark at each plant | Kept |
| 3 | Marks might look like a ruler; photo tight against the rim; rows tight on the number | Strip that swells at each plant; more rim; more room at the foot; "4 rows, plants 10 in. apart" under the crop | Swelling thrown away (turned table legs). The rest kept |
| 4 | Marks a little hard | Lighter marks; all gardens drawn | Kept |
| 5 | Onions, carrots and radishes still striped; growing green greyer than the film's | Close rows drawn fainter; growing green set by samples from the film; wider line in split photos; number freed on level beds | Kept |
| 6 | Are open rows read as open? | The open part of the bed all white | Thrown away: loud, the bed looks chopped up |
| 7 | The same; and a shared name did not show which beds it covers | Open rows as white outlines; a thin line from the name over all its beds | Outlines thrown away (wiry). Lines kept |
| 8 | Open rows; "Radish" said three times beside the level beds | Soft white strips as wide as a planted row; Radish said once | Kept: this is the board |

**His record** (plan as read December 21, through the planner's engine; `plan.js` is unchanged from round 8): beds, crops, varieties, dates, number of rows, their places, spacing in the row.
**Estimated, not his record:** `SPREAD` in `bed.js`, how far each crop spreads, unchanged from round 8. It now matters more, because wide crops are no longer held to a thin band. Widths are also limited so strips do not touch or leave the bed: cucumber is drawn narrower than its estimate.
**Drawn, not measured:** rows are squeezed a little across the bed for a margin, and plants along it, since photo and number take room.

**Still weak**
- Five close rows (onions, radishes) are quieter but still lines. On the palest bed (North, bed 7) they are faint; not tried on a phone or in sun.
- Cucumber's two rows still stand at the bed's edges, as in his plan, with an empty middle.
- Open rows in a bed being picked (North, bed 2) look pale green more than white.
- Zoomed in, beans and onions have many marks and can look like a ruler. Marks no longer show each plant's size, as round 8's rounds did.
- Photos are 168 px and soft when zoomed in.

Again: `python3 shot.py`, or `python3 shot.py north|south|close|more` (writes to `/tmp`). The WebP is saved from the full drawing at quality 90 with Pillow; the PNG is then made smaller (2050 px wide) to stay under 3 MB. Look at the WebP for finish. `was-8.webp` is cut from round 8's own drawing.
