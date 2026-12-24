# One page on four screens (December 24, 2026)

Drawn, **not kept**. Nothing built, no live page opened. Board: `screens.webp`, `screens.png`. Each page alone at its true size: `shots/`. It redraws `../corners-1/corners-4-screens.png`, which he kept.

## His words
"I love this concept, but it needs more polish." The concept: new room shows the next thing he would have opened, never larger letters.

## What changed
The three newest pages in place of April's: Today (`today-widgets/round-4`), Harvest (`chef-and-orders/round-3-harvest`), the clocks (`growing/round-3`). The phone stands in the same row.

| Page | 1280 x 720 | 1707 x 842 | 3440 x 1300 |
|---|---|---|---|
| Today | The days take one line; Houses beside the list; Picking and Water below | As drawn | Houses open as when pressed, Picking and Water tall, the other six below |
| Harvest | The order's bar without kitchens' names; ten rows, then it scrolls | As drawn | All 22 crops in the walk, the crop in hand open, the three orders |
| Houses & Fields | From today on; Mon to Wed go; Cuke Tunnel's words go | As drawn | Feed beside the clocks; the key "More water on Saturday?" becomes the two cards behind it |

## The rule, sharpened
1. The first job starts at the same left edge on 1280, 1707 and 3440, at the same height on Harvest (126) and Houses (246). On Today it is 53 px higher on 1280, because the days take one line.
2. Below 1400 a whole thing leaves (a column, a word, the year in the bar). Nothing wraps or gets smaller.
3. From 2400: what was one press away stands open; Find is an open box; a list column stops at 560.
4. Where nothing more is worth showing, the page stops. On Harvest the ground stays empty under the orders.

Checked by `pic.py`: no word is cut, runs out of its card or is under 13 px on any of the twelve pages; the bar on 1280 has 24 px to spare on Harvest, the tightest.

## New here, to be told
- **Picking tall and Water tall** (the widgets on 3440) were not drawn before. The seven zones and minutes are the Autopilot board's.
- **What each kitchen gets**, beside the walk: the same orders turned round. A short pick is shown shared as the row's key would share it.
- The phone's Harvest is the kept one with this day's twelve crops, five picked.

## Real and examples
As in the three source folders. Jobs, beds, crops, photos, last days, clocks and Dosatrons are his; orders, picks, temperatures, water, tank levels and Guest are examples.

## Weak
- On 3440 Harvest, the lower right is empty, and "Harvest 20 lb" stands twice: in the row and in the open crop.
- On 3440 Today, the ground under the short list is empty, as on the laptop.
- On 1280 the past three days are said to open by pressing the garden; that state is not drawn.
- The board is 6,009 px tall, over the 5,000 asked, because four true sizes at one scale need it.
- The Map, and Today's map widget, are left out.
- Not drawn: 2560, a tablet, a window at half of the 3440.

## Draw it again
`flock /tmp/chrome.lock python3 pic.py shots` (or `shots today`), then `flock /tmp/chrome.lock python3 pic.py board`.
