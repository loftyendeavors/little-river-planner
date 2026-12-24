# Scout inside the fields, round 1

December 23, 2026, night. **A drawing. He has not rated it, so build nothing from here.**

**His words.** 9:01 pm: "id like the ability for scout to automatically suggest things for fields, missing data, integers, etc so think about a very elegant way to accomplish full integration in that way UI wise / visually could have some great effects / animations to make it seamless and elegant". 8:36 pm: "remember for mobile, farmers have fat fingers". 9:14 pm: "remember this app has to be easy to scale down and strip entires features off seamlessly and easily". 9:16 pm: "something smoother for motion please".

**Refined the same night, before he judged it:** no dash anywhere in the field, because he ruled out dashed and dotted lines in water and feed on December 19 (`docs/PRODUCT.md`) and drip lines are water; softer movement; fewer words from Scout.

| File | What |
|---|---|
| `fields-1-the-idea.webp` | The field in every state, how it moves, three ways, "Keep 3", what stops a wrong figure |
| `fields-2-in-the-app.webp` | Crop data, the bed card, a new bed, a seed packet and a first crop on the phone, and Scout switched off |
| `fields-3-press-it.html` | The page to press: laptop drawer and phone side by side; on a phone, the phone form alone |

## The one idea: pencil and ink

- An empty field Scout can answer has the answer standing in it, thin and green on pale green (`#e6f1ea`), with Scout's crest at its edge and no border. His own are ink: bold, black, on gray. In gray scale the two grounds look alike; the weight of the figure and the crest still tell them apart. The kept Forecast suggestions use a dash for "not in the plan yet"; one look for both is a question for the unification.
- **One press takes it.** On the laptop it is then selected, so typing right after replaces it. On the phone the whole row takes it, and no keyboard jumps up.
- **Typing replaces it.** Emptied again, the answer stands there again. Ignored, it does nothing.
- **Where it comes from** stands on the line that says "not set" today, so nothing moves. After it is taken the words stay, in gray.
- **Enter takes, Tab passes by.** Elsewhere Tab accepts; in a form Tab means "next", and walking down a form would fill it by accident.
- **Scout's one line** at the foot counts them, holds "Keep 3" and Undo, asks when a figure looks wrong, and listens. With nothing missing it is the kept "Tell Scout what to change".
- **Scout says little:** "on the packet", "measure one", "not set". Never a sentence where two words do.
- **Said aloud, it is ink at once:** it is his figure, not Scout's.
- A default that already counts keeps today's look. Pencil is only for what does not count.

**Recommended: A, in the field.** B (a key beside it) puts twice as much in every row. C (a list of its own) makes him match names to fields.

## Movement

| What | Length | What it says |
|---|---|---|
| An answer arrives | 500 ms, each 30 ms after the last (four in 590) | Scout and its figure ease in together: Scout put this here |
| He takes it | 450 ms, each 30 ms after the last (three in 510) | Ink spreads softly from Scout's side, thin turns bold, Scout fades: it is yours |
| Undo | The same, backward | It is pale again |
| Typing over | 300 ms; the typed figure is there at once | Scout steps aside |
| Looks wrong | 500 ms, once | Scout eases in with an orange edge |
| Reading a page | As long as the reading takes | The green fills as far as it has read |

One curve: a critically damped spring, which slows into place and never runs past it. The press darkens the field in its first frame, before the finger lifts. The figure stays in one place at one width from thin to bold (digits by themselves, letters by a few hundredths of letter spacing). Nothing loops, nothing waits, and none of it runs with reduced motion. The motion drawing (`../../motion/round-1/`) still has its first lengths, 120 to 400 ms; the two have to be set to one another.

## The gaps, and what could fill them

"Keep" says whether "Keep all" may take it. "No" means it moves a date, a pound or a dollar, so it is shown first and takes its own press. Sources were read in the code on `36ff63d`; how many are empty was not counted on his live plan, except where a number stands.

