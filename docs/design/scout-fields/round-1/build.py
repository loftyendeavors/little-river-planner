"""python3 build.py: puts the page together as one file with its type and photos inside, fields-3-press-it.html. Nothing is asked of the network."""
import re,os,base64,json
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
ph={n:'data:image/webp;base64,'+base64.b64encode(open(f'ph/{n}.webp','rb').read()).decode() for n in('contessa','mocha','darkstar','kardinata','bucanero','goldfever','pinkbutton')}
js='\n'.join(r(f) for f in('kit0.js','kit.js','field.js','page.js')).replace('src="ph/${k}.webp"','alt="" src="${PHX[k]}"')
h=f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Scout in the fields</title><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("field.css")}\n{r("page.css")}</style></head><body><script>const PHX={json.dumps(ph)};\n{js}</script></body></html>'
open('fields-3-press-it.html','w',encoding='utf8').write(h);print(len(h)//1024,'KB; asks the network:',bool(re.search(r'(src|href|url)\s*[=(]\s*["\']?https?:',h)))
