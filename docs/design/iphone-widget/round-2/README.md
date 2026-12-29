# The next job on an iPhone, round 2: the polish

Drawn December 29, 2026. Round 1 was approved in the review book that day at 2:58 pm, the form "The next job", with the note "This just give it a visual polish". This is that polish. **Both were approved that day in the review book:** the polish at 3:10 pm, and what the widget may read at 3:11 pm ("Yes, build it"). Nothing is built yet (#1744, then #1745), and nothing reads the plan: every job, bed and figure is made up.

`widget.html` works: press a time of day and the four phones change. The pictures are taken from it. What the widget says, and what an iPhone allows, stand in [round 1](../round-1/README.md).

## What changed
- A deeper green ground, and a bolder figure with a lighter unit beside it.
- The bar is three rounded parts with a gap between them: soft green is done, white is the job in hand, faint is still to do.
- The jobs after this one are quieter. A late job is a clearer orange.
- In the large size, thin lines part the rows, the week's ridge fades into the ground, and today stands bold in it.
- When the last job is up, or the day is done, "Tomorrow" stands beside it with its first job and how many there are. Round 1 left that place without a name.

## What it would read, a decision of its own
Picture: `what-it-would-read.webp`. It would read one small record, "the farm's day", and never the plan.

**All it holds.** When it was made. For today and each of the next six days, each job's name, its amount and unit, its place, its day, and whether it is done, still to do or late.

**Never in it.** Prices, revenue and costs; orders, restaurants and customers; suppliers and the seed on hand; notes, photos and names of people; lab results; how a house or a clock is set; the farm's address or map; the passphrase or any key. As in the crew's copy (`js/crewcopy.js`), what it holds is named field by field and the rest is left out, so a field added to the plan later stays out. A delivery is left out, because its name says who it is for (later that day the hour a day's first delivery starts was let in, never whose it is: `docs/decisions/2026-12-29-iphone-day-in-order.md`). A job the grower typed keeps the grower's own words.

**Where it lives.** The planner makes it on the grower's own device when it saves, as it makes the crew's copy. It is kept beside the plan in the same storage at Cloudflare. Each one replaces the one before; no past days are kept.

**Who can read it.** The grower, through a connector added to their own Claude account, after giving it a key once. Claude's service passes the record to the iPhone, so it sees that record. The iPhone keeps the last one and shows it on the locked screen, unless Lock Screen Widgets is off in its settings. The crew, the kitchens and the public can't read it.

**What it can't do.** Write. The connector has one tool, which reads this record. Its key opens nothing else: not the plan, its copies, the photos or a controller.

**Turning it off.** One switch on Your farm deletes the record and ends the key. The passphrase stays as it is.

**How fresh.** As fresh as the last time the planner was open on any device, then 15 to 60 minutes until the iPhone asks again. Older figures say their time.

**To build it.** Two T3 changes, the record and the connector, each with its own reading, and then the widget from `next-job.js`. Advised: yes, after the designs already kept.

## Not checked
Not tried on a real iPhone, and whether the grower's has iOS 26.4. The pictures come from the widget guide's own layout check, with a free typeface in place of Apple's; it found no word cut off in any state shown.
