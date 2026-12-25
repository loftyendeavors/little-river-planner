"""python3 shoot.py start | new | motion | test.
start: the round 17 drawing's second phone (bed 8, south end) as start-phone.png, without its note marks.
new: page.js + page.css into "Which bed - press it.html" (one file, nothing fetched), then laptop.png (1707 x 842), phone.png (390 x 844), both bed 8 south, and phone-2.png (bed 8, no place yet) from it, device scale 2.
motion: motion.webp, six moments of one opening. test: presses it as he would, with a real browser.
The ground, plot, beds, header and keys are the Map's own: ../../map-look/round-7/src and app/style.css, read, never changed: when the Map's colors change, only M below. Run through: flock /tmp/chrome2.lock"""
import sys,re,os,io,asyncio,json,base64
from playwright.async_api import async_playwright
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));H=os.path.abspath(D+'/../..');R=os.path.abspath(H+'/../..');M=H+'/map-look/round-7/';P=H+'/parts/';W=sys.argv[1];r=lambda f:open(f,encoding='utf8').read()
os.makedirs('/tmp/which-bed',exist_ok=True);FILE=D+'/Which bed - press it.html';FONT=R+'/fonts/instrument-sans-latin-standard-normal.woff2'
def build(film=False):
    face='@font-face{font-family:IS;src:url(data:font/woff2;base64,'+base64.b64encode(open(FONT,'rb').read()).decode()+') format("woff2");font-weight:400 700}'
    money=re.search(r'const REV=\{.*?\},USE=\{.*?\};',r(H+'/library/rating-board-4/round-2/money.js'),re.S).group(0)
    draw='\n'.join([r(M+'src/'+f) for f in ('look.js','farm.js','rows.js','plan.js')]+[money+'\nObject.assign(USE,{b39:93,b41:93});']+[r(M+'src/'+f) for f in ('data2.js','year.js','ask.js','gardens.js','ways.js','land.js')])
    icons=re.search(r'const IC2=.*?(?=\nconst pic=)',r(M+'app/ui.js'),re.S).group(0);core=re.search(r'const LEN=.*?(?=\n// a marker that is a window)',r(M+'app/core.js'),re.S).group(0)
    if film:core=core.replace('const FILM=false','const FILM=true')
    ph={}
    for k in 'gatsbi snap quirk dragon tropea shallot aji sunrise honeysnax goldstar evening thrips'.split():
        i=Image.open(H+('/library/rating-board-2/pictures/' if k=='thrips' else '/library/rating-board-3/pictures/' if k in('gatsbi','tropea','shallot','evening') else '/all-together/kit/ph/')+k+'.webp').convert('RGB');i.thumbnail((280,280),Image.LANCZOS);b=io.BytesIO();i.save(b,'WEBP',quality=84,method=6);ph[k]='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
    bar='\n'.join(re.findall(r'^\.(?:bar|nb)\{.*$',r(P+'parts.css'),re.M)).replace('\n.nb{','\n.bar .nb{');pi='const PI=(()=>{'+r(P+'icons.js')+'\nreturn{ico,crest}})();'
    js=f"{draw}\n{core}\n{icons}\n{pi}\nconst PHO={json.dumps(ph)};\n{r(D+'/page.js')}\n(async()=>{{await Promise.all([400,450,600,640,660].map(w=>document.fonts.load(w+' 16px IS')));LOOK.tw.clear();page();window.ok=1}})()".replace('</','<\\/')
    return f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Which bed?</title><style>{face}{r(M+"app/style.css")}{bar}{r(D+"/page.css")}</style></head><body><script>{js}</script></body></html>'
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.fo').forEach(p=>{const P=p.getBoundingClientRect(),id=p.className;p.querySelectorAll('*').forEach(e=>{const q=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34),s=getComputedStyle(e);if(id=='fo'&&e.matches('.k')&&(q.height<47.5||q.width<47.5))o.push('small key '+t+' '+q.width+'x'+q.height);if(!t||e.children.length||!q.width||s.visibility=='hidden'||e.closest('.gdn')&&(q.right<P.left+4||q.left>P.right-4||id=='fo'&&(q.left<P.left||q.right>P.right))||e.closest('.run')&&getComputedStyle(e.closest('.run')).opacity=='0')return;if(parseFloat(s.fontSize)<13)o.push(id+' under 13: '+t);if(q.right>P.right+1||q.left<P.left-1||q.bottom>P.bottom-6)o.push(id+' off the edge: '+t)})});return[...new Set(o)]}'''
FR="""async f=>{const L=[];let l=performance.now(),go=1;(function k(n){L.push(n-l);l=n;go&&requestAnimationFrame(k)})(l);await f();go=0;return L.slice(2)}"""
async def test(b,say):
    ok=lambda n,v:print('ok  ' if v else 'BAD ',n)
    async def openp(w,h,touch=False,rm=False,film=False):
        c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if w>700 else 3,has_touch=touch,is_mobile=touch,reduced_motion='reduce' if rm else 'no-preference');g=await c.new_page();say(g)
        f=FILE
        if film:f='/tmp/which-bed/film.html';open(f,'w',encoding='utf8').write(build(True))
        await g.goto('file://'+f);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(400);return g
    fill=lambda g,s='.fo':g.evaluate(f"[...document.querySelectorAll('{s} .bd')].flatMap((b,i)=>[...b.querySelectorAll('.pt u')].map((u,j)=>getComputedStyle(u).opacity>.99&&b.style.visibility!='hidden'?(i+1)+' '+['north','middle','south'][j]:0)).filter(Boolean).join()")
    title=lambda g,s='.fo':g.evaluate(f"[...document.querySelectorAll('{s} .ans>b>em>.sy:not(.old)')].map(e=>e.textContent).join('')")
    pos=lambda g,n,s='.fo':g.evaluate(f"(()=>{{const e=document.querySelectorAll('{s} .bd')[{n-1}].getBoundingClientRect();return[e.left+e.width/2,e.top,e.height]}})()")
    # phone, as he holds it
    g=await openp(390,844,True);x,y,h=await pos(g,9);await g.touchscreen.tap(x,y+h*.5);await g.wait_for_timeout(700);ok('one press opens the bed, no place: '+await title(g),await title(g)=='Thrips, bed 9' and await fill(g)=='')
    x,y,h=await pos(g,9);await g.touchscreen.tap(x,y+h*.45);await g.wait_for_timeout(500);ok('second press takes the place: '+await title(g)+' | '+await fill(g),await title(g)=='Thrips, bed 9, middle' and await fill(g)=='9 middle')
    await g.touchscreen.tap(x,y+h*.45);await g.wait_for_timeout(500);ok('the same press takes it back: '+await title(g),await title(g)=='Thrips, bed 9' and await fill(g)=='')
    await g.locator('.sy:not(.old) [data-a=add]').tap();await g.wait_for_timeout(700);r=await g.evaluate("[PH.S.F[2].j,document.querySelectorAll('.bd')[8].querySelectorAll('.mk.all').length]");ok(f'added with no place: saved for the bed alone {r}, '+await g.evaluate("document.querySelector('.ans small .sy:not(.old)').textContent"),r==[None,1]);await g.screenshot(path='/tmp/which-bed/alone.png');await g.evaluate('PH.pick(6)');await g.wait_for_timeout(700);await g.screenshot(path='/tmp/which-bed/alone-closed.png');await g.evaluate('PH.pick(8)');await g.wait_for_timeout(700);await g.evaluate("PH.undo();PH.S.F.length==3&&0")
    x,y,h=await pos(g,9);ok(f'bed 9 rests in the middle ({x:.1f} of 195)',abs(x-195)<.6)
    for n in range(1,16):
        await g.evaluate(f'PH.pick({n-1},0)');await g.wait_for_timeout(25)
    await g.wait_for_timeout(1300);ok('15 presses 25 ms apart: '+await title(g),await title(g)=='Thrips, bed 15');ok('one open bed',await g.evaluate("[...document.querySelectorAll('.bd')].filter(e=>parseFloat(e.style.width)>80).length")==1)
    st=await g.evaluate("(()=>{const r=document.querySelector('.str').getBoundingClientRect();return[r.left,r.top,r.width]})()");p=358/15
    await g.touchscreen.tap(st[0]+p*4.5,st[1]+25);await g.wait_for_timeout(700);ok('small garden, 5: '+await title(g),await title(g)=='Thrips, bed 5')
    x,y,h=await pos(g,5);await g.touchscreen.tap(x,y+h*.55);await g.wait_for_timeout(600);ok('then Middle: '+await title(g),await title(g)=='Thrips, bed 5, middle')
    await g.locator('.sy:not(.old) [data-a=add]').tap();await g.wait_for_timeout(700);a=await title(g);await g.screenshot(path='/tmp/which-bed/added.png');n=await g.locator('.mk').count();await g.locator('.sy:not(.old) [data-a=undo]').tap();await g.wait_for_timeout(600);ok(f'add, undo: {a}, {n} marks, then '+await title(g),a=='Thrips added' and n==4 and await g.locator('.mk').count()==3 and await title(g)=='Thrips, bed 5, middle')
    c=await g.context.new_cdp_session(g);T=lambda t,x,y:c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if t=='touchEnd' else [{'x':x,'y':y}]})
    await T('touchStart',st[0]+p*.5,st[1]+25)
    for k in range(1,60):
        await T('touchMove',st[0]+p*(.5+k*.2),st[1]+25);await g.wait_for_timeout(8)
    await T('touchEnd',0,0);await g.wait_for_timeout(700);ok('finger slid along the small garden: '+await title(g),await title(g)=='Thrips, bed 13')
    await T('touchStart',100,400)
    for k in range(1,20):
        await T('touchMove',100+k*10,400);await g.wait_for_timeout(8)
    await T('touchEnd',0,0);await g.wait_for_timeout(900);ok('row pulled: the open bed stays 13',await title(g)=='Thrips, bed 13');await g.screenshot(path='/tmp/which-bed/pulled.png')
    for nm,s in(('phone','PH'),('laptop','LA')):
        q=await openp(2240,900);t=await q.evaluate(f"""async()=>{{const F={FR};return F(async()=>{{const w=n=>new Promise(r=>setTimeout(r,n));for(const[i,j,n]of[[5,1,600],[11,2,600],[2,0,600],[8,1,120],[3,0,90],[10,2,60],[6,1,600]]){{{s}.pick(i,j);await w(n)}}}})}}""");t.sort();print(f'     {nm}, no graphics card: {len(t)} frames, median {t[len(t)//2]:.1f} ms, 95 of 100 under {t[int(len(t)*.95)]:.1f}, longest {t[-1]:.1f}, late (over 25) {sum(v>25 for v in t)}')
        print('     one press worked out in %.2f ms'%await q.evaluate(f"(()=>{{const t=performance.now();for(let i=0;i<400;i++){s}.pick(i%15,1);return(performance.now()-t)/400}})()"));await q.context.close()
    # in the middle of the movement: beds never touch, nothing jumps, the answer never shows old and new words together
    q=await openp(2240,900,film=True);await q.evaluate('step(1000)')
    r=await q.evaluate(r"""()=>{const o=[],seen=s=>[...document.querySelectorAll(s+' .bd')].map(e=>{const m=+/translate3d\(([-\d.]+)/.exec(e.style.transform)[1];return e.style.visibility=='hidden'?null:[m,m+parseFloat(e.style.width)]});for(const[n,g,s,gap]of[['phone',PH,'.fo',9],['laptop',LA,'.lp',31]]){let last=null,v=0,jump=0,gmin=1e9,gmax=0,both=0;for(const[i,j,ms]of[[5,1,500],[12,2,130],[1,0,70],[9,1,40],[14,2,200],[0,0,700]]){g.pick(i,j);for(let t=0;t<ms;t+=8){step(8);const L=seen(s);L.forEach((b,k)=>{if(b&&L[k-1]){const d=b[0]-L[k-1][1];gmin=Math.min(gmin,d);gmax=Math.max(gmax,d)}});const a=L[6]?L[6][0]:null;if(a==null)v=null;else if(last!=null&&v!=null){const w=a-last;jump=Math.max(jump,Math.abs(w-v));v=w}else if(last!=null)v=a-last;last=a;const W=[...document.querySelectorAll(s+' .ans>b>em:last-child>.sy')].map(e=>+getComputedStyle(e).opacity).sort((a,b)=>b-a);both=Math.max(both,W[1]||0)}}o.push(n+': space between beds '+gmin.toFixed(2)+' to '+gmax.toFixed(2)+' (should be '+gap+'), hardest change of speed between two frames '+jump.toFixed(2)+' px, the fainter of two answers at most '+both.toFixed(2))}return o}""")
    for l in r:print('    ',l)
    await q.context.close()
    g=await openp(390,844,True,True);x,y,h=await pos(g,7);await g.touchscreen.tap(x,y+h*.5);await g.wait_for_timeout(250);ok('movement off: '+await title(g),await title(g)=='Thrips, bed 7')
    for w,h in((390,844),(390,664),(360,740),(430,932)):
        g=await openp(w,h,True);await g.screenshot(path=f'/tmp/which-bed/s{w}x{h}.png');print(f'     {w} x {h}: a place is',await g.evaluate("(()=>{const r=document.querySelectorAll('.bd')[7].querySelector('.pt').getBoundingClientRect();return Math.round(r.width)+' x '+Math.round(r.height)})()"));await g.context.close()
    g=await openp(1707,842);x,y,h=await pos(g,4,'.lp');await g.mouse.click(x,y+h*.8);await g.wait_for_timeout(700);ok('laptop, one press: '+await title(g,'.lp'),await title(g,'.lp')=='Thrips, bed 4');x,y,h=await pos(g,4,'.lp');await g.mouse.click(x,y+h*.7);await g.wait_for_timeout(500);ok('laptop: '+await title(g,'.lp'),await title(g,'.lp')=='Thrips, bed 4, south');ok('green: '+await fill(g,'.lp'),await fill(g,'.lp')=='4 south');r=await g.evaluate("(()=>{const a=document.querySelectorAll('.lp .bd')[3].getBoundingClientRect(),b=document.querySelector('.lp .ft').getBoundingClientRect();return[a.left+a.width/2,b.left]})()");ok(f'the answer stands under the bed, or at the edge {r}',abs(r[0]-r[1])<1 or r[1]<=353);await g.locator('.lp .sy:not(.old) [data-a=add]').click();await g.wait_for_timeout(600);await g.screenshot(path='/tmp/which-bed/wide.png');await g.evaluate('LA.pick(0)');await g.wait_for_timeout(700);await g.screenshot(path='/tmp/which-bed/wide1.png');await g.evaluate('LA.pick(14);LA.pick(14,1);LA.add()');await g.wait_for_timeout(700);await g.screenshot(path='/tmp/which-bed/wide15.png')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);say=lambda g:(g.on('pageerror',lambda e:print('ERROR',e)),g.on('console',lambda e:print('log',e.text)))
    if W=='start':
        S=H+'/proposals/walk-slide/round-17-bed-finder/';src=r(S+'bed.js').split('const old=')[0];use='\n'.join(r(S+u) for u in re.findall(r'^//use (\S+)',src,re.M));t='/tmp/which-bed/start.html'
        open(t,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{S}"><style>@font-face{{font-family:IS;src:url(file://{FONT});font-weight:400 700}}{r(P+"parts.css")}{r(S+"bed.css")}body{{margin:0}}</style><body><script>const PARTS="file://{P}";{r(P+"icons.js")}\n{r(P+"parts.js")}\n{{{use}\n{src}\ndocument.body.innerHTML=P2;window.ok=1}}</script>')
        g=await b.new_page(viewport={'width':1200,'height':900},device_scale_factor=2);say(g);await g.goto('file://'+t);await g.wait_for_function('window.ok');await g.wait_for_timeout(600);await g.locator('.ph').first.screenshot(path=D+'/start-phone.png',omit_background=True)
    if W=='new':
        open(FILE,'w',encoding='utf8').write(build());print(os.path.getsize(FILE)//1024,'KB')
        g=await b.new_page(viewport={'width':2240,'height':900},device_scale_factor=2);say(g);await g.goto('file://'+FILE);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(900)
        for l in await g.evaluate(CHECK):print(l)
        await g.locator('.fo').screenshot(path=f'{D}/phone-2.png',omit_background=True)
        await g.evaluate('LA.pick(7,2);PH.pick(7,2)');await g.wait_for_timeout(900)
        for l in await g.evaluate(CHECK):print(l)
        for c,f in (('.lp','laptop'),('.fo','phone')):await g.locator(c).screenshot(path=f'{D}/{f}.png',omit_background=True)
    if W=='try': # python3 shoot.py try a b: two ways of one thing, side by side in /tmp/which-bed/try-*.png
        t='/tmp/which-bed/try.html';open(t,'w',encoding='utf8').write(build())
        for v in sys.argv[2:]:
            g=await b.new_page(viewport={'width':2240,'height':900},device_scale_factor=2);say(g);await g.goto('file://'+t+'#'+v);await g.wait_for_function('window.ok',timeout=30000);await g.evaluate('LA.pick(7,2);PH.pick(7,2)');await g.wait_for_timeout(900)
            for c,f in (('.lp','laptop'),('.fo','phone')):await g.locator(c).screenshot(path=f'/tmp/which-bed/try-{v}-{f}.png')
    if W=='motion':
        t='/tmp/which-bed/film.html';open(t,'w',encoding='utf8').write(build(True));g=await b.new_page(viewport={'width':2240,'height':900},device_scale_factor=2);say(g);await g.goto('file://'+t);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(500);await g.evaluate('step(1000)')
        i=int((sys.argv[2:] or [5])[0]);fr=[];await g.evaluate(f'PH.pick({i})');now=0
        for ms in (0,70,130,190,270,420):
            await g.evaluate(f'{{let n={ms-now};while(n>0){{step(Math.min(10,n));n-=10}}}}');now=ms;fr.append(Image.open(io.BytesIO(await g.locator('.fo').screenshot())).convert('RGB'))
        w,h=fr[0].size;s=Image.new('RGB',(6*w+7*40,h+80),'#fbfcf9')
        for n,f in enumerate(fr):s.paste(f,(40+n*(w+40),40))
        s=s.resize((s.width*5//8,s.height*5//8),Image.LANCZOS);s.save(D+'/motion.webp',quality=88);s.save('/tmp/which-bed/motion.png');print('motion',s.size)
    if W=='test':await test(b,say)
    await b.close()
asyncio.run(m())
