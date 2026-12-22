/* Setup and "Worked by hand", one drawing (#1046, #824). Under it is the captured page (PAGES, capture.py); this puts the new parts in and
 * lets them be pressed. One record of each thing: Setup writes it (GEAR), Controls and the pictures read it. */
const INK='#13241c',MUTED='#647069',EDGE='#5d7064',GO='#15803d';
const COL={White:'#ffffff',Silver:'#c3cbd0',Black:'#2a3033',Green:'#4d7a56'};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const phone=()=>innerWidth<=860,size=()=>phone()?'p':innerWidth>=1500?'w':'d',num=v=>v.toLocaleString('en-US'),cap=t=>t[0].toUpperCase()+t.slice(1);
const nb=s=>s.replace(/(\d) (°F|am|pm|ft|in\.|mph|weeks?|days?|cfm|mesh|Btu\/h)/g,'$1\u00a0$2').replace(/(January|February|March|April|May|June|July|August|September|October|November|December) (\d)/g,'$1\u00a0$2').replace(/(House|Heat|Cool|Vent) ([AB1-4CD])\b/g,'$1\u00a0$2');
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const word=s=>MON[+s.slice(0,2)-1]+' '+(+s.slice(3)),short=s=>MON[+s.slice(0,2)-1].slice(0,3)+' '+(+s.slice(3)),ms=s=>Date.parse('2026-'+s+'T00:00Z'),DAY=864e5;
const clock=h=>h===12?'noon':(((Math.floor(h)+11)%12)+1)+(h%1?':30':'')+(h<12?' am':' pm');

/* ── what the 2026 record says (docs/data/houses-climate-2026, hours in farm time) ── */
const REC={a:{on:'06-29',off:'08-17',last:'08-28',am:57,cool:'0.7',err:'1.9',wk:{'05-11':4,'05-18':4,'06-01':7,'06-08':11,'06-15':1,'06-22':3,'06-29':31,'07-06':10,'07-13':9,'07-20':7,'07-27':14,'08-03':33,'08-10':16,'08-17':6,'08-24':6}},
 b:{on:'06-08',off:'08-31',last:'09-10',am:37,cool:'0.2',err:'2.6',wk:{'05-11':6,'05-18':6,'06-01':5,'06-08':15,'06-15':5,'06-22':16,'06-29':48,'07-06':21,'07-13':14,'07-20':13,'07-27':16,'08-03':38,'08-10':21,'08-17':10,'08-24':21,'08-31':4,'09-07':6}}};
const DAYS={winter:{date:'12-22',out:43,in:{a:56,b:67}},hot:{date:'07-02',out:82,mph:8,in:{a:95,b:94}},damp:{date:'08-28',out:76,dew:69,in:{a:74,b:75},idew:{a:70,b:69}}};

/* ── Setup: what stands in each house, and who said so ── */
const Q='Rimol’s August 2026 quote',Y=d=>'Your word, '+d,T='Tried in the house with you, Dec 22',R1='The planner’s first record, Dec 16';
const prod=()=>({
 heater:{btu:150000,by:'Heat 1',fuel:'Natural gas',src:'Rimol’s August 2026 quote, and your word, Dec 22'},
 backup:{atF:40,btu:150000,by:'Own thermostat',fuel:'Natural gas',src:'Thermostat: your word, Dec 16. Size: Rimol’s August 2026 quote'},
 ridge:{long:48,gap:null,by:'Vent C',src:Q},louvers:{n:4,size:36,by:'Cool 1',src:Q},shutter:{n:1,cfm:2697,by:'Own thermostat',src:T},
 haf:{n:4,cfm:1410,by:'Always on',src:Q},paddle:{n:2,by:'Always on',src:Y('Dec 22')},
 doors:{n:2,wide:8,high:8,kind:'Slides',src:Y('Dec 22')},usual:{set:false,which:'Both',far:'All the way',o:9,c:16,t:70},
 cloth:{color:'White',op:20,side:'East',wide:20,long:48,weave:null,src:Y('Dec 22')},
 house:{wide:26,long:48,cover:'Polycarbonate',src:Q}});
const GEAR={a:prod(),b:prod(),
 glass:{boiler:{atF:50,btu:null,by:'Heat 1',fuel:null,src:'Heat 1: '+T.toLowerCase()+'. Fail-safe: your word, Dec 16'},ridge:{long:null,gap:null,by:'Vent C',src:T},sides:{long:null,by:'Vent D',src:T},louvers:{n:2,size:null,by:'Cool 1',src:T},exhaust:{n:1,cfm:null,by:'Cool 2',src:T},paddle:{n:2,by:'Always on',src:T},
  doors:{n:1,wide:null,high:null,kind:null,src:R1},house:{wide:14,long:37,cover:'Glass',src:R1}},
 cuke:{sides:{long:44,by:'Motor',src:'Rimol’s invoices, Jun and Nov 2026'},louvers:{n:1,size:24,by:'Motor',src:'Rimol’s invoice, Jun 2026'},shutter:{n:1,cfm:2697,by:'Not said',src:'Rimol’s invoice, Jun 2026'},haf:{n:2,cfm:1020,by:'Not said',src:'Rimol’s invoice, Jun 2026'},
  net:{mesh:'50 mesh',src:Y('Dec 22')},doors:{n:1,wide:3.5,high:7,kind:'Slides',src:'Rimol’s invoice, Jun 2026'},house:{wide:16,long:44,cover:'Poly film',src:'Your word, Nov 15'}}};
