# Tools, plugins and skills: what each is worth to the planner

Checked December 23, 2026. Prices are the makers' or reviewers' published ones that day; look again before paying.

## The two rankings he sent

Both are written by a company that sells one of the tools, and each puts its own first: Sleek in Sleek's list, UX Pilot in UX Pilot's. Sleek's scoring counts features (exports, a free plan, agent access) and says it does not score how good the designs are. So neither tells us which one designs best.

The planner is plain JavaScript and CSS with no framework. Most of these tools hand over React and Tailwind, which would have to be rewritten.

| Tool | Verdict | Why |
|---|---|---|
| [Google Stitch](https://stitch.google.com) | **Try once**, from Antigravity | Free, gives HTML and CSS, reads a DESIGN.md, and has a connection for Antigravity. Output leans to Google's own look, and UX Pilot's tester (a competitor) found its redesigns unusable. Worth one trial as a source of rough alternatives, judged on the rating board beside ours |
| Sleek | Skip | Made for starting an iOS app from nothing. Agent use needs Pro at $30 to $49 a month |
| UX Pilot, Banani, Flowstep, Magic Patterns, AIDesigner | Skip | Same job as Stitch, with the useful parts mostly paid |
| Figma Make, Figma's agent | Skip | His Figma seat allowed about 20 calls a month when it was tried on December 17, and the pilot was dismissed |
| Uizard, TapUI, Relume, Framer, v0 | Skip | Websites only, no way in for our agents, or React |
| Rork, a0.dev, FlutterFlow and other app builders | Skip | They would replace the planner, not improve it |

## Reference services our agents can search

| Service | Cost | Verdict |
|---|---|---|
| Refero | $17 for a single month, $45 a quarter, $250 once (as reviewed December 2026) | **First choice if we buy one.** Real web-app and iOS screens, and the cheapest way to try one |
| Mobbin | $45 a quarter or $120 a year, no monthly plan | Bigger, better for step-by-step flows. Second choice |
| 60fps | $29 a month for its agent connection, separate from its PRO plan | Not now. Its code is for native iPhone apps. The free site is enough to look at |
| transitions.dev | Free tier; 15 of 66 are paid | Use the free site for small CSS transitions |

**Buy nothing until the first ratings are in.** References were not the shortage: the December 19 research already asked for one leading thing on a page and for movement, and neither reached round 5 (`PLAN.md`).

## Already connected to his account

| Plugin | Verdict | Why |
|---|---|---|
| Juice | Paused | Out of credit: balance −$0.46, about $0.60 a design. He also stopped it on the Houses page on December 12. $5 would add eight designs to the next board by a different hand, which is a fair test of ours |
| Jiro Build | Not for the planner | A search for app screens returned one result, a neon background. Website sections only; keep it for a public farm page |
| Figma | Not needed | See above |
| Adobe | Not for app screens | Good for print, flyers and photographs |
| ElevenLabs | Not for this | Sound and film |

## Skills (instructions Claude follows while designing)

| Skill | State | Verdict |
|---|---|---|
| `frontend-design` | Installed | **Use every round**, at the start. Its list of tell-tale AI habits describes the planner today: identical rounded cards, one corner size, the same soft shadow under each |
| `make-interfaces-feel-better` | Installed | **Use every round**, at the end: corners that nest, press feedback, figures that don't jump |
| `modern-web-guidance` | Installed | **Use every build.** What browsers can do now, with fallbacks |
| `web-animation-design` | Installed | Use for a round with movement where `emil-design-eng` leaves a question open. Not opened on December 23 |
| `emil-design-eng` | In this repository, `.claude/skills/`, since December 29, 2026. MIT | **Use every round with movement**, and when building it. Whether a thing should move at all, then how. `DESIGN.md` wins on times and curves |
| `mobile-native` | In this repository, `.claude/skills/`, since December 29, 2026. MIT | **Use every round and build a phone shows.** Eleven faults that make a page feel wrong on a phone, each with its fix |
| `design-critique`, `accessibility-review` | Installed | Use once before "keep it" |
| [Emil Kowalski's `apple-design`](https://github.com/emilkowalski/skills) | Not installed. MIT | **Add.** Apple's rules for springs, drags and sheets, put into web terms |
| [Impeccable](https://github.com/pbakaus/impeccable) | Not installed. Apache 2.0 | Skip. Read December 29, 2026: it downloads and runs a program, checks every edit with it, and brings its own way of approving a design |
| taste-skill | Not installed | Skip. Overlaps with Impeccable |

Until December 23 the round procedure (`lrf-design-round`) named none of these skills. That is the cheapest thing to mend.
