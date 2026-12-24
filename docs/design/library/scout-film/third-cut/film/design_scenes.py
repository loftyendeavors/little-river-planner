"""The new designs, from the design refresh of Dec 23: filmed from copies. Dollars, restaurants and the drawing's date are changed in the copy only."""
from recorder import *;from times import *
import re,json,base64,subprocess,glob
from playwright.sync_api import sync_playwright
R='/home/claude/live/docs/design/';L=R+'library/';B3='/tmp/w/b3/docs/design/library/rating-board-3/';O='/tmp/film/pages/';os.makedirs(O,exist_ok=True)
rd=lambda p:open(p,encoding='utf8').read()
FACE=re.search(r'@font-face\{font-family:"IS"[^}]*\}',rd(L+'rating-board-1/UI-rating-board-1.html')).group(0)
def page(pw,path,w,h,s,now='2027-07-05T12:30:00Z',phone=True):
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--force-color-profile=srgb','--allow-file-access-from-files'])
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=s,has_touch=phone,is_mobile=phone,timezone_id='America/New_York');p=c.new_page();p.set_default_timeout(6000);p.errs=[];p.on('pageerror',lambda e:p.errs.append(str(e)[:200]))
    p.clock.install(time=now);p.goto('file://'+path);p.wait_for_timeout(700);p.clock.pause_at(p.evaluate('Date.now()')/1000+.5);p.clock.run_for(800);return b,p
def walk2(pw):
    subprocess.run(['python3','/tmp/w/walk12/docs/design/proposals/walk-slide/round-12/build.py',O+'walk.html'],check=True);h=rd(O+'walk.html')
    for a,c in (('Monday, June 28','Monday, July 5'),('June 21: lush','June 28: bullish'),("strip(e,'look',9,{top:8","strip(e,'look',12,{top:8"),('Full size, lush two Mondays running','Full size, still lush'),('val:S.worked,def:p,defKey:\'Next\'','val:S.worked,ask:[\'Did it work?\',\'Today beside last Monday.\']'),('</style>','.try{display:none!important}*{-webkit-tap-highlight-color:transparent!important}</style>')):
        assert a in h,a;h=h.replace(a,c)
    open(O+'walk.html','w').write(h)
    b,p=page(pw,O+'walk.html',390,844,2.5);p.evaluate("()=>{S.look.full=3;S.look.cherry=2;S.mm=[13,14,13];S.done=[0,1,2];to('fresh','')}");p.clock.run_for(600)
    r=Rec('walk2',p,at('m7',.9));r.snap();G=lambda q:p.locator(q).first
    r.press(G('[data-g="0"]'),at('h8',.35));r.to(at('h8',.95))
    r.press(G('[data-p="0"]'),at('h8',1.02));r.to(at('h8',1.72),.7);p.evaluate("S.pest=0;S.much=1;to('where')")
    bd=G('[data-bed="2"]');bb=bd.bounding_box();r.press(bd,at('h8',2.3),dy=bb['height']*.475);r.press(G('[data-n]'),en('h8',.5));r.to(at('m8',1.6))
    # steering
    r.to(at('m9',-.45));p.evaluate("S.look.full=3;to('worked')");r.to(at('m9',4.4));rl=p.locator('.rail').bounding_box()
    r.press(G('.rail'),at('m9',5.2));r.to(at('m10',-.35));p.evaluate("to('move')");r.press(G('[data-n]'),at('h9',.75));r.to(78.6);r.save();b.close()
def anim(pw,name,html,w,h,s,t0,dur,phone=True,**k):
    """a page with draw(t), t from 0"""
    open(O+name+'.html','w').write(html);b,p=page(pw,O+name+'.html',w,h,s,phone=False);r=Rec(name,p,t0);n=round(dur*60)
    if p.errs:print(name,p.errs)
    print(name,p.evaluate('window.BOX?BOX():0'))
    for i in range(n+1):
        r.t=t0+i/60;p.evaluate('t=>draw(t)',i/60);r.snap()
    r.save(**k);b.close()