const HOUSES={a:['Production House A','Rimol Northpoint. Tomatoes'],b:['Production House B','Rimol Northpoint. Peppers and cucumbers, in bags'],glass:['Glass GH','Glass house. Benches'],cuke:['Cuke house','Rimol Bobcat. Being built, so it is not under Now yet']};
const TAB={a:'House A',b:'House B',glass:'Glass GH',cuke:'Cuke house'};
const MESH={'50 mesh':['Over 40%','Keeps out cucumber beetles. Its holes, 0.010 × 0.031 in., let aphids and thrips in and keep lady beetles out.'],'25 mesh':['40%','Keeps out cucumber beetles and lets more air through. Aphids and thrips still get in.'],'Thrips net':['Up to 85%','Keeps out thrips and everything larger, at a heavy cost in air.']};
const WORKS=['Heat 1','Heat 2','Cool 1','Cool 2','Cool 3','Cool 4','Vent C','Vent D','Own thermostat','Always on','Wall switch','Motor','By hand','Not said'],FUEL=['Natural gas','Propane','Oil'];
const on=d=>d.by==='Not said'||!d.by?'What works it is not said':d.by==='Always on'?'Always on, on no controls':/^(Heat|Cool|Vent)/.test(d.by)?'On '+d.by:d.by==='Own thermostat'?'On a thermostat of its own':d.by==='Motor'?'Worked by a motor':d.by;
const nameOf=k=>k==='sides'&&who==='glass'?'Side vents':k==='ridge'&&who==='glass'?'Roof vents':k==='doors'&&G.doors.n===1?'Door':KIND[k].n;
const each=(d,v,u)=>v==null?null:[(d.n>1?d.n+' × ':'')+num(v),u];
/* g group, i icon, d the line under the name, f the figure at the right, x the boxes, u what reads it */
const KIND={
 heater:{g:'Heat',n:'Main heater',i:'flame',d:d=>`${on(d)}. ${d.fuel}`,f:d=>[num(d.btu),'Btu/h'],x:[['btu','Heat burned, Btu/h','',5000,20000,600000],['fuel','Fuel',FUEL],['by','Worked by',WORKS]],u:'night heat, gas'},
 backup:{g:'Heat',n:'Backup heater',i:'flame',d:d=>`${on(d)}. ${d.fuel}`,f:d=>[d.atF,'°F'],x:[['atF','Comes on at','°F',1,32,60],['btu','Heat burned, Btu/h','',5000,20000,600000],['fuel','Fuel',FUEL]],u:'lowest tonight, freeze alerts'},
 boiler:{g:'Heat',n:'Boiler',i:'flame',d:d=>`${on(d)}, with a fail-safe thermostat`,f:d=>[d.atF,'°F at least'],x:[['atF','Fail-safe holds','°F',1,40,70],['btu','Heat burned, Btu/h','',5000,20000,600000],['fuel','Fuel',FUEL],['by','Worked by',WORKS]],u:'lowest tonight'},
 ridge:{g:'Air',n:'Roof vent',i:'ridge',d:d=>`${on(d)}. Along the ridge`,f:d=>each(d,d.long,'ft'),x:[['long','Length','ft',2,2,200],['gap','Opens by','in.',2,4,72],['by','Worked by',WORKS]],u:'cooling, what a door adds'},
 sides:{g:'Air',n:'Roll-up sides',i:'side',d:d=>on(d),f:d=>each(d,d.long,'ft'),x:[['long','Length','ft',2,2,200],['by','Worked by',WORKS]],u:'cooling'},
 louvers:{g:'Air',n:'Louvers',i:'vent',d:d=>`${on(d)}. In the end walls`,f:d=>each(d,d.size,'in.'),x:[['n','How many','',1,1,12],['size','Size','in. square',6,12,72],['by','Worked by',WORKS]],u:'cooling, what a door adds'},
 shutter:{g:'Air',n:'Shutter fan',i:'fan',d:(d,h)=>h.net?on(d):`${on(d)}. In the peak`,f:d=>each(d,d.cfm,'cfm'),x:[['n','How many','',1,1,8],['cfm','Air, each','cfm',100,300,30000],['by','Worked by',WORKS]],u:'cooling'},
 exhaust:{g:'Air',n:'Exhaust fan',i:'fan',d:d=>on(d),f:d=>each(d,d.cfm,'cfm'),x:[['n','How many','',1,1,8],['cfm','Air, each','cfm',100,300,30000],['by','Worked by',WORKS]],u:'cooling'},
 haf:{g:'Air',n:'Circulation fans',i:'fan',d:d=>on(d),f:d=>each(d,d.cfm,'cfm'),x:[['n','How many','',1,1,16],['cfm','Air, each','cfm',100,300,30000],['by','Worked by',WORKS]],u:'damp nights. They mix the air and do not cool it'},
 paddle:{g:'Air',n:'Ceiling fans',i:'paddle',d:d=>on(d),f:d=>[d.n,''],x:[['n','How many','',1,1,8],['by','Worked by',WORKS]],u:'damp nights. They mix the air and do not cool it'},
 net:{g:'Doors and cover',n:'Bug net',i:'net',d:()=>'Over the roll-up sides, for good',f:d=>[d.mesh.replace(' mesh',''),d.mesh.includes('mesh')?'mesh':''],x:[['mesh','Net',Object.keys(MESH)]],u:'cooling. Every opening counts for less air'},
 doors:{g:'Doors and cover',n:'Doors',i:'door',d:(d,h)=>h.net?'Kept shut: this house is netted':d.n>1?'North and south ends. Two leaves that slide':'South end'+(d.kind==='Slides'?'. It slides':''),f:d=>d.wide==null?null:[d.wide+' × '+d.high,'ft'],x:[['wide','Width, fully open','ft',.5,2,20],['high','Height','ft',.5,5,14],['kind','Opens',['Slides','Swings']]],u:'cooling, night heat, damp nights'},
 usual:{g:'Doors and cover',n:'Usual door day',i:'clock',d:d=>d.set?`${d.which==='Both'?'Both doors':d.which+' door'}, ${d.far==='Half'?'half way':'all the way'}, on days over ${d.t} °F`:'So an unmarked day is not counted as shut',f:d=>d.set?[clock(d.o).replace(/ .m/,'')+' to '+clock(d.c),'']:null,x:[['which','Doors',['Both','North','South']],['far','How far',['Half','All the way']],['o','Open at','h',.5,5,20],['c','Shut at','h',.5,6,21],['t','Only over','°F outside',5,45,95]],u:'every door sum, until you press a door that day'},
 cloth:{g:'Doors and cover',n:'Shade cloth',i:'cloth',d:d=>`${d.color}, ${d.wide} × ${d.long} ft, ${d.side==='Both'?'both sides':d.side==='Whole roof'?'over the whole roof':d.side.toLowerCase()+' side'}`,f:d=>[d.op+'%','shade'],x:[['side','Side',()=>G.ridge?['West','East','Both']:['West','East','Whole roof']],['op','Shade','%',5,10,70],['color','Color',Object.keys(COL)],['wide','Width','ft',2,4,60],['long','Length','ft',4,12,48],['weave','Weave',['Knitted','Woven','Aluminized']]],u:'light on the crop, water need, Scout’s dates'},
 house:{g:'The house',n:'Size and cover',i:'house',d:d=>`${d.cover}, ${num(d.wide*d.long)} sq ft of floor`,f:d=>[d.wide+' × '+d.long,'ft'],x:[['wide','Width','ft',1,8,60],['long','Length','ft',1,10,300],['cover','Cover',['Polycarbonate','Poly film','Glass']]],u:'every figure'}};
const ORDER=Object.keys(KIND),ADD={net:{mesh:'50 mesh',src:'You, just now'},exhaust:{n:1,cfm:null,by:'Not said',src:'You, just now'},sides:{long:null,by:'Not said',src:'You, just now'},cloth:{color:'White',op:30,side:'East',wide:20,long:48,weave:null,src:'You, just now'},ridge:{long:null,gap:null,by:'Not said',src:'You, just now'},usual:null};

/* ── the days: which door stands how, and the cloth ── */
const mk=(n,s,an,as,put,off)=>({d:{north:n,south:s,at:{north:an,south:as},was:null},c:{on:put,off:off||'',said:'',back:null}});
const no='';
const ST={winter:{a:mk(0,0,no,no,''),b:mk(0,0,no,no,''),glass:mk(0,0,no,no,'')},hot:{a:mk(1,0,'you, 9:10 am','you, 7:45 am','06-29'),b:mk(1,1,'you, 9:15 am','you, 9:15 am','06-08'),glass:mk(0,0,no,no,'')},damp:{a:mk(.5,0,'you, 9:05 am','you, 4:20 pm','06-29'),b:mk(0,0,'you, 4:25 pm','you, 4:25 pm','06-08'),glass:mk(0,0,no,no,'')}};
const PLAN={a:{todo:false},b:{todo:false}};   // his own day for the cloth, where he has picked one; else Scout's
let day='winter',who='a',tab='setup',pick='',adding=false,why='',saved=null,cal=null,slid={},H,D,S,G;
const use=id=>{who=id;G=GEAR[id];H=(ST[day][id]||{});D=H.d;S=H.c},today=()=>DAYS[day].date,season=()=>day!=='winter';
const planned=k=>(PLAN[who]&&PLAN[who][k])||REC[who][k];
const isOn=()=>!!(S&&S.on&&!S.off),late=()=>isOn()&&ms(today())>ms(planned('off')),due=()=>season()&&!S.on&&ms(today())>=ms(planned('on'))&&ms(today())<ms(planned('off'));

/* ── what the cloth takes, from the sun's path over the arch ── */
const arch=(()=>{const P=[];for(let i=0;i<=24;i++){const t=i/24;P.push([2*(1-t)*t*11.6+t*t*13,(1-t)*(1-t)*15+2*(1-t)*t*12.6+t*t*5])}P.push([13,0]);return P})();
const segs=(()=>{let s=0;const o=[];for(let i=1;i<arch.length;i++){const a=arch[i-1],b=arch[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);o.push({s,L,n:[-dz/L,dx/L]});s+=L}return o})();
const roofOver=()=>2*Math.round((segs[segs.length-1].s+segs[segs.length-1].L-5)*G.house.wide/26);   // ridge to the top of the side wall, both ways
const covered=(C,g,side)=>{const all=C.side==='Whole roof',k=G.house.wide/26,a=all||!G.ridge?0:1.5,b=a+(all?C.wide/2:C.wide);return!all&&C.side!=='Both'&&C.side!==side?0:Math.max(0,Math.min((g.s+g.L)*k,b)-Math.max(g.s*k,a))/(g.L*k)*Math.min(1,C.long/G.house.long)};
function light(C,h){const r=Math.PI/180,lat=41.6*r,dec=23.1*r,A=(h-12.77)*15*r,z=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(A),e=-Math.cos(dec)*Math.sin(A);if(z<=.02)return[0,0];const I=Math.exp(-.22/z);let t=0,k=0;for(const sd of[1,-1])for(const g of segs){const c=covered(C,g,sd>0?'East':'West')*C.op/100,f=(Math.max(0,sd*g.n[0]*e+g.n[1]*z)*I+.14*I*z**.4*(1+g.n[1])/2)*g.L;t+=f;k+=f*(1-c)}return[t,k]}
const course=C=>{const a=[];for(let h=5.5;h<=20;h+=.25){let x=0,y=0;for(let q=-3;q<=3;q++){const v=light(C,h+q*.25);x+=v[0]/7;y+=v[1]/7}a.push([h,x,y])}return a};
const cut=C=>{const a=course(C);return Math.round(100*(1-a.reduce((s,x)=>s+x[2],0)/a.reduce((s,x)=>s+x[1],0)))};
function curve(C){const a=course(C),w=360,h=112,B=20,m=Math.max(...a.map(v=>v[1])),x=q=>(q-5.5)/14.5*w,y=v=>h-B-v/m*(h-B-6),p=i=>a.map((v,j)=>(j?'L':'M')+x(v[0]).toFixed(1)+' '+y(v[i]).toFixed(1)).join('');
 return `<svg class="hb-curve" viewBox="0 0 ${w} ${h}" role="img" aria-label="Light on the crop through a clear July day. Gray is what the cloth takes"><path d="${p(2)}L${w} ${h-B}L0 ${h-B}Z" fill="#f8ecc9"/><path d="${p(1)}${[...a].reverse().map(v=>'L'+x(v[0]).toFixed(1)+' '+y(v[2]).toFixed(1)).join('')}Z" fill="#a9b5ae"/><path d="${p(2)}" fill="none" stroke="#c98a0b" stroke-width="2.5"/><path d="M0 ${h-B}H${w}" stroke="${INK}" stroke-opacity=".2"/>${[7,10,13,16,19].map(q=>`<text x="${x(q)}" y="${h-4}" font-size="13" fill="${MUTED}" text-anchor="middle">${clock(q)}</text>`).join('')}</svg>`}

