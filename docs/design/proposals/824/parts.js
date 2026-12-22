const EDGE='#5d7064',WALL='#eef2ea',AIR='#8fb9cf',SHADEC='#cfd8ce',GO='#15803d',HOT='#c2501a',MUTED='#647069',INK='#13241c';
const COL={White:'#ffffff',Silver:'#c3cbd0',Black:'#2a3033',Green:'#4d7a56'};
const S={color:'White',op:20,pos:'east',w:20,l:48,weave:'Knitted',onNow:false,offAt:'',why:false};
const U={o:9,c:16,t:70,e:'both'},D={north:true,south:false,at:{north:'9:10 am',south:'7:45 am'}};let sky='hot',pick='cloth',screen='',tab='gear',more=false;
const phone=()=>innerWidth<=860,$=(s,r=document)=>r.querySelector(s),nb=s=>s.replace(/(\d) (°F|am|pm|ft)/g,'$1\u00a0$2');
const HOTW={'05-11':4,'05-18':4,'06-01':7,'06-08':11,'06-15':1,'06-22':3,'06-29':31,'07-06':10,'07-13':9,'07-20':7,'07-27':14,'08-03':33,'08-10':16,'08-17':6,'08-24':6};
/* ── pictures in the equipment page's own hand ── */
const svg=(inner,w=72,cls='cl-art')=>`<svg viewBox="0 0 80 60" width="${w}" height="${w*.75}" aria-hidden="true" class="${cls}">${inner}</svg>`;
const ln=(d,c=EDGE,w=2)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const doorPic=(n,w)=>svg(`<path d="M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z" fill="${WALL}"/>`+ln('M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z')+
 `<rect x="26" y="26" width="28" height="30" fill="${n?'#dcebdc':'#fff'}"/>`+(n?`<path d="M31,56c0-9 2-14 4-17c2,3 3,9 3,17M38,56c0-12 1.500-18 3.500-21c2.500,4 3.500,11 3.500,21M46,56c0-8 1.500-12 3-14c2,3 2.500,7 2.500,14" fill="#4f8a5c"/>`:'')+
 [[-1,n?12:26],[1,n?54:40]].map(([,x])=>`<rect x="${x}" y="25" width="14" height="31" rx="1.500" fill="#fff" stroke="${EDGE}" stroke-width="2"/>`).join('')+(n?'':ln('M37,40v5M43,40v5')),w);
const clothPic=w=>{const L='M8,56V32C8,18 24,9 40,6',R='M40,6C56,9 72,18 72,32V56',c=COL[S.color],e=S.pos!=='west',o=S.pos!=='east';
 const band=(d)=>ln(d,EDGE,11)+ln(d,c,7.500);
 return svg(`<path d="M8,56V32C8,18 24,9 40,6C56,9 72,18 72,32V56Z" fill="${WALL}"/>`+ln(L+'C56,9 72,18 72,32V56H8')+(o?band('M9,33C9.500,20 23,11 34,8'):'')+(e?band('M71,33C70.500,20 57,11 46,8'):''),w)};
