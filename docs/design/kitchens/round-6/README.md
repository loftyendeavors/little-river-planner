# Kitchens, round 6: the weeks on the card (Dec 28, 2026)

**Kept: approved in the review book on Dec 28, 9:44 pm. Not built yet.** Round 5's layout stays: "going in the right direciton one more improve iteration".

| Still | What it shows |
|---|---|
| `board.webp` | Five kitchens and 20 asks at 1707 by 842 px, with no scroll |
| `open.webp` | A card pressed: the amounts, Hold and Decline |
| `answered.webp` | One kitchen answered, and its message read before it goes |
| `laptop-1280.webp`, `phone.webp` | Three cards across at 1280 px, one at 390 px |

## What changed from round 5

- **A square a week in place of month names in two colors.** Filled is a week the farm has, an orange ring a week it is short, pale a week not asked for. June to September stand in the same place on every card, so weeks compare down and across. Shape tells them apart as well as color.
- **One key a kitchen, Approve What You Have.** It says yes to every week the farm can fill. Asks for a crop not grown, or short every week, stay to be answered. Once anything is answered the key becomes Send, and nothing goes to a chef before that.
- **What you can fill comes first.** A kitchen's asks run from all weeks to none.
- **Five cards across, in place of four,** with every photo smaller. The key on each card always says how many weeks it approves.

Short is under 80% of the ask, as in `js/asked.js`.

## For the build

- The answer saves its weeks beside its amount: the one new record (T3), as in round 2.
- The four months are the drawing's. The build takes the months any kitchen asks for; past about 20 weeks a square needs a wider card.
- Undo in the message takes back every answer of that kitchen not yet sent. It covers a wrong press of Approve What You Have.
- A kitchen's name opens What They See, its link and its notes. Where today's functions go stands in `../round-1/README.md`.

## Not drawn, made up, not checked

- *Not drawn in this look yet:* What They See, the link, a new kitchen, writing a note.
- *Made up:* the kitchens, asks and notes, and 8 lb a week of cherry tomatoes promised elsewhere. *The made-up farm's own:* crops, weeks and amounts.
- *Looked at* at 1707, 1280 and 390 px: no page error, no sideways scroll. More than about 20 asks scroll. A screen reader and a real phone were not tried.