| Field | Where | What could fill it | How sure | Keep all |
|---|---|---|---|---|
| Drip lines, most beds | `panels.js` `linesBox`, `cropview.js` | 1. another planting in the bed (already used). 2. the crop's usual count (already used). 3. new: his other plantings of the crop, where they agree | High where they agree; nothing where they don't | Yes. It lets the bed's water be worked out, and the line says so |
| Last picking under cover: tomatoes, grape, cherry, pepper | `cropdata.js` `issuesOf`, kind `end` | The farm's own last day (`App.lastPicking`). Thanksgiving is already in the menu | High once his rule is saved. **It is not in the planner today**; he said it in a chat on November 17 | No |
| Dahlia, no nursery days | `issuesOf`, kind `nursery` | His Tasks and seed list say tubers, so the answer is "Started as", not days. The planner has Bulbs and Bought-in plants, no Tubers | High that no days are needed; the word is his to choose | No |
| 39 prices to confirm | `cropdata.js` `priceConfirmed` | The price in force, or his last invoice (`sales.js`) | High | Never in one press. The price already counts, so it stays ink with "Confirm price". Not sent to the AI |
| 65 seed lots with no year | `seeds.js` `lotEditor` | The lot's order date, or the day it arrived | High for the year bought; the packet can say another | Yes, only from that lot's own order |
| Seeds left in a packet | `seeds.js` | Nothing. He counts | | Never filled |
| 38 varieties with nothing entered | `seeds.js` | Nothing for what he has. The amount short already stands grey in the order | | Never filled |
| 3 lots with no size | `seeds.js` | The supplier's page for the variety, if the size is one of its packs | Middle | No |
| Lot number | `seeds.js` | The order, if it carries one | High or nothing | Yes |
| Where a packet is kept | `seeds.js` | Where his other packets of the crop are | Low when they differ: nothing then | Yes |
| Bed tops | `mapedit.js` `topField`, `bedlines.js` | Nothing on record. Rows times spacing gives the least it must be, not what it is | None: "measure one" | |
| Width, length, kind of a new bed | `mapedit.js` | The other beds of the garden, where all agree | High | Yes, before anything is planted in it |
| **A length proposed from elsewhere** | `mapedit.js` 1477 | Already filled in today, and it **looks like a typed figure** | As now | Should become pencil first |
| Days counted from | `cropdata.js` kind `from`, `guide.js` `STARTS` | Johnny's, by crop, already in the planner | High | Only where no date moves (tomato, pepper, lettuce). Kale and flowers move dates: no |
| Nursery days that differ from the guide (onion: 70) | `cropdata.js` kind `raise` | Published | Middle: his own practice may be right | No |
| Yield not checked; Seasoning Pepper in a house | `issuesOf`, kind `yield` | His own picks once a season is recorded. For the pepper in a house: nothing | Low | No; the pepper says "not set" |
| Second unit: what a bunch weighs | `cropdata.js` kind `product` | His invoices when both units were sold; else nothing | Low | No |
| Plug tray, seeds per cell | `cropview.js` | His other varieties of the crop | High where they agree | Only where no tray or sowing moves |
| Germination, spare plants | `cropview.js` | The farm's default, which already counts | | Not pencil |
| Dosatron model, tank size, regulator | `equipment.js`, `dosatrons.js` | His other units | High for the model, low for tanks | Model yes, tank no |
| Dosatron strength, ratio, recipe | `feedview.js` | | | **Never.** Autopilot and his approval |
| Set points, water minutes | Climate, Water | | | **Never.** The same |
| Spray rate, REI, PHI | Pests and diseases | | | **Never.** Read off his label |
| Counted seed per live tray | `traysview.js` | His other crops of that tray | Middle | No |
| A customer's address or email | `orders.js` | QuickBooks, as decided December 22 | | Not through Scout |

**Looks wrong,** checked by the planner's own rules and never changed: ten times his usual spacing; more seed than a full packet holds; seed far from what the planting needs (2,500 on an onion bed that needs 390); a last picking before the first; more drip lines than six; a year in the future; rows wider than the bed's top (already said today).

## Where it could do harm

| Harm | What stops it |
|---|---|
| "Keep all" pressed without looking | It takes only what moves no date, pound or dollar. The planner tries the change first and leaves out whatever moves something. One Undo for the lot |
| Drip lines wrong, so water is wrong | Offered only where his plantings of the crop agree. Water still waits for his approval |
| Pencil taken for a real figure | Weight, color and crest all differ, so color blindness or sun does not hide it. It is never saved, exported, printed or synced |
| A pale figure counted somewhere | The engine never sees an offer: it is a sentence about the plan, not part of it. That is the build's first test |
| A guess that looks like a count | Counts, labels, set points and money have no pencil at all |
| A press by accident on the phone | The press must lift where it began; Undo is 56 high in the same place |
| An old source | The words name it. A guide's page carries its date under "Show sources" |
| A right figure nagged about | "Leave it" is remembered for that figure |

## When a part is switched off

