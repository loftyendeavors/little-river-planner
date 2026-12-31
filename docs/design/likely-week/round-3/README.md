# A likely week for kitchens, round 3 (Dec 31, 2026)

Kept on December 31, 2026, 12:21 pm ("Keep it"; `docs/decisions/2026-12-31-a-likely-week-for-kitchens.md`), and not built yet. Round 2 came back with "slightly more polish". How it works is round 2's, and so is what its README lists for a build to settle.

`stills/polished-2` sets each part before and now; `stills/polished-2-full` shows the whole page on a phone and a laptop.

## What changed since round 2

1. **Season and Week:** one bar to a crop, all one height. Color alone says peak, and the bar fades where the harvest is only likely. This reaches every crop's bar, not only those with likely weeks.
2. **Typing in a likely week:** the amount is the large figure between the two keys, with "We'll tell you by Jul 26" under it.
3. **The amount came in lower:** the amount stands large, and beside it what was asked.

Smaller: "Likely" starts at the left of its band, as it does in Season; an asked week is a plain blue cell without a rule under it; a week whose whole amount the kitchen has says "all yours", not "none left"; on a laptop the crop's photo stays at the top when its card opens.

## Made up, and not checked

As in rounds 1 and 2. Still Ask for 90 was pressed again in this round. Not tried on a real phone, in Safari or with a screen reader.

## Files

`drawing.patch` applies to the branch `chef-link/stage-1`. Serve the build with `../round-1/serve.cjs` and take stills with `../round-2/shots.cjs`. It shows the look and is not the code to build.