/* ── parts ── */
const line=(d,w=4)=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,ARCH='M12 37V24C12 17 18 13 24 11C30 13 36 17 36 24V37';
const ICON={flame:'<path d="M24 11c2 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8c0 3 1 4 3 5c-1-6 0-10 2-14Z" fill="currentColor"/>',vent:line('M15 19L33 12M15 28L33 21M15 37L33 30',4.4),
 ridge:line('M11 36C11 25 17 18 24 15M37 36C37 28 34 22 30 19',3.6)+line('M24 15L35 9',4),side:line(ARCH,3.4)+line('M19 31H29M25 27L29 31L25 35',3),fan:'<g fill="currentColor">'+[0,120,240].map(a=>`<path d="M24 24C25 17 29 12 34 13C37 17 32 23 24 24Z" transform="rotate(${a} 24 24)"/>`).join('')+'</g>',paddle:line('M24 11V22M10 27H20M28 27H38',4)+'<rect x="19" y="21" width="10" height="9" rx="3" fill="currentColor"/>',
 net:line('M13 13H35V35H13ZM20.300 13V35M27.700 13V35M13 20.300H35M13 27.700H35',2.4),door:line('M10 12H38',3.4)+line('M13 17H21V37H13ZM27 17H35V37H27Z',3),clock:line('M24 16V24L29 28',3.4)+'<circle cx="24" cy="24" r="12.500" fill="none" stroke="currentColor" stroke-width="3.400"/>',
 cloth:line(ARCH+'H12',2.6)+line('M26 12.500C32 15 36 19 36.500 27',6.5),house:line(ARCH+'Z',3.4)};
const icon=n=>`<svg class="cs-ic" viewBox="0 0 48 48" aria-hidden="true">${ICON[n]}</svg>`;
const way=d=>`<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true">${line(d==='down'?'M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5':d==='up'?'M9.5 19V3M2.5 9.5L9.5 2.5L16.5 9.5':'M2.5 7.500H16.500M2.5 13.500H16.500',d==='same'?3:4)}</svg>`;
const eff=(d,cls,b,t)=>`<span class="cs-eff ${cls}">${way(d)}<b>${nb(b)}</b><em>${nb(t)}</em></span>`;
const btn=(a,w,cls='')=>`<button class="btn ${cls}" type="button" data-a="${a}">${nb(w)}</button>`,link=(a,w,x='')=>`<button class="cl-link" type="button" data-a="${a}" ${x}>${nb(w)}</button>`;
const step=(a,text,cls='')=>`<span class="cl-stepper"><button class="icon-btn" type="button" aria-label="Less" data-a="${a}:-1">−</button><output class="cl-set-v ${cls}">${text}</output><button class="icon-btn" type="button" aria-label="More" data-a="${a}:1">+</button></span>`;
const seg=(name,list,is,a,sw)=>`<span class="seg cl-pick" role="group" aria-label="${name}">${list.map(v=>`<button type="button" aria-pressed="${v===is}" data-a="${a}:${v}">${sw?`<i class="sw" style="background:${sw[v]}"></i>`:''}${v}</button>`).join('')}</span>`;