EASE='const eo=x=>1-Math.pow(1-x,3),eio=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,qq=(t,a,d)=>Math.max(0,Math.min(1,(t-a)/d)),mix=(a,b,x)=>a+(b-a)*x;'
PRE=.3;DUR=SHOT+.7
def tray(pw):
    h=rd(L+'rating-board-3/tray/page.html').replace('FACE',FACE).replace('.webp"',f'.webp"').replace('src="${v[2]}.webp"',f'src="file://{L}rating-board-3/tray/'+'${v[2]}.webp"').replace(',3 varieties',', 3 varieties')
    i=h.index('g.innerHTML=ph(')
    h=h[:i]+f'''{EASE}
document.body.style.cssText='padding:0;width:390px;height:844px;overflow:hidden;background:#e6ece8';
document.body.innerHTML='<div id=a class=p style="position:absolute;inset:0;border-radius:0;box-shadow:none"><div class=h><div><b>Monday, February 1</b><span>6 trays, 11 varieties, 253 seeds</span></div></div><div class=w>'+TR.map(row).join('')+'</div></div><div id=b class=p style="position:absolute;inset:0;border-radius:0;box-shadow:none">'+big(TR[3],3,A)+'</div>';
const b_=document.getElementById('b'),cells=[...b_.querySelectorAll('.t>svg>rect')].slice(1),ls=[...b_.querySelectorAll('.l')],cc=[...b_.querySelectorAll('.t>svg circle,.t>svg path')],on=[...document.querySelectorAll('#a .r')][3];
window.draw=t=>{{const o=eo(qq(t,.62,.34));on.style.background=t>.42?'#dbe5df':'#fff';b_.style.transform=`translateY(${{(1-o)*844}}px)`;cells.forEach((c,i)=>{{const r=Math.floor(i/5),x=eo(qq(t,.85+r*.055+(i%5)*.014,.28));c.style.transformOrigin='center';c.style.transformBox='fill-box';c.style.transform=`scale(${{x}})`}});ls.forEach((l,i)=>l.style.opacity=qq(t,1.0+i*.14,.25));cc.forEach(c=>c.style.opacity=qq(t,1.35,.2))}}</script>'''
    anim(pw,'tray',h,390,844,2.5,M0+SHOT-PRE,DUR)
