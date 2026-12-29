# Kitchens, round 5: every kitchen on one screen (Dec 28, 2026)

**Sent back with "going in the right direciton one more improve iteration"; round 6 does that. Nothing here is built.** Of round 4's three directions the cards were picked, to be condensed "so I can asses more at one time with clarity".

| Still | What it shows |
|---|---|
| `board.webp` | Five kitchens and 20 asks at 1707 by 842 px, with no scroll. Round 4 showed five asks of one kitchen |
| `open.webp` | A card pressed: what the farm has each week, the amount, Hold and Decline |
| `answered.webp` | Answers of one kitchen gathered in one message, read before it goes |
| `laptop-1280.webp`, `phone.webp` | Three cards across at 1280 px, one at 390 px |

## How it reads

- **A kitchen is a row:** its name, how many asks wait, its last note, and Send once something is answered. No choosing a kitchen first.
- **An ask is one small card:** photo, amount, months, and one key. The months always stand in the same four places, so a column can be read down.
- **Green** is a month the farm has what is asked, **orange** a month it is short every week, **half and half** a month it is short some weeks. Short is under 80% of the ask, as in `js/asked.js`.
- **The key says what it approves:** Approve, or Approve until Aug 1, from Jul 19, 9 of 13 weeks. A crop not grown offers Decline.
- **A press on the card** opens its weeks. A week short of the ask is left out until it is pressed in.
- **Nothing goes to a chef before Send,** which shows the words first. Undo takes back every answer not sent.

## For the build

- The answer saves its weeks beside its amount: the one new record (T3), as in round 2.
- The four months are the drawing's. The build takes the months any kitchen asks for; past six they need shorter names.
- A kitchen's name opens What They See, its link and its notes. Where today's functions go stands in `../round-1/README.md`.

## Not drawn, made up, not checked

- *Not drawn in this look yet:* What They See, the link, a new kitchen, writing a note.
- *Made up:* the kitchens, asks and notes, and 8 lb a week of cherry tomatoes promised elsewhere. *The made-up farm's own:* crops, weeks and amounts.
- *Looked at* at 1707, 1280 and 390 px: no page error, no sideways scroll. More than about 20 asks scroll. The state of a month is told by color on the card and by figures once it is opened; a screen reader and a real phone were not tried.