/* ── the house, end on from the south, in the page's own colours. Feet: x east, y up; the roof is js/climatescene.js's ── */
const half=(prof,k)=>prof.map(([x,y])=>[x*k[0],y*k[1]]);
function shape(h){if(TAB[who]==='Glass GH')return[[0,11.5],[3.5,9.1],[7,6.7],[7,0]];return who==='cuke'?half(PROF,[8/13,10.6/13]):PROF}
const along=(P,a,b,off,sd)=>{let s=0;const o=[];for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],L=Math.hypot(q[0]-p[0],q[1]-p[1]),n=[-(q[1]-p[1])/L,(q[0]-p[0])/L],k=Math.max(1,Math.ceil(L/.5));for(let j=0;j<=k;j++){const t=j/k,u=s+L*t;if(u>=a-.01&&u<=b+.01)o.push([sd*(p[0]+(q[0]-p[0])*t+n[0]*off),p[1]+(q[1]-p[1])*t+n[1]*off])}s+=L}return o};
const xy=p=>p[0].toFixed(2)+' '+(-p[1]).toFixed(2),path=(P,z='')=>'M'+P.map(xy).join('L')+z;
const PIN={};   // where the tag of each thing points, in feet
function section(w,h){const P=shape(),gl=who==='glass',ck=who==='cuke',W=P[P.length-1][0],top=P[0][1],pf=Math.min(w/(2*W+(phone()?9:5)),h/(top+(phone()?5.5:7))),vw=w/pf,vh=h/pf,gy=vh*.2,x0=-vw/2,y0=-(vh-gy);
 for(const k in PIN)delete PIN[k];PIN._={pf,x0,y0};const pin=(k,x,y)=>PIN[k]=[x,y],hot=(k,b)=>G[k]?`<g class="su-hot" data-k="${k}">${b}</g>`:'';
 const wall=[...P.map(([x,y])=>[-x,y])].reverse().concat(P.slice(1)),A=(x,y,ww,hh,f,e='')=>`<rect x="${(x-ww/2).toFixed(2)}" y="${(-y-hh).toFixed(2)}" width="${ww}" height="${hh}" fill="${f}" ${e}/>`,st=(c=EDGE,s=.16)=>`stroke="${c}" stroke-width="${s}"`;
 const fan=(x,y,r,n,run,box)=>`${box?A(x,y-r-.18,2*r+.36,2*r+.36,'#aebbb9',st('#7c8f8b',.12)+' rx=".16"'):''}<circle cx="${x}" cy="${-y}" r="${r}" fill="${box?'#54666a':'#fff'}" ${st('#6b7d7a',.13)}/><g class="${run?'su-spin':''}" style="transform-origin:${x}px ${-y}px"><g transform="translate(${x} ${-y})" fill="${box?'#dfe7ea':'#7fa3b5'}">${[...Array(n)].map((_,i)=>`<path d="M0 0C${r*.12} ${-r*.5} ${r*.62} ${-r*.9} ${r*.42} ${-r*.93}C0 ${-r*.98} ${-r*.28} ${-r*.5} 0 0Z" transform="rotate(${360/n*i})"/>`).join('')}</g></g>`;
 const louv=(x,y,s)=>A(x,y,s,s,'#fff',st('#8b9a97',.12)+' rx=".12"')+[...Array(5)].map((_,i)=>A(x,y+.2+i*(s-.4)/5,s-.5,(s-.4)/5-.14,'#9fb0b2')).join('');
 const heat=(x,y,hotOne)=>`<path d="M${x-1} ${-y-1.9}V${-y-3}M${x+1} ${-y-1.9}V${-y-3}" ${st('#6b7d7a',.12)}/>`+A(x,y,3.2,1.9,'#f4f5f1',st('#6b7d7a',.14)+' rx=".22"')+[.42,.86,1.3].map(q=>A(x-.35,y+q,1.7,.2,hotOne?'#e3a23c':'#b9c4bd','rx=".1"')).join('')+`<circle cx="${x+1.1}" cy="${-y-1.4}" r=".17" fill="${hotOne?'#e3a23c':'#b9c4bd'}"/>`;
 let o='';const trees=(dx,s,c)=>{let t='';for(let i=0;i<Math.ceil(vw/5.5)+1;i++){const q=x0+i*5.5+dx,r=(2+((i*37+dx*10)%10)/8)*s;t+=`<ellipse cx="${q.toFixed(1)}" cy="${(-gy*.35-1.2*s).toFixed(2)}" rx="${(3.4*s).toFixed(2)}" ry="${r.toFixed(2)}" fill="${c}"/>`}return t};
 o+=trees(1.4,1.5,'#86b5a0')+trees(-1,.95,'#4a8d64')+`<rect x="${x0}" y="${-gy*.35}" width="${vw}" height="${gy*1.4}" fill="url(#suG)"/><path d="M${-W-1.6} 0H${W+1.6}L${W+2.2} .7H${-W-2.2}Z" fill="#e2cf9f"/>`;
 /* the shell */
 o+=hot('house',`<path d="${path(wall,'Z')}" fill="${gl?'#e4f0ea':ck?'#e9eef0':'#d7e1ee'}" fill-opacity="${gl?.8:.94}"/>${gl?`${A(0,0,2*W,2.6,'#efe6d3')}${[-4.6,-2.3,2.3,4.6].map(x=>`<path d="M${x} -2.6V${-(11.5-Math.abs(x)*.686)}" ${st('#fff',.14)}/>`).join('')}<path d="M${-W} -6.7H${W}" ${st('#fff',.16)}/>`:`${[-.62,-.31,.31,.62].map(q=>{const x=q*W,p=P.find(v=>v[0]>=Math.abs(x))||P[P.length-1];return`<path d="M${x.toFixed(2)} 0V${(-p[1]).toFixed(2)}" ${st('#b4c2d2',.1)}/>`}).join('')}${A(0,0,2*W,.8,'#c98f4a')}`}<path d="${path(wall)}" fill="none" ${st(gl?'#8fa79b':'#6e7f86',.26)} stroke-linejoin="round"/>`);pin('house',W*.55,top*.62);
 const n=G.net&&G.doors?0:1;
 /* roll-up sides, and the net over them */
 if(G.sides)o+=hot('sides',[-1,1].map(s=>gl?A(s*(W-.12),3,.42,2.6,'#8fb9cf',st('#5d7f92',.1)):`${A(s*(W-.02),1,.3,3.6,'#dbe7ee',st('#8aa0ab',.08))}<circle cx="${s*(W+.18)}" cy="-4.8" r=".42" fill="#fff" ${st('#6e7f86',.14)}/>`).join(''));pin('sides',W,gl?4.4:4.9);
 if(G.net)o+=hot('net',[-1,1].map(s=>{const a=s>0?W-.1:-W-.5;return`<rect x="${a}" y="-4.500" width=".6" height="3.600" fill="url(#suN)" ${st('#5d7064',.1)}/>`}).join(''));pin('net',W+.2,2.8);
 /* the doors: two leaves on a rail, or one */
 if(G.doors){const dw=Math.min(G.doors.wide||3,2*W-2),dh=Math.min(G.doors.high||6.8,gl?6.4:top-2);o+=hot('doors',G.doors.kind==='Slides'&&dw>=6?`${A(0,.1,dw,dh,'#7fa787')}${[-1,1].map(s=>A(s*dw/4,.1,dw/2,dh,'#fbfdfc',st('#97a59e',.12))).join('')}<path d="M${-dw-.3} ${-dh-.3}H${dw+.3}" ${st('#7c8a86',.26)} stroke-linecap="round"/><path d="M-.4 ${-dh*.42}v-.9M.4 ${-dh*.42}v-.9" ${st('#6b7d7a',.14)} stroke-linecap="round"/>`:`${A(0,.1,dw,dh,'#fbfdfc',st('#97a59e',.12))}<circle cx="${dw/2-.4}" cy="${-dh*.45}" r=".14" fill="#6b7d7a"/>${G.doors.kind==='Slides'?`<path d="M${-dw/2-.2} ${-dh-.3}H${dw*1.2}" ${st('#7c8a86',.22)} stroke-linecap="round"/>`:''}`);pin('doors',-1,dh*.72);pin('usual',-1,dh*.72)}
 if(G.louvers){const s=clamp((G.louvers.size||24)/12,1.4,3.4),x=gl?4.5:ck?4.8:6.4,y=gl?3.4:ck?2.4:2.6;o+=hot('louvers',(G.louvers.n>1?[-x,x]:[x]).map(q=>louv(q,y,s)).join(''));pin('louvers',-(G.louvers.n>1?x:-x),y+s/2)}
 if(G.heater){o+=hot('heater',heat(-8.7,6.3,true));pin('heater',-8.7,7.6)}if(G.backup){o+=hot('backup',heat(8.7,6.3,false));pin('backup',8.7,7.6)}
 if(G.boiler){o+=hot('boiler',A(-5.1,.2,1.9,2.7,'#f4f5f1',st('#6b7d7a',.14)+' rx=".22"')+`<circle cx="-5.1" cy="-2.1" r=".42" fill="#fff" ${st('#6b7d7a',.12)}/>`+A(-5.1,.6,1.1,.55,'#e3a23c','rx=".12"'));pin('boiler',-5.1,2.1)}
 if(G.haf){const x=ck?5.9:11,y=ck?6:4.5;o+=hot('haf',[-x,x].map(q=>fan(q,y,.88,3,true)).join(''));pin('haf',-x,y)}
 if(G.paddle){const x=gl?2.6:3.7,y=gl?7.4:9.7;o+=hot('paddle',[-x,x].map(q=>`<path d="M${q} ${-y}v-1.1" ${st('#6b7d7a',.12)}/><g class="su-side" style="transform-origin:${q}px 0"><rect x="${q-1.5}" y="${-y-.02}" width="3" height=".2" rx=".1" fill="#7fa3b5"/></g><rect x="${q-.32}" y="${-y-.2}" width=".64" height=".5" rx=".16" fill="#54666a"/>`).join(''));pin('paddle',-x,y)}
 const f=G.shutter?'shutter':G.exhaust?'exhaust':'';for(const k of['shutter','exhaust'])if(G[k]){const y=(ck?8.6:gl?8.6:10.7)-(k==='exhaust'&&G.shutter?2.2:0);o+=hot(k,fan(0,y,ck||gl?.68:.8,4,false,1));pin(k,0,y)}
 /* the roof vent, lifted off the ridge on the east, and the cloth below it */
 const vent=gl?2.4:3.3;if(G.ridge){const v=along(P,0,vent,.1,1),a=who==='glass'?-20:-17;o+=hot('ridge',`<g transform="rotate(${a} 0 ${-top})"><path d="${path(v)}" fill="none" ${st('#fff',.5)} stroke-linecap="round"/><path d="${path(v)}" fill="none" ${st('#7fa9c0',.26)} stroke-linecap="round"/></g>`);pin('ridge',2.2,top+.5)}
 if(G.cloth){const C=G.cloth,a=G.ridge?3.4:.2;const whole=C.side==='Whole roof';for(const s of whole?[0]:C.side==='Both'?[1,-1]:C.side==='East'?[1]:[-1]){const q=path(whole?[...along(P,0,C.wide/2,.42,-1).reverse(),...along(P,0,C.wide/2,.42,1)]:along(P,a,Math.min(a+C.wide,ck?99:21),.42,s));o+=hot('cloth',`<path class="su-cl" d="${q}" fill="none" stroke="${C.color==='Black'?'#111':'#33453c'}" stroke-width=".74" stroke-linecap="round"/><path d="${q}" fill="none" stroke="${COL[C.color]}" stroke-width=".5" stroke-linecap="round"/>`)}
  const mid=along(P,whole?0:a,whole?C.wide/2:Math.min(a+C.wide,21),.42,C.side==='West'?-1:1);pin('cloth',...mid[Math.floor(mid.length*.32)])}
 return `<svg class="su-svg" viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}" role="img" aria-label="${HOUSES[who][0]}, seen from its south end"><defs><linearGradient id="suG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fcb7e"/><stop offset="1" stop-color="#6fae4e"/></linearGradient><pattern id="suN" width=".34" height=".34" patternUnits="userSpaceOnUse"><rect width=".34" height=".34" fill="#eef3ee"/><path d="M0 0H.34M0 0V.34" stroke="#5d7064" stroke-width=".07"/></pattern></defs>${o}</svg>`}
function paint(){const b=$('.su-pic');if(!b)return;const r=b.getBoundingClientRect();if(!r.width)return;$('.su-art',b).innerHTML=section(r.width,r.height);
 const s=$('.su-svg',b);s.classList.toggle('dim',!!pick);$$('.su-hot',s).forEach(g=>g.classList.toggle('lit',(pick==='usual'?'doors':pick)===g.dataset.k));
 const t=$('.su-tag',b),p=PIN[pick],q=PIN._;t.hidden=!p||!G[pick];if(!t.hidden){const k=KIND[pick],f=k.f(G[pick]);t.innerHTML=`<b>${nameOf(pick)}</b><span>${f?nb(f.join(' ')):'Not said'}</span>`;if(phone()){t.style.left=t.style.top='8px';t.style.setProperty('--h','0px')}else{const X=(p[0]-q.x0)*q.pf,Yy=(-p[1]-q.y0)*q.pf,w=t.offsetWidth;t.style.left=clamp(X-w/2,8,r.width-w-8)+'px';const up=clamp(Yy-t.offsetHeight-26,30,r.height);t.style.top=up+'px';t.style.setProperty('--x',clamp(X-clamp(X-w/2,8,r.width-w-8),12,w-12)+'px');t.style.setProperty('--h',Math.max(6,Yy-up-t.offsetHeight)+'px')}}
 const sh=shape(),W=sh[sh.length-1][0],d=$('.su-dim',b);d.style.left=(-W-q.x0)*q.pf+'px';d.style.width=2*W*q.pf+'px';d.textContent=G.house.wide+' ft'}

