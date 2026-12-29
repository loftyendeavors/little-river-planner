# A first pick counted by winter light, round 2 (December 28, 2026)

**Kept** (review book, December 28, 2026, 5:23 pm) and built in `js/winterlight.js`. #351. The estimate, its sources and its limits are in `../README.md` and have not changed.

**The ask** (review book, 3:37 pm, on round 1): "Yes to this but still needs more visual polish".

Drawn on the Map's one card (`docs/design/screen-review/round-1`, kept the same day), because the two cards of round 1 are going.

- **On the card:** a row of its own right under the bed's year, on the same scale of months, so the likely days stand under the plan's. They are a soft shaft of light, strongest on the likeliest day, because a range has no hard edges. Where the plan falls outside them, the row says by how many days, in orange.
- **Pressed, the card turns to "Likely First Pick":** the year's daylight as a hill, low in January and high in June, with the sowing, the planting, the first 12 weeks and the likely days on it. Under it the estimate and the plan side by side, each with what it is counted from, then whether they agree and that no date in the plan moves.
- Any other crop, and a tomato sown from April to September, has no row.
- In a window under 800 px high the picture of the bed is 112 px high instead of 148, so the whole card fits.

*Real:* every date and figure is read off the planning engine, and the hill is the sun's own curve at the farm's latitude. *Made up:* the farm, the variety and its photo; one House A bed is put on the days shown.

**Tried and dropped:** the likely days as a peak. It looked like a spike, and its top says more than the estimate knows.

**Weak:** a still of each state, not a card that can be pressed. Not tried on a real phone or with the keyboard. At 320 px wide the name takes two lines and the card scrolls.

**Pictures:** `phone.webp`, `phone-why.webp`, `computer.webp`, `computer-too-early.webp`. To make them again: `node shots.cjs <app folder> <pictures folder>`, the app folder from `sh tests/setup.sh`.
