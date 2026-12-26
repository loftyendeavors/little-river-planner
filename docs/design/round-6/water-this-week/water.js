//use map-data.js
// Water, This week. The kept drawing of December 19 (../../water-and-steering/Water, PhoneWater) on the shared parts. Thursday, July 8, as on Watering clocks and Autopilot (../../round-5).
// Front Field South: 81, 66, 57, 53 now, 49, 45, 42 on Sunday; with 60 min today 90, 86, 82, 79. House A: 63 now, 57 on Friday, 69 yesterday (../../growing/round-1). All other places on a scale are the December 19 board's.
IC.drop='<path d="M12 3.500c3.500 4.300 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.700 5.500-10Z"/>';
PLACES.find(p=>p[0]=='Fields')[1]='<em class="ho">7 dry by Sunday</em>';
const OFF='#f8dccb',IDL='#c4decb',WET='#d3e3f1',OUT='#bcd4e9',WAT='#417bb0',LEAK='#d92d20';
// f: a place on the scale, 0 to 1. Too dry ends at .3, ideal at .85, as on Autopilot. o: from the old board's px. s: from % with too dry under 60, ideal to 96
const o=x=>(x-200)/806,s=v=>v<60?(v-30)/30*.3:v<96?.3+(v-60)/36*.55:.85+(v-96)/4*.15,q=(v,r)=>v<r?Math.max(.03,.3-(r-v)/30*.3):.3+(v-r)/(96-r)*.55;
// name, minutes last week and this week, what a yes adds and its day, at its max, now, Sunday if left, Sunday with it, yesterday, tomorrow, number, state, status, which way [chevrons, up 1 or down -1, readings agree], words
const Z=[
 {n:'House A full size',a:'42 min',m:'42 min',x:30,d:'Fri, 6 am',mx:1,f:[s(63),o(397),o(484.4)],y:s(69),t:s(57),i:2,st:'Getting dry',w:[1,-1],ww:'Less, a little, one reading',steer:1},
 {n:'House A cherry',l:'42',a:'36 min',m:'36 min',f:[o(676.6),o(598.4)],y:q(80,60),t:q(76,60),st:'Ideal',w:[1,-1],ww:'Less, a little, one reading',ss:'No change'},
 {n:'House B cucumbers',a:'4 min × 10 runs',m:'4 min × 10 runs',f:[o(611.6),o(579.8)],y:q(67,56),t:q(69,56),st:'Ideal',w:[2,1],ww:'More, a lot, one reading',ss:'Sent Monday'},
 {n:'House B peppers',a:'3 min × 10 runs',m:'3 min × 10 runs',f:[o(817.7),o(753.2)],y:q(89,56),t:q(87,56),st:'Ideal',w:[0,0,1],ww:'No change',ss:'No change'},
 {n:'Front Field South',l:'28',a:'37 min',m:'37 min',x:60,d:'today',mx:1,f:[s(53),s(42),s(79)],y:s(57),t:s(49),i:1,st:'Too dry',w:[2,1,1],on:1},
 {n:'Glass East',l:'30',a:'10 min',m:'10 min',x:45,mx:1,f:[o(512),o(316.7),o(582.2)],y:q(66,50),t:q(46,50),i:1,st:'Getting dry',w:[2,-1]},
 {n:'Front Field North',l:'24',a:'20 min',m:'20 min',x:55,f:[o(469.2),o(348.4),o(698.6)],y:q(56,50),t:q(46,50),i:1,st:'Getting dry',w:[1,-1]},
 {n:'Glass Front',l:'18',a:'16 min',m:'16 min',x:45,f:[.315,o(295.5),o(700.2)],y:q(52,50),t:q(40,50),i:1,st:'Getting dry',w:[1,-1]},
 {n:'Glass North',l:'18',a:'8 min',m:'8 min',x:45,mx:1,f:[o(476.3),o(270),o(669.6)],y:q(63,50),t:q(41,50),i:1,st:'Getting dry',w:[2,-1]},
 {n:'Berry Patches',l:'20',a:'13 min',m:'13 min',x:45,mx:1,f:[o(512),o(379.7),o(637.3)],y:q(62,50),t:q(50,50),i:1,st:'Getting dry',w:[2,-1],ss:'Offline, 1 waiting'},
 {n:'Hill Garden',l:'22',a:'15 min',m:'15 min',x:45,mx:1,f:[o(508.7),o(363.7),o(632.7)],y:q(62,50),t:q(49,50),i:1,st:'Getting dry',w:[2,-1],ss:'Offline, 1 waiting'}];