/* ── Setup ── */
function fields(k,d){return KIND[k].x.map(([f,name,u,by,lo,hi])=>{if(typeof u==='function')u=u();const v=d[f],nil=v==null;
 const part=Array.isArray(u)?u.length>5?`<select class="su-sel" data-sel="${k}:${f}" aria-label="${name}">${u.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>`:seg(name,u,v,`set:${k}:${f}`,f==='color'?COL:null):step(`st:${k}:${f}`,nil?'Not said':u==='h'?clock(v):nb(num(v)+(u?(u==='%'?'%':' '+u):'')),nil?'none':'');
 return `<div class="su-f"><span>${name}${nil&&Array.isArray(u)?'<small>Not said</small>':''}</span>${part}</div>`}).join('')}
function more(k,d){let o='';
 if(k==='cloth'){const r=REC[who],best=r&&(r.am>50?'East':'West'),n=r&&(d.side==='East'?r.am:100-r.am);o+=`<div class="su-say">${eff('down','more',cut(d)+'%','of a clear July day’s light')}${d.side==='Whole roof'?eff('same','','All day','one piece over the ridge, morning and afternoon alike'):!r?'':d.side==='Both'?eff('same','','All day','two pieces, for twice the light'):d.side===best?eff('up','less',n+'%',`of the hours over 90 °F come while the sun is on this side`):eff('up','less',(100-n)+'%',`of the hours over 90 °F on the ${best.toLowerCase()}, against ${n}% on this side`)}</div>`}
 if(k==='net'){const m=MESH[d.mesh];o+=`<div class="su-say">${eff('down','more',m[0],'less air through the sides, estimated')}</div><p class="su-p">${m[1]}${d.mesh==='50 mesh'?' Purdue’s tunnel trials on this beetle favored 25 mesh, though its own reports disagree on the size of the holes. Price it before this one goes in for good.':''}</p>`}
 if((k==='heater'||k==='backup')&&d.btu&&d.fuel==='Natural gas')o+=`<p class="su-p">${nb(`At full fire it burns ${+(d.btu/1e5).toFixed(2)} therms an hour, about $${(d.btu/1e5*1.977).toFixed(2)}.`)}</p>`;
 if(k==='doors'&&!G.net&&d.wide>=6)o+=`<p class="su-p">Half open counts as ${nb(d.wide/2+' ft')}.</p>`;
 if(k==='shutter'&&(who==='a'||who==='b')&&d.by==='Own thermostat')o+=`<p class="su-p">${nb('You want it on the controller. Cool 2 is free.')}</p>`;
 return o}
function rowOf(k){const d=G[k],K=KIND[k],f=K.f(d),open=pick===k,said=saved&&saved.k===k&&saved.who===who,sw=k==='cloth'&&REC[who]&&(REC[who].am>50?'East':'West');
 return `<section class="su-r${open?' open':''}" data-k="${k}"><button class="su-h" type="button" aria-expanded="${open}" data-a="pick:${k}">${icon(K.i)}<span class="cs-nt"><b>${nameOf(k)}</b><span>${nb(K.d(d,G))}${sw&&!['Both','Whole roof'].includes(d.side)&&d.side!==sw?`<em class="su-go">More use on the ${sw.toLowerCase()}</em>`:''}</span></span><span class="su-fig${f?'':' none'}">${f?`<b>${f[0]}</b>${f[1]?`<i>${f[1]}</i>`:''}`:k==='usual'?'Not set':'Not said'}</span><svg viewBox="0 0 16 16" class="su-chev" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></button>${open?`<div class="su-b">${more(k,d)}${k==='usual'&&!d.set?`<p class="su-p">${nb('A day to start from: both doors all the way, 9 am to 4 pm, on days over 70 °F outside. Wind, or a night under 40 °F, counts them as shut.')}</p>${btn('usual','Start with this','primary')}`:fields(k,d)}<div class="su-end">${said?`<span role="status">Saved.</span>${link('undo','Undo')}`:`<span>${d.src?nb(d.src)+'. ':''}Used for ${K.u}.</span>`}${!said&&['house','heater','boiler','doors'].includes(k)?'':said?'':btn('drop:'+k,'Not in this house','small quiet')}</div></div>`:''}</section>`}
function setup(){const host=$('#clSeason');host.hidden=false;$('#clSeason').className='cs su';use(who);
 const ks=ORDER.filter(k=>G[k]&&!(k==='usual'&&G.net));let g='';
 const left=ORDER.filter(k=>k in ADD&&!G[k]&&k!=='usual'&&!(k==='cloth'&&who==='glass'));
 host.innerHTML=`<div class="card su-card"><div class="su-l"><div class="su-pic"><div class="su-art"></div><span class="su-we w">West</span><span class="su-we e">East</span><span class="su-dim"></span><div class="su-tag" hidden></div></div><div class="su-t"><h3>${HOUSES[who][0]}</h3><p>${HOUSES[who][1]}</p></div></div>
 <div class="su-list">
 ${ks.map(k=>{const G1=KIND[k].g,h=G1===g?'':`<header class="cs-grp"><h3>${G1}</h3></header>`;g=G1;return h+rowOf(k)}).join('')}
 <div class="su-add">${saved&&saved.gone&&saved.who===who?`<span role="status">${saved.gone} taken out.</span>${link('undo','Undo')}`:''}${adding?`<span>Add</span>${left.map(k=>btn('add:'+k,KIND[k].n)).join('')}${btn('adding','Cancel','quiet')}`:btn('adding','Add something')}</div></div></div>`;
 head2();paint()}
function head2(){const pg=$('#clPages');if(pg&&!$('[data-page=setup]',pg)){pg.insertAdjacentHTML('beforeend','<button type="button" data-page="setup">Setup</button>')}$$('#clPages button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.page===(tab==='setup'?'setup':'now')));
 const v=$('#clViews');if(!v)return;if(tab==='setup'&&!$('[data-id=cuke]',v))v.insertAdjacentHTML('beforeend','<button type="button" data-id="cuke"><span>Cuke house</span></button>');const all=$('[data-id=all]',v);if(all)all.hidden=tab==='setup';
 if(tab==='setup')$$('button',v).forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===who));$$('#clViews .cl-dot').forEach(e=>e.hidden=true)}

/* ── worked by hand ── */
const ENDS=['north','south'],state=n=>n===1?'open':n?'half open':'shut',any=()=>D.north+D.south>0;
const doorWord=()=>D.north===D.south?'both '+state(D.north):!D.north?'south '+state(D.south):!D.south?'north '+state(D.north):`north ${state(D.north)}, south ${state(D.south)}`;
/** Scout's word on the doors for the day shown: what to do, why, and what it does. */
function advice(){const q=DAYS[day],i=q.in[who],to=day==='hot'?1:0,miss=ENDS.filter(e=>D[e]!==to),w=miss[0],two=miss.length===2;
 if(day==='hot'){const A=G.doors.wide*G.doors.high,x=c=>88*c*A*q.mph/(G.shutter?G.shutter.cfm*G.shutter.n:2697),lo=Math.round(x(.25)),hi=Math.round(x(.35)),e=eff('up','less',`${lo} to ${hi}×`,'the shutter fan’s air with both open, estimated')+'<span class="cs-crop">Crop: uses more water</span>',t=`${q.out} °F outside, ${i} °F inside, a light breeze`;
  return miss.length?{say:two?'Open both doors':D[w]?`Open the ${w} door all the way`:`Open the ${w} door too`,why:t+(two?'.':'. One door trades air only at its own end.'),e,to}:{say:'Leave both open until about 4 pm',why:t+'.',e,to}}
 if(day==='damp'){const s=`The air outside is as wet as the air inside: dew point ${q.dew} °F against ${q.idew[who]}.`;return miss.length?{say:two?'Shut both doors':`Shut the ${w} door`,why:s,e:eff('down','less','Leaf mold','the house stays warmer than outside, so leaves stay drier'),to}:{say:'Keep both shut tonight',why:s,e:'<span class="cs-as">Nothing to change</span>',to}}
 return miss.length?{say:two?'Shut both doors':`Shut the ${w} door`,why:`${q.out} °F outside. Gusts to 60 mph from Thursday, 7 am.`,e:eff('down','less','Gas','the house can hold its heat'),to}:{say:'Keep both shut, latched by Wednesday night',why:'Gusts to 60 mph are forecast from Thursday, 7 am.',e:'<span class="cs-as">Nothing to change</span>',to}}
