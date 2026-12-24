"""python3 pic.py nursery|houses|crops [scale]: draws family-N-<page>.png from <page>.js and says what is cut or too small."""
import sys,os,asyncio,base64,json,glob
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);rd=lambda f:open(f,encoding='utf8').read()
b64=lambda f,m='image/webp':f'data:{m};base64,'+base64.b64encode(open(f,'rb').read()).decode()
N={'nursery':1,'houses':2,'crops':3,'harvest':4,'timeline':5,'orders':6}
def html(p):
    ph={os.path.basename(f)[:-5]:b64(f) for f in glob.glob('../../all-together/kit/ph/*.webp')};cut={os.path.basename(f)[:-5]:b64(f) for f in glob.glob('pics/*.webp')}
    font='@font-face{font-family:BG;font-weight:200 800;font-stretch:75% 100%;src:url('+b64('../../../../fonts/bricolage-grotesque-latin-standard-normal.woff2','font/woff2')+')}'
    farm=rd('farm/farm.js')+rd('farm/ffn.js');js='\n'.join(rd(f) for f in ['farm/geo.js','season.js','lib.js','trays.js','beds.js',p+'.js'])
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{font}{rd("lib.css")}{rd(p+".css") if os.path.exists(p+".css") else ""}</style><body></body><script>const PH={json.dumps(ph)},CUT={json.dumps(cut)};\n{farm}\n</script><script>{js}\n(async()=>{{await Promise.all([300,400,500,640,700,760,800].map(w=>document.fonts.load(w+" 20px BG")));document.body.innerHTML=PAGE();paintAll();await Promise.all([...document.images].map(i=>i.decode().catch(()=>0)));window.done=1}})()</script>'
async def main(p,sc):
    async with async_playwright() as w:
        b=await w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking']);g=await b.new_page(viewport={'width':1803,'height':900},device_scale_factor=sc)
        g.on('console',lambda m:print(m.text));g.on('pageerror',lambda e:print('ERROR',e));open('page.html','w',encoding='utf8').write(html(p));await g.goto('file://'+H+'/page.html');await g.wait_for_function('window.done',timeout=60000);await g.wait_for_timeout(200)
        r=await g.evaluate("""()=>{const o=[],bx=[];document.querySelectorAll('.lap,.ph').forEach(L=>{const R=L.getBoundingClientRect(),z=+getComputedStyle(L).zoom||1,T=[];const w=document.createTreeWalker(L,4);let n;while(n=w.nextNode()){const t=n.textContent.trim();if(!t||n.parentElement.closest('[data-ok]'))continue;const q=document.createRange();q.selectNodeContents(n);const e=n.parentElement,f=parseFloat(getComputedStyle(e).fontSize)/((e.closest('.mini')&&z)||1);if(!q.getClientRects().length)continue;for(const r of q.getClientRects()){if(r.left<R.left-1||r.right>R.right+1||r.top<R.top-1||r.bottom>R.bottom+3)o.push('CUT '+t);T.push([r,t,e])}if(parseFloat(getComputedStyle(e).fontSize)<14)o.push('SMALL '+t)}const sh=L.querySelector('.sh');if(!sh)for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const[a,s,e]=T[i],[c,t,f]=T[j];if(e===f)continue;const ov=Math.min(a.right,c.right)-Math.max(a.left,c.left),oh=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);if(ov>3&&oh>Math.min(a.height,c.height)*.45)o.push('OVER '+s+' / '+t)}});return[...new Set(o)]}""")
        print('\n'.join(r) or 'clean');await g.screenshot(path=f'family-{N[p]}-{p}.png',full_page=True);await b.close()
if __name__=='__main__':asyncio.run(main(sys.argv[1],float(sys.argv[2]) if len(sys.argv)>2 else 1.4))