const OUTS=Z.slice(4);
const ar=`<svg class="ar" viewBox="0 0 20 12" width="20" height="12"><path d="M2 6H17M12.500 1.500L17 6L12.500 10.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const no=(i,c='')=>`<i class="no ${c}">${i}</i>`,ln='<hr>';
// which way the water goes, and how much: one chevron a little, two a lot, two bars no change. Full when the readings agree
const way=([n,up,agree],w=56,k_)=>{const f=agree?(n?C.blux:C.mut):C.blu1,c=agree?'#fff':C.blux,cy=16,ch=(y)=>`<path d="M33 ${y+3*up}l7 ${-6*up}l7 ${6*up}" fill="none" stroke="${c}" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>`;
 return`<svg class="way" viewBox="0 0 56 32" width="${w}" height="${w*32/56}"><rect width="56" height="32" rx="8" fill="${k_?C.g1:f}"/>${k_?`<text x="18" y="22" text-anchor="middle" style="font:600 16px IS;fill:${C.g4}">${k_}</text><path d="M33 19l7-6l7 6" fill="none" stroke="${C.g4}" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>`:`<path d="M18 7c4.500 5.500 6.500 8 6.500 11.500a6.500 6.500 0 0 1-13 0c0-3.500 2-6 6.500-11.500Z" fill="${c}"/>${n==2?ch(11)+ch(20):n==1?ch(16):`<path d="M33 12.500h14M33 19.500h14" stroke="${c}" stroke-width="3.200" stroke-linecap="round"/>`}`}</svg>`};
// a reading on its scale, as on Autopilot: the open ring is where it goes if he leaves it, the full one where his yes takes it. The black mark is now
const bands=(w,y,h,r=8)=>{const a=w*.3,b=w*.85;return`<rect y="${y}" width="${a-2}" height="${h}" rx="${r}" fill="${OFF}"/><rect x="${a+2}" y="${y}" width="${b-a-4}" height="${h}" rx="${r}" fill="${IDL}"/><rect x="${b+2}" y="${y}" width="${w-b-2}" height="${h}" rx="${r}" fill="${WET}"/>`},
 nowM=(x,y,h=26)=>`<rect x="${x-3.5}" y="${y-h/2}" width="7" height="${h}" rx="3.500" fill="${C.ink}" stroke="#fff" stroke-width="2"/>`,open=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${c}" stroke-width="4"/>`,full=(x,y)=>`<circle cx="${x}" cy="${y}" r="11.500" fill="${C.g4}" stroke="#fff" stroke-width="3"/>`;
