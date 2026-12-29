# Water, Fertility and Health on the Map, round 6 (December 29, 2026)

**Sent back** (the project's chat, Dec 29, 2026, 2:36 pm; review book, page 235): "Still don't love any of these I'm sorry. Like seeing it per bed". Drawn again in `../round-7/`. The page itself is approved (round 3); this round was only how the beds look.

**The ask** (review book, Dec 29, 2026, 2:16 pm, on round 5): "I'm sorry to say but these need another revision, reference our design library".

**What changed from round 5**

- **One gauge for each watering zone, not for each bed.** Beds on one valve have the same water, so they are one shape, with fine lines where the beds part. An open bed between them parts the shape.
- **One large figure,** the percent left, with "Dry Now" or the day under it. It stands in the color, or above it when little is left.
- **A pale empty part** and a color that runs from dark to light, in place of the dark slot.

**The three looks**

1. **Filled blocks** (advised): the zone fills up to what is left, with a thin line where it needs water.
2. **Rings:** the zone is one solid color, with a ring and the figure in the middle. Quickest to see which zone is in trouble; least like water in a bed.
3. **Small bars:** each bed is a column of fine bars lit up to the level. The busiest.

Everything else is as in `../round-3/README.md`: orange needs somebody now, pale is this week, deep is fine, the percent on the cards, and Health.

**Made up:** the farm, the week, every fertility figure and every find in Health. The water comes from the planner's own watering week for that farm.

**Weak:** a very narrow zone has no room for its percent. In a small zone at 1280 wide the figure can touch the thin line. On a phone a tile shows only the level. Fertility has no figures to stand on yet. Filled blocks were looked at 1707, 1280 and 402 wide, the other two at 1707 only; not tried on the farm's own plan or a real phone.

**Pictures:** `blocks.webp`, `blocks-card.webp`, `blocks-fertility.webp`, `blocks-phones.webp`, `rings.webp`, `bars.webp`; Health is `../round-3/health.webp`.

**To see it work:** `git apply docs/design/map-water-health/round-6/drawing.patch` on commit `7d6c5fa2`, open the practice copy on July 12, 2027, and choose Water, Fertility or Health on the Map's first key. `state.look` in `js/mapcare.js` is `slab`, `ring` or `notch`. The patch is a drawing and is not for merging.
