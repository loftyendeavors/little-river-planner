from playwright.sync_api import sync_playwright
from PIL import Image
import sys
W,H=(int(x) for x in (sys.argv[1] if len(sys.argv)>1 else '390x844').split('x')); T=sys.argv[2] if len(sys.argv)>2 else 'n'; out=f'../shots/{T}{W}{H}-'
# page, state to set, option
P=[('home','',0),('full','S.look.full=3',0),('signs','S.look.full=3;S.signs=["curl","shoot"]',0),('stem','S.look.full=3;S.mm=[12,14,13]',0),('cherry','',0),('mid','',0),('mid2','S.mid=1',0),('soil','S.soil=1',0),('open','S.open=1',0),('fresh','',0),('fresh2','S.found=[0]',0),('pest','S.pest=0',0),('much','S.much=1',0),('where0','S.at=[]',0),('where','S.at=[{b:2,f:.2}]',0),('where2','S.at=[{b:4,f:.8},{b:2,f:.25},{b:2,f:.6}]',0),('done','S.done=[0]',0),('worked','',0),('move','S.look.full=3',0),('week','S.done=[0];S.found=[0];S.spot="Bed 2, 10 ft from the south door"',0),('cuke','S.look.cuke=1',0),('pepper','',0),('leak','S.leak=1',0),('leakat','S.at=[{b:2,f:.62}]',0),('moveB','',0),('lab','S.lab=0',0),('optA','',0),('optB','',1),('fullsun','S.look.full=3',2)]
M={'where0':'where','where2':'where','mid2':'mid','fresh2':'fresh','optA':'full','optB':'full','fullsun':'full'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,has_touch=True,is_mobile=True).new_page()
    pg.on('pageerror',lambda e:print('ERR',e.stack[:400])); pg.goto('file:///home/claude/w/r9/Walk - round 9.html'); pg.wait_for_timeout(1500)
    pg.evaluate("window.SpeechRecognition=undefined"); n=[]
    for k,st,o in P:
        pg.evaluate("([k,st,o])=>{S=NEW();eval(st);opt=o===1?'B':'A';sun=o===2;way='';at=idx(k);draw()}",[M.get(k,k),st,o]); pg.wait_for_timeout(650); pg.screenshot(path=out+k+'.png'); n.append(k)
        ov=pg.evaluate("""()=>{const r=[],W=innerWidth;document.querySelectorAll('.pg small,.pg b,.pg p,.pg .k,.pg .wh,.lb>span,.now,.ev span,.bn').forEach(e=>{const q=e.getBoundingClientRect(),s=getComputedStyle(e);if(!q.width||+s.opacity===0||e.closest('.hn')||e.closest('.reel'))return;const rg=document.createRange();rg.selectNodeContents(e);const t=rg.getBoundingClientRect();if(e.closest('.rl')&&e.closest('.rl').className==='rl'&&+e.style.opacity<.9)return;if(t.left<2||t.right>W-2||t.width>q.width+1)r.push(e.className+':'+e.textContent.trim().slice(0,40)+' '+Math.round(t.left)+'-'+Math.round(t.right))});
          const L=[...document.querySelectorAll('.rail>.lb>span')].map(e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()});for(let i=1;i<L.length;i++)if(L[i].width&&L[i-1].width)r.push('gap '+Math.round(L[i].left-L[i-1].right));return r.filter(x=>!x.startsWith('gap')||+x.slice(4)<5).join(' ; ')}""")
        if ov: print(k,'>>',ov)
c=9; o=Image.new('RGB',(c*(W//2+8),-(-len(n)//c)*(H//2+8)),'#777')
for i,k in enumerate(n): o.paste(Image.open(out+k+'.png').convert('RGB').resize((W//2,H//2),Image.LANCZOS),(i%c*(W//2+8),i//c*(H//2+8)))
o.save(f'/tmp/s{T}{W}.png'); print(o.size)
