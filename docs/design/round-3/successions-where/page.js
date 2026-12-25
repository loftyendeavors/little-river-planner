//use ../successions-beds/figures.js
//use ../../library/rating-board-3/redraw/data.js
//use ../../library/rating-board-7/timeline/plan.js
//use ../../library/rating-board-7/timeline/figures.js
//use ../../library/rating-board-7/timeline/bars.js
// Where Successions lives, two ways side by side (his ask, December 24, 8:20 pm). The same control panel, the same two sowings: on the Map (map.png, the Map's own page) and in the Timeline.
const U=SB.su,long=s=>s.replace('Jun ','June ').replace('Jul ','July ').replace('Aug ','August ').replace('Sep ','September '),short=s=>s.replace('Front Field ','');
// ---- the kinds of succession, as small pictures of beds over the season: pale while it grows, dark while he picks
const KP={week:[[0,0],[1,28],[2,56]],days:[[0,0],[1,16],[2,32]],back:[[0,0],[0,74],[1,8],[1,82]]};
const kpic=(k,z=1)=>{const w=136*z,rh=12*z,g=6*z,G=44*z,P=28*z,id='k'+(kpic.n=(kpic.n||0)+1);return svg(w,3*rh+2*g,`${[0,1,2].map(r=>k=='back'&&r==2?'':`<rect y="${r*(rh+g)}" width="${w}" height="${rh}" rx="${rh/2}" fill="${C.trk}"/>`).join('')}${KP[k].map(([r,x],i)=>`<clipPath id="${id}${i}"><rect x="${x*z}" y="${r*(rh+g)}" width="${Math.min(w-x*z,G+P)}" height="${rh}" rx="${rh/2}"/></clipPath><g clip-path="url(#${id}${i})"><rect x="${x*z}" y="${r*(rh+g)}" width="${G}" height="${rh}" fill="${C.g2}"/><rect x="${x*z+G}" y="${r*(rh+g)}" width="${P}" height="${rh}" fill="${C.g4}"/></g>`).join('')}`)};
const KINDS=[['week','A weekly amount','The same pounds every week. The days apart are found.',`Here: ${U.sow.length} beds, ${U.apart} days apart`],['days','Every so many days','A bed sown on a steady beat. You set the days.',`Here, at 14 days: ${U.kinds.every14.length} beds`],['back','Back to back','A bed sown again the day it clears.',U.kinds.b2b.length>1?`Here: ${U.kinds.b2b.length} sowings in one bed`:'Here: no second sowing before frost']];
// ---- the panel. A line says its present answer and opens in place; one part is open at a time
const line=(l,v,s='',o={})=>`<div class="ln ${o.c||''}"><span class="lb mu">${l}</span>${o.pre||''}<p class="g"><b>${v}</b>${s?`<small>${s}</small>`:''}</p>${o.post||''}${ico(o.open?'u':'d',20,C.mut,2)}</div>`;
const weeksRow=w=>{const n=U.weeks.length,g=4,c=(w-g*(n-1))/n;return`<div class="wk" style="width:${w}px">${U.weeks.map((x,i)=>{const mo=x.d.split(' ')[0],first=!i||U.weeks[i-1].d.split(' ')[0]!=mo;return`<span style="width:${c}px"><i class="mu">${first?mo:''}</i><b class="${x.neu?'nw2':''}">${Math.round(x.v)}</b></span>`}).join('')}</div>`};
const plant=s=>`<div class="pl"><span class="no">${s.n}</span><p class="g"><b>${short(s.bed)}</b><small>open ${s.before} weeks before, ${s.after} after</small></p><p class="r"><b>Sow ${s.sow}</b><small>pick ${span(s.pick)}</small></p>${ico('x',20,C.mut,2)}</div>`;
const span=p=>p[0].split(' ')[0]==p[1].split(' ')[0]?`${p[0]} to ${p[1].split(' ')[1]}`:`${p[0]} to ${p[1]}`;
const fills=`<b class="gr">${U.left?`${SB.gapWeeks-U.left} of ${SB.gapWeeks} empty weeks filled`:`all ${SB.gapWeeks} empty weeks filled`}</b>`;
const L1=()=>line('Crop',SB.crop.name,SB.crop.v,{c:'top',pre:photo(SB.crop.ph,40),post:`<p class="r"><b class="ho">run out ${long(SB.out)}</b><small>${SB.gapWeeks} weeks with none</small></p>`});
const L3=line('Repeats',`${U.want} lb a week`,`a bed every ${U.apart} days`),L4=line('When',`Pick ${long(U.from)} to ${long(U.to)}`),L5=line('Where','Front Field North','then Front Field South');
const foot=other=>`<div class="cf ft"><p><b>${U.sow.length} beds, ${Math.round(U.lb)} lb</b><small>${usd(U.usd)}</small></p>${k(other,'q')}${k(`Add ${U.sow.length} plantings`,'go')}</div>`;
const panel=(open,other)=>`<article class="cd pn">${L1()}${open=='kind'?`<div class="op"><div class="f sb"><span class="lb mu">Kind</span>${ico('u',20,C.mut,2)}</div><div class="kd">${KINDS.map((q,i)=>`<div class="kc ${i?'':'on'}">${kpic(q[0])}<b>${q[1]}</b><small class="mu">${q[2]}</small><small class="gr">${q[3]}</small></div>`).join('')}</div></div>`:line('Type',KINDS[0][1],'',{pre:kpic('week',.5)})}${L3}${L4}${L5}
${open=='kind'?line('Plantings',U.sow.length,'',{post:fills}):`<div class="op"><div class="f sb"><span><span class="lb mu">Plantings</span><b>${U.sow.length}</b></span>${fills}</div>${weeksRow(500)}${U.sow.map(plant).join('')}</div>`}<span class="g"></span>${foot(other)}</article>`;