const screenPic=w=>svg(`<rect x="14" y="6" width="52" height="48" rx="4" fill="${WALL}" stroke="${EDGE}" stroke-width="2"/>`+[22,30,38,46,54].map(x=>ln(`M${x+2},10V50`,'#9fb0a6',1.200)).join('')+[14,22,30,38,46].map(y=>ln(`M18,${y}H62`,'#9fb0a6',1.200)).join(''),w);
/* ── what the cloth takes, from the sun's path over the arch ── */
const arch=(()=>{const P=[];for(let i=0;i<=24;i++){const t=i/24;P.push([2*(1-t)*t*11.6+t*t*13,(1-t)*(1-t)*15+2*(1-t)*t*12.6+t*t*5])}P.push([13,0]);return P})();
const segs=(()=>{let s=0;const o=[];for(let i=1;i<arch.length;i++){const a=arch[i-1],b=arch[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);o.push({s,L,n:[-dz/L,dx/L]});s+=L}return o})(),HALF=segs.reduce((a,g)=>a+g.L,0);
const covered=(g,side)=>S.pos!=='both'&&S.pos!==side?0:Math.max(0,Math.min(g.s+g.L,1.5+S.w)-Math.max(g.s,1.5))/g.L*S.l/48;
function light(h){const r=Math.PI/180,lat=41.6*r,dec=23.1*r,H=(h-12.77)*15*r,z=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H),e=-Math.cos(dec)*Math.sin(H);if(z<=.02)return[0,0];const I=Math.exp(-.22/z);let t=0,k=0;for(const sd of[1,-1])for(const g of segs){const c=covered(g,sd>0?'east':'west')*S.op/100,f=(Math.max(0,sd*g.n[0]*e+g.n[1]*z)*I+.14*I*z**.4*(1+g.n[1])/2)*g.L;t+=f;k+=f*(1-c)}return[t,k]}
const day=()=>{const a=[];for(let h=5.5;h<=20;h+=.25){let x=0,y=0;for(let q=-3;q<=3;q++){const v=light(h+q*.25);x+=v[0]/7;y+=v[1]/7}a.push([h,x,y])}return a};
const cut=()=>{const a=day();return Math.round(100*(1-a.reduce((s,x)=>s+x[2],0)/a.reduce((s,x)=>s+x[1],0)))};
const clock=h=>(((Math.floor(h)+11)%12)+1)+(h%1?':30':'')+(h<12?' am':' pm');
/* ── the page's own parts ── */
const step=(at,text,down='Less',up='More')=>`<span class="cl-stepper"><button class="icon-btn" type="button" aria-label="${down}" data-st="${at}" data-by="-1">−</button><output class="cl-set-v">${text}</output><button class="icon-btn" type="button" aria-label="${up}" data-st="${at}" data-by="1">+</button></span>`;
const seg=(name,list,is,key)=>`<span class="seg cl-pick${list.length>3?" four":""}" role="group" aria-label="${name}">${list.map(([v,w,sw])=>`<button type="button" aria-pressed="${v===is}" data-set="${key}" data-v="${v}">${sw?`<i class="sw" style="background:${sw}"></i>`:''}${w}</button>`).join('')}</span>`;
const row=(name,why,part)=>`<div class="cl-set-r"><span><b class="row-name">${name}</b><span class="row-detail">${why||''}</span></span>${part}</div>`;
const arrow=(down,cost)=>`<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true"><path d="${down?'M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5':'M9.5 19V3M2.5 9.5L9.5 2.5L16.5 9.5'}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const eff=(down,good,b,t)=>`<span class="cs-eff ${good?'less':'more'}">${arrow(down)}<b>${b}</b><em>${t}</em></span>`;
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct'],word=s=>MON[+s.slice(0,2)-1]+' '+(+s.slice(3));
const DAY=s=>Date.parse('2026-'+s+'T00:00Z'),at=s=>{const a=DAY(phone()?'06-20':'05-15'),b=DAY(phone()?'09-14':'09-25');return(DAY(s)-a)/(b-a)},pl=f=>`calc(38px + (100% - 76px) * ${f.toFixed(4)})`;
const ARR=l=>`<span class="cs-ar ${l?'left':'right'}"`;
function track(was,now,left){const a=was?at(was):null,b=at(now),months=['06-01','07-01','08-01','09-01'].filter(m=>at(m)>=0);
 return `<div class="cs-tk" aria-hidden="true"><i class="cs-rail"></i>${months.map(m=>`<span class="cs-tick" style="left:${pl(at(m))}"><i>${{'06':'June','07':'July','08':'Aug','09':'Sept'}[m.slice(0,2)]}</i></span>`).join('')}${was?`<span class="cs-pl was" style="left:${pl(a)}">${word(was)}</span>`:''}${was&&!phone()&&Math.abs(a-b)>.19?`<span class="cs-ar ${b<a?'left':'right'}" style="left:calc(${pl(Math.min(a,b))} + 34px);right:calc(100% - ${pl(Math.max(a,b))} + 34px)"><s></s></span>`:''}<span class="cs-pl now" style="left:${pl(b)};cursor:default">${word(now)}</span></div>`}
function weeks(){const w=phone()?300:560,H=96,base=74,d0=Date.parse('2026-05-08T00:00Z'),d1=Date.parse('2026-09-07T00:00Z'),x=s=>(Date.parse('2026-'+s+'T00:00Z')-d0)/(d1-d0)*w,k=x('06-08')-x('06-01');
 return `<svg class="cl-chart" viewBox="0 0 ${w} ${H}" width="100%" role="img" aria-label="House A, hours over 90 °F each week of 2026">${Object.entries(HOTW).map(([s,v])=>`<rect x="${x(s)+1.5}" y="${base-v*1.6}" width="${k-3}" height="${v*1.6}" rx="3" fill="${HOT}" opacity="${v>=12?1:.35}"/>${v>=12?`<text x="${x(s)+k/2}" y="${base-v*1.6-5}" font-size="13" font-weight="600" fill="${INK}" text-anchor="middle">${v}</text>`:''}`).join('')}<path d="M0 ${base}H${w}" stroke="${INK}" stroke-opacity=".2"/>${[['06-01','June'],['07-01','July'],['08-01','August'],['09-01',phone()?'':'Sept']].map(([s,t])=>`<text x="${x(s)}" y="${H-6}" font-size="13" fill="${MUTED}">${t}</text>`).join('')}</svg>`}
function curve(){const a=day(),w=phone()?300:360,H=124,B=20,m=Math.max(...a.map(v=>v[1])),x=h=>(h-5.5)/14.5*w,y=v=>H-B-v/m*(H-B-6),p=i=>a.map((v,j)=>(j?'L':'M')+x(v[0]).toFixed(1)+' '+y(v[i]).toFixed(1)).join('');
 return `<svg class="cl-chart" viewBox="0 0 ${w} ${H}" width="100%" role="img" aria-label="Light on the crop through a clear July day, with the cloth and without"><path d="${p(2)}L${w} ${H-B}L0 ${H-B}Z" fill="#f8ecc9"/><path d="${p(1)}${[...a].reverse().map(v=>'L'+x(v[0]).toFixed(1)+' '+y(v[2]).toFixed(1)).join('')}Z" fill="#a9b5ae"/><path d="${p(2)}" fill="none" stroke="#c98a0b" stroke-width="2.5"/><path d="M0 ${H-B}H${w}" stroke="${INK}" stroke-opacity=".2"/>${[7,10,13,16,19].map(h=>`<text x="${x(h)}" y="${H-4}" font-size="13" fill="${MUTED}" text-anchor="middle">${clock(h)}</text>`).join('')}</svg>`}
const both=()=>D.north&&D.south,none=()=>!D.north&&!D.south;
const SAY={east:'East blocks the morning sun. 76% of House A’s hours over 90 °F came before 1 pm, so this is the right side.',west:'West blocks the afternoon sun. 76% of House A’s hours over 90 °F came before 1 pm, so it misses most of them.',both:'Both sides also block the afternoon, when House A seldom needs it.'};
function clothEditor(){const c=cut();return `<section class="cl-gear-e" data-hook="cloth-e"><header class="cl-gear-h"><b class="cl-gear-t">Shade cloth</b><button class="btn small quiet" type="button">Not in this house</button></header>
 <div class="hand2"><div>
 ${row('Color',['White','Silver'].includes(S.color)?'turns heat away too':'soaks up heat',seg('Color',Object.keys(COL).map(k=>[k,k,COL[k]]),S.color,'color'))}
 ${row('Shade','',step('op',S.op+'%'))}
 ${row('Side','just below the roof vent',seg('Side',[['west','West'],['both','Both'],['east','East']],S.pos,'pos'))}
 ${row('Width','',step('w',S.w+' ft','Narrower','Wider'))}${row('Length','',step('l',S.l+' ft','Shorter','Longer'))}
 ${row('Weave','',seg('Weave',[['Knitted','Knitted'],['Woven','Woven'],['Aluminized','Aluminized']],S.weave,'weave'))}
 </div><div class="lit"><div class="cs-im">${eff(true,false,c+'%','of the day’s light')}</div>${curve()}<p class="cl-cap">${nb(SAY[S.pos])}</p></div></div>
 <div class="dates cs"><div class="dates-h"><b class="row-name">When</b><span class="cl-cap"><i class="dot was"></i>2026 <i class="dot now"></i>suggested</span></div>
 <div class="dr"><div class="cs-nt"><b>Put on</b><span>late July in 2026; try four weeks earlier</span></div>${track('07-27','06-29')}</div>
 <div class="dr"><div class="cs-nt"><b>Take off</b><span>${S.offAt?'September 14, 2026':'<button type="button" class="cl-link" data-do="off">When did it come off?</button>'}</span></div>${track(S.offAt,'08-17')}</div>
 <div class="dr wk"><div class="cs-nt"><b>Hours over 90 °F</b><span>each week of 2026. The cloth is wanted from the first week of 12 to the last.</span></div>${weeks()}</div>
 <div class="cs-end"><button class="btn primary" type="button" data-do="todo">${S.onNow?'On To do for 2027':'Put both on To do'}</button><button class="btn" type="button">Put on today</button></div>
 <p class="cl-cap">In 2027 the dates move with the forecast and the weekly walk, and Scout says so a week ahead.</p></div></section>`}
const EFF={hot:[[['No change','Only the louvers and roof vent clear the heat',1,0]],[['Cooler','at the open end; the far end stays hot',1,1],['Drier','while it’s drier outside',1,1]],[['Coolest','with a breeze from end to end',1,1],['More water','used: check the soil before the midday run',0,0]]],
 night:[[['Leaf mold','if the vents don’t clear the damp air',0,0]],[['Colder','at the open end',1,0],['Leaf mold','unless it’s drier outside',0,0]],[['Colder','as the house follows outside',1,0],['Leaf mold','on a foggy night: damp air comes in',0,0]]],
 cold:[[['Holds','its heat',0,1]],[['More gas','and the heat is hard to hold',0,0]],[['Most gas','goes out the doors',0,0]]]};
const ADV={hot:['Open both by 9 am.','Open the other one too.','Leave both open until 4 pm.'],night:['Keep them shut. Vent with the heat on at dusk.','Shut it at dusk.','Shut both at dusk.'],cold:['Leave them shut.','Shut it now.','Shut both now.']};
const unit=e=>`<section class="cl-unit ${D[e]?'on':'off2'}" data-id="door-${e}"><header>${doorPic(D[e],phone()?72:60)}<div><b class="cl-unit-n">${e==='north'?'North':'South'} door</b><span class="cl-unit-s">${D[e]?'Open':'Shut'}</span><small>you, ${D.at[e]}</small></div></header><div class="cl-rock${D[e]?'':' off'}" role="group" aria-label="${e} door"><i class="cl-rock-k" aria-hidden="true"></i><button type="button" class="auto" aria-pressed="${D[e]}" data-door="${e}" data-v="1">Open</button><button type="button" class="off" aria-pressed="${!D[e]}" data-door="${e}" data-v="0">Shut</button></div></section>`;
function doorEditor(){if(screen)return `<section class="cl-gear-e"><header class="cl-gear-h"><b class="cl-gear-t">Doors</b></header><p>This house has a bug screen, so its doors stay shut. There is no switch, no usual day and no advice to open them.</p></section>`;
 const k=D.north+D.south;return `<section class="cl-gear-e"><header class="cl-gear-h"><b class="cl-gear-t">Doors</b><button class="btn small quiet" type="button">Not in this house</button></header>
 <div class="hand2"><div><div class="cl-units two">${unit('north')}${unit('south')}</div>
 <b class="row-name sub">Your usual day</b>
 ${row('Doors','',seg('Which doors',[['both','Both'],['north','North'],['south','South']],U.e,'ends'))}
 ${row('Open at','',step('o',clock(U.o),'Earlier','Later'))}${row('Shut at','',step('c',clock(U.c),'Earlier','Later'))}${row('Only over','outside',step('t',U.t+'°F','Lower','Higher'))}
 <p class="cl-cap">Wind, or a night under 40°F, counts them as shut. Nothing here moves a door.</p></div>
 <div class="lit"><div class="dates-h"><b class="row-name">${k===2?'Both doors open':k?'One door open':'Doors shut'}</b>${seg('On a',[['hot','Hot day'],['night','Damp night'],['cold','Cold night']],sky,'sky')}</div><div class="effs">${EFF[sky][k].map(([b,t,d,g])=>eff(d,g,b,t)).join('')}</div><p class="cl-clash" style="font-size:15px"><b>${nb(ADV[sky][k])}</b></p></div></div></section>`}
const MESH={aphid:['Aphids and whitefly',25],thrips:['Thrips',45]};
const screenEditor=()=>`<section class="cl-gear-e"><header class="cl-gear-h"><b class="cl-gear-t">Bug screen</b>${screen?'<button class="btn small quiet" type="button" data-do="noscreen">Not in this house</button>':'<button class="btn small" type="button" data-do="screen">Add it</button>'}</header>${screen?row('Made to stop','',seg('Made to stop',Object.keys(MESH).map(k=>[k,MESH[k][0]]),screen,'screen'))+`<div class="cs-im">${eff(true,false,MESH[screen][1]+'%','less air through every vent')}</div><p class="cl-cap">The doors are counted as shut from now on, and the vents as ${100-MESH[screen][1]}% of their size.</p>`:'<p>For a house like the new cuke house. Its doors then stay shut, and its vents count for less air.</p>'}</section>`;
const tile=(kind,art,name,a,b,cls='')=>`<button class="cl-gear-b mine ${cls}" type="button" data-kind="${kind}" aria-expanded="${pick===kind}">${art}<b>${name}</b><small>${a}</small>${b?`<small class="cl-gear-n">${b}</small>`:''}</button>`;
const TIP={gear(root){const g=$('.cl-gear',root);if(!g)return;g.querySelectorAll('.mine,.cl-gear-e').forEach(e=>e.remove());
  const n=D.north+D.south,t=tile('doors',doorPic(!screen&&n),'Doors × 2','Worked by hand',screen?'Shut: bug screen':n===2?'Both open':n?(D.north?'North open':'South open'):'Both shut')+tile('cloth',clothPic(),'Shade cloth','Put on by hand',`${S.color} ${S.op}%, ${S.pos==='both'?'both sides':S.pos}`)+((more||screen)?tile('screen',screenPic(),'Bug screen',screen?MESH[screen][0]:'Not in this house','',screen?'':'none'):'');
  g.insertAdjacentHTML('afterbegin',t);const cols=getComputedStyle(g).gridTemplateColumns.split(' ').length,ed=pick==='cloth'?clothEditor():pick==='doors'?doorEditor():pick==='screen'?screenEditor():'';
  if(ed){const i=[...g.children].findIndex(e=>e.dataset.kind===pick),last=g.children[Math.min((Math.floor(i/cols)+1)*cols,g.children.length)-1];last.insertAdjacentHTML('afterend',ed)}
  const m=$('[data-at=moreall]',root);if(m)m.textContent=more?'Hide unused':'Add equipment'},
 controls(root){const u=$('.cl-units',root);if(!u)return;u.querySelectorAll('[data-id^=door-]').forEach(e=>e.remove());if(!screen)[...u.querySelectorAll('.cl-unit')].pop().insertAdjacentHTML('afterend',unit('north')+unit('south'))}};
/* ── the cloth and the open door on the page's own house: its projection, js/climatescene.js ── */
const P=30*Math.PI/180,Q=13*Math.PI/180,PX=(x,y,z)=>x*Math.cos(P)-z*Math.sin(P),PY=(x,y,z)=>-y*Math.cos(Q)+(x*Math.sin(P)+z*Math.cos(P))*Math.sin(Q),pt=p=>PX(...p).toFixed(2)+' '+PY(...p).toFixed(2);
function drawOn(s){document.querySelectorAll('.hs-add').forEach(e=>e.remove());const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('class','hs-add');
 const E=PROF,strip=(sd)=>{let a=0;const o=[];for(let i=0;i<E.length;i++){if(i)a+=Math.hypot(E[i][0]-E[i-1][0],E[i][1]-E[i-1][1]);if(a>=3.4&&a<=3.4+S.w)o.push([sd*E[i][0],E[i][1]])}return o};
 let h='';const l=S.l/2;if(S.pos!=='west'){const q=strip(1),d='M'+q.map(p=>pt([p[0],p[1],l])).join('L')+'L'+[...q].reverse().map(p=>pt([p[0],p[1],-l])).join('L')+'Z';h+=`<path d="${d}" fill="${COL[S.color]}" fill-opacity="${(.72+S.op/260).toFixed(2)}" stroke="${INK}" stroke-opacity=".55" stroke-width=".16"/>`;for(let z=-l+6;z<l;z+=6)h+=`<path d="M${q.map(p=>pt([p[0],p[1],z])).join('L')}" fill="none" stroke="${S.color==='Black'?'#fff':INK}" stroke-opacity=".14" stroke-width=".12"/>`}
 if(S.pos!=='east'){const q=strip(-1);h+=`<path d="M${q.map(p=>pt([p[0],p[1],24.1])).join('L')}" fill="none" stroke="${INK}" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/><path d="M${q.map(p=>pt([p[0],p[1],24.1])).join('L')}" fill="none" stroke="${COL[S.color]}" stroke-width=".62" stroke-linecap="round"/>`}
 if(D.south&&!screen){const R=(a,b,f,e='')=>`<path d="M${[[a,.1,24.1],[b,.1,24.1],[b,7.9,24.1],[a,7.9,24.1]].map(pt).join('L')}Z" fill="${f}" ${e}/>`;h+=R(-5,5,'#7fa787');for(const v of[-3,0,3])h+=`<path d="M${[[v-1.2,.1,24.1],[v-.9,3.6,24.1],[v,6,24.1],[v+.9,3.6,24.1],[v+1.2,.1,24.1]].map(pt).join('L')}Z" fill="#4f8a5c"/>`;h+=R(-9.6,-5,'#fbfdfc','stroke="#8d9b93" stroke-width=".14"')+R(5,9.6,'#fbfdfc','stroke="#8d9b93" stroke-width=".14"')}
 g.innerHTML=h;s.append(g)}
const HOUSE=__HOUSE__,PROF=__PROF__;
function show(){const want=(phone()?'p':'d')+tab;document.querySelectorAll('[data-page]').forEach(p=>p.hidden=p.dataset.page!==want);const root=$(`[data-page=${want}]`);document.body.className=(phone()?'phone ':'')+'drawn';document.body.dataset.view='climate';TIP[tab](root);const h=root.querySelectorAll('svg.fs-fx')[HOUSE];if(h)drawOn(h)}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.hook==='climate-tab-gear'||d.hook==='climate-tab-controls')tab=d.hook.slice(12);
 else if(d.at==='moreall')more=!more;
 else if(b.classList.contains('mine'))pick=pick===d.kind?'':d.kind;
 else if(d.door){D[d.door]=d.v==='1';D.at[d.door]='just now'}
 else if(d.st){const by=+d.by,k=d.st;if(k==='op')S.op=Math.max(10,Math.min(70,S.op+5*by));else if(k==='w')S.w=Math.max(4,Math.min(20,S.w+2*by));else if(k==='l')S.l=Math.max(12,Math.min(48,S.l+12*by));else if(k==='t')U.t=Math.max(45,Math.min(90,U.t+5*by));else{U[k]+=.5*by;U.o=Math.max(5,Math.min(U.c-1,U.o));U.c=Math.max(U.o+1,Math.min(21,U.c))}}
 else if(d.set){const k=d.set,v=d.v;if(k==='sky')sky=v;else if(k==='ends')U.e=v;else if(k==='screen')screen=v;else{S[k]=v;if(k==='weave'&&v==='Aluminized')S.color='Silver';if(k==='color'&&v!=='Silver'&&S.weave==='Aluminized')S.weave='Knitted'}}
 else if(d.do==='off')S.offAt='09-14';else if(d.do==='todo')S.onNow=!S.onNow;else if(d.do==='screen')screen='aphid';else if(d.do==='noscreen')screen='';else return;
 const sc=$('[data-page]:not([hidden]) .cl-scroll'),y=sc?sc.scrollTop:0,yy=scrollY;show();const s2=$('[data-page]:not([hidden]) .cl-scroll');if(s2)s2.scrollTop=d.hook?0:y;scrollTo(0,yy)});
let was=phone();addEventListener('resize',()=>{if(phone()!==was){was=phone();show()}});show();
