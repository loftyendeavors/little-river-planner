# Drawing the farm, round 1 (in progress)

December 23, 2026. A drawing, not built and not rated. Started from the kept walk with Scout (`docs/design/scout-next/round-1` at commit 8b6bcb1, issues #1161 to #1163) and the newest Map drawing (`design/map-board-4`, round 2).

## Today, walked on build 0.494 (`before/`)
- From nothing to a first planted bed: 9 presses (one is a drag) and 3 typed answers. The first screen holds about 300 words and 75 things to press. On a phone a plan cannot be started at all.
- A picture under it, to scale: Add photos, the file, Measure, a drag, the length, Set the scale on top of that.
- Fault: a picture is taken to be 0.1 ft a pixel until its scale is set. A garden drawn before that keeps its middles when the scale is set, so its 2 ft paths became 11 ft (`before/5-first-crop.webp`; beds stand 60 pixels apart, 15 ft at 0.25 ft a pixel, less the 4 ft bed).
- Fault: the Measure card shows the word "null" at its foot before a line is drawn.
- Beds are saved in the picture's own pixels (`bed.px`, `map.ftPerPx`), and another picture is stretched to the first one's size. That is why changing the picture is risky today.

## The idea
The picture says where. The grower's tape says how big. Beds are kept in feet, and the picture is a sheet under them with a place, a turn and a size of its own.
