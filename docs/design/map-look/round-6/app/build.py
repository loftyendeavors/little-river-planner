"""python3 build.py: puts the drawing, the data, the photos and the movement into ../The Map - press it.html. One file, nothing fetched."""
import os,re,base64,subprocess,json,io
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));S=H+'/../src/';r=lambda p:open(p,encoding='utf8').read()
R=H+'/../../../../../'
face='@font-face{font-family:"IS";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,'+base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()+') format("woff2")}'
KIT=R+'docs/design/all-together/kit/ph/';im={}
for f in sorted(os.listdir(KIT)):
    if f.endswith('.webp'):
        i=Image.open(KIT+f).convert('RGB');i.thumbnail((176,176),Image.LANCZOS);b=io.BytesIO();i.save(b,'WEBP',quality=84,method=6);im[f[:-5]]=base64.b64encode(b.getvalue()).decode()
money=re.search(r'const REV=\{.*?\},USE=\{.*?\};',r(R+'docs/design/library/rating-board-4/round-2/money.js'),re.S).group(0)+'\nObject.assign(USE,{b39:93,b41:93});' # two flower beds that were filled since Dec 21, read live Dec 24
draw='\n'.join([r(S+f) for f in ['look.js','farm.js','rows.js','plan.js']]+[money]+[r(S+f) for f in ['data2.js','year.js','ask.js','gardens.js','ways.js','land.js']]).replace('</','<\\/')
ENG='\n'.join(r(R+'js/'+f+'.js') for f in ['sowing','library','engine','farmdates'])+'\nconst CORE='+r(S+'core.json')+';\n'+r(S+'fit.js');ENG=ENG.replace('</','<\\/')
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>The Map</title><style>{face}
{r(H+"/style.css")}</style></head><body><div id="lap" class="stage"></div><div id="pho" class="stage"></div>
<script id="draw">{draw}</script><script id="paint">{r(H+"/paint.js")}</script>
<script>{ENG}</script>
<script>const IMGS={json.dumps(im)},IMG={{}};
{r(H+"/core.js")}
{r(H+"/ask.js")}
{r(H+"/view.js")}
{r(H+"/desk.js")}
{r(H+"/glow.js")}
{r(H+"/arrange.js")}
{r(H+"/print.js")}
{r(H+"/ui.js")}</script></body></html>'''
open(H+'/../The Map - press it.html','w',encoding='utf8').write(html);open('/tmp/map-film.html','w',encoding='utf8').write(html.replace('const FILM=false','const FILM=true').replace('@media(prefers-reduced-motion:reduce)','@media(max-width:1px)'));print(len(html)//1024,'KB')

if '--rule' in __import__('sys').argv:
    L=json.load(open('/tmp/lay.json'));h=re.sub(r'const LAY=\{.*?\}\};',lambda m:'const LAY='+json.dumps(L['LAY'])+';',html,1,re.S);h=h.replace('W0=974,H0=400',f"W0={L['W']},H0={L['H']}").replace('const PLAIN=0','const PLAIN=1');open('/tmp/map-rule.html','w',encoding='utf8').write(h)
