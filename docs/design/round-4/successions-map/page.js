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
const bedsB=()=>over('north',10,{n:1,t:'Sow Jun 5'})+over('north',11,{n:2,t:'Sow Jun 26'})+word(745,78,150,'Bush bean');
const mapA=()=>map('north-start',over('north',10,{n:ico('plus',24,'#fff',2.6),c:'pk'})),mapB=()=>map('north',bedsB());
const mapC=(m=Q.moved,late)=>map('pool',m.map((s,i)=>over('pool',+s.bed.split(' ')[2],{n:i+1,t:'Sow '+s.sow,c:late===i?'lt':''})).join(''));
// ---- the harvest by week, the point of the page. base: what the plan already gives; ghost: how it was; say: words set in the open places, [first week, last week, words, small words, color]
// Orange means one thing: not what you want. Above the line it is too much; an orange slot is a week with none.
const harvest=(W,{w=1062,h=250,base,ghost,every=1,cut=14,M=27,say=[],L=64,z=16,f=20,top=z+8,ft=26}={})=>{const V=W.slice(0,cut),H=h-ft-top,bw=(w-L)/V.length,B=bw*.74,Y=v=>top+H-v/M*H,F=top+H,X=i=>L+i*bw+(bw-B)/2,last=V.reduce((a,x,i)=>x.v>=1.5?i:a,0),R=Math.min(8,B/4);let s='',l='';
 V.forEach((x,i)=>{const m=x.d.split(' ')[0],b=base?Math.min(base[i].v,x.v):0,g=ghost&&ghost[i].v,gap=x.v<.5&&i<last,hi=x.v>Q.want*2,t=hi?Q.want:x.v,id='h'+(harvest.n=(harvest.n||0)+1),R1=(a,c,q)=>`<rect x="${X(i)}" y="${Y(a)}" width="${B}" height="${Y(c)-Y(a)}" fill="${q}"/>`;
  if(g>x.v+2)s+=`<path d="M${X(i)+.75} ${Y(x.v)-4}V${Y(g)+R}q0-${R} ${R}-${R}h${B-2*R-1.5}q${R} 0 ${R} ${R}V${Y(x.v)-4}" fill="none" stroke="${C.mut}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  if(gap)s+=`<rect x="${X(i)+1}" y="${Y(Q.want)}" width="${B-2}" height="${F-Y(Q.want)}" rx="${R}" fill="${C.hot1}" stroke="${C.hot}" stroke-width="2"/>`;
  else if(x.v<.5)s+=`<rect x="${X(i)}" y="${F-3}" width="${B}" height="3" rx="1.5" fill="${C.trk}"/>`;
  else s+=`<clipPath id="${id}"><path d="M${X(i)} ${F}V${Y(x.v)+Math.min(R,F-Y(x.v))}q0-${Math.min(R,F-Y(x.v))} ${R}-${Math.min(R,F-Y(x.v))}h${B-2*R}q${R} 0 ${R} ${Math.min(R,F-Y(x.v))}V${F}Z"/></clipPath><g clip-path="url(#${id})">${R1(t,0,C.g4)}${b>.5?R1(Math.min(b,t),0,C.g2):''}${hi?R1(x.v,Q.want,C.heat2):''}</g>`;
  const near=x.v>Q.want*.7&&x.v<=Q.want+.4;l+=tx(X(i)+B/2,gap?(F+Y(Q.want))/2+6:x.v<.5?F-9:Math.min(Y(x.v),near?Y(Q.want):999)-7,LB(x.v),{a:'middle',c:gap||hi?C.hotx:x.v<1.5?C.mut:C.ink,b:x.v<1.5&&!gap?400:600,z});
  if(!(every>1&&i%every))s+=tx(L||i?X(i)+B/2:0,h-3,i&&V[i-1].d.split(' ')[0]==m&&every==1?x.d.split(' ')[1]:x.d,{a:L||i?'middle':'start',z:15})});
 s+=`<path d="M${L} ${Y(Q.want)}H${w}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/>`;
 if(L)s+=tx(0,Y(Q.want)+1,`${Q.want} lb`,{c:C.ink,b:600,z:16})+tx(0,Y(Q.want)+18,'wanted',{z:13});
 say.forEach(([a,b,t,u,c,y,side])=>{const x0=X(a),x1=X(b)+B,m=side?x0:(x0+x1)/2,o={a:side?'start':'middle'};if(!side&&b>a)l+=`<path d="M${x0+2} ${y+20}v-4q0-4 4-4H${x1-6}q4 0 4 4v4" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;l+=tx(m,y,t,{...o,c,b:600,z:f})+(u?tx(m,y+22,u,{...o,z:15}):'')});
 return svg(w,h,s+l)};
const LB=v=>v<.5?'0':r0(v);
const key=a=>`<div class="ky">${a.map(([c,t])=>`<span><i class="${c}"></i>${t}</span>`).join('')}</div>`;
// the head of the harvest: the answer in large letters, one line under it, the colors at the right
const gives=(big,sub,keys,ch)=>`<article class="cd gv"><div class="gh1"><p class="hl">${big}</p><p class="sb1">${sub}</p><span class="g"></span>${keys}</div>${ch}</article>`;
// ---- the panel. Every line: a picture, its name, one answer, and it opens
const cal=d=>`<i class="tl cal"><small>${d.split(' ')[0]}</small><b>${d.split(' ')[1]}</b></i>`,tile=b=>`<i class="tl">${b}</i>`;
const KP={week:[[0,0],[1,9],[2,18]],days:[[0,0],[1,5],[2,10]],back:[[0,0],[0,18],[1,3],[1,21]]};
const kpic=(q,z=1)=>{const w=32*z,rh=6*z,g=4*z,id='k'+(kpic.n=(kpic.n||0)+1);return svg(w,3*rh+2*g,[0,1,2].map(r=>q=='back'&&r==2?'':`<rect y="${r*(rh+g)}" width="${w}" height="${rh}" rx="${rh/2}" fill="#fff"/>`).join('')+KP[q].map(([r,x],i)=>`<clipPath id="${id}${i}"><rect x="${x*z}" y="${r*(rh+g)}" width="${Math.min(w-x*z,16*z)}" height="${rh}" rx="${rh/2}"/></clipPath><g clip-path="url(#${id}${i})"><rect x="${x*z}" y="${r*(rh+g)}" width="${9*z}" height="${rh}" fill="${C.g2}"/><rect x="${(x+9)*z}" y="${r*(rh+g)}" width="${7*z}" height="${rh}" fill="${C.g4}"/></g>`).join(''))};
const bedp=()=>svg(28,28,[0,1,2].map(i=>`<rect x="${i*10}" width="8" height="28" rx="4" fill="${i?C.g4:'#fff'}"/>`).join('')),wk=()=>svg(28,26,[0,1,2,3].map(i=>`<rect x="${i*7.4}" y="6" width="5.6" height="20" rx="2" fill="${C.g4}"/>`).join('')+`<path d="M0 2H28" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="1.500 3.500" stroke-linecap="round"/>`);
const line=(l,t,v,s='',o={})=>`<div class="ln ${o.c||''}">${t}<p><small>${l}</small><b>${v}${s?`<span>${s}</span>`:''}</b></p>${o.end??ico(o.up?'u':'d',20,C.mut,2)}</div>`;
const L1=line('Crop',pic('bush_beans',40),'Bush beans','Dragon’s Tongue'),L2=line('Type',tile(kpic('week')),'A weekly amount'),L3=line('Repeats',tile(wk()),'7 lb a week','a bed every 21 days'),L4=o=>line('When',cal('Aug 1'),'Pick Aug 1 to Sep 4','',o),L5=line('Where',tile(bedp()),'Front Field North','then South');
const auto=line('Autopilot',tile(ico('tick',22,C.g4,3)),'Watches, asks first','',{end:sw(1),c:'au'});
const hd1=(t,s,p)=>`<div class="ph1x">${p}<p><b>${t}</b><small>${s}</small></p>${kx()}</div>`;
const pl=(s,o={})=>`<div class="pl ${o.c||''}"><span class="no">${o.n||s.n}</span><p><b>${sh(s.bed)}</b><small>${o.sub||`pick ${span(s.h,s.e)}`}</small></p><p class="r"><b>${o.r||`Sow ${s.sow}`}</b>${o.rs?`<small>${o.rs}</small>`:''}</p>${o.x===0?'':ico('d',20,C.mut,2)}</div>`;
const panel=(b,foot)=>`<article class="cd pn">${b}<span class="g"></span><div class="pf">${foot}</div></article>`;
// ---- the advice: one sentence, one line of proof, two keys. Left always leaves it, right always says what will happen
const adv=(t,s,yes,who)=>`<article class="cd av"><div class="avh">${who?`<i class="ap">${ico('tick',24,'#fff',3)}</i>`:crest(48)}<p>${who?`<small>${who}</small>`:''}<b>${t}</b><small class="t15">${s}</small></p></div><div class="avk">${k('Leave it','')+k(yes,'o1')}</div></article>`;
const page=(l,g,r)=>lap('Plan',head('Plan',{tabs:['Map','Timeline'],on:0,keys:k('Kept successions','w')}),`<div class="lft">${l}${g}</div><div class="rgt">${r}</div>`);
// ---- 1. An open bed is pressed: where he runs short, and what fits the bed
const FCR=n=>FC.find(r=>r.n==n),A0=8,WK2=26,SW=860,NO=n=>n=='Bush bean'?1.5:.01; // under 1.5 lb of beans counts as none, as in figures.cjs of successions-beds
const season=(n,id,on)=>{const r=FCR(n),a=r.k.findIndex(v=>v>=NO(n)),e=r.k.length-1-[...r.k].reverse().findIndex(v=>v>=NO(n)),c=SW/WK2,M=Math.max(...r.k),hh=40;let s='';for(let i=0;i<WK2;i++){const v=r.k[i+A0]>=NO(n)?r.k[i+A0]:0;if(v)s+=`<rect x="${i*c+1.5}" width="${c-3}" height="${hh}" rx="6" fill="${v/M>.6?C.g3:C.g2}"/>`}let i=a;while(i<=e){if(r.k[i]>=NO(n)){i++;continue}let j=i;while(!(r.k[j]>=NO(n)))j++;if(j-i>2){const x=(i-A0)*c,W=(j-i)*c;s+=`<rect x="${x+2.5}" y="1" width="${W-5}" height="${hh-2}" rx="7" fill="${on?C.hot:C.hot1}" stroke="${C.hot}" stroke-width="2"/>${tx(x+W/2,26,`None for ${j-i} weeks`.slice(j-i<4?9:0),{a:'middle',c:on?'#fff':C.hotx,b:600,z:16})}`}i=j}return`<div class="sn ${on?'on':''}">${pic(id,48)}<b>${n=='Bush bean'?'Bush beans':n}</b>${svg(SW,hh,s)}</div>`};
const mons=()=>{const c=SW/WK2,o=[['June',0],['July',3.5],['August',8],['September',12.4],['October',16.7],['November',21.1]];return`<div class="sn mo"><b>You run short of</b>${svg(SW,20,o.map(([t,x])=>tx(x*c+2,16,t,{c:C.mut,z:15})).join(''))}</div>`};
const shortC=`<article class="cd gv col">${mons()}${season('Bush bean','bush_beans',1)}${season('Kale','kale')}${season('Carrots','carrots')}</article>`;
const fit=(id,n,u,v,note,on)=>`<div class="ft1 ${on?'on':''}">${pic(id,48)}<p><b>${n}</b><small class="${note?'ho':''}">${note||u}</small></p><p class="r"><b>${usd(v)}</b>${note?`<small>${u}</small>`:''}</p></div>`;
const S1=page(mapA(),shortC,panel(hd1('North 10','open all season, 20 ft','<i class="bdi"></i>')+`<h4>Fills weeks you run short</h4>${fit('bush_beans','Bush beans','22 lb',108,'none Aug 1 to Sep 4',1)}${fit('kale','Kale','288 bunches',864,'none Aug 9 to 29')}<h4>Earns most here</h4>${fit('bachelor_s_buttons','Bachelor’s buttons','680 stems',1360)}${fit('strawflowers','Strawflowers','480 stems',960)}`,k('All 18 that fit','')+k('Plan bush beans','go'))
 +adv('Kale earns 8 times as much as beans','If it sells: about 22 bunches a week, Jun 11 to Sep 8','Plan kale'));
// ---- 2. What it gives
const KB=key([['c4','This succession'],['c2','Already in the plan']]);
const chB=o=>harvest(Q.withAdd,{base:Q.now,say:[[3,7,'5 empty weeks filled','',C.g4,92],[11,13,'Too much','3 Pool beds, all sown July 12',C.hotx,46,1]],...o});
const gB=gives(`${r0(Q.addlb)} lb <span>${usd(r0(Q.addlb*Q.price))}</span>`,'more beans, picked Aug 1 to Sep 11',KB,chB());
const S2=page(mapB(),gB,panel(L1+L2+L3+L4()+L5+`<div class="pls">${Q.add.map(s=>pl(s)).join('')}</div>`+auto,k('See on Timeline','')+k('Add 2 plantings','go'))
 +adv('You don’t need more beds','Move 3 Pool sowings: fullest week 8 lb, not 27','Show me'));
// ---- 3. Scout's way
const S3=page(mapC(),gives('6 to 8 lb a week',`Jul 11 to Oct 4, the same ${r0(Q.movelb)} lb, no new beds`,key([['c4','If you move them'],['gh','As planned now']]),harvest(Q.withMove,{ghost:Q.now,say:[[3,7,'5 empty weeks filled','',C.g4,92],[11,13,'Was 22 lb','in one week',C.mut,62,1]]})),panel(hd1('Move 3 sowings','Pool Garden, bush beans',pic('bush_beans',48))+`<div class="pls big">${Q.moved.map(s=>pl(s,{rs:`was ${s.was}`,x:0})).join('')}</div>`+auto,k('Back to mine','')+k('Move all 3','go'))
 +adv('North 10 and 11 stay open','Kale in North 10: $864 if it sells. Beans: $108','Plan kale next'));
// ---- 4. In the season: it keeps watch
const own4=Q.own.find(s=>s.bed=='Front Field North 4');
const kept=[pl(own4,{n:ico('tick',18,'#fff',3),r:'Sown May 15',x:0,c:'dn'}),pl(Q.slid[0],{n:1,c:'late',sub:'was due June 7',r:'Sow today',rs:`pick ${span(Q.slid[0].h,Q.slid[0].e)}`,x:0}),pl(Q.slid[1],{n:2,sub:`pick ${span(Q.slid[1].h,Q.slid[1].e)}`,rs:'was Jun 28',x:0}),pl(Q.slid[2],{n:3,sub:`pick ${span(Q.slid[2].h,Q.slid[2].e)}`,rs:'was Jul 19',x:0})];
const KE=key([['c4','If the next two slide'],['gh','If they stay']]);
const S4=page(mapC(Q.slid,0),gives(`${r0(Q.movelb)} lb <span>${usd(r0(Q.movelb*Q.price))}</span>`,'of beans this season',KE,harvest(Q.slide,{ghost:Q.late,M:15.5,say:[[3,3,'None, Pool 5 is late','',C.hotx,84],[7,9,'14 lb if they stay','two beds at once',C.mut,32,1]]})),panel(hd1('Bush beans','kept, 7 lb a week',pic('bush_beans',48))+`<div class="pls big">${kept.join('')}</div>`,k('Change it','')+k('Pool 5 is sown','go'))
 +adv('Pool 5 is a week late','Slide the next two a week: fullest week 8 lb, not 14','Approve','Autopilot'));
// ---- 5. One line open: its controls stand inside it, the other lines stay shut, the harvest stays in sight
const rw=(l,v)=>`<div class="rw"><span>${l}</span>${v}</div>`;
const holdBar=w=>{const T=Q.add[0].hold,S=T[0]+T[1]+T[2];let x=0;return svg(w,32,[[T[0],C.g2,'growing'],[T[1],C.g4,'picking'],[T[2],C.och1,'']].map(([d,c,t],i)=>{const W=d/S*w,o=`<rect x="${x}" width="${W-2}" height="32" rx="6" fill="${c}"/>${tx(x+W/2-1,21,i==2?d:`${d} ${t}`,{a:'middle',c:i==1?'#fff':C.ink,b:600,z:i==1&&w<400?13:15})}`;x+=W;return o}).join(''))};
const whenB=w=>`<div class="opb">${rw('Dates are for',seg(['Picking','Planting'],0))}${rw('First',step('Aug 1'))}${rw('Last',step('Sep 4'))}<div class="hb"><p class="f sb"><b>Holds a bed 85 days</b><span class="mu">7 to clear</span></p>${holdBar(w)}<p class="nt">${ico('tick',20,C.g4,3)}Last full sowing before frost: ${Q.lastSow}</p></div></div>`;
const open=(l,b)=>`<div class="op">${l}${b}</div>`;
const S5=page(mapB(),gB,panel(L1+L2+L3+open(L4({up:1}),whenB(505))+L5,k('See on Timeline','')+k('Add 2 plantings','go')));
// ---- phone
const phd=(s,b='')=>`<div class="hd">${k('','sq w','l')}${pic('bush_beans',44)}<h1>Bush beans<small>${s}</small></h1>${b}</div>`,PZ=.82;
const P1=phone('Map',phd('7 lb a week',k('Change','w')),`<article class="cd pg1"><p class="hl">${r0(Q.addlb)} lb <span>${usd(r0(Q.addlb*Q.price))}</span></p><p class="mu">more beans, picked Aug 1 to Sep 11</p>${harvest(Q.withAdd,{base:Q.now,w:334,h:164,every:3,cut:12,L:0,z:15,f:15,say:[[3,7,'5 weeks filled','',C.g4,56]]})}</article><article class="cd pg1 pm"><div class="pmb"><div style="zoom:${PZ};margin-left:-597px;margin-top:-126px">${garden('north',bedsB())}</div></div>${Q.add.map(s=>pl(s)).join('')}</article><article class="cd pg1 sc1"><div class="avh">${crest(40)}<p><b>You don’t need more beds</b><small class="t15">Move 3 Pool sowings: 8 lb, not 27</small></p>${ico('r',24,C.g4,2.4)}</div></article><div class="kr">${k('Add 2 plantings','go')}</div>`);
const P2=phone('Map',phd('Monday, June 14'),`<article class="cd pg1"><div class="avh"><i class="ap">${ico('tick',22,'#fff',3)}</i><p><small>Autopilot</small><b>Pool 5 is a week late</b></p></div><p class="t15">Slide the next two a week: fullest 8 lb, not 14</p>${harvest(Q.slide,{ghost:Q.late,w:334,h:176,every:3,cut:14,M:15.5,L:0,z:15,f:15,say:[[3,3,'None','',C.hotx,60],[7,9,'14 if they stay','',C.mut,32,1]]})}<div class="kr">${k('Leave it')}${k('Approve','o1')}</div></article><article class="cd pg1">${kept.slice(1).join('')}</article><div class="kr">${k('Pool 5 is sown','go')}</div>`);
const P3=phone('Map',`<div class="hd">${k('','sq w','l')}<h1>${r0(Q.addlb)} lb<small>Aug 1 to Sep 11</small></h1>${harvest(Q.withAdd,{base:Q.now,w:164,h:50,every:99,cut:12,L:0,top:2,ft:4}).replace(/<text.*?<\/text>/g,'').replace('width="164"','class="mini" width="164"')}</div>`,`<article class="cd pg1 lns">${L1+L2+L3+open(L4({up:1}),whenB(334))+L5}</article><div class="kr">${k('Done','go')}</div>`);
document.body.innerHTML=`<div class="sheet">${S1}${S2}${S3}${S4}${S5}<div class="across">${P1}${P2}${P3}</div></div>`;
