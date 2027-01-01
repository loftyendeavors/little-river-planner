#!/bin/sh
# The deliberate faults: each puts one fault into a copy of the app and requires that the check then fails where it passed before
# (twelve sets name the line that has to fail: cleanup, farmweek, guard, join, look, map, merge, scale, screens, shape, walk, windows). They prove that the checks can fail. One way in for all of them:
#   sh tests/faults.sh <set> [mode] [words…]      FROM=0 TO=12 in front runs a part; WIDTH= reaches the page checks
#   sh tests/faults.sh list                        every set, its modes and the number of faults in each
# With no mode a set runs its first one, which is its fast one where it has one (node, worker: seconds a fault; the page modes
# take about a minute a fault). Words pick out the faults whose names hold them.
# Run tests/setup.sh first. A set first runs its check once with no fault in it: a line that fails then catches nothing, and a
# check that gives no result then catches nothing at all, so a fault is never said to be caught by a check that fails anyway.
# Each line after that is one fault, "caught" or "MISSED" (or "BROKEN": the text to change was not found exactly once, so the
# fault could not be put in), and the last line is the set's result:
#   {"set": "step5a", "mode": "node", "faults": 30, "caught": 30, "missed": [], "broken": []}
# The exit status is 0 only when every fault was caught.
. "$(dirname "$0")/env.sh"
# one set a line, so that two builds that each add a set add two lines and git puts them together by itself
SETS="
step1
step2a
step2b
step3a
step3b
step5a
step5b
stepF
plain
r1
sup
sync
maint
bedpanel
mixed
season
ask
cleanup
look
map
screens
numbers
crop-data
things
windows
scale
loose
f053
typed
room
start
frost
last-picking
frostrule
forecast
trycard
cropcard
swap
tasks2
field-jobs
field-sheet
delay-fit
put-off
setout
sowpart
picked-sown
tick
today
yearedge
bought
towers
countvoice
scoutpick
seedcard
seedorders
packetread
n1
tlpick
openings
find
messages
bed-add
controls
early
e2d
season-work
water
advice
dosatrons
soilmeter
lastwatering
fertshelf
cropfeed
gardentests
labtests
walk
pests
farmsetup
firstplan
forecastlog
lookback
soldlast
insectheat
pestlooks
nextyear
asklog
crewtake
kitchenasks
crewcopy
crewwalk
crewphone
signin
guests
farmweek
waterneed
cropguide
keeping
gaps
sales
tape
bedrow
polish
runs
weekly-overplanting
merge
join
shape
guard
backup-save
backup-io
orders
controller
houses
diseaseweather
diseaserisk
snapfirst
fullroom
stockload
ecowitt
phonemessages
phonejobs
placements
farmday
climate
equipment
features
leftout
first-planting
removal
bedyear
bedchoices
commoncrops
cropsowings
extratrays
tellkitchens
gardenset
gardenmaker
gap
pull-out
map-place
drills
scoutneeds
scoutmove
scoutreads
practice
"
# the script of a set and what it is given; F is the folder its copies are made in
script() {
  case $1 in
    step1) SCRIPT=$T/mutate1.py; ARGS="$APP $F $T $PLAN" ;;
    step2a) SCRIPT=$T/mutate2a.py; ARGS="$APP $F $T/step2a_check.py" ;;
    step2b) SCRIPT=$T/mutate2b.py; ARGS="$APP $F $T/waiting_test.cjs $T/step2b_check.py $PLAN" ;;
    step3a) SCRIPT=$T/mutate3a.py; ARGS="$APP $F $T $PLAN" ;;
    step3b) SCRIPT=$T/mutate3b.py; ARGS="$APP $F $T $PLAN" ;;
    step5a) SCRIPT=$T/mutate5a.py; ARGS="$APP $F $T $PLAN" ;;
    step5b) SCRIPT=$T/mutate5b.py; ARGS="$APP $F $T $PLAN" ;;
    stepF) SCRIPT=$T/mutateF.py; ARGS="$APP $F $T $PLAN" ;;
    plain) SCRIPT=$T/mutate_plain.py; ARGS="$APP $F $T $REPO" ;;
    r1) SCRIPT=$T/mutate_r1.py; ARGS="$APP $F $T" ;;
    sup) SCRIPT=$T/mutate_sup.py; ARGS="$APP $F $T" ;;
    orders) SCRIPT=$T/mutate_orders.py; ARGS="$REPO $F" ;;   # the order import Worker (worker)
    sync) SCRIPT=$T/mutate_sync.py; ARGS="$APP $REPO $F $T/sync_check.py" ;;
    maint) SCRIPT=$T/mutate_maint.py; ARGS="$APP $F $T/maint_check.py $PLAN" ;;
    bedpanel) SCRIPT=$T/mutate_bp.py; ARGS="$APP $F $T" ;;
    mixed) SCRIPT=$T/mutate_mx.py; ARGS="$APP $F $T" ;;
    season) SCRIPT=$T/mutate_season.py; ARGS="$APP $F $T $REPO" ;;
    crop-data) SCRIPT=$T/mutate_cropdata.py; ARGS="$APP $F $T" ;;   # the Crop data page (page), and what waits there for Save (save)
    things) SCRIPT=$T/mutate_things.py; ARGS="$APP $F $T $PLAN $W/old $ZIP" ;;
    ask) SCRIPT=$T/mutate_ask.py; ARGS="$APP $F $T" ;;
    cleanup) SCRIPT=$T/mutate_cleanup.py; ARGS="$APP $F $T" ;;
    look) SCRIPT=$T/mutate_look.py; ARGS="$APP $F $T $PLAN" ;;
    map) SCRIPT=$REPO/tools/mutate_map.py; ARGS="$APP $F $REPO/tools" ;;
    screens) SCRIPT=$T/mutate_screens.py; ARGS="$REPO $F $T $W/old $ZIP" ;;
    numbers) SCRIPT=$T/mutate_numbers.py; ARGS="$APP $F $T" ;;
    windows) SCRIPT=$T/mutate_windows.py; ARGS="$APP $REPO $F $T" ;;
    merge) SCRIPT=$T/mutate_merge.py; ARGS="$APP $F $T $PLAN $FARM/inventory.json" ;;
    join) SCRIPT=$T/mutate_join.py; ARGS="$APP $REPO $F $T" ;;
    guard) SCRIPT=$T/mutate_plan_guard.py; ARGS="$APP $F $T $PLAN $OLD" ;;   # the plan guard (js/planshape.js): a hold rule weakened, the check skipped at the join (node); skipped at another way a plan comes in: the maint set
    shape) SCRIPT=$T/mutate_shape.py; ARGS="$APP $F $T $PLAN $FARM/inventory.json $SCRATCH" ;;
    backup-save) SCRIPT=$T/mutate_backup_save.py; ARGS="$APP $REPO $F $ZIP" ;;
    backup-io) SCRIPT=$T/mutate_backup_io.py; ARGS="$APP $REPO $F $OLD" ;;
    snapfirst) SCRIPT=$T/mutate_snapshot_first.py; ARGS="$APP $F $T" ;;   # nothing replaced or rewritten unless the plan was kept first (#221)
    fullroom) SCRIPT=$T/mutate_storage_room.py; ARGS="$APP $F $T" ;;   # browser storage running out (#223)
    stockload) SCRIPT=$T/mutate_stock_load.py; ARGS="$APP $F $T" ;;   # seed stock changed before it is read, or when it could not be read (#520)
    scale) SCRIPT=$T/mutate_scale.py; ARGS="$REPO $F" ;;
    loose) SCRIPT=$T/mutate_loose.py; ARGS="$APP $F $T" ;;
    f053) SCRIPT=$T/mutate_f053.py; ARGS="$APP $F $T" ;;
    typed) SCRIPT=$T/mutate_typed.py; ARGS="$APP $F $T" ;;
    room) SCRIPT=$T/mutate_room.py; ARGS="$APP $F $T" ;;
    start) SCRIPT=$T/mutate_start.py; ARGS="$APP $F $T" ;;
    frost) SCRIPT=$T/mutate_frost.py; ARGS="$APP $F $T $PLAN" ;;
    last-picking) SCRIPT=$T/mutate_last_picking.py; ARGS="$APP $F $T $PLAN $W/weekly-0.112" ;;
    frostrule) SCRIPT=$T/mutate_frostrule.py; ARGS="$APP $F $T $PLAN" ;;
    forecast) SCRIPT=$T/mutate_forecast.py; ARGS="$APP $F $T" ;;
    trycard) SCRIPT=$T/mutate_trycard.py; ARGS="$APP $F $T" ;;
    cropcard) SCRIPT=$T/mutate_cropcard.py; ARGS="$APP $F $T $PLAN" ;;   # #1123: seed short and the sentence (node), the card's pulls and a pressed bed (page)
    swap) SCRIPT=$T/mutate_swap.py; ARGS="$APP $F $T $PLAN" ;;
    tasks2) SCRIPT=$T/mutate_tasks2.py; ARGS="$APP $F $T $PLAN" ;;
    field-jobs) SCRIPT=$T/mutate_field_jobs.py; ARGS="$APP $F $T" ;;   # #758: field work by area (page)
    field-sheet) SCRIPT=$T/mutate_field_sheet.py; ARGS="$APP $F $T" ;;   # #755: what waits, out before in, and shared notes on paper (page)
    put-off) SCRIPT=$T/mutate_put_off.py; ARGS="$APP $F $T $PLAN" ;;   # #1304: how long a job can wait, and the crops that move for it (node)
    setout) SCRIPT=$T/mutate_setout.py; ARGS="$APP $F $T $PLAN" ;;   # #784, #787: the plants that went in, and which recording goes back (node | page)
    picked-sown) SCRIPT=$T/mutate_picked_sown.py; ARGS="$APP $F $T $PLAN" ;;   # #1843: a harvest recorded with nothing ticked: the jobs before it, its seed, a sowing skipped (node)
    sowpart) SCRIPT=$T/mutate_sowpart.py; ARGS="$APP $F $T $PLAN" ;;   # #1301: a sowing stopped part-way: its seed, its rows, taking it back, two devices (node)
    delay-fit) SCRIPT=$T/mutate_delay_fit.py; ARGS="$APP $F $T" ;;   # #759: a delay's days asked of the save (page)
    tick) SCRIPT=$T/mutate_tick.py; ARGS="$APP $F $T" ;;
    today) SCRIPT=$T/mutate_today.py; ARGS="$APP $F $T" ;;   # Tasks with Today first
    yearedge) SCRIPT=$T/mutate_yearedge.py; ARGS="$APP $F $T $PLAN" ;;
    bought) SCRIPT=$T/mutate_bought.py; ARGS="$APP $F $T $PLAN" ;;
    towers) SCRIPT=$T/mutate_towers.py; ARGS="$APP $F $T $PLAN" ;;   # #1322: a tower's ports and a crate's squares (node)
    seedcount) SCRIPT=$T/mutate_seedcount.py; ARGS="$APP $F $T $PLAN" ;;   # counting the seed (#1261): its rules (node)
    countvoice) SCRIPT=$T/mutate_countvoice.py; ARGS="$APP $F $T" ;;   # counting the seed by voice (#1262): what a sentence means (node), what is written down (page)
    scoutpick) SCRIPT=$T/mutate_scoutpick.py; ARGS="$APP $F $T" ;;   # a picking said to Scout (#1256): what an answer means (node), what is asked and written down (page)
    seedcard) SCRIPT=$T/mutate_seedcard.py; ARGS="$APP $F $T" ;;   # a variety's card on Seeds (page)
    seedorders) SCRIPT=$T/mutate_seedorders.py; ARGS="$APP $F $T $PLAN" ;;   # Orders on Seed: what an order and a delivery write (node), packets poured into one (pour), the page (page)
    packetread) SCRIPT=$T/mutate_packetread.py; ARGS="$APP $F $T" ;;   # new packets by their labels (#1384): which lot a packet is and what is saved (node)
    n1) SCRIPT=$T/mutate_n1.py; ARGS="$APP $F $T $PLAN" ;;
    early) SCRIPT=$T/mutate_early.py; ARGS="$APP $F $T $PLAN" ;;
    e2d) SCRIPT=$T/mutate_e2d.py; ARGS="$APP $F $T $PLAN" ;;
    season-work) SCRIPT=$T/mutate_season_work.py; ARGS="$APP $F $T" ;;
    water) SCRIPT=$T/mutate_water.py; ARGS="$APP $F $T" ;;   # Water and feed: its arithmetic (node) and its page (page)
    advice) SCRIPT=$T/mutate_advice.py; ARGS="$APP $F $T $PLAN" ;;   # #317: the season's record of advice: its rules, shape, notes and join (node); its list, a backup and Water and feed off (page)
    dosatrons) SCRIPT=$T/mutate_dosatrons.py; ARGS="$APP $F $T $PLAN" ;;   # #416: the Dosatron record: what it holds and feeds, its marks, shape, notes and join (node), and its two screens (page)
    soilmeter) SCRIPT=$T/mutate_soilmeter.py; ARGS="$APP $F $T $PLAN" ;;   # the soil meters: when a bed is watered next and what stays of a history (node), and the page of a garden's meters (page)
    lastwatering) SCRIPT=$T/mutate_lastwatering.py; ARGS="$APP $F $T $PLAN" ;;   # what a zone's last run did at its meter (node), and its card on Water (page)
    fertshelf) SCRIPT=$T/mutate_fertshelf.py; ARGS="$APP $F $T $PLAN" ;;   # the fertilizer shelf: bags, fills, what to buy and what is written down (node), and the page (page)
    cropfeed) SCRIPT=$T/mutate_cropfeed.py; ARGS="$APP $F $T $PLAN" ;;   # the nitrogen a crop is due by a day, and how it stands against what it was fed
    gardentests) SCRIPT=$T/mutate_gardentests.py; ARGS="$APP $F $T $PLAN" ;;   # a garden's tests: the lab's range and the pounds to feed (node), and the page (page)
    labtests) SCRIPT=$T/mutate_labtests.py; ARGS="$APP $F $T $PLAN $OLD" ;;   # #628 (#416 build 2): the unified lab test record: legacy reconciliation, printed readings, comparability, baseline renewal, shape, notes, join and backup count (node)
    walk) SCRIPT=$T/mutate_walk.py; ARGS="$APP $F $T $PLAN" ;;   # #451: the farm walk's records: their writers, shape, notes and join (node); a walk's photo through a backup and a restore (page)
    pests) SCRIPT=$T/mutate_pest_record.py; ARGS="$APP $F $T $PLAN" ;;   # #1551: looks, sprays and releases: their writers, what they answer, shape, notes and join (node)
    firstplan) SCRIPT=$T/mutate_firstplan.py; ARGS="$APP $F $T" ;;   # a new farm's first plan: its days, its beds, what waits and the names (node); its three pages (page)
    farmsetup) SCRIPT=$T/mutate_farmsetup.py; ARGS="$APP $F $T" ;;   # a new farm's setup: the weather station, the address and the name (node); its steps on a page
    forecastlog) SCRIPT=$T/mutate_forecast_log.py; ARGS="$APP $F $T $PLAN" ;;   # what the Forecast said each week: its rules, shape, notes and join (node); when it is written and what keeps it (page)
    soldlast) SCRIPT=$T/mutate_soldlast.py; ARGS="$APP $F $T $PLAN" ;;   # #347: last year's sales beside the plan, and a file of invoices read twice (node)
    lookback) SCRIPT=$T/mutate_lookback.py; ARGS="$APP $F $T $PLAN" ;;   # #1701: which weeks are judged, how far ahead a crop is promised, when it is the yield (node)
    pestlooks) SCRIPT=$T/mutate_pestlooks.py; ARGS="$APP $F $T $PLAN" ;;   # #1307: which sign, where, how often, what answers it, and what is left alone (node)
    insectheat) SCRIPT=$T/mutate_insectheat.py; ARGS="$APP $F $T $PLAN $REPO" ;;   # #1307: the season's heat, what is read, forecast and usual, and whose crops (node)
    nextyear) SCRIPT=$T/mutate_nextyear.py; ARGS="$APP $F $T $PLAN" ;;   # #1762: which beds did not sell, how many more were asked for and when a crop can be settled (node)
    asklog) SCRIPT=$T/mutate_ask_log.py; ARGS="$APP $F $T $PLAN" ;;   # #1761: what kitchens asked for each week: its rules, shape, notes and join (node); when it is written and what keeps it (page)
    crewtake) SCRIPT=$T/mutate_crewtake.py; ARGS="$APP $F $T $PLAN" ;;   # #482: what the crew recorded, taken into the plan: once each, by the owner's own rules, with who and when (node)
    kitchenasks) SCRIPT=$T/mutate_kitchenasks.py; ARGS="$APP $F $T $PLAN" ;;   # #1308: what kitchens ask, and the answers saved for them (node)
    crewcopy) SCRIPT=$T/mutate_crewcopy.py; ARGS="$APP $F $T $PLAN" ;;   # #482: the plan as the crew may see it: nothing private in it, and the same jobs from it (node)
    guests) SCRIPT=$T/mutate_guests.py; ARGS="$APP $REPO $F $T" ;;   # #1927: what is told of a guest (node, page)
    signin) SCRIPT=$T/mutate_signin.py; ARGS="$APP $REPO $F $T" ;;   # #1796: the sign-in page and People and Devices (page)
    crewwalk) SCRIPT=$T/mutate_crewwalk.py; ARGS="$APP $F $T $PLAN" ;;   # #482: a helper's farm walk: their readings, taken in by the walk's own rules, and the house that waits for its move (node)
    crewphone) SCRIPT=$T/mutate_crewphone.py; ARGS="$APP $F $T $PLAN" ;;   # #482: a helper's own phone: its link, what waits for a signal, and what is left when the link ends (node)
    farmweek) SCRIPT=$T/mutate_farmweek.py; ARGS="$APP $F $T $PLAN" ;;   # #493: a house's week gathered from the plan (js/farmweek.js), and the rules of farmcore.js it rests on
    waterneed) SCRIPT=$T/mutate_waterneed.py; ARGS="$APP $F $T $PLAN" ;;   # #629: weekly outdoor bed water need against water received (js/waterneed.js)
    cropguide) SCRIPT=$T/mutate_cropguide.py; ARGS="$REPO $F $T $PLAN" ;;   # #495: the crop guide (js/cropguide.js), controller send gate, climate/farmcore wiring, no duplicate crop tables, docs sync
    gaps) SCRIPT=$T/mutate_gaps.py; ARGS="$APP $F $T" ;;   # #1293: Scout’s figure for a crop that is missing one: where it comes from, and what was answered (js/gaps.js, node), and the fields and keys it is answered by (page)
    keeping) SCRIPT=$T/mutate_keeping.py; ARGS="$REPO $F $T" ;;   # #1308: how long a picking keeps, and which picking leaves first (js/keeping.js, node)
    sales) SCRIPT=$T/mutate_sales.py; ARGS="$APP $F $T $PLAN" ;;   # #347: sales read from invoice lines: the read's rules, the join, and no figure of the plan moved (node)
    tape) SCRIPT=$T/mutate_tape.py; ARGS="$APP $F $T $PLAN" ;;   # H0: drip tape, a planting's lines and the ledger by bed (node)
    bedrow) SCRIPT=$T/mutate_bedrow.py; ARGS="$APP $F $T" ;;   # a bed's open row with Remove (page)
    polish) SCRIPT=$T/mutate_polish.py; ARGS="$APP $F $T" ;;   # the polish release (0.99): its look, measured in the planner's own typefaces (page)
    runs) SCRIPT=$T/mutate_runs.py; ARGS="$APP $F $T $PLAN" ;;   # E4 stage 1: the solver of a run (node), Back to back's laying rule (b2b) and the two steps (page)
    weekly-overplanting) SCRIPT=$T/mutate_weekly_overplanting.py; ARGS="$APP $F $T/weekly_overplanting_check.py $W/weekly-0.112" ;;
    tlpick) SCRIPT=$T/mutate_tlpick.py; ARGS="$APP $F $T" ;;
    openings) SCRIPT=$T/mutate_openings.py; ARGS="$APP $F $T" ;;   # every opening on the farm in one list (#118)
    find) SCRIPT=$T/mutate_find.py; ARGS="$APP $F $T" ;;   # Find: one card that finds anything in the plan
    messages) SCRIPT=$T/mutate_messages.py; ARGS="$APP $F $T" ;;
    bed-add) SCRIPT=$T/mutate_bed_add.py; ARGS="$APP $F $T" ;;
    controls) SCRIPT=$T/mutate_controls.py; ARGS="$APP $F $T" ;;
    controller) SCRIPT=$T/mutate_controller.py; ARGS="$APP $F $T $REPO" ;;   # the irrigation controllers: the service's /hw and /houses routes and the planner's rules (node)
    houses) SCRIPT=$T/mutate_houses.py; ARGS="$APP $F $T" ;;   # #505: the Climate page: what is said of a house (node), when the service is asked and what a press sends (page)
    diseaseweather) SCRIPT=$T/mutate_diseaseweather.py; ARGS="$APP $F $T $PLAN" ;;   # #637 (#349 step 2): greenhouse disease-weather rules (js/diseaseweather.js)
    diseaserisk) SCRIPT=$T/mutate_diseaserisk.py; ARGS="$APP $F $T $PLAN $REPO" ;;   # #1206 PR 1: house disease risk rules (js/diseaserisk.js)
    ecowitt) SCRIPT=$T/mutate_ecowitt.py; ARGS="$REPO $F" ;;   # the Ecowitt soil collector Worker (worker)
    phonejobs) SCRIPT=$T/mutate_phonejobs.py; ARGS="$APP $F $T $REPO" ;;   # the page of the next seven days’ jobs, its key and the way to it (node, page)
    phonemessages) SCRIPT=$T/mutate_phone_messages.py; ARGS="$REPO $F" ;;   # messages on the grower's phone: the private Worker and the way to it (worker)
    placements) SCRIPT=$T/mutate_placements.py; ARGS="$APP $F $T $PLAN" ;;   # Ecowitt dated bed and irrigation-zone probe placements (#306)
    farmday) SCRIPT=$T/mutate_farmday.py; ARGS="$APP $F $T $PLAN $REPO" ;;   # farm-day soil summary bucketing (#307)
    climate) SCRIPT=$T/mutate_climate.py; ARGS="$APP $F $T" ;;   # #642: controller log DST fall-back/spring-forward and blank limits (js/climate.js)
    equipment) SCRIPT=$T/mutate_equipment.py; ARGS="$APP $F $T $PLAN $REPO" ;;   # #642: missing-gateway probe rows and blank probe-health limits (js/equipment.js)
    features) SCRIPT=$T/mutate_features.py; ARGS="$APP $F $T" ;;   # #355: Towers and Crates and containers switched off (page)
    leftout) SCRIPT=$T/mutate_leftout.py; ARGS="$APP $F $T $PLAN" ;;   # #1382: a part of the farm left out: what goes, what stays, its day (node)
    first-planting) SCRIPT=$T/mutate_first_planting.py; ARGS="$APP $F $T $PLAN" ;;
    bedyear) SCRIPT=$T/mutate_bedyear.py; ARGS="$APP $F $T $PLAN" ;;   # #1388: what stands in a bed, what follows, whether its ground is open (node)
    bedchoices) SCRIPT=$T/mutate_bedchoices.py; ARGS="$APP $F $T $PLAN" ;;   # #1721: what can still go in a bed after its planting failed (node)
    commoncrops) SCRIPT=$T/mutate_commoncrops.py; ARGS="$APP $F $T" ;;   # #1383: the common crops' growing figures: how one is chosen from its sources, and that a gap stays one (node)
    extratrays) SCRIPT=$T/mutate_extratrays.py; ARGS="$APP $F $T $PLAN" ;;   # extra bench trays: which weeks have one, what they are not sold as, what stays once sown (node)
    cropsowings) SCRIPT=$T/mutate_cropsowings.py; ARGS="$APP $F $T $PLAN" ;;   # #1305: what fills the weeks a crop runs out, and a sowing moved or taken out (node)
    tellkitchens) SCRIPT=$T/mutate_tellkitchens.py; ARGS="$APP $F $T $PLAN" ;;   # #1721: which kitchens are told that a planting failed, and in what words (node)
    gardenset) SCRIPT=$T/mutate_gardenset.py; ARGS="$APP $F $T $PLAN" ;;   # #1415: a garden's settings: what is written and what a change moves (node), what waits and what is saved on its card (page)
    gardenmaker) SCRIPT=$T/mutate_gardenmaker.py; ARGS="$APP $F $T $PLAN $REPO" ;;   # #1413: making a garden and changing one: words, figures, the draft and its one step (node), what waits, asks and is saved (page)
    gap) SCRIPT=$T/mutate_gap.py; ARGS="$APP $F $T $PLAN" ;;   # #1374: what fills the weeks a crop has none (node)
    removal) SCRIPT=$T/mutate_removal.py; ARGS="$APP $F $T $PLAN" ;;   # #442: a planting's day out and what follows it (node)
    pull-out) SCRIPT=$T/mutate_pull_out.py; ARGS="$APP $F $T $PLAN" ;;   # #443: Pull out rows on Tasks, Loose ends and Yield card (node, page)
    map-place) SCRIPT=$T/mutate_map_place.py; ARGS="$APP $REPO $F $T" ;;   # #596: the Map keeps its day, zoom/place and picked bed on incoming sync
    drills) SCRIPT=$T/drill_check.py; ARGS="--faults $APP $REPO $F $T" ;;   # #635: ten loss drills (at least one deliberate fault for each kind of loss)
    scoutneeds) SCRIPT=$T/mutate_scoutneeds.py; ARGS="$APP $F $T $PLAN" ;;   # #1158: Scout what-needs-me, engine warning day fields, river varietyId, all four kinds and ring rule
    scoutmove) SCRIPT=$T/mutate_scoutmove.py; ARGS="$APP $F $T $PLAN" ;;   # #1159: a planting moved in words: what they settle, what is shown, what stays put (node), the press, Undo and the bed named (page)
    scoutreads) SCRIPT=$T/mutate_scoutreads.py; ARGS="$APP $F $T" ;;   # what Scout looks up about a house, the weather, harvests and a zone's week (page)
    practice) SCRIPT=$T/mutate_practice.py; ARGS="$APP $F $T" ;;   # #1314: a practice copy that stores, sends, syncs or opens on the wrong day (page)
    *) return 1 ;;
  esac
}
# what a set offers: {"node": 30, "page": 14}, the mode run by default first
offers() { F=$W/faults/$1; script $1 && python3 -I $SCRIPT $ARGS list; }

