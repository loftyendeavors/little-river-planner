# Pests and diseases: the page, round 2

Drawn December 23, 2026. **Not kept.** Nothing in `js/`, `css/` or `worker/` changed, and nothing is sent to a controller.

His words on round 1 (`../page/`): "This is great start, it just needs to be simplified, more graphical, work better on mobile and follow the design ethos I've been repeating." Look: `DESIGN.md`, "The next look", with the shared kit of the same day.

| Board | Holds |
|---|---|
| `page.webp` | The page, laptop and phone, before and after; the 13 two ways |
| `threat.webp` | Gray mold opened; speck, a threat with no rule |
| `releases.webp` | Releases and sprays, logging a spray, alerts and learning opened and folded |

## What changed
1. **One job leads:** "Dry the leaves", with the wet nights as its picture. Orange when something needs him tonight, green otherwise.
2. **Monday's walk is six looks.** Looks at the same spot in the same place are joined, so six cover 11 of his 13. The two left out are the beetles: cucumber beetles are past their peak, flea beetles want a cover on the sowing day.
3. **His 13 take a line each.** All 13 fit one phone screen (they ran 1,718 px before). Color on High and Medium only. "No rule yet" and "No reading" are plain gray words.
4. **The season shows real dates only:** seven threats. The other six have none and the card says so.
5. **Two pages, not three.** Alerts and learning are folded to a line each at the foot of the first.
6. **Three ways to dry House A,** each with what is known of it. 72°F is one of them, not the headline.
7. **REI and PHI** are the largest figures on a spray's card and form. Over 4 hours or 0 days is amber.

## Put to him
- **The page's order** and list A. Recommended: as drawn.
- **A wet August night in House A:** warm, vent or both. Drawn as a suggestion: both, by the controller's Dehumidify. Why: a vent or the louvers were already open 70% of that night in 2026, and 72°F costs the crop.
- **Days ahead to order.** 3 is a starting figure from round 1, never his.

## Real
- Crops, places and dates: the plan as read December 22, 2026 (`docs/data/pests-and-diseases/`).
- Wet-leaf hours, damp hours and Septoria points: House A's 2026 record through `../page/data.json`. "Over 85% since 11 last night": the hourly record, 85.0% at 11 pm on August 20, never lower through August 21.
- Usual weeks and the 2026 reports: `threats.csv`, `reports_ma_2026.csv`. REI and PHI: the sources in `../page/README.md`. Where none was found it says "none found".

## Watch out
- **Tonight's 12 hours is hindsight.** A night in the record is named by the evening it starts, so August 21's 12 hours had not happened yet that evening. The planner does not forecast damp inside a house (his word, December 19). Tonight is a dashed bar for that reason. On what was known, last night's 5 hours is Medium, not High. A build has to settle how "if it stays like this" is worked out. The kept Climate page draws the same 12 as "Tonight".
- **Leaf mold's 10.2** counts the day to 9 pm, so the phone's clock says 9:05.
- **Round 1 was a day early on the five damp nights.** The nights are August 17 to 21, so the fifth is tonight and the phone hears tomorrow at 7 am.
- **The leaf and fruit pictures are not photographs.** They are the walk's, made with Figma AI and not checked by a plant lab. Basil downy mildew and both beetles have none; they show the crop.

## Made up
The release and spray log, so the order and release days too; the clock; the spray being logged.

## Left out of the drawing, on purpose
The place filter and the "It's reported near" key (they belong behind "See all 52", not drawn); the circle on each row (one key adds all six looks, and each opened threat has its own); six-week bars; the pale "running out" weeks; the Plug house's empty row; the picker for days ahead; the sample notification; how right each alert was; the learning table by forecast; the form for a release; May 24.

## Not checked
On a real phone. Whether any label covers his crops: nothing on the page says so. Registration in Massachusetts. The project note on round 1 could not be opened from this session; its six faults were taken from `../page/walk.py`.

## Looked at outside farming (December 23, 2026; seen as pictures, none kept here)
| Example | Took | Where |
|---|---|---|
| [Avalanche forecast, explained by REI](https://www.rei.com/learn/expert-advice/how-to-read-an-avalanche-forecast.html) | One bottom line first, then a few problems, each with a picture and where it lies | The lead sentence; the walk's looks by place |
| [Oura, Today](https://ouraring.com/blog/new-oura-app-experience/) | One focus for the morning, far larger than the rest. Not its sky pictures | The lead block |
| [Hurricane Center, key messages](https://www.nhc.noaa.gov/refresh/graphics_at4+shtml/092957.shtml?key_messages) | Plain sentences beside the one chart that proves them | The lead: words left, nights right |
| [Datadog, Security Inbox](https://www.datadoghq.com/blog/security-inbox-prioritization/) | Worst first, with the reason on the row. Left: ten rows all in red | The 13 |
| [Watch Duty](https://apps.apple.com/us/app/watch-duty-wildfire-floods/id1574452924) | A pressed thing opens to two facts and its alert switch | The opened threat |
| [Medisafe](https://apps.apple.com/us/app/medisafe-medication-management/id573916946) | The next dose by its day, and one press to say it is taken | Order, Friday, Saturday; "Ordered", "Hung" |
| [Whoop's new home](https://the5krunner.com/2025/10/15/whoop-homescreen-gets-a-revamp/) | Tabs folded into one page that scrolls. Left: three dials of one size | Two pages, not three |

## To make one
`python3 before.py` pictures round 1 into `before/`. `python3 pic.py page` (or `threat`, `releases`) writes the PNG and lists what spills or is under 13 px. `kit0.js`, `kit.js`, `base.css` and `sys.css` are the shared kit, unchanged; `pests.js` and `pests.css` are this page's.
