"""python3 build.py: makes "press.html", the page to press, one file with its pictures inside."""
import os,re,base64,asyncio,json,sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from pic import css,js,r
from playwright.async_api import async_playwright
BODY='<div class="try"><b>Try it</b><select name="day" aria-label="Day"><option value="A">April 12</option><option value="J">July 8</option><option value="W">January 11</option></select><select name="farm" aria-label="Farm"><option value="full">Your farm</option><option value="alarm">With an alarm</option><option value="small">A smaller farm</option><option value="empty">A new farm</option></select>DEV</div><div id="app"></div><div id="live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden"></div>'
DEV='<select name="dev" aria-label="Device"><option value="l">Laptop</option><option value="p">Phone</option></select>'
def page(imgs):
    code=js(['app.js'])
    return f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Today, with widgets</title><style>{css()}</style><body class="live">{BODY.replace("DEV",DEV)}<script>window.IMGS={json.dumps(imgs)};if(innerWidth<700)document.querySelector("[name=dev]").remove();</script><script>{{{code}}}</script></body></html>'
async def used():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page();S=set()
        g.on('request',lambda q:S.add(os.path.basename(q.url)[:-5]) if q.url.endswith('.webp') else None)
        open('u-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{css()}</style><body><script>{{{js([])};let h="";for(const D of"AJW"){{for(const id in WG)for(const z of WG[id].z)h+=(face(id,z,D,{{on:[]}})||"");h+=lapToday({{D}})+phToday({{D}})}}document.body.innerHTML=h}}</script>')
        g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('u-f.html'));await g.wait_for_timeout(900);await b.close();os.remove('u-f.html');return S
names=asyncio.run(used())
where={}
for d in('rating-board-2/pictures','rating-board-3/pictures','rating-board-3/redraw/ph'):
    for f in os.listdir('../../library/'+d):
        if f[:-5] in names:where[f[:-5]]=f'../../library/{d}/{f}'
imgs={k:'data:image/webp;base64,'+base64.b64encode(open(v,'rb').read()).decode() for k,v in where.items()}
open('press.html','w',encoding='utf8').write(page(imgs));print(len(imgs),'pictures',os.path.getsize('press.html')//1024,'KB')
