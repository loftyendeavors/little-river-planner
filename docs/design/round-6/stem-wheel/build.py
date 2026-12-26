"""python3 build.py: stem-press-it.html, one file to press, phone or laptop by the window's width. Made from page.css and wheel.js with ../../parts."""
import base64,json,os
H=os.path.dirname(os.path.abspath(__file__));P=H+'/../../parts/';S=H+'/../../proposals/walk-slide/round-14/stems/';r=lambda f:open(f,encoding='utf8').read()
b=lambda f,m:f'data:{m};base64,'+base64.b64encode(open(f,'rb').read()).decode()
pic={f'{k}{n}':b(f'{S}{k}{n:02d}.webp','image/webp') for k in 'ws' for n in range(6,17)}
h=f'''<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Stem size</title><style>@font-face{{font-family:IS;src:url({b(H+'/../../../../fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')});font-weight:400 700}}{r(P+'parts.css')}{r(H+'/page.css')}
html,body{{height:100%;overflow:hidden;background:var(--sage);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;overscroll-behavior:none}}#app .ph{{--W:100vw!important;--H:100dvh!important}}#app .lap{{--W:max(100vw,1100px)!important;--H:max(100vh,640px)!important}}</style><body><div id="app"></div><script>const PARTS='',SZ={r(S+'sizes.json')},IMG={json.dumps(pic)},PIC=(k,n)=>IMG[k+n];
{r(P+'icons.js')}
{r(P+'parts.js')}
{r(H+'/wheel.js')}
// #done opens it with all three plants read
let WH,was;const put=o=>{{was=innerWidth>700;WH=wheel(document.getElementById('app'),{{big:was,...o}})}};put(location.hash==='#done'?{{pl:2,mm:[13,11,14],x:13,done:1}}:{{x:12}});
addEventListener('resize',()=>{{if(innerWidth>700===was)WH.size();else put({{pl:WH.S.pl,mm:WH.S.mm,done:WH.S.done,x:Math.round(WH.x)}})}});</script></body></html>'''
open(H+'/stem-press-it.html','w',encoding='utf8').write(h);print(len(h)//1024,'KB')
