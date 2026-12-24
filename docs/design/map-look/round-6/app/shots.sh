# sh app/shots.sh: every picture app/board.py needs, into /tmp/b
cd "$(dirname "$0")/.." && mkdir -p /tmp/b && node app/rule.cjs >/dev/null && python3 app/build.py --rule
S="1707 898 1.5"; P="390 844 2"
PAGE="file://$(realpath ../round-4/map)/The Map - press it.html" python3 app/shot.py /tmp/b/old.png $S 'LAP.V.setDay(203)||LAP.setAsk("s")' /tmp/b/oldg.png $S 'LAP.V.setDay(203)||LAP.setAsk("s")||garden(1)'
python3 app/shot.py /tmp/b/open.png $S '' /tmp/b/w1.png $S 'LAP.setAsk("s")' /tmp/b/w2.png $S 'LAP.setAsk("s")||ACT.sview("2")||1||1' /tmp/b/w3.png $S 'LAP.setAsk("s")||ACT.sview("3")||1' /tmp/b/w3g.png $S 'LAP.setAsk("s")||garden(1)' /tmp/b/rev.png $S 'LAP.setAsk("r")' /tmp/b/menu.png $S 'LAP.menu(1)' /tmp/b/plant.png $S 'LAP.V.setDay(145)||LAP.crop("Kale")||1' /tmp/b/crates.png $S 'garden(19)' /tmp/b/towers.png $S 'LAP.setAsk("s")||garden(17)'
DAY=2027-06-10 python3 app/shot.py /tmp/b/june.png $S ''
PAGE=file:///tmp/map-rule.html python3 app/shot.py /tmp/b/rule.png $S ''
python3 app/shot.py /tmp/b/p1.png $P '' /tmp/b/p2.png $P 'PHO.garden(1)||PHO.setAsk("s")' /tmp/b/p3.png $P 'PHO.asks()' /tmp/b/p6.png $P 'PHO.find()' /tmp/b/p7.png $P 'PHO.crop("Kale")'
# move.png (a crop in the hand) and the two printed sheets come from app/drag.py and app/paper.py
