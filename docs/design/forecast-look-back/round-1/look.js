/* What the Forecast said, one to seven weeks before each week, beside what was picked and sold. The hills are the planner's own land chart. */
const $=id=>document.getElementById(id),phone=matchMedia('(max-width:760px)'),still=matchMedia('(prefers-reduced-motion:reduce)');
const ask=new URLSearchParams(location.search),S={at:CROPS[0].id,lead:7,week:null},now=()=>CROPS.find(c=>c.id===S.at),open=()=>CROPS.filter(c=>c.kind!=='good'&&!c.done);
const next=()=>{const i=CROPS.indexOf(now());return [...CROPS.slice(i+1),...CROPS.slice(0,i)].find(c=>c.kind!=='good'&&!c.done)};
const answer=c=>c.kind==='yield'?`${c.name} gave ${c.by}% ${c.off[0]<0?'less':'more'} than forecast.`:`Promise ${c.one} ${weeksAhead(c.good)} ahead.`;
const why=c=>{const n=c.weeks.length;return c.kind==='yield'?'As far off one week before as seven weeks before. So it’s the yield, not the season.':c.kind==='later'?`Earlier than that, ${n-c.held[LEADS-1]} of ${n} weeks came in short.`:`${c.held[LEADS-1]} of ${n} weeks came in as forecast, even seven weeks before.`};
const right=c=>c.done?`${TICK}${c.done==='yes'?c.kind==='yield'?'Own yield':`${c.good} weeks`:'Left'}`:c.kind==='yield'?`${c.by}% ${c.off[0]<0?'less':'more'}`:`${c.good} weeks`;

function list(){
 const row=c=>`<button class=crop data-crop=${c.id} aria-current=${c.id===S.at}>${pic(c)}<b>${c.name}</b><span class="${c.kind==='good'?'':'miss'}">${right(c)}</span></button>`,part=(kind,words)=>`<h3 class=grp>${words}</h3>${CROPS.filter(c=>c.kind===kind).slice(0,kind==='good'?2:9).map(row).join('')}`;
 return `<h2 class=ans>You can promise ${WELL} of ${EVERY} crops seven weeks ahead.</h2>${part('later','Wait Before You Promise')}${part('yield','The Yield Is Off')}${part('good','Good Seven Weeks Ahead')}
 <p class="mut foot2">And ${WELL-2} more. A week is good when you picked at least 85% of its forecast.</p>`}

/* the week that says most: the one that fell furthest short of what was said, or the fullest where none did */
function worst(c){const l=c.said[S.lead-1],miss=c.weeks.map(i=>[l[i]-c.picked[i],i]).sort((a,b)=>b[0]-a[0])[0];return c.picked[miss[1]]<HELD*l[miss[1]]?miss[1]:c.picked.indexOf(Math.max(...c.picked))}
function chart(c){
 const said=c.said[S.lead-1],n=c.picked.length,from=-.5,to=n-.5,small=phone.matches,at=S.week??worst(c),pts=l=>l.map((v,i)=>[i,v]),wide=l=>[[from,l[0]],...pts(l),[to,l[n-1]]];
 const top=Math.max(...c.picked,...c.said.flat()),step=[5,10,20,25,50,100,200,250,500].find(s=>top/s<=3.5),scale=[];for(let v=0;v<=top;v+=step)scale.push([v,v+step>top&&!small?`${v} ${c.unit}`:String(v)]);
 const months=[];for(let i=0;i<n;i++){const m=dayOf(c,i).getUTCMonth();if(months.at(-1)?.m!==m)months.push({m,a:i-.5,name:date(dayOf(c,i),{month:'short'})});months.at(-1).z=i+.5}
 const {s}=LRFUI,cell=(l,look)=>l.map((v,i)=>[i,c.weeks.includes(i)?big(v):'',look]),total=l=>small?null:big(sum(l));
 const el=LRFParts.land({label:`${c.name}, ${c.unit} a week. ${answer(c)} ${why(c)}`,from,to,tall:small?160:232,high:top*(small?1.42:1.26),scale,
  shade:months.filter(m=>m.m%2).map(m=>[m.a,m.z]),at:[at-.5,at+.5],
  sheets:[{points:pts(said),outline:true},{points:pts(c.picked),tone:c.tone&&'was'},{points:pts(c.sold),tone:c.tone}],
  /* where more came than was said the line would lie hidden in the hill, so it goes on there in white */
  own:({X,edge,tall})=>({over:[s('clipPath',{id:'came'},s('path',{d:`${edge(wide(c.picked))}L${X(to)} ${tall}L${X(from)} ${tall}Z`})),s('path',{class:'said-in','clip-path':'url(#came)',d:edge(wide(said))})]}),
  pins:[{x:at,y:Math.max(said[at],c.picked[at]),name:short(c,at),figure:`${big(c.picked[at])} picked, ${big(said[at])} forecast`,look:'strong',above:true}],
  over:months.filter(m=>m.z-m.a>(small?2:0)).map(m=>[m.a+.12,m.name]),places:c.picked.map((_,i)=>[i,dayOf(c,i).getUTCDate()]),
  rows:[{sheet:0,name:small?'Forecast':`Forecast ${S.lead} ${S.lead===1?'week':'weeks'} before`,cells:cell(said),total:total(said)},{sheet:1,name:'Picked',cells:cell(c.picked,'strong'),total:total(c.picked)},{sheet:2,name:'Sold',cells:cell(c.sold),total:total(c.sold)}]});
 /* the hills are pressed, slid along or stepped with the arrow keys, a week at a time */
 const slide=document.createElement('input');Object.assign(slide,{type:'range',min:0,max:n-1,step:1,value:at,className:'slide'});slide.setAttribute('aria-label','Week');
 slide.setAttribute('aria-valuetext',`Week of ${short(c,at)}: ${big(said[at])} ${c.unit} forecast ${weeksAhead(S.lead)} before, ${big(c.picked[at])} picked, ${big(c.sold[at])} sold`);
 el.querySelector('.np-land-view').append(slide);return el}
