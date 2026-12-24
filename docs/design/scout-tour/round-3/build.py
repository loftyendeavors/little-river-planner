"""python3 build.py: puts the lines, the pictures and the type in one file, tour-r3-lines.html"""
import os,re,base64,glob,json
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
P={os.path.basename(f)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(f,'rb').read()).decode() for f in sorted(glob.glob('pic/*.webp'))}
open('tour-r3-lines.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Every line, as Scout says it</title><style>{face}\n{r("page.css")}</style></head><body><main></main><div id="bar"><div></div></div><script>const PIC={json.dumps(P)};\n{r("lines.js")}\n{r("page.js")}</script></body></html>')
print(os.path.getsize('tour-r3-lines.html')//1024,'KB',len(P),'pictures')
