"""python3 try.py name W H 'js': one picture of what the js puts in the page."""
import sys,asyncio,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));rd=lambda f:open(os.path.join(H,f),encoding='utf8').read()
import base64,json,glob
PH='const _I={};await Promise.all(Object.entries('+json.dumps({os.path.basename(f)[:-5]:'file://'+f for f in glob.glob('/home/claude/shared/kit/ph/*.webp')})+').map(async([k,u])=>{const i=new Image();i.src=u;await i.decode();_I[k]=i}));LOOK.setPhoto(k=>_I[k]);'
async def main(name,w,js,dpr=1):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);g=await b.new_page(viewport={'width':w,'height':900},device_scale_factor=dpr)
        g.on('pageerror',lambda e:print('ERR',e));html='<!DOCTYPE html><meta charset=utf-8><style>'+open('/tmp/mapl/face.css').read()+'body{margin:0;background:#fbfbfa;font-family:IS;color:#13241c}</style><body></body><script>'+'\n'.join(rd(f) for f in ['woods.js','land.js','look.js','farm.js','data2.js','gardens.js'])+'\n;(async()=>{await Promise.all([560,620,640,650,660,680].map(w=>document.fonts.load(w+" 14px IS")));'+PH+js+';window.done=1})()</script>'
        open('/tmp/mapl/try.html','w').write(html);await g.goto('file:///tmp/mapl/try.html');await g.wait_for_function('window.done',timeout=60000);await g.screenshot(path=name,full_page=True);t=await g.title()
        if t.startswith('data:image'):open('/tmp/mapl/gd.webp','wb').write(base64.b64decode(t.split(',')[1]))
        await b.close()
asyncio.run(main(sys.argv[1],int(sys.argv[2]),sys.argv[3],float(sys.argv[4]) if len(sys.argv)>4 else 1))
