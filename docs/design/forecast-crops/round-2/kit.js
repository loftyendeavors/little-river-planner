// what both boards of round 2 share
const HP=['Today','Plan','Nursery','Houses &amp; Fields','Harvest','Crops'];
const barN=on=>topbar({w:HP,on});
const TABS=(day,on,right,n='2 getting old')=>`<div class="vw"><span class="day">${day}</span>${['Harvest sheet','Orders','Inventory','Invoices','Forecast'].map(t=>`<span class="${t==on?'on':''}">${t}${t=='Inventory'&&n?` <em>${n}</em>`:''}</span>`).join('')}<span class="g1"></span><span class="f" style="gap:12px">${right}</span></div>`;
const X=(s=11,c='#4a6b5a',w=2.6)=>ico('x',s,c,w);
const pil=(t,o={})=>`<span class="pil" style="${o.st||''}"${o.m||''}>${o.c?`<span class="cw">${crest(o.p?25:18)}</span>`:''}${t}<u><i>${X(o.p?16:11)}</i></u></span>`;
const two9=(b,h,t='')=>`<div class="duo"><div><h3>Before</h3><img class="bfr" src="../round-2/before-${b}.webp"></div><div><h3>Now${t}</h3><div class="half">${h}</div></div></div>`;
const fulls=(a,b,t1='',t2='On the phone')=>`<div class="full"><div><h3>${t1||'Now, at the size of your laptop'}</h3><div class="stage">${a}</div></div><div><h3>${t2}</h3><div class="stage">${b}</div></div></div>`;
let nn=0;const say=(a,c)=>`<div class="say ${c?'c2':''}">${a.map(x=>`<p><i>${++nn}</i><span>${x}</span></p>`).join('')}</div>`;
const FR=b=>`<div class="fr" style="width:1707px;height:842px">${b}</div>`;
const pct=d=>(d>.005?'+':d<-.005?'−':'')+Math.abs(Math.round(d*100))+'%';
const uu=r=>r.u=='each'?'':r.u;
const bandN=(X0,W,n)=>n.map(([a,b])=>`<i class="mb1" style="left:${16+X0+a*W}px;width:${b*W}px"></i>`).join('');
