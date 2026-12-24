#!/bin/sh
# sh build.sh : today's planner + the card + his plan, as a folder (/tmp/cc/app) and one file
set -e
R=/home/claude/little-river-planner; K=/home/claude/kit; O=/tmp/cc/app
rm -rf /tmp/cc; mkdir -p $O/data; node $R/tools/app_folder.cjs $R $O > /dev/null
cp $K/plan.json $O/data/plan.json; cp /tmp/lrf-work/app/data/packs.json $O/data/ 2>/dev/null || true
[ -f $K/data.sh ] && sh $K/data.sh $O
python3 -I $K/patch.py $O $K
node $R/tools/build_offline.cjs $O /tmp/lrf-work/scratch/node_modules/@fontsource-variable /tmp/cc/Crop-card-round-10.html "crop card round 10" | tail -1 | cut -c1-300
# opens on one card, so there is something to look at at once
python3 -I - <<'P'
p='/tmp/cc/Crop-card-round-10.html'; s=open(p).read()
t="<script>/* preview only: opens on a card */(function w(n){const A=window.LRFApp,q=A&&A.state&&A.state.engine&&A.state.plan.plantings.find(p=>p.id==='p0069');if(q&&document.querySelector('.topbar,.top')){setTimeout(()=>{if(!A.state.sel)A.select({type:'planting',id:q.id})},700);return}if(n<100)setTimeout(()=>w(n+1),100)})(0)</script>"
i=s.rindex('</body>'); open(p,'w').write(s[:i]+t+s[i:])
P
