"""python3 mix/build.py: fresh-2-press-it.html, one self-contained page for laptop and phone."""
import sys,os,json,re;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/..')
import pic
rd=pic.rd;b64=pic.b64;F='../../../../fonts/'
farm=''.join(rd('farm/'+f)+'\n' for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'));keys=set(re.findall(r'"ph":"(\w+)"|ph:\'(\w+)\'',farm));keys={a or b for a,b in keys}
have={os.path.basename(f)[:-5]:f for f in pic.glob.glob(pic.KIT+'*.webp')};use={k for k in have if re.search(rf'["\']{k}["\']',farm)}
PH={k:b64(have[k],'image/webp') for k in sorted(use)};CUT={k:b64(f'pics/{k}.webp','image/webp') for k in('cuke','mellow','contessa','goldstar','chameleon','gatsbi')}
b=rd('b.js');b=b[b.index('const FAMC='):b.index('const row=')]
# the crops' colors: the farm's own five families, full
b=re.sub(r'const FAMC=\{[^}]*\}',"const FAMC=Object.fromEntries(['leaf','straw','clay','plum','rose'].map(f=>[f,LOOK.FAM[f].pick]))",b)
font='@font-face{font-family:BG;font-weight:200 800;font-stretch:75% 100%;src:url('+b64(F+'bricolage-grotesque-latin-standard-normal.woff2','font/woff2')+')}@font-face{font-family:IS;font-weight:400 700;font-stretch:75% 100%;src:url('+b64(F+'instrument-sans-latin-standard-normal.woff2','font/woff2')+')}'
open('fresh-2-press-it.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Little River, the mix</title><style>{font}{rd("mix/mix.css")}</style></head><body><script>const PH={json.dumps(PH)},CUT={json.dumps(CUT)};\n{farm}\n{rd("season.js")}\n{b}\n{rd("mix/mix.js")}</script></body></html>')
print(len(PH),'photos',os.path.getsize('fresh-2-press-it.html')//1024,'KB')
