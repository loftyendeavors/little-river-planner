"""python3 build.py: puts the drawing, the data, the photos and the movement into ../map-r3-4-press-it.html. One file, nothing fetched."""
import os,re,base64,subprocess,json,io
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));S=H+'/../src/';r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../../../library/rating-board-1/UI-rating-board-1.html')).group(0)
KIT='/home/claude/shared/kit/ph/';im={}
for f in sorted(os.listdir(KIT)):
    if f.endswith('.webp'):
        i=Image.open(KIT+f).convert('RGB');i.thumbnail((160,160),Image.LANCZOS);b=io.BytesIO();i.save(b,'WEBP',quality=84,method=6);im[f[:-5]]=base64.b64encode(b.getvalue()).decode()
money=re.search(r'const REV=\{.*?\};',subprocess.run(['git','-C','/home/claude/a-map','show','081aeb4:docs/design/library/rating-board-4/round-2/money.js'],capture_output=True,check=True,text=True).stdout,re.S).group(0)
draw='\n'.join(r(S+f) for f in ['woods.js','land.js','look.js','farm.js','data2.js','gardens.js']).replace('</','<\\/')
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>The Map, round 3</title><style>{face}
{r(H+"/style.css")}</style></head><body><div id="lap" class="stage"></div><div id="pho" class="stage"></div>
<script id="draw">{draw}</script><script id="paint">{r(H+"/paint.js")}</script>
<script>const IMGS={json.dumps(im)},IMG={{}};{money}
{r(H+"/core.js")}
{r(H+"/view.js")}
{r(H+"/desk.js")}
{r(H+"/ui.js")}</script></body></html>'''
open(H+'/../map-r3-4-press-it.html','w',encoding='utf8').write(html);print(len(html)//1024,'KB')
