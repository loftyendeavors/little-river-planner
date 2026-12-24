"""python3 pic.py [scale]: draws the board as board.png and board.webp. Names what spills, what is cut, what is under 13 px, keys under 48 and every letter size on the page.
The frame, the calendar bar, the day's list and the figures are read from ../round-1, so they can't drift from the kept Today."""
import sys,os,re,asyncio,importlib.util
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__))
s=importlib.util.spec_from_file_location('p1',H+'/../round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)  # moves to ../round-1
css=p1.css()+open(H+'/today.css',encoding='utf8').read();js=p1.js([])+'\n{'+open(H+'/widgets.js',encoding='utf8').read()+open(H+'/board.js',encoding='utf8').read()+'}'
os.chdir(H);sc=float(sys.argv[1]) if len(sys.argv)>1 else 1
CHECK='''()=>{const o=[],sz={};document.querySelectorAll('.wd,.pn,.sl,.adds,.fr3,.crop,.lap').forEach(w=>{if(w.closest('.half'))return;const P=w.getBoundingClientRect(),id=(w.dataset.id||w.className);if(w.matches('.wd')&&w.scrollHeight>w.clientHeight+1)o.push('TALL '+id+' '+(w.scrollHeight-w.clientHeight));w.querySelectorAll('*').forEach(e=>{if([...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=id+': '+e.textContent.slice(0,40),svg=e.closest('svg');if(!r.width)return;if(r.right>P.right-6||r.left<P.left+6)o.push('SIDE '+t);if(w.matches('.wd')&&r.bottom>P.bottom-8)o.push('LOW '+t);if(!svg&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('CUT '+t);const f=parseFloat(getComputedStyle(e).fontSize);if(f<13)o.push('small '+f+' '+t);(sz[f]=sz[f]||new Set).add(id)});w.querySelectorAll('.ky').forEach(k=>{if(k.getBoundingClientRect().height<47.5)o.push('KEY '+k.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});o.push('sizes '+Object.keys(sz).map(k=>k+':'+sz[k].size).join('  '));return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    f=H+'/f.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="../round-1/"><style>{css}</style><body><script>{{{js}}}</script>')
    await g.goto('file://'+f);await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='board.png');await b.close();os.remove(f)
asyncio.run(m())
i=Image.open('board.png').convert('RGB');i.save('board.webp',quality=86,method=6)
print(i.size,os.path.getsize('board.png')//1024,'KB png',os.path.getsize('board.webp')//1024,'KB webp')
