const I={map:'M9 4 3.5 6.2v13.6L9 17.6l6 2.4 5.5-2.2V4.2L15 6.4 9 4ZM9 4v13.6M15 6.4V20',find:'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20 20',today:'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5',nursery:'M3.5 7.5h17v9.5h-17ZM3.5 12.2h17M9.2 7.5v9.5M14.8 7.5v9.5',houses:'M3.5 20v-9a8.5 7 0 0 1 17 0v9ZM12 4v16M3.5 12h17',field:'M3.5 20h17M12 20v-8.5M12 11.5C12 7.8 9.5 5.5 5 5.5c0 4 2.6 6 7 6ZM12 14c0-3 2.2-5 6.8-5 0 3.4-2.6 5-6.8 5Z',harvest:'M4 10h16l-1.6 9a1.5 1.5 0 0 1-1.5 1.2H7.1A1.5 1.5 0 0 1 5.6 19L4 10ZM7.5 10a4.5 5.5 0 0 1 9 0',more:'M5 12h.01M12 12h.01M19 12h.01',left:'m15 5-7 7 7 7'};
const i=n=>`<svg class=i viewBox="0 0 24 24" aria-hidden=true><path d="${I[n]}"/></svg>`,$$=v=>'$'+Math.round(v).toLocaleString('en-US'),sg=v=>(v<0?'−':'+')+$$(Math.abs(v)),sum=(a,f)=>a.reduce((x,r)=>x+f(r),0);
const M=['January','February','March','April','May','June','July','August','September','October','November','December'],S3=['Jan','Feb','Mar','Apr','May','June','July','Aug','Sept','Oct','Nov','Dec'],IX=[4,5,6,7,8,9,10,11],N=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine'];
const small=()=>innerWidth<=760,q=new URLSearchParams(location.search),st={out:new Set(['Tomatoes']),all:q.has('all'),at:q.get('crop')||'',month:-1};
const pic=(r,big)=>r.pic?`<img src="pics/${r.pic}.jpg" alt="">`:`<span class=letter>${r.name[0]}</span>`,low=n=>/^(Swiss|Asian)/.test(n)?n:n.toLowerCase();
function groups(){const on=D.rows.filter(r=>!st.out.has(r.name)),far=on.filter(r=>Math.abs(r.P-r.L)>500),d=r=>r.P-r.L;
 return{on,up:far.filter(r=>r.L&&d(r)>0).sort((a,b)=>d(b)-d(a)),down:far.filter(r=>d(r)<0).sort((a,b)=>d(a)-d(b)),fresh:far.filter(r=>!r.L),same:on.filter(r=>!far.includes(r)).sort((a,b)=>b.P-a.P),out:D.rows.filter(r=>st.out.has(r.name))}}
function list(g){
 const top=Math.max(...g.on.map(r=>Math.max(r.P,r.L))),w=v=>100*v/top+'%';
 const row=r=>`<button class=row data-crop="${r.name}" aria-current=${r.name===st.at} aria-label="${r.name}: ${$$(r.L)} sold last year, ${$$(r.P)} planned">${pic(r)}<b>${r.name}</b><span class=duo>${r.L?`<i class=k-last style="width:${w(r.L)}"></i>`:''}<i class=k-plan style="width:${w(r.P)}"><u style="width:${Math.min(100,100*r.S/r.P)}%"></u></i></span><span class=diff>${sg(r.P-r.L)}</span></button>`;
 const part=(t,a)=>a.length?`<h3 class=grp>${t}</h3>${a.map(row).join('')}`:'',more=sum(g.up,r=>r.P-r.L);
 const n=g.up.length,nn=N[n]||n;return `<h2>${n?`${nn} ${n>1?'crops have':'crop has'} to sell ${$$(Math.round(more/100)*100)} more than last year.`:'No crop has to sell much more than last year.'}</h2>
 <ul class=sums>${[['last',sum(g.on,r=>r.L),'sold in 2026'],['plan',sum(g.on,r=>r.P),'planned for 2027'],['sold',sum(g.on,r=>r.S),'sold so far']].map(([c,v,t])=>`<li><i class=k-${c}></i><b>${$$(v)}</b><span>${t}</span></li>`).join('')}</ul>
 ${n?`<button class="key act">Send Kitchens ${n>1?'These '+nn:'This One'}</button>`:''}
 ${part('More Than You Sold',g.up)}${part('Less Than You Sold',g.down)}${part('New This Year',g.fresh)}
 ${st.all?part('Within $500 Of Last Year',g.same):''}${g.out.length?`<div class=out><h3 class=grp>Not Compared</h3>${g.out.map(r=>`<button class=row data-crop="${r.name}" aria-current=${r.name===st.at}>${pic(r)}<b>${r.name}</b><span>${$$(r.P)} planned</span></button>`).join('')}</div>`:''}
 <button class=more data-all>${st.all?'Show Fewer':`Show ${g.same.length} More, Within $500`}</button>`}
