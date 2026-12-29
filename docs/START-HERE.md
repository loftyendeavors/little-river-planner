# Start here

*Copyright (c) 2026 Joshua Schiff. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

For a Claude session that picks the planner up with no earlier chats or memory. This page says where to look and how to take work without doubling it. It copies no rules: where it and another page differ, the other page is right.

## Read first

1. [AGENTS.md](../AGENTS.md) and [CLAUDE.md](../CLAUDE.md): tiers, tests, reviews, merging.
2. [PRODUCT.md](PRODUCT.md): the first two sections, then the page of your area in [product/](product/).
3. [ROADMAP.md](ROADMAP.md): the order of work.
4. [DESIGN.md](../DESIGN.md) before any screen.

Where the work stood when it last stopped (what is in hand, what waits on the owner) is in the owner's private notes. If you have them, read them before you choose anything. If you don't, ask the owner.

## Before you take a piece of work

Two builders must never build the same thing.

1. **Only the sessions the owner has put in charge build.** If you can't tell that yours are, ask before writing code.
2. **Look for someone already on it:** open pull requests, drafts included; a claim in the issue's comments; recent branches (`git fetch`, then `git for-each-ref --sort=-committerdate refs/remotes/origin`).
3. **Claim it** with one comment on the issue naming your branch (AGENTS.md §4). One screen has one open pull request (§3).
4. **A claim or branch that looks abandoned** is asked about, never taken over.
5. **At every stopping point**, push, and write on the issue or pull request what is done, what is next and the head commit (§8).

## Off limits without the owner

- Issues labelled `blocked:owner` or `paused`, and anything someone else has claimed or has open.
- **Merges that go live at once:** `worker/lrf-plan-sync.js` and its `.jsonc` (the service that holds the plan; AGENTS.md §3), the branch `chef-link/stage-1` (the restaurant page), and `main` of `houses-headgrower` (the greenhouses).
- Anything that sends to greenhouse equipment, irrigation clocks, restaurants or customers.
- Changing the owner's live plan (AGENTS.md §7), and changing a decided rule or a kept drawing.
- A password, key, passphrase or sign-in link anywhere in this repository or its comments, and anything copied from a private repository.
- `js/built.js`, `js/pwa.js`, `sw.js` and `CHANGELOG.md` are written by tools, never by hand.

## Approved drawings

A screen is drawn and approved before it is built. Each issue says which picture counts.

- `docs/design/` on `main` and on the branch `design/all-together`. Start from the newest round on your subject; the branch's `docs/design/README.md` is an index, and newer rounds are not all listed in it.
- Many approvals since December 25, 2026 are pictured in the owner's review book, which is private to one account. What was settled is written in [decisions/](decisions/), [decisions.md](decisions.md) and [product/](product/). If an issue's picture is in neither place, ask the owner for it: don't build a screen from words alone.

## Handing work in

A branch and a draft pull request, the reading its tier asks for, then ready; squash merge once "All checks" is green and no finding is unanswered. The full rule is AGENTS.md §3. How to run the checks is in [tests/README.md](../tests/README.md):

```sh
sh tests/setup.sh     # once per clone
sh tests/quick.sh     # fast checks, no browser
sh tests/b.sh <check> # one browser check
```
