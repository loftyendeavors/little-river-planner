# Climate: Season, coming week and doors (#826, #824)

A drawing for the owner's keep, December 21, 2026. Not built. Open `index.html`.

- **Season** is a new tab on a house's page: eight readings of the season, one sentence, one figure, one chart and one action each.
- **Coming week** and **Doors** join the Readings tab. One line a house goes on the Climate main page.
- Season and coming week use House A's 2026 record from `docs/data/houses-climate-2026/`. The two weeks are replays by the rule in #1008, with "Show what came". The weather used is what came, not a forecast issued beforehand.
- Door states, times and the routine are made up. The gust figure is the forecast for December 24, 2026.
- The style is `docs/design/water-and-steering/STYLE.md`.

## The owner's answers, December 21, 2026, 1:21 pm

- **Coming week** and **Doors**: approved as drawn in `index.html`.
- **Season**: approved, except the leaf mold chart: "I hate the look of the damp enough leaf mold chart, it needs serious improvement".
- **Round 2** (the damp chart as one line in a zone): 1:31 pm, "getting closer on this info display, please sharpen it up more. think, what info does the user most want to see? I like the increased visual simplicity but it needs more thought".
- **Round 3** (the house against what was possible): 1:38 pm, "one more iteration, more distinction between current conditions vs predict with changes. couldnt you also represent all the houses on one chart if needed? just want this simple intuitive and streamlined".
- **Round 4** is `season-round-4.html`, waiting for his keep. Three changes to make; bars for every house say how much, one house's line says when. **Solid is 2026, what happened. Hollow green is 2027, if the change is made**, as on the water charts. Its figures: `season-round-4-figures.py`.

### The estimates in round 4
- **Vent at dusk:** a vent open a little clears half the extra damp (one air change an hour becomes two). A newer closed greenhouse leaks 0.5 to 1.5 air changes an hour (University of Wisconsin Extension); two to three an hour is the usual winter rate for humidity (UF/IFAS AE030). Not measured in these houses.
- **Shade:** the energy a cloth keeps out is about half its shade rating (UMass Extension, shade for cooling greenhouses), so 50% shade takes a quarter off the rise over outside. Only on days over 90 F.
- **Morning heat: a correction.** The controllers keep standard time all summer. By farm time House A's morning rise was at 4 am from June to October, not 3. The hour grids in `docs/data/houses-climate-2026` are in the controller's time, so "347 h before sunrise, about $1,371" in `index.html` is too high. Starting an hour before sunrise saves about 60 h, $240.