const week=(z,w)=>{const[n,l,y]=z.f.map(v=>v*w),c=z.f[1]<.3?C.hotx:C.g4;return svg(w,28,bands(w,4,20,6)+`<path d="M${n} 14H${l}" stroke="${c}" stroke-width="3"/>`+(y?`<path d="M${l} 14H${y}" stroke="${C.g4}" stroke-width="4"/>`:'')+nowM(n,14,36)+open(l,14,c)+(y?full(y,14):''))};
// a small one: yesterday a gray point, today the mark, tomorrow the arrow
const day=(z,w)=>{const n=z.f[0]*w,y=z.y*w,t=z.t*w,c=z.st=='Ideal'?C.g4:C.hotx,d=t<n?-1:1,far=Math.abs(t-n)>9;return svg(w,28,bands(w,6,16,6)+(far?`<path d="M${n} 14H${t-d*-1}M${t-d*5} 9.500L${t} 14L${t-d*5} 18.500" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:'')+(Math.abs(y-n)<8?'':`<circle cx="${y}" cy="14" r="4" fill="${C.mut}" stroke="#fff" stroke-width="1.500"/>`)+nowM(n,14))};
// ---- the map: the kept Map's white gardens and squared beds
const NEED={1:1,2:1,7:1,8:1,0:1,13:1,12:1,4:1,5:2,6:3},HAND=[9,3,10,11,14];
const NL={1:'Front Field North',2:'Front Field South',9:'FF Ext North',3:'Front Field Ext',7:'Berry Patches',10:'Pool Garden',0:'Hill Garden',11:'Dahlia Garden',13:'Glass North',12:'Glass Front',4:'Glass East',14:'Glass South',15:'Cuke',5:'House A',17:'Towers',6:'House B',16:'Raspberries',19:'Crates'},NP={...NL,10:'Pool',0:'Hill'};
// the rows stand a little further apart than on the Map, so every name has room: how many rows lie above a garden
const LEV={10:1,0:1,2:1,3:1,12:1,14:1,19:2,11:2,15:2,5:2,17:2,6:2,16:2};
const farm=(D,w,{n=NL,z=15,on=2,x0=52,x1=990,y0=44,y1=374,top=22,R=13,deep=10,lev=LEV,tall=1}={})=>{const S=w/(x1-x0),X=v=>(v-x0)*S,G=D;let a='',b='',dy=0,sy=1,ly=0;const Y0=v=>(v-y0)*S+top,Y=v=>Y0(ly+(v-ly)*sy)+dy,H=Math.round(Y0(y1)+deep*Math.max(...Object.keys(lev).map(g=>lev[g]))+4);
 const bed=(x,y,W,h,f)=>`<rect x="${X(x)}" y="${Y(y)}" width="${W*S}" height="${h*S*sy}" rx="${Math.min(W,h)*S*.2}" fill="url(#${f})"/>`;
 const df=`<defs>${[['fo','#f0b59f',C.heat2],['fg','#dcebdc','#c4decb'],['fh','#e6ece8','#e6ece8']].map(c=>`<linearGradient id="${c[0]}" x2="0" y2="1"><stop stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`).join('')}</defs>`;
 Object.entries(G).forEach(([g,[q,B]])=>{g=+g;if(g==18)return;const r=5.4*S;dy=(lev[g]||0)*deep;ly=q[1];sy=g==10||g==0?1+deep*tall/(q[3]*S):1;a+=`<rect x="${X(q[0])}" y="${Y(q[1])}" width="${q[2]*S}" height="${q[3]*S*sy}" rx="${r}" fill="#fff" ${g==on?`stroke="${C.g4}" stroke-width="3"`:''} style="filter:drop-shadow(0 1px 2px rgba(27,58,42,.14))"/>`;
  if(g==19)for(let i=0;i<5;i++)a+=bed(q[0]+4.5,q[1]+4.5+i*18.1,121,14.6,'fg');
  else a+=B.map(d=>g==17?`<circle cx="${X(d[1]+2.5)}" cy="${Y(d[2]+2.5)}" r="${2.3*S}" fill="#c4decb"/>`:bed(d[1],d[2],d[3],d[4],NEED[g]&&!(g==5&&d[0]==CH)?'fo':HAND.includes(g)?'fh':'fg')).join('');
  if(n[g])b+=`<text x="${g==16?w:g==17?X(q[0])-5:X(q[0])}" y="${Y(q[1])-6}" text-anchor="${g==16?'end':'start'}" style="font:${NEED[g]?600:400} ${NEED[g]?z:13}px IS;fill:${NEED[g]?C.ink:C.mut}">${n[g]}</text>`;
  if(NEED[g]&&g!=8){const cx=X(q[0]+q[2]/2),cy=Y(q[1]+q[3]*(g==5?.24:.5));b+=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${C.hot}" stroke="#fff" stroke-width="2.500"/><text x="${cx}" y="${cy+5.5}" text-anchor="middle" style="font:600 15px IS;fill:#fff">${NEED[g]}</text>`}
  if(g==5){const d=B.find(e=>e[0]=='3'),cx=X(d[1]+d[3]/2),cy=Y(d[2]+d[4]*.68);b+=leak(cx,cy,14)}});return svg(w,H,df+a+b)};
