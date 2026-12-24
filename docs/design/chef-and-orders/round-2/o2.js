// The day the boards share. Beds and prices are his plan's; kitchens' orders are examples.
WORDS.length=0;WORDS.push('Today','Plan','Nursery','Houses & fields','Harvest','Crops');
const C={let:['Lettuce','salanova',2.75,'heads','head'],bas:['Basil','renee',12,'lb'],kal:['Kale','chameleon',3,'bunches','bunch'],fen:['Fennel','fennel',3.25,'heads','head'],car:['Carrots','goldstar',3.75,'lb'],tom:['Tomatoes','kardinata',3.6,'lb'],che:['Cherry tomatoes','sparky',6,'lb'],cuc:['Cucumbers','deltastar',2.25,'lb'],gra:['Grape tomatoes','deco',6,'lb'],pep:['Peppers','oranos',4.75,'lb']};
const KT=['Wicked Oyster','Pheasant Group','Guest Kitchen'];
// the walk, Thursday July 15: stop, crop, where, for each kitchen
const WK=[[1,'let','Towers 1 to 5',[96,48,20]],[2,'bas','Pool Garden 12',[2,1,0]],[3,'kal','Berry Patch 2',[0,12,4]],[3,'fen','Berry Patch 3',[16,0,0]],[4,'car','Front Field North 12 to 15',[20,0,0]],[5,'tom','House A 2 to 4',[40,0,0]],[5,'che','House A 1',[0,6,2]],[6,'cuc','Cuke Tunnel 1',[30,20,0]]];
const sum=a=>a.reduce((x,y)=>x+y,0),un=(k,n)=>n==1&&C[k][4]||C[k][3],m2=n=>'$'+(Math.round(n*100)/100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g,',');
const am=(k,n,c='n1')=>`<span class="${c}">${n} <i>${un(k,n)}</i></span>`;
const tick=(s=30)=>`<span class="tk" style="width:${s}px;height:${s}px">${ico('tick',s*.6,'#fff',3)}</span>`;
const PH=(k,s)=>pic(C[k][1],s);
const SV=(o={})=>[['Forecast',`<small>$4,578 this week</small>`],['Orders',`<small${o.oh?' class="hot"':''}>${o.or||'3 for today'}</small>`],['Harvest sheet',`<small>${o.hs||'5 of 8 to pick'}</small>`],['Inventory',`<small${o.ih===0?'':' class="hot"'}>${o.iv||'2 getting old'}</small>`],['Invoices',`<small>${o.nv||'nothing to send'}</small>`]];
const strip5=(on,L)=>`<div class="stp" style="grid-template-columns:repeat(${L.length},1fr)">${L.map(p=>`<span class="sk ${p[0]==on?'on':''}">${p[0]}<span class="f">${p[1]}</span></span>`).join('')}</div>`;
const page=(on,h,b,o={})=>frame(1707,o.h||842,`${bar2({on:'Harvest'})}${o.bare?'':strip5(on,SV(o))}<div class="hh"${o.bare?' style="top:76px"':''}>${h}</div>${b}`);
const ho=(k='',o={})=>pho(k,o.keys||'',{on:'Harvest',...o});
const top0=(t,s)=>`<div class="H"><span><b>${t}</b><small>${s}</small></span><span class="scb2">${crest(40)}</span></div>`;
const nav3=(t,s)=>nav2(t,s).replace('<span></span></div>',`<span class="scb2">${crest(38)}</span></div>`);
const PO=(on,a='',b='')=>`<div class="d2" style="margin-bottom:12px"><span class="K ${on?'':'g'}">Pick ${a?`<small>${a}</small>`:''}</span><span class="K ${on?'g':''}">Orders ${b?`<small>${b}</small>`:''}</span></div>`;
const PK=b=>`<div class="pk">${b}</div>`,undo=t=>PK(`<div class="pc f sb" style="padding:8px 8px 8px 16px;gap:12px"><b style="font-size:16px">${t}</b><span class="K o" style="width:116px">Undo</span></div>`);
const G=(...a)=>`<div class="b1" style="gap:42px">${a.join('')}</div>`;
