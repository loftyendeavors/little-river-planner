# Saving, sign-in and settings, round 2 (Dec 23, 2026)

His words: 9:09 pm "the whole saving / log in setting features needs radical simplification". 9:31 pm "there should be an affirmative action button when changing settings to committ rather than just relying on a back button or getting out of the interface". 9:14 pm "remember this app has to be easy to scale down and strip entires features off seamlessly and easily". 8:36 pm "farmers have fat fingers". It replaces board 2 of round 1 and the menu under the farm's name on its board 3. The rest of round 1 stands; its bar is now the six pages. **Not kept yet.**

`shell-r2-saving-signin.webp` is the board. `python3 pic.py shell-r2-saving-signin` draws it from round 1's parts; `count.py` counts today's words and keys in the running planner.

## What he sees
| | Today | Now |
|---|---|---|
| Words: save menu, cloud set-up and connected, snapshots, features | 545 | 303, on seven phone screens |
| Keys and boxes there, not counting the list of versions | 35 | 28, Back and Cancel included. The first drawing said 21 without them |
| Things the bar can say | 27 | 3: nothing, "No connection, saved on this laptop", one orange with one key |
| A new phone | 4 presses, and an address and a passphrase to look up and type | 3 presses, his email and a code the phone offers by itself. Later his face or finger |
| Two devices changed the plan | Asked each time, unless a switch was found and set | Never asked. A clash is a row in Loose ends with both values |

## Every one of the 27, from `js/appsave.js` (`showStatus`, `storeStatus`) and `js/main.js`
18 show nothing, 3 the calm line, 6 the orange.

| Today | Now | Why |
|---|---|---|
| Saved · cloud 4:05 PM | Nothing shown | Safe |
| Saved · folder + cloud | Nothing shown | Safe |
| Saved · folder 4:05 PM | Nothing shown | No folder any more |
| Saved on this device | Nothing shown | Signed in, it is in both places |
| Saving… | Nothing shown | A second or two |
| Sending to the cloud… | Nothing shown | The same |
| Saving to folder… | Nothing shown | No folder |
| Opening plan… | Nothing shown | The page itself opens |
| Opening from the cloud… | Nothing shown | The same |
| Taking in changes… | Nothing shown | Taken in while you pause |
| Newer plan in the cloud | Nothing shown | Opened by itself |
| Cloud holds another plan | Nothing shown | Joined by itself |
| Folder holds another plan | Nothing shown | No folder |
| Folder needs reconnecting | Nothing shown | No folder |
| Folder save failed | Nothing shown | No folder |
| Not saving in this window | Nothing shown | The window you press works |
| Sample plan | Nothing shown | The sign-in page |
| Stored plan unreadable | Nothing shown | Fetched again. The bad one is kept |
| Saved here · cloud waiting | The calm line | Sent when there is a connection |
| Saved · folder · cloud waiting | The calm line | The same |
| Cloud sync failed | The calm line | Tried again by itself. After a day it turns orange |
| Save failed | The orange | Save it tries again. If it can’t, it puts a file in Downloads and says so |
| Browser full | The orange | The same |
| Not saved | The orange | The same |
| Not saved in this view | The orange | The same |
| Cloud needs the passphrase | The orange | “You’re signed out here.” One key: Sign in |
| Not loaded | The orange | “The planner didn’t open.” One key: Open again |

What makes that true and is **not** true today:
- **Newer plan:** opened by itself only at start-up today; later it is offered. It has to be taken in while the page is idle, as a join is.
- **Cloud holds another plan:** joined where `join` is on. Joining is refused when a whole plan was loaded on one device, when this device has no copy of the shared start, or when a test of the merge fails. Then the account's plan stands, this device's whole plan is kept as a version named for the device, and Loose ends says so. **This changes today's rule** (nothing is replaced until he chooses), so it needs his yes with the rest.
- **Not saving in this window:** the hand-over exists (`takeOver`) but needs a press and a reload. The first press in a window has to do it.
- **Cloud sync failed:** calm for a day, then orange. Never silent for longer.
- **Browser full:** the plan is limited by the browser's small store (about 5 MB). The larger store already holds a copy and has to lead.
- The orange has one look and one key and says one of three things: "Your last change isn't saved" (Save it), "You're signed out here" (Sign in), "The planner didn't open" (Open again).