const PLANT='M-7 0C-7 -22 -4 -34 0 -42C4 -34 7 -22 7 0Z';
function doorway(e,to){const n=D[e],from=slid[e]??n,go=to!==n,U=36.8,a=(x,l)=>`<path class="dw-ar" d="M${x+(l?9:-9)} 52H${x+(l?-9:9)}M${x+(l?-3:3)} 46L${x+(l?-9:9)} 52L${x+(l?-3:3)} 58"/>`;
 const leaf=(s)=>`<g class="dw-leaf ${s<0?'l':'r'}"><rect x="${s<0?80-U:80}" y="15" width="${U}" height="73" fill="#fbfdfc" stroke="#97a59e" stroke-width="1.200"/><path d="M${s<0?80-U+6:86} 22H${s<0?74:80+U-6}V54H${s<0?80-U+6:86}Z" fill="#e3ebee"/><path d="M${s<0?76:84} 60v9" stroke="#6b7d7a" stroke-width="2" stroke-linecap="round"/>${go?a(s<0?80-U/2:80+U/2,to>n?s<0:s>0):''}</g>`;
 return `<section class="dw" data-end="${e}"><header><b>${cap(e)} door</b><span>${nb(D.at[e])}</span>${D.was&&D.was.e===e?link('undoor','Undo'):''}</header><div class="dw-box"><button class="dw-pic" type="button" data-door="${e}" style="--o:${from}" data-o="${n}" aria-label="${cap(e)} door, ${state(n)}. Press to mark it ${n?'shut':'open'}, or slide it"><svg viewBox="0 0 160 92" aria-hidden="true"><rect width="160" height="92" fill="#d7e1ee"/><path d="M22 0V88M138 0V88" stroke="#b4c2d2"/><rect y="80" width="160" height="8" fill="#c98f4a"/><rect x="${80-2*18.4}" y="15" width="73.600" height="73" fill="${season()?'#86ad8c':'#cdbf9f'}"/>${season()?[-24,0,24].map(x=>`<path d="${PLANT}" transform="translate(${80+x} 88)" fill="#4f8a5c"/>`).join(''):'<path d="M43 80H117" stroke="#b7a67f" stroke-width="3"/>'}${leaf(-1)}${leaf(1)}<path d="M4 12H156" stroke="#7c8a86" stroke-width="3" stroke-linecap="round"/><rect y="88" width="160" height="4" fill="#e2cf9f"/></svg></button><div class="dw-w" role="group" aria-label="${cap(e)} door">${[[0,'Shut'],[.5,'Half'],[1,'Open']].map(([v,t])=>`<button type="button" aria-pressed="${n===v}" class="${go&&v===to?'go':''}" data-a="door:${e}:${v}">${t}</button>`).join('')}</div></div></section>`}
const AX=['05-20','09-25'],at=s=>(ms(s)-ms(AX[0]))/(ms(AX[1])-ms(AX[0])),pl=f=>`calc(var(--p) + (100% - 2 * var(--p)) * ${clamp(f,0,1).toFixed(4)})`;
/** One line for the season: the cloth over the hot weeks, and 2026's under it with the way each end moves. */
function track(){const on0=S.on||planned('on'),off0=S.off||planned('off'),was='07-27',T1=season()?at(today()):-1;
 const plate=(k,s,did)=>`<button type="button" class="cs-pl ${did?'did':'now'}" style="left:${pl(at(s))}" data-cal="${k}" aria-label="${k==='on'?'Put on':'Take off'} ${word(s)}. Press to change the day">${short(s)}</button>`,ar=(a,b,cls='')=>`<span class="cs-ar left ${cls}" style="left:${a};right:calc(100% - ${b})"><s></s></span>`;
 return `<div class="hb-tk">${['06-15','07-15','08-15','09-12'].map((m,i)=>T1>=0&&Math.abs(at(m)-T1)<.13?'':`<i class="hb-mo" style="left:${pl(at(m))}">${['June','July','August','Sept'][i]}</i>`).join('')}<i class="cs-rail"></i><span class="hb-cl" style="left:${pl(at(on0))};right:calc(100% - ${pl(at(off0))})"><i>Hot weeks</i></span>${T1>=0?`<i class="hb-now" style="left:${pl(T1)}"><b>Today</b></i>`:''}${plate('on',on0,!!S.on)}${plate('off',off0,!!S.off)}
 <span class="hb-was" style="left:${pl(at(was))}"></span>${ms(on0)<ms(was)?ar(pl(at(on0)),pl(at(was)),'a'):''}${ar(pl(at(off0)),'100%','b')}<i class="hb-wl" style="left:${pl(at(was))}">2026: late July until very late</i></div>`}
function clothSays(){const r=REC[who],n=Math.round((ms(today())-ms(planned('off')))/DAY),mine=PLAN[who].on||PLAN[who].off;
 if(S.said)return{say:S.said,why:S.on&&!S.off?`Scout says take it off about ${word(planned('off'))}.`:'Scout starts again with next year’s forecast.',done:1};
 if(late())return{say:'Take the cloth off now',why:`${n} days past ${word(planned('off'))}. The hot weeks are over and it only costs light.`,late:1};
 if(isOn())return{say:`Take the cloth off about ${word(planned('off'))}`,why:`On since ${word(S.on)}. Scout moves the day if the heat lasts.`};
 if(due())return{say:'Put the cloth on now',why:`The hot weeks began ${word(r.on)} in 2026.`,late:1};
 return{say:`Put the cloth on ${word(planned('on'))}, off ${word(planned('off'))}`,why:mine?`Your days. Scout said ${word(r.on)} and ${word(r.off)}.`:'From the first to the last week of 2026 with 12 or more hours over 90 °F.'}}
function byHand(){const w=why;
 if(who==='glass')return `<section class="cs hb"><header class="cs-grp"><h3>Worked by hand</h3></header><div class="hb-r one">${icon('door')}<div class="cs-nt"><b>Its door is not measured yet</b><span>With its size and how it opens, it works here like the doors of Houses A and B.</span></div>${btn('setup:doors','Say its size')}</div></section>`;
 const a=advice(),c=G.cloth,cs=c&&clothSays(),r=REC[who];
 return `<section class="cs hb"><header class="cs-grp"><h3>Worked by hand</h3><span>Mark what you did. Nothing here moves by itself</span>${link('setup:doors','Setup')}</header>
 ${G.net?`<div class="hb-r one">${icon('net')}<div class="cs-nt"><b>The doors stay shut</b><span>This house has a bug net.</span></div></div>`:`<div class="hb-r">${icon('door')}<div class="cs-nt"><b>${nb(a.say)}</b><span>${nb(a.why)}</span></div><div class="dw-two">${doorway('north',a.to)}${doorway('south',a.to)}</div><div class="cs-im">${a.e}</div></div>`}
 ${c?`<div class="hb-r">${icon('cloth')}<div class="cs-nt"><b>${cs.late?'<i class="cl-dot watch"></i>':''}${nb(cs.say)}</b><span>${nb(cs.why)} ${link('why:cloth','Why',`aria-expanded="${w==='cloth'}"`)}</span><div class="hb-do">${cs.done?link('uncloth','Undo'):isOn()?btn('today:off','Took it off today'):season()?btn('today:on','Put it on today'):PLAN[who].todo?`<span role="status">${nb('On To do for both days')}</span>${link('todo','Undo')}`:btn('todo','Put both days on To do')}${(PLAN[who].on||PLAN[who].off)&&!cs.done?link('scout','Back to Scout’s days'):''}</div></div>${track()}<div class="cs-im">${eff('down','more',cut(c)+'%','of July’s light')}<span class="cs-crop">No cooling of the air seen in 2026</span></div>
 ${w==='cloth'?`<div class="cs-wt hb-why"><figure>${curve(c)}<figcaption>Gray is what the cloth takes from a clear July day</figcaption></figure><div><p>${nb(`In 2026 the cloth stayed up long after it was any use: past ${word(r.last)} no hour reached 90 °F in ${TAB[who]}, so from then on it only cost light.`)}</p><p>${nb(`After it went on, mornings were ${r.cool} °F cooler, give or take ${r.err}: too little to tell from none. Leaves and fruit may run cooler in its shade. Nothing measured that.`)}</p><p>${nb('The 12 hours is a starting rule. In 2027 the forecast and the weekly walk move the days.')}</p></div></div>`:''}</div>`:''}</section>`}
function controls(){const L=$('.cl-lines');if(!L)return;$$('.hb',L).forEach(e=>e.remove());const p=$('.cl-pilot',L);p?p.insertAdjacentHTML('afterend',byHand()):L.insertAdjacentHTML('afterbegin',byHand());
 $$('.cl-tabs button').forEach(b=>{if(b.dataset.tab==='gear'||b.textContent==='Equipment'&&b.closest('.cl-tabs'))b.remove()});$$('.cl-rung button,.cl-board button').forEach(b=>{if(b.textContent.trim()==='Equipment'){b.textContent='Setup';b.dataset.a='setup:'+(who==='glass'?'boiler':'backup')}});
 head2();requestAnimationFrame(()=>{$$('.dw-pic').forEach(b=>{b.getBoundingClientRect();b.style.setProperty('--o',b.dataset.o)});slid={}});
 const c=$('.cl-shut');if(!c||who==='glass')return;const s=$('small',c),b=$('b',c),k=ENDS.filter(e=>D[e]).length;s.dataset.was=s.dataset.was||s.textContent;b.dataset.was=b.dataset.was||b.textContent;const w=k===2?'both doors':`the ${D.north?'north':'south'} door`,done=c.classList.contains('done');
 b.textContent=k&&done?'Vents and louvers are closed':b.dataset.was;s.textContent=!k?s.dataset.was:done?`${cap(w)} still open. Shut by hand`:`${s.dataset.was}. Shut ${w} by hand`}
