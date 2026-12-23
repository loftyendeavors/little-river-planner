"""Looks for the bar and the words round it, over round 9's page. #app gets l1, l2 or l3."""
s=open('src.html').read()
def r(a,b):
    global s
    assert a in s,a[:70]; s=s.replace(a,b,1)
r("let at=0,t0=0,opt='A'","let LOOK=3,at=0,t0=0,opt='A'")
r("$('#app').classList.toggle('sun',sun);","$('#app').className='l'+LOOK+(sun?' sun':'');")
r("""<button class="tg ${sun?'on':''}" data-sun>Sun</button>""","""<button class="tg ${sun?'on':''}" data-sun>Sun</button>${[[3,'A'],[1,'B'],[2,'C']].map(([k,n])=>`<button class="tg ${LOOK===k?'on':''}" data-look="${k}">${n}</button>`).join('')}""")
r("$('[data-sun]').onclick","$$('[data-look]').forEach(b=>b.onclick=()=>{LOOK=+b.dataset.look;way='';draw()});$('[data-sun]').onclick")
# the state's own color, mixed as the thumb moves
r("function lay(){W=rail.clientWidth;","""const TT=o.tint||(n===5?TINT.plant:null),rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),tintAt=v=>{if(!TT)return null;const j=clamp(Math.floor(v),0,n-2),q=clamp(v-j,0,1),a=rgb(TT[j]),b=rgb(TT[j+1]);return `rgb(${a.map((c,i)=>Math.round(c+(b[i]-c)*q)).join()})`};
  function lay(){W=rail.clientWidth;""")
r("const IN=10,","const IN=LOOK===2&&!o.multi?0:6,")
r("hn.style.width=w+'px';","hn.style.width=w+'px';if(TT)rail.style.setProperty('--t1',tintAt(clamp(u,0,n-1)));const nr=Math.round(clamp(u,0,n-1)),off=rail.classList.contains('none');if(!o.multi)$$(':scope>.sg_>i',rail).forEach((e,j)=>e.classList.toggle('at',!off&&j===nr));")
r("""A.innerHTML=(o.multi?""","""if(LOOK===2&&!o.multi){let g=$('.sg_',rail);if(!g){g=document.createElement('div');g.className='sg_';rail.prepend(g)}g.innerHTML=o.words.map((_,j)=>`<i style="left:${L0[j]+3}px;width:${Q[j]-6}px;--c:${TT?TT[j]:'#a9c3a4'}"></i>`).join('')}
    A.innerHTML=(o.multi?""")
r("/* one page: a photo","const TINT={plant:['#ecc95c','#cfd36c','#93c56f','#66b070','#4fa074'],heat:['#86c47a','#f2c455','#ea9067'],find:['#86c47a','#bfd06a','#f2c455','#ea9067'],soil:['#d3b384','#b39a72','#86b3cd'],leak:['#86c47a','#ea7f63'],lab:['#f2c455','#86c47a','#f2c455'],much:['#cfd99a','#f2c455','#ea9067']};\n/* one page: a photo")
for a,t in (("page({stage:1,q:'How do the full size","heat"),("page({stage:4,q:'Drier beds.","heat"),("page({stage:1,q:'Squeeze","soil"),("page({stage:2,q:'Leaf mold in","find"),("page({stage:1,q:'Bed 2’s meter","leak"),("page({stage:2,q:'Tissue sample","lab"),("page({stage:2,q:Z[1]+","much")): r(a,a.replace("page({",f"page({{tint:TINT.{t},"))
r('</style>','''/* ---- the words: one loud thing, the rest quiet */
#app .sh{padding-left:14px;padding-right:14px}#app .tx small{font-weight:500;font-size:17px;line-height:22px;color:#33483d}#app{--t:52px}#app .rl b{font-weight:600;letter-spacing:-.04em}#app .rl .md{font-size:38px}#app .tx p{font-weight:400;font-size:17px;color:#33483d;font-stretch:100%;letter-spacing:-.005em}
#app .rail{height:76px;margin-top:20px;border-radius:28px;box-shadow:none}#app .rail::before{content:"";position:absolute;inset:-10px 0}#app .ft{margin-top:14px}#app .k,#app .mic{height:68px;border-radius:26px}#app .mic{width:68px}#app .k{box-shadow:0 10px 22px -12px #173a2a}#app .k.w{box-shadow:inset 0 0 0 1px #14291f24,0 8px 20px -12px #14291f66}
#app .hn,#app .pk{top:6px;bottom:6px;border-radius:22px}#app .grab .hn{top:2px;bottom:2px}#app .lb>span,#app .lb .tw{font-weight:500;letter-spacing:-.01em}#app .lb>span.big,#app .hn .lb>span,#app .hn .lb .tw,#app .lb>span.mk,#app .big .tw{font-weight:650}#app .lb .tw i,#app .hn .lb .tw i{font-weight:450}
#app .pk.mk,#app .hn{box-shadow:0 1px 1px #14291f1f,0 3px 8px -1px #14291f2e,0 10px 22px -8px #14291f52}
/* 1: this morning's, cleaned: a smooth pale scale, a white bubble, no ring */
#app.l1 .rail{box-shadow:inset 0 0 0 1px #14291f0f}
/* 2: no wash. The words stand on the page, each over its own piece of the scale */
#app.l2 .rail:not(.sg){background:none;overflow:visible}#app.l2 .hn{background:none;box-shadow:none}#app.l2 .rail:not(.sg) .lb>span{bottom:30px;color:#33483d}#app.l2 .hn .lb>span{color:var(--ink)}.sg_ i{position:absolute;bottom:8px;height:14px;border-radius:7px;background:var(--c);opacity:.5;transition:height .2s cubic-bezier(.2,.8,.2,1),opacity .2s,bottom .2s,border-radius .2s}.sg_ i.at{height:28px;bottom:1px;border-radius:14px;opacity:1}#app.l2 .grab .hn{top:6px;bottom:6px}
/* 3: sage track, and the bubble carries the state's color */
#app.l3 .rail{background:#dde6db}#app.sun.l3 .rail{background:#d3dfd1}#app.l3 .hn{background:var(--t1,#fff)}#app.l3 .lb>span{color:#2a4034}#app.l3 .hn .lb>span{color:var(--ink)!important}
#app .slots label{border-radius:24px}#app .slots .mid{box-shadow:0 0 0 2px var(--key),0 10px 22px -8px #14291f52}#app .slots small{font-weight:500}
@media(max-height:700px){#app{--t:40px}#app .rail{height:68px;margin-top:12px}#app .k,#app .mic{height:62px}#app .hn,#app .pk{border-radius:20px}}
</style>''')
s=s.replace("#f6ecc0,#e3ecb8 26%,#c5e3b0 50%,#acd6a6 76%,#97cb9d","#f7efcf,#eaf0cb 28%,#d3e8c1 52%,#bcdeb8 76%,#a9d4b0")
open('src10.html','w').write(s)
