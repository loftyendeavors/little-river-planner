# A likely week for kitchens, round 1: three forms (Dec 31, 2026)

Picked on December 31, 2026: **an amount in each week** (form 1). Round 2 polishes it.

Look Back at the Forecast (#1701) advises how far ahead a crop can be promised. A kitchen's page knows only an amount for a week or none, so a week beyond the promise has nothing to show. These drawings call it "Likely" and differ in what a kitchen can do there.

| Form | What a kitchen does in a likely week |
|---|---|
| 1 | Types an amount for each week, as in any other week |
| 2 | Types one amount for all the likely weeks |
| 3 | Ticks the weeks it wants, with no amount |

A week is likely when it is further off than the crop is promised and has a harvest. The rule moves forward a week at a time.

## Made up, and not checked

- The promises are invented (cucumbers two weeks, bush beans three, tomatoes four): no season has been recorded yet. The harvests are those of `chef/fixture/wicked-oyster.json`, and the amounts typed are examples.
- Not tried on a real phone, in Safari or with a screen reader.

## Files

`drawing.patch` applies to the branch `chef-link/stage-1`; `?form=1`, `2` or `3` picks the form. Build `chef/` as its README says, serve it with `serve.cjs` (its first line gives the command), and `shots.cjs` takes the stills. It shows the look and is not the code to build.