/* the forecast's line moves to where it stood at another distance; nothing else in the picture does */
const LINES='[data-tone=outline] path,.said-in';
function redraw(moving){
 const box=document.querySelector('.hills'),was=moving?[...box.querySelectorAll(LINES)].map(p=>p.getAttribute('d')):[];
 const held=document.activeElement?.className==='slide';box.replaceChildren(chart(now()));if(held)box.querySelector('.slide').focus();
 if(moving&&!still.matches)box.querySelectorAll(LINES).forEach((p,i)=>{if(was[i]&&was[i]!==p.getAttribute('d'))p.animate([{d:`path("${was[i]}")`},{d:`path("${p.getAttribute('d')}")`}],{duration:240,easing:'cubic-bezier(.2,.7,.2,1)'})})}

const share=x=>`${x<0?'−':'+'}${Math.round(Math.abs(x)*100)}%`;
function leads(c){const n=c.weeks.length;
 return `<div class=leads role=group aria-label="How long before"><div class=lab><b>Weeks Before</b><span>${c.kind==='yield'?'Picked, against forecast':`<i>Out of ${n} weeks</i><i class=ph>Good weeks, of ${n}</i>`}</span></div><div class=cells>${[7,6,5,4,3,2,1].map(k=>`<button data-lead=${k} aria-pressed=${k===S.lead} data-good=${c.held[k-1]>=MOST*n&&c.kind!=='yield'} aria-label="${k} ${k===1?'week':'weeks'} before: ${c.kind==='yield'?share(c.off[k-1]):`${c.held[k-1]} of ${n} weeks good`}"><b>${k}<i> ${k===1?'week':'weeks'}</i></b><span>${c.kind==='yield'?share(c.off[k-1]):`${c.held[k-1]}<i> good</i>`}</span></button>`).join('')}</div></div>`}
function keys(c){
 const nx=next(),go=nx?`<button class=np-key data-look=go data-do=next>Next: ${nx.name}</button>`:phone.matches?'<button class=np-key data-look=go data-do=back>All Crops</button>':'';
 if(c.kind==='good')return `<p class=done>${TICK}Nothing to change</p>`;
 if(c.done)return `<p class=done>${TICK}${c.done==='no'?'Left as it is':c.kind==='yield'?'Your own yield, from next year':`Promised ${weeksAhead(c.good)} ahead`}</p><button class=np-key data-look=pale data-do=undo>Undo</button>${go}`;
 return `<button class=np-key data-look=go data-do=yes>${c.kind==='yield'?'Use My Own Yield':`Promise ${c.good} Weeks Ahead`}</button><button class=np-key data-look=pale data-do=no>Leave It</button><p class="mut says">${c.kind==='yield'?'Next year’s plan uses what these beds gave.':'Earlier than that, kitchens see “likely” and no amount.'}</p>`}
const crop=()=>{const c=now();return `<button class=back2 data-do=back>${BACK}All Crops</button><div class=top>${pic(c)}<div><h2 class=ans>${answer(c)}</h2><p class=mut>${why(c)}</p></div></div>${leads(c)}<div class=hills></div><div class=keys2>${keys(c)}</div>`};

function render(focus){$('main').innerHTML=`<div class=two><section class="card list" aria-label="Every crop">${list()}</section><section class="card one">${crop()}</section></div>`;redraw();if(focus)document.querySelector(focus)?.focus({preventScroll:true})}
function early(){const c=CROPS.find(x=>x.id==='little_gem_lettuce');document.body.dataset.view='early';$('main').innerHTML=`<section class="card wait">${pic(c)}<div><h2 class=ans>Look back from May 10.</h2><p>Lettuce is the first crop to compare, picked from May 3. What the Forecast says of that week is being kept now, once a week.</p><p class=mut>A crop needs three weeks of picking before this page advises anything.</p></div></section>`}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset,c=now(),small=phone.matches;
 if(d.crop){S.at=d.crop;S.week=null;S.lead=7;document.body.dataset.view='crop';if(small)scrollTo(0,0);render(small?'.back2':`[data-crop=${d.crop}]`)}
 else if(d.lead){S.lead=+d.lead;for(const x of document.querySelectorAll('[data-lead]'))x.setAttribute('aria-pressed',x===b);redraw(true)}
 else if(d.do==='yes'||d.do==='no'){c.done=d.do;render(next()?'[data-do=next]':'[data-do=undo]')}
 else if(d.do==='undo'){c.done='';render('[data-do=yes]')}
 else if(d.do==='next'){S.at=next().id;S.week=null;S.lead=7;if(small)scrollTo(0,0);render('[data-do=yes]')}
 else if(d.do==='back'){document.body.dataset.view='list';scrollTo(0,0);render(`[data-crop=${S.at}]`)}});
document.addEventListener('input',e=>{if(e.target.className==='slide'){S.week=+e.target.value;redraw()}});
phone.addEventListener('change',()=>ask.has('early')||render());
if(CROPS.some(c=>c.id===ask.get('crop'))){S.at=ask.get('crop');document.body.dataset.view='crop'}
if(ask.get('lead'))S.lead=+ask.get('lead');
if(ask.has('early'))early();else render();
