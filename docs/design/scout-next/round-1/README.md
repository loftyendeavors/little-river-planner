# Scout next, round 1 (Dec 22, 2026): not kept yet

A drawing on the real planner (build 0.449): Scout in one place, for a farm that is running and for a new grower. Nothing here is built into the app.

- `scoutnext.js`, `scoutnext.css`, `photos.js`: the drawing. `build.sh` makes the two pages (paths at its top are the ones it was made with).
- His plan is not here. The copy is made by the project doc `claude/crop-card-preview-plan-2026-12-22.cjs` (arguments: the repository, a made-up plan, the output folder), then `trim.cjs`.
- `walk_*.py`: the walks it passed, at 1440 x 900 and 390 x 844 (any argument) in Chrome.

Things the builder should keep:
1. What is talked about and what is open on the map are the same planting. The first try moved bed 4 when bed 5 had been asked about.
2. `seed_stock` cannot answer for two varieties with one name (Deco Jaune is in his library twice), so the list counts by the variety's own id.
3. The map has to treat Scout's panel as a card, so the ground being talked about is never under it.
4. "Early" is the engine's own warning and date (`warnings`), read by a pattern here; the build should get the date from the engine.
