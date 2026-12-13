#!/bin/sh
# Everything, in parts, so that GitHub can run them side by side and none runs over about 20 minutes there (app3 and site2 were
# cut in two, app5 and site11, when they reached the job's 30):
#   sh tests/run.sh [part …]        parts: node build app1 … app7 new off site1 site2 site3 site5 … site12 smoke1 smoke2 screens
#                                   (no argument: all but the smoke set and screens, in order)
# Widths (Dec 10, 2026, #296): every check once at 1280; the owner's two screens, 1707 and 3440, on the built site only; 1480
# only where a check is about that width. "screens" (pictures compared with the build before) is run by hand, not by CI.
# Run tests/setup.sh first. Nothing may change the repository or the work folder while a part runs.
# A line is "<name> <passed> of <checks> [failed lines]". tests/verdict.py reads a log of them and says whether all passed.
. "$(dirname "$0")/env.sh"
for part in ${@:-node build app1 app2 app3 app4 app5 app6 app7 new off site1 site2 site3 site5 site6 site7 site8 site9 site10 site11 site12}; do
  echo "== $part"
  case $part in
    node) sh $T/quick.sh ;;
    build) node $REPO/tools/shared.cjs $REPO $FONTS > $W/build.out 2>&1 && echo '{"passed":1,"of":1,"failed":[]}' | named "the built site" || echo '{"passed":0,"of":1,"failed":["tools/shared.cjs writes js/built.js and sw.js"]}' | named "the built site"; tail -2 $W/build.out | cut -c1-300
      sh $T/b.sh offline; (cd $REPO && node tools/sync_client_test.mjs $REPO/js $OLD 2>&1 | named "sync client, built site") ;;
    app1) sh $T/b.sh \
      ahead \
      core \
      sowing \
      trays \
      traymap \
      benchfloor \
      step1 \
      backup-save \
      snapshot-first \
      storage-room \
      folder \
      step2a \
      numbers \
      windows \
      shape \
      equipment \
      water-feed \
      advice \
      features-hide \
      tape \
      runs \
      ;;
    app2) sh $T/b.sh \
      f018 \
      step2b \
      maint \
      sync \
      join \
      step3a \
      step3b \
      ;;
    app3) sh $T/b.sh \
      wide \
      step5a \
      step5b \
      successions \
      weekly-overplanting \
      succession-spaces \
      season-work \
      plain \
      r1 \
      bed-season \
      bedpanel \
      ;;
    app6) sh $T/b.sh \
      mixed \
      season \
      photo \
      ask \
      cleanup \
      look \
      card \
      harvest \
      loose \
      f053 \
      typed-dates \
      room \
      start-plan \
      ;;
    app5) sh $T/b.sh \
      trycard \
      swap \
      shelf \
      tasks2 \
      tick \
      rapid-tick \
      today-first \
      layout \
      controller \
      ; WIDTH=390 sh $T/b.sh controller
      ;;
    app7) sh $T/b.sh \
      forecast \
      year-edge \
      bought \
      seedcard \
      seedlotrow \
      early-young \
      tlpick \
      openings \
      find \
      e2d \
      n1 \
      messages \
      hand \
      bed-add \
      ;;
    app4) sh $T/b.sh mapgeo; WIDTHS=${WIDTHS:-1280,1707,3440} sh $T/b.sh map; sh $T/b.sh map-views; sh $T/b.sh map-lenses; sh $T/b.sh map-labels; sh $T/b.sh map-keys; sh $T/b.sh crew-sheet; sh $T/b.sh ground; sh $T/b.sh libfold; sh $T/b.sh crates; sh $T/b.sh polish; sh $T/b.sh things controls ;;
    new) sh $T/b.sh sup importer sup-site importer-site; WIDTH=3440 sh $T/b.sh sup-site importer-site ;;
    off) sh $T/b.sh offline ahead-off core-off sowing-off trays-off step2a-off f018-off step2b-off map-off ;;
    site1) sh $T/b.sh carry site step3a-site step3b-site wide-site step5a-site ;;
    site2) sh $T/b.sh step5b-site successions-site succession-spaces-site plain-site r1-site sync-site invite-site join-site tour loose-site f053-site typed-dates-site room-site start-plan-site ;;
    site11) sh $T/b.sh trycard-site swap-site tasks2-site tick-site harvest-site forecast-site ;;
    site12) sh $T/b.sh year-edge-site bought-site seedcard-site early-young-site tlpick-site e2d-site n1-site polish-site hand-site; WIDTH=1480 sh $T/b.sh messages-site; WIDTH=390 sh $T/b.sh rapid-tick-site bed-add-site; WIDTH=1080 sh $T/b.sh hand-site ;;
    site3) WIDTHS=${WIDTHS:-1280,1707,3440} sh $T/b.sh map-site; sh $T/b.sh map-views-site; sh $T/b.sh things-site; WIDTH=1480 sh $T/b.sh controls-site ;;
    site5) WIDTH=3440 sh $T/b.sh successions-site r1-site loose-site room-site trycard-site swap-site tasks2-site ;;
    site6) sh $T/b.sh bed-season-site bedpanel-site; WIDTH=1707 sh $T/b.sh bedpanel-site; WIDTH=3440 sh $T/b.sh bedpanel-site; sh $T/b.sh look-site; WIDTH=1707 sh $T/b.sh look-site; WIDTH=3440 sh $T/b.sh look-site; WIDTH=1707 sh $T/b.sh today-first-site ;;
    site7) sh $T/b.sh mixed-site; WIDTH=1707 sh $T/b.sh mixed-site; WIDTH=3440 sh $T/b.sh mixed-site things-site ;;
    site8) sh $T/b.sh season-site photo-site; WIDTH=1707 sh $T/b.sh season-site; WIDTH=3440 sh $T/b.sh season-site ;;
    site9) sh $T/b.sh ask-site numbers-site; WIDTH=1707 sh $T/b.sh ask-site; WIDTH=3440 sh $T/b.sh ask-site ;;
    site10) sh $T/b.sh cleanup-site card-site; WIDTH=1707 sh $T/b.sh cleanup-site card-site harvest-site forecast-site; WIDTH=3440 sh $T/b.sh cleanup-site card-site harvest-site forecast-site ;;
    # a pull request's built site, as a smoke set (#264): each of these once, in place of site1 to site12, which main runs in full
    # (.github/workflows/checks.yml, the plan); the checks of the app itself run as on main
    smoke1) sh $T/b.sh carry site tour sync-site join-site card-site ;;
    # and one at the widest screen the planner serves, so a change that hides something there is seen before merge (reviewer on #283)
    smoke2) sh $T/b.sh map-site forecast-site cleanup-site things-site season-site look-site; WIDTH=3440 sh $T/b.sh look-site ;;
    screens) sh $T/b.sh screens ;;   # a picture of each main screen, compared with the build before
    *) echo "unknown part $part" ;;
  esac
done
