const Rp=(k,s)=>`<img class="rp" src="ph/${C[k][1]}.webp" style="width:${s}px;height:${s}px">`;
// stops: x of the stop, garden, scale, name, beds shown
const views=on=>`<div class="vw"><span class="day">Thursday, July 15</span><span style="width:6px"></span><b>Harvest sheet</b><span>Orders</span><span>Inventory<em>2 getting old</em></span><span>Invoices</span><span>Forecast</span><span class="g1"></span><span>14 more crops ready</span><span>Print</span></div>`;
const it=(k,n,w,o={})=>`<div>${o.photo===0?'':Rp(k,o.ph||46)}<div class="amt" style="margin-top:10px;font-size:${o.z||60}px;line-height:${(o.z||60)*.95}px;${o.c?`color:${o.c}`:''}">${n}<i style="font-size:${o.u||19}px">${un(k,n)}</i></div><div class="nm2" style="${o.nz?`font-size:${o.nz}px;line-height:${o.nz+5}px`:''}">${C[k][0]}</div><div class="wh" style="${o.hot?'color:#b8390a;font-weight:640':''}">${w}</div></div>`;
const done=(k,n,w,o={})=>`<div style="opacity:.62"><div class="f" style="gap:8px"><b style="font:680 30px/34px IS;letter-spacing:-.04em">${n}</b>${tick(24)}</div><div class="nm2" style="font-size:17px">${C[k][0]}</div><div class="wh">${w}</div></div>`;
const cvs=[];const gar=(x,g,S,show,op=1)=>{const q=FARM.sheetOf(g),w=q[2]*S+24,h=q[3]*S+24;cvs.push([g,S,show,w,h,q]);return`<canvas data-i="${cvs.length-1}" style="position:absolute;left:${x-w/2}px;top:${388-12+4}px;width:${w}px;height:${h}px;opacity:${op}"></canvas>`};
const ids={t:['t1-1','t1-2','t1-3','t1-4'],p:['b132'],b:['b50','b51'],f:['b14','b15','b16','b17'],a:FARM.BED.filter(b=>b.g==5).map(b=>b.id),c:['b112']};
const dot=(x,n,s=36,c='')=>`<span class="dot" style="left:${x}px;width:${s}px;height:${s}px;${c}">${n}</span>`,GN='background:#1f6b41;color:#fff;box-shadow:0 0 0 3px #fff';
const drawer=`<div class="dw" style="grid-template-columns:150px 1fr 250px 330px;column-gap:32px">${Rp('fen',142)}<div><div style="font:680 40px/44px IS;letter-spacing:-.04em">Fennel</div><div style="font-size:19px;line-height:27px;margin-top:4px">Berry Patch, bed 3. Ready until July 26</div><div style="display:flex;height:34px;margin-top:16px;max-width:460px"><span style="flex:1;background:#dcebe2;border-radius:10px;font:640 16px/34px IS;padding:0 14px">Wicked Oyster 16</span></div></div>
<div style="text-align:center"><div style="height:112px;border-radius:20px;box-shadow:inset 0 0 0 2px #c3cfc8;display:grid;place-items:center"><span class="amt" style="font-size:78px;line-height:78px">16</span></div><div class="mut" style="font-size:16px;margin-top:8px">heads, as asked</div></div>
<div class="cl" style="gap:12px"><span class="k g" style="height:66px;border-radius:18px;font-size:21px;font-weight:660">Picked 16</span><span class="k o" style="height:50px;border-radius:14px;font-size:17px">More to come</span></div></div>`;
const at=(x,b,c='left')=>`<div class="up" style="left:${x}px">${b}</div>`;
const pageA=`<div class="fr" style="width:1707px;height:842px"><div class="wk">
<span class="trk" style="left:0;right:0"></span><span class="trk d" style="left:0;width:610px"></span>
${at(56,done('let',176,'12 over'))}${dot(100,1,30,GN)}${gar(100,17,1.55,ids.t,.6)}<span class="gn" style="left:100px;opacity:.7">Towers</span>
${at(218,done('bas',4,'1 lb over'))}${dot(262,2,30,GN)}${gar(262,10,.98,ids.p,.6)}<span class="gn" style="left:262px;opacity:.7">Pool Garden</span>
${at(388,`<div style="padding-bottom:0"><div class="f" style="gap:8px"><b style="font:680 36px/40px IS;letter-spacing:-.04em">13</b><span style="font-size:17px">of 16</span></div><div class="nm2">Kale</div><div class="wh" style="color:#b8390a;font-weight:660">3 short</div><span class="k" style="margin-top:10px;height:40px">Share 10 and 3</span></div>${it('fen',16,'Wicked Oyster',{z:150,photo:0,nz:32,u:28})}`)}
${dot(610,3,58,'font-size:28px;background:#13241c;color:#fff;box-shadow:0 0 0 5px #fff')}${gar(610,7,2.62,ids.b)}<span class="gn" style="left:610px">Berry Patch</span>
${at(872,it('car',20,'Wicked Oyster'))}${dot(960,4)}${gar(960,1,1.18,ids.f)}<span class="gn" style="left:960px;top:486px">Front Field North 12 to 15</span>
${at(1156,it('tom',40,'Wicked Oyster')+it('che',8,'Pheasant 6, Guest 2'))}${dot(1270,5)}${gar(1270,5,1.55,ids.a)}<span class="gn" style="left:1270px">House A</span>
${at(1496,it('cuc',50,'Wicked O. 30, Pheasant 20'))}${dot(1570,6)}${gar(1570,15,1.55,ids.c)}<span class="gn" style="left:1570px">Cuke Tunnel</span>
</div>${bar2({on:'Harvest'})}${views()}${drawer}</div>`;
const st=(x,n,l,up,g,S,sh,nm,ny)=>at(l,up)+dot(x,n,n==1?46:36,n==1?'background:#13241c;color:#fff;font-size:22px;box-shadow:0 0 0 4px #fff':'')+gar(x,g,S,sh)+`<span class="gn" style="left:${x}px;top:${ny}px">${nm}</span>`;
const pageB=`<div class="fr" style="width:1707px;height:842px"><div class="wk"><span class="trk" style="left:0;right:0"></span>
${st(130,1,56,it('let',164,'All three kitchens',{z:76}),17,1.95,ids.t,'Towers 1 to 4',636)}
${st(420,2,360,it('bas',3,'Wicked O. 2, Pheasant 1'),10,1.5,ids.p,'Pool Garden 12',692)}
${st(700,3,590,it('kal',16,'Pheasant 12, Guest 4')+it('fen',16,'Wicked Oyster'),7,1.62,ids.b,'Berry Patch 2 and 3',524)}
${st(1000,4,930,it('car',20,'Wicked Oyster'),1,1.1,ids.f,'Front Field North 12 to 15',488)}
${st(1290,5,1176,it('tom',40,'Wicked Oyster')+it('che',8,'Pheasant 6, Guest 2'),5,1.95,ids.a,'House A',636)}
${st(1580,6,1500,it('cuc',50,'Wicked O. 30, Pheasant 20'),15,1.95,ids.c,'Cuke Tunnel',636)}
<span class="k g" style="position:absolute;left:50%;transform:translateX(-50%);bottom:26px;height:64px;padding:0 44px;border-radius:20px;font-size:21px">Start at the towers</span></div>${bar2({on:'Harvest'})}${views()}</div>`;
const paint=()=>document.querySelectorAll('canvas').forEach(c=>{const[g,S,show,w,h,q]=cvs[c.dataset.i],d=2,x=c.getContext('2d');c.width=w*d;c.height=h*d;x.scale(d,d);FARM.drawGarden(x,g,{S,ox:q[0]-12/S,oy:q[1]-12/S,D:195,dpr:d,...(g==17?{}:{lit:new Map(),show})})});