const ico=(d,x='')=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" class="cl-ico"><path d="${d}"/>${x}</svg>`,icoDoor=o=>ico(o?'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21M8 20V11H5.500M16 20V11H18.500':'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21M8 20V11H16V20M12 11V20'),icoCloth=()=>ico('M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20H3','<path d="M14 5.200C17 6.500 19 8.500 19.700 11.500" stroke-width="4"/>');
function all(){const w=who;for(const id of['a','b']){use(id);const c=$(`.cl-card[data-id=${id}]`);if(!c)continue;$$('.hand,.do1',c).forEach(e=>e.remove());const a=G.net?null:advice(),k=any(),cs=G.cloth&&clothSays(),l=[];if(a&&ENDS.some(e=>D[e]!==a.to))l.push(a.say);if(cs&&cs.late)l.push(cs.say);
  c.insertAdjacentHTML('beforeend',`<div class="cl-eqs hand"><button class="cl-eq ${k?'on':''}" type="button" data-a="go:${id}">${icoDoor(k)}Doors: ${nb(doorWord())}</button>${G.cloth?`<button class="cl-eq ${isOn()?'on':''}" type="button" data-a="go:${id}">${icoCloth()}Cloth ${isOn()?'on':'off'}</button>`:''}</div>${l.map(t=>`<p class="cl-clash do1">${link('go:'+id,t)}</p>`).join('')}`)}use(w);head2()}

/* ── the cloth and the open door on the page's own house: its projection, js/climatescene.js ── */
const P3=30*Math.PI/180,Q3=13*Math.PI/180,pt=p=>(p[0]*Math.cos(P3)-p[2]*Math.sin(P3)).toFixed(2)+' '+(-p[1]*Math.cos(Q3)+(p[0]*Math.sin(P3)+p[2]*Math.cos(P3))*Math.sin(Q3)).toFixed(2);
function drawOn(s){$$('.hs-add',s).forEach(e=>e.remove());const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('class','hs-add');const C=G.cloth;
 const strip=sd=>{let a=0;const o=[];for(let i=0;i<PROF.length;i++){if(i)a+=Math.hypot(PROF[i][0]-PROF[i-1][0],PROF[i][1]-PROF[i-1][1]);if(a>=(C.side==='Whole roof'?0:3.1)&&a<=(C.side==='Whole roof'?C.wide/2:3.4+C.wide))o.push([sd*PROF[i][0],PROF[i][1]])}return o};let h='';
 if(C&&isOn()){const l=C.long/2;if(C.side!=='West'){const q=strip(1),d='M'+q.map(p=>pt([p[0],p[1],l])).join('L')+'L'+[...q].reverse().map(p=>pt([p[0],p[1],-l])).join('L')+'Z';h+=`<path d="${d}" fill="${COL[C.color]}" fill-opacity="${(.72+C.op/260).toFixed(2)}" stroke="${INK}" stroke-opacity=".55" stroke-width=".16"/>`;for(let z=-l+6;z<l;z+=6)h+=`<path d="M${q.map(p=>pt([p[0],p[1],z])).join('L')}" fill="none" stroke="${C.color==='Black'?'#fff':INK}" stroke-opacity=".14" stroke-width=".12"/>`}
  if(C.side!=='East'){const q=strip(-1),d=`M${q.map(p=>pt([p[0],p[1],24.1])).join('L')}`;h+=`<path d="${d}" fill="none" stroke="${INK}" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${COL[C.color]}" stroke-width=".62" stroke-linecap="round"/>`}}
 if(D.south&&!G.net&&who!=='glass'){const R=(a,b,f,e='')=>`<path d="M${[[a,.1,24.1],[b,.1,24.1],[b,7.9,24.1],[a,7.9,24.1]].map(pt).join('L')}Z" fill="${f}" ${e}/>`,k=4*D.south,L='stroke="#8d9b93" stroke-width=".14"';h+=R(-4.6,4.6,'#7fa787');for(const v of D.south===1?[-2.6,0,2.6]:[0])h+=`<path d="M${[[v-1.2,.1,24.1],[v-.9,3.6,24.1],[v,6,24.1],[v+.9,3.6,24.1],[v+1.2,.1,24.1]].map(pt).join('L')}Z" fill="#4f8a5c"/>`;h+=R(-4.6-k,-k,'#fbfdfc',L)+R(k,4.6+k,'#fbfdfc',L)}
 g.innerHTML=h;s.append(g)}

/* ── a day picked: the planner's one calendar, which says what the day would do ── */
function hoursBefore(s,a,b){return Object.entries(REC[who].wk).filter(([w])=>ms(w)>=a&&ms(w)<b).reduce((n,[,v])=>n+v,0)}
function tell(k,s){const r=REC[who],t=ms(s),d=Math.round((t-ms(r[k]))/DAY);if(k==='on'){const m=hoursBefore(s,ms('05-01'),t);return `<p><b>${d===0?'Scout’s day':Math.abs(d)+' days '+(d<0?'before':'after')+' Scout’s'}</b></p><p>${m} hours over 90 °F came before it in 2026</p>`}
 const m=hoursBefore(s,t,ms('12-01'));return `<p><b>${d===0?'Scout’s day':Math.abs(d)+' days '+(d<0?'before':'after')+' Scout’s'}</b></p><p>${m} hours over 90 °F came after it in 2026</p>`}
function openCal(k,from){closeCal();const did=k==='on'?S.on:S.off,cur=did||planned(k),yr=2027;let m=+cur.slice(0,2);const c=document.createElement('div');c.className='card float card-cal';c.setAttribute('role','dialog');cal=c;
 const ok=s=>s>='04-01'&&s<='11-30'&&(k==='on'?s<(S.off||planned('off')):s>(S.on||planned('on')))&&(!did||s<=today());
 const fill=()=>{const b=(new Date(yr,m-1,1).getDay()+6)%7,n=new Date(yr,m,0).getDate(),iso=d=>String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  c.innerHTML=`<header class="card-head"><div class="card-title"><h2>${k==='on'?did?'Put on':'Put the cloth on':'Take the cloth off'}</h2></div><button class="icon-btn card-x" type="button" aria-label="Close" data-c="x">×</button></header><div class="card-cal-month"><b>${MON[m-1]} ${yr}</b><button class="icon-btn" type="button" aria-label="The month before" data-c="-1">‹</button><button class="icon-btn" type="button" aria-label="The month after" data-c="1">›</button></div><div class="card-cal-grid">${['M','T','W','T','F','S','S'].map(x=>`<span class="card-cal-wd">${x}</span>`).join('')}${'<i></i>'.repeat(b)}${[...Array(n)].map((_,i)=>`<button class="card-cal-day${iso(i+1)===cur?' cur':''}${iso(i+1)===REC[who][k]?' scouts':''}" type="button" data-day="${iso(i+1)}" ${ok(iso(i+1))?'':'disabled'} aria-label="${MON[m-1]} ${i+1}">${i+1}</button>`).join('')}</div><div class="card-cal-says">${nb(tell(k,cur))}</div>`};
 fill();c.addEventListener('pointerover',e=>{const d=e.target.dataset.day;if(d)$('.card-cal-says',c).innerHTML=nb(tell(k,d))});c.addEventListener('focusin',e=>{const d=e.target.dataset.day;if(d)$('.card-cal-says',c).innerHTML=nb(tell(k,d))});
 c.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();const b=e.target.closest('button');if(!b)return;if(b.dataset.c==='x')return closeCal();if(b.dataset.c){m=clamp(m+ +b.dataset.c,4,11);return fill()}const d=b.dataset.day;if(did)S[k]=d;else PLAN[who][k]=d===REC[who][k]?'':d;closeCal();show()});
 document.body.append(c);const a=from.getBoundingClientRect(),w=c.offsetWidth,h=c.offsetHeight;c.style.left=clamp(a.left+a.width/2-w/2,8,innerWidth-w-8)+'px';c.style.top=(a.bottom+8+h<innerHeight?a.bottom+8:Math.max(8,a.top-h-8))+'px'}
const closeCal=()=>{if(cal){cal.remove();cal=null}};

