# Kitchens, round 1 (Dec 28, 2026)

One page for each kitchen, in place of Chef links and the Chef inbox: the last step of #1308. **Sent back Dec 28, 5:25 pm:** "charts arent good here, availability widgets that show by weeks maybe better? re think how information is display here." `../round-2/` answers it. The four points, the table of today's functions and the notes for the build below still hold there, but for the hills. Nothing here is built. It takes the place of the drawing kept on Dec 23 (`../../chef-and-orders/round-1/farm.webp`), which is in the older look.

`draw.js` and `draw.css` are laid over the running planner on the made-up farm, so the bar, the type, the keys and the hills are the planner's own, and the page can be pressed. `where.js` does the same on Forecast, Loose ends and Your farm. `shots.cjs` takes the stills: `node shots.cjs <built app> <out> [names]`. It needs the shared parts of the new Orders page (PR 1606).

| Still | What it shows |
|---|---|
| `computer-asked.webp` | The kitchens at the left with how many asks wait; the first ask open against the farm's own harvest, salmon where there is too little |
| `computer-answer.webp` | Four answers given. They gather in one message, shown before it goes |
| `computer-sees.webp` | What the kitchen sees, and what a change does before it is saved |
| `computer-link.webp` | The same page with nothing changed: the invitation to send |
| `phone-answer.webp`, `phone-sees.webp` | Both jobs on the phone |
| `where-forecast.webp`, `where-ends.webp`, `where-farm.webp` | "Asked" on a crop's row; a kitchen among the things that need an answer; the farm's phone number |

## The four points of #1308

1. **On the crop's row in Forecast:** the word Asked, until the ask is answered. It opens the kitchen that asks. On a row that also says "See why", Asked stands in its place; the reason stays on the crop's card.
2. **With everything else that needs an answer:** a kitchen is a row in Loose ends with its key Answer, and it counts there.
3. **The farm's phone number** is a line on Your farm. Empty, the chef's page shows no number.
4. **Hold and Decline** stand beside Approve. Each writes its line in the message, which can be changed and goes only with Save and send.

## Where everything of today goes

| Today | Here |
|---|---|
| Chef links: pick a kitchen, New kitchen, year | The list at the left, New Kitchen, the plan's own year |
| Published live harvest, Season planning; Planned crops, Full seed library | Their Page |
| Share, and its question before every linked page changes | Share Of The Harvest, with every kitchen's part of the bar; What Changes says it before it is saved. Over 100% is still divided in proportion |
| Categories, search, a crop on or off, a variety on or off | Crops: press a picture to hide it, press "4 varieties" to open them |
| Private invitation, return link, Withdraw | Their Link: Invitation, Short link, Withdraw. Withdraw still asks first |
| Create private link, Update this link, Cancel | Make Their Page, Update Their Page, Leave It As It Was |
| Notes thread | Notes at the right; a tab on the phone |
| Chef inbox: asked against forecast by week, short, varieties, extra | Asked For, one ask at a time over its hill. A week is read by pointing at it, as on every hill |
| Review succession | Plan More Carrots, where it is short. It opens the same estimate and changes nothing by itself |
| Review buyer demand, all kitchens together, only shortages | Forecast's Asked, which already shows it |
| What kitchens would use | They Would Use, under the asks |
| Refresh | Read when the page opens and every half minute, as the inbox does now |

## For the build

- An ask, its answer and the day it was sent are a **new saved record**, so that part is T3 and goes alone.
- A share and what a page shows are two writes today. One key saves both, and it says so when only one went through.
- Approve covers the weeks the farm can fill, and says to when. The amount beside it can be typed over, and the hill, the weeks and the message follow it. An approval is a word to the chef; it reserves no harvest, as now.
- Text It opens the grower's own messages with the invitation written. Nothing is texted by the planner.
- A season list already arrives as a note that `listFrom` on the chef's page reads back, so its rows can be drawn from what is sent today.
- On a crop with less than 80% of what is asked, a week counts as short (`js/asked.js`).

## Made up, and not checked

- *Made up:* the five kitchens, what they ask, their notes and shares, and 8 lb a week of cherry tomatoes promised elsewhere. *The made-up farm's own:* every crop, variety and harvest figure.
- *Not drawn:* a paused page, a note that could not be sent, a page while the cloud is read, a kitchen with nothing asked (it says "Nothing Asked For Yet"). They take the words and shapes the other pages have.
- *Not wired:* Plan More Carrots, Text It, Copy, Withdraw and the search key.
- *Looked at:* 1707, 1280 and 390 px wide, with no sideways scroll and no page error. A real phone and a screen reader were not tried.
- *Seen on the way:* a crop with no photo shows its colored flower on the wall of crops. That is the planner's own stand-in and is being redrawn in #1574.
- *References:* the new Orders page, and nothing from outside.
