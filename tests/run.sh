#!/bin/sh
# Everything, in parts, so that GitHub can run all 20 jobs in parallel without queuing past the 20-runner cap:
#   sh tests/run.sh [part …]        parts: build node app1 … app9 site1 … site6 off new smoke1 smoke2 screens
#                                   (no argument: all but the smoke set and screens, in order)
# Widths (#427): app parts cover 1280 (and 390 phone); built-site parts cover 3440, 1707 where that
# width matters, 1480 and 1080/390 without repeating 1280 checks already run on the app folder. Every -site target stays
# in b.sh for manual runs. "screens" (pictures compared with the build before) is run by hand, not by CI.
# Run tests/setup.sh first. Nothing may change the repository or the work folder while a part runs.
# A line is "<name> <passed> of <checks> [failed lines]". tests/verdict.py reads a log of them and says whether all passed.
. "$(dirname "$0")/env.sh"
for part in ${@:-build node app1 app2 app3 app4 app5 app6 app7 app8 app9 site1 site2 site3 site4 site5 site6 off new}; do
  echo "== $part"
  case $part in
    node) sh $T/quick.sh ;;
    build) node $REPO/tools/shared.cjs $REPO $FONTS > $W/build.out 2>&1 && echo '{"passed":1,"of":1,"failed":[]}' | named "the built site" || echo '{"passed":0,"of":1,"failed":["tools/shared.cjs writes js/built.js and sw.js"]}' | named "the built site"; tail -2 $W/build.out | cut -c1-300
      sh $T/b.sh offline packed; (cd $REPO && node tools/sync_client_test.mjs $REPO/js $OLD 2>&1 | named "sync client, built site") ;;
    app1) sh $T/b.sh \
      trycard \
      cropcard \
      failed-buyer-risk \
      tape \
      controller \
      bed-add \
      map-place \
      mapgeo \
      signin \
      guests \
      guestspage \
      ;;
    app2) sh $T/b.sh \
      successions \
      messages \
      bedpanel \
      newmap \
      gardenset gardenmaker \
      ground \
      f053 \
      weekly-overplanting \
      last-picking \
      shelf \
      equipment \
      fertshelf \
      gardentests \
      dosatrons \
      ;;
    app3) sh $T/b.sh \
      forecast \
      ; WIDTHS=${WIDTHS:-1280} sh $T/b.sh map \
      ; sh $T/b.sh \
      bed-season \
      ahead \
      hand \
      storage-room \
      stock-load \
      room \
      backup-save \
      runs \
      river \
      seedcount \
      seedwall \
      pests \
      ; WIDTH=390 sh $T/b.sh pests \
      ;;
    app4) sh $T/b.sh \
      numbers \
      sync \
      r1 \
      plain \
      water-feed \
      water-week \
      watercharts \
      waterseason \
      clock-pages \
      meter-card \
      wide \
      succession-spaces \
      look \
      tick \
      windows \
      practice tour year-walk \
      ;;
    app5) sh $T/b.sh \
      join \
      itself \
      crew \
      crewwalk \
      phone-jobs \
      phone-switch \
      cleanup \
      step3a \
      controls \
      loose \
      features-hide \
      farmplace mapback \
      farmsetup firstplan \
      start-plan \
      first-planting \
      traymap \
      shape \
      benchfloor \
      climate-page autopilot \
      ; WIDTH=390 sh $T/b.sh autopilot \
      ;;
    app6) sh $T/b.sh \
      today \
      today-first \
      pull-out \
      maint \
      step1 \
      find \
      scoutvoice \
      scout \
      scoutreads \
      seedlotrow \
      step2a \
      year-edge \
      ; WIDTHS=${WIDTHS:-1280} sh $T/b.sh map-views \
      ; sh $T/b.sh \
      season-work \
      layout \
      ;;
    app7) sh $T/b.sh \
      polish \
      tasks2 \
      mixed \
      step3b \
      openings \
      phone-bar back \
      phone-map \
      new-farm \
      sowing \
      rapid-tick \
      ; WIDTH=390 sh $T/b.sh today setout field-jobs controller water-week \
      ; sh $T/b.sh \
      snapshot-first \
      delay-fit \
      awake \
      land \
      field-sheet \
      ;;
    app8) sh $T/b.sh \
      step5a \
      step5b \
      bought \
      season \
      folder \
      ask \
      typed-dates \
      libfold \
      advice \
      drills \
      walkvoice \
      countvoice \
      ;;
    app9) sh $T/b.sh \
      crop-data \
      crop-save \
      crop-gaps \
      photo \
      seedcard \
      seedorders \
      seedphone \
      thumbs \
      trays \
      step2b \
      core \
      tlpick \
      swap \
      crates \
      orders invoicenames \
      kitchens when-fails \
      bench-trays \
      harvest \
      forecast-log look-back sold next-year ask-log \
      towers crate-page short-weeks sowings kinds crop-add \
      ; WIDTH=390 sh $T/b.sh orders invoicenames kitchens when-fails harvest outdoors towers crate-page short-weeks sowings kinds crop-add \
      ; WIDTH=320 sh $T/b.sh outdoors \
      ; WIDTH=390 sh $T/b.sh bench-trays \
      ;;
    site1) WIDTH=3440 sh $T/b.sh trycard-site loose-site look-site ;;
    site2) sh $T/b.sh sync-site invite-site join-site ;;
    site3) WIDTH=3440 sh $T/b.sh successions-site r1-site bedpanel-site season-site; sh $T/b.sh site; WIDTH=390 sh $T/b.sh rapid-tick-site ;;
    site4) WIDTH=1707 sh $T/b.sh today-first-site; WIDTH=3440 sh $T/b.sh tasks2-site forecast-site mixed-site ask-site swap-site; sh $T/b.sh photo-site hand-site ;;
    site5) sh $T/b.sh polish-site carry start-plan-site; WIDTHS=${WIDTHS:-1707,3440} sh $T/b.sh map-site; WIDTH=3440 sh $T/b.sh cleanup-site room-site; WIDTH=1480 sh $T/b.sh messages-site controls-site ;;
    site6) WIDTH=3440 sh $T/b.sh crop-data-site; WIDTH=1707 sh $T/b.sh crop-data-site cleanup-site forecast-site look-site; sh $T/b.sh tour crop-save-site; WIDTHS=${WIDTHS:-1707,3440} sh $T/b.sh map-views-site; WIDTH=390 sh $T/b.sh bed-add-site ;;
    new) sh $T/b.sh sup importer; WIDTH=3440 sh $T/b.sh sup-site importer-site ;;
    off) sh $T/b.sh offline ahead-off core-off sowing-off trays-off step2a-off step2b-off map-off ;;
    # a pull request's built site, as a smoke set (#264): each of these once, in place of site1 to site6, which main runs in full
    # (.github/workflows/checks.yml, the plan); the checks of the app itself run as on main
    smoke1) sh $T/b.sh carry site tour sync-site join-site ;;
    # and one at the widest screen the planner serves, so a change that hides something there is seen before merge (reviewer on #283)
    smoke2) WIDTHS=${WIDTHS:-1280} sh $T/b.sh map-site; sh $T/b.sh forecast-site cleanup-site crop-data-site season-site look-site; WIDTH=3440 sh $T/b.sh look-site ;;
    screens) sh $T/b.sh screens ;;   # a picture of each main screen, compared with the build before
    *) echo "unknown part $part" ;;
  esac
done
