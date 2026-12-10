#!/bin/sh
# Everything, in parts, so that GitHub can run them side by side and none runs over about 20 minutes there (app3 and site2 were
# cut in two, app5 and site11, when they reached the job's 30):
#   sh tests/run.sh [part …]        parts: node build app1 … app7 new off site1 … site12 screens smoke1 smoke2   (no argument: all but the smoke set, in order)
# Run tests/setup.sh first. Nothing may change the repository or the work folder while a part runs.
# A line is "<name> <passed> of <checks> [failed lines]". tests/verdict.py reads a log of them and says whether all passed.
. "$(dirname "$0")/env.sh"
for part in ${@:-node build app1 app2 app3 app4 app5 app6 app7 new off site1 site2 site3 site4 site5 site6 site7 site8 site9 site10 site11 site12 screens}; do
  echo "== $part"
  case $part in
    node) sh $T/quick.sh ;;
    build) node $REPO/tools/shared.cjs $REPO $FONTS "$(cat $W/old/BASE)" > $W/build.out 2>&1 || echo "build NO RESULT $(tail -2 $W/build.out | cut -c1-300)"; tail -1 $W/build.out | cut -c1-300
      # the site kept in the repository, and js/built.js, are what tools/shared.cjs writes from the code, the build before and this
      # build's own file under tests/builds: a build that left them stale, or edited one by hand, shows here
      if [ -z "$(git -C $REPO status --porcelain -- index.html sw.js manifest.webmanifest css js fonts icons)" ]; then echo '{"passed":1,"of":1,"failed":[]}' | named "the built site"; else echo '{"passed":0,"of":1,"failed":["the built site and js/built.js in the repository are what tools/shared.cjs writes"]}' | named "the built site"; git -C $REPO status --porcelain -- index.html sw.js manifest.webmanifest css js fonts icons | head -5; fi
      sh $T/b.sh offline; (cd $REPO && node tools/sync_client_test.mjs $REPO/js $OLD 2>&1 | named "sync client, built site") ;;
    app1) sh $T/b.sh \
      ahead \
      core \
      sowing \
      trays \
      step1 \
      backup-save \
      folder \
      step2a \
      numbers \
      windows \
      shape \
      equipment \
      water-feed \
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
      tasks2 \
      tick \
      rapid-tick \
      today-first \
      controller \
      ; WIDTH=390 sh $T/b.sh controller
      ;;
    app7) sh $T/b.sh \
      forecast \
      year-edge \
      bought \
      seedcard \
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
    app4) sh $T/b.sh mapgeo; WIDTHS=${WIDTHS:-1280,1480,1707,3440} sh $T/b.sh map; sh $T/b.sh map-views; sh $T/b.sh map-lenses; sh $T/b.sh ground; sh $T/b.sh polish; WIDTH=1480 sh $T/b.sh r1; sh $T/b.sh things controls ;;
    new) sh $T/b.sh sup importer; WIDTH=1480 sh $T/b.sh sup importer; WIDTH=3440 sh $T/b.sh sup importer; sh $T/b.sh sup-site importer-site; WIDTH=1480 sh $T/b.sh sup-site importer-site ;;
    off) sh $T/b.sh offline ahead-off core-off sowing-off trays-off step2a-off f018-off step2b-off map-off ;;
    site1) sh $T/b.sh carry site step3a-site step3b-site wide-site step5a-site ;;
    site2) sh $T/b.sh step5b-site successions-site succession-spaces-site plain-site r1-site sync-site join-site tour loose-site f053-site typed-dates-site room-site start-plan-site ;;
    site11) sh $T/b.sh trycard-site swap-site tasks2-site tick-site harvest-site forecast-site ;;
    site12) sh $T/b.sh year-edge-site bought-site seedcard-site early-young-site tlpick-site e2d-site n1-site polish-site hand-site; WIDTH=1480 sh $T/b.sh messages-site; WIDTH=390 sh $T/b.sh rapid-tick-site bed-add-site; WIDTH=1080 sh $T/b.sh hand-site ;;
    site3) WIDTHS=${WIDTHS:-1280,1480,1707,3440} sh $T/b.sh map-site; sh $T/b.sh map-views-site; sh $T/b.sh things-site; WIDTH=1480 sh $T/b.sh things-site controls-site ;;
    site4) WIDTH=1480 sh $T/b.sh step3a-site step3b-site step5a-site step5b-site r1-site loose-site room-site; WIDTH=1280 sh $T/b.sh trycard-site successions-site ;;
    site5) WIDTH=3440 sh $T/b.sh successions-site r1-site loose-site room-site trycard-site swap-site tasks2-site ;;
    site6) sh $T/b.sh bed-season-site bedpanel-site; WIDTH=1707 sh $T/b.sh bedpanel-site; WIDTH=3440 sh $T/b.sh bedpanel-site; WIDTH=1707 sh $T/b.sh bedpanel; sh $T/b.sh look-site; WIDTH=1707 sh $T/b.sh look-site; WIDTH=3440 sh $T/b.sh look-site; WIDTH=1707 sh $T/b.sh today-first-site ;;
    site7) sh $T/b.sh mixed-site; WIDTH=1707 sh $T/b.sh mixed-site; WIDTH=3440 sh $T/b.sh mixed-site; WIDTH=1707 sh $T/b.sh mixed; WIDTH=3440 sh $T/b.sh mixed; WIDTH=1707 sh $T/b.sh things; WIDTH=3440 sh $T/b.sh things-site ;;
    site8) sh $T/b.sh season-site photo-site; WIDTH=1480 sh $T/b.sh season season-site; WIDTH=1707 sh $T/b.sh season season-site; WIDTH=3440 sh $T/b.sh season season-site ;;
    site9) sh $T/b.sh ask-site; WIDTH=1480 sh $T/b.sh ask ask-site; WIDTH=1707 sh $T/b.sh ask ask-site; WIDTH=3440 sh $T/b.sh ask ask-site; sh $T/b.sh numbers-site ;;
    site10) sh $T/b.sh cleanup-site; WIDTH=1480 sh $T/b.sh cleanup cleanup-site; WIDTH=1707 sh $T/b.sh cleanup cleanup-site; WIDTH=3440 sh $T/b.sh cleanup cleanup-site; sh $T/b.sh card-site; WIDTH=1480 sh $T/b.sh card-site; WIDTH=1707 sh $T/b.sh card; WIDTH=3440 sh $T/b.sh card-site; WIDTH=1707 sh $T/b.sh harvest-site; WIDTH=3440 sh $T/b.sh harvest-site; WIDTH=1707 sh $T/b.sh forecast-site; WIDTH=3440 sh $T/b.sh forecast-site ;;
    # a pull request's built site, as a smoke set (#264): each of these once, in place of site1 to site12, which main runs in full
    # (.github/workflows/checks.yml, the plan); the checks of the app itself run as on main
    smoke1) sh $T/b.sh carry site tour sync-site join-site card-site ;;
    # and one at the widest screen the planner serves, so a change that hides something there is seen before merge (reviewer on #283)
    smoke2) sh $T/b.sh map-site forecast-site cleanup-site things-site season-site look-site; WIDTH=3440 sh $T/b.sh look-site ;;
    screens) sh $T/b.sh screens ;;   # a picture of each main screen, compared with the build before
    *) echo "unknown part $part" ;;
  esac
done
