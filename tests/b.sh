#!/bin/sh
# One or more browser checks by name:   sh tests/b.sh <name> …      WIDTH=1480 in front; the map's take WIDTHS=1280,1480
# A name ending in -site runs the check on the built site (the repository), which has no plan of its own and loads the farm's
# backup; -off runs it on the single offline file. Run "offline" before any -off name: it builds that file.
. "$(dirname "$0")/env.sh"
mkdir -p $S
tally() { python3 -I -c "import json,sys; t=sys.stdin.read(); i=t.rfind('{\"passed\"'); i=i if i>=0 else t.find('{');
try:
    d=json.loads(t[i:]); print(sys.argv[1], d.get('passed'), 'of', d.get('of'), d.get('failed')); [print('   ', json.dumps(x, default=str)[:1800]) for x in (d.get('details') or [])[:5]]
except Exception as e: print(sys.argv[1], 'NO RESULT', t[-400:])" "$1"; }
# A check's browser can stick at its start with nothing printed, and used to hold the whole part until GitHub's 30 minutes were up.
# A check that is still running after LIMIT seconds is stopped and tried once more; the slowest takes about 400.
python3() {
  # LRF_COVER: which of the planner's files a check uses is written down as it runs (tests/cover.py); the drills kill their
  # own browser and always run, so they are not listened to
  if [ -n "${LRF_COVER:-}" ]; then case "$2" in */drill_check.py) ;; *_check.py|*/browser_core.py|*/tour19.py) _f=$1; shift; set -- "$_f" "$T/cover.py" "$@" ;; esac; fi
  case "$2" in
    *.py) timeout -k 10 "${LIMIT:-600}" env ${WIDTHS:+WIDTHS="$WIDTHS"} python3 "$@"; _r=$?
      [ $_r -eq 124 ] || [ $_r -eq 137 ] || return $_r
      echo "stopped after ${LIMIT:-600} s, tried once more: ${2##*/}"
      timeout -k 10 "${LIMIT:-600}" env ${WIDTHS:+WIDTHS="$WIDTHS"} python3 "$@" ;;
    *) command python3 "$@" ;;
  esac
}
widths() {
  _w="${WIDTHS:-$1}"
  if [ "${LEAN:-}" = 1 ]; then
    _w=$(printf '%s' "$_w" | tr ',' '\n' | grep -vxE '1480|1707' || true)
    _w=$(printf '%s' "$_w" | paste -sd, -)
    [ -n "$_w" ] || _w=1280
  fi
  printf '%s' "$_w"
}
for n in "$@"; do
  s=$(date +%s)
  # LEAN=1 (a pull request's run): the in-between widths wait for the full run on main.
  # 1280 and 3440 (an ultrawide) still run. tests/verdict.py lets the skipped ones be absent under LEAN=1.
  if [ "${LEAN:-}" = 1 ] && { [ "${WIDTH:-}" = 1480 ] || [ "${WIDTH:-}" = 1707 ]; }; then
    echo "   ($n: left for main; WIDTH=${WIDTH:-1280})"; continue
  fi
  # LRF_CHECKS: the checks a pull request's change can affect (tests/pick.mjs). The others wait for the full run on main, said the same way.
  if [ -n "${LRF_CHECKS:-}" ]; then case " $LRF_CHECKS " in *" $n "*) ;; *) echo "   ($n: left for main; WIDTH=${WIDTH:-1280})"; continue ;; esac; fi
  case $n in
    opening) python3 -I $T/opening_check.py $APP 2>&1 | tally opening ;;   # the planner opened and nothing more: what tells no check from another (tests/touches.mjs)
    newmap) python3 -I $T/newmap_check.py $APP $PLAN 2>&1 | tally new-map ;;   # the Map (#1389): the opening day, every garden, what a bed says on a day, the counts, names clear of each other, parts off, no bed yet; #1390: every garden opened and closed, every bed pressed, the keyboard alone, a door, paper; #1391: planted from the list, moved and traded by hand, the farm arranged, each taken back
    new-farm) python3 -I $T/new_farm_check.py $APP $PLAN 2>&1 | tally new-farm ;;   # #1414: a field of 120 beds, on a laptop and a phone: every ten opened, planted from, carried between rows, arranged; nothing written by showing it
    gardenset) python3 -I $T/gardenset_check.py $APP $PLAN 2>&1 | tally gardenset ;;   # #1415: a garden's settings from its name on the Map: nothing written before Save, one step and one Undo, a change elsewhere, Esc, a phone
    gardenmaker) python3 -I $T/gardenmaker_check.py $APP $PLAN $REPO 2>&1 | tally gardenmaker ;;   # #1413: a garden made by words and by numbers on a phone, changes that wait for one Save, beds taken out, leaving, two devices
    dosatrons) python3 -I $T/dosatron_check.py $APP 2>&1 | tally dosatrons ;;   # #416: the Dosatrons' two screens
    equipment) python3 -I $T/equipment_check.py $APP 2>&1 | tally equipment ;;   # the soil meters of a garden at 1707 and 390, a file of readings, and a run's metered gallons
    fertshelf) python3 -I $T/fertshelf_check.py $APP 2>&1 | tally fertshelf ;;   # the fertilizer shelf at 1707 and 390: bought, counted, spread, taken back
    gardentests) python3 -I $T/gardentests_check.py $APP 2>&1 | tally gardentests ;;   # a garden's tests at 1707 and 390: low by the lab's range, planned, typed in, put right
    water-feed) python3 -I $T/water_feed_check.py $APP 2>&1 | tally water-feed ;;
    watercharts) python3 -I $T/watercharts_check.py $REPO $S/watercharts 2>&1 | tally watercharts ;;   # #857: shared water and steering drawing pieces at 1440 and 390
    waterseason) python3 -I $T/waterseason_check.py $APP $S/waterseason 2>&1 | tally waterseason ;;   # #862: house water season chart at 1440 and 390
    clock-pages) python3 -I $T/clock_pages_check.py $APP $S/clock-pages 2>&1 | tally clock-pages ;;   # #1377, #874: Clocks, a row a zone, and each clock's own page, at 1440 and 390
    water-week) python3 -I $T/water_week_check.py $APP 2>&1 | tally water-week ;;   # #858: Water, This week: the farm's week approved in one press, an extra run, a zone left out, Undo; WIDTH=390 for the phone
    meter-card) python3 -I $T/meter_card_check.py $APP $REPO $S/meter-card 2>&1 | tally meter-card ;;   # marking a soil meter: March To do and the scale sheet at 1440 and 390
    features-hide) python3 -I $T/features_check.py $APP 2>&1 | tally features-hide ;;   # #355: Towers and Crates and containers switched off say nothing anywhere, and keep every record
    farmplace) python3 -I $T/farmplace_check.py $APP $S/farmplace 2>&1 | tally farmplace ;;   # the farm's page: a town or an address, the photo under the pin, the place kept in one step, at 1480 and 390
    back) python3 -I $T/back_check.py $APP 2>&1 | tally back ;;   # the browser's Back and Forward: the page before, a garden, a card and a tab as steps, a window closed first, unsaved figures asked about; laptop and phone
    mapback) python3 -I $T/mapback_check.py $APP $S/mapback 2>&1 | tally mapback ;;   # what lies behind the Map: the choices kept, no greens without heights, words 4 to 1 on every ground, at 1480 and 390
    advice) python3 -I $T/advice_record_check.py $APP 2>&1 | tally advice ;;   # #317: the season's record of advice on the Water page, through a backup, and hidden with Water and feed off
    climate-page) python3 -I $T/climate_page_check.py $APP $S/climate-page 2>&1 | tally climate-page ;;   # the Climate page (#505): the houses as read, the controls only where the service takes changes, two presses to send; Climate off makes no call
    autopilot) python3 -I $T/autopilot_check.py $APP $S/autopilot 2>&1 | tally autopilot ;;   # #1376: every ask for a yes on one page, each once, answered and taken back; a house on Hold; nothing sent; WIDTH=390 for the phone
    controller) python3 -I $T/controller_check.py $APP $S/controller 2>&1 | tally controller ;;   # the irrigation controllers (#272): Start, Stop and Stop all against a stand-in service; WIDTH=390 for a phone
    tape) python3 -I $T/tape_check.py $APP 2>&1 | tally tape ;;   # H0: lines of tape on the panel, the card and the bed; a garden's tape on the Water page
    ahead) python3 -I $T/ahead_check.py $APP $S/ahead 2>&1 | tally ahead ;;
    core) python3 -I $T/browser_core.py $APP $S/core 2>&1 | tally core ;;
    sowing) python3 -I $T/sowing_view_check.py $APP $S/sow 2>&1 | tally sowing ;;
    trays) python3 -I $T/trays_check.py $APP $S/trays 2>&1 | tally trays ;;
    traymap) python3 -I $T/traymap_check.py $APP 2>&1 | tally traymap ;;   # the Nursery's This week and its printed sheet: trays drawn to their rows, a key that records, both forms saying the same, pages that fit
    benchfloor) python3 -I $T/benchfloor_check.py $APP 2>&1 | tally benchfloor ;;   # Bench room's benches: the trays drawn are the day's count, bench by bench, none over what a bench holds
    step1) python3 -I $T/step1_check.py $APP $W/backup $ZIP $S/step1 2>&1 | tally step1 ;;
    backup-save) python3 -I $T/backup_save_check.py $APP $ZIP 2>&1 | tally backup-save ;;
    snapshot-first) python3 -I $T/snapshot_first_check.py $APP 2>&1 | tally snapshot-first ;;   # #221: nothing replaced unless the plan was kept first
    storage-room) python3 -I $T/storage_room_check.py $APP 2>&1 | tally storage-room ;;   # #223: warned once as the browser fills; a full browser named, with the way out
    stock-load) python3 -I $T/stock_load_check.py $APP 2>&1 | tally stock-load ;;   # #520: stock not yet read, or unreadable, is never written over
    folder) python3 -I $T/folder_check.py $APP $S/folder 2>&1 | tally folder ;;
    step2a) python3 -I $T/step2a_check.py $APP $S/step2a 2>&1 | tally step2a ;;
    step2b) python3 -I $T/step2b_check.py $APP $S/step2b 2>&1 | tally step2b ;;
    maint) python3 -I $T/maint_check.py $APP $S/maint $PLAN 2>&1 | tally maintenance ;;
    sync) python3 -I $T/sync_check.py $APP $S/sync $REPO 2>&1 | tally sync-and-snapshots ;;
    crop-data) python3 -I $T/cropdata_check.py $APP $S/crop-data 2>&1 | tally crop-data ;;   # the Crop data page: looking moves nothing; every figure waits for Save, answers once and is taken back; days counted from; a planting's card and back
    crop-save) python3 -I $T/cropsave_check.py $APP $S/crop-save 2>&1 | tally crop-save ;;   # what waits on Crops: several figures in one step, Cancel, the ask on leaving, a change from elsewhere, a phone
    crop-gaps) python3 -I $T/crop_gaps_check.py $APP $S/crop-gaps 2>&1 | tally crop-gaps ;;   # Scout's figure in an empty field: nothing counts before the press and Save; kept, refused, typed over, emptied, stopped; laptop and phone
    crop-save-site) python3 -I $T/cropsave_check.py $SITE $S/crop-save-site $ZIP 2>&1 | tally crop-save-built-site ;;
    crop-data-site) python3 -I $T/cropdata_check.py $SITE $S/crop-data-site $ZIP 2>&1 | tally crop-data-built-site ;;
    step3a) python3 -I $T/step3a_check.py $APP $S/step3a 2>&1 | tally step3a ;;
    step3b) python3 -I $T/step3b_check.py $APP $S/step3b 2>&1 | tally step3b ;;
    wide) python3 -I $T/wide_check.py $APP $S/wide 2>&1 | tally wide-and-light ;;
    step5a) python3 -I $T/step5a_check.py $APP $S/step5a 2>&1 | tally step5a ;;
    step5b) python3 -I $T/step5b_check.py $APP $S/step5b 2>&1 | tally step5b ;;
    season-work) python3 -I $T/season_work_check.py $APP 2>&1 | tally season-work ;;
    succession-spaces) python3 -I $T/succession_spaces_check.py $APP $S/succession-spaces 2>&1 | tally succession-spaces ;;
    succession-spaces-site) python3 -I $T/succession_spaces_check.py $SITE $S/succession-spaces-site $ZIP 2>&1 | tally succession-spaces-site ;;
    weekly-overplanting) python3 -I $T/weekly_overplanting_check.py $APP $W/weekly-0.112 2>&1 | tally weekly-overplanting ;;
    last-picking) python3 -I $T/last_picking_check.py $APP $W/weekly-0.112 2>&1 | tally last-picking ;;
    successions) python3 -I $T/successions_check.py $APP $S/successions 2>&1 | tally successions ;;   # E4 part 1 (0.84): the Successions page, where the series tool and stepF_check were
    plain) python3 -I $T/plain_check.py $APP $S/plain 2>&1 | tally plain-words ;;
    importer) python3 -I $T/importer_check.py $APP $S/imp 2>&1 | tally importer ;;
    importer-site) python3 -I $T/importer_check.py $SITE $S/imp-site $ZIP 2>&1 | tally importer-built-site ;;
    sup) python3 -I $T/sup_check.py $APP $S/sup 2>&1 | tally supplies ;;
    sup-site) python3 -I $T/sup_check.py $SITE $S/sup-site $ZIP 2>&1 | tally supplies-built-site ;;
    r1) python3 -I $T/r1_check.py $APP $S/r1 2>&1 | tally where-things-live ;;
    bed-season) python3 -I $T/bed_season_check.py $APP $S/bed-season 2>&1 | tally bed-season ;;
    bed-season-site) python3 -I $T/bed_season_check.py $SITE $S/bed-season-site $ZIP 2>&1 | tally bed-season-built-site ;;
    bedpanel) python3 -I $T/bedpanel_check.py $APP $S/bedpanel 2>&1 | tally bed-panel ;;
    libfold) python3 -I $T/libfold_check.py $APP $S/libfold 2>&1 | tally library-fold ;;   # the crop library put away (#257): the strip brings it back; shown while a crop is carried; no fold on a phone
    orders) python3 -I $T/orders_check.py $APP $S/orders 2>&1 | tally orders ;;   # #977: a restaurant order from review to delivery, its picks by bed, the harvest sheet and Inventory; WIDTH=390 for a phone
    kitchens) python3 -I $T/kitchens_check.py $APP $S/kitchens 2>&1 | tally kitchens ;;   # #1308: what kitchens ask for, answered a card or a kitchen at a time, and told by one note; WIDTH=390 for a phone
    when-fails) python3 -I $T/fail_page_check.py $APP $S/when-fails 2>&1 | tally when-fails ;;   # #1721: a planting marked failed, its bed given a crop, a kitchen told and another left for Today, and one Undo; WIDTH=390 for a phone
    crates) python3 -I $T/crate_panel_check.py $APP $S/crates 2>&1 | tally crate-panel ;;   # a group of containers in Edit layout (#282): its panel, count guard, rotate, rows E–W / N–S
    bedpanel-site) python3 -I $T/bedpanel_check.py $SITE $S/bedpanel-site $ZIP 2>&1 | tally bed-panel-built-site ;;
    mixed) python3 -I $T/mixed_check.py $APP $S/mixed 2>&1 | tally mixed-beds ;;
    mixed-site) python3 -I $T/mixed_check.py $SITE $S/mixed-site $ZIP 2>&1 | tally mixed-beds-built-site ;;
    season) python3 -I $T/season_check.py $APP $S/season 2>&1 | tally farm-dates ;;
    season-site) python3 -I $T/season_check.py $SITE $S/season-site $ZIP 2>&1 | tally farm-dates-built-site ;;
    photo) python3 -I $T/photo_keep_check.py $APP $S/photo $REPO 2>&1 | tally farm-photo-two-browsers ;;
    windows) python3 -I $T/two_windows_check.py $APP $S/two-windows $REPO 2>&1 | tally two-windows ;;
    join) python3 -I $T/join_check.py $APP $S/join $REPO 2>&1 | tally join ;;
    itself) python3 -I $T/itself_check.py $APP $S/itself $REPO 2>&1 | tally itself ;;   # a farm that saves itself: two devices, one with no signal, and nobody asked which plan to keep
    crew) python3 -I $T/crew_check.py $APP $REPO $S/crew 2>&1 | tally crew-phones ;;   # #482: two helpers' phones and the grower's laptop over one service: what they see, a job done and taken back, no signal, a pick, and the end of a link
    phone-jobs) python3 -I $T/phonejobs_check.py $APP $REPO 2>&1 | tally phone-jobs ;;   # the page of the next seven days’ jobs says what Today and the harvest sheet say, with nothing private on it, and the service’s own code takes it
    phone-switch) python3 -I $T/phoneswitch_check.py $APP $REPO $S/phoneswitch 2>&1 | tally phone-switch ;;   # the switch for them on the farm’s page: the key shown once, the page sent after a save, trouble said, a new key and off
    walkvoice) python3 -I $T/walkvoice_check.py $APP $S 2>&1 | tally walk-voice ;;   # #1217: June 28 walked in two houses by answering Scout and by pressing, one record; what isn't clear, what is put right, no signal
    guests) python3 -I $T/guests_check.py $APP $REPO $S/guests 2>&1 | tally guests ;;   # #1927: what a guest’s own planner tells of how they get on, and the strip under every page, on a laptop and a phone
    guestspage) python3 -I $T/guestspage_check.py $APP $REPO $S/guestspage 2>&1 | tally guestspage ;;   # #1927: the Guests page: an invitation made, sent and shut off over the sync service, and who is stuck, on a laptop and a phone
    signin) python3 -I $T/signin_check.py $APP $REPO $S/signin 2>&1 | tally signin ;;   # #1796: every way into a farm at the planner's own address over one service, an invitation, a device signed out from another, and a new farm
    crewwalk) WALK=1 python3 -I $T/crew_check.py $APP $REPO $S/crewwalk 2>&1 | tally crew-walk ;;   # #482: a helper who may walk the houses: the walk with no signal and a photo, in the grower's plan, and the move that waits on Today
    drills) python3 -I $T/drill_check.py $APP $S/drills $REPO 2>&1 | tally drills ;;   # #635: ten loss drills (mid-save kill, full store, offline week, 3 weeks behind, wrong clock, old+new build, bad service, data cleared, snapshot restore, second copy)
    join-site) python3 -I $T/join_check.py $SITE $S/join-site $REPO $ZIP 2>&1 | tally join-built-site ;;
    photo-site) python3 -I $T/photo_keep_check.py $SITE $S/photo-site $REPO $ZIP $PHOTO 2>&1 | tally farm-photo-two-browsers-built-site ;;
    ask) python3 -I $T/ask_check.py $APP $S/ask 2>&1 | tally asked-only-from-the-library ;;
    ask-site) python3 -I $T/ask_check.py $SITE $S/ask-site $ZIP 2>&1 | tally asked-only-from-the-library-built-site ;;
    cleanup) python3 -I $T/cleanup_check.py $APP $S/cleanup 2>&1 | tally clean-up ;;
    cleanup-site) python3 -I $T/cleanup_check.py $SITE $S/cleanup-site $ZIP 2>&1 | tally clean-up-built-site ;;
    look) python3 -I $T/look_a_check.py $APP $S/look 2>&1 | tally the-maps-look ;;
    look-site) python3 -I $T/look_a_check.py $SITE $S/look-site $ZIP 2>&1 | tally the-maps-look-built-site ;;
    numbers) python3 -I $T/number_boxes_check.py $APP $S/numbers 2>&1 | tally number-boxes ;;
    numbers-site) python3 -I $T/number_boxes_check.py $SITE $S/numbers-site $ZIP 2>&1 | tally number-boxes-built-site ;;
    shape) python3 -I $T/shape_check.py $APP $S/shape $REPO 2>&1 | tally shape ;;   # the plan's shape (plan_shape.cjs) held to what the page writes
    runs) python3 -I $T/run_check.py $APP $S/runs 2>&1 | tally runs ;;   # E4 stage 1: a run of successions added and taken out by the page's own steps, one Undo each
    loose) python3 -I $T/loose_check.py $APP $S/loose $ZIP 2>&1 | tally loose-ends ;;
    loose-site) python3 -I $T/loose_check.py $SITE $S/loose-site $ZIP 2>&1 | tally loose-ends-built-site ;;
    room) python3 -I $T/room_check.py $APP $S/room 2>&1 | tally room-for-a-crop ;;   # the Timeline and the library: room for a crop, a shut garden's band, To place
    room-site) python3 -I $T/room_check.py $SITE $S/room-site $ZIP 2>&1 | tally room-for-a-crop-built-site ;;
    cropcard) python3 -I $T/cropcard_check.py $APP $S/cropcard 2>&1 | tally crop-card ;;   # #1123: the crop card's pulls and typed figures with Undo, a pressed bed, the walk, a window only reading
    trycard) python3 -I $T/trycard_check.py $APP $S/trycard 2>&1 | tally try-the-card ;;   # the card, part 1, behind its tick
    trycard-site) python3 -I $T/trycard_check.py $SITE $S/trycard-site $ZIP 2>&1 | tally try-the-card-built-site ;;
    failed-buyer-risk) python3 -I $T/failed_buyer_risk_check.py $APP $S/failed-buyer-risk 2>&1 | tally failed-buyer-risk ;;   # #767: buyer requests/approvals at risk when marking a crop failed
    failed-buyer-risk-site) python3 -I $T/failed_buyer_risk_check.py $SITE $S/failed-buyer-risk-site $ZIP 2>&1 | tally failed-buyer-risk-built-site ;;
    forecast) python3 -I $T/forecast_check.py $APP $S/forecast 2>&1 | tally forecast-page ;;   # E3: the Forecast page, amounts and dollars, the whole season at one press, the popup, the list to send, the kept forecast
    forecast-site) python3 -I $T/forecast_check.py $SITE $S/forecast-site $ZIP 2>&1 | tally forecast-page-built-site ;;
    year-edge) python3 -I $T/year_edge_check.py $APP $S/year-edge 2>&1 | tally year-edge ;;   # the year's edge: a December sowing for January's trays on Tasks and on Seed, earlier work in one line, stock carried in on the Forecast
    year-edge-site) python3 -I $T/year_edge_check.py $SITE $S/year-edge-site $ZIP 2>&1 | tally year-edge-built-site ;;
    bought) python3 -I $T/bought_check.py $APP $S/bought 2>&1 | tally bought-in ;;   # N2: a planting's own Seed | Bought in, the grower and the lot, a variety counted two ways, the order sheet in whole lots
    bought-site) python3 -I $T/bought_check.py $SITE $S/bought-site $ZIP 2>&1 | tally bought-in-built-site ;;
    seedcard) python3 -I $T/seedcard_check.py $APP $S/seedcard 2>&1 | tally seed-card ;;   # a variety's card on Seed: its figures held to the list, the answer, a day's Seed | Plugs, packets, Details
    seedcard-site) python3 -I $T/seedcard_check.py $SITE $S/seedcard-site $ZIP 2>&1 | tally seed-card-built-site ;;
    invoicenames) python3 -I $T/invoicenames_check.py $APP $S/invoicenames 2>&1 | tally invoice-names ;;   # #348: each crop's name seen on an invoice, typed over, and made in a made-up QuickBooks; WIDTH=390 for a phone
    seedorders) python3 -I $T/seedorders_check.py $APP $S/seedorders 2>&1 | tally seed-orders ;;   # Orders on Seed: what is short by supplier, another size, a supplier marked as ordered, what came
    seedorders-site) python3 -I $T/seedorders_check.py $SITE $S/seedorders-site $ZIP 2>&1 | tally seed-orders-built-site ;;
    seedphone) python3 -I $T/seedphone_check.py $APP $S/seedphone 2>&1 | tally seed-on-a-phone ;;   # Seed on a phone: every variety, what can't wait and what can, the packets a line is sold in, marked as ordered, what came
    seedphone-site) python3 -I $T/seedphone_check.py $SITE $S/seedphone-site $ZIP 2>&1 | tally seed-on-a-phone-built-site ;;
    thumbs) python3 -I $T/thumbs_check.py $APP $S/thumbs 2>&1 | tally variety-thumbs ;;   # #753: shared photo store thumbnails, white side-band trimming, grower upload protection and offline reload
    thumbs-site) python3 -I $T/thumbs_check.py $SITE $S/thumbs-site $ZIP 2>&1 | tally variety-thumbs-built-site ;;
    countvoice) python3 -I $T/countvoice_check.py $APP 2>&1 | tally count-voice ;;   # #1262: packets said to Scout and pressed leave one record; what isn’t clear, what is put right, the pad, a whole count, no signal, five screens
    seedcount) python3 -I $T/seed_count_check.py $APP $S/seedcount 2>&1 | tally seed-count ;;   # #1261: a whole count by thumb alone, stopped halfway and gone on with, and by the keyboard alone
    seedwall) python3 -I $T/seed_wall_check.py $APP $S/seedwall 2>&1 | tally seed-wall ;;   # #1384: a bin counted from photos on a phone, and one lot on a computer; what is saved, and that no photo is sent
    seedlotrow) python3 -I $T/seed_lot_row_check.py $APP $S/seedlotrow 2>&1 | tally seed-lot-row ;;   # Seed, Add a seed lot: Add stays on the page and clickable from phone to ultrawide, a new variety typed, and Enter says what the button says
    seedlotrow-site) python3 -I $T/seed_lot_row_check.py $SITE $S/seedlotrow-site $ZIP 2>&1 | tally seed-lot-row-built-site ;;
    tlpick) python3 -I $T/tlpick_check.py $APP $S/tlpick 2>&1 | tally timeline-shows-the-pick ;;   # #88: the Timeline shows the bed the card is showing; an opening's way back at its head
    tlpick-site) python3 -I $T/tlpick_check.py $SITE $S/tlpick-site $ZIP 2>&1 | tally timeline-shows-the-pick-built-site ;;
    openings) python3 -I $T/openings_check.py $APP $S/openings 2>&1 | tally openings ;;   # every opening on the farm in one list: the beds' own openings and what fits, Plant, Undo, the way back, the Forecast's link
    find) python3 -I $T/find_check.py $APP $S/find 2>&1 | tally find ;;   # Find: one card that finds anything in the plan and takes you there; the header's button fits with Water on
    river) python3 -I $T/river_check.py $APP 2>&1 | tally river ;;
    phone-map) python3 -I $T/phone_map_check.py $APP $PLAN 2>&1 | tally phone-map ;;   # #1540: a tile a garden, every garden opened and every bed pressed, a crop planted and a planting moved, both undone
    phone-bar) python3 -I $T/phone_bar_check.py $APP 2>&1 | tally phone-bar ;;   # #1302: a phone's bar at the foot, More, and trouble with saving in sight on every page
    land) python3 -I $T/land_check.py $APP 2>&1 | tally land ;;   # the land chart: its hills go through every reading, its figures stand under their hour, its marks are clear of each other
    awake) python3 -I $T/awake_check.py $APP 2>&1 | tally awake ;;   # #1393: the unseen dot that keeps the screen from dozing moves only while a touch may be near
    tour) python3 -I $T/tour_check.py $APP 2>&1 | tally tour ;;   # #1296: Scout's tour, every stop pressed at 1280 and 390, left and taken up again, the plan the same after
    year-walk) python3 -I $T/year_walk_check.py $APP $S/year-walk 2>&1 | tally year-walk ;;   # #1770: the walk through the year: every stop, a week held to the Forecast, Back, by thumb, and with nothing to paint with
    practice) python3 -I $T/practice_check.py $APP 2>&1 | tally practice ;;   # #1314: a practice copy: nothing stored, synced or sent but Scout's voice; about two minutes, as fast as she speaks
    scoutvoice) python3 -I $T/scoutvoice_check.py $APP 2>&1 | tally scoutvoice ;;   # #1216: Scout's voice and the live line on the page, with a made-up microphone
    scout) python3 -I $T/scout_check.py $APP 2>&1 | tally scout ;;   # Scout's test questions, answered with no AI (tests/scout/)
    scoutreads) python3 -I $T/scoutreads_check.py $APP 2>&1 | tally scoutreads ;;   # what Scout looks up about a house, the weather, harvests and a zone's week, each figure against its own page
    messages) python3 -I $T/messages_check.py $APP $S/messages 2>&1 | tally l3-messages ;;   # #91, L3 part 1: the messages and small fixes
    messages-site) python3 -I $T/messages_check.py $SITE $S/messages-site $ZIP 2>&1 | tally l3-messages-built-site ;;
    controls) python3 -I $T/controls_check.py $APP $S/controls 2>&1 | tally l3-controls ;;   # #91, L3 part 2: the plain controls
    controls-site) python3 -I $T/controls_check.py $SITE $S/controls-site $ZIP 2>&1 | tally l3-controls-built-site ;;
    hand) python3 -I $T/hand_check.py $APP $S/hand 2>&1 | tally carried-crop ;;   # a crop from the library onto the Timeline, clicked or dragged, and put down again
    hand-site) python3 -I $T/hand_check.py $SITE $S/hand-site $ZIP 2>&1 | tally carried-crop-built-site ;;
    bed-add) python3 -I $T/bed_add_check.py $APP $S/bed-add 2>&1 | tally bed-add ;;
    bed-add-site) python3 -I $T/bed_add_check.py $SITE $S/bed-add-site $ZIP 2>&1 | tally bed-add-site ;;
    swap) python3 -I $T/swap_check.py $APP $S/swap 2>&1 | tally variety-swap ;;   # the variety swap: one variety put in the place of another, the sowing days kept
    shelf) python3 -I $T/shelf_check.py $APP $S/shelf 2>&1 | tally shelf-offer ;;   # a short variety offers seed of its crop already on the shelf; one click opens the swap sheet with it chosen; a lot no planting uses says what it could stand in for
    swap-site) python3 -I $T/swap_check.py $SITE $S/swap-site $ZIP 2>&1 | tally variety-swap-built-site ;;
    tasks2) python3 -I $T/tasks2_check.py $APP $S/tasks2 2>&1 | tally tasks-part-2 ;;   # Tasks part 2: Upcoming weeks, Trays to fill, Mark all done, the bed flag, a tick ahead asked first, everything recorded taken back, a planting marked failed
    delay-fit) python3 -I $T/delay_fit_check.py $APP $S/delay-fit 2>&1 | tally delay-fit ;;   # #759: a delay checked over the whole planting before it is pressed, and what it does to the season
    field-jobs) python3 -I $T/field_jobs_check.py $APP $S/field-jobs 2>&1 | tally field-jobs ;;   # #758: field work by area, a named button an area, held beds never in it
    tick) python3 -I $T/tick_check.py $APP $S/tick 2>&1 | tally tick ;;
    rapid-tick) python3 -I $T/rapid_tick_check.py $APP $S/rapid-tick 2>&1 | tally rapid-tick ;;
    rapid-tick-site) python3 -I $T/rapid_tick_check.py $SITE $S/rapid-tick-site $ZIP 2>&1 | tally rapid-tick-site ;;
    towers) python3 -I $T/towers_check.py $APP $S/towers 2>&1 | tally towers ;;   # #1322: a tower job changed, planted and undone; the kind of tower; the maker's figure; on a phone, planted by sections
    crate-page) python3 -I $T/crates_check.py $APP $S/crate-page 2>&1 | tally crate-page ;;   # #1322: flowers put into the same crates, planted and undone; how the crates stand; on a phone, planted crate by crate
    short-weeks) python3 -I $T/shortweeks_check.py $APP $S/short-weeks 2>&1 | tally short-weeks ;;   # #1305: the short weeks of a tower and a crate crop filled, one and all, and undone
    sowings) python3 -I $T/sowings_check.py $APP $S/sowings 2>&1 | tally sowings ;;   # #1305: the weeks a crop runs out filled and undone, a sowing planned already moved and taken out; WIDTH=390 for a phone
    bench-trays) python3 -I $T/benchtrays_check.py $APP $S/bench-trays 2>&1 | tally bench-trays ;;   # extra bench trays offered, refused where they do not fit, added, counted and undone; the hill by keyboard; WIDTH=390 for a phone
    crop-add) python3 -I $T/cropadd_check.py $APP $S/crop-add 2>&1 | tally crop-add ;;   # #1383: a common crop added with its figures, one asked for its days, a new name; WIDTH=390 for a phone
    kinds) python3 -I $T/kinds_check.py $APP $S/kinds 2>&1 | tally kinds ;;   # #1383: the varieties of a crop named, added in one step and undone, in a tower too; WIDTH=390 for a phone
    pests) python3 -I $T/pests_check.py $APP $S/pests 2>&1 | tally pests ;;   # #1551: a look, a spray and a release written down, what each then asks, put right, taken out, printed; WIDTH=390 for a phone
    forecast-log) python3 -I $T/forecast_log_check.py $APP $REPO 2>&1 | tally forecast-log ;;   # what the Forecast said each week: written by itself or before the first change, undone by nothing, back with a backup; none from the sample, a second window or a practice copy
    sold) python3 -I $T/sold_check.py $APP 2>&1 | tally sold ;;   # Sold on the Forecast: a file of last year's invoices brought in, twice, and undone; a crop and a month pressed, one left out, a list for the kitchens, on a computer and a phone
    look-back) python3 -I $T/lookback_check.py $APP 2>&1 | tally look-back ;;   # Look Back on the Forecast: the day it opens, a season put in, a distance and a week pressed, on a computer and a phone; nothing saved by looking
    next-year) python3 -I $T/nextyear_check.py $APP $S/next-year 2>&1 | tally next-year ;;   # #1762: next year's beds: the page before a season, a bed pressed, the answers saved in one step that moves no planting, undone and read again; on a phone
    ask-log) python3 -I $T/ask_log_check.py $APP $REPO 2>&1 | tally ask-log ;;   # #1761: what kitchens asked for each week, from the kitchen's own link: followed until the week is over, undone by nothing, sent with the next change; none from a second window, a practice copy or a reading that failed
    harvest) python3 -I $T/harvest_check.py $APP $S/harvest 2>&1 | tally harvest ;;   # the harvest sheet: part of a bed by its rows, Leave and Take back, the order walked, another day in the one window, printing; WIDTH=390 for the phone
    outdoors) python3 -I $T/outdoors_check.py $APP $S/outdoors 2>&1 | tally outdoors ;;   # one job at a time in bright sun, a phone's: a press recorded once, short, sprayed, no signal, Undo, the jobs, the way out; WIDTH=390 and 320
    today) python3 -I $T/today_check.py $APP $S/today 2>&1 | tally today ;;   # Today: the day's jobs, its totals, a job's card (js/today.js)
    today-first) python3 -I $T/today_first_check.py $APP $S/today-first 2>&1 | tally today-first ;;   # Tasks with Today first: late work one line that opens, a refused delay said on its row, Upcoming weeks after the week on screen
    setout) python3 -I $T/setout_check.py $APP $S/setout 2>&1 | tally setout ;;   # #784, #787: the plants that went in, slid along the bed, put right on the card, kept on a reload; which recorded sowing goes back
    pull-out) python3 -I $T/pull_out_check.py $APP $S/pull-out 2>&1 | tally pull-out ;;   # #443: Pull out rows on Tasks (heated houses and tunnels only), Loose ends follow-up and Yield card confirm
    pull-out-site) python3 -I $T/pull_out_check.py $SITE $S/pull-out-site $ZIP 2>&1 | tally pull-out-built-site ;;
    layout) python3 -I $T/layout_check.py $APP $S/layout 2>&1 | tally layout ;;   # tablet (1024) and phone (390) responsive layouts, tab fit, and >= 44 px phone targets
    today-first-site) python3 -I $T/today_first_check.py $SITE $S/today-first-site $ZIP 2>&1 | tally today-first-built-site ;;
    tick-site) python3 -I $T/tick_check.py $SITE $S/tick-site $ZIP 2>&1 | tally tick-built-site ;;
    tasks2-site) python3 -I $T/tasks2_check.py $SITE $S/tasks2-site $ZIP 2>&1 | tally tasks-part-2-built-site ;;
    f053) python3 -I $T/fixes_053_check.py $APP $S/f053 2>&1 | tally fixes-0.53 ;;
    typed-dates) python3 -I $T/typed_dates_check.py $APP $S/typed-dates 2>&1 | tally typed-dates ;;
    typed-dates-site) python3 -I $T/typed_dates_check.py $SITE $S/typed-dates-site $ZIP 2>&1 | tally typed-dates-built-site ;;
    firstplan) WIDTHS=$(widths 1707,390) python3 -I $T/firstplan_check.py $APP $S/firstplan 2>&1 | tally firstplan ;;   # a new farm's crops, its first plan and its first job: pressed or pasted, beds given and taken, planted with one yes and undone, on a computer and a phone
    farmsetup) WIDTHS=$(widths 1707,390) python3 -I $T/farmsetup_check.py $APP $S/farmsetup 2>&1 | tally farmsetup ;;   # a new farm: where it is, its frosts, its first two gardens, left part way and gone on with, on a computer and a phone
    start-plan) python3 -I $T/start_plan_check.py $APP $S/start-plan 2>&1 | tally start-plan ;;
    first-planting) python3 -I $T/first_planting_check.py $APP $S/first-planting 2>&1 | tally first-planting ;;
    start-plan-site) python3 -I $T/start_plan_check.py $SITE $S/start-plan-site 2>&1 | tally start-plan-built-site ;;
    f053-site) python3 -I $T/fixes_053_check.py $SITE $S/f053-site $ZIP 2>&1 | tally fixes-0.53-built-site ;;
    map) WIDTHS=$(widths 1280,1707,3440) python3 -I $REPO/tools/map_check.py $APP $S/map 2>&1 | tally map ;;
    ground) WIDTHS=$(widths 1280) python3 -I $REPO/tools/ground_check.py $APP $S/ground 2>&1 | tally garden-ground ;;   # a garden's own ground (#180): the grips in Edit layout, its size typed and dragged, guard rails, pots it holds
    map-views) WIDTHS=$(widths 1280,1707,3440) python3 -I $REPO/tools/map_views_check.py $APP $S/map-views 2>&1 | tally map-and-every-other-view ;;
    field-sheet) python3 -I $T/field_sheet_check.py $APP 2>&1 | tally field-sheet ;;   # the field's day on paper (#1310)
    map-place) python3 -I $T/map_place_check.py $APP $S/map-place $REPO 2>&1 | tally map-place ;;   # #596: the Map keeps its day, zoom/place and picked bed on incoming sync
    polish) python3 -I $T/polish_check.py $APP $S/polish 2>&1 | tally polish ;;   # the polish release (0.99): measured in the planner's own typefaces
    polish-site) python3 -I $T/polish_check.py $SITE $S/polish-site $ZIP 2>&1 | tally polish-site ;;
    mapgeo) node $REPO/tools/mapgeo_test.cjs 2>&1 | tally map-geometry ;;
    offline) node $REPO/tools/build_offline.cjs $APP $FONTS $OFF "$LRF_LABEL" > $W/offline.out 2>&1 || echo "offline NO RESULT $(tail -2 $W/offline.out | cut -c1-300)"; tail -1 $W/offline.out | cut -c1-300 ;;
    ahead-off) python3 -I $T/ahead_check.py $OFF $S/ahead-off 2>&1 | tally ahead-offline ;;
    core-off) python3 -I $T/browser_core.py $OFF $S/core-off file 2>&1 | tally core-offline ;;
    sowing-off) python3 -I $T/sowing_view_check.py $OFF $S/sow-off 2>&1 | tally sowing-offline ;;
    trays-off) python3 -I $T/trays_check.py $OFF $S/trays-off file 2>&1 | tally trays-offline ;;
    step2a-off) python3 -I $T/step2a_check.py $OFF $S/step2a-off 2>&1 | tally step2a-offline ;;
    step2b-off) python3 -I $T/step2b_check.py $OFF $S/step2b-off 2>&1 | tally step2b-offline ;;
    map-off) rm -rf $W/offline-as-site && mkdir -p $W/offline-as-site && cp $OFF $W/offline-as-site/index.html && WIDTHS=${WIDTHS:-1480} python3 -I $REPO/tools/map_check.py $W/offline-as-site $S/map-off 2>&1 | tally map-offline ;;
    carry) python3 -I $T/carry_check.py $SITE $ZIP $S/carry 2>&1 | tally carry ;;
    site) python3 -I $REPO/tools/site_check.py $SITE $ZIP $S/site.png 2>&1 | tail -1 | python3 -I -c "import json,sys; t=sys.stdin.read()
