"""python3 build.py: one self-contained page, ../scout-setup-3-press-it.html"""
import re,os,base64,json,glob
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();b=lambda f:'data:image/webp;base64,'+base64.b64encode(open(f,'rb').read()).decode()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../../library/rating-board-1/UI-rating-board-1.html')).group(0)
app=r('app.js');used=sorted(set(re.findall(r":'(\w+)'",re.search(r'const PH=\{(.*?)\}',app).group(1))))
pics={os.path.basename(f)[:-5]:b(f) for f in sorted(glob.glob('ph/*.webp')) if os.path.basename(f)[:-5] in used};assert set(used)==set(pics),set(used)-set(pics)
h=f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Start a farm with Scout</title><style>{face}\n{r("style.css")}</style><body><div id="top"><div class="sg"><button data-d="l">Laptop</button><button data-d="p">Phone</button></div><button id="again">Start again</button></div><div id="fit"></div><input id="file" type="file" accept="image/*" hidden><script>const PIC={json.dumps(pics)},AIR="{b("air.webp")}",SKETCH="{b("sketch.webp")}";\n{r("crops.js")}\n{app}</script></body></html>'
open('../scout-setup-3-press-it.html','w',encoding='utf8').write(h);print(len(h)//1024,'KB')
