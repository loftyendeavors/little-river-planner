# Water, Fertility and Health on the Map, round 9 (December 29, 2026)

**The drawing to build, and the last one.** Round 8 was approved with a note (review book, page 239, Dec 29, 2026, 3:10 pm): "Excellent progress one more polish and let's roll". This is round 8 with that polish in it, shown on page 244; nothing more is waited for.

**What changed from round 8:** the beds on the Map are as they were approved. Everything else that shows water now has the same shape: what is left stands inside its pale ground, with the ground showing all round it.

- **The cards** along the foot, and the list on the phone: the small gauge.
- **The week a card opens:** each day's column, with the line where the zone needs water still across it.
- **The beds in the phone's tiles,** which in round 8 were only lighter.

Only `css/page-map.css` differs from round 8's patch.

**The look, in short**

- Each bed on its own. The water stands as high as what is left in its soil, about a sixth of the bed's width in from each side and from the foot; the rest is the bed as the Map always draws it. Nothing else lies on a bed: no line, tag, box or figure.
- Deep blue is fine, light blue runs dry this week, orange is dry now. Fertility says the same in greens and orange. Beds without a valve, and open beds in Fertility, are plain.
- "Dry Now" in orange, or "Dry Tue", stands beside the garden's name; where there is no room, "Now" or "Tue". The percents are on the cards.
- On a phone each tile shows its beds the same way, with "Now" on the corner of a garden that needs somebody.

Health, and what a card says and opens, are as in `../round-3/README.md`.

**Made up:** the farm, the week, every fertility figure and every find in Health. The water comes from the planner's own watering week for that farm.

**Weak:** beds on one valve show the same level, because water is worked out by zone. A bed can stand at 84% and still run dry on Tuesday; the reason is on its card. An opened garden still shows its crops and not its water. Looked at 1707, 1280 and 402 wide, and with long, similar garden names on the phone; not tried on the farm's own plan or a real phone.

**Pictures:** `water.webp`, `water-card.webp`, `week.webp`, `phones.webp`, `fertility.webp`; Health on a computer is `../round-3/health.webp`.

**To see it work:** `git apply docs/design/map-water-health/round-9/drawing.patch` on commit `7d6c5fa2`, open the practice copy on July 12, 2027, and choose Water, Fertility or Health on the Map's first key. The patch is a drawing and is not for merging; the looks sent back are out of it.