R3='/tmp/w/r3/docs/design/library/rating-board-3/'
def r3(n,css=''):
    """a round 3 drawing, put together as its own pic.py does, without the board"""
    f=lambda x:next((rd(p) for p in(R3+'round-3/'+x,R3+'improve/'+x) if os.path.exists(p)),'')
    js=f(n+'.js');u=re.match(r'// uses ([\w ]+)',js);us=u[1].split() if u else [];pre=''.join(f(x+'.js').split('/*board*/')[0]+'\n' for x in us)
    old=rd(R3+'redraw/kit.js').replace('src="ph/',f'src="file://{R3}redraw/ph/')
    a,z=(js.split('/*board*/')+[''])[:2]
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{FACE}\n{rd(R3+"redraw/base.css")}\n{f("sys.css")}\n'+''.join(f(x+'.css') for x in us)+f(n+'.css')+f'body{{margin:0;padding:0;overflow:hidden;background:var(--sage);font:400 16px/22px IS;font-variant-numeric:tabular-nums}}{css}</style><body><script>{{{rd(R3+"redraw/data.js")}\n{old}\n{f("kit.js")}\n{pre}{a}\n',z
HIDE="document.querySelectorAll('body *').forEach(e=>{if(!e.children.length&&/\\$/.test(e.textContent)&&e.tagName!='SCRIPT'&&e.tagName!='STYLE')e.style.visibility='hidden'});"
def cal(pw):
    h,_=r3('cal4','.fr3{border-radius:0;box-shadow:none;position:absolute!important;left:0;top:0}')
    h=h.replace('Wicked Oyster, trays of 128','Trays of 128').replace('Pheasant, trays of 128','Trays of 128').replace('Monday, 128s, two kitchens','Monday, trays of 128')+EASE+"""
document.body.innerHTML='<div id=a>'+B()+'</div><div id=c>'+THU+'</div>';const a=document.querySelector('#a .fr3'),c=document.querySelector('#c .fr3'),la=a.querySelector('.ls3'),lc=c.querySelector('.ls3'),rs=[...la.querySelectorAll('.jo')],ring=rs[0].querySelector('.ring'),nm=rs[0].querySelectorAll('p');
const ga=a.querySelector('.gh3>span');ring.style.transition='none';const tk=document.createElement('div');tk.innerHTML=tick(26);const T0=tk.firstElementChild;ring.after(T0);
window.draw=t=>{const k=eo(qq(t,.75,.24));ring.style.display=k>0?'none':'';T0.style.display=k>0?'':'none';T0.style.transform=`scale(${mix(.6,1,k)})`;rs[0].style.opacity=mix(1,.45,k);
 const o=eo(qq(t,1.75,.32));c.style.opacity=t>=1.75?1:0;lc.style.transform=`translateX(${(1-o)*60}px)`;lc.style.opacity=o;c.querySelector('.h3').style.opacity=o};}</script>"""
    anim(pw,'cal',h,390,844,2.5,M0-PRE,DUR)
def count(pw):
    d=R3+'count/';h=rd(d+'words.html').replace('FACE',FACE).replace('<meta charset=utf-8>',f'<meta charset=utf-8><base href="file://{d}">')
    i=h.index("const T=(n,c)=>");h=h[:i]+"""
const S0=ph(1,'','',hd(3)+list(w(crop('Bachelor’s Button')+nxt(row(3,'Pink Button','1 oz, about 5,600',lev(5600)))+row(4,'Red Button','1 oz, about 5,600',lev(5600))+row(5,'White Button','1 oz, about 5,600',lev(5600))))+bar(3,'hear','','Pink Button?',you('Pink Button, a quarter, 2025')));
document.querySelector('.g').innerHTML=S0+P[4]+P[5];"""+EASE+"""
const P_=[...document.querySelectorAll('.g .p')];document.body.style.cssText='margin:0;padding:0;overflow:hidden;background:#e6ece8';document.body.innerHTML='';P_.forEach(x=>{x.style.cssText+=';position:absolute;left:0;top:0;width:390px;height:844px;border-radius:0;box-shadow:none;margin:0';document.body.append(x)});
const wv=[...P_[0].querySelectorAll('.you i')];
window.draw=t=>{P_.forEach((x,i)=>{x.style.opacity=i?eo(qq(t,[0,1.25,2.35][i],.1)):1});wv.forEach((e,i)=>e.style.height=(10+16*Math.abs(Math.sin(t*9+i*1.3)))+'px')}</script>"""
    anim(pw,'count',h,390,844,2.5,M0+2*SHOT-PRE,DUR)
def fore(pw):
    h,z=r3('fc3');k=z.index('const ghostRow=');fn=z[k:z.index("const B=document")]
    h+=EASE+"document.body.innerHTML='<div class=sheet style=\"padding:0;margin:0\"><div id=big>'+page(22,1)+'</div></div>';"+fn+"""
const B=document.querySelector('#big .lp');B.style.borderRadius=0;const R=findR(B,'Radish');R.classList.add('pk3');const G=ghostRow(R,'sunny','Sunflower','153',16,[38,38,38,38]);B.style.position='relative';B.insertAdjacentHTML('beforeend',RAD('left:540px;top:0;width:640px','up'));const P=B.querySelector('.pop3'),b=B.getBoundingClientRect(),r=R.getBoundingClientRect();P.style.top=r.top-b.top-P.offsetHeight-12+'px';try{shade()}catch(e){}
"""+HIDE+"""P.querySelectorAll('.us').forEach(e=>e.style.display='none');window.BOX=()=>[B.offsetWidth,B.offsetHeight,P.offsetTop,P.offsetLeft,P.offsetWidth,P.offsetHeight,R.getBoundingClientRect().top];
document.querySelectorAll('.yr .b').forEach(e=>e.style.color='transparent');B.querySelectorAll('*').forEach(e=>{if([...e.childNodes].some(n=>n.nodeType==3&&/projected revenue/.test(n.data)))e.style.visibility='hidden'});const gc=[...G.querySelectorAll('.gh3')],gh_=G.offsetHeight;
window.draw=t=>{R.classList.toggle('pk3',t>.5);const o=eo(qq(t,.62,.26));P.style.opacity=o;P.style.transform=`translateY(${(1-o)*10}px) scale(${mix(.97,1,o)})`;P.style.transformOrigin='50% 100%';const g=eo(qq(t,1.05,.3));G.style.height=gh_*g+'px';G.style.minHeight=0;G.style.overflow='hidden';G.style.opacity=g;gc.forEach((e,i)=>e.style.opacity=qq(t,1.3+i*.09,.16))};}</script>"""
    anim(pw,'fore',h,1500,1000,1.9,M0+3*SHOT-PRE,DUR)
def crops(pw):
    h,_=r3('po-crops');h+=EASE+"""
document.body.innerHTML='<div id=S style="position:relative">'+LO(0,1)+'</div>';const lp=document.querySelector('.lp');lp.style.borderRadius=0;
const sh=document.querySelector('.sh');sh.style.left='434px';const rows=[...document.querySelectorAll('.tb>.r')];
sh.querySelectorAll('.mut').forEach(e=>{if(/\\$/.test(e.textContent))e.innerHTML='<b style="color:#13241c">170</b> plantings, Apr 1 to Oct 28'});
document.querySelectorAll('.rv,.pc,.prb,.fr1>div:last-child,.hd1 .t small,.th>span:nth-child(2),.th>.s').forEach(e=>e.style.visibility='hidden');sh.querySelectorAll('.k').forEach(e=>{if(/price/.test(e.textContent))e.style.visibility='hidden'});"""+HIDE+"""
const st_=[...sh.querySelectorAll('.st>div')];window.BOX=()=>[lp.offsetWidth,lp.offsetHeight,sh.offsetLeft,sh.offsetTop];
window.draw=t=>{const o=eo(qq(t,.72,.42));if(rows[1])rows[1].style.background=t>.5?'var(--grl)':'';sh.style.transform=`translateX(${(1-o)*1080}px)`;st_.forEach((e,i)=>{e.style.transformOrigin='left';e.style.transform=`scaleX(${eo(qq(t,.95+(i%4)*.09,.35))})`})};}</script>"""
    anim(pw,'crops',h,1500,900,1.9,M0+4*SHOT-PRE,DUR)
def water(pw):
    """Autopilot's card on the Water page (kept Dec 19). The house and pool on its map are left out."""
    sys.path.insert(0,'/tmp/real');from rig import serve
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--force-color-profile=srgb']);p=b.new_page(viewport={'width':1440,'height':940},device_scale_factor=2);p.errs=[]
    p.goto(f'http://127.0.0.1:{serve(R+"water-and-steering")}/Water.dc.html');p.wait_for_timeout(2500)
    print(p.evaluate('''()=>{const s=[...document.querySelectorAll('svg')].find(e=>/^The farm: Friday/.test(e.getAttribute('aria-label')||''));let c=s;while(c.parentElement&&!/Carried over from last week/i.test(c.parentElement.textContent))c=c.parentElement;
      let n=0;for(let e=c.previousElementSibling;e;e=e.previousElementSibling){if(!/^\\s*Water\\s*This week/.test(e.textContent)){e.style.display='none';n++}}
      document.querySelectorAll('*').forEach(e=>{if(!e.children.length&&/^By hand, no valve/.test(e.textContent.trim()))e.style.visibility='hidden'});s.querySelectorAll('text').forEach(e=>{if(/Needs you|At its max:/.test(e.textContent))e.style.visibility='hidden'});scrollTo(0,0);
      const rows=[];for(let i=0;i<11;i++)rows.push([]);
      for(const e of [...s.children]){if(e.tagName=='defs')continue;const q=e.getBBox(),y=q.y+q.height/2,x=q.x+q.width/2,i=Math.round((y-118)/34);if(i<0||i>10||Math.abs(y-118-34*i)>15)continue;
        const track=e.tagName=='rect'&&Math.abs(q.height-8)<.1&&[239,440,121].some(w=>Math.abs(q.width-w)<2);if(e.tagName=='rect'&&q.height<2)continue;if(track)continue;if(x>195&&x<1010&&q.width<700)rows[i].push(['t',e]);else if(x>1150)rows[i].push(['p',e])}
      const NS='http://www.w3.org/2000/svg';window.G_=rows.map((r,i)=>{const cp=document.createElementNS(NS,'clipPath');cp.id='cp'+i;const re=document.createElementNS(NS,'rect');re.setAttribute('x',190);re.setAttribute('y',98+34*i);re.setAttribute('height',40);re.setAttribute('width',0);cp.append(re);s.append(cp);
        const g=document.createElementNS(NS,'g');g.setAttribute('clip-path','url(#cp'+i+')');const h=document.createElementNS(NS,'g');s.append(g,h);r.forEach(([k,e])=>(k=='t'?g:h).append(e));const b=g.getBBox();return {re,h,b}});
      const q=(t,a,d)=>Math.max(0,Math.min(1,(t-a)/d)),eo=x=>1-Math.pow(1-x,3);
      window.draw=t=>G_.forEach((o,i)=>{const x=eo(q(t,.45+i*.06,.55));o.re.setAttribute('x',o.b.x-4);o.re.setAttribute('width',(o.b.width+8)*x);const y=eo(q(t,.95+i*.06,.25));o.h.style.opacity=y;o.h.setAttribute('transform','translate('+(1-y)*14+' 0)')});
      return JSON.stringify([n,rows.map(r=>r.length),s.getBoundingClientRect().toJSON()])}'''))
    r=Rec('water',p,M0+4*SHOT-PRE)
    for i in range(round(DUR*60)+1):r.t=M0+4*SHOT-PRE+i/60;p.evaluate('t=>draw(t)',i/60);r.snap()
    r.save();b.close()
S=dict(water=water,walk2=walk2,tray=tray,cal=cal,count=count,fore=fore,crops=crops)
if __name__=='__main__':
    with sync_playwright() as pw:
        for w in sys.argv[1:]:
            try:S[w](pw)
            except Exception as e:print('FAILED',w,str(e)[:600])
