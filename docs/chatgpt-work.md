# What ChatGPT left

ChatGPT (signed "ChatGPT (Astra)", earlier "Codex") worked on the planner until December 20, 2026. Its account was deleted on December 21 and the owner took it out of development that day. This page lists what it left and where each piece goes. Checked December 21, 2026, against every branch, every pull request, the issue comments and the names and deploy times of the farm's Cloudflare services.

## Merged already

This work needs no rescue. All of it is on `main` except #807 and #811, which are on `chef-link/stage-1`. The larger pieces since December 18:

| Area | Pull requests |
|---|---|
| Restaurant orders, picking, packing, invoice job | #891, #955 |
| Chef links and Forecast's chef inbox | #805, #807, #808, #811, #850, #852, #890 |
| Leaks, repairs and midday wilt | #882, #883, #885 |
| Climate history, doors, sunrise timing, glass house floor | #949, #951, #952, #953, #956 |
| Hardening days | #944, #946 |

The chef page itself lives on `chef-link/stage-1` by design. The three `backup/chef-*` branches cut from that page hold nothing it lacks, and the fourth, `backup/chef-planner-20261219-8bdfb9b`, is already on `main`.

## Unfinished, saved on GitHub

| Piece | Where | Next step |
|---|---|---|
| Scout in the planner | #948, branch `chatgpt/947-river-planner` | An Opus reading of the exact head, then merge. It carries #947 and #974; the rename is #950 |
| Earlier Scout seed count and bed walk | #879, branch `chatgpt/877-river-seed-inventory` | Close as replaced once #948 merges |
| Voice in the field | #871 | Kept here as `docs/field-voice.md` and in `docs/IDEAS.md` |
| "Did the last watering work?" drawing | branch `design/897-last-watering`, #897 | Kept here in `docs/design/proposals/897/`; waits for the owner's keep |
| Controller-run collector | #172, closed Dec 5 | Parked by the owner. Its commits are kept by the pull request |
| Grower accounts | #109, closed Dec 5 | Parked by the owner. Its commits are kept by the pull request |

#804 was replaced by #807. #853 holds nothing that #852 did not merge. #773 was a rules proposal, replaced by #886.

## Finished but never uploaded: rebuild these

ChatGPT reported both as built and tested on its own machine. No branch or pull request holds the code.

| Issue | What was lost | What survives |
|---|---|---|
| #902 | Water charts on the planner's colour tokens, loaded only where they are used (five files, 30 chart checks) | The issue and ChatGPT's notes on it: the build guard's one exception, and what its tests caught |
| #904 | The meter warning shows the reading that raised it (two files, five new checks) | The issue, the failing cases and the rule for the Why row |

## Found but never filed

Two notes sat in comments with no issue of their own.

- A low drain reading on the walk never reaches the house's weekly decision (#189, Dec 20). `joined()` in `js/farmweek.js` leaves `drain` out. Now #983.
- After a repair, the meter's usual response is forgotten, so weak runs raise no warning (#866, Dec 20). Now #984, a design question.

## Only on Cloudflare

These have no source in this repository. Both run on the farm's own account, so losing ChatGPT did not stop them. `little-river-assistant-test` is the Scout phone pilot. `lrf-scout-house-a` is the House A watcher. Do not redeploy or delete either until its copy is confirmed.

## Gone

- The hosted restaurant-orders sample. Its layout is being rebuilt from the film (#977 to #980).
- ChatGPT's chats, and any file kept only there.

## Reading its old comments

They are history. Check a claim against the code before relying on it. A claim it made on an issue no longer holds the issue. "(Codex on #66)" and similar notes in the code say why a line is there, so they stay.
