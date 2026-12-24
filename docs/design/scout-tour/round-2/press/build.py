"""python3 build.py: puts the lifted pages, the route, the shared parts and app.js in one file, ../tour-3-press-it.html. Nothing is fetched when it runs."""
import json,os,base64
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
d=json.load(open('../../round-1/press/pages.json'));e=json.load(open('pages2.json'));d['pages'].update(e['pages']);d['pics'].update(e['pics']);face=d.pop('face');d.pop('names',None)
kit='../../../library/rating-board-3/redraw/ph/'
PH={n:'data:image/webp;base64,'+base64.b64encode(open(kit+n+'.webp','rb').read()).decode() for n in('amalfi','mellow','deltastar','sparky','renee','dragon','goldstar','donato')}
js=lambda x:json.dumps(x,ensure_ascii=False).replace('</','<\\/')
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Scout shows you around, round 2</title><style>{face}
{r("../guide.css")}
{r("app.css")}</style></head><body class="l"><div id="strip"></div><div id="wrap"><div id="stage"><div id="stat"><span>7:05</span><i></i></div><div id="band"></div><div id="navT"></div><main id="reg"><div id="pg"></div></main><div id="zone"></div><div id="navB"></div><div id="hd"></div><div id="hub"></div><div id="say"></div><div id="toast"></div><div id="ask"></div><div id="ov"><div id="hole"></div><div id="lite2"></div><div id="puls"></div><div id="lite"></div><div id="fin"></div></div><div id="bar" role="region" aria-label="Scout"></div></div></div><div id="live" class="sr" aria-live="polite"></div>
<script>const D={js(d)};const PH={js(PH)};
{r("../route.js")}
{r("../voice.js")}
{r("../guide.js")}
{r("app.js")}</script></body></html>'''
open('../tour-3-press-it.html','w',encoding='utf8').write(html);print(len(html.encode())//1024,'KB')
