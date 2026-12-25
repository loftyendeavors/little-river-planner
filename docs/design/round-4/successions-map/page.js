//use ../../forecast-crops/round-1/data.js
//use figures.js
//use beds.js
// Successions on the Map, polished (December 24, 2026, 9 pm). Seen first: what you pick, week by week. Second: one piece of advice. Everything else waits, one line each, until it is pressed.
// Figures: figures.js (beans), the Timeline's list of what fits North 10, Forecast's weeks. This file only draws.
const Z=1102/1256,pic=(id,s)=>`<img class="ft" src="${PARTS}../photos/${id}.webp" style="width:${s}px;height:${s}px">`,sh=b=>b.replace('Front Field ','').replace('Pool Garden','Pool'),r0=v=>Math.round(v);
const span=(a,b)=>a.split(' ')[0]==b.split(' ')[0]?`${a} to ${b.split(' ')[1]}`:`${a} to ${b}`;
// ---- the garden: the Map's own picture, the beds of this succession laid over it
const over=(g,i,{n,t,c=''})=>{const[x,y,w,h]=BEDAT[g][i-1];return`<i class="bd0 ${c}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><u>${i}</u>${t?`<em>${t}</em>`:''}<b>${n}</b></i>`};
const word=(x,y,w,t)=>`<span class="mw" style="left:${x}px;top:${y}px;width:${w}px">${t}</span>`;
const garden=(g,b)=>`<img src="${g}.png">${b}`,map=(g,b)=>`<div class="mapb"><div style="zoom:${Z}">${garden(g,b)}</div></div>`;
const bedsB=()=>over('north',10,{n:1,t:'Sow Jun 5'})+over('north',11,{n:2,t:'Sow Jun 26'})+word(745,78,150,'Bush beans');
const mapA=()=>map('north-start',over('north',10,{n:ico('plus',24,'#fff',2.6),c:'pk'})),mapB=()=>map('north',bedsB());
const mapC=(m=Q.moved,late)=>map('pool',m.map((s,i)=>over('pool',+s.bed.split(' ')[2],{n:i+1,t:'Sow '+s.sow,c:late===i?'lt':''})).join(''));
// ---- the harvest by week, the point of the page. Dark: the sowings on this page, each with the number it has on its bed. Light: the rest of the plan. Peach: more than wanted. Salmon: none.
// A figure stands only where a week is far off the line; the line itself says 7. base: the rest of the plan; ghost: how it was; no: [week, number, late]; say: [first week, last week, words, small words, color, how high over the line or 'top', beside]
const RAIL=0; // the other way of round 2: the sowings as lengths under the weeks
const harvest=(W,{w=1054,h=246,base,ghost,every=1,cut=14,M=27,say=[],no=[],runs=[],L=64,z=16,f=20,top=z+10,ft=30,ds=28}={})=>{const rail=RAIL&&runs.length?30:0,V=W.slice(0,cut),H=h-ft-rail-top,bw=(w-L)/V.length,B=bw*.76,Y=v=>top+H-v/M*H,F=top+H,X=i=>L+i*bw+(bw-B)/2,last=V.reduce((a,x,i)=>x.v>=1.5?i:a,0),R=Math.min(8,B/4);let s='',l='';
 V.forEach((x,i)=>{const m=x.d.split(' ')[0],b=base?Math.min(base[i].v,x.v):0,g=ghost&&ghost[i].v,gap=x.v<.5&&i<last,hi=x.v>Q.want*2,t=hi?Q.want:x.v,id='h'+(harvest.n=(harvest.n||0)+1),R1=(a,c,q)=>`<rect x="${X(i)}" y="${Y(a)}" width="${B}" height="${Y(c)-Y(a)}" fill="${q}"/>`,q=Math.min(R,F-Y(x.v));
  if(g>x.v+2)s+=`<path d="M${X(i)+.75} ${Y(Math.max(x.v,Q.want))-3}V${Y(g)+R}q0-${R} ${R}-${R}h${B-2*R-1.5}q${R} 0 ${R} ${R}V${Y(Math.max(x.v,Q.want))-3}" fill="none" stroke="${C.mut}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  if(gap)s+=`<rect x="${X(i)}" y="${Y(Q.want)}" width="${B}" height="${F-Y(Q.want)}" rx="${R}" fill="${C.hot1}"/>`;
  else if(x.v<.5)s+=`<rect x="${X(i)}" y="${F-3}" width="${B}" height="3" rx="1.5" fill="${C.trk}"/>`;
  else s+=`<clipPath id="${id}"><path d="M${X(i)} ${F}V${Y(x.v)+q}q0-${q} ${R}-${q}h${B-2*R}q${R} 0 ${R} ${q}V${F}Z"/></clipPath><g clip-path="url(#${id})">${R1(t,0,C.g4)}${b>.5?R1(Math.min(b,t),0,C.g2):''}${hi?R1(x.v,Q.want,C.heat):''}</g>`;
  if(hi&&z)l+=tx(X(i)+B/2,Y(x.v)-7,LB(x.v),{a:'middle',c:C.hotx,b:600,z});
  if(!(every>1&&i%every))s+=tx(L||i?X(i)+B/2:0,h-3,i&&V[i-1].d.split(' ')[0]==m&&every==1?x.d.split(' ')[1]:x.d,{a:L||i?'middle':'start',z:15})});
 s+=`<path d="M${L} ${Y(Q.want)}H${w}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/>`;
 if(L)s+=tx(0,Y(Q.want)+1,`${Q.want} lb`,{c:C.ink,b:600,z:16})+tx(0,Y(Q.want)+18,'wanted',{z:13});
 if(rail){const D=x=>MD[MON.indexOf(x.split(' ')[0])]+ +x.split(' ')[1],d0=D(V[0].d),P=d=>L+(d-d0)/7*bw;runs.forEach(([a,b,n,late],i)=>{const x0=P(D(a))+2,x1=P(D(b)+1)-2;l+=`<rect x="${x0}" y="${F+8}" width="${x1-x0}" height="24" rx="12" fill="${late?C.hot:C.g4}"/>${tx((x0+x1)/2,F+25,n,{a:'middle',c:'#fff',b:600,z:15})}`})}
 else no.forEach(([i,n,late])=>{const cx=X(i)+B/2,cy=F-ds/2-6;l+=`<circle cx="${cx}" cy="${cy}" r="${ds/2}" fill="#fff"/>${tx(cx,cy+5.5,n,{a:'middle',c:late?C.hot:C.g4,b:600,z:z||13})}`});
 say.forEach(([a,b,t,u,c,y,side])=>{const x0=X(a),x1=X(b)+B,m=side?x0:(x0+x1)/2,o={a:side?'start':'middle'},yy=y=='top'?top+18:Y(Q.want)-y;l+=tx(m,yy,t,{...o,c,b:600,z:f})+(u?tx(m,yy+22,u,{...o,z:15}):'')});
 return svg(w,h,s+l)};
const LB=v=>v<.5?'0':r0(v);
// the head of the harvest: the answer in large letters, one line beside it
const gives=(big,sub,ch)=>`<article class="cd gv"><div class="gh1"><p class="hl">${big}</p><p class="sb1">${sub}</p></div>${ch}</article>`;
// ---- the panel: the crop, four answers he can press, the sowings, one key. What is pressed opens in its place
const FOLD=0; // the other way of round 1: the four answers behind one key
const vpic=(p,s)=>photo(p,s); // a variety that is named shows its own photo
const cell=(l,v,on)=>`<div class="cl ${on?'on':''}"><small>${l}</small><b>${v}</b></div>`;
const CL=[['type','Type','A weekly amount'],['rep','Repeats','7 lb a week'],['when','When to pick','Aug 1 to Sep 4'],['where','Where','Front Field North']];
const cropL=(up,o={})=>`<div class="hdl">${vpic('dragon',48)}<p><b>Bush beans</b><small>Dragon’s Tongue</small></p>${ico(up?'u':'d',20,C.mut,2)}</div>`;
// on: the answer that is open; b: its controls, set right under the row it stands in
const answers=(on,b='')=>{const row=i=>`<div class="cls">${[CL[i],CL[i+1]].map(c=>cell(c[1],c[2],c[0]==on)).join('')}</div>`,bx=`<div class="op">${b}</div>`,q=CL.findIndex(c=>c[0]==on);return cropL(on=='crop')+(on=='crop'?bx:'')+row(0)+(q==0||q==1?bx:'')+row(2)+(q>1?bx:'')};
const folded=()=>`<div class="hdl">${vpic('dragon',48)}<p><b>Bush beans</b><small>7 lb a week, Aug 1 to Sep 4</small></p>${k('Change')}</div>`;
const KP={week:[[0,0],[1,9],[2,18]],days:[[0,0],[1,5],[2,10]],back:[[0,0],[0,18],[1,3],[1,21]]};
const kpic=(q,z=1)=>{const w=32*z,rh=6*z,g=4*z,id='k'+(kpic.n=(kpic.n||0)+1);return svg(w,3*rh+2*g,[0,1,2].map(r=>q=='back'&&r==2?'':`<rect y="${r*(rh+g)}" width="${w}" height="${rh}" rx="${rh/2}" fill="#fff"/>`).join('')+KP[q].map(([r,x],i)=>`<clipPath id="${id}${i}"><rect x="${x*z}" y="${r*(rh+g)}" width="${Math.min(w-x*z,16*z)}" height="${rh}" rx="${rh/2}"/></clipPath><g clip-path="url(#${id}${i})"><rect x="${x*z}" y="${r*(rh+g)}" width="${9*z}" height="${rh}" fill="${C.g2}"/><rect x="${(x+9)*z}" y="${r*(rh+g)}" width="${7*z}" height="${rh}" fill="${C.g4}"/></g>`).join(''))};
const auto=`<div class="au">${star(24)}<p><b>Autopilot</b> watches, asks first</p>${sw(1)}</div>`;
const hd1=(t,s,p,key='')=>`<div class="hdl ph1x">${p}<p><b>${t}</b><small>${s}</small></p>${key}${kx()}</div>`;
const pl=(s,o={})=>`<div class="pl ${o.c||''}"><span class="no">${o.n||s.n}</span><p><b>${sh(s.bed)}</b><small>${o.sub||`pick ${span(s.h,s.e)}`}</small></p><p class="r"><b>${o.r||`Sow ${s.sow}`}</b>${o.rs?`<small>${o.rs}</small>`:''}</p>${o.x===0?'':ico('d',20,C.mut,2)}</div>`;
// a card is as tall as what it holds; the keys follow the words
const panel=(b,foot='')=>`<article class="cd pn">${b}${foot?`<div class="pf">${foot}</div>`:''}</article>`;
// one adviser, one line, over the panel: he hears it before he sets anything
const tip=(t,s)=>`<article class="cd tip">${crest(48)}<p><b>${t}</b><small>${s}</small></p>${ico('r',24,C.g4,2.4)}</article>`;
const page=(l,g,r)=>lap('Plan',head('Plan',{tabs:['Map','Timeline'],on:0,keys:k('Successions in the plan','w')}),`<div class="lft">${l}${g}</div><div class="rgt">${r}</div>`);
// ---- 1. An open bed is pressed: where he runs short, and what fits the bed
const FCR=n=>FC.find(r=>r.n==n),A0=8,WK2=26,SW=852,NO=()=>.01; // a week with 1 lb is short, not none
const season=(n,id,on)=>{const r=FCR(n),a=r.k.findIndex(v=>v>=NO(n)),e=r.k.length-1-[...r.k].reverse().findIndex(v=>v>=NO(n)),c=SW/WK2,M=Math.max(...r.k),hh=40;let s='';for(let i=0;i<WK2;i++){const v=r.k[i+A0]>=NO(n)?r.k[i+A0]:0;if(v)s+=`<rect x="${i*c+1.5}" width="${c-3}" height="${hh}" rx="6" fill="${v/M>.6?C.g3:C.g2}"/>`}let i=a;while(i<=e){if(r.k[i]>=NO(n)){i++;continue}let j=i;while(!(r.k[j]>=NO(n)))j++;if(j-i>2){const x=(i-A0)*c,W=(j-i)*c;s+=`<rect x="${x+2.5}" y="1" width="${W-5}" height="${hh-2}" rx="7" fill="${C.hot1}"/>${tx(x+W/2,26,`None for ${j-i} weeks`.slice(j-i<4?9:0),{a:'middle',c:C.hotx,b:600,z:15})}`}i=j}return`<div class="sn ${on?'on':''}">${pic(id,48)}<b>${n=='Bush bean'?'Bush beans':n}</b>${svg(SW,hh,s)}</div>`};
const mons=()=>{const c=SW/WK2,o=[['June',0],['July',3.5],['August',8],['September',12.4],['October',16.7],['November',21.1]];return`<div class="sn mo"><b>You run short of</b>${svg(SW,20,o.map(([t,x])=>tx(x*c+2,16,t,{c:C.mut,z:15})).join(''))}</div>`};
const shortC=`<article class="cd gv col">${mons()}${season('Bush bean','bush_beans',1)}${season('Kale','kale')}${season('Carrots','carrots')}</article>`;
const fit=(id,n,u,v,note,on)=>`<div class="ft1 ${on?'on':''}">${pic(id,48)}<p><b>${n}</b><small class="${note?'ho':''}">${note||u}</small></p><p class="r"><b>${usd(v)}</b>${note?`<small>${u}</small>`:''}</p></div>`;
const S1=page(mapA(),shortC,tip('Kale earns more here, if it sells','$864, and beans $108')+panel(hd1('North 10','open all season, 20 ft','<i class="bdi"></i>')+`<h4>Fills weeks you run short</h4>${fit('bush_beans','Bush beans','22 lb',108,'none Aug 2 to 29',1)}${fit('kale','Kale','288 bunches',864,'none Aug 9 to 29')}<h4>Earns most here</h4>${fit('bachelor_s_buttons','Bachelor’s buttons','680 stems',1360)}${fit('strawflowers','Strawflowers','480 stems',960)}`,k('All 18 that fit','')+k('Plan bush beans','go')));
// ---- 2. What it gives
const run=a=>a.map((s,i)=>[s.h,s.e,s.n]),GO=(n,o={})=>[3,6,`${n} empty weeks filled`,'',C.g4,18],MUCH=[11,13,'Too much','3 Pool beds, all sown July 12',C.hotx,'top',1];
const chB=()=>harvest(Q.withAdd,{base:Q.now,no:[[4,1],[7,2]],runs:run(Q.add),say:[GO(4),MUCH]});
const gB=gives(`${r0(Q.addlb)} lb <span>${usd(r0(Q.addlb*Q.price))}</span>`,'more beans, picked Aug 1 to Sep 11',chB());
const tipB=tip('You don’t need more beds','Move 3 Pool sowings: fullest week 8 lb, not 27'),plsB=`<div class="pls">${Q.add.map(s=>pl(s)).join('')}</div>`,foot2=k('See on Timeline','')+k('Add 2 plantings','go');
const S2=page(mapB(),gB,tipB+panel((FOLD?folded():answers())+plsB+auto,foot2));
// ---- 3. Scout's way
const own4w=Q.now.map((x,i)=>({d:x.d,v:i<3?x.v:0})); // North 4, sown already: the first three weeks
const S3=page(mapC(),gives('6 to 8 lb a week',`Jul 11 to Oct 4, the same ${r0(Q.movelb)} lb, no new beds`,harvest(Q.withMove,{base:own4w,ghost:Q.now,no:[[4,1],[7,2],[10,3]],runs:run(Q.moved),say:[GO(4),[11,13,'Was 22 lb','in one week',C.mut,'top',1]]})),panel(hd1('Move 3 sowings','Pool Garden, bush beans',crest(48))+`<div class="pls">${Q.moved.map(s=>pl(s,{rs:`was ${s.was}`,x:0})).join('')}</div>`+auto,k('Back to mine','')+k('Move all 3','go')));
// ---- 4. In the season: it keeps watch
const own4=Q.own.find(s=>s.bed=='Front Field North 4');
const kept=[pl(own4,{n:ico('tick',18,'#fff',3),r:'Sown May 15',x:0,c:'dn'}),pl(Q.slid[0],{n:1,c:'late',sub:'was due June 7',r:'Sow today',rs:`pick ${span(Q.slid[0].h,Q.slid[0].e)}`,x:0}),pl(Q.slid[1],{n:2,sub:`pick ${span(Q.slid[1].h,Q.slid[1].e)}`,rs:'was Jun 28',x:0}),pl(Q.slid[2],{n:3,sub:`pick ${span(Q.slid[2].h,Q.slid[2].e)}`,rs:'was Jul 19',x:0})];
// first what is due today, with its key; then what Autopilot asks, with its two
const slide2=`<div class="asks">${star(28)}<p><b>Slide the next two a week</b><small>fullest week 8 lb, not 14</small></p></div>`;
const season4=()=>panel(hd1('Bush beans','7 lb a week',pic('bush_beans',48),k('Change'))+`<div class="pls">${kept[0]}${kept[1]}</div><div class="pf in">${k('Pool 5 is sown','go')}</div>${slide2}<div class="pls">${kept[2]}${kept[3]}</div>`,k('Leave it','')+k('Approve','o1'));
const chE=o=>harvest(Q.slide,{base:own4w,ghost:Q.late,M:15.5,no:[[5,1,1],[8,2],[11,3]],runs:run(Q.slid).map((x,i)=>i?x:[...x,1]),...o});
const S4=page(mapC(Q.slid,0),gives('6 to 8 lb a week','if the next two slide a week',chE({say:[[3,3,'None, Pool 5 is late','',C.hotx,18],[7,9,'14 lb if they stay','two beds at once',C.mut,'top',1]]})),season4());
// ---- 5. One line open: its controls stand inside it, the other lines stay shut, the harvest stays in sight
const rw=(l,v)=>`<div class="rw"><span>${l}</span>${v}</div>`;
const holdBar=w=>{const T=Q.add[0].hold,S=T[0]+T[1]+T[2];let x=0;return svg(w,32,[[T[0],C.g2,'growing'],[T[1],C.g4,'picking'],[T[2],C.och1,'']].map(([d,c,t],i)=>{const W=d/S*w,o=`<rect x="${x}" width="${W-2}" height="32" rx="6" fill="${c}"/>${tx(x+W/2-1,21,i==2?d:`${d} ${t}`,{a:'middle',c:i==1?'#fff':C.ink,b:600,z:i==1&&w<400?13:15})}`;x+=W;return o}).join(''))};
const whenB=w=>`<div class="opb">${rw('Dates are for',seg(['Picking','Planting'],0))}${rw('First',step('Aug 1'))}${rw('Last',step('Sep 4'))}<div class="hb"><p class="f sb"><b>Holds a bed 85 days</b><span class="mu">7 to clear</span></p>${holdBar(w)}<p class="nt">Last full sowing before frost: ${Q.lastSow}</p></div></div>`;
const S5=page(mapB(),gB,panel(answers('when',whenB(473)),foot2));
// ---- phone
const phd=(s,b='')=>`<div class="hd">${k('','sq w','l')}${pic('bush_beans',44)}<h1>Bush beans<small>${s}</small></h1>${b}</div>`,PZ=.82;
const tipP=`<article class="cd tip">${crest(40)}<p><b>You don’t need more beds</b><small>Move 3 Pool sowings: 8 lb, not 27</small></p>${ico('r',24,C.g4,2.4)}</article>`;
const P1=phone('Map',phd('7 lb a week',k('Change','w')),`${tipP}<article class="cd pg1"><p class="hl">${r0(Q.addlb)} lb <span>${usd(r0(Q.addlb*Q.price))}</span></p><p class="mu">more beans, picked Aug 1 to Sep 11</p>${harvest(Q.withAdd,{base:Q.now,w:334,h:138,every:3,cut:12,L:0,z:15,f:15,ds:20,no:[[4,1],[7,2]],say:[[3,6,'4 empty weeks filled','',C.g4,12]]})}</article><article class="cd pg1 pm"><div class="pmb"><div style="zoom:${PZ};margin-left:-597px;margin-top:-126px">${garden('north',bedsB())}</div></div>${Q.add.map(s=>pl(s)).join('')}</article><div class="kr">${k('Add 2 plantings','go')}</div>`);
const P2=phone('Map',phd('Monday, June 14'),`<article class="cd pg1">${chE({w:334,h:150,every:3,L:0,z:15,f:15,ds:20,say:[[3,3,'None','',C.hotx,12],[7,9,'14 lb if they stay','',C.mut,'top',1]]})}</article><article class="cd pg1">${kept[1]}<div class="kr">${k('Pool 5 is sown','go')}</div></article><article class="cd pg1">${slide2}${kept[2]}${kept[3]}<div class="kr">${k('Leave it')}${k('Approve','o1')}</div></article>`);
const P3=phone('Map',`<div class="hd">${k('','sq w','l')}<h1>${r0(Q.addlb)} lb<small>Aug 1 to Sep 11</small></h1>${harvest(Q.withAdd,{base:Q.now,w:164,h:50,every:99,cut:12,L:0,top:2,ft:4,z:0}).replace(/<text.*?<\/text>/g,'').replace('width="164"','class="mini" width="164"')}</div>`,`<article class="cd pg1 lns">${answers('when',whenB(318))}</article><div class="kr">${k('Done','go')}</div>`);
document.body.innerHTML=`<div class="sheet">${S1}${S2}${S3}${S4}${S5}<div class="across">${P1}${P2}${P3}</div></div>`;
