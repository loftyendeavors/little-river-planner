"""Look B, refined: one lettering on every bar, one set of measurements. Over round 10's page."""
import re,sys
s=open('src10.html').read()
def r(a,b):
    global s
    assert a in s,a[:70]; s=s.replace(a,b,1)
r("let LOOK=3,","let LOOK=1,")
r("${[[3,'A'],[1,'B'],[2,'C']].map(([k,n])=>`<button class=\"tg ${LOOK===k?'on':''}\" data-look=\"${k}\">${n}</button>`).join('')}","")
r("LOOK===2&&!o.multi?0:6,mixed","5,mixed")
# a pill is never narrower than it is tall: short words get their width first, the rest is shared evenly
r("const p=(W-2*IN-ws.reduce((a,b)=>a+b,0))/(2*n);let x=IN;C=[];Q=[];L0=[];ws.forEach(w=>{L0.push(x);Q.push(w+2*p);C.push(x+w/2+p);x+=w+2*p});rail.dataset.pad=p.toFixed(1);",
"""const mn=rail.clientHeight-2*IN+6;let p=0,sh=ws.map(()=>false);for(let t=0;t<n;t++){const fr=ws.filter((_,j)=>!sh[j]);p=(W-2*IN-mn*(n-fr.length)-fr.reduce((a,b)=>a+b,0))/(2*fr.length);const nx=ws.map((w,j)=>sh[j]||w+2*p<mn);if(nx.every((v,j)=>v===sh[j]))break;sh=nx}
    let x=IN;C=[];Q=[];L0=[];ws.forEach((w,j)=>{const q=sh[j]?mn:w+2*p;L0.push(x);Q.push(q);C.push(x+q/2);x+=q});rail.dataset.pad=p.toFixed(1);""")
r('</style>','''/* ==== round 11: one lettering, one set of measurements ==== */
#app{--t:48px;--bs:16px;--bw:@@BW@@}
#app .lb>span,#app .n5 .lb>span,#app .n4 .lb>span,#app .n3 .lb>span,#app .n2 .lb>span,#app .sg .lb>span,#app .lb .tw,#app .n5 .lb .tw{font-size:var(--bs)!important;line-height:20px;font-stretch:var(--bw)!important;font-weight:500;letter-spacing:0;color:#1f362b}
#app .lb>span.big,#app .hn .lb>span,#app .hn .lb .tw,#app .lb>span.mk,#app .sg .lb>span.mk,#app .big .tw{font-weight:600!important;color:var(--ink)}
#app .lb .tw i,#app .hn .lb .tw i{font-size:15px!important;line-height:18px;font-weight:400;font-variant-numeric:tabular-nums;color:#33483d}
@keyframes wipe11{from{clip-path:inset(0 100% 0 0 round 24px)}to{clip-path:inset(0 0 0 0 round 24px)}}#app .rail.none.new{animation-name:wipe11;animation-fill-mode:backwards}
#app .pk i{top:8px;width:18px;height:18px;margin-left:-9px;border-radius:9px}#app .pk svg{width:12px;height:12px}#app .lb>span.mk{padding-top:21px}
#app .rl{margin-top:4px}#app .rail.sg{border-radius:24px!important}
#app .rail{height:64px;border-radius:24px;margin-top:22px;box-shadow:inset 0 0 0 1px #14291f0d!important}#app .rail::before{inset:-12px 0}
#app .hn,#app .pk{top:5px;bottom:5px;border-radius:19px}#app .grab .hn{top:3px;bottom:3px;border-radius:21px}
#app .hn,#app .pk.mk{box-shadow:0 0 0 .5px #14291f14,0 1px 2px #14291f1f,0 3px 8px -2px #14291f33}
#app .ft{margin-top:16px}#app .k,#app .mic{height:64px;border-radius:24px}#app .mic{width:64px}#app .k{box-shadow:0 6px 14px -8px #173a2a8c;font-size:18px;font-weight:600;letter-spacing:0}
#app .rl b{font-weight:600;letter-spacing:-.035em}#app .rl .md{font-size:36px}
#app .tx small{font-size:17px;line-height:22px;font-weight:500;letter-spacing:0;color:#2b4236}#app .tx p{font-size:17px;line-height:22px;font-weight:400;letter-spacing:0;color:#2b4236;margin-top:@@MP@@}
@media(max-width:380px){#app{--bs:15px}#app .lb .tw i{font-size:14px!important}}
@media(max-height:700px){#app{--t:40px}#app .rl{margin-top:0}#app .rail,#app .rail.sg{height:60px;margin-top:14px;border-radius:22px!important}#app .hn,#app .pk{border-radius:17px}#app .pk i{top:6px}#app .k,#app .mic{height:60px;border-radius:22px}#app .ft{margin-top:12px}}
</style>'''.replace('@@BW@@',(sys.argv[1] if len(sys.argv)>1 else '94%')).replace('@@MP@@','8px'))
open('src11.html','w').write(s)