if [ "$1" = list ]; then
  for set in $SETS; do
    offers $set | python3 -I -c "import json,sys; d=json.loads(sys.stdin.read() or '{}'); print('%-9s' % sys.argv[1] + ''.join('  %s %d' % (m, n) for m, n in d.items()) if d else sys.argv[1] + '  NO LIST')" $set
  done
  exit 0
fi
set=$1; [ $# -gt 0 ] && shift
if ! script "$set"; then echo "usage: sh tests/faults.sh <set> [mode] [words…]   or   sh tests/faults.sh list      sets: $(echo $SETS)"; exit 2; fi
# the mode: the word after the set if the set offers it, else the set's first
mode=$(offers $set | python3 -I -c "import json,sys; d=json.loads(sys.stdin.read() or '{}'); w=sys.argv[1]; print(w if w in d else '+' + next(iter(d), ''))" "$1")
case $mode in +*) mode=${mode#+} ;; *) shift ;; esac
if [ -z "$mode" ]; then echo "{\"set\": \"$set\", \"mode\": \"\", \"faults\": 0, \"caught\": 0, \"missed\": [], \"broken\": [\"(the fault script did not say what it offers)\"]}"; exit 1; fi
F=$W/faults/$set-$mode; script $set; mkdir -p $F
# OLD: the scripts of the build before, for the faults a check catches only by comparing with them
OLD=$OLD python3 -I $SCRIPT $ARGS $mode "$@" 2>&1 | python3 -I -c "
import json, sys
name, mode = sys.argv[1:3]; last = None
for line in sys.stdin:
    if last is not None: print(last, flush=True)
    last = line.rstrip('\n')
try:
    d = json.loads(last); d = {'set': name, 'mode': mode, 'faults': d['faults'], 'caught': d['caught'], 'missed': list(d['missed']), 'broken': list(d['broken'])}
except Exception:
    if last is not None: print(last)
    d = {'set': name, 'mode': mode, 'faults': 0, 'caught': 0, 'missed': [], 'broken': ['(the fault script stopped before its end)']}
print(json.dumps(d, ensure_ascii=False), flush=True)
sys.exit(0 if d['faults'] and d['caught'] == d['faults'] and not d['missed'] and not d['broken'] else 1)" $set $mode
