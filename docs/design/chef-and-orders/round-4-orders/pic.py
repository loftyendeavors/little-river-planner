"""flock /tmp/chrome.lock python3 pic.py cooler|changes|invoices: draws one board as <name>.png and <name>.webp, and names what is cut, spills or is under 13 px, keys under 48 and the letter sizes.
Frame, bar and phone are read from ../round-2, photos from ../../all-together/kit/ph."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();R='../round-2/';n=sys.argv[1]
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css='\n'.join(r(f) for f in [R+'base.css',R+'sys.css',R+'grow.css',R+'r2.css','o4.css']);js='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js'])
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{css}</style><body><script>{{{js}\n(()=>{{{r(R+"r2.js")}\n{r("o4.js")}\n{r(n+".js")}\n}})()}}</script>')
# The money, worked out again apart from the drawing: every line is amount times price, every other sum is one of these.
PR=dict(Lettuce=2.75,Basil=12,Kale=3,Fennel=3.25,Carrots=3.75,Tomatoes=4,Cucumbers=2.25,Peppers=4.75);PR['Cherry tomatoes']=PR['Grape tomatoes']=6
def figures(n,d):
    v=lambda t:float(t.replace('$','').replace(',',''));V=lambda *a:round(sum(PR[k]*q for k,q in a),2);L,T,B,K,F,Ca,Cu,P,Ch,G='Lettuce','Tomatoes','Basil','Kale','Fennel','Carrots','Cucumbers','Peppers','Cherry tomatoes','Grape tomatoes'
    wo,pg,gk=V((L,96),(B,2),(F,16),(Ca,20),(T,40),(Cu,30)),V((L,48),(B,1),(K,10),(Ch,6),(Cu,20)),V((L,20),(K,3),(Ch,2));w7,g7=V((L,48),(T,20),(G,12),(Cu,25)),V((Cu,8),(L,6),(Ch,2));old,new=V((L,24),(Cu,15),(T,20),(P,8),(Ca,6)),V((L,24),(Cu,20),(T,12),(Ca,6),(B,1))
    rows=0
    for r in d['rows']:
        name,q,a=r;name=next(k for k in PR if k.lower()==name.lower());assert abs(PR[name]*float(q)-v(a))<.005,('line',r);rows+=1
    for lines,t in d['sums']:assert abs(sum(map(v,lines))-v(t))<.005,('sum',lines,t)
    wr={L:118,T:46,Cu:40,Ch:8,B:3};paid=[588.25,231,412.5];late=[94.75,138.5]
    ok={'cooler':[V((T,24)),V(*wr.items())]+[V(x) for x in wr.items()],'changes':[wo+pg+gk,w7+old+g7,w7,g7,old,new,wo,round(new-10*PR[Cu],2)],'invoices':[wo,pg,gk,wo+pg,sum(late),sum(late)+wo+pg,sum(paid)]+paid+late}[n]+list(PR.values())+[v(r[2]) for r in d['rows']]
    odd=sorted({m for m in re.findall(r'\$[\d,]+\.\d\d',d['text']) if not any(abs(v(m)-o)<.005 for o in ok)});assert not odd,('no source for',odd)
    print('figures right:',rows,'lines,',len(d['sums']),'totals, sums',[f'{o:,.2f}' for o in ok[:8]])
ROWS='''()=>{const rows=[],sums=[],tx=e=>e.innerText.trim(),M=/\\$[\\d,.]+\\d/;document.querySelectorAll('.kt.r').forEach(e=>{const n=e.querySelector('.n b'),f=e.querySelector('.fd'),b=e.querySelector('b.r9.T3');if(n&&f&&b&&M.test(tx(b)))rows.push([tx(n),tx(f),tx(b)])});document.querySelectorAll('.kv').forEach(e=>{const s=[...e.children].map(tx);if(s.length==4)rows.push([s[0],s[1].split(' ')[0],s[3]]);const m=s.length==2&&s[0].match(/^(\\d+) (?:heads|lb|bunches) (.+)$/);if(m&&M.test(s[1]))rows.push([m[2],m[1],s[1]])});
const near=(p,sel,t)=>{const L=[...p.querySelectorAll(sel)].map(tx).filter(x=>M.test(x)&&x!=t);if(L.length)sums.push([L.map(x=>x.match(M)[0]),t])};document.querySelectorAll('.T1').forEach(t=>{const s=tx(t);if(!/^\\$/.test(s))return;let p=t.parentElement;while(p&&!p.matches('.in,.fr,.crop,.sheet')&&![...p.querySelectorAll('.kv,.kt.r')].some(x=>M.test(tx(x))&&!x.contains(t)))p=p.parentElement;if(!p||p.matches('.in,.fr,.crop,.sheet'))return;near(p,'.kv>b:last-child:not(.T1),.kt.r>b.r9.T3',s)});return{rows,sums,text:document.querySelector('.sheet').innerText}}'''
CHECK='''()=>{const o=[],sz={};document.querySelectorAll('.fr,.ph0,.crop').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;if(z<.99)return;p.querySelectorAll('*').forEach(e=>{if([...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=n+' '+e.textContent.trim().slice(0,40),f=parseFloat(getComputedStyle(e).fontSize);if(!r.width||e.closest('.nbar'))return;if(r.right>P.right-8||r.left<P.left+8)o.push('side '+t);if(r.bottom>P.bottom-2)o.push('below '+t);if(!e.closest('svg')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+t);if(f<13)o.push('small '+t);(sz[f]=sz[f]||new Set).add(n)});
p.querySelectorAll('.w,.pc,.ky,.cellx').forEach(w=>{const W=w.getBoundingClientRect();if(W.bottom>P.bottom-10&&!w.closest('.pk'))o.push('card low '+n+' '+w.textContent.slice(0,30));w.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>W.right+1||r.bottom>W.bottom+1))o.push('out '+n+' '+e.textContent.trim().slice(0,30)+' '+Math.round(r.right-W.right)+','+Math.round(r.bottom-W.bottom))})});
p.querySelectorAll('.ky,.fd,.pk .k,.K').forEach(k=>{if(k.getBoundingClientRect().height<47.5)o.push('key '+k.textContent)});
if(p.matches('.ph0')){const k=p.querySelector('.pk'),L=(k||p.querySelector('.nbar')).getBoundingClientRect().top;p.querySelectorAll('.pc,.gh').forEach(c=>{if(c.closest('.pk')||c.closest('.sheet4'))return;const b=c.getBoundingClientRect().bottom;if(b>L-6)o.push('under keys '+n+' '+Math.round(b-L)+' '+c.textContent.slice(0,20))})}});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});o.push('sizes '+Object.keys(sz).map(k=>k+':'+sz[k].size).join('  '));return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=1.12)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1000)
    for l in await g.evaluate(CHECK):print(l)
    figures(n,await g.evaluate(ROWS))
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
try:asyncio.run(m())
finally:os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=88,method=6)
if os.path.getsize(n+'.png')>2.9e6:i.quantize(256,dither=Image.Dither.NONE).save(n+'.png',optimize=True)
print(i.size,os.path.getsize(n+'.png')//1024,'KB png',os.path.getsize(n+'.webp')//1024,'KB webp')
