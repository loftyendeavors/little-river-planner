/* Successions, planned from a crop. The list says which crops run out and when the next sowing is due; the hills show one crop's year, pale for
 * what is planned and dark for what these sowings would add. The planner's own code works out every sowing (model.js). */
const E=LRFEngine,farm=makeFarm(PLAN,'2026-12-30'),phone=matchMedia('(max-width:760px)');
const I={back:'<path d="m15 5-7 7 7 7"/>',tick:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',down:'<path d="m6 9 6 6 6-6"/>',less:'<path d="M5 12h14"/>',more:'<path d="M5 12h14M12 5v14"/>',map:'<path d="M9 4 3.500 6.200v13.600L9 17.600l6 2.400 5.500-2.200V4.200L15 6.400 9 4ZM9 4v13.600M15 6.400V20"/>',find:'<circle cx="11" cy="11" r="6"/><path d="m20 20-4.500-4.500"/>',today:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>',house:'<path d="M4 20V11l8-6 8 6v9z"/>',field:'<path d="M4 19c2-6 4-10 5-14M20 19c-2-6-4-10-5-14M12 19V5"/>',basket:'<path d="M4 10h16l-2 9H6zM8 10l3-6M16 10l-3-6"/>',dots:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>'},i=n=>`<svg class=i viewBox="0 0 24 24" aria-hidden=true>${I[n]}</svg>`;
const NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'],word=n=>NUM[n]||String(n),low=s=>s.toLowerCase(),big=n=>Math.round(n).toLocaleString('en-US'),usd=n=>'$'+big(n);
const day=(d,o)=>new Date(d).toLocaleDateString('en-US',o||{month:'long',day:'numeric'}),brief=d=>day(d,{month:'short',day:'numeric'}),D=s=>E.s2d(s);
const span=(a,z,f=day)=>a.getMonth()===z.getMonth()?+a===+z?f(a):`${f(a)} to ${z.getDate()}`:`${f(a)} to ${f(z)}`;
const F=LRFForecast,much=(n,u)=>F.amount(n<10&&u==='lb'?+n.toFixed(1):Math.round(n),u,'produce'),MANY={bu:'bunches',bunch:'bunches',head:'heads',stem:'stems',lb:'pounds'};
const HARD=s=>s.replace(/([A-Z][a-z]+) (\d+)/g,'$1\u00a0$2');
const WHERE={bed:['bed','beds','Beds'],tower:['tower','towers','Towers'],containers:['crate','crates','Crates']};
const bare=new Set(),pic=c=>bare.has(c.id)?`<span class="pic letter" aria-hidden=true>${c.name[0]}</span>`:`<img class=pic src="photos/${c.id}.jpg" alt="" data-pic="${c.id}">`;
document.addEventListener('error',e=>{const id=e.target.dataset?.pic;if(id&&!bare.has(id)){bare.add(id);render()}},true);
const S={id:null,ask:null,open:null,pop:null,all:false,done:null,more:false,keep:null,changed:0};
const main=c=>Object.keys(c.kinds).filter(k=>WHERE[k]).sort((a,b)=>c.kinds[b].length-c.kinds[a].length)[0]||'bed';
const fresh=(c,g)=>({kind:main(c),from:g.from,to:g.to,n:0,each:0,off:new Set(),out:new Set(),moved:{},want:0,way:g.way||''});
const gap=c=>c.gaps[0],offer=c=>gap(c)?farm.propose(c.id,fresh(c,gap(c))):null,due=c=>{const p=offer(c);return p&&p.sowings.length?p.sowings.reduce((d,s)=>s.sow<d?s.sow:d,p.sowings[0].sow):null};
const now=()=>farm.crop(S.id),plan=()=>S.ask?farm.propose(S.id,S.ask):null;
const lacks=()=>farm.crops().filter(gap).sort((a,b)=>(due(a)||9e15)-(due(b)||9e15)),rest=()=>farm.crops().filter(c=>!gap(c)).sort((a,b)=>b.sown-a.sown||a.first-b.first);
function choose(id){S.id=id;S.keep=null;S.more=false;S.changed=0;S.pop=S.open=null;const c=now();S.ask=gap(c)?fresh(c,gap(c)):null}

function list(){
 const run=lacks(),ok=rest(),few=ok.slice(0,run.length>4?3:4),here=ok.find(c=>c.id===S.id),show=S.all?ok:here&&!few.includes(here)?[here,...few.slice(0,here.sown>1&&!here.rests.length?-1:-2)]:few,d=run.length&&due(run[0]);
 const row=c=>{const g=gap(c),s=g&&due(c);return `<button class=crop data-crop="${c.id}" aria-current=${c.id===S.id}>${pic(c)}<span><b>${c.name}</b>${g?`none ${span(D(g.from),D(g.to),brief)}`:`${span(c.first,c.last,brief)}`}</span><em>${g?s?`<b>Sow ${brief(s)}</b>`:'':c.sown>1&&!c.rests.length?i('tick'):''}</em></button>`};
 const group=(n,l)=>l.length?`<h3 class=grp>${n}</h3>${l.map(row).join('')}`:'';
 return `<h2 class=ans>${run.length?`${word(run.length)} ${run.length===1?'crop runs':'crops run'} out before the season ends.`:'Every crop is picked without a break.'}</h2>
 ${run.length?`<h3 class=grp>Runs Out</h3>${run.map(row).join('')}`:''}${group('No Break',show.filter(c=>c.sown>1&&!c.rests.length))}${group('With A Break',show.filter(c=>c.sown>1&&c.rests.length))}${group('Picked Once',show.filter(c=>c.sown<2))}
 ${S.all||show.length===ok.length?'':`<button class="np-key all" data-look=pale data-do=all>All ${farm.crops().length} Crops</button>`}${S.all?'<button class="np-key all" data-look=pale>A Crop Not In The Plan</button>':''}`}

function answer(c,p){
 const g=S.ask,sown=p&&p.sowings.length,f=sown&&p.sowings.reduce((d,s)=>s.sow<d?s.sow:d,p.sowings[0].sow);
 if(!g){const once=c.sown===1,left=gap(c),off=[...c.rests].sort((a,b)=>b.n-a.n)[0];
  return [left?`Still nothing to pick ${span(D(left.from),D(left.to))}.`:once?`Picked once, ${span(c.first,c.last)}.`:off?`Picked ${span(c.first,c.last)}, but not ${span(off.from,off.to)}.`:`Picked ${span(c.first,c.last)}, with no break.`,(off&&off.hot?`Too hot for it ${span(off.from,off.to)}. `:'')+`${word(c.sown)} ${c.sown===1?'sowing gives':'sowings give'} ${much(c.total,c.unit)}${c.price?`, about ${usd(c.total*c.price)}`:''}.`]}
 const h=c.rests.find(r=>r.hot),hot=h?` Too hot for it ${span(h.from,h.to)}.`:'';
 if(g.way)return [sown?g.way==='earlier'?`Pick from ${day(p.sowings[0].first)} instead of ${day(c.first)}.`:`Pick until ${day(p.sowings.at(-1).last)} instead of ${day(c.last)}.`:`Nothing more fits ${g.way==='earlier'?'before '+day(c.first):'after '+day(c.last)}.`,sown?`${word(p.sowings.length)} more ${p.sowings.length===1?'sowing':'sowings'}, ${p.sowings.length===1?'':'the first '}on ${day(f)}. ${missed(p)}`:'No place is open, or the season refuses it.'];
 return [`Nothing to pick ${span(D(g.from),D(g.to))}.`,!sown?p.error||'No bed is open for it.':p.open?`${word(p.sowings.length)} ${p.sowings.length===1?'sowing fills':'sowings fill'} part of it, ${p.sowings.length===1?'sown':'the first'} on ${day(f)}.`:`${word(p.sowings.length)} ${p.sowings.length===1?'sowing fills':'sowings fill'} it, ${p.sowings.length===1?'sown':'the first'} on ${day(f)}.${g.want?` That is about ${much(p.rate,c.unit)} a week.`:hot}`]}

/* pale behind: everything picked, with these sowings in. Dark in front: these sowings. Under the hills the same weeks as figures, and as beds. */
function chart(c,p,tall=184){
 const small=phone.matches,w=farm.weeks,own=p?p.own:w.map(()=>0),all=c.have.map((n,k)=>n+own[k]),used=all.map((n,k)=>n>.001?k:-1).filter(k=>k>=0);
 const a=Math.max(0,Math.min(used[0],farmWeek(S.ask&&S.ask.from,used[0]))-1),z=Math.min(w.length-1,used.at(-1)+1),mid=k=>(w[k].i0+w[k].i1+1)/2,from=w[a].i0,to=w[z].i1+1,near=k=>k>=a&&k<=z,ks=w.map((_,k)=>k).filter(near);
 const top=Math.max(...all),step=[1,2,5,10,20,25,50,100,200,250,500,1000].find(s=>top/s<=(small?3:3.6)),scale=[];for(let v=0;v<=top;v+=step)scale.push([v,v?`${big(v)}${v+step>top&&!small?' a week':''}`:'0']);
 const fig=n=>n<.05?'0':n<10&&c.unit==='lb'?String(+n.toFixed(1)):big(n),wide=small?12:33,byWeek=!small&&ks.length<=wide;
 const months=[...Array(12)].map((_,m)=>[farm.index(new Date(farm.year,m,1)),farm.index(new Date(farm.year,m+1,0))+1,m]).filter(([x,y])=>Math.min(y,to)-Math.max(x,from)>12),mm=([x,y])=>(Math.max(x,from)+Math.min(y,to))/2;
 const inMonth=(l,m)=>w.reduce((n,q,k)=>n+(q.start.getMonth()===m?l[k]:0),0);
 const cells=(l,look,plus)=>byWeek?ks.map(k=>[mid(k),plus?l[k]>.05?'+'+fig(l[k]):'':fig(l[k]),l[k]<.05?null:look]):months.map(q=>[mm(q),plus?inMonth(l,q[2])>.05?'+'+fig(inMonth(l,q[2])):'':fig(inMonth(l,q[2])),look]);
 const places=byWeek?ks.map((k,j)=>{const d=w[k].start,n=j===0||d.getDate()<=7;return [mid(k),n?brief(d):String(d.getDate())]}):months.map(q=>[mm(q),day(new Date(farm.year,q[2],1),{month:'short'})]);
 const g=S.ask&&!S.ask.way?[farm.index(D(S.ask.from)),farm.index(D(S.ask.to))+1]:null,peak=own.reduce((b,n,k)=>n>own[b]?k:b,0),pts=l=>ks.map(k=>[mid(k),l[k]]);
 const most=g&&!byWeek?months.map(q=>[Math.min(q[1],g[1])-Math.max(q[0],g[0]),q]).filter(x=>x[0]>6).map(x=>x[1]):[],band=!g?null:byWeek?g:most.length?[Math.max(from,most[0][0]),Math.min(to,most.at(-1)[1])]:null;
 const land=LRFParts.land({label:`${c.name}, ${MANY[c.unit]||'number'} a week. ${answer(c,p)[0]}`,from,to,tall:small?160:tall,high:top*(p&&p.units?1.42:1.16),scale,
  sheets:p&&p.units?[{points:pts(all)},{points:pts(own)}]:[{points:pts(all),tone:'pale'}],
  shade:months.filter(q=>q[2]%2).map(([x,y])=>[Math.max(x,from),Math.min(y,to)]),at:band,
  pins:p&&p.units?[{x:mid(peak),y:own[peak],name:innerWidth<760?brief(w[peak].start):`Week of ${brief(w[peak].start)}`,figure:'+'+much(own[peak],c.unit),look:'strong',above:true}]:[],places,
  rows:[{sheet:0,name:'Picked',cells:cells(all,'strong'),total:small?null:big(total(all))},...(p&&p.units?[{sheet:1,name:'New',cells:cells(own,null,true),total:small?null:'+'+big(p.units)}]:[])]});
 return {land,from,to}}
const total=l=>l.reduce((n,x)=>n+x,0),farmWeek=(s,or)=>{if(!s)return or;const d=D(s),k=farm.weeks.findIndex(w=>w.start<=d&&w.end>=d);return k<0?or:k};

/* the beds under the weeks they are picked. Those planted together in one garden share a bar; towers are one bar a planting day. */
function bars(c,p,{from,to}){
 const out=[],kinds=['bed','tower','containers'];
 for(const kind of kinds){const sets=new Map();
  for(const x of c.kinds[kind]||[]){const q=farm.place(x.p.bedId),k=kind==='bed'?`${q.garden}|${Math.round(x.r.first/6048e5)}`:x.p.date+(kind==='containers'?q.name:''),had=sets.get(k);if(had){had.beds.add(q.number);had.a=Math.min(had.a,+x.r.first);had.z=Math.max(had.z,+x.r.last)}else sets.set(k,{beds:new Set([q.number]),garden:q.garden,a:+x.r.first,z:+x.r.last,n:0})}
  const l=[...sets.values()].map(s=>({...s,n:0,count:s.beds.size}));
  if(p&&S.ask.kind===kind)for(const s of p.sowings)l.push({beds:new Set(s.beds.map(b=>farm.place(b).number)),garden:farm.place(s.beds[0]).garden,a:+s.first,z:+s.last,n:s.n,count:s.towers||s.crates||1});
  if(l.length)out.push([kind,l.sort((x,y)=>y.n&&!x.n?1:x.n&&!y.n?-1:x.a-y.a)])}
 return out.map(([kind,l])=>{const free=[],week=6048e5;
  const html=l.map(b=>{const a=Math.max(from,farm.index(new Date(b.a))),z=Math.min(to,Math.max(farm.index(new Date(b.z))+1,a+7));if(!(z>a))return '';let n=free.findIndex(r=>r.every(([x,y])=>a>=y||z<=x));if(n<0){n=free.length;free.push([])}free[n].push([a,z]);
   const no=[...b.beds].sort((x,y)=>String(x).localeCompare(String(y),'en',{numeric:true})),names=kind==='bed'?[`${b.garden} ${no.join(', ')}`,`${no.length>1?'beds':'bed'} ${no.join(', ')}`,no.length>1?`${no.length} beds`:`${no[0]}`]:kind==='tower'?[`${b.count} ${b.count===1?'tower':'towers'}`,`${b.count}`]:[`${b.garden} ${no[0]}`,`${b.count} ${b.count===1?'crate':'crates'}`,`${b.count}`];
   return `<span class="bed${b.n?' new':''}" data-names="${names.join('|')}" title="${names[0]}, picked ${span(new Date(b.a),new Date(b.z))}" style="left:${(a-from)/(to-from)*100}%;width:calc(${(z-a)/(to-from)*100}% - 2px);top:${n*36}px"></span>`}).join('');
  return `<div class="np-land-row bedrow" data-rule=true><span role=rowheader>${WHERE[kind][2]}</span><div class=lanes style="height:${free.length*36-4}px">${html}</div></div>`}).join('')}
/* the longest name that fits its bar */
function fit(){for(const b of document.querySelectorAll('.bed')){for(const s of [...b.dataset.names.split('|'),'']){b.textContent=s;if(b.scrollWidth<=b.clientWidth)break}}}

const pick=(attr,label,options)=>`<span class=pick><select aria-label="${label}" ${attr}>${options}</select>${i('down')}</span>`;
function sowing(c,s,was){
 const k=was||S.ask.kind,at=farm.place(s.beds[0]),kept=was&&s.key,open=kept?S.keep===s.key:!was&&S.open===s.n,no=[...new Set(s.beds.map(b=>farm.place(b).number))].sort((x,y)=>String(x).localeCompare(String(y),'en',{numeric:true}));
 const name=k==='tower'?`${s.towers} ${s.towers===1?'Tower':'Towers'}`:k==='containers'?`${s.crates} ${s.crates===1?'Crate':'Crates'}`:no.length>3?`${at.garden}, ${no.length} Beds`:`${at.garden} ${no.join(', ')}`;
 const roots=s.starts?[s.starts.sheets?`${s.starts.sheets} rockwool ${s.starts.sheets===1?'sheet':'sheets'}`:'',...s.starts.trays.map(t=>`${t.n} ${t.n===1?'tray':'trays'} of ${t.cells}`)].filter(Boolean).join(', '):'';
 const sorts=k==='bed'&&!was?farm.varieties(c.id):[],mine=!was&&s.list[0].p.varietyId;
 const note=s.why||[k==='bed'?'':new Set(s.beds.map(b=>farm.place(b).garden)).size>1?`${[...new Set(s.beds.map(b=>farm.place(b).garden))].join(' and ')}`:at.garden,roots?`start ${roots}`:''].filter(Boolean).join(', ');
 return `<div class=sow><${was&&!kept?'div class="row had"':`button class=row ${kept?`data-keep="${s.key}"`:`data-row=${s.n}`} aria-expanded=${open}`}><i class=no style="font-style:normal">${s.n}</i><span><b>${name}</b>${much(s.units,c.unit)}, ${span(s.first,s.last,brief)}</span><em><b>Sow ${brief(s.sow)}</b><span>${+s.plant===+s.sow?'in the ground':`plant ${brief(s.plant)}`}</span></em>${was&&!kept?'</div>':i('down')+'</button>'}
 ${open?`<div class=edit><div class=stp><button data-${kept?'shift':'move'}=-1 aria-label="A day sooner">${i('less')}</button><output>${+s.sow===+s.plant?'Sow':'Plant'} ${brief(s.plant)}</output><button data-${kept?'shift':'move'}=1 aria-label="A day later">${i('more')}</button></div>${k==='bed'&&!was?pick(`data-bedof=${s.n}`,'Bed',farm.open(c.id,'bed').filter(g=>!S.ask.off.has(g.id)).map(g=>`<optgroup label="${g.name}">${farm.eng.plan.beds.filter(b=>b.gardenId===g.id&&farm.fits(c.id,S.ask,s.n).has(b.id)).sort((a,b)=>String(a.bed).localeCompare(String(b.bed),undefined,{numeric:true})).map(b=>`<option value="${b.id}"${b.id===s.beds[0]?' selected':''}>${g.name} ${b.bed}</option>`).join('')}</optgroup>`).join('')):''}${sorts.length>1?pick(`data-sortof=${s.n}`,'Variety',(sorts.some(v=>v.id===mine)?'':'<option value="" selected>Any Variety</option>')+sorts.map(v=>`<option value="${v.id}"${v.id===mine?' selected':''}>${v.name}</option>`).join('')):''}<button class=np-key ${kept?'data-do=drop':`data-do=leave data-n=${s.n}`}>${kept?'Take Out':'Leave Out'}</button>${note?`<p class=why>${note[0].toUpperCase()+note.slice(1)}.</p>`:''}</div>`:''}</div>`}

const where=(c,p)=>{const k=S.ask.kind,names=[...new Set(p.sowings.flatMap(s=>s.beds.map(b=>farm.place(b).garden)))];return names.length?names.length>1?`${names.length} ${k==='tower'?'tower rows':'gardens'}`:names[0]:WHERE[k][2]};
const own=()=>S.ask&&(S.ask.off.size||S.ask.out.size||Object.keys(S.ask.moved).length||S.ask.n);
function tiles(c,p){
 const g=S.ask,k=g.kind,n=g.n||p.n,kinds=Object.keys(c.kinds).filter(x=>WHERE[x]);
 let pop='';
 if(S.pop==='when')pop=`<div class=pop>${c.gaps.length>1&&!g.way?c.gaps.map(x=>`<button class=opt data-gap="${x.from}" aria-pressed=${x.from===g.from&&x.to===g.to}><i>${i('tick')}</i>${span(D(x.from),D(x.to))}<span>none</span></button>`).join(''):''}<div class=line><b>First Week</b>${stepper('from',brief(D(g.from)))}</div><div class=line><b>Last Week</b>${stepper('to',brief(E.addDays(D(g.to),-6)))}</div>${g.way?'':`<div class=line><b>Amount A Week</b>${stepper('want',g.want?much(g.want,c.unit):'Any',!g.want,false)}</div>`}</div>`;
 if(S.pop==='where')pop=`<div class=pop>${farm.places(c.id).filter((x,j,l)=>x.kind==='bed'||l.findIndex(y=>y.kind===x.kind)===j).map(x=>{const on=x.kind===k&&!g.off.has(x.id);return `<button class=opt data-place="${x.kind}|${x.id}" aria-pressed=${on}><i>${i('tick')}</i>${x.kind==='bed'?x.name:WHERE[x.kind][2]}<span>${x.kind==='bed'?`${x.n} ${x.n===1?'bed':'beds'}`:''}</span></button>`}).join('')}</div>`;
 const sow=stepper('n',String(p.sowings.length),p.sowings.length<=1,n>=9);
 return `${k==='tower'&&p.sowings.length?`<div class=pair><div class="tile both"><small>Plantings</small>${sow}</div><div class="tile both"><small>Towers Each Time</small>${stepper('each',String(p.each),p.each<=1,p.each>=16)}</div></div>`:`<div class="tile how"><span><small>Sowings</small><b>${p.sowings.length>1?`${p.every} days apart`:p.sowings.length?'Just one':'None fit'}</b></span>${sow}</div>`}
 <div class=pair>${tile('when',g.way?g.way==='earlier'?'Before':'After':'Weeks To Fill',g.way==='earlier'?day(c.first):g.way?day(c.last):span(D(g.from),D(g.to),brief))}${tile('where','Where',where(c,p))}${pop}</div>`}
const stepper=(f,v,a,z)=>`<div class=stp><button data-step="${f}|-1" aria-label=Less${a?' disabled':''}>${i('less')}</button><output>${v}</output><button data-step="${f}|1" aria-label=More${z?' disabled':''}>${i('more')}</button></div>`;
const tile=(id,name,v)=>`<button class=tile data-pop=${id} aria-expanded=${S.pop===id}><small>${name}</small><b>${v}</b></button>`;

function crop(){
 const c=now(),p=plan(),[head,sub]=answer(c,p),after=gap(c)?c:lacks().find(x=>x.id!==c.id)||null,done=S.done&&S.done.id===c.id;
 const lower=p?`<div class=low${S.ask.kind!=='bed'&&p.sowings.length?' data-pic':''}>${S.ask.kind!=='bed'&&p.sowings.length?'<div class=stand></div>':''}<div>${p.sowings.length?`<h3>What To Sow</h3>${p.sowings.map(s=>sowing(c,s)).join('')}`:`<p class=none>${p.error||'No place is open in those weeks. Try other weeks, or another garden.'}</p>`}</div>
  <div class=side>${tiles(c,p)}<div class=keys><button class=np-key data-look=pale data-do=map>See On The Map</button>${p.sowings.length?`<button class=np-key data-look=go data-do=add>Add ${p.sowings.length} ${p.sowings.length===1?'Sowing':'Sowings'}</button>`:''}</div></div></div>`
 :`<div class=low><div>${done?`<p class=said>${i('tick')}${word(S.done.n)} ${S.done.n===1?'sowing':'sowings'} added, ${S.done.n===1?'sown':'the first'} on ${day(S.done.sow)}.</p>${S.done.rows.map(s=>sowing(c,s,s.kind)).join('')}`:coming(c)}</div><div class=side><div class=keys style="margin-top:0">${done?`<button class=np-key data-look=pale data-do=undo>Undo</button>${after?`<button class=np-key data-look=go data-do=next data-id="${after.id}">Next: ${after===c?span(D(gap(c).from),D(gap(c).to),brief):after.name}</button>`:''}`:`${S.changed?'<button class=np-key data-look=pale data-do=back1>Undo</button>':''}<button class=np-key data-look=pale data-way=earlier>Start Earlier</button>${E.dayDiff(farm.weeks.at(-1).end,c.last)>14?'<button class=np-key data-look=pale data-way=later>Go On Later</button>':''}`}</div>${!done&&!S.more&&farm.next(c.id).length>3?`<button class=np-key data-look=pale data-do=more>All Sowings</button>`:''}</div></div>`;
 document.getElementById('crop').innerHTML=`<button class=back data-do=back>${i('back')}All Crops</button><div class=top>${pic(c)}<div><p class=nm>${c.name}</p><h2 class=ans>${HARD(head)}</h2><p class=mut>${sub}</p></div>${p&&p.units?`<div class=fig><p><b>${much(p.units,c.unit)}${c.unit==='each'?' '+low(c.name.replace(/ \(.*/,'').split(' ').pop()):''}</b>${c.price?usd(p.units*c.price):''}</p>more, picked ${span(first(p),p.sowings.reduce((d,s)=>s.last>d?s.last:d,p.sowings[0].last),brief)}</div>`:''}</div><div class=hills></div>${lower}`;
 const hills=document.querySelector('.hills'),put=tall=>{const {land,...over}=chart(c,p,tall);hills.replaceChildren(land);if(!phone.matches){(land.querySelector('.np-land-rows')||land).insertAdjacentHTML('beforeend',bars(c,p,over));fit()}};put();
 /* on a computer the hills take the room the rest leaves */
 if(!phone.matches){const box=document.getElementById('crop'),side=box.querySelector('.low'),kids=[...side.children].filter(x=>!x.matches('.stand')).map(x=>x.matches('.side')?[...x.children].reduce((n,y)=>n+y.offsetHeight+8,0):[...x.children].reduce((n,y)=>n+y.offsetHeight,0)),free=side.clientHeight-22-Math.max(...kids,box.querySelector('.stand')&&S.ask?228:0);if(free>12)put(Math.min(304,184+free))}
 const st=document.querySelector('.stand');if(st&&!phone.matches)stand(c,p,st)}
/* what is planned already, the next first; pressing one changes it */
const coming=c=>{const l=farm.next(c.id),few=S.more?l:l.slice(0,3);return l.length?`<h3>Next Sowings</h3>${few.map(s=>sowing(c,s,s.kind)).join('')}`:'<h3>Next Sowings</h3><p class=mut>None is left this season.</p>'};
const first=p=>p.sowings.reduce((d,s)=>s.first<d?s.first:d,p.sowings[0].first);
const missed=p=>{const l=[...p.missed].filter(d=>d instanceof Date).sort((a,b)=>a-b),k=WHERE[S.ask.kind][0];return l.length?`No ${k} is open for picking ${l.slice(0,3).map(d=>brief(d)).join(', ').replace(/, ([^,]*)$/,' or $1')}.`:''};
/* a tower of this planting as it stands when it is picked */
function stand(c,p,el){
 const s=p.sowings[0];if(S.ask.kind==='containers'){
  const J=LRFCrateJob,e=farm.with(s.list),bed=e.bedOf(s.beds[0]),ids=new Set(s.list.map(x=>x.p.id)),set=[...J.byDay(e,bed.id)].flatMap(([,l])=>J.sets(e,l)).find(q=>q.flowers.some(f=>ids.has(f.p.id)));if(!set)return el.remove();
  const m=1,d=J.drawing(e,{...set,n:m,flowers:set.flowers.map(f=>({...f,n:Math.min(m,f.n||m)}))}),[across,down]=LRFCratePic.room(d,m);
  el.replaceChildren(LRFCratePic.draw(d,{faces:set.flowers.map(f=>({photo:{cropId:f.cropId,label:c.name},leaf:LRFCratePic.leafOf(e.crop(f.cropId))})),px:Math.min(260/across,212/down),label:`${m} crates of ${low(c.name)} from above`}));
  for(const x of el.querySelectorAll('.np-ct-photo'))x.innerHTML=pic(c);return}
 if(S.ask.kind!=='tower')return el.remove();
 const T=LRFTowerPic,per=Math.floor(farm.eng.capOf(farm.eng.bedOf(s.beds[0]))),x=s.list[0],leaf=T.leafOf(farm.eng.crop(c.id),farm.eng.variety(x.p.varietyId)),ports=farm.eng.portsOf?[...farm.eng.portsOf(x.p,x.r)||[]]:[],n=Math.round(x.r.plants),use=ports.length?ports:Array.from({length:n},(_,k)=>k);
 const put=()=>el.replaceChildren(T.draw({total:per,high:220,plants:new Map(use.map(k=>[k,{leaf,grown:1.16}])),label:`A tower of ${n} ${low(c.name)}`}));put();T.ready&&T.ready.then?T.ready.then(put):setTimeout(put,400)}

const BAR=`<header class=bar><span class=farm>${Q.has('crates')?'Example Farm':'Little River'} <small>2027</small></span><button class=map>${i('map')}Map</button><button>Today</button><button aria-current=true>Plan</button><button>Nursery</button><button>Houses</button><button>Field</button><button>Harvest</button><button>Crops</button><button class=sub style="margin-left:20px">Timeline</button><button aria-current=page>Successions</button><button class=end aria-label=Find>${i('find')}</button><button>Scout</button></header>`;
document.body.insertAdjacentHTML('afterbegin',`${BAR}<div class=head><h1>Successions</h1><button class=np-key data-look=white>${i('map')}Plan From A Bed</button></div><main class=two><section class=card id=list aria-label=Crops></section><section class=card id=crop aria-live=polite></section></main><nav class=foot aria-label=Pages>${[['today','Today'],['map','Map'],['house','Houses'],['field','Field'],['basket','Harvest'],['dots','More']].map(([a,b])=>`<button>${i(a)}${b}</button>`).join('')}</nav>`);
function render(focus){document.getElementById('list').innerHTML=list();crop();if(focus)document.querySelector(focus)?.focus({preventScroll:true})}
addEventListener('resize',fit);document.fonts.ready.then(fit);phone.addEventListener('change',()=>render());
const redo=()=>{S.ask.out=new Set();S.ask.moved={};S.open=null};
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.sortof){const s=plan().sowings.find(x=>x.n===+t.dataset.sortof);S.ask={...S.ask,moved:{...S.ask.moved,[s.n]:{date:E.d2s(s.plant),bedId:s.beds[0],varietyId:t.value}}};render()}
 if(t.dataset.bedof){const s=plan().sowings.find(x=>x.n===+t.dataset.bedof);S.ask={...S.ask,moved:{...S.ask.moved,[s.n]:{date:E.d2s(s.plant),bedId:t.value,varietyId:(S.ask.moved[s.n]||{}).varietyId}}};render()}});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset,c=now(),small=phone.matches;
 if(d.crop){choose(d.crop);S.done=null;document.body.dataset.view='crop';if(small)scrollTo(0,0);render(small?'.back':`[data-crop="${d.crop}"]`)}
 else if(d.row){S.open=S.open===+d.row?null:+d.row;render(`[data-row="${d.row}"]`)}
 else if(d.pop){S.pop=S.pop===d.pop?null:d.pop;render(`[data-pop=${d.pop}]`)}
 else if(d.gap){const g=c.gaps.find(x=>x.from===d.gap);S.ask=fresh(c,g);S.pop='when';render(`[data-gap="${d.gap}"]`)}
 else if(d.way){const L=farm.lasts(c.id,main(c)),n=2,len=Math.max(7,L)*n,a=d.way==='earlier'?E.addDays(c.first,-len):E.addDays(c.last,1);const z0=farm.weeks[0].start,z1=farm.weeks.at(-1).end,z=E.addDays(a,len-1);S.ask={...fresh(c,{from:E.d2s(a<z0?z0:a),to:E.d2s(z>z1?z1:z),way:d.way}),n};S.pop=null;render('[data-do=add]')}
 else if(d.place){const [k,id]=d.place.split('|'),g=S.ask;if(k!==g.kind){S.ask={...g,kind:k,off:new Set(),n:0,each:0}}else if(k==='bed'){const off=new Set(g.off);off.has(id)?off.delete(id):off.add(id);S.ask={...g,off}}redo();render(`[data-place="${d.place}"]`)}
 else if(d.step){const [f,by]=d.step.split('|'),p=plan(),g={...S.ask};if(f==='want'){const u=c.unit==='lb'?1:c.unit==='bu'||c.unit==='bunch'?5:10,b=Math.max(1,...plan().own),st=Math.max(u,[1,2,5,10,25,50,100].find(x=>b/x<=6)||100);g.want=Math.max(0,(g.want||0)+st* +by);g.n=0}else if(f==='n')g.n=Math.max(1,Math.min(9,p.sowings.length+ +by+S.ask.out.size*0));else if(f==='each')g.each=Math.max(1,p.each+ +by);else{const t=E.d2s(E.addDays(D(g[f]),7*by));if(f==='from'?t<g.to:t>g.from){g[f]=t;g.n=0}}S.ask=g;redo();render(`[data-step="${d.step}"]`)}
 else if(d.move){const s=plan().sowings.find(x=>x.n===S.open);S.ask={...S.ask,moved:{...S.ask.moved,[s.n]:{date:E.d2s(E.addDays(s.plant,+d.move)),bedId:s.beds[0],varietyId:(S.ask.moved[s.n]||{}).varietyId}}};render(`[data-move="${d.move}"]`)}
 else if(d.do==='leave'){S.ask={...S.ask,n:S.ask.n||plan().n,out:new Set([...S.ask.out,+d.n])};S.open=null;render('[data-do=add]')}
 else if(d.do==='add'){const p=plan();S.done={id:c.id,n:p.sowings.length,rows:p.sowings.map(s=>({...s,kind:S.ask.kind})),sow:p.sowings.reduce((x,s)=>s.sow<x?s.sow:x,p.sowings[0].sow)};farm.put(c.id,p);S.ask=null;S.pop=S.open=null;render('[data-do=undo]')}
 else if(d.do==='undo'){farm.undo();choose(c.id);S.done=null;render('[data-do=add]')}
 else if(d.do==='next'){choose(d.id);S.done=null;if(small)scrollTo(0,0);render('[data-do=add]')}
 else if(d.keep){S.keep=S.keep===d.keep?null:d.keep;render(`[data-keep="${d.keep}"]`)}
 else if(d.shift){const s=farm.next(c.id).find(x=>x.key===S.keep);const on=S.shifting===S.keep;farm.shift(s.ids,+d.shift,on);if(!on)S.changed++;S.keep=S.shifting=E.d2s(E.addDays(D(s.key.split('|')[0]),+d.shift))+'|'+s.key.split('|')[1];render(`[data-shift="${d.shift}"]`)}
 else if(d.do==='drop'){farm.drop(farm.next(c.id).find(x=>x.key===S.keep).ids);S.changed++;S.keep=null;S.ask=null;render('[data-do=back1]')}
 else if(d.do==='back1'){farm.undo();S.changed--;S.keep=S.shifting=null;render()}
 else if(d.do==='more'){S.more=true;render()}
 else if(d.do==='all'){S.all=true;render()}
 else if(d.do==='back'){document.body.dataset.view='list';scrollTo(0,0);render(`[data-crop="${S.id}"]`)}});
if(!farm.crops().length)document.querySelector('.two').outerHTML=`<main class="card first"><h2 class=ans>Sow a crop again before it runs out.</h2><p class=mut>A succession is one crop sown several times, so there is always some to pick. Choose a crop, and the weeks it would be picked show here, with the beds that are open for it.</p><button class=np-key data-look=go>Choose A Crop</button></main>`;
else{const want=Q.get('crop'),begin=farm.crops().find(c=>c.id===want||low(c.name)===low(want||''));choose(begin?begin.id:(lacks()[0]||farm.crops()[0]).id);if(begin)document.body.dataset.view='crop';render();
}

/* a photo too small to fill the phone's width stays a small square */
document.addEventListener('load',e=>{if(e.target.matches&&e.target.matches('.top .pic')&&e.target.naturalWidth<300)e.target.classList.add('small')},true);