try:
    d=json.loads(t); bad=[k for k,v in d.items() if (v != 0 if k == 'errors' else v is not True)]; print('site', len(d)-len(bad), 'of', len(d), bad)
except Exception: print('site NO RESULT', t[-300:])" ;;
    packed) rm -rf $W/packed && mkdir -p $W/packed && for f in $(sed -n 's/^ *SERVE: //p' $REPO/.github/workflows/pages.yml); do if [ -e "$SITE/$f" ]; then cp -R "$SITE/$f" $W/packed/; fi; done
      node $REPO/tools/pack.cjs $W/packed $SCRATCH > $W/packed.out 2>&1 && SITE=$W/packed || { echo "packed NO RESULT $(tail -2 $W/packed.out | cut -c1-300)"; continue; }
      python3 -I $REPO/tools/site_check.py $SITE $ZIP $S/packed.png 2>&1 | tail -1 | python3 -I -c "import json,sys; t=sys.stdin.read()
try:
    d=json.loads(t); bad=[k for k,v in d.items() if (v != 0 if k == 'errors' else v is not True)]; print('packed', len(d)-len(bad), 'of', len(d), bad)
except Exception: print('packed NO RESULT', t[-300:])"; SITE=$REPO ;;   # the site as it is put up, in packs: opened, a backup loaded, and offline
    step3a-site) python3 -I $T/step3a_check.py $SITE $S/step3a-site $ZIP 2>&1 | tally step3a-built-site ;;
    step3b-site) python3 -I $T/step3b_check.py $SITE $S/step3b-site $ZIP 2>&1 | tally step3b-built-site ;;
    wide-site) python3 -I $T/wide_check.py $SITE $S/wide-site $ZIP 2>&1 | tally wide-and-light-built-site ;;
    step5a-site) python3 -I $T/step5a_check.py $SITE $S/step5a-site $ZIP 2>&1 | tally step5a-built-site ;;
    step5b-site) python3 -I $T/step5b_check.py $SITE $S/step5b-site $ZIP 2>&1 | tally step5b-built-site ;;
    successions-site) python3 -I $T/successions_check.py $SITE $S/successions-site $ZIP 2>&1 | tally successions-built-site ;;
    plain-site) python3 -I $T/plain_check.py $SITE $S/plain-site $ZIP 2>&1 | tally plain-words-built-site ;;
    r1-site) python3 -I $T/r1_check.py $SITE $S/r1-site $ZIP 2>&1 | tally where-things-live-built-site ;;
    map-site) WIDTHS=$(widths 1280,1707,3440) python3 -I $REPO/tools/map_check.py $SITE $S/map-site $ZIP 2>&1 | tally map-built-site ;;
    map-views-site) WIDTHS=$(widths 1707,3440) python3 -I $REPO/tools/map_views_check.py $SITE $S/map-views-site $ZIP 2>&1 | tally map-and-every-other-view-built-site ;;
    invite-site) python3 -I $T/invite_check.py $SITE $REPO 2>&1 | tally invite-links-built-site ;;   # #278: invite links and Start over (a trial behind ?invites)
    sync-site) python3 -I $T/sync_check.py $SITE $S/sync-site $REPO $ZIP $PHOTO 2>&1 | tally sync-and-snapshots-built-site ;;
    screens) python3 -I $T/screens_check.py $SITE $W/old $ZIP $S/screens $REPO 2>&1 | tally screens ;;
    tour) python3 -I $T/tour19.py $SITE $ZIP $S/tour $T/step2a_check.py 2>&1 | tail -1 | cut -c1-300 ;;
    *) echo "unknown $n" ;;
  esac
  echo "   ($n: $(( $(date +%s) - s )) s; WIDTH=${WIDTH:-1280})"
done
