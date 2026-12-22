/* Round 3. The page under it is the captured one (PAGES, from capture.py); this puts the new parts in and lets them be pressed. */
const EDGE='#5d7064',WALL='#eef2ea',INK='#13241c',MUTED='#586a60';
const COL={White:'#ffffff',Silver:'#c3cbd0',Black:'#2a3033',Green:'#4d7a56'};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const phone=()=>innerWidth<=860,nb=s=>s.replace(/(\d) (°F|am|pm|ft|mph|weeks|days)/g,'$1\u00a0$2').replace(/(January|February|March|April|May|June|July|August|September|October|November|December) (\d)/g,'$1\u00a0$2');
/* ── what the record says, house by house (docs/data/houses-climate-2026; hours in farm time, one later than the log) ── */
const REC={
 a:{on:'06-29',off:'08-17',last:'08-28',am:57,cool:'0.7',err:'1.9',wk:{'05-11':4,'05-18':4,'06-01':7,'06-08':11,'06-15':1,'06-22':3,'06-29':31,'07-06':10,'07-13':9,'07-20':7,'07-27':14,'08-03':33,'08-10':16,'08-17':6,'08-24':6}},
 b:{on:'06-08',off:'08-31',last:'09-10',am:37,cool:'0.2',err:'2.6',wk:{'05-11':6,'05-18':6,'06-01':5,'06-08':15,'06-15':5,'06-22':16,'06-29':48,'07-06':21,'07-13':14,'07-20':13,'07-27':16,'08-03':38,'08-10':21,'08-17':10,'08-24':21,'08-31':4,'09-07':6}}};
const DAYS={winter:{date:'2026-12-22',out:43,wind:'NW 7 mph',in:{a:56,b:67}},hot:{date:'2027-07-02',out:82,wind:'SW 8 mph',in:{a:95,b:94}},damp:{date:'2027-08-28',out:76,wind:'S 3 mph',dew:69,in:{a:74,b:75},idew:{a:70,b:69}}};
/* ── the state, one of its own for each day shown ── */
const cloth=(on,off)=>({color:'White',op:20,pos:'east',w:20,l:48,weave:'Knitted',rec:{on:'',off:''},now:{on,off},todo:false,said:'',err:''});
const doors=(n,s,an,as)=>({north:n,south:s,at:{north:an,south:as},o:9,c:16,t:70,e:'both',far:1,wide:8,high:8,last:null});
const house=(c,d)=>({c,d,has:{doors:true,cloth:true,screen:false},mesh:'mesh50',pick:'cloth',fold:{}});
const ST={winter:{a:house(cloth('',''),doors(0,0,'not changed today','not changed today')),b:house(cloth('',''),doors(0,0,'not changed today','not changed today'))},
 hot:{a:house(cloth('06-29',''),doors(1,0,'you, 9:10 am','you, 7:45 am')),b:house(cloth('06-08',''),doors(1,1,'you, 9:15 am','you, 9:15 am'))},
 damp:{a:house(cloth('06-29',''),doors(.5,0,'you, 9:05 am','you, 4:20 pm')),b:house(cloth('06-08',''),doors(0,0,'you, 4:25 pm','you, 4:25 pm'))}};
let day='winter',who='a',tab='gear',more=false,H,S,D;
const NAME={a:'House A',b:'House B'};
/* ── pictures in the equipment page's own hand ── */
const svg=(inner,w=72,cls='cl-art')=>`<svg viewBox="0 0 80 60" width="${w}" height="${w*.75}" aria-hidden="true" class="${cls}">${inner}</svg>`;
const ln=(d,c=EDGE,w=2)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const doorPic=(n,w)=>svg(`<path d="M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z" fill="${WALL}"/>`+ln('M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z')+
 `<rect x="26" y="26" width="28" height="30" fill="${n?'#dcebdc':'#fff'}"/>`+(n?`<path d="M31,56c0-9 2-14 4-17c2,3 3,9 3,17M38,56c0-12 1.500-18 3.500-21c2.500,4 3.500,11 3.500,21M46,56c0-8 1.500-12 3-14c2,3 2.500,7 2.500,14" fill="#4f8a5c"/>`:'')+
 [26-14*n,40+14*n].map(x=>`<rect x="${x}" y="25" width="14" height="31" rx="1.500" fill="#fff" stroke="${EDGE}" stroke-width="2"/>`).join('')+(n?'':ln('M37,40v5M43,40v5')),w);
const clothPic=w=>{const c=COL[S.color],e=S.pos!=='west',o=S.pos!=='east',band=d=>ln(d,EDGE,11)+ln(d,c,7.5);
 return svg(`<path d="M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z" fill="${WALL}"/>`+ln('M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56H8')+(o?band('M9,33C9.500,20 23,11 34,8'):'')+(e?band('M71,33C70.500,20 57,11 46,8'):''),w)};