const hd=(on)=>head('Plan',{tabs:['Map','Timeline'],on,keys:k('Kept successions','w')});
// the Map: beds 10 and 11 carry the two sowings
const Z=1102/1256,bedM=(x,s)=>`<i class="sb1" style="left:${x-12}px"><u>${short(s.bed).split(' ')[1]}</u><em>Sow ${s.sow}</em><b>${s.n}</b></i>`;
const mapA=`<div class="mapb"><div style="zoom:${Z}"><img src="map.png">${bedM(771,U.sow[0])}${bedM(848,U.sow[1])}<b class="w0">Bush beans</b><b class="w0 un">Dragon’s Tongue</b><p class="w1" style="left:737px">Pick Aug 1</p><p class="w1" style="left:814px">Pick Aug 22</p></div></div>`;
const A=lap('Plan',hd(0),mapA+panel('','See on Timeline'));
// the Timeline: the same two sowings as bars
const FF='Front Field North',GG=BEDS.find(g=>g.n==FF),SW={10:{a:155,h:212,e:232,z:239},11:{a:176,h:233,e:253,z:260}},K=GG.b.flatMap(b=>b.p).find(p=>/bean/i.test(p.c));
const row=(n,s,X)=>{const p={...K,...SW[n],v:'Dragon’s Tongue',ph:'dragon'},o={hb:32,a0:90,b0:300,fs:16};return`<div class="bd" style="height:42px"><b style="line-height:32px;top:5px;font-size:16px">${n}</b><i class="tk" style="left:64px;right:0;top:5px;height:32px;border-radius:44px 0 0 44px"></i>${OPEN([101,p.a-1,0,0],X,5,o)}${BAR(p,X,5,{...o,cls:'try'})}${OPEN([p.z+1,303,0,0],X,5,o)}<i class="no" style="left:${X(p.a)-12}px;top:-2px">${s.n}</i></div>`};
const B=lap('Plan',hd(1),`<article class="cd flat whole" data-runs style="grid-column:span 8">${TL({w:1102,b0:300,hb:32,p:42,fs:16,ll:64,rr:0,corner:'Bed',body:({bed,X})=>`<div class="one">${GG.b.map(b=>SW[b.n]?row(b.n,U.sow[b.n-10],X):bed(b,GG)).join('')}</div>`})}</article>`+panel('','See on the Map'));
const col=(n,t,pick,h,good,bad)=>`<div class="opt"><div class="oh"><b>${n}</b><h2>${t}</h2>${pick?'<span>Claude’s pick</span>':''}</div><div class="fr0">${h}</div>${good.map(x=>`<p>${ico('check',28,C.g4,3)}${x}</p>`).join('')}${bad.map(x=>`<p class="no1">${ico('x',28,C.hot,3)}${x}</p>`).join('')}</div>`;
document.body.innerHTML=`<div class="sheet two"><h1>Where does Successions live?</h1><div class="cols">${col(1,'On the Map',1,A,['See the open bed and its neighbors','Press an open bed to start'],['Dates are words, not a line'])}${col(2,'In the Timeline',0,B,['See when each bed is free','See one sowing follow the other'],['No sense of where on the farm'])}</div></div>`;
