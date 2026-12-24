# Today, round 3: the work stands where it is done (December 23 to 24, 2026)
His words: "Drawers are good, motion is good", "Find inspiration again designs getting stale" (11:44 pm), "Make them look like that in map" about the first-day beds (11:51 pm). The first cut of this was sent to him; no answer yet.

**The idea.** The farm is the page. Each job stands at its place, with its verb ("Pick 20 lb"). One big thing for now lies at the left like a drawer, with one green key. Press it: the next slides in and its label on the farm goes quiet. The whole list is in a drawer.
- **Six big pictures, each its own shape:** a watch face for heat, a paper slip for an order, a rain tube for water, a seed packet for seed, a real cucumber colored as far as it is picked, a half dial for the night's frost. A plain job is one huge figure and its photo.
- Orange only for late, short, hot or cold. One question from Scout at a time.
- Several jobs in one place share one label with the count; it opens on hover, focus or press.
- Labels stand beside gardens, never on a bed or on each other; their lines go around beds.
- January: no jobs, so the days to the first sowing are the big figure.
- Phone: the same big thing first, then the list. The farm is under Map.

**Files.** `today.js` and `today.css` hold the page, used by `board.js`/`board.css` (the board) and `app.js` (pressing). `python3 pic.py farm` draws the ground from the Map's shared look (`/home/claude/shared/kit/farmlook`, 11:56 pm) into `pics/`; `python3 pic.py 1.4` draws `board.png`, checks labels, lines and spill, and writes `press.html`; `python3 check.py` presses through it in Chrome at 1707, 1366, 390 and 360 wide.

**Real:** jobs, amounts, beds, sowings, seed on hand, the week's forecast. **Made up:** house settings and temperatures, weather, soil, orders, spraying, what is picked or late. **Assumed:** cucumbers come from the Cuke Tunnel, sheets are sown in the glass house, the order the jobs come in.

**Open**
- Label places are set by hand for this day. A build needs a rule for free ground beside each garden.
- The filled photo works for a long crop. A round one (tomatoes) needs its own drawing.
- Not drawn in this look: arranging, an alarm, a small farm, April, October. Safari and Firefox not tried.
- `press.html` keeps nothing. On the phone Undo is the ring in the list. The bar's other words do nothing.
- Ordering seed marks the sowing "Seed ordered", not sown; when it comes back is for the spec.

**Recommend:** if he keeps this, round 2's widget grid goes, and its facts move onto the jobs.