/* ── what is on screen ── */
let shown='';
function fit(){const card=$('.cl-house');if(!card)return;const hd=$('#clHead').getBoundingClientRect(),tm=$('#clTime').getBoundingClientRect(),R=$('.cl').getBoundingClientRect(),full=innerWidth<=720,gap=12,set=(n,v)=>card.style.setProperty(n,Math.round(v)+'px');set('--stage-t',full?R.top:hd.bottom+gap);set('--stage-l',hd.left);set('--stage-w',hd.width);set('--time-h',innerHeight-tm.top);const pic=$('.cl-pic'),sc=$('#clScene.open');if(pic&&sc&&innerWidth>860){const r=pic.getBoundingClientRect(),hs=$('.fs-hs',sc),h0=+(sc.dataset.h0||(sc.dataset.h0=parseFloat(sc.style.height)));Object.assign(sc.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});for(const e of $$('.fs-sky,.fs-field,.fs-trw,.fs-hs,.cl-labs,#clLabs',sc))e.style.translate=`0 ${clamp((r.height-h0)/2,-60,400)}px`;$('.fs-stage',sc).style.background='linear-gradient('+(day==='damp'?'#0d1230 50%,#17324b 50%':'#539ee7 50%,#6fae4e 50%')+')'}}
const box=()=>tab==='setup'?$('#clDesk'):tab==='controls'?$('.cl-scroll:not([hidden])'):$('#clDesk')||$('.cl');
function show(top){const key=`${day}-${size()}-${tab==='all'?'all':tab==='setup'?'season':who+'-controls'}`,b0=box(),y=!top&&b0?b0.scrollTop:0,f=document.activeElement&&document.activeElement.dataset,fa=f&&(f.a?`[data-a="${f.a}"]`:f.door?`[data-door="${f.door}"]`:f.cal?`[data-cal="${f.cal}"]`:'');
 if(shown!==key){const c=PAGES[key];document.body.innerHTML=c.html;document.body.className=c.cls+' drawn';for(const[k,v]of Object.entries(c.data))document.body.dataset[k]=v;shown=key;$$('.arrive').forEach(e=>e.classList.remove('arrive'));fit()}
 use(who);({setup,controls,all})[tab]();const w=who,fx=$$('svg.fs-fx');if(tab!=='setup')['a','b'].forEach((id,i)=>{use(id);if(fx[i])drawOn(fx[i])});use(w);
 if(box())box().scrollTop=y;if(fa){const e=$(fa);if(e)e.focus({preventScroll:true})}parent!==window&&parent.postMessage({at:tab==='setup'?'setup':tab==='all'?'all':'controls'},'*')}
function go(id,t,k){closeCal();const w=who;if(id)who=id;tab=t;if(who==='cuke'&&t!=='setup')who='a';if(w!==who||k!==undefined)pick=k||'';adding=false;use(who);show(true);if(k&&t==='setup')near()}
function near(){const e=$('.su-r.open'),b=box();if(!e||!b)return;const top=phone()?$('.su-l').getBoundingClientRect().bottom:b.getBoundingClientRect().top+12,r=e.getBoundingClientRect(),low=b.getBoundingClientRect().bottom-12;if(r.top<top)b.scrollTop+=r.top-top-4;else if(r.bottom>low)b.scrollTop+=Math.min(r.top-top-4,r.bottom-low)}
const keep=k=>saved={k,who,was:JSON.stringify(G)};
function act(a){const[k,x,y,z]=a.split(':');closeCal();
 if(k==='go')return go(x,'controls');if(k==='setup')return go('','setup',G[x]?x:'doors');
 if(k==='pick'){pick=pick===x?'':x;saved=null;show();return near()}
 if(k==='adding')adding=!adding;else if(k==='add'){keep(x);saved=null;G[x]={...ADD[x]};if(x==='cloth'){G.cloth.long=G.house.long;if(!G.ridge){G.cloth.side='Whole roof';G.cloth.wide=roofOver()}}if(x==='ridge'&&G.cloth&&G.cloth.side==='Whole roof')Object.assign(G.cloth,{side:'Both',wide:20});pick=x;adding=false;show();return near()}
 else if(k==='drop'){keep(x);saved.gone=nameOf(x);delete G[x];if(x==='ridge'&&G.cloth&&G.cloth.side==='Both')Object.assign(G.cloth,{side:'Whole roof',wide:roofOver()});pick=''}
 else if(k==='usual'){keep('usual');G.usual.set=true}
 else if(k==='st'){const[,,,by,lo,hi]=KIND[x].x.find(q=>q[0]===y);keep(x);const v=G[x][y];G[x][y]=v==null?lo:clamp(+(v+by*z).toFixed(1),lo,hi);G[x].src='You, just now'}
 else if(k==='set'){keep(x);if(y==='side')G.cloth.wide=z==='Whole roof'?roofOver():Math.min(G.cloth.wide,20);G[x][y]=z;if(x!=='usual')G[x].src='You, just now';if(y==='weave'&&z==='Aluminized')G[x].color='Silver';if(y==='color'&&z!=='Silver'&&G[x].weave==='Aluminized')G[x].weave=null}
 else if(k==='undo'){const w=JSON.parse(saved.was);for(const q in G)delete G[q];Object.assign(G,w);saved=null}
 else if(k==='door')mark(x,+y);
 else if(k==='undoor'){const w=D.was;slid={[w.e]:D[w.e]};D[w.e]=w.n;D.at[w.e]=w.at;D.was=null}
 else if(k==='why')why=why===x?'':x;
 else if(k==='todo')PLAN[who].todo=!PLAN[who].todo;else if(k==='scout')Object.assign(PLAN[who],{on:'',off:''});
 else if(k==='today'){S.back={on:S.on,off:S.off};if(x==='off')S.off=today();else{S.on=today();S.off=''}S.said=`Marked: ${x} ${word(today())}`}
 else if(k==='uncloth'){Object.assign(S,S.back,{said:''})}
 show()}
function mark(e,v,from){if(D[e]===v){slid=from==null?{}:{[e]:from};return}D.was={e,n:D[e],at:D.at[e]};slid={[e]:from==null?D[e]:from};D[e]=v;D.at[e]='you, just now'}
const tellBar=m=>parent!==window&&parent.postMessage({say:m},'*');
/* a door slides under the finger, or a press turns it over */
let drag=null;
document.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-door]');if(!b)return;const r=b.getBoundingClientRect();drag={b,e:b.dataset.door,x:e.clientX,y:e.clientY,side:e.clientX<r.left+r.width/2?-1:1,u:r.width*.23,o:+b.dataset.o,going:false}});
document.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;if(!drag.going&&Math.abs(dx)>6&&Math.abs(dx)>Math.abs(e.clientY-drag.y)){drag.going=true;drag.b.classList.add('held');drag.b.setPointerCapture&&drag.b.setPointerCapture(e.pointerId)}if(drag.going){drag.now=clamp(drag.o+dx*drag.side/drag.u,0,1);drag.b.style.setProperty('--o',drag.now)}});
let ate=false;
document.addEventListener('pointerup',()=>{if(drag&&drag.going){ate=true;setTimeout(()=>ate=false,60);const v=Math.round(drag.now*2)/2,d=drag;drag=null;mark(d.e,v,d.now);show();return}drag=null});
document.addEventListener('pointercancel',()=>{if(drag&&drag.going)show();drag=null});
document.addEventListener('click',e=>{if(ate){ate=false;e.preventDefault();return}const hot=e.target.closest('.su-hot');if(hot)return act('pick:'+hot.dataset.k);
 const b=e.target.closest('button,a,.cl-card,.lab');if(!b){closeCal();return}e.preventDefault();const d=b.dataset,w=(b.getAttribute('aria-label')||b.textContent).trim();
 if(d.a)return act(d.a);if(d.door){mark(d.door,D[d.door]?0:1);return show()}if(d.cal)return cal&&cal.k===d.cal?closeCal():openCal(d.cal,b);closeCal();
 if(d.page==='setup')return go(tab==='all'?'a':'','setup');if(d.page==='now'&&tab==='setup')return go('','controls');
 if(b.closest('#clViews')){if(d.id==='all')return go('','all');return go(d.id,tab==='setup'?'setup':'controls',tab==='setup'?'':undefined)}
 if(d.hook==='climate-tab-controls')return;if(d.hook==='climate-close')return go('','all');
 const c=e.target.closest('.cl-card,.lab');if(c&&TAB[c.dataset.id])return go(c.dataset.id,'controls');
 tellBar('Not part of this drawing')});
document.addEventListener('change',e=>{const s=e.target.dataset.sel;if(s)act('set:'+s+':'+e.target.value)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(cal)closeCal();else if(pick){pick='';show()}}
 const b=e.target.closest&&e.target.closest('[data-door]');if(b&&/^Arrow/.test(e.key)){e.preventDefault();mark(b.dataset.door,clamp(D[b.dataset.door]+(/Right|Up/.test(e.key)?.5:-.5),0,1));show()}});
addEventListener('message',e=>{const m=e.data;if(!m)return;if(m.day){day=m.day;if(who!=='cuke')use(who);show()}if(m.go)go('',m.go,m.go==='setup'?'':undefined)});
let last=size();addEventListener('resize',()=>{closeCal();if(size()!==last){last=size();show()}else{fit();paint()}});go('a','setup','');
