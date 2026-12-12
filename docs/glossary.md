# Glossary: one name per concept

Every word on a screen says one thing, the same way everywhere (`DESIGN.md`, "Words"). A term the grower has chosen
stands as chosen. A new term is put to the grower before it is used, then added here. `tests/glossary_test.cjs` fails
when a user-facing string (a quoted string in `js/`, or the text of `index.html`; never a comment or a test) holds a
retired word.

## Chosen terms

| Term | Meaning | Where it shows | Retired words (it replaces) |
|---|---|---|---|
| projected revenue | The season's harvest at each crop's price | Forecast, change sheets, toasts, Swap | the season's worth, expected revenue |
| revenue | Money for one week, kind or crop | Forecast, Map | worth (as a word on a screen) |
| peak week | The week of most revenue | Forecast | |
| Harvest | A span of picking | Forecast, timeline | |
| Heated greenhouse benches | The stand-in garden live trays sit under | Map, Trays | Shared heated space, shared heated benches |
| Personal use | A planting grown for the farm's own table, earning nothing | Map, planting card, Forecast | the farm's own table, own use |
| DTM | Days to harvest, as the supplier or the guide counts it | Seeds, Assumptions | |
| Planting details | The card of one planting | planting card | |
| Upcoming Weeks | The next four weeks of work | Tasks | |
| gradually / clear / on demand | How a crop's harvest comes in | Forecast | |
| Sowing (the Nursery's tab) | One day's sowing in trays, drawn as the trays themselves | Nursery | |
| Sowing report | That day printed for the crew: what to get ready, then every tray with its rows | Nursery › Sowing, printed | |
| Get ready | The day's pull list: trays by size, bags of potting mix, seed by variety | Nursery › Sowing, sowing report | |
| Tray map | The way from Tasks' "Trays to fill" to the Sowing tab | Tasks | |
| Sown next | The sowing days after the one shown, each with its trays drawn small | Nursery › Sowing | |

Terms fixed one at a time since November stand too: "starting point" (what days to harvest are counted from), "over the
days", "Grown on without heat", "Keep the spacing".

## Retired words the check holds

Each is read case-insensitively, with the curly apostrophe read as the straight one.

| Retired | Say instead |
|---|---|
| the season's worth | projected revenue |
| expected revenue | projected revenue |
| shared heated | Heated greenhouse benches |
| the farm's own table | personal use |

The one permitted use: `js/trays.js` keeps "Shared heated space" as the name an older plan may still hold, so that it is
found and renamed. It is a stored name, never shown, and is listed in the check's allow-list.

## To change in a follow-up

No retired word stands in a file another pull request holds open today. The check's allow-list (`ALLOW` in
`tests/glossary_test.cjs`) holds the one stored-name case above; an occurrence found in a held-open file is added there,
with a pointer to #340, until its owner's pull request is merged, and is deleted from the list when it is changed (a
listed entry that no longer matches fails the check).

## Open: put to the grower once, with a recommendation (`blocked:owner`)

| Concept | In use now | Recommendation |
|---|---|---|
| Days from sowing to first picking | "Days to maturity" (Seeds, seed library), "Days to harvest" (Assumptions), "Days to first harvest" (Assumptions page title), DTM | "Days to harvest" in full, "DTM" where space is short; "maturity" only for the supplier's own printed words |