function one(){
 const r=D.rows.find(x=>x.name===st.at),out=st.out.has(r.name),d=r.P-r.L,by=IX.map(m=>[m,r.plan[m]-r.last[m]]).sort((a,b)=>d<0?a[1]-b[1]:b[1]-a[1]);
 if(st.month<0)st.month=by[0][0];const m=st.month,two=[by[0][0],by[1][0]].sort((a,b)=>a-b).map(x=>M[x]),share=(by[0][1]+by[1][1])/d;
 const say=out?`${r.name} aren’t compared with last year.`:!r.L?`${r.name}: new this year, ${$$(r.P)} to sell.`:Math.abs(d)<=500?`${r.name}: about what you sold last year.`:d>0?`${r.name}: ${$$(d)} more to sell than last year.`:`${r.name}: ${$$(-d)} less planned than you sold.`;
 const sub=out?'You left last year out, so it moves no figure on this page.':!r.L?`The first ${r.S?'sold':'is due'} in ${M[IX.find(x=>(r.S?r.sold:r.plan)[x]>0)]}.`:Math.abs(d)<=500?`${$$(r.L)} sold in 2026, ${$$(r.P)} planned for 2027.`:share>=.5?`${share>=.995?'All':'Most'} of ${d>0?'the extra':'the drop'} is in ${two[0]} and ${two[1]}.`:`The biggest gap is in ${M[by[0][0]]}.`;
 const raw=Math.max(...IX.map(x=>Math.max(r.plan[x],out?0:r.last[x])))*1.22,step=[10,25,50,100,200,250,500,1000,2000].find(s=>raw/s<=5)||1000,ticks=[];for(let v=step;v<raw*.97;v+=step)ticks.push(v);
 const h=v=>100*v/raw+'%',lab=v=>v>=1000?'$'+(v/1000)+'k':'$'+v,at=IX.indexOf(m);
 const pin=out||!r.L?(r.sold[m]&&m<6?`${$$(r.sold[m])} sold, ${$$(r.plan[m])} planned`:`${$$(r.plan[m])} planned`):r.sold[m]&&m<6?`${$$(r.sold[m])} sold, ${$$(r.last[m])} last year`:`${$$(r.plan[m])} planned, ${$$(r.last[m])} last year`;
 return `<div class=top>${pic(r)}<div><h2>${say}</h2><p>${sub}</p></div></div>
 <div class=chart><div class=scale>${ticks.map(v=>`<span style="bottom:${h(v)}">${lab(v)}</span>`).join('')}</div><div class=field>${ticks.map(v=>`<hr style="top:calc(var(--tall)*${1-v/raw})">`).join('')}
 <div class=months>${IX.map(x=>`<button class=month data-month=${x} aria-pressed=${x===m} aria-label="${M[x]}: ${$$(r.last[x])} last year, ${$$(r.plan[x])} planned"><span class=pair>${out||!r.L?'':`<i class=k-last style="height:${h(r.last[x])}"></i>`}<i class=k-plan style="height:${h(r.plan[x])};${r.plan[x]?'':'visibility:hidden'}"><u style="height:${r.plan[x]?Math.min(100,100*r.sold[x]/r.plan[x]):0}%"></u></i></span><b>${S3[x]}</b></button>`).join('')}</div><div class=pin data-at=${at}><span>${M[m]}</span> ${pin}</div></div></div>
 ${r.k.length?`<table class=who><tr><th>Who Bought It${r.L?'<th>2026':''}<th>2027 so far</tr>${r.k.map(([n,a,b])=>`<tr><td>${n}${r.L?`<td>${a?$$(a):'<span class=no>None</span>'}`:''}<td>${b?$$(b):'<span class=no>None yet</span>'}</tr>`).join('')}</table>`:'<p class=none>No kitchen has bought it yet.</p>'}
 ${r.L?`<div class=end2><button class="key soft" data-leave>${out?'Compare With Last Year':'Don’t Compare With Last Year'}</button></div>`:''}`}
