# Kitchens, round 2: weeks in place of charts (Dec 28, 2026)

**Sent back: "one more improvement on this concept". Round 3 follows it. Nothing here is built.** Round 1 was sent back: "charts arent good here, availability widgets that show by weeks maybe better? re think how information is display here." The hills are gone. The page now answers one question, which weeks can be filled, the way Water's Day By Day (kept the same day) answers it for a garden.

What round 1 settled about where each of today's functions goes, the four points of #1308 and the saved record stands in `../round-1/README.md` and is not repeated here. `where-*.webp` there hold unchanged.

| Still | What it shows |
|---|---|
| `computer-asked.webp` | Every ask as a row of weeks under the same months; the pressed one large at the right |
| `week-pressed.webp` | A week pressed out of the answer: the key says 3 weeks |
| `computer-answer.webp` | Four answers given, in one message shown before it goes |
| `computer-sees.webp` | What the kitchen sees, with each crop's weeks as a slim strip under its photo |
| `laptop-1280.webp`, `phone.webp` | Under 1400 px the pressed ask opens where it stands |

## How a week reads

- **One pillar is one week.** It is full when the farm has what is asked, and as high as the part it has when it hasn't. Green: enough. Orange: short, under 80% of the ask, as in `js/asked.js`. Empty and pale orange: nothing that week.
- **The figure in a large pillar** is what the farm has that week, after what is promised to others. A pillar never shows more than full, so its height answers the ask and the figure says what is over.
- **The weeks in the answer** have a chip under them. The short ones start outside it. A press takes a week in or out, and the key says how many: Approve 4 Weeks.
- **The amount** at the right can be typed over; the pillars, the count and the message follow.
- **The message** names the days those weeks span: "until August 1", or two spans where they are broken.
- **A crop with any amount asked** shows the weeks the farm has it.

## For the build

- The answer now saves its weeks beside its amount (still the one new record, T3).
- The pillars should be one shared part with Water's Day By Day, not a second drawing of the same thing.
- On a phone an ask of 13 weeks has pillars 22 px wide and 170 px tall. That is narrower than the 40 px the other keys have: a longer ask needs to scroll sideways or go by month.

## Made up, and not checked

- *Made up:* the kitchens, asks, notes, shares, and 8 lb a week of cherry tomatoes promised elsewhere. *The made-up farm's own:* every crop, variety, week and amount.
- *Looked at* at 1707, 1280 and 390 px, with no page error and no sideways scroll. A real phone and a screen reader were not tried. Not drawn and not wired: as in round 1.
