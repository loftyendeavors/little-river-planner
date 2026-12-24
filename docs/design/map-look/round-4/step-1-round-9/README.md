# Step 1, ninth round: how a row looks zoomed in

December 24, 2026, noon. Drawn by the main chat. **Sent to him, waiting for his word.** `bed-board.webp`. Starts from `../step-1-agent-2`; garden size is unchanged.

His three answers came through blank in the new chat, so the open question (dots or not) is drawn side by side:
1. A dot for each plant, as on the last board.
2. One row, wider at each plant. Tried shallow (a shaky line) and deep (turned table legs; beans look like a saw).
3. **Recommended:** a plain row at every distance, the spacing in words above the bed. It is also the only one that does not need to know when plants have met, so the estimated `SPREAD` then sets only how wide a row is drawn.

`PLANTS` in `bed.js` is `dots`, `wave` or `strip`.

**The empty rows beside the snap peas (bed 2) and Aji Dulce (bed 9):** his plan records them as empty. Both plantings are saved as 1 row of 3, the middle one, with 12 in. between rows (`bedLayout` in `../../../successions/round-11/core.json`, plan as read December 21), and nothing else is planted in either bed. So the white rows stay unless he says the plan is wrong.

Again: `python3 shot.py`, or `python3 shot.py ways|north|close` (writes to `/tmp`).
