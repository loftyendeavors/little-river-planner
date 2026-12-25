# sh app/shots.sh: every picture app/board.py needs, into /tmp/b
cd "$(dirname "$0")/.." && mkdir -p /tmp/b && python3 app/build.py
S="1707 898 1.5"
OLD="file://$(realpath ../round-5)/The Map - press it.html"
PAGE="$OLD" python3 app/hand.py /tmp/b/o 1707 898 1.5 shot:farm "js:garden(1)" wait:1600 shot:g "js:ACT.esc()" wait:1200 "js:garden(19)" wait:1600 shot:cr "js:ACT.esc()" wait:1200 "move:BB(BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Mocha')).id)" wait:900 shot:pt
python3 app/hand.py /tmp/b/n 1707 898 1.5 shot:farm "move:BB(BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Mocha')).id)" wait:1200 shot:pt "js:ACT.point(2)" "move:[900,30]" wait:500 "move:BB(BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Mocha')).id)" wait:800 shot:pt2 "js:ACT.point(3)" "move:[900,30]" wait:600 "move:BB(BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Mocha')).id)" wait:1300 shot:pt3 "js:ACT.point(1)" "move:[900,30]" "js:garden(1)" wait:1700 shot:g "move:BB('b11')" wait:300 click wait:1100 shot:pick "js:ACT.esc()" wait:500 "js:ACT.esc()" wait:1200 "js:garden(19)" wait:1500 shot:cr "js:ACT.esc()" wait:1200 "js:LAP.arr()" wait:1200 "move:GG(16)" wait:200 down "move:(()=>{const q=GG(16);return[q[0]-10,q[1]-86]})()" wait:500 shot:arr up
PAGE="$OLD" python3 app/shot.py /tmp/b/o/ph.png 390 844 2 ''
python3 app/shot.py /tmp/b/n/ph.png 390 844 2 ''
