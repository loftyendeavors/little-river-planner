# The corners, round 1 (Dec 23, 2026, night)

What a page looks like when it is empty, offline, wrong, new, small or very wide. Drawings, not a build. **Not kept yet.** He has not seen them.

His words behind it: "dont want to leave any stones unturned" (8:29 pm); "farmers have fat fingers" (8:36 pm); "easy to scale down and strip entires features off" (9:14 pm); "clear useful data that generates actionable insight ... no wordy explanations" (10:11 pm); "scout can be annoying so needs to be super easy to silence" (10:02 pm).

| Board | Holds |
|---|---|
| `corners-1-offline.png` | No signal, what waits, coming back, a save that failed, two people with one bed, the short message white against dark |
| `corners-2-empty.png` | The first day on all six pages and the Map, a search that finds nothing, a word typed wrong, a day with no jobs |
| `corners-3-signin-help-print.png` | Wrong code, old code, not invited, no signal yet, a page not open to you; what's new, "?", print, photos, a copy; three rules side by side |
| `corners-4-screens.png` | Today, the Map and Crops on 1280, 1707 and 3440, at one scale |

`python3 pic.py 1-offline 1.12` draws a board (4 at 1.15). `c.css` and `c.js` are the bar, the phone, the lists, the Map and the crop table, all drawn to any width. `look/` is the Map part's shared farm look with two switches added: no crate names on a very small map, and quieter names under 1 px a unit. `sheets/` are pages of `print-r4-1-field.png`.

## Proposed rules, for DESIGN.md if he keeps them
1. **One short message.** White, 56 high, corner 16, one tick, a few words, one key: Undo. Laptop: middle, 20 over the foot. Phone: over the bar, full width, Undo 96 by 48. Gone after 8 seconds; Undo in the bar still takes it back. **White, not dark:** both were laid on the Map, a list and the cards. Dark reads sooner, but it is the heaviest thing on a pale page and shouts each time a job is ticked. White needs its hairline and a real shadow, or it is lost on a white list.
2. **One ×.** Round, pale, at the top right: 40 on the laptop. It closes or refuses, nothing else. On the phone closing is a word, a wide key, and pressing outside; × stays only on Scout's figure in a field (60 to press). The square × of the towers, bed card and Forecast drawings becomes this one.
3. **Quiet.** One word and one key for silencing Scout: at the end of Scout's bar while it talks or offers. After that Scout's head is pale and says "Scout, quiet" on the laptop, "quiet" under the head on the phone; pressing it brings it back. The tour's third round uses the same word. On a keyboard, Esc does it while Scout talks. "Silence", "Mute" and pressing the head to silence go.
4. **Two greens.** Full green with white letters in a card is always the key that says yes, one a card. What is chosen in a card is pale green with a green edge. Full green outside a card says where you are: the page in the bar, the day in the calendar bar. So the kept bar and calendar bar don't change; the switches in the print window, Houses on the phone and Harvest on the phone do.
5. **No signal is one strip.** Phone: 48 high over the bar on every page, one press. Laptop: in the bar. It shows a card for 5 seconds as the signal drops, then only the strip. It counts what waits to be sent, not what is saved.
6. **Nothing waiting is ever shown as sent,** and a reading without signal is gray with its time.
7. **An empty page** says why in one sentence and has one green key. Its frame stands behind it, pale. An empty page and an empty search have different words.
8. **Wide screens.** A list column stops at 560. New room shows the next thing he would have opened: tomorrow, the map, the season beside the farm, the crop beside the list. From 2400 on, Find is an open box and Plan needs no Farm and Season switch. Under 1400 a side panel opens over the page and shuts with ×; the calendar bar takes one line; the farm's cards go under the lists.

## Real choices, with my recommendation
1. **A house setting pressed without signal.** Water is decided: what waited is sent when the clock is back, however late. For a house I would **ask again after an hour** ("Still want 76° in House A?") and send by itself within the hour. A vent or heat setting from the morning can be wrong by evening.
2. **Two people changed the same thing.** The later one stands in the plan until he presses a day; it waits in Loose ends. Settled in shell round 2 for two devices; here with a name on each.
3. **A page someone may not open** is not in their bar at all. The page drawn is only for a link sent to them. Who may open what is not designed.

## Settled on the way
- A wrong code: three more tries, then a new code is needed. An uninvited email is told so only after its code is right, so the page can't be used to find out who has a farm. While growers are invited one by one, an unknown email doesn't start a farm; later the same page does, as kept.
- First sign-in needs signal once.
- What's new never opens by itself: one message, once, then it is under the farm's name.
- "?" is six lines at most, each with "Show me", which lights the place on the page.
- A copy brought back shows then and now first, and today's farm stays in Earlier versions.
- A save that fails twice puts a copy in Downloads and says so (shell round 2). Not drawn again.

## Switched off
| Off | What goes here |
|---|---|
| Greenhouses | Houses in "waiting", gray readings, the houses block on Today; the phone's bar has four |
| Irrigation | Its line in "waiting"; with houses off too, "waiting" is only photos and the count |
| Nursery | Its empty page, its line in What's new, Nursery in Print |
| Restaurants | Pick in Print |
| Scout | "Do it with Scout", "Or ask Scout", Quiet. The green key stays alone |

## Real and made up
**Real:** April 12 to 18 with its jobs, trays, plants and beds; the weeks after; 47 crops with price, season and revenue; the beds on July 8; Front Field South through 2027; Front Field North 12's carrots (sown April 19, picked from June 28); 602 plantings; $101,934; the three new things (real lines, shortened); lettuce's figures.
**Made up:** Hollow Oak Farm; Maria and Sam; what waits, the times and the temperatures; that Monday and Tuesday are done; the counts of December 21; the code; that 5 varieties have no photo (the kit has none for them). July 2 for the later sowing is April 23 plus the same 70 days. The printed sheet is the made-up farm's. Prices in the crop list are season revenue over amount, set to the nearest quarter where that fits; tomatoes $4.00 is from the kept list.

## Looked at outside farming
| Example | Took | Where |
|---|---|---|
| [Quip, unsaved changes](https://desktop.quip.com/blog/work-offline-new-unsaved-changes-indicators) (seen) | One line with a count, pressed to list what waits, gone once sent. Its red was left: nothing is wrong | The strip and "3 waiting" |
| [Shopify, empty state](https://shopify.dev/docs/api/app-home/patterns/compositions/empty-state) (seen) | Why, then one key; empty and "nothing matched" worded apart | Every empty page, the search |
| [Material, offline states](https://m2.material.io/design/communication/offline-states.html) (seen in part) | Show what is there, not an error page | The Map without signal |
| [Notion, working offline](https://www.notion.com/help/guides/working-offline-in-notion-everything-you-need-to-know) (read; pictures did not load) | Left: choosing pages to keep offline beforehand. Here the whole farm is on the phone | |
| [Things 3](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/) (seen) | A big title over white, no frame round an empty day | A day with no jobs |
| [macOS print window](https://macmost.com/tips-for-using-the-ventura-print-dialog.html) (read) | One mode, the pages beside the choices. Its hidden Print key was left | Print |

## Not drawn
A page of these with every part switched off (the table above says what goes); "?" on the phone's Map (its place would be under Show) and on the 1280 Map; The orange on the Map; two people on more than one thing; a third person's bar; Photos while adding; the 3440 Nursery, Houses and Harvest; a tablet; dark evening use. Safari was not tried.
