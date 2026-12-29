# Kitchens, round 7: a kitchen's own page (Dec 28, 2026)

**Kept: approved in the review book on Dec 28, 10:19 pm. Not built yet.** The board of every kitchen's asks is kept (`../round-6`). This is the page behind a kitchen's name there: what it sees, its share, its link and its notes. With it, Chef links goes.

| Still | What it shows |
|---|---|
| `page.webp` | A kitchen on Live Harvest: 36 crops on one screen, each with the most it can have a week, its price and its months |
| `crop.webp` | A crop pressed: its varieties, each shown or not |
| `changes.webp` | Four changes, read before their page is updated |
| `link.webp` | Their link: text it, copy it, or turn the page off |
| `planning.webp` | Season Planning, from all seed |
| `new.webp` | New Kitchen, from the board |
| `laptop-1280.webp`, `phone.webp` | The same at 1280 and 390 px |

## How it reads

- **What the grower sees is what the kitchen sees.** Crops, amounts, months and prices are the planner's own sheet for the share on screen (`buildSheet`, `js/cheflinks.js`), so they follow the share as it is turned.
- **A switch on a card** shows or hides a crop. A press on the card opens its varieties.
- **Share Of The Harvest** says what the others have, what is free, and what the share is worth if the kitchen takes all of it.
- **One key at the top right.** Share Their Link, until something is changed; then Save 4 Changes, which lists each change before anything goes. On a kitchen with no page it is Make Their Page.
- **Too Little To Share** marks a crop whose share comes under the smallest amount a chef can order. It stands last, in place of being missing without a word.

## Where today's functions go

| Chef links today | Here |
|---|---|
| Pick a kitchen; New kitchen | The name on the board; New Kitchen there, which goes on to this page |
| Live harvest, Season planning; Planned crops, Full seed library | Their Page |
| Edit share, and its question | Share Of The Harvest; What Changes asks it |
| Categories, search, crops and varieties on or off | The keys above the crops, the switches, a card pressed |
| Copy private invitation, Copy return link | Text It and Copy; Copy The Short Link |
| Withdraw | Turn Off Their Page. It still asks first |
| Create private link, Update this link, Cancel | Make Their Page; Update Their Page; Leave It As It Was |
| Notes | Notes at the left; a tab on the phone |
| Refresh | Read when the page opens and every half minute |

## For the build

- No new saved record. A share is saved in the plan and what a page shows in the chef service, so one key does two writes, and it says so when only one went through.
- Every change of the share works the sheet out again: wait until the typing stops.
- "If they take it all" is each week's amount times its price, rounded to $100. It is an upper bound, never projected revenue.
- Over 100% is still divided in proportion, and the page says so.

## Made up, stood in, not checked

- *Made up:* the kitchens, shares and notes. *The made-up farm's own:* crops, varieties, amounts, months, prices.
- *Stood in:* a crop with no photo on the made-up farm takes the one in the farm's photo store. Celeriac shows celery, and a microgreen with no photo of its own a tray of mixed ones. `crops/<name>.jpg` beside the built app holds them; they are not kept here.
- *Not drawn:* a paused page, a note that could not be sent, the page while the cloud is read. They take the words and shapes the other pages have.
- *Not wired:* Text It, Copy, the short link, Turn Off Their Page.
- *Looked at* at 1707, 1280 and 390 px: no page error, no sideways scroll. A screen reader and a real phone were not tried.
