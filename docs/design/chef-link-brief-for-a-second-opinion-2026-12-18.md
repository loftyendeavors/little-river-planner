# Chef link: a design brief to get a second opinion

Little River Farm (Osterville, Cape Cod) grows vegetables and flowers for a few restaurants. The farm runs its season in a web app it built for itself, the planner. This brief is about one new page of it, the **chef link**: a private web address the farmer, Joshua, texts to each restaurant's chef. No app to install and no sign-in. The chef sees what the farm expects to have for *their* restaurant, week by week, with prices, and can ask for more.

Four drawings come with this note (`chef-link-1-season-at-a-glance.png`, `-2-crop-tomatoes.png`, `-3-asking.png`, `-4-in-season-this-week.png`, and all four on one sheet). They are the fifth round. The farmer's word on it: **"very chef oriented, as little complexity as possible, as much visual richness and at-a-glance information about weekly availability, pricing info possibly as well."** Earlier rounds that added more (a menu planner, tabs, a basket) were turned down as too much.

## Who uses it, and when

- **A chef, late at night after service, on a phone, one thumb.** Planning the next menu, or wondering what's coming. Tired, so they won't learn an interface.
- **The same chef on a Monday morning in season,** deciding the week's specials and what to order.
- They think in **dishes and varieties** (Mocha tomatoes, shishitos), not crop names. They need **when, how much a week, and the price** to cost a menu.
- What brings them back is something new for them: what just came in, or the farmer's answer to something they asked.

## What the page must do

1. Show the season: every crop the restaurant can get, **which weeks** it's available, **about how much a week** for them, and **the price**.
2. Open a crop: its photos and varieties, its weeks with amounts, one button to ask for a weekly amount.
3. Ask: an amount a week and a span of weeks (Mondays). The answer comes back from the farmer later. These are requests that shape what gets planted, **not orders**.
4. In season: the same list, with this week's amounts. Orders still go by text to the farmer.
5. A way to suggest something the farm doesn't grow (not drawn this round; it's a small field).

## What it must not do

- No bar charts (the farmer found them neither useful nor good looking). Smooth curves were liked.
- No login, no install prompts, no notifications.
- No ordering or payment: orders stay in the farmer's books.
- Nothing about other restaurants or the farm's total supply. Each restaurant sees only its own share.

## The look it must sit within

Daylight grey ground (#eff1ee), white cards with soft shadows, never a border. One typeface: Instrument Sans, sizes 11 / 13 / 15 / 18 / 24 / 32, two weights, sentence case. Ink (#13241c) only for the one main button. Green (#2f7d4f) for amounts and curves. Orange (#e4521b) only for "now" (this week's line) or something that needs attention. Corners: 12 for photos, 20 for cards, pills for chips. Controls on a phone are 44 px tall. The farm's own photographs of crops and varieties, never stock or illustrations.

## Real figures for one restaurant (Wicked Oyster, 40% share of the harvest, 2027 plan)

| Crop | Price | Weeks | Most a week | Week of Aug 2 |
|---|---|---|---|---|
| Tomatoes (8 varieties: Mocha, Kardinata, Hot Streak, Gold Fever, Darkstar, Contessa, Bucanero, Marmango) | $4.00 a lb | Jun 7 – Dec 27 | 53 lb | 53 lb |
| Cherry tomatoes | $6.00 a lb | May 17 – Dec 27 | 10 lb | 10 lb |
| Grape tomatoes | $6.00 a lb | May 17 – Dec 27 | 12 lb | 12 lb |
| Peppers (mostly Mellow Star, a shishito; Cornito Rosso, Oranos) | $4.75 a lb | May 31 – Dec 27 | 18 lb | 18 lb |
| Cucumbers | $2.25 a lb | May 24 – Oct 25 | 117 lb | 101 lb |
| Lettuce | $2.75 a head | May 17 – Oct 25 | 140 heads | 140 heads |
| Basil | $12.00 a lb | May 31 – Sep 20 | 2.6 lb | 2.6 lb |
| Fennel | $3.25 each | Jul 5 – Sep 13 | 17 | 14 |
| Parsley | $2.50 a bunch | May 10 – Sep 6 | 6 bunches | 6 bunches |
| Asian eggplant | $4.25 a lb | Jul 12 – Nov 1 | 6.5 lb | 6.5 lb |
| Aji dulce (sweet seasoning pepper) | $8.00 a lb | Jul 19 – Sep 20 | 1.2 lb | 1.2 lb |
| Torpedo onions | $2.00 a lb | Jul 19 – Sep 27 | 19 lb | 19 lb |
| Kale | $3.00 a bunch | May 3 – Nov 29 (a gap mid-Aug) | 16 bunches | 9 bunches |
| Carrots | $3.75 a lb | Jun 14 – Nov 8 (a gap Aug to mid-Sep) | 20 lb | none |
| Bush beans | $5.00 a lb | Jul 5 – Sep 27 (two flushes) | 8.6 lb | none |
| Potatoes | $2.25 a lb | Jul 12 – Jul 26 | 74 lb | none |
| Raspberries | $8.00 a lb | Aug 16 – Dec 20 | 3.4 lb | none |
| Blackberries | $7.00 a lb | Aug 23 – Oct 18 | 3.9 lb | none |
| Dahlias | $1.50 a stem | Jul 26 – Sep 27 | 52 stems | 52 stems |
| Cosmos | $0.50 a stem | Jun 28 – Oct 25 | 76 stems | 38 stems |

Amounts rise and fall through a season: tomatoes start at 22 lb a week in June, reach 53 by August, drop to about 30 in November. Some crops have gaps (kale in August, carrots between two plantings). Microgreens are grown to order at about $24 a tray, with no weekly amount.

## What the current drawings do

1. **Season at a glance:** one row per crop in order of when it starts. A photo, the name, the price, a small curve of its weeks on a calendar shared by every row (months across the top), and "up to N a week" with its dates. Filter pills: Vegetables, Flowers, Microgreens. "Requests" pill at the top.
2. **A crop:** four variety photos as the header, name and price, a larger curve with amounts at a few points, the varieties as round photos, one button: "Ask for a weekly amount".
3. **Asking:** a sheet over the crop: the same curve with the ask drawn as a line with two handles for the weeks; hatched where it goes beyond what's set aside; a stepper for the amount; Mon-to-Mon week chips; an optional note; "Send to Joshua".
4. **In season:** the same list with an orange line at this week, "this week N" on each row, and crops not in this week faded and sorted to the bottom. One button: "Text Joshua".

## What we'd like from you

- **Two or three clearly different visual directions** for screen 1, the one that matters most, using the figures above. Each should answer at a glance: *what can I get, which weeks, how much, what it costs.* Show one direction in season too (this week = Aug 2).
- **Where the current drawings fall short** for a busy chef: what's hard to read on a phone, what's missing, what could go.
- Keep it simpler than the current drawings if you can, not more complex. Richness should come from the photographs and from the shape of each crop's season, not from more controls.
- Mock-ups at a phone width of 390 px are most useful, or HTML we can open.
