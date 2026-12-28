# Behind the Map: four new pictures, round 1

Issue #1574. Four pictures as further choices behind the Map. Not approved: nothing is built before a "keep it".

| Picture | In `art.js` | Strength | Ground's light |
|---|---|---|---|
| Lily pads and a small boat | `pads` | 0.75 | 0.75 |
| River valley | `valley`, with `{"mist":"#4d8f7c","sky":0.1}` | 0.62 | 0.70 |
| Carved swell | `swell` | 0.62 | 0.72 |
| Woods from above | `woods` | 0.75 | 0.75 |

- Each is drawn by code from a fixed chance, so it is the same every time. Nothing in them is taken from another picture.
- **The ground** is the picture itself, blurred and darkened; the picture lies over it at its strength and steps back where words stand, as the terraces do.
- **Contrast** of the smallest white words on it, at 1707 wide on the made-up farm: 4.6 at the least (pads 4.7, valley 4.6, swell 6.1, woods 6.4).
- **Time to paint** at 1707 by 960, two points to a pixel: 1.9 to 2.4 seconds here, all four at once. A build paints them in the painter's thread.
- **Not tried:** a phone, a very wide screen, the owner's own gardens.
- **To see them:** `sh tests/setup.sh`, then `node docs/design/backdrops/round-1/behind-the-map.cjs '[["pads","pads",{},0.75,0.75]]'`. It writes `/tmp/map-pads.png`.