const screenPic=w=>svg(`<rect x="14" y="6" width="52" height="48" rx="4" fill="${WALL}" stroke="${EDGE}" stroke-width="2"/>`+[22,30,38,46,54].map(x=>ln(`M${x+2},10V50`,'#9fb0a6',1.2)).join('')+[14,22,30,38,46].map(y=>ln(`M18,${y}H62`,'#9fb0a6',1.2)).join(''),w);
const ico=(d,x='')=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" class="cl-ico"><path d="${d}"/>${x}</svg>`;
const icoDoor=o=>ico(o?'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21M8 20V11H5.500M16 20V11H18.500':'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21M8 20V11H16V20M12 11V20');
const icoCloth=()=>ico('M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20H3','<path d="M14 5.200C17 6.500 19 8.500 19.700 11.500" stroke-width="4"/>');
/* ── what the cloth takes, from the sun's path over the arch ── */
const arch=(()=>{const P=[];for(let i=0;i<=24;i++){const t=i/24;P.push([2*(1-t)*t*11.6+t*t*13,(1-t)*(1-t)*15+2*(1-t)*t*12.6+t*t*5])}P.push([13,0]);return P})();
const segs=(()=>{let s=0;const o=[];for(let i=1;i<arch.length;i++){const a=arch[i-1],b=arch[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);o.push({s,L,n:[-dz/L,dx/L]});s+=L}return o})();
const covered=(g,side)=>S.pos!=='both'&&S.pos!==side?0:Math.max(0,Math.min(g.s+g.L,1.5+S.w)-Math.max(g.s,1.5))/g.L*S.l/48;
function light(h){const r=Math.PI/180,lat=41.6*r,dec=23.1*r,A=(h-12.77)*15*r,z=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(A),e=-Math.cos(dec)*Math.sin(A);if(z<=.02)return[0,0];const I=Math.exp(-.22/z);let t=0,k=0;for(const sd of[1,-1])for(const g of segs){const c=covered(g,sd>0?'east':'west')*S.op/100,f=(Math.max(0,sd*g.n[0]*e+g.n[1]*z)*I+.14*I*z**.4*(1+g.n[1])/2)*g.L;t+=f;k+=f*(1-c)}return[t,k]}
const course=()=>{const a=[];for(let h=5.5;h<=20;h+=.25){let x=0,y=0;for(let q=-3;q<=3;q++){const v=light(h+q*.25);x+=v[0]/7;y+=v[1]/7}a.push([h,x,y])}return a};
const cut=()=>{const a=course();return Math.round(100*(1-a.reduce((s,x)=>s+x[2],0)/a.reduce((s,x)=>s+x[1],0)))};
const clock=h=>h===12?'noon':(((Math.floor(h)+11)%12)+1)+(h%1?':30':'')+(h<12?' am':' pm');
/* ── the page's own parts ── */
const step=(a,text,down='Less',up='More')=>`<span class="cl-stepper"><button class="icon-btn" type="button" aria-label="${down}" data-a="st:${a}:-1">−</button><output class="cl-set-v">${text}</output><button class="icon-btn" type="button" aria-label="${up}" data-a="st:${a}:1">+</button></span>`;
const seg=(name,list,is,key)=>`<span class="seg cl-pick wide-seg" style="--n:${list.length>3?2:list.length}" role="group" aria-label="${name}">${list.map(([v,w,sw])=>`<button type="button" aria-pressed="${v===is}" data-a="set:${key}:${v}">${sw?`<i class="sw" style="background:${sw}"></i>`:''}${w}</button>`).join('')}</span>`;
const row=(name,why,part)=>`<div class="cl-set-r"><span><b class="row-name">${name}</b><span class="row-detail">${why||''}</span></span>${part}</div>`;
const fold=(id,name,says,fill)=>{const o=!!H.fold[id];return `<div class="cl-fold${o?' open':''}"><button class="cl-fold-h" type="button" aria-expanded="${o}" data-a="fold:${id}"><b class="row-name">${name}</b><span class="row-detail">${says}</span><svg viewBox="0 0 16 16" class="cl-chev" aria-hidden="true"><path d="${o?'M4 10l4-4 4 4':'M4 6l4 4 4-4'}"/></svg></button>${o?`<div class="cl-fold-b">${fill()}</div>`:''}</div>`};
const way=(d)=>`<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true"><path d="${d==='down'?'M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5':d==='up'?'M9.5 19V3M2.5 9.5L9.5 2.500L16.5 9.5':'M2.5 7.500H16.500M2.5 13.500H16.500'}" fill="none" stroke="currentColor" stroke-width="${d==='same'?3:4}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const eff=(d,cls,b,t)=>`<span class="cs-eff ${cls}">${way(d)}<b>${b}</b><em>${t}</em></span>`;
const btn=(a,w,cls='')=>`<button class="btn ${cls}" type="button" data-a="${a}">${w}</button>`;
const link=(a,w)=>`<button class="cl-link" type="button" data-a="${a}">${w}</button>`;
const head=(kind,name)=>`<header class="cl-gear-h"><b class="cl-gear-t">${name}</b>${H.has[kind]?btn('has:'+kind+':0','Not in this house','small quiet'):btn('has:'+kind+':1','Add it','small')}</header>`;
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const word=s=>MON[+s.slice(0,2)-1]+' '+(+s.slice(3)),short=s=>MON[+s.slice(0,2)-1].slice(0,3)+' '+(+s.slice(3)),ms=s=>Date.parse('2026-'+s+'T00:00Z');
const today=()=>DAYS[day].date.slice(5);
/* ── shade cloth ── */
const AX=()=>phone()?(who==='a'?['06-15','09-21']:['06-04','10-05']):['05-04','10-05'];
const at=s=>{const[a,b]=AX().map(ms);return(ms(s)-a)/(b-a)},pl=f=>`calc(38px + (100% - 76px) * ${f.toFixed(4)})`,inside=s=>at(s)>=0&&at(s)<=1,near01=s=>Math.max(0,Math.min(1,at(s)));
const isOn=()=>!!S.now.on&&!S.now.off,season=()=>day!=='winter',LATE='07-27',late=()=>isOn()&&ms(today())>ms(REC[who].off)&&season(),due=()=>season()&&!S.now.on&&ms(today())>=ms(REC[who].on)&&ms(today())<ms(REC[who].off);
const was26=k=>S.rec[k]||(k==='on'?LATE:'12-01');
function track(k){const was=was26(k),did=S.now[k],sug=REC[who][k],near=did||sug,gap=was?(near01(was)-at(near))*(phone()?202:480):0,hide=was&&Math.abs(gap)<(phone()?54:64);
 return `<div class="cs-tk" aria-hidden="true"><i class="cs-rail"></i>${was&&!hide?`<span class="cs-pl was" style="left:${pl(near01(was))}">${S.rec[k]?short(was):k==='on'?'late Jul':phone()?'late':'very late'}</span>`:''}${hide&&Math.abs(gap)>40?`<i class="cs-mk" style="left:${pl(near01(was))}"></i>`:''}${was&&!hide&&!did&&Math.abs(gap)>84?`<span class="cs-ar ${gap>0?'left':'right'}" style="left:calc(${pl(Math.min(near01(was),at(near)))} + 36px);right:calc(100% - ${pl(Math.max(near01(was),at(near)))} + 36px)"><s></s></span>`:''}<span class="cs-pl ${did?'did':'now'}" style="left:${pl(at(near))}">${short(near)}</span></div>`}
function dateRow(k){const y=season()?2027:2026,v=season()?S.now[k]:S.rec[k],wk=S.rec[k]||k==='on'?Math.round((ms(REC[who][k])-ms(was26(k)))/6048e5):null;
 const rel=wk===null?'2026’s came off very late':wk?`${S.rec[k]?'':'about '}${Math.abs(wk)} week${Math.abs(wk)===1?'':'s'} ${wk<0?'earlier':'later'} than 2026`:'the same week as 2026';
 const note=S.err===k?'<span class="row-detail bad">That is before it went on.</span>':`<span class="row-detail">${nb(S.now[k]?`Scout said ${word(REC[who][k])}`:!season()&&!S.rec[k]?(k==='on'?'late July; type the day if you find it':'very late; the day was not written down'):rel)}</span>`;
 return `<div class="dr"><div class="dr-t"><b>${k==='on'?'Put on':'Take off'}</b><label>${y}<input class="field" type="date" data-date="${k}" min="${y}-04-01" max="${y}-12-15" value="${v?y+'-'+v:''}" aria-label="${k==='on'?'Put on':'Taken off'} in ${y}"></label>${note}</div>${track(k)}</div>`}
/** Scout's word on the cloth for the day the page shows: what to do, and why. */
function clothSays(){const r=REC[who],n=Math.round((ms(today())-ms(r.off))/864e5);
 if(late())return{say:'Take the cloth off now.',why:`It is ${n} day${n===1?'':'s'} past ${word(r.off)}. The hot weeks are over, and it still takes ${cut()}% of the light.`,on:1};
 if(isOn())return{say:`Take it off about ${word(r.off)}.`,why:`That is after the last week of 2026 with 12 or more hours at 90 °F. Scout checks the forecast and moves the day if the heat lasts.`};
 if(due())return{say:'Put the cloth on now.',why:`The hot weeks began ${word(r.on)} in 2026.`,on:1};
 if(S.now.on)return null;
 return{say:`Put it on ${word(r.on)}. Take it off ${word(r.off)}.`,why:`From the first to the last week of 2026 with 12 or more hours at 90 °F. In 2026 it stayed up until very late: after ${word(r.last)} no hour reached 90 °F, so from then on it only cost light.`}}
function weeks(){const r=REC[who],w=Object.entries(r.wk).filter(([s])=>inside(s)),[a,b]=AX().map(ms),wide=7*864e5/(b-a);
 return `<div class="wk" role="img" aria-label="${NAME[who]}, hours at 90 °F or more in each week of 2026; the most was ${Math.max(...Object.values(r.wk))}"><i class="cs-band" style="left:${pl(at(r.on))};right:calc(100% - ${pl(at(r.off))})"></i>${w.map(([s,v])=>`<u class="${v>=12?'hot':''}" style="left:calc(${pl(at(s))} + 1px);width:calc((100% - 76px) * ${wide.toFixed(4)} - 2px);height:${(v*1.08).toFixed(1)}px">${v>=12&&(!phone()||!w.some(([q,z])=>q!==s&&Math.abs(ms(q)-ms(s))<=7*864e5&&z>v))?`<i>${v}</i>`:''}</u>`).join('')}<span class="base"></span>${[['06-01','June'],['07-01','July'],['08-01','August'],['09-01','Sept']].filter(([s])=>inside(s)).map(([s,t])=>`<span class="mo" style="left:${pl(at(s))}">${t}</span>`).join('')}</div>`}
function curve(){const a=course(),w=phone()?300:380,h=112,B=20,m=Math.max(...a.map(v=>v[1])),x=q=>(q-5.5)/14.5*w,y=v=>h-B-v/m*(h-B-6),p=i=>a.map((v,j)=>(j?'L':'M')+x(v[0]).toFixed(1)+' '+y(v[i]).toFixed(1)).join('');
 return `<svg class="cl-chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Light on the crop through a clear July day: gray is what the cloth takes"><path d="${p(2)}L${w} ${h-B}L0 ${h-B}Z" fill="#f8ecc9"/><path d="${p(1)}${[...a].reverse().map(v=>'L'+x(v[0]).toFixed(1)+' '+y(v[2]).toFixed(1)).join('')}Z" fill="#a9b5ae"/><path d="${p(2)}" fill="none" stroke="#c98a0b" stroke-width="2.5"/><path d="M0 ${h-B}H${w}" stroke="${INK}" stroke-opacity=".2"/>${[7,10,13,16,19].map(q=>`<text x="${x(q)}" y="${h-4}" font-size="13" fill="${MUTED}" text-anchor="middle">${clock(q)}</text>`).join('')}</svg>`}
/** Which side does the most: the share of the hot hours that came while the sun was on it. */
function sideSay(){const am=REC[who].am,h=NAME[who];
 if(S.pos==='both')return `Both sides cover the whole day, for twice the light. ${am>50?`One piece on the east covers ${am}% of the hot hours`:`One piece on the west covers ${100-am}% of the hot hours`}.`;
 const best=am>50?'east':'west',n=S.pos==='east'?am:100-am;
 return S.pos===best?`${best==='east'?'East':'West'} is the better side${Math.abs(am-50)<10?', by a little':''}: ${n}% of ${h}’s hours at 90 °F or more came ${best==='east'?'before':'after'} 1 pm.`:`The same piece does more on the ${best}: only ${n}% of ${h}’s hours at 90 °F or more came ${S.pos==='east'?'before':'after'} 1 pm.`}
function stand(){const on=isOn();let b,t='',k='';
 if(S.said)return `<div class="stand"><i class="cl-dot ok"></i><span class="done-w" role="status" style="color:var(--ink)">${nb(S.said)}${link('undo','Undo')}</span></div>`;
 if(!season()){b='Off';t='for the winter'}
 else if(on){b=nb('On since '+word(S.now.on));if(late())t='late coming off';k=btn('today:off','Took it off today',late()?'small primary':'small')}
 else{b=S.now.off?nb('Off since '+word(S.now.off)):'Off';if(due())t='late going on';k=btn('today:on','Put it on today','small')}
 return `<div class="stand"><i class="cl-dot ${late()||due()?'watch':on?'ok':''}"></i><b>${b}</b><span>${t}</span>${k}</div>`}
function todo(){const r=REC[who],l=[['on',r.on],['off',r.off]].filter(([k])=>!S.now[k]&&!(k==='on'&&season()));
 if(!l.length||late())return '';const d=l.map(([,s])=>word(s)).join(' and ');
 return `<div class="dr-foot">${S.todo?`<span class="done-w" role="status">${nb('On To do for '+d)}${link('todo','Undo')}</span>`:btn('todo',l.length>1?'Put both dates on To do':nb(`Put ${d} on To do`),'primary')}<span class="cl-cap">Scout checks the forecast a week ahead, then reminds you on this page and in Tasks until you write it down.</span></div>`}
function clothEditor(){if(!H.has.cloth)return `<section class="cl-gear-e mine">${head('cloth','Shade cloth')}</section>`;
 const c=cut(),r=REC[who],says=clothSays();
 const trade=`<div class="lit"><div class="trade">${eff('down','more',c+'%','of a clear July day’s light')}${eff('same','none','Not seen','any cooling of the air, in 2026')}</div>${curve()}<p>${nb(`After the cloth went on, ${NAME[who]}’s mornings were ${r.cool} °F cooler, give or take ${r.err}: too little to tell from none. Leaves and fruit may run cooler in its shade; nothing measured that.`)}</p></div>`;
 const set=`<div class="left"><div class="set1">${phone()?'<div class="hpic" aria-hidden="true"></div>':''}
 ${row('Side','',seg('Side',[['west','West'],['both','Both'],['east','East']],S.pos,'pos'))}<p class="cl-cap" style="margin:0 0 8px">${nb(sideSay())}</p>
 ${row('Color',['White','Silver'].includes(S.color)?'turns heat away':'soaks up heat',seg('Color',Object.keys(COL).map(k=>[k,k,COL[k]]),S.color,'color'))}
 ${row('Shade','',step('op',S.op+'%'))}</div>
 <div class="folds">${fold('size','Size and weave',nb(`${S.w} × ${S.l} ft, ${S.weave.toLowerCase()}`),()=>row('Width','down from the roof vent',step('w',S.w+' ft','Narrower','Wider'))+row('Length','',step('l',S.l+' ft','Shorter','Longer'))+row('Weave','',seg('Weave',[['Knitted','Knitted'],['Woven','Woven'],['Aluminized','Aluminized']],S.weave,'weave')))}</div></div>`;
 const dates=`<div class="dates cs">${says?`<div class="says"><b class="ans">${nb(says.say)}</b><p>${nb(says.why)}</p></div>`:''}<div class="dates-h"><b class="row-name">Scout’s dates</b><span class="cl-cap"><i class="dot was"></i>2026 <i class="dot now"></i>suggested${S.now.on?' <i class="dot did"></i>done':''}</span></div>${dateRow('on')}${dateRow('off')}
 <div class="dr"><div class="dr-t"><b class="whole">Hours at 90 °F or more</b><span class="row-detail">each week of 2026, suggested from the first week of 12 to the last${phone()?'':'. June 9 to 11 were not read'}</span></div>${weeks()}</div>${todo()}</div>`;
 return `<section class="cl-gear-e mine">${head('cloth','Shade cloth')}${stand()}${dates}${phone()?trade+set:`<div class="two">${set}${trade}</div>`}</section>`}
/* ── doors ── */
const ENDS=['north','south'],state=n=>n===1?'open':n?'half open':'shut',any=()=>D.north+D.south>0,cap=t=>t[0].toUpperCase()+t.slice(1);
const doorWord=()=>D.north===D.south?'both '+state(D.north):!D.north?'south '+state(D.south):!D.south?'north '+state(D.north):`north ${state(D.north)}, south ${state(D.south)}`;
/** One answer for the day the page shows: what to do, why, what it does, and the press that writes it down. */
function advice(){const q=DAYS[day],i=q.in[who],to=day==='hot'?1:0,miss=ENDS.filter(e=>D[e]!==to),w=miss[0],two=miss.length===2,mark=miss.length?(two?'Mark both ':'Mark it ')+(to?'open':'shut'):'';
 if(day==='hot'){const t=`${q.out} °F outside, ${i} °F inside`,water=['up','more','More water used','check the soil before the midday run'],cool=['down','less','Cooler','with a breeze from end to end'];
  if(!miss.length)return{say:'Leave both open until about 4 pm.',why:t+', and a light breeze goes through.',e:[water]};
  return{say:two?(any()?'Open both doors all the way.':'Open both doors now.'):D[w]?`Open the ${w} door the rest of the way.`:`Open the ${w} door too.`,why:t+(any()&&!D[w]&&!two?'. One door trades air at its own end only; two let the breeze through.':', and a light breeze from the southwest.'),e:[cool,water],set:1,mark}}
 if(day==='damp'){const s=`The air outside is as wet as the air inside (dew point ${q.dew} °F against ${q.idew[who]} °F), so an open door does not dry the house.`;
  return miss.length?{say:two?'Shut both doors.':`Shut the ${w} door.`,why:s,e:[['down','less','Leaf mold risk','the house stays warmer than the air outside, so leaves stay drier']],set:0,mark}:{say:'Keep both shut tonight.',why:s,e:[]}}
 const g='Gusts to 60 mph are forecast from Thursday, 7 am.';
 return miss.length?{say:two?'Shut both doors now.':`Shut the ${w} door now.`,why:`${q.out} °F outside. ${g}`,e:[['down','less','Less gas','the house can hold its heat']],set:0,mark}:{say:'Keep both shut. Latch them by Wednesday night.',why:g,e:[]}}
const unit=(e,w)=>`<section class="cl-unit ${D[e]?'on':'shut'}" data-id="door-${e}"><header>${doorPic(D[e],w||72)}<div><b class="cl-unit-n">${cap(e)} door</b><span class="cl-unit-s">${cap(state(D[e]))}</span><small>${nb(D.at[e])}</small></div></header><div class="cl-rock three${D[e]===1?'':D[e]?' half':' off'}" role="group" aria-label="${e} door"><i class="cl-rock-k" aria-hidden="true"></i>${[[1,'Open','auto'],[.5,'Half',''],[0,'Shut','off']].map(([v,t,c])=>`<button type="button" class="${c}" aria-pressed="${D[e]===v}" data-a="door:${e}:${v}">${t}</button>`).join('')}</div></section>`;
const air=c=>(Math.round(88*c*D.wide*D.high*5/1000)*1000).toLocaleString('en-US');
const usual=()=>nb(`${D.e==='both'?'Both':D.e==='north'?'North':'South'} ${state(D.far)} ${clock(D.o)} to ${clock(D.c)}, on days over ${D.t} °F`);
function doorEditor(){if(!H.has.doors)return `<section class="cl-gear-e mine">${head('doors','Doors')}</section>`;
 if(H.has.screen)return `<section class="cl-gear-e mine"><header class="cl-gear-h"><b class="cl-gear-t">Doors</b></header><p>This house has a bug screen, so its doors stay shut. There is no switch, no usual day and no advice to open them.</p></section>`;
 const a=advice(),q=DAYS[day],kinds=[['hot','Hot day','Both open by 9 am, shut about 4 pm.'],['damp','Damp night','Both shut, unless the air outside is drier.'],['winter','Cold night','Both shut. An open door can look like a heater fault.'],['wind','Wind','Both latched when gusts pass 35 mph.']].filter(([k])=>k!==day);
 return `<section class="cl-gear-e mine">${head('doors','Doors')}<div class="two"><div class="left"><div class="pair2">${unit('north',phone()?40:60)}${unit('south',phone()?40:60)}</div>${phone()?'':folds()}</div>
 <div class="lit"><b class="ans">${nb(a.say)}</b><p>${nb(a.why)}</p>${a.e.length?`<div class="effs">${a.e.map(x=>eff(...x)).join('')}</div>`:''}${D.last?`<span class="done-w" role="status">Written down.${link('undoor','Undo')}</span>`:a.mark?btn('mark:'+a.set,a.mark,'primary'):''}<div class="folds">${fold('other','On other days','',()=>`<dl class="odd" style="margin:0">${kinds.map(([,n,t])=>`<dt>${n}</dt><dd>${nb(t)}</dd>`).join('')}</dl>`)}</div></div>${phone()?folds():''}</div></section>`;
 function folds(){return `<div class="folds">${fold('usual','Usual day',usual(),()=>row('Doors','',seg('Which doors',[['both','Both'],['north','North'],['south','South']],D.e,'ends'))+row('How far','',seg('How far',[['0.5','Half'],['1','All the way']],String(D.far),'far'))+row('Open at','',step('o',clock(D.o),'Earlier','Later'))+row('Shut at','',step('c',clock(D.c),'Earlier','Later'))+row('Only over','outside',step('t',D.t+'°F','Lower','Higher'))+'<p class="cl-cap" style="margin:8px 0 0">Counted as open in these hours until you press a switch. Wind, or a night under 40°F, counts them as shut. Nothing here moves a door.</p>')}${fold('opening','Size when open',nb(`${D.wide} ft wide, ${D.high} ft high`),()=>row('Width','both leaves slid back',step('wide',D.wide+' ft','Narrower','Wider'))+row('Height','',step('high',D.high+' ft','Lower','Higher'))+`<p class="cl-cap" style="margin:8px 0 0">${nb(`Half open is counted as ${D.wide/2} ft. In a 5 mph breeze both doors open move about ${air(.25)} to ${air(.6)} cfm, an estimate; the shutter fan moves 2,697.`)}</p>`)}</div>`}}
/* ── bug screen ── */
const MESH={mesh50:['50 mesh','Over 40%','Holes of 0.010 × 0.031 in. keep out cucumber beetles. Aphids and thrips can still get in, and larger beneficials such as lady beetles cannot, so releases matter more here.'],mesh25:['25 mesh','40%','Holes of 0.028 × 0.038 in. keep out cucumber beetles and let more air through. Aphids and thrips can still get in.'],thrips:['Thrips net','Up to 85%','Holes of 0.006 in. keep out thrips and everything larger, at a heavy cost in air.']};
const screenEditor=()=>`<section class="cl-gear-e mine">${head('screen','Bug screen')}${H.has.screen?`${row('Net','over the roll-up sides',seg('Net',Object.keys(MESH).map(k=>[k,MESH[k][0]]),H.mesh,'mesh'))}<div class="lit"><div class="cs-im">${eff('down','more',MESH[H.mesh][1],'less air through the roll-up sides')}</div><p>${MESH[H.mesh][2]}</p><p>Dust closes the holes: rinse the net from the inside.</p></div><p class="cl-cap">Permanent, so it has no dates. The doors are counted as shut from now on.</p>`:'<p>For a house like the new cuke house, with a net built in to keep out cucumber beetles. Its doors then stay shut, and its openings count for less air.</p>'}</section>`;
/* ── into the page ── */
const tile=(kind,art,name,a,b)=>`<button class="cl-gear-b mine ${H.has[kind]?'':'none'}" type="button" data-kind="${kind}" data-a="pick:${kind}" aria-expanded="${H.pick===kind}">${art}<b>${name}</b><small>${H.has[kind]?a:'Not in this house'}</small>${H.has[kind]&&b?`<small class="cl-gear-n">${b}</small>`:''}</button>`;
const doorSay=()=>H.has.screen?'Shut: bug screen':any()&&D.north&&D.south&&D.north!==D.south?'One open, one half':cap(doorWord());
const clothSay=()=>isOn()?nb('On since '+short(S.now.on)):'Off now';
function gear(root){const g=$('.cl-gear',root);if(!g)return;$$('.mine,.cl-gear-e',g).forEach(e=>e.remove());
 const show=k=>H.has[k]||more||H.pick===k,t=(show('doors')?tile('doors',doorPic(H.has.screen?0:Math.max(D.north,D.south)),'Doors × 2','Worked by hand',doorSay()):'')+(show('cloth')?tile('cloth',clothPic(),'Shade cloth',clothSay(),nb(`${S.color} ${S.op}%, ${S.pos==='both'?'both sides':S.pos}`)):'')+(show('screen')?tile('screen',screenPic(),'Bug screen','Permanent',MESH[H.mesh][0]):'');
 g.insertAdjacentHTML('afterbegin',t);const cols=getComputedStyle(g).gridTemplateColumns.split(' ').length,ed=H.pick==='cloth'?clothEditor():H.pick==='doors'?doorEditor():H.pick==='screen'?screenEditor():'';
 if(ed){const i=[...g.children].findIndex(e=>e.dataset.kind===H.pick),last=g.children[Math.min((Math.floor(i/cols)+1)*cols,g.children.length)-1];last.insertAdjacentHTML('afterend',ed)}
 const m=$('[data-at=moreall]',root);if(m){m.textContent=more?'Hide unused':'Add equipment';m.dataset.a='more'}
 const box=$('.hpic',root),fs=$$('.fs-h',root)[who==='a'?0:1];
 if(box&&fs){const c=fs.cloneNode(true);c.removeAttribute('style');c.style.setProperty('--w1','1px');box.append(c);const v=$('.fs-fx',c),k=300/parseFloat(v.style.width);c.style.transform=`scale(${k.toFixed(3)})`;const l=parseFloat(v.style.left)+parseFloat(v.style.width)/2,tp=parseFloat(v.style.top)+parseFloat(v.style.height)/2;c.style.left=`calc(50% - ${l*k}px)`;c.style.top=`${88-tp*k}px`;c.style.opacity=1}}
function controls(root){const u=$('.cl-units',root);if(!u)return;$$('.byhand',u).forEach(e=>e.remove());const k=H.has.screen||!H.has.doors?0:ENDS.filter(e=>D[e]).length;
 if(!H.has.screen&&H.has.doors)$$(':scope > .cl-unit',u).pop().insertAdjacentHTML('afterend',`<div class="byhand"><b>Worked by hand</b><div class="pair2">${unit('north',phone()?40:60)}${unit('south',phone()?40:60)}</div></div>`);
 const c=$('.cl-shut',root);if(!c)return;const s=$('small',c),b=$('b',c);s.dataset.was=s.dataset.was||s.textContent;b.dataset.was=b.dataset.was||b.textContent;const o1=D.north?'north':'south',w=k===2?'both doors':`the ${o1} door`,done=c.classList.contains('done');
 b.textContent=k&&done?'Vents and louvers are closed':b.dataset.was;s.textContent=!k?s.dataset.was:done?`${k===2?'Both doors are':'The '+o1+' door is'} still open. Shut by hand`:`${s.dataset.was}. Shut ${w} by hand`;s.style.color=k&&done?'var(--flag-deep)':'';s.style.fontWeight=k&&done?600:''}
function all(root){for(const id of['a','b']){use(id);const w=who;who=id;const c=$(`.cl-card[data-id=${id}]`,root);if(!c){who=w;continue}$$('.hand,.do1',c).forEach(e=>e.remove());const a=advice(),k=any(),cs=clothSays(),W=D.north===D.south?(k?'Both doors '+state(D.north):'Doors shut'):!D.north?'South door '+state(D.south):!D.south?'North door '+state(D.north):'Doors open, one half';
  c.insertAdjacentHTML('beforeend',`<div class="cl-eqs hand"><button class="cl-eq ${k?'on':''}" type="button" data-a="go:${id}:doors">${icoDoor(k)}${W}</button><button class="cl-eq ${isOn()?'on':''}" type="button" data-a="go:${id}:cloth">${icoCloth()}${isOn()?'Shade cloth on':'Shade cloth off'}</button></div>${a.mark?`<p class="cl-clash do1">${link('go:'+id+':doors',nb(a.say.replace(/\.$/,'')))}</p>`:''}${cs&&cs.on?`<p class="cl-clash do1">${link('go:'+id+':cloth',cs.say.replace(/\.$/,''))}</p>`:''}`);who=w}use(who)}
/* ── the cloth and the open door on the page's own house: its projection, js/climatescene.js ── */
const P=30*Math.PI/180,Q=13*Math.PI/180,PX=(x,y,z)=>x*Math.cos(P)-z*Math.sin(P),PY=(x,y,z)=>-y*Math.cos(Q)+(x*Math.sin(P)+z*Math.cos(P))*Math.sin(Q),pt=p=>PX(...p).toFixed(2)+' '+PY(...p).toFixed(2);
function drawOn(s,lies){$$('.hs-add',s).forEach(e=>e.remove());const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('class','hs-add');
 const E=PROF,strip=sd=>{let a=0;const o=[];for(let i=0;i<E.length;i++){if(i)a+=Math.hypot(E[i][0]-E[i-1][0],E[i][1]-E[i-1][1]);if(a>=3.4&&a<=3.4+S.w)o.push([sd*E[i][0],E[i][1]])}return o};
 let h='';const l=S.l/2;if(lies&&S.pos!=='west'){const q=strip(1),d='M'+q.map(p=>pt([p[0],p[1],l])).join('L')+'L'+[...q].reverse().map(p=>pt([p[0],p[1],-l])).join('L')+'Z';h+=`<path d="${d}" fill="${COL[S.color]}" fill-opacity="${(.72+S.op/260).toFixed(2)}" stroke="${INK}" stroke-opacity=".55" stroke-width=".16"/>`;for(let z=-l+6;z<l;z+=6)h+=`<path d="M${q.map(p=>pt([p[0],p[1],z])).join('L')}" fill="none" stroke="${S.color==='Black'?'#fff':INK}" stroke-opacity=".14" stroke-width=".12"/>`}
 if(lies&&S.pos!=='east'){const q=strip(-1);h+=`<path d="M${q.map(p=>pt([p[0],p[1],24.1])).join('L')}" fill="none" stroke="${INK}" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/><path d="M${q.map(p=>pt([p[0],p[1],24.1])).join('L')}" fill="none" stroke="${COL[S.color]}" stroke-width=".62" stroke-linecap="round"/>`}
 if(D.south&&!H.has.screen){const R=(a,b,f,e='')=>`<path d="M${[[a,.1,24.1],[b,.1,24.1],[b,7.9,24.1],[a,7.9,24.1]].map(pt).join('L')}Z" fill="${f}" ${e}/>`;const g2=5*D.south;h+=R(-g2,g2,'#7fa787');for(const v of D.south===1?[-3,0,3]:[-1.1,1.1])h+=`<path d="M${[[v-1.2,.1,24.1],[v-.9,3.6,24.1],[v,6,24.1],[v+.9,3.6,24.1],[v+1.2,.1,24.1]].map(pt).join('L')}Z" fill="#4f8a5c"/>`;h+=R(-4.6-g2,-g2,'#fbfdfc','stroke="#8d9b93" stroke-width=".14"')+R(g2,4.6+g2,'#fbfdfc','stroke="#8d9b93" stroke-width=".14"')}
 g.innerHTML=h;s.append(g)}
/* ── what is on screen ── */
const use=id=>{H=ST[day][id];S=H.c;D=H.d};
const size=()=>phone()?'p':innerWidth>=1500?'w':'d';let shown='';
function fit(){const card=$('.cl-house');if(!card)return;const hd=$('#clHead').getBoundingClientRect(),tm=$('#clTime').getBoundingClientRect(),R=$('.cl').getBoundingClientRect(),full=innerWidth<=720,gap=12,set=(n,v)=>card.style.setProperty(n,Math.round(v)+'px');set('--stage-t',full?R.top:hd.bottom+gap);set('--stage-l',hd.left);set('--stage-w',hd.width);set('--time-h',innerHeight-tm.top);const pic=$('.cl-pic'),sc=$('#clScene.open');if(pic&&sc&&innerWidth>860){const r=pic.getBoundingClientRect(),hs=$('.fs-hs',sc),h0=+(sc.dataset.h0||(sc.dataset.h0=parseFloat(sc.style.height)));Object.assign(sc.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});for(const e of $$('.fs-sky,.fs-field,.fs-trw,.fs-hs,.cl-labs,#clLabs',sc))e.style.translate=`0 ${Math.max(-60,(r.height-h0)/2)}px`;$('.fs-stage',sc).style.background='linear-gradient('+(day==='damp'?'#0d1230 50%,#17324b 50%':'#539ee7 50%,#6fae4e 50%')+')'}}
function show(keep){const key=`${day}-${size()}-${tab==='all'?'all':who+'-'+tab}`,box=()=>$('.cl-scroll:not([hidden])')||$('.cl'),y=keep&&box()?box().scrollTop:0,f=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.a;
 if(shown!==key){const c=PAGES[key];document.body.innerHTML=c.html;document.body.className=c.cls+' drawn';for(const[k,v]of Object.entries(c.data))document.body.dataset[k]=v;shown=key;$$('.arrive').forEach(e=>e.classList.remove('arrive'));fit()}
 use(who);const root=document.body;({gear,controls,all})[tab](root);
 const fx=$$('svg.fs-fx');['a','b'].forEach((id,i)=>{use(id);const lies=H.has.cloth&&(isOn()||(tab==='gear'&&id===who&&H.pick==='cloth'));if(fx[i])drawOn(fx[i],lies)});use(who);const hp=$('.hpic .fs-fx');if(hp)drawOn(hp,true);
 const cap=$('#clCap');if(cap&&tab!=='all'&&!phone()){cap.dataset.was=cap.dataset.was||cap.textContent;cap.textContent=tab==='gear'&&H.pick==='cloth'&&!isOn()?'Off now. Shown as it would lie':cap.dataset.was}
 if(box())box().scrollTop=y;if(f){const e=$(`[data-a="${f}"]`);if(e)e.focus({preventScroll:true})}}
const go=(id,t,pick)=>{if(id)who=id;tab=t;use(who);if(pick)H.pick=pick;show(false);if(pick){const e=$(`[data-kind=${pick}]`);if(e&&box2())box2().scrollTop+=e.getBoundingClientRect().top-box2().getBoundingClientRect().top-12}};
const box2=()=>$('.cl-scroll:not([hidden])');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function act(a){const[k,x,y]=a.split(':');
 if(k==='go')return go(x,'gear',y);
 if(k==='more')more=!more;else if(k==='pick')H.pick=H.pick===x?'':x;else if(k==='has'){H.has[x]=y==='1';if(y==='0'&&!more)H.pick=''}
 else if(k==='fold')H.fold[x]=!H.fold[x];
 else if(k==='door'){D[x]=+y;D.at[x]='you, just now';D.last=null}
 else if(k==='mark'){D.last={n:D.north,s:D.south,at:{...D.at}};for(const e of['north','south'])if(D[e]!=+x){D[e]=+x;D.at[e]='you, just now'}}
 else if(k==='undoor'){D.north=D.last.n;D.south=D.last.s;D.at=D.last.at;D.last=null}
 else if(k==='today'){S.back={...S.now};if(x==='off'){S.now.off=today();S.said=`Written down: off ${word(today())}.`}else{S.now={on:today(),off:''};S.said=`Written down: on ${word(today())}.`}}
 else if(k==='undo'){S.now=S.back;S.said=''}
 else if(k==='todo')S.todo=!S.todo;
 else if(k==='st'){const by=+y;if(x==='op')S.op=clamp(S.op+5*by,10,70);else if(x==='w')S.w=clamp(S.w+2*by,4,20);else if(x==='l')S.l=clamp(S.l+12*by,12,48);else if(x==='t')D.t=clamp(D.t+5*by,45,90);else if(x==='high')D.high=clamp(D.high+by,6,12);else if(x==='wide')D.wide=clamp(D.wide+by,3,16);else if(x==='o')D.o=clamp(D.o+.5*by,5,D.c-1);else D.c=clamp(D.c+.5*by,D.o+1,21)}
 else if(k==='set'){if(x==='ends')D.e=y;else if(x==='far')D.far=+y;else if(x==='mesh')H.mesh=y;else{S[x]=y;if(x==='weave'&&y==='Aluminized')S.color='Silver';if(x==='color'&&y!=='Silver'&&S.weave==='Aluminized')S.weave='Knitted'}}
 show(true)}
const tell=m=>parent!==window&&parent.postMessage({say:m},'*');
document.addEventListener('click',e=>{const b=e.target.closest('button,a,.cl-card,.lab');if(!b)return;e.preventDefault();const d=b.dataset,w=(b.getAttribute('aria-label')||b.textContent).trim();
 if(d.a)return act(d.a);
 if(d.hook==='climate-tab-gear'||d.hook==='climate-tab-controls')return go('',d.hook.slice(12));
 if(d.hook==='climate-close'||w==='All houses')return go('','all');
 const c=e.target.closest('.cl-card,.lab');if(c&&(c.dataset.id==='a'||c.dataset.id==='b'))return go(c.dataset.id,'gear');
 if(!e.target.closest('.cl-pilot,.top,header.top')&&/^House [AB]$/.test(w))return go(w.endsWith('A')?'a':'b',tab==='all'?'gear':tab);
 tell('Not part of this drawing')});
document.addEventListener('change',e=>{const k=e.target.dataset.date;if(!k)return;const v=e.target.value,y=season()?'2027':'2026';if(v&&(v<`${y}-04-01`||v>`${y}-12-15`))return;const o=season()?S.now:S.rec,m=v.slice(5),n={...o,[k]:m};S.err='';if(n.on&&n.off&&n.off<n.on)S.err=k;else{o[k]=m;S.said=''}show(true)});
addEventListener('message',e=>{if(e.data&&e.data.day){day=e.data.day;show(true)}});
let last=size();addEventListener('resize',()=>{if(size()!==last){last=size();show(true)}else fit()});go('a','gear','cloth');
