# The sign-in page, round 5

**Kept** December 31, 2026, 4:45 pm (#1796). One page with large words over a farm that moves. Its keys change in place, so there is never a second screen to find.

| Who | What they see | What they press |
|---|---|---|
| A new grower | "See the Season Coming" | Continue with Google, or Use Email; then where the farm is |
| Someone back on their own device | A greeting | Open My Farm (Face ID, a fingerprint or Windows Hello) |
| A known grower on a new phone | Their email | The button in the email, or its six numbers |
| A helper with an invitation | "Joshua Invited You" | Join |

No passphrase, no recovery code, no link to type.

## The rounds

1. A sign-in card over the season painting: "this need serious refinement!"
2. Three rough forms; large words on a hero picture chosen, which "can be stunning, visual, dynamic, animated".
3. Beds drawn live in the browser: "much more beautiful and detailed", with greenhouses, Blender allowed.
4. A farm modeled in Blender: "This is very cool please enhance it further though".
5. This one: people at work, open hoop houses, a bridge, sails and a lighthouse, fuller trees, rendered on a graphics card, and new words.

## The files

- `farm.py` models and renders the farm: `blender -b --factory-startup -P farm.py -- --gpu --dense 6 --samples 384 --time dawn --shape wide --width 2560 --out wide-dawn.webp`. Times are dawn, day, dusk and night; shapes are wide (2560) and tall (1290). It needs scipy the first time, for the land. The kept eight took under 7 minutes on an RTX 4090.
- `maps.py` turns a run with `--passes` into two small maps, one of nearness and height, one of water, wind and houses.
- `renders/` holds the eight pictures and four maps.
- `film.js` moves them: sunrise, water, mist, wind in the tall plants only, bloom, sharpening, and the flight to the houses on the way in. If the camera or the boat moves in `farm.py`, `SHAPE` in `film.js` moves with it.
- `page.html` is the page, and `build.py` puts it into one file.

## Checked, and not

Every story at five sizes from 360 x 600 to 1920 x 1000 in Chromium, with no errors and nothing out of place; with motion reduced it is still, and without WebGL a picture stands in. Not seen on a real iPhone, in Safari or on a real graphics card. Google, Face ID and the emails are drawn, not working.
