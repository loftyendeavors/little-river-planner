# Forecast and Crop data, the missing pages: round 1

December 23, 2026, night. Forecast and Crop data are kept (8:01 pm); these pages complete them. **Drawn, not kept yet. Build nothing from here.** Nothing in `js/`, `css/` or `worker/` changed, and his live plan was not opened.

**His words they answer:** Forecast as it is, a 5: "just need some visual streamlining and to be made more attractive and maybe show more insights?" · "clear useful data that generates actionable insight is our goal, no wordy explanations either" · "there should be an affirmative action button when changing settings" · "needs to be easier to reject a scout suggestion".

| Board | Holds |
|---|---|
| `crops-1-picked.png` | Forecast, **Picked**: each crop by week against the forecast, the ones that are off first, each with one thing to do. Any figure pressed: the beds, plants, yield and share sold behind it, each changed in place |
| `crops-2-buyers.png` | Forecast, **Asked**: what is left after kitchens' asks, short weeks first; a short crop pressed; A list to send; the page on a farm without restaurants |
| `crops-3-figures.png` | One crop's every figure with its source; one figure of every crop down a column; prices one after another on the phone |

`python3 pic.py 1-picked` (or `2-buyers`, `3-figures`) draws a board and lists what spills.

## Real, and made up
- **Real:** the forecast by week, revenue and prices (`data.js`, read December 23). Beds, plants, yields and days behind the 193 lb of cucumbers. What each change does was run through the planner's own engine on `../../successions/round-11/core.json` (December 21): radish at 0.57 lb gives 82 lb in fall for 108; tunnel cucumbers at 10 lb give 170 lb that week and 3,332 lb a season; 35 ft of cucumbers set out July 30 on Front Field Extension 1 add 238 lb, September 3 to October 14; 35 ft of carrots sown June 14 on Extension 2 add 98 lb; greenhouse tomatoes at 13 lb give 2,820 lb.
- **Examples:** every picked amount and the culls; the kitchens and all they ask; the figures typed, the prices ticked, and Scout's November 25 (the date in the kept drawing of Scout in the fields).
- **Two readings met on tomatoes.** 20 in between rows, 10% personal use and 5 days of hardening off are from the December 23 reading; the December 21 file has 48, 15% and 7. "Yours" on the first two is therefore my reading of them, not checked. Dollars a bed foot are from the 21st.

## What the planner has today, and what is new
| Shown | Today | New |
|---|---|---|
| Picked amounts | Harvest entries by planting, marketable and culls (`harvestEntries`); a dialog that shows one week | The table, "Off by", and what to do |
| Forecast to compare with | Worked out from today's figures | **It must be kept as it stood.** Lower a yield and the past weeks' forecast falls too, so the miss disappears. T3 |
| The one thing to do | Nothing | A rule. As drawn: 12% or more off for the season so far. Under in every week: the yield. Under only lately: sow more. Over in every week: a kitchen. The 12% is mine |
| What kitchens ask | Weekly buyer demand, typed; a chef's sent plan, once accepted | What is left, by week |
| What kitchens usually take | **Nothing.** `js/sales.js` can read invoices into sales records, but no page shows a usual amount | Not drawn |
| A list to send | Everyone or one kitchen; week, four weeks, season by week or month; kinds, varieties, prices; copy, print, spreadsheet; chef link | Leaving a crop off with one press; what is open rather than the whole forecast; Text and Email, which open his own app filled in |
| Sources | Crop setting, Library, Farm default, Variety, Calculated | Yours, Defaults and Missing as a filter; pressing one shows the others he could use |
| Saving in Crop data | Each figure saves as it is typed | Changes gather, one key names them (his word, 9:31 pm) |

## Where today's things went
| Thing | Now |
|---|---|
| Recorded harvest, Buyer demand | The switch To sell, Picked, Asked |
| Chef links, Chef inbox | Kitchens, with its number (`../../chef-and-orders/round-1`) |
| Days, Weeks, Months, Whole season; Amounts, Dollars | Two menus, By week and Amounts, in Picked and Asked. To sell stays as kept |
| The line of facts (39 prices, best week, five crops) | On To sell only |
| Commercial and personal use | In the Amounts menu. **Not drawn** |
| Tags on a planting (gradually, clear, keeps, early, young stand) | In the bed's row when it is opened. **Not drawn** |
| Openings that fit; plan a succession | Sow more, and Plan it in Successions |
| Two season lists, by week and by month | Inside Season. **Not drawn** |
| Days by stage, varieties, products, plants a foot, cells to sow | In the drawer, as kept |
| "All figures" (every crop in one table) | Many crops at once, one figure at a time |
| Vegetables, Microgreens, Flowers in the crop list | The menu All 47 |

## Switched off
| Off | What goes | What closes up |
|---|---|---|
| Restaurants | Asked, Kitchens, the kitchens' names in the list, Offer 9 a week | The switch has two words; drawn on board 2 |
| Microgreens or flowers | Their key and rows | With one kind left there are no keys |
| Nursery | Trays and seed, nursery days | Bed and Harvest move over |
| Water | Drip lines and the word Water | Bed ends at frost |
| Towers, houses | Their row of days | One row, with no place named |
| Scout | The pale answers | The field reads "not set" |

## Looked at outside farming
| Example | Taken | Where |
|---|---|---|
| [Copilot Money, categories](https://help.copilot.money/en/articles/9504513-categories-tab-overview) | Color only where the pace is off; the budget is changed where it is read. Its pictures mostly did not load; the words were read | Off by, and a yield changed inside its figure |
| [Mixtable, bulk edit](https://apps.shopify.com/mixtable) | Changed cells stand out, a count of unsaved changes beside one key | Save 2 prices, confirm 5 |
| [RoomPriceGenie, rate calendar](https://roompricegenie.com/rate-calendar/) | A calendar of plain figures; the pressed one opens a small panel with one key | The short crop's card |

Three, not six to ten: Runway's help page could not be reached, and I stopped there. No picture of theirs is here.

## Not drawn
Every picking of a crop, with Undo; Asked and Picked by month and in dollars; the list for one kitchen, and by week; Yield, Days, Spacing, Trays, Seed and Water down a column; Every crop's defaults; a tower crop, a tray crop and a crop sold as two products in the new drawer; saving that fails; leaving with changes waiting; the movement.