const CH='1',leak=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${LEAK}" stroke="#fff" stroke-width="2.500"/><path transform="translate(${x-r*.86} ${y-r*.9}) scale(${r*.072})" d="M12 3.500c3.500 4.300 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.700 5.500-10Z" fill="#fff"/>`;
const legend=(z='')=>`<div class="lg ${z}"><span><i style="background:${C.heat2}"></i>Needs you</span><span><i style="background:#e6ece8"></i>By hand</span><span>${svg(20,20,leak(10,10,9))}Leak, likely</span></div>`;
// ---- the zone opened: its week, Monday to Sunday
const zoneChart=(w,H=122)=>{const rc=69,W=w-rc,d=W/7,T=24,X=i=>d*(i+.5),Y=v=>T+H-(v-32)/68*H,P=[81,66,57,53],L=[53,49,45,42],G=[[3.22,90],[4,86],[5,82],[6,79]],x60=2-3/9;
 const pl=(a,c,sw)=>`<polyline points="${a.map(p=>X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const id="zc"+(zoneChart.n=(zoneChart.n||0)+1);let h=`<clipPath id="${id}"><rect y="${T}" width="${W}" height="${H}" rx="8"/></clipPath><g clip-path="url(#${id})"><rect y="${T}" width="${W}" height="${Y(96)-T}" fill="${WET}"/><rect y="${Y(96)}" width="${W}" height="${Y(60)-Y(96)}" fill="${IDL}"/><rect y="${Y(60)}" width="${W}" height="${T+H-Y(60)}" fill="${OFF}"/></g><path d="M0 ${Y(60)}H${W}" stroke="${C.ink}" stroke-width="1.500"/>`;
 h+=tx(0,14,'% of usable water')+tx(X(3)+8,14,'forecast',{})+`<path d="M${X(3)+66} 9.500H${W-2}M${W-8} 4.500L${W-2} 9.500L${W-8} 14.500" fill="none" stroke="${C.mut}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M${X(3)} ${T}V${T+H}" stroke="${C.ink}" stroke-width="1.500"/>`;
 h+=pl([[0,81],[1,66],[x60,60]],C.g4,4)+pl([[x60,60],[2,57],[3,53]],C.hotx,4)+pl(L.map((v,i)=>[3+i,v]),C.hotx,2.5)+pl([[3,53],...G],C.g4,4)+open(X(6),Y(42),C.hotx)+full(X(6),Y(79))+`<circle cx="${X(3)}" cy="${Y(53)}" r="7" fill="${C.ink}" stroke="#fff" stroke-width="2.500"/>`;
 h+=tx(W+8,Y(98)+4,'Too wet',{c:C.blux,b:600})+tx(W+8,Y(79)+5,'79% ideal',{c:C.g4,b:600}).replace('79% ideal','79%')+tx(W+8,Y(60)+1,'60%',{c:C.ink,b:600})+tx(W+8,Y(60)+16,'estimated')+tx(W+8,Y(42)+5,'42%',{c:C.hotx,b:600})+tx(8,Y(88),'Ideal',{c:C.g4,b:600})+tx(8,T+H-9,'Too dry',{c:C.hotx,b:600})+tx(X(3)-12,Y(53)+17,'53%',{a:'end',c:C.ink,b:600});
 const B=T+H+58,U=.36;h+=[0,1,2,3,4,5,6].map(i=>`<rect x="${X(i)-11}" y="${B-37*U}" width="22" height="${37*U}" rx="4" fill="${i<4?WAT:OUT}"/>${i==3?`<rect x="${X(i)-11}" y="${B-97*U-2}" width="22" height="${60*U}" rx="4" fill="${C.g4}"/>${tx(X(i)+16,B-97*U+13,'+60 min',{c:C.g4,b:600})}`:''}${tx(X(i),B+17,['M','T','W','T','F','S','S'][i],{a:'middle',c:i==3?C.ink:C.mut,b:i==3?600:400})}`).join('')+tx(0,B-37*U-6,'37 min')+tx(W+8,B-14,'1.94 in')+tx(W+8,B+2,'a week');
 return svg(w,B+20,h)};
const lead=c=>`<div class="ld">${way([2,1,1],c?64:72)}<p><b>28 ${ar} 37 min <small>a day</small></b><span><b>More, a lot</b>, +0.47 in a week</span></p></div><p class="mu">Readings agree: the balance and both meters</p>`;
const pilot=`<div class="pi"><b class="t20 gr f">${star(20)}+60 min today<small>on top of 37 min</small></b><p class="am"><b>Held at its longest run</b> (wanted 66 min)</p></div>`;
const zone=(w,ph)=>`${lead(ph)}${ln}<div class="f sb"><b class="t30 ho">Too dry</b><span class="mu">53% now, 0.08 in under</span></div>${zoneChart(w,ph?130:122)}${ln}${pilot}`;
const zTop=x=>`<div class="ch zt"><div><h3>Front Field South</h3><span>Clock 175, stations 7 and 8</span></div>${x}</div>`;
// ---- the laptop
const hd=`<div class="hd">${k('Overview','w bk','l')}<h1>Water</h1><div class="tabs"><a class="on">This week</a><a>Feed</a><a>Clocks</a></div><span class="mu" style="margin-left:8px">Thursday, July 8</span><span class="g"></span><span class="mu">Approved Monday, read back by all 4. Next: Monday, July 12</span><span class="k w ho">205 offline since 5:12 am, 2 waiting</span></div>`;
const why=`<span class="g"></span>${k('Why','q')}`;
const needs=`<article class="cd ny"><div class="ch"><h3>Needs you</h3></div>
<div class="as"><div class="ti">${no(1)}<b>7 outside zones</b>${way([1,1,1],42)}<b class="gr">+45 to 60 min</b></div><p>Rain didn’t come. The other 6 run Saturday, 6 am</p><div class="zs">${OUTS.map(z=>`<a class="${z.on?'on':''}"><span>${z.n}</span><b>+${z.x} min${z.on?' today':''}</b>${ico('r',16,C.mut)}</a>`).join('')}</div><div class="f">${k('Approve all 7','go')}${k('Leave it')}${why}</div></div>
<div class="as"><div class="ti">${no(2)}<b>House A full size</b>${way([1,1],42)}<b class="gr">+30 min</b></div><p>One reading. Friday 6 am, 91° on Saturday</p><div class="f">${k('Approve once','ap')}${k('Leave it')}${why}</div></div>
<div class="as"><div class="ti">${no(3)}<b>House B pair</b>${way([1,1],42,'K')}<b class="gr">Refill both</b></div><p>More potassium, one reading. Today, tanks out of step</p><div class="f">${k('Open the fill','ap')}${why}</div></div></article>`;
const LY=[['Zones',11],['Dosatrons',8],['Meters',13],['Clocks',4]];
const mapc=`<article class="cd mp"><div class="f sb">${seg(['Needs you','This week','Short or over'])}<span class="f" style="gap:4px">${LY.map(l=>k(`${l[0]} <small>${l[1]}</small>`,'ly')).join('')}</span></div>${farm(HIS.L,775)}${legend()}</article>`;
const co=(t,q_,s_,a)=>`<div class="co"><p><b>${t}</b>, ${q_}<small>${s_}</small></p>${k(a,'ap')}${k('To do')}${k('Not doing it')}</div>`;
const WAIT='Clock 205 is offline: Hill Garden skips Friday, Berry Patch Large runs 20 min more. They go when it is back.';
const over=`<article class="cd ov"><div class="ch"><h3>Carried over from last week</h3><span>To do takes them on Monday</span></div>${co('Front fields Dosatron','write its strength in','Asked July 1. No weights on Feed until it is set','Strength saved')}${co('Pool Garden tank','did you refill it?','Asked July 1, not ticked. Its level counted down to 4%','Filled it')}</article>`;
const quiet=`<article class="cd qu"><p>${ico('tick',18,C.g4,3)}<span>Side Glass meter came off full on Tuesday, so its check left by itself. The rest checked against today’s forecast: nothing to do.</span></p><p>${eq('clock',24)}<span><b>Waiting for 205,</b> offline since 5:12 am: Hill Garden skips Friday, Berry Patch Large runs 20 min by hand. They go when it’s back.</span>${k('See them on Clocks')}</p></article>`;
const zcard=`<article class="cd zp">${zTop('')}${zone(356)}${k('Approve 60 min today','ap wd')}<div class="k3">${k('Why this week')}${k('By hand')}${k('Meters 2')}</div></article>`;
const SW=880;
const rows=`<article class="cd rowsc"><div class="ch" style="align-items:center"><h3 class="f">${star(20)}Autopilot, the farm</h3><span>8 zones too dry by Sunday if left</span><span class="g"></span></div>
<div class="fr fh"><span></span><span></span><span class="bw"><i>Too dry</i><i>Ideal</i><i>Too wet</i></span><span class="r">Each day</span><span>Extra run</span><span></span><span></span></div>
${Z.map(z=>`<div class="fr ${z.on?'on':''}"><span>${z.i?no(z.i,'p'):''}</span><b>${z.n}${z.steer?' <small>steer</small>':''}</b>${week(z,SW)}<span class="r"><em class="pg_">${z.m}</em></span><span>${z.x?`<em class="pg_ y">+${z.x} min</em>`:''}</span><span>${z.x?z.d||'Sat, 6 am':''}</span><span class="am">${z.mx?'at its max':''}</span></div>`).join('')}
<div class="lg k2"><span>${svg(12,28,nowM(6,14))}Now</span><span>${svg(24,28,open(12,14,C.hotx))}Sunday, if left</span><span>${svg(28,28,full(14,14))}Sunday, with the extra run</span></div></article>`;
const tile=z=>`<a class="tl ${z.on?'on':''}"><span class="f sb"><b>${z.n}</b>${z.i?no(z.i,'p'):''}</span><b class="s ${z.st=='Ideal'?'gr':z.st=='Too dry'?'ho':'am'}">${z.st}</b>${day(z,366)}<span class="f">${way(z.w,42)}<b>${z.l?z.l+ar:''}${z.a}</b><span class="g"></span><span class="mu">${z.ss||''}</span></span></a>`;
const every=`<article class="cd ev"><div class="ch"><h3>Every zone</h3><span>Yesterday, now, and tomorrow. Which way this week’s water went</span></div><h4>Houses</h4><div class="t4">${Z.slice(0,4).map(tile).join('')}</div><h4>Outside</h4><div class="t4">${OUTS.map(tile).join('')}<p class="mu">By hand, no valve: FF Ext North, Front Field Extension, Pool Garden, Dahlia Garden, Glass South</p></div></article>`;
const LAP=lap('Houses & Fields',hd,`<div class="r1">${needs}<div class="md">${mapc}${over}</div>${zcard}</div>${quiet}${rows}${every}`,{place:'Overview',raw:1});
// ---- the phone
const NPH={...NL,10:'Pool',0:'Hill',4:'Glass East'};
const LEP={10:1,0:1,2:1,19:2,11:2,9:3,4:3,13:3,12:4,3:4,14:4,15:5,5:5,17:5,6:5,16:5};
// Towers and House B stand a little further left than on the Map, so Raspberries has room for its name
[17,6].forEach(g=>{const G=HIS.P[g];G[0][0]-=20;G[1].forEach(b=>b[1]-=20)});
const pmap=on=>farm(HIS.P,342,{on,n:{...NPH,17:'Towers'},x0:0,x1:501,y0:0,y1:762,top:20,deep:8,lev:LEP,tall:1});
const pr=(i,t,a,b,key)=>`<div class="pr">${no(i)}<p><b>${t}</b><b class="gr">${a}</b><small>${b}</small></p>${key}</div>`,pc=(t,b,key)=>`<div class="pr"><p><b>${t}</b><small>${b}</small></p>${k(key,'ap')}<span class="k sq">${ico('more',22,'currentColor',2.4)}</span></div>`;
const tabs3=`<div class="t3">${['This week','Feed','Clocks'].map((t,i)=>`<a class="${i?'':'on'}">${t}</a>`).join('')}</div>`;
const pz=(z,t,s_)=>`<div class="pz"><div class="f sb"><b>${t}</b>${way(z.w,42)}</div><div class="f sb"><b class="t20">${z.l?z.l+ar:''}${z.a}</b><small>${z.ww}</small></div><div class="f sb"><b class="${z.st=='Ideal'?'gr':'am'}">${z.st}${z.st=='Ideal'?' all week':''}</b><small>${s_}</small></div>${day(z,334)}</div>`;
const pH=(t,i,s_,b)=>`<article class="cd"><div class="ch" style="align-items:center"><h3>${t}</h3>${i?no(i,'p'):''}<span class="f">${s_}${ico('plus',18,C.mut,2.2)}</span></div>${b}</article>`;
const PH=phone('Houses',phead('Water','Thursday, July 8',k('205 offline, 2 waiting','w ho')),`<div class="bd" data-runs>${tabs3}
<article class="cd"><div class="ch"><h3>Needs you</h3></div>${pr(1,'7 outside zones','+45 to 60 min','Rain didn’t come<br>1 today, 6 on Saturday',k('Approve all','go b'))}${pr(2,'House A full size','+30 min','Fri, 6 am. 91° on Saturday',k('Approve','ap b'))}${pr(3,'House B pair','Refill both','New recipe, one reading<br>Today',k('Open the fill','ap b'))}
<div class="ch cv"><b>Carried over from last week</b><span>To do on Monday</span></div>${pc('Front fields Dosatron','Write its strength in','Strength saved')}${pc('Pool Garden tank','Did you refill it?','Filled it')}
<p class="f mu ck">${ico('tick',18,C.g4,3)}The rest checked today: nothing to do</p><div class="pr"><p><b>Waiting for 205</b><small>Hill Garden skips Friday, Berry Patch Large runs 20 min. They go when it’s back</small></p>${ico('r',20,C.mut)}</div></article>
<article class="cd pm">${seg(['Needs you','This week','Short or over'])}${pmap(-1)}${legend()}<div class="k4">${LY.map(l=>k(l[0])).join('')}</div></article>
${pH('House A',2,'Greenhouse #2',pz(Z[0],'Full size','57% on Friday')+pz(Z[1],'Cherry',''))}
${pH('House B',3,'Bags clock',pz(Z[2],'Cucumbers, sent Monday','')+pz(Z[3],'Peppers',''))}
${pH('Outside',1,'7 zones, 205 offline',`<div class="po">${OUTS.map(z=>way(z.w,42)).join('')}</div><p class="mu">1 more water, 6 less. 7 need you: no rain came</p>`)}
<p class="mu end">Approved Monday. Next: Monday, July 12</p></div>`,{time:'8:05'});
// a zone pressed on the map: its card comes up from the foot, the farm stays in sight above it
const P2=phone('Houses','',`<div class="under">${pmap(2)}</div><article class="cd up">${zTop(kx(''))}${zone(334,1)}${k('Approve 60 min today','go b wd')}<div class="k3">${k('Why this week')}${k('By hand')}${k('Meters 2')}</div></article>`,{time:'8:05'});
document.body.innerHTML=`<div class="all">${LAP}${PH}${P2}</div>`;