const seg=`<div class=seg role=group aria-label="What to show"><button>To Sell</button><button>Picked</button><button aria-pressed=true>Sold</button><button>Look Back</button></div>`;
page.innerHTML=`<header class=bar><div><span class=farm>Example Farm <small>2027</small></span><button class=map>${i('map')}Map</button><button>Today</button><button aria-current=page>Plan</button><button>Nursery</button><button>Houses</button><button>Field</button><button>Harvest</button><button>Crops</button><button class=end aria-label=Find>${i('find')}</button><button>Scout</button></div><nav><button>Timeline</button><button>Successions</button><button aria-current=page>Forecast</button></nav></header>
<div class=head><h1>Thursday, July 8</h1>${seg}</div><div class=phead><div><span><h1>Forecast</h1><p>Thursday, July 8</p></span><button class=sq aria-label=More>${i('more')}</button></div>${seg}</div>
<div class=back><button aria-label="All crops">${i('left')}</button>All Crops</div><main class=two><section class="card list"></section><section class="card one"></section></main><p class=made>A drawing. The sales and the kitchens are made up.</p>
<nav class=pfoot>${['Today','Map','Nursery','Houses','Field','Harvest','More'].map(n=>`<span ${n==='More'?'data-on':''}><i>${i(n.toLowerCase())}</i>${n}</span>`).join('')}</nav>`;
const L=document.querySelector('.list'),O=document.querySelector('.one');let kept=0;
function place(){const p=O.querySelector('.pin');if(!p)return;const f=O.querySelector('.field').getBoundingClientRect(),b=O.querySelector('.month[aria-pressed=true]').getBoundingClientRect(),half=p.offsetWidth/2;p.style.left=Math.max(half+4,Math.min(f.width-half-4,b.left-f.left+b.width/2))+'px'}
function draw(){const g=groups();if(!st.at)st.at=g.up[0].name;L.innerHTML=list(g);O.innerHTML=one();place()}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.crop){st.at=b.dataset.crop;st.month=-1;draw();if(small()){kept=scrollY;document.body.dataset.view='crop';scrollTo(0,0);place()}else L.querySelector(`[data-crop="${st.at}"]`).focus({preventScroll:true})}
 else if(b.dataset.month){st.month=+b.dataset.month;O.innerHTML=one();place();O.querySelector(`[data-month="${st.month}"]`).focus({preventScroll:true})}
 else if('all'in b.dataset){st.all=!st.all;draw()}
 else if('leave'in b.dataset){st.out.has(st.at)?st.out.delete(st.at):st.out.add(st.at);draw()}
 else if(b.closest('.back')){document.body.dataset.view='list';scrollTo(0,kept)}});
if(q.get('crop')&&small())document.body.dataset.view='crop';addEventListener('resize',place);draw();document.fonts.ready.then(place);
