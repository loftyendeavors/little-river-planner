# How we build

**Nine changes to how the planner is built are approved, in this order** (decision card, December 29, 2026, 10:55 am: "All nine, in this order"). Approved is not yet in force: `AGENTS.md` says what applies today, and each change below updates it when it lands.

1. The owner uses the planner on real work every week, from the January 6 sowing on. It replaces the decision of December 26 to try it only once the whole redesign is built.
2. The greenhouse service's tests run by themselves before it goes live.
3. An agent walks each day's build as a grower would, on a phone and a laptop.
4. At most three threads build at a time, and the live planner is updated once a day, after that walk. An urgent fix goes up at once.
5. Each decision gets a file of its own, and `docs/PRODUCT.md` is split by area.
6. A pull request's checks run what its change can affect. The full set runs on `main`.
7. The planner reports its own errors, with nothing of the plan in the report.
8. The page is packed into a few files when it is published.
9. A new design starts as three rough forms, and the one picked is polished.

Why: from December 23 to 29, 269 of the 489 times a branch took `main` in, the two collided, and 113 of those were only in the decisions and product pages. In a sample of 80 fixes, walks and live looks had found half of the faults.

Claude's choices: the older decisions stay where they are, so that no open branch has to be changed; what the owner finds in that weekly use goes before new pages.

See `AGENTS.md` §3, §4 and §6, and "Where things stand" in `docs/ROADMAP.md`.
