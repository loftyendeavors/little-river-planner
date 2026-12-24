# Saving, sign-in and settings, round 2 (Dec 23, 2026)

His words: 9:09 pm "the whole saving / log in setting features needs radical simplification". 9:14 pm "remember this app has to be easy to scale down and strip entires features off seamlessly and easily". 8:36 pm "farmers have fat fingers". It replaces board 2 of round 1 and the menu under the farm's name on its board 3. The bar (way B) and the rest of round 1 stand. **Not kept yet.**

`shell-r2-saving-signin.webp` is the board. `python3 pic.py shell-r2-saving-signin` draws it from round 1's parts; `count.py` counts today's words and keys in the running planner.

## What he sees
| | Today | Now |
|---|---|---|
| Words: save menu, cloud set-up and connected, snapshots, features | 545 | 267, on the six phone screens and the devices panel |
| Keys and boxes there, not counting the list of versions | 35 | 21 |
| Things the bar can say | 27 | 3: nothing, "No connection, saved on this laptop", one orange with one key |
| A new phone | 4 presses, and an address and a passphrase to look up and type | 3 presses, his email and a code the phone offers by itself. Later his face or finger |
| Two devices changed the plan | Asked each time, unless a switch was found and set | Never asked. A clash is a row in Loose ends with both values |

## Every one of the 27, from `js/appsave.js` (`showStatus`, `storeStatus`) and `js/main.js`
On the board, one by one: 18 show nothing, 3 the calm line, 6 the orange. What makes that true and is **not** true today:
- **Newer plan:** opened by itself only at start-up today; later it is offered. It has to be taken in while the page is idle, as a join is.
- **Cloud holds another plan:** joined where `join` is on. Joining is refused when a whole plan was loaded on one device, when this device has no copy of the shared start, or when a test of the merge fails. Then the account's plan stands, this device's whole plan is kept as a version named for the device, and Loose ends says so. **This changes today's rule** (nothing is replaced until he chooses), so it needs his yes with the rest.
- **Not saving in this window:** the hand-over exists (`takeOver`) but needs a press and a reload. The first press in a window has to do it.
- **Cloud sync failed:** calm for a day, then orange. Never silent for longer.
- **Browser full:** the plan is limited by the browser's small store (about 5 MB). The larger store already holds a copy and has to lead.
- The orange has one look and one key and says one of three things: "Your last change isn't saved" (Save it), "You're signed out here" (Sign in), "The planner didn't open" (Open again).

## Where today's menu went
| Today | Now |
|---|---|
| Save now, Ctrl S | Dropped. Ctrl S does nothing harmful: it shows "Everything saves itself" once |
| Keep the plan in a folder, change, stop, reconnect | Dropped, last of all. The daily versions and "Take a copy with you" replace it. His question 2 |
| Cloud sync: address, passphrase, sync now, disconnect, ask or keep both | The sign-in page; Sign out of a device; the rest by itself |
| Name of this device | Filled in by itself; pressed to change in You and your devices |
| Snapshots | Earlier versions. The ones he named come along with their names; taking one by hand is dropped, since every day and every going-back is kept |
| Features | Your farm, What your farm does |
| Download and Load a backup | Take a copy with you: take one, or bring one back. Bringing one back is a change like any other, with Undo |
| Add photos | Photos |
| What changed, the build number | The "?" of the page that changed; the number at the foot of Settings |

## Switching a part off
One switch a part, one line of what leaves, one Undo. Today `js/features.js` has four keys (water, climate, towers, crates); nursery, orders and pests need theirs. A new small farm starts with all off, as `blank()` does now.

| Off | What goes | What closes up |
|---|---|---|
| Greenhouses | Climate, every house's page, the walk of the houses, Houses on the phone's bar | The bar on the phone has four keys. With Water on, Water takes that place |
| Irrigation and feed | Water, its jobs, Autopilot's water lines | Houses keeps the houses; with greenhouses off too, the group goes |
| Nursery | Nursery, trays and benches, sowing sheets | Tasks keeps the sowing day as one line |
| Restaurants | Orders, chef pages, invoices, demand on Forecast | Work is Tasks and Nursery |
| Pests and diseases | Pests, its looks on the walk, its alerts | Houses closes up |
| Towers; Crates and pots | Their gardens, sheets and benches | The rest of the Map and lists |

Rules for the bar: a group with one page left is that page, with no group name. When all the pages fit the row there are no groups. Nothing is grayed, and nothing says "off" except the switch itself. Always there: Home, Map, Timeline, Successions, Forecast, Tasks, Seeds, Crop data.

## What has to be built, in order (all T3 but the last)
1. **Joining by itself** on every device, clashes to Loose ends. The merge and its five tests exist (`js/merge.js`); turning it on takes a copy first, as now, without asking.
2. **Versions for the season.** One a day all season (30 days in the account and 20 on the device today), one for each hour of the last two days, and one before any going back. Going back is written as a change on the same line, so other devices take it in and Undo works.
3. **Both places at once and the three states.** The larger store leads; a change reaches the account even when the device can't keep it.
4. **Sign-in by code.** On Cloudflare only, as decided. Cloudflare Access can [email a one-time code](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) that ends after 10 minutes, and since [November 6, 2026 takes face and finger](https://developers.cloudflare.com/cloudflare-one/changelog/access/). Its sign-in lasts [a month at most](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/), so it should only open the door once and the planner's own device key carry on as now (180 days, renewed while used). The page drawn here is ours, not Cloudflare's; if Access can't sit behind it, the service sends its own code, and [mail to any address needs the paid plan](https://developers.cloudflare.com/email-service/). To be tried before it is promised. His three devices stay signed in and he types nothing.
5. **Settings** (T2). The old menu goes; then the passphrase and the folder, after two weeks with no difference between old and new.

**What protects his plan meanwhile:** a whole copy put aside before each step; old and new saving side by side, compared by fingerprint; the made-up farm first, then a test grower's, his last; one step back at each stage. His own plan stays on today's saving until after January 18 (`docs/PRODUCT.md`).

## Against earlier decisions
- "A username and a real password" (Dec 5) becomes a code by email. His question 1.
- The test-user agreement stays: one tick, only for a new grower.
- A code, not a link: on an iPhone a link opens Safari, which [shares nothing with the planner on the home screen](https://intercom.help/progressier/en/articles/10433517-can-you-use-magic-links-in-a-pwa).

## Outside farming: what was looked at
| Example | Taken | Where |
|---|---|---|
| [Notion's sign-in](https://www.notion.so/login) (seen) | One box and one key in the middle of an empty page. Its six other ways in were left | Sign in |
| [Cloudflare Access's code page](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) (seen) | "Send me a code" as the key's words | Sign in |
| [Photos on iPhone, Days](https://support.apple.com/en-asia/guide/iphone/iph3d267610/15.0/ios) (seen) | The picture large, the days as the way through it | Earlier versions |
| [Google Docs, saved to this device](https://workspaceupdates.googleblog.com/2020/06/new-save-status-online-offline-google-docs.html) (seen, round 1) | No connection reads as saved | The calm line |
| [Time Machine](https://support.apple.com/guide/mac-help/mh11422/mac) (read) | See it as it was before restoring | Going back |

Linear's sign-in did not load.

## Real and made up
Real: the counts, the 27 lines, the map (the newest drawing, not kept), 602 plantings' farm. Made up: the email and code, the devices and times, the days and their changes, the frost dates, the clash. "Before" is the example farm.

## Not drawn
Photos and Take a copy opened; a wrong code; an email nobody invited; two farms on one email; signing out this device; a very long clash list; Safari.