## Where today's menu went
| Today | Now |
|---|---|
| Save now, Ctrl S | Dropped. Ctrl S does nothing harmful: it says "Your work saves itself" once; in a set-up form it presses the green key |
| Keep the plan in a folder, change, stop, reconnect | Dropped, last of all. The daily versions and "Take a copy with you" replace it. His question 2 |
| Cloud sync: address, passphrase, sync now, disconnect, ask or keep both | The sign-in page; Sign out of a device; the rest by itself |
| Name of this device | Filled in by itself; pressed to change in You and your devices |
| Snapshots | Earlier versions. The ones he named come along with their names; taking one by hand is dropped, since every day and every going-back is kept |
| Features | Your farm, What your farm does |
| Download and Load a backup | Take a copy with you: take one, or bring one back. Bringing one back is a change like any other, with Undo |
| Add photos | Photos |
| What changed, the build number | The "?" of the page that changed; the number at the foot of Settings |

## The green key
A set-up form gathers its changes. Nothing in the plan moves until its key is pressed.
1. **Where:** on the phone fixed over the bar, 56 high, Cancel 112 wide at the left, the green key the rest, 12 between. On the laptop at the foot of the card, Cancel then green, at the right. Nowhere else, on any page.
2. **Its words:** one change is named ("Turn off Towers", "Save the frost date"), more are counted ("Save 2 changes"). With nothing changed there are no keys. A change put back by hand is no longer counted.
3. **What waits** is pale green with "Was May 1" under it. What a change does is said on its row before the key is pressed.
4. **Leaving** (Back, Esc, another page, closing the card): Save, Don't save, Stay. Pressing outside the card is Stay. If the window or phone closes first, the changes are kept on that device and still wait; they are never sent to another device.
5. **After:** one line, with Undo for all of them as one step. If another device changed the same field meanwhile, Loose ends has the row.
6. **Movement** (rules of `docs/design/motion/`): the two keys rise 8 px and fade in, 240 ms, once; a row turns pale green with no movement; a part switched off closes up 300 ms after Save, never while he is choosing. None with reduced motion on.

It is already so for the season's dates and the farm's name (`js/season.js` drafts them and has a key), and for buyer demand, a harvest, a seed lot, a new variety and a succession.

## Every form, and which of the three it is
**W** = work, saves itself with Undo. **K** = waits for the green key. **O** = a key of its own each time. "Today" is read from the code.

| Form | Kind | Today | Why, where it is not plain |
|---|---|---|---|
| Ticking a job, putting it off, Finish 8 towers | W | At once | |
| Moving, copying, swapping, splitting a planting on the Map or Timeline | W | At once | |
| The bed card: dates, plants, rows, drip lines, length, grown for | W | At once | One planting, seen beside its bed. The kept card says "Saved" with Undo |
| Harvest written down | W on the phone's box, K on the laptop's form | Record harvest | The kept phone drawing has Save over the keyboard: that is the key |
| Seed count, by hand or voice | As kept: its own Save on each packet, or a spoken yes | Save | Not reopened |
| Supplies on hand | W | At once | A count, like a harvest. Each has Undo |
| Walk answers, a find, a photo | W | At once | |
| A door opened or shut, a tank emptied or refilled | W | At once | It says what he did, not how a thing is set |
| Weekly buyer demand | K | Save demand | |
| Successions: add; edit what remains | O | Add; Apply changes | It makes or moves many plantings; the key says how many |
| **Crop data: days, spacing, yield, nursery figures** | **K** | At once | **In between.** It feels like filling in a table, but one figure can move dozens of plantings, seed and revenue. The key is where that is said: "Save 2 changes", with what moves over it. Changes gather for one crop; opening another asks |
| **A crop's price** | **O, on its row** | At once, then Confirm price | **In between.** 39 wait to be confirmed, so gathering would slow him. "Confirm $3.50" is the green key already kept, and Enter goes to the next. A price typed and not confirmed waits like any change |
| A variety's own days and yield; its name, supplier, link | K | Save | Same rule as Crop data |
| Add a crop, a variety, a garden | O | Add | |
| **Nursery set-up: benches, tray rules, hardening off** | **K** | At once, field by field | **In between.** Each field moves the bench chart for the season. The chart may show the waiting figures, dashed |
| **The layout: drawing and moving beds** | **K for the visit: "Save 6 changes"** | At once, then Done | **In between, and the hardest.** Drawing is handwork, so each step has its own Undo while he draws. But "Done" that saves nothing is just what he objected to. The draft is kept on the device after every step, so an hour's drawing can't be lost. The drawing round for the farm's set-up should settle it |
| Your farm: name, year, frosts, parts on or off | K | Name and dates: a key. Parts: at once | |
| Phone alerts, Scout's voice, name of a device | K | | |
| Climate set-up: heaters, fans, net, cloth; meters; which Dosatron feeds what | K | At once | |
| A clock's or a zone's facts (what it waters, its limit) | K | | Nothing is sent |
| **A set point, a run, a stop, a week's schedule, Autopilot's suggestion** | **O** | Send, Approve | Sending to equipment never shares a key with anything else, and is never "Save". Stop never asks |
| Season's settings for a house | O: accept, then apply | Adds to To do | His word on #1275 |
| A kitchen's share, exceptions, usual days; where its invoices go | K | Share: at once | Invoices' addresses also change QuickBooks: the key says so |
| Make or withdraw a chef's link; answer a request; publish | O | Its own key | Someone else sees it |
| Make or send an invoice | O | Its own key | |
| Sign out a device, go back to a version, bring in a copy, start over | O | Its own key | |
| A suggestion of Scout's or Autopilot's | O, both ways: take it or refuse it, same size, 12 apart, one Undo | | His word, 9:27 pm. Not drawn here |
| Labels, colors, zoom, filters, sorting, the week shown | Neither | At once | Looking, not changing. No key, no Undo |