| Off | What goes | What closes up |
|---|---|---|
| Scout | Pencil, sources, Scout's line, its marks in the crop list, the microphone | The drawer is a line shorter, the phone form has no bar. Empty fields say "not set"; the planner's own orange question stays |
| Scout's voice only | The microphone | Keep and Undo move right |
| Water and feed | No offer is lost: drip lines stay | "Lets the water be worked out" is not said |
| Greenhouses | The Greenhouse row, its last picking, the House column | "Scout can fill" counts one less |
| Seeds | The packet page | |

## Real, made up, not drawn

- **Real:** the tomatoes' price, revenue, 13 plantings, days, dates, spacings and varieties; Contessa's 4 lines and 50-cell tray; Mocha's card; 12 beds of 4 by 20 feet in the Pool Garden; Pink Button's ounce of 5,600; the first crop's figures (the planner's crop list, Johnny's range from `js/guide.js`). From `../../library/rating-board-3/`, bed-card round 11 and the code. The live plan was not opened.
- **Not checked on his plan:** that tomatoes have no usual count of drip lines; germination, spare plants, season and frost shown for tomatoes (the farm's or the list's defaults).
- **Made up:** that the plug tray and "counted from" are empty; 180 in; bed 13; the packet's order year, fridge and count; the spoken words. The page's voice is played, not heard.
- **Left out of the drawer:** percent sellable and dollars a bed foot. They stay on the page; his tomato figures were not to hand.
- **Not drawn:** Equipment, the 39 prices one after another, tubers, the bed card on the phone.

## Seen outside farming

| Example | Taken | Where |
|---|---|---|
| [Linear, Triage Intelligence](https://linear.app/docs/triage-intelligence) | A suggested value in a dashed edge beside plain accepted ones; the reason with it | The ground of its own, the source line |
| [TurboTax, automating data entry](https://karenavongampai.github.io/assets/pdf/KV%20Portfolio%20-%20Automating%20Data%20Entry%20in%20Tax%20Prep.pdf), a designer's case study | A warning by contrast: pulled figures look just like typed ones, so a banner must ask for a check | Pale differs in three ways, no banner |
| [Copilot in VS Code](https://code.visualstudio.com/docs/editing/ai-powered-suggestions) | Dimmed text where the answer goes; typing goes on | Typing over |
| [Superhuman autocomplete](https://help.superhuman.com/hc/en-us/articles/46005685782669-Autocomplete) | Ignoring it costs nothing | The same; its Tab key was turned down for forms |
| [Shape of AI, auto-fill](https://www.shapeof.ai/patterns/auto-fill) | Keep the difference until a person accepts | The crest goes when he takes it |
| [Apple, AutoFill everywhere](https://developer.apple.com/videos/play/wwdc2020/10115/) | The offer names its source and sits by the thumb | Scout's bar on the phone |
| [Family Values, Benji Taylor](https://benji.org/family-values) (read in a reader copy) | A thing that stays changes in place, it is not swapped | One figure from thin to bold |
| [Ramp, expenses](https://ramp.com/blog/how-ramp-users-finish-expenses-in-15-seconds) | Past entries fill the next one | "as on Contessa" |

Google Sheets' Smart Fill page was opened and shows no picture. No pictures of others are kept here.

## What the build needs

| Order | What | Files | Tier |
|---|---|---|---|
| 1 | The offers: for a field, a figure, its source, whether it moves anything. Pure rules, no screen, no AI. Tests: an offer changes no figure in the plan; "Keep all" leaves out whatever moves one | new `js/gaps.js`, reading `engine.js`, `cropdata.js`, `waterfeed.js` | T3 |
| 2 | The field and Scout's line, made once, on Crop data | `ui.js`, `cropview.js`, `css/app.css` | T2 |
| 3 | His last picking under cover, saved as the farm's own day | `cropview.js` `farmEndBox` (it exists) | His to set, no build |
| 4 | The bed card, lines pale in the picture until kept | `card.js`, `bedlines.js` | T2, after round 11 is kept |
| 5 | The seed count: the year from its order | `seeds.js`, with #1261 | T2 |
| 6 | Edit layout; the proposed length becomes pencil | `mapedit.js` | T2 |
| 7 | "Looks wrong" | `gaps.js`, `cropdata.js` | T3 |
| 8 | A field by voice | `scoutvoice.js`, with #1262 | T2 |
| 9 | Scout as a part that can be switched off | `features.js` | T2 |

`python3 pic.py fields-1-the-idea` and `python3 pic.py fields-2-in-the-app 1.3` make the boards, `python3 build.py` the page, `python3 test.py` presses it (57 checks: mouse, touch, keyboard, reduced motion, 320 to 1707 wide).
