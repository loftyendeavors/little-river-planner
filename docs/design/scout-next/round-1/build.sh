set -e
R=/home/claude/little-river-planner; K=/home/claude/work/kit; O=/tmp/sn/app; F=/tmp/lrf-work/scratch/node_modules/@fontsource-variable
rm -rf /tmp/sn; mkdir -p $O/data; node $R/tools/app_folder.cjs $R $O >/dev/null
cp $K/plan.json $K/inventory.json $K/ground.png $O/data/
python3 - <<'P'
import json
i=json.load(open('/home/claude/work/kit/plan-info.json')); i['inventory']='data/inventory.json'; json.dump(i,open('/tmp/sn/app/data/plan-info.json','w'))
P
node $R/tools/build_offline.cjs $O $F /tmp/sn/farm.html "scout next, round 1" | tail -1 | cut -c1-200
python3 - <<'P'
import re
K='/home/claude/work/kit/'; s=open('/tmp/sn/farm.html').read(); css=open(K+'scoutnext.css').read(); js=open(K+'scoutnext.js').read(); ph=open(K+'photos.js').read()
for a,c in (('|| !c || locked) return v;','|| !c || locked || window.SN?.open) return v;'),('|| !c || locked) return 0;','|| !c || locked || window.SN?.open) return 0;')):
    assert s.count(a)==1,a; s=s.replace(a,c)  # the drawing's card is not yet one the map knows
s=re.sub(r'"pictures":\{[^{}]*\}','"pictures":{}',s,count=1); i=s.rindex('</body>'); s=s[:i]+'<style>'+css+'</style><script>'+ph+'</script><script>__SET__</script><script>'+js+'</script>'+s[i:]
mem="<script>/* a drawing: nothing is kept between openings */try{Object.defineProperty(window,'indexedDB',{value:undefined,configurable:true})}catch(e){}for(const k of ['localStorage','sessionStorage'])try{const m=new Map(),s={getItem:x=>m.has(String(x))?m.get(String(x)):null,setItem:(x,v)=>{m.set(String(x),String(v))},removeItem:x=>{m.delete(String(x))},clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}};Object.defineProperty(window,k,{value:s,configurable:true})}catch(e){}</script>"
s=s.replace('<head>','<head>'+mem,1)
open('/tmp/sn/farm.html','w').write(s.replace('__SET__','window.SN_OPEN=true'))
e=re.sub(r'<script>window\.LRF_BUNDLED = .*?;</script>\n','',s,count=1,flags=re.S); assert len(e)<len(s)
open('/tmp/sn/new.html','w').write(e.replace('__SET__',''))
P
ls -la /tmp/sn/*.html
