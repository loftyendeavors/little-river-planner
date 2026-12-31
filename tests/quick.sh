#!/bin/sh
# The fast checks: no browser, a few seconds each. Each is run on the farm as a backup's plan and as the compact plan the app
# folder ships, where the two could differ. The ones given $OLD also prove that the build moves nothing by itself: every date,
# every piece of ground, every yield and every forecast figure is the build before's.
# Each result is given a name ("named", in env.sh), which tests/verdict.py reports it by.
# The checks share nothing they write, so as many run at once as the computer has cores (JOBS=1: one after another). Each is one
# line of the list, and prints its result whole when it ends. The longest stands first, so that nothing waits for it at the end.
. "$(dirname "$0")/env.sh"
# the farm kept in the repository is what its generator writes
rm -rf $W/farm-again && mkdir -p $W/farm-again && cp $FARM/farm-map.jpg $W/farm-again/ && node $T/farm/make_farm.cjs $REPO/js $W/farm-again > /dev/null 2>&1
python3 -I $T/farm/make_pictures.py $W/farm-again > /dev/null 2>&1   # the pictures are compared by which varieties have one, not byte for byte: a newer drawing library may pack a picture differently
python3 -I - $FARM $W/farm-again <<'PY' | named "the made-up farm"
import json, sys, os, filecmp
a, b = sys.argv[1:3]; names = ['plan.json', 'backup-plan.json', 'inventory.json', 'packs.json', 'plan-info.json', 'layout.json']
bad = ['tests/farm/data/%s is what make_farm.cjs writes' % n for n in names if not (os.path.exists(os.path.join(b, n)) and filecmp.cmp(os.path.join(a, n), os.path.join(b, n), shallow=False))]
try: same = sorted(json.load(open(os.path.join(a, 'thumbs.json')))) == sorted(json.load(open(os.path.join(b, 'thumbs.json'))))
except Exception: same = False
if not same: bad.append('tests/farm/data/thumbs.json has a picture for the varieties make_pictures.py draws one for, and no other')
print(json.dumps({'passed': len(names) + 1 - len(bad), 'of': len(names) + 1, 'failed': bad}))
PY
cat > "$W/quick.list" <<'CHECKS'
node $T/merge_test.cjs $APP $PLAN $FARM/inventory.json | named "merge"   # two copies of one plan joined, record by record: the rules, the five tests, 500 pairs of runs of edits
node $T/sow_part_test.cjs $APP $PLAN $FARM/inventory.json | named "sown in part"   # a sowing stopped part-way: the lot, what is left, its rows, taking it back, two devices
node $T/sow_again_test.cjs $APP $PLAN $FARM/inventory.json | named "sown again"   # more seed for a tray already sown: the lot, what stays, taking it back, two devices
node $T/season_records_test.cjs | named "harvest and buyer records"
node $T/kitchenasks_test.cjs $APP $PLAN | named "kitchens’ asks"   # #1308: what a kitchen asks for, week by week, and the answers saved for it (js/kitchenasks.js)
node $T/yearstops_test.cjs $APP $PLAN | named "the walk through the year"   # #1770: the days it stops at, and a week held to the Forecast (js/yearstops.js)
node $T/harvestday_test.cjs $APP $PLAN | named "harvest day, backup"   # #1379: what there is to pick, garden after garden (js/harvestday.js)
node $T/harvestday_test.cjs $APP $SHIP | named "harvest day, compact"
node $T/hooks_test.cjs $REPO | named "hooks"   # every hook a check reads is written by the planner, and nothing styles one
node $T/published_test.cjs $REPO | named "published files"   # the live site holds every file the page asks for, and no working folder
node $T/glossary_test.cjs $REPO | named "glossary"   # no user-facing string holds a word docs/glossary.md retires
node $T/agents_plugin_test.cjs $REPO | named "agent plugin guard"   # the Antigravity plugin's push, commit and write guard: a push to main in any spelling, a commit of a file that must not be committed
node $T/t3_list_test.mjs $REPO | named "t3 file list"   # #573: AGENTS.md section 1, checks.yml and review.mjs agree on every T3 file
node $T/evening_update_test.mjs | named "the evening’s update"   # which build goes up, and when (.github/workflows/pages.yml)
node $T/reading_gate_test.mjs $REPO | named "reading gate"   # #796: All checks waits for an exact-head reading on T3 and rules files
node $T/pick_test.mjs $REPO $SCRATCH | named "the checks a change brings"   # what is not known runs everything, and nothing is left out in silence (tests/pick.mjs)
node $T/api_review_test.mjs $REPO | named "api reviewer and builder"   # #798: effort, Opus SSE streaming, and anthropic-version 2026-10-21
node $T/screens_test.cjs $REPO $FONTS | named "screens and build"   # #430: offline <!-- escaping and MIME detection, sw.js updateViaCache + throttled install, and thumbnail validation + no-referrer
node $T/thumbs_test.cjs $REPO | named "variety photo store"   # #753: shared chef photo store matching, white side-band trimming, square crop, grower upload protection
# "backup" is the farm as a full backup's plan, "compact" the plan the app folder ships
node $REPO/tools/scale.mjs check $REPO | named "scale"   # every size, corner and speed of the style sheet is a step of the one scale (DESIGN.md)
node $T/traymap_test.cjs $REPO | named "tray map"   # which rows of which tray, what the day takes, where a label stands (js/traymap.js)
node $T/benchfloor_test.cjs $REPO | named "bench floor"   # a day's load set out bench by bench, and how a bench's spaces are drawn (js/nursery.js)
node $T/rockwool_test.cjs $APP $PLAN | named "rockwool"
node $T/towers_test.cjs $APP $PLAN | named "towers and crates, backup"   # #1322: a tower's ports, varieties over towers, a crate's plants under its net, crates several flowers share
node $T/towers_test.cjs $APP $SHIP | named "towers and crates, compact"
node $T/towerjob_test.cjs $APP $PLAN | named "tower job, backup"   # #1322: a day's varieties laid over the towers, what that changes in the plan, and its rockwool sheets
node $T/towerjob_test.cjs $APP $SHIP | named "tower job, compact"
node $T/cratejob_test.cjs $APP $PLAN | named "crate job, backup"   # #1322: which plantings stand in the same crates, what a change of them does to the plan, and where each plant is drawn
node $T/cratejob_test.cjs $APP $SHIP | named "crate job, compact"
node $T/shortweeks_test.cjs $APP $PLAN | named "short weeks, backup"   # #1305: a day's towers or a set of crates planted once more for the weeks that run short
node $T/shortweeks_test.cjs $APP $SHIP | named "short weeks, compact"
node $T/cropsowings_test.cjs $APP $PLAN | named "sowings of a crop, backup"   # #1305: the weeks a crop runs out, what fills them in beds, towers and crates, and a sowing moved or taken out
node $T/cropsowings_test.cjs $APP $SHIP | named "sowings of a crop, compact"
node $T/extratrays_test.cjs $APP $PLAN $OLD | named "extra bench trays, backup"   # as many more of a crop each week a kitchen takes it: they follow the kitchens, are sold to nobody, and two devices keep both
node $T/extratrays_test.cjs $APP $SHIP $OLD | named "extra bench trays, compact"
node $T/cropadd_test.cjs $APP $PLAN | named "a crop added, backup"   # #1383: a common crop comes with its published figures, once, and nothing planted moves
node $T/cropadd_test.cjs $APP $SHIP | named "a crop added, compact"
node $T/whichkinds_test.cjs $APP $PLAN | named "varieties by name, backup"   # #1383: names typed or pasted read, what is saved of them, and that the plan counts the days shown
node $T/whichkinds_test.cjs $APP $SHIP | named "varieties by name, compact"
node $T/cropcard_test.cjs $APP $PLAN | named "crop card: sentence and seed short, backup"
node $T/cropcard_test.cjs $APP $SHIP | named "crop card: sentence and seed short, compact"
node $T/step1_test.cjs $APP $PLAN | named "step1, backup"
node $T/step1_test.cjs $APP $SHIP | named "step1, compact"
node $T/step3a_test.cjs $APP $PLAN $OLD | named "step3a, backup"
node $T/step3a_test.cjs $APP $SHIP $OLD | named "step3a, compact"
node $T/step3b_test.cjs $APP $PLAN $OLD | named "step3b, backup"
node $T/step3b_test.cjs $APP $SHIP $OLD | named "step3b, compact"
node $T/step5a_test.cjs $APP $PLAN $OLD | named "step5a, backup"
node $T/step5a_test.cjs $APP $SHIP $OLD | named "step5a, compact"
node $T/step5b_test.cjs $APP $PLAN $OLD | named "step5b, backup"
node $T/step5b_test.cjs $APP $SHIP $OLD | named "step5b, compact"
node $T/succession_test.cjs $APP $SHIP $OLD | named "succession"   # with $OLD: a run by days apart or a weekly amount gives what it gave before
node $T/bedyear_test.cjs $APP $PLAN | named "bed year, backup"   # #1388: what stands in a bed on a day, what comes after, whether its ground is open; the week and the fullest day
node $T/bedyear_test.cjs $APP $SHIP | named "bed year, compact"
node $T/bedchoices_test.cjs $APP $PLAN | named "after a failure, backup"   # #1721: what can still go in a bed after its planting failed: the first day it can, its picking, what is left out
node $T/bedchoices_test.cjs $APP $SHIP | named "after a failure, compact"
node $T/commoncrops_test.cjs $APP $T | named "common crops"   # #1383: published growing figures: each with its source, each gap named, each crop planted by the engine as it stands
node $T/tellkitchens_test.cjs $APP $PLAN | named "who to tell, backup"   # #1721: which kitchens were counting on a planting that failed, the words to them, and who is still to be told
node $T/tellkitchens_test.cjs $APP $SHIP | named "who to tell, compact"
node $T/mapplace_test.cjs $APP $PLAN | named "gardens on the Map, backup"   # #1387: where a garden nobody has placed stands, what is saved wins, nothing saved moves, one answer for one farm
node $T/mapplace_test.cjs $APP $SHIP | named "gardens on the Map, compact"
node $T/mapfold_test.cjs $APP $PLAN | named "a big field and a new farm on the Map"   # #1414: how many rows, every bed in its place, gardens close together, their beds one share longer, all of it kept as seen once a garden is moved
node $T/gardenset_test.cjs $APP $PLAN | named "a garden's settings, backup"   # #1415: each value written and read, what a change moves counted the long way round, what is sown stays, what no longer fits is named
node $T/gardenset_test.cjs $APP $SHIP | named "a garden's settings, compact"
node $T/gardenmaker_test.cjs $APP $PLAN | named "making a garden, backup"   # #1413: one line of words, the block's figures, changes kept as one step, beds taken out with crops in them, a plan changed underneath
node $T/gardenmaker_test.cjs $APP $SHIP | named "making a garden, compact"
node $T/firstplan_test.cjs $APP $T | named "a first plan"   # the day and ground each crop gets, the beds shared, what waits and why, names as growers write them, the first jobs
node $T/farmsetup_test.cjs $APP | named "a new farm’s setup"   # the weather station near it, what a typed address becomes, the farm's name from its road
node $T/land_test.cjs $APP | named "heights of the land"   # read once from a made-up survey, from the right tiles, kept on the device, dropped when the farm moves
node $T/gap_test.cjs $APP $PLAN | named "weeks with none"   # #1374: which open bed fills them, the last day to sow, what it gives; one bed each, sized to the usual week, no place without a yield of its own
node $T/ownyields_test.cjs $APP $PLAN | named "own yields next year"   # #1605: which yields a season's records say are wrong, and when the answer comes into use
node $T/picked_test.cjs $APP $PLAN | named "picked against forecast"   # #1281: which weeks are compared, when it is the yield that is wrong, and what the rest of the season is then worth
node $T/moves_test.cjs $APP $PLAN | named "moves that spread a crop"   # #1303: which sowings move a week or two, in ground that is free, and what the weeks are then
node $T/run_test.cjs $APP $PLAN | named "runs, backup"   # E4: a run of successions, by beds or to an amount a week, whole beds only; the spacing found, the overshoot said, the frost marked, field dates and room still stopping
node $T/run_test.cjs $APP $SHIP | named "runs, compact"
node $T/waiting_test.cjs $APP $PLAN | named "waiting, backup"
node $T/waiting_test.cjs $APP $SHIP | named "waiting, compact"
node $T/stepF_test.cjs $APP $PLAN $OLD | named "stepF, backup"
node $T/stepF_test.cjs $APP $SHIP $OLD | named "stepF, compact"
node $T/look_a_test.cjs $APP $PLAN | named "look-a, backup"
node $T/look_a_test.cjs $APP $SHIP | named "look-a, compact"
node $T/things_test.cjs $APP $PLAN $OLD | named "things, backup"
node $T/things_test.cjs $APP $SHIP $OLD | named "things, compact"
node $T/switch_test.cjs $APP $PLAN | named "switch"   # #587: a crop turned between Gradually and On demand gives in each place what it gave; there and back the list is as it was
node $T/frost_test.cjs $APP $PLAN | named "frost, backup"   # E2c: the first fall frost in open ground, and a last picking for each place
node $T/frost_test.cjs $APP $SHIP | named "frost, compact"
node $T/last_picking_test.cjs $APP $PLAN $OLD | named "last picking, backup"   # #555: farm-wide last picking per place, off until set; zero movement when unset
node $T/last_picking_test.cjs $APP $SHIP $OLD | named "last picking, compact"
node $T/early_young_test.cjs $APP $PLAN $OLD | named "early and young, backup"   # E2c part 2: a thing first picked days before its crop's days to harvest, and a cane stand by its age; nothing moves with the boxes empty
node $T/early_young_test.cjs $APP $SHIP $OLD | named "early and young, compact"
node $T/climatehand_test.cjs $APP $PLAN | named "doors by hand"   # #824: each change kept with house, end, how far and whose; two devices; Undo; the usual day against a press; wind and a cold night; a netted house; Glass GH's door
node $T/climatesums_test.cjs $APP $PLAN | named "doors and cloth in the figures"   # #1118: air through two doors, heat and gas, the heater night, damp by vapor pressure, the cloth on the targets and the water; nothing marked, nothing changed
node $T/e2d_test.cjs $APP $PLAN $OLD | named "rows in the figure, backup"   # E2d: a sown crop's figure says the rows it was typed for, a plant's its spacing; a row-foot holds; nothing moves with neither said; the two joined as one value
node $T/e2d_test.cjs $APP $SHIP $OLD | named "rows in the figure, compact"
node $T/swap_test.cjs $APP $PLAN | named "swap, backup"   # the variety swap: the sowing days kept, the harvest moved by the difference in days
node $T/swap_test.cjs $APP $SHIP | named "swap, compact"
node $T/shelf_test.cjs $APP $PLAN | named "shelf offer, backup"   # the shelf's offer for a short variety: full cover before partial, then nearest days, then name; units must match
node $T/shelf_test.cjs $APP $SHIP | named "shelf offer, compact"
node $T/failed_test.cjs $APP $PLAN $OLD | named "failed, backup"   # Tasks part 2: a planting marked failed (its bed free from that day, its harvest off the forecast, taken whole by the merge), and a day a year before its plan refused
node $T/failed_test.cjs $APP $SHIP $OLD | named "failed, compact"
node $T/removal_test.cjs $APP $PLAN | named "day out, backup"   # #442: each planting's day out and what follows it, or that nothing does (js/engine.js removalOf); read only
node $T/removal_test.cjs $APP $SHIP | named "day out, compact"
node $T/picked_sown_test.cjs $APP $PLAN | named "picked was sown, backup"   # #1843: a harvest recorded with nothing ticked closes the sowing and nursery jobs before it, and its seed is no longer still to sow (js/engine.js harvestedOn)
node $T/picked_sown_test.cjs $APP $SHIP | named "picked was sown, compact"
node $T/put_off_test.cjs $APP $PLAN | named "put off"   # #1304: how long a job can wait, the crops that move for it, and what that does to the pickings (js/week.js)
node $T/pull_out_test.cjs $APP $PLAN $OLD | named "pull out, backup"   # #443: Pull out rows on Tasks and Loose ends (js/week.js), heated houses and tunnels only; nothing moves until ticked or put off
node $T/pull_out_test.cjs $APP $SHIP $OLD | named "pull out, compact"
node $T/farmcore_test.cjs $APP $PLAN | named "farm model, backup"   # #441: the farm's working core read through the engine: the walk, readings, levers, soil water, feed, problems, jobs, a house's end, the digest
node $T/farmcore_test.cjs $APP $SHIP | named "farm model, compact"
TZ=Europe/Berlin node $T/farmcore_test.cjs $APP $PLAN | named "farm model, backup, Berlin"   # farm days are local days in any time zone (the engine's s2d, d2s, dayDiff)
TZ=Pacific/Auckland node $T/farmcore_test.cjs $APP $SHIP | named "farm model, compact, Auckland"
node $T/farmweek_test.cjs $APP $PLAN | named "house week, backup"   # #493: a house's week gathered from the plan alone (js/farmweek.js): the walk, the week before, lab tests, probes, each valve's week, and what is not known
node $T/farmweek_test.cjs $APP $SHIP | named "house week, compact"
TZ=Europe/Berlin node $T/farmweek_test.cjs $APP $PLAN | named "house week, backup, Berlin"
TZ=Pacific/Auckland node $T/farmweek_test.cjs $APP $SHIP | named "house week, compact, Auckland"
node $T/one_move_test.cjs $APP $PLAN | named "one move, backup"   # #1011: the joined-up check: one walk in, and the engine, Climate, Water, Feed, To do, the summary and the season record name one move
node $T/one_move_test.cjs $APP $SHIP | named "one move, compact"
node $T/croptargets_test.cjs $APP | named "crop feed targets"   # pounds an acre a crop is to be given, and when that may be raised (js/croptargets.js)
node $T/cropfeed_test.cjs $APP | named "crop feed"   # nitrogen and potash fed to a planting, in pounds an acre (js/cropfeed.js)
node $T/waterneed_test.cjs $APP $PLAN | named "bed water need, backup"   # #629: weekly outdoor bed water need against water received (js/waterneed.js)
node $T/waterneed_test.cjs $APP $SHIP | named "bed water need, compact"
TZ=Europe/Berlin node $T/waterneed_test.cjs $APP $PLAN | named "bed water need, backup, Berlin"
TZ=Pacific/Auckland node $T/waterneed_test.cjs $APP $SHIP | named "bed water need, compact, Auckland"
node $T/year_edge_test.cjs $APP $PLAN $OLD | named "year edge, backup"   # the year's edge: a December sowing for January's trays counted once in Seeds and on Tasks, stock carried in across Jan 1, the plan's own end; nothing else moves
node $T/year_edge_test.cjs $APP $SHIP $OLD | named "year edge, compact"
node $T/bought_test.cjs $APP $PLAN | named "bought in, backup"   # N2: a planting bought in as plants or plugs (no sowing, tray or mix, its plants and spare to buy, rounded to its lot on the order sheet), a variety counted both ways, two devices
node $T/bought_test.cjs $APP $SHIP | named "bought in, compact"
node $T/bought_kept.cjs $APP $PLAN $OLD | named "bought in kept, backup"   # N2: a crop bought in only by the library's word, with nursery weeks or a sowing day set, sown as the build before sowed it; each case read again as a backup and as the compact plan
node $T/bought_kept.cjs $APP $SHIP $OLD | named "bought in kept, compact"
node $T/n1_test.cjs $APP $PLAN $OLD "$W/pre-nursery/js" | named "starting and nursery, backup"   # N1: nothing typed, no figure differs from the build before's (sowing, pot-up, hardening and planting days, cells, trays, seed, bench room day by day, Seeds' orders, supplies); spare, station and a variety's seeds a cell move only where typed
node $T/n1_test.cjs $APP $SHIP $OLD "$W/pre-nursery/js" | named "starting and nursery, compact"
node $T/rails_test.cjs $APP $PLAN | named "rails"
node $T/assume_test.cjs $APP $PLAN | named "assume"
node $T/seed_count_test.cjs $APP $PLAN $FARM/inventory.json | named "seed count"   # #1261: what a picture and a typed amount save, what is remembered, is there enough, two devices joined
node $T/seed_orders_test.cjs $APP $PLAN | named "seed orders"   # what an order and a delivery write, a part delivery, two devices joined
node $T/seed_pour_test.cjs $APP $PLAN | named "packets poured into one"   # what the packet goes by, seed taken back after, two devices joined
node $T/seed_eye_test.cjs $APP | named "seed counted in a photo"   # loose seed on paper, on a table, in the shade, touching; and what is never offered: nothing, a heap, print
node $T/packet_read_test.cjs $APP | named "new packets by their labels"   # which lot of the stock a packet's code is, what is saved, and that a second look adds nothing
node $T/seed_talk_test.cjs $APP | named "seed counted out loud"   # what is taken for a yes, a number or a bin, and what is asked again
node $T/shape_test.cjs $APP $PLAN $FARM/inventory.json $SCRATCH | named "shape"   # the plan's shape written down (plan_shape.cjs), held to itself, to the merge's own rules and to the farm and the planner's own edits
node $T/plan_guard_test.cjs $APP $PLAN $OLD | named "plan guard"   # one check of a plan's shape where a plan comes in (js/planshape.js): what is held, in the words it was held in before, what is only noted, and the join as the build before's
node --test --test-reporter=tap "$REPO/tools/orders_test.mjs" "$REPO/tools/order_pick_test.mjs" "$REPO/tools/order_stock_test.mjs" "$REPO/tools/order_bills_test.mjs" "$REPO/tools/order_days_test.mjs" "$REPO/tools/invoice_names_test.mjs" > "$W/orders.tap" 2>&1; awk '/^not ok /{print} /^# pass /{pass=$3} /^# tests /{total=$3} END{if(total) print pass " of " total " passed"; else print "order tests returned no TAP summary"}' "$W/orders.tap" | named "restaurant orders"
node --test --test-reporter=tap "$T/keeping_test.cjs" > "$W/keeping.tap" 2>&1; awk '/^not ok /{print} /^# pass /{pass=$3} /^# tests /{total=$3} END{if(total) print pass " of " total " passed"; else print "keeping tests returned no TAP summary"}' "$W/keeping.tap" | named "how long a picking keeps"   # the oldest picking leaves first, and the days each crop stays fresh
node --test --test-reporter=tap "$T/gaps_test.cjs" > "$W/gaps.tap" 2>&1; awk '/^not ok /{print} /^# pass /{pass=$3} /^# tests /{total=$3} END{if(total) print pass " of " total " passed"; else print "gaps tests returned no TAP summary"}' "$W/gaps.tap" | named "Scout’s figure for an empty field"   # #1293: where it comes from, what it would move, what was refused (js/gaps.js)
node --test --test-reporter=tap "$T/equipment_test.mjs" > "$W/equipment.tap" 2>&1; awk '/^not ok /{print} /^# pass /{pass=$3} /^# tests /{total=$3} END{if(total) print pass " of " total " passed"; else print "equipment tests returned no TAP summary"}' "$W/equipment.tap" | named "equipment adapters"
node $T/probe_placements_test.cjs $APP $PLAN | named "probe placements"
node $T/soil_farm_day_test.cjs $APP $PLAN | named "soil farm day"
node $T/probe_health_test.cjs $APP $PLAN | named "probe health"
node $T/cropguide_test.cjs $REPO $PLAN $REPO/docs/crop-guide.md | named "crop guide"   # #495: one data-only crop guide file with source, date and kind on every figure, send gate, no duplicate tables, and synced docs/crop-guide.md
node --test --test-reporter=tap "$T/climate_test.mjs" > "$W/climate.tap" 2>&1; awk '/^not ok /{print} /^# pass /{pass=$3} /^# tests /{total=$3} END{if(total) print pass " of " total " passed"; else print "climate tests returned no TAP summary"}' "$W/climate.tap" | named "greenhouse climate"   # a controller's log, a house's day, the light, and what to set next (js/climate.js)
node $T/houses_test.cjs $APP | named "houses"   # #505: what is said of a greenhouse from its readings, and the night ahead
node $T/diseaseweather_test.cjs $APP $PLAN | named "disease weather, backup"   # #637 (#349 step 2): a night's temperature and humidity judged for disease weather (js/diseaseweather.js)
node $T/diseaseweather_test.cjs $APP $SHIP | named "disease weather, compact"
TZ=Europe/Berlin node $T/diseaseweather_test.cjs $APP $PLAN | named "disease weather, backup, Berlin"
TZ=Pacific/Auckland node $T/diseaseweather_test.cjs $APP $SHIP | named "disease weather, compact, Auckland"
node $T/diseaserisk_test.cjs $APP $PLAN $REPO | named "disease risk, backup"   # #1206 PR 1: house disease risk rules, 2026 House A/B table, cache, edge cases (js/diseaserisk.js)
node $T/diseaserisk_test.cjs $APP $SHIP $REPO | named "disease risk, compact"
TZ=Europe/Berlin node $T/diseaserisk_test.cjs $APP $PLAN $REPO | named "disease risk, backup, Berlin"
TZ=Pacific/Auckland node $T/diseaserisk_test.cjs $APP $SHIP $REPO | named "disease risk, compact, Auckland"
node $T/winterlight_test.cjs $REPO | named "winter light"   # #351: the likely first pick of a house tomato sown in winter (js/winterlight.js)
node $T/cropclock_test.cjs $REPO | named "crop clock"   # #351: shadow-mode crop clock thermal and photothermal rules (js/cropclock.js)
node $T/climatesay_test.cjs $APP | named "climate headline"   # the sentence at the head of Climate: what leads, and nothing said that is not known
node $T/housecontrols_test.cjs | named "house controls"   # #505: what comes on when, the heat that stays in Auto, closing up for wind, suggestions and steering
node $T/water_feed_test.cjs | named "water and feed"
node $T/features_test.cjs $APP $PLAN | named "features"   # #342: which parts of the planner read on for a farm, a new plan's switches, and a switch joined from two devices
node $T/leftout_test.cjs $APP $PLAN | named "a part left out"   # #1382: what goes with a part of the farm from a day on, what stays, and its day kept in the plan
node $T/dosatrons_test.cjs $APP $PLAN | named "dosatron record"   # #416: one record for each Dosatron set-up: its tanks, what it feeds, refills and empty marks, shaped, noted and joined
node $T/labtests_test.cjs $APP $PLAN $OLD | named "lab test record"   # #628 (#416 build 2): one record for a soil, tissue, plant sap or water test: legacy reconciliation, printed readings, no cross-method comparison, baseline renewal, shaped, noted, joined and backward compatible
node $T/advice_record_test.cjs $APP $PLAN | named "advice record"   # #317: the season's record of advice, one per house per week: kept, shaped, noted and joined from two devices
node $T/pest_products_test.cjs $APP | named "pest products"   # #1551: what is offered to spray and release in a place, by its label and its crop
node $T/pest_record_test.cjs $APP $PLAN | named "pest record"   # #1551: looks, sprays and releases: when a house and a bed open again, the next release, the shape, the notes and the join
node $T/forecast_log_test.cjs $APP $PLAN | named "forecast log"   # what the Forecast said each week: made once, never changed, shaped, noted, joined from two devices and carried with a whole plan
node $T/soldlast_test.cjs $APP $PLAN | named "last year's sales"   # #347: last year's sales beside this year's plan, crop by crop, and a file of a year's invoices read into the plan: twice is once
node $T/lookback_test.cjs $APP $PLAN | named "look back at the forecast"   # #1701: which weeks are judged, how far ahead a crop can be promised, and when it is the yield that is wrong
node $T/pestlooks_test.cjs $APP $PLAN | named "what to look for today"   # #1307: the signs a day asks for by what stands where, what was written down and which insect flies; a season of them on the plan (js/pestlooks.js)
node $T/insectheat_test.cjs $APP $PLAN $REPO | named "insects by heat"   # #1307: the day five field insects are due by the season's heat, the forecast and past seasons at Hyannis, and the plantings they feed on (js/insectheat.js)
node $T/nextyear_test.cjs $APP $PLAN | named "next year's beds"   # #1762: which beds did not sell, how many more kitchens asked for, when a crop can be settled, and the answers kept
node $T/ask_log_test.cjs $APP $PLAN | named "ask log"   # #1761: what kitchens asked for each week beside what there was to sell: followed until the week is over, shaped, noted, joined from two devices and carried with a whole plan
node $T/walk_record_test.cjs $APP $PLAN | named "walk record"   # #451: the farm walk's readings, the week they feed, the grower's tasks and the run-off check: kept, shaped, noted and joined from two phones
node $T/walk_jobs_test.cjs $APP $PLAN | named "walk jobs"   # #1174: every walk job is one row in tasks, no second store, kept on Finish and listed on What got done?
node $T/setout_test.cjs $APP $PLAN $FARM/inventory.json | named "plants that went in"   # #784, #787: a count kept with the planting out, what follows it and what stays; what each press of a job recorded
node $T/crewtake_test.cjs $APP $PLAN $FARM/inventory.json | named "crew records"   # #482: what a helper recorded, taken into the plan as the owner's own press would have it, once, with who and when; joined from two devices
node $T/crewcopy_test.cjs $APP $PLAN $FARM/inventory.json | named "crew copy"   # #482: the plan as a helper's phone is sent it: no price, order, customer or note in it, now or later, and the same jobs, days and amounts from it
node $T/phonejobs_test.cjs $APP | named "phone jobs"   # the page of the next seven days’ jobs for the grower’s own iPhone: only what it names of a job goes on it, cut to what the service takes
node $T/crewwalk_test.cjs $APP $PLAN | named "crew walk"   # #482: a helper's farm walk as records, taken into the plan by the walk's own rules, and the house that waits for its move
node $T/crewphone_test.mjs $APP $PLAN $FARM/inventory.json | named "crew phone"   # #482: a helper's own phone against the service's code: its link, what it keeps and sends with no signal, two who do one job, and what is left when the link ends
node $T/sales_test.cjs $APP $PLAN | named "sales"   # #347: invoice lines read as sale records: one set read twice, a voided invoice gone, an edited line corrected, an unplaced line held once; joined from two devices; no figure of the plan moved
node $T/hydrawise_test.cjs | named "controller rules"   # a station as a planner zone, a controller's run as a report of a watering, which runs are offered
node $T/soilmeter_test.cjs $APP $PLAN | named "soil meters"   # when a bed is watered next from its meter, and what stays of a history when a meter is placed, moved, replaced or taken out
node $T/lastwatering_test.cjs $APP $PLAN | named "last watering"   # what a zone's last run did at its meter: when a rise may be claimed, when it may not, and the forecast beside it
node $T/practicefarm_test.cjs $APP $PLAN | named "practice week"   # a made-up July week: what is filled in, what the grower entered that stays, no leak made up with it, and clocks that answer out of memory
node $T/fertshelf_test.cjs $APP $PLAN | named "fertilizer shelf"   # the bags a weight makes, how many fills it holds, what to buy by which day, and what is written down
node $T/gardentests_test.cjs $APP $PLAN | named "garden tests"   # low, good or high by the lab's own range, what it was before, and the pounds to feed
node $T/tape_test.cjs $APP $PLAN | named "drip tape and lines"   # H0: tape, regulators and injectors; a planting's lines, one count a bed at a time; flow from the plantings in the ground; the ledger by bed
node $T/start_plan_test.cjs $APP | named "start a plan"   # a plan started from nothing: the field dates worked from the two frosts, and the empty plan itself
node $T/first_planting_test.cjs $APP $PLAN $OLD | named "first planting"   # L1 (#367): first sensible date on early drops and deduplicated date warnings; nothing moves on the existing plan
node $T/scoutwords_test.cjs $APP | named "scout words"   # what Scout says out loud: whole sentences, short enough for her voice, every figure as given
node $T/counttalk_test.cjs $APP | named "the seed count by voice"   # #1262: what a sentence said over a packet is taken for, what is asked again, and what is left by it
node $T/picktalk_test.cjs $APP | named "a picking by voice"   # #1256: what an answer to "how many pounds did you pick" is taken for, what is asked again, and what she says back
node $T/walktalk_test.cjs $APP | named "the walk by voice"   # #1217: what an answer on each page of the farm walk is taken for, what is asked again, and that each of her fixed sentences is recorded beforehand
node $T/scoutmove_test.cjs $APP $PLAN | named "scout moves"   # #1159: a planting moved in words: what the words settle, the days shown are the days the plan then holds, what stays put
node $T/scoutamend_test.cjs $APP $PLAN | named "scout corrects"   # #770: a harvest put right in words: which one is meant, a word that is never skipped, the one amount that changes
node $T/scoutneeds_test.cjs $APP $PLAN $OLD | named "scout needs, backup"   # #1158: Scout what-needs-me order, engine warning day fields, varietyId seed stock, ring rule, zero movement
node $T/scoutneeds_test.cjs $APP $SHIP $OLD | named "scout needs, compact"
node $T/store_test.cjs $APP | named "store"   # saving with two windows of one browser open: the count beside the plan, the one window that holds it
node $T/backup_io_test.cjs $APP | named "backup zip and carry"   # zip reading bounds/CRC (js/zip.js) and restore carry of sales/saleItems (js/planio.js)
node $T/folder_test.cjs $APP | named "folder"   # saving to the plan folder: same-second writes, queued force saves, and mid-save forget
node $T/snaps_test.cjs $APP | named "snapshots kept"   # which snapshots stay: the plans kept before a taking-in from another device have a rule of their own
node $REPO/tools/mapgeo_test.cjs | named "map geometry"
cd $REPO && node tools/reader_test.mjs 2>&1 | named "page reader"
cd $REPO && node tools/worker_test.mjs 2>&1 | named "fetch service"
cd $REPO && node tools/sync_worker_test.mjs 2>&1 | named "sync service"
cd $REPO && node tools/hydrawise_worker_test.mjs 2>/dev/null | named "controller service"
cd $REPO && node tools/houses_worker_test.mjs 2>/dev/null | named "greenhouse service"
cd $REPO && node tools/ecowitt_worker_test.mjs 2>&1 | named "soil collector"
cd $REPO && node tools/messages_worker_test.mjs 2>&1 | named "phone messages"   # a phone's address kept, a test to that phone only, an ended address forgotten; nothing leaves the computer
cd $REPO && node tools/errors_test.mjs 2>&1 | named "the planner’s own faults"   # what the page tells when its code fails, and what the service keeps
cd $REPO && node tools/order_import_test.mjs 2>&1 | named "order import"
cd $REPO && node tools/sync_client_test.mjs $APP/js $OLD 2>&1 | named "sync client"
CHECKS
one='. "$0"; eval "$1" > "$W/quick.$$" 2>&1; flock "$W/quick.lock" cat "$W/quick.$$"; rm -f "$W/quick.$$"'
grep -v '^#' "$W/quick.list" | xargs -d '\n' -P "${JOBS:-$(nproc)}" -n 1 sh -c "$one" "$T/env.sh"