**Where I am least sure:** Crop data. A key there adds a press to a page he fills in at a run. If he finds it slow, the way back is one key for the whole visit, not saving at once.

## Switching a part off
One switch a part. Its row says what leaves before Save, then one Undo. **Open:** today a part switched off goes from the Map, the lists and the benches, but the Forecast goes on counting its plantings (`js/harvestview.js` never asks). Either is defensible; the row must say which, in dollars. Today `js/features.js` has four keys (water, climate, towers, crates); nursery, orders and pests need theirs. A new small farm starts with all off, as `blank()` does now.

| Off | What goes | What closes up |
|---|---|---|
| Greenhouses | Every house's page and the walk of the houses, Houses on the phone's bar | The bar on the phone has four keys. With Water on, Water takes that place |
| Irrigation and feed | Water, its jobs, Autopilot's water lines | Growing keeps the houses; with greenhouses and pests off too, it goes |
| Nursery | Nursery, trays and benches, sowing sheets | Tasks keeps the sowing day as one line |
| Restaurants | Orders, chef pages, invoices, demand on Forecast | Harvest shows no switch |
| Pests and diseases | Pests, its looks on the walk, its alerts | Growing closes up |
| Towers; Crates and pots | Their gardens, sheets and benches | The rest of the Map and lists |

The bar is the six pages of `design/six-pages` (`docs/design/shell/six-pages/`, not kept yet). With every part off four are left: Today, Plan, Harvest, Crops. A page with one view left shows no switch. Nothing is grayed, and nothing says "off" except the switch itself. Way B of round 1 is replaced by that drawing.

## What has to be built, in order (all T3 but the last)
1. **Joining by itself** on every device, clashes to Loose ends. The merge and its five tests exist (`js/merge.js`); turning it on takes a copy first, as now, without asking.
2. **Versions for the season.** One a day all season (30 days in the account and 20 on the device today), one for each hour of the last two days, and one before any going back. Going back is written as a change on the same line, so other devices take it in and Undo works.
3. **Both places at once and the three states.** The larger store leads; a change reaches the account even when the device can't keep it.
4. **Sign-in by code.** On Cloudflare only, as decided. Cloudflare Access can [email a one-time code](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) that ends after 10 minutes, and since [November 6, 2026 takes face and finger](https://developers.cloudflare.com/cloudflare-one/changelog/access/). Its sign-in lasts [a month at most](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/), so it should only open the door once and the planner's own device key carry on as now (180 days, renewed while used). The page drawn here is ours, not Cloudflare's; if Access can't sit behind it, the service sends its own code, and [mail to any address needs the paid plan](https://developers.cloudflare.com/email-service/). To be tried before it is promised. His three devices stay signed in and he types nothing.
5. **Settings and the green key** (T2 for a form that only gathers; T3 where it writes figures, as Crop data does). The old menu goes; then the passphrase and the folder, after two weeks with no difference between old and new.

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
Real: the counts, the 27 lines, the map (the newest drawing, not kept), 602 plantings' farm. Made up: the email and code, the devices and times, the days and their changes, the frost dates, the clash, the two waiting changes. 185 tower plantings is his (read December 23 for the Timeline). "Before" is the example farm.

## Not drawn
Photos and Take a copy opened; a wrong code; an email nobody invited; two farms on one email; signing out this device; a very long clash list; Safari.
