# The frame round the pages, round 1 (Dec 23, 2026)

The bar across the top, how the pages are grouped, saving, and everything else that stands around a page. A drawing, not a build. **Not kept yet.**

His words, December 23: 8:29 pm "well also need to address main navigation bar, seperation of categories, the bed card, saving, everything. dont want to leave any stones unturned" (the bed card is drawn elsewhere); 8:27 pm "remember to incorporate scout and autopilot everywhere appropriate"; 8:36 pm "remember for mobile, farmers have fat fingers".

| Picture | What it is |
|---|---|
| `shell-1-navigation.webp` | Before and after; three ways to group the pages, each on his whole laptop screen; the recommended one at true size, its groups, its menu, 1280 and 3440 wide |
| `shell-2-saving.webp` | The Saved key, all nine things it can say, its menu, two devices, the white lines, earlier plans, the cloud, the phone |
| `shell-3-everything-else.webp` | Loose ends, Find, Undo, short messages, the farm's name, "?", More on the phone, and where every control of today went |

`python3 pic.py <board>` draws a board. `before.py` pictures today's planner (made-up farm in `/tmp/lrf-work`). `bodies.py <Map round's folder>` pictures the pages that stand under the bar. Chrome only.

## What is proposed
1. **Four groups by what he is doing.** Home alone, then Plan (Map, Timeline, Successions, Forecast), Work (Tasks, Nursery, Orders), Houses (Climate, House A, House B, Glass house, Water, Pests), Crops (Seeds, Crop data). `NAV` in `shell.js` is the one list; the bar, the menus, the side menu and the phone's More all follow it.
2. **One row.** The group he is in shows its pages in the row; the others are one word. Pressing a shut group goes to its first page. Pointing at it lists its pages, one press each. Where there is room more groups stand open: all of them at 3440. Where there is not (1280), Find, Undo and Scout lose their words, then the open group its name.
3. **Each house in the row** answers his criticism of two rows on Climate (#1274): the houses leave Climate's own row. Climate's Now, Season and Setup are for the Climate round.
4. **The farm's name is a key** for what was in the Save menu and has nothing to do with saving: Features (now "Parts of the planner"), photos, What changed with the build number, help.
5. **Saved is one key that says one of nine things.** Green: safe. Amber: safe here only, nothing to do. Orange: he has to press something. The menu answers "is it safe" and "where" first.
6. **"Keep both" leads when two devices changed the plan.** The joining exists (`js/merge.js`), but today it is a switch on each device inside Cloud sync. When it can't be done safely the other two keys stay. T3 to build.
7. **Plantings with no bed are counted in Loose ends** in place of a badge of their own. A change to `DESIGN.md`, "Loose ends"; his to say.
8. **Messages are white, in one place,** with Undo in words. What Autopilot did carries its green mark; it only does what he approved.
9. **More on the phone** has the laptop's groups and order. The bottom bar is untouched. Keys 48 or more, rows 56 or more, 12 between opposite keys.

## The three ways, measured on his 1707 x 842
| | A. Every page in the row | B. The open group (recommended) | C. A side menu |
|---|---|---|---|
| Presses | 1 | 1 in the group or to a group's first page; else point and press | 1 |
| Words read | 13 | 9 on Forecast | 16 and 4 headings |
| Room left in the row | 154 px; three houses need about 240 | 239 px on Plan, 98 on Houses | |
| Forecast | 16 crops, a week 35 px | the same | 19 crops, a week 30 px |
| The farm on the Map | | the same | 1204 px wide becomes 1004, a sixth smaller |

He gave a side menu a 4 on board 1 (J2, "this sort of simpicty and smoothness is very nice"), and the bar as it is a 3 (J1). C is refused only because it takes width from the season tables and from every page kept tonight.

## Outside farming: what was looked at
Pictures opened on December 23, except the last three rows, which were read. None is copied here.

| Example | Taken | Where |
|---|---|---|
| [Google Docs, saved to Drive or to this device](https://workspaceupdates.googleblog.com/2020/06/new-save-status-online-offline-google-docs.html) | The state says where, in two or three words, beside one mark; no connection reads as saved, not as an error | Saved, Saved here |
| [Linear's sidebar](https://linear.app/changelog/2024-12-18-personalized-sidebar) | Small gray group names over plain page names; rarely used things behind one word | The open group's gray name; the shut groups |
| [Shopify's admin, 2026](https://www.shopify.com/blog/admin-new-look) | Only the section in use shows its pages; the assistant has one fixed place | Way B; way C; Scout at the end |
| [Word's ribbon](https://support.microsoft.com/en-us/word/customize-the-ribbon-in-word) | A named group round things that belong together | The pale tray |
| [Things, Quick Find](https://culturedcode.com/things/features/) | One box finds pages and things together, with a last line that goes on | Find, with Scout as its last line |
| [Figma's version history](https://www.digidop.com/blog/history-figma-how-to-restore-an-older-version) | Named versions apart from the many kept by itself | Earlier plans |
| [Apple's macOS page](https://www.apple.com/os/macos/) | Seen as a warning: two rows of navigation, one over the other | Never a second row |
| [Pages for iCloud, conflicts](https://support.apple.com/guide/pages-icloud/resolve-document-conflicts-gil07d27350d/icloud) (read) | Both versions side by side before choosing. Its loser is deleted; ours is kept | Two devices |
| [Dropbox's marks](https://help.dropbox.com/sync/macos-sync-icons) (read) | Left: a dozen small icons that have to be learned | Words on every state |
| [Visa's horizontal navigation](https://design.visa.com/components/horizontal-navigation/usage/) (read) | No more than seven at the top level | Five |

## Real and made up
**Real:** his crops, beds, dates, pounds and dollars (`/home/claude/shared/kit/data.js`), 602 plantings, 422 on the map, the 5 crops to check, the last builds' lines (shortened), every state, control and rule of saving (read from `js/appsave.js`, `sync.js`, `backupui.js`, `main.js`, `panels.js`, `series.js`, `features.js`, `changes.js`, `find.js`).
**Made up:** all save times and dates, the earlier plans' names and counts, the clash between devices, the counts in Loose ends and on Work, the 7 zones, the counts in More, the messages.
**Before** pictures show the made-up farm. The strip for two devices was staged by handing the page the planner's own state, not with two real devices. The Forecast is the kept drawing; the Map is the newest one, not kept.

## Not drawn
Home, Pests, a house's page and the bed card (other rounds). Scout's own card (kept Dec 22). The joined dialog when joining is refused. A stored plan that can't be opened has the line for "no plan here"; its two extra keys (Download what is stored, Carry on from the plan shown) are kept but not pictured. A folder that needs reconnecting is said on the folder's line. Invite links (a trial behind `?invites`). How it moves: another round has it. Safari, touch on the laptop and a screen reader were not tried.

## Where the shared look did not fit
- The bar's keys are 36 to 40 high, not 40, inside its 52, as in the Map's drawing.
- The kit has no amber mark; #d18a16 is used for "saved here" only.
- The kept Forecast has a black key ("A list to send") and white chosen sides where the kit says green. Left as kept.
