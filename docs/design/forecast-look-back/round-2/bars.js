/* What the Forecast said, one to seven weeks before each week, beside what was picked and sold: a bar a week. The white bar is what was
 * forecast; it fills with what was picked, and the dark part is what sold. */
const $=id=>document.getElementById(id),phone=matchMedia('(max-width:760px)');
const ask=new URLSearchParams(location.search),S={at:CROPS[0].id,lead:7,week:null},now=()=>CROPS.find(c=>c.id===S.at);
const next=()=>{const i=CROPS.indexOf(now());return [...CROPS.slice(i+1),...CROPS.slice(0,i)].find(c=>c.kind!=='good'&&!c.done)};
const answer=c=>c.kind==='yield'?`${c.name} gave ${c.by}% ${c.off[0]<0?'less':'more'} than forecast.`:`Promise ${c.one} ${weeksAhead(c.good)} ahead.`;
const why=c=>{const n=c.weeks.length;return c.kind==='yield'?'As far off one week before as seven weeks before. So it’s the yield, not the season.':c.kind==='later'?`Earlier than that, ${n-c.held[LEADS-1]} of ${n} weeks came in short.`:`${c.held[LEADS-1]} of ${n} weeks came in as forecast, even seven weeks before.`};
const right=c=>c.done?`${TICK}${c.done==='yes'?c.kind==='yield'?'Own yield':`${c.good} weeks`:'Left'}`:c.kind==='yield'?`${c.by}% ${c.off[0]<0?'less':'more'}`:`${c.good} weeks`;
const ahead=k=>`${k} ${k===1?'week':'weeks'}`;

function list(){
 const row=c=>`<button class=crop data-crop=${c.id} aria-current=${c.id===S.at}>${pic(c)}<b>${c.name}</b><span class="${c.kind==='good'?'':'miss'}">${right(c)}</span></button>`,part=(kind,words)=>`<h3 class=grp>${words}</h3>${CROPS.filter(c=>c.kind===kind).slice(0,kind==='good'?2:9).map(row).join('')}`;
 return `<h2 class=ans>You can promise ${WELL} of ${EVERY} crops seven weeks ahead.</h2>${part('later','Wait Before You Promise')}${part('yield','The Yield Is Off')}${part('good','Good Seven Weeks Ahead')}
 <p class="mut foot2">And ${WELL-2} more. A week is good when you picked at least 85% of its forecast.</p>`}

/* the week that says most: the one that fell furthest short of its forecast, or the fullest where none did */
function worst(c){const l=c.said[S.lead-1],miss=c.weeks.map(i=>[l[i]-c.picked[i],i]).sort((a,b)=>b[0]-a[0])[0];return c.picked[miss[1]]<HELD*l[miss[1]]?miss[1]:c.picked.indexOf(Math.max(...c.picked))}
const most=c=>Math.max(...c.picked,...c.said.flat()),tall=()=>phone.matches?212:innerWidth<=1500?240:316,high=c=>most(c)*tall()/(tall()-44);   // 44 over the highest bar, for the figures of the week that is pressed

/* the seven distances, each a bar filled to its share of good weeks; the ones to rely on are dark */
function leads(c){
 const n=c.weeks.length,y=c.kind==='yield',full=y?Math.max(1,...c.off.map(x=>1+x)):n;
 return `<div class=reach role=group aria-label="How long before"><p><b>Weeks Before</b> <span>${y?'Picked, of its forecast':`Good weeks, of ${n}`}</span></p><div>${[7,6,5,4,3,2,1].map(k=>{const v=y?1+c.off[k-1]:c.held[k-1],says=y?`${Math.round(v*100)}%`:v;
  return `<button data-lead=${k} aria-pressed=${k===S.lead} data-good=${!y&&v>=MOST*n} aria-label="${ahead(k)} before: ${y?`${says} of its forecast picked`:`${v} of ${n} weeks good`}"><span class=well><i style="height:${100*v/full}%"></i>${y&&full>1?`<u style="bottom:${100/full}%"></u>`:''}<em>${says}</em></span><b>${k}</b></button>`}).join('')}</div></div>`}

function chart(c){
 const top=most(c),step=[5,10,20,25,50,100,200,250,500].find(s=>top/s<=4.5),n=c.picked.length,H=high(c),scale=[];for(let v=step;v<=top;v+=step)scale.push(v);
 const months=[];for(let i=0;i<n;i++){const m=dayOf(c,i).getUTCMonth();if(months.at(-1)?.m!==m)months.push({m,name:date(dayOf(c,i),{month:'short'}),weeks:[]});months.at(-1).weeks.push(i)}
 const week=i=>{const out=!c.weeks.includes(i);return `<div class=week data-week=${i}${out?' data-out':''}><div class=plot>${out?'':`<span class=said></span><span class=came style="height:${100*c.picked[i]/H}%"></span><span class=sold style="height:${100*c.sold[i]/H}%"></span><span class=line></span><em>${big(c.picked[i])}</em>`}</div><small>${dayOf(c,i).getUTCDate()}</small></div>`};
 return `<div class=bars data-tone=${c.tone||'green'}><div class=scale aria-hidden=true>${scale.map(v=>`<span style="bottom:${100*v/H}%">${v}</span>`).join('')}</div>
 <div class=field><div class=steps>${scale.map(v=>`<hr style="bottom:${100*v/H}%">`).join('')}</div><div class=months aria-hidden=true>${months.map(m=>`<div class=month style="flex:${m.weeks.length}">${m.weeks.map(week).join('')}<b>${m.weeks.length>(phone.matches?2:1)?m.name:''}</b></div>`).join('')}</div><p class=pin aria-hidden=true></p><input class=slide type=range min=0 max=${n-1} step=1 aria-label=Week></div></div>`}
const totals=c=>`<ul class=sums data-tone=${c.tone||'green'}><li><i class=k-said></i><b id=saidsum></b><span>${c.unit} forecast <span id=before></span></span></li><li><i class=k-came></i><b>${big(sum(c.picked))}</b><span>${c.unit} picked</span></li><li><i class=k-sold></i><b>${big(sum(c.sold))}</b><span>${c.unit} sold</span></li></ul>`;

/* only the forecast moves when another distance is pressed: the white bars grow or shrink round what was picked */
function place(){
 const c=now(),l=c.said[S.lead-1],H=high(c),at=S.week??worst(c),slide=document.querySelector('.slide'),pin=document.querySelector('.pin'),field=document.querySelector('.field');
 for(const w of document.querySelectorAll('.week')){const i=+w.dataset.week,h=`${100*l[i]/H}%`;w.toggleAttribute('data-at',i===at);if(w.hasAttribute('data-out'))continue;w.querySelector('.said').style.height=h;const line=w.querySelector('.line');line.style.height=h;line.style.opacity=c.picked[i]>l[i]+.02*H?1:0;
  /* the figure stands in the foot of its bar; over a bar too low for it, in the white one where that has room */
  const em=w.querySelector('em'),px=v=>v/H*tall(),low=px(c.picked[i])<26;em.toggleAttribute('data-over',low);em.style.bottom=low?`${(px(l[i]-c.picked[i])>22?px(c.picked[i]):px(Math.max(l[i],c.picked[i])))+2}px`:'6px'}
 $('saidsum').textContent=big(sum(l));$('before').textContent=`${ahead(S.lead)} before`;
 slide.value=at;slide.setAttribute('aria-valuetext',`Week of ${short(c,at)}: ${big(l[at])} ${c.unit} forecast ${weeksAhead(S.lead)} before, ${big(c.picked[at])} picked, ${big(c.sold[at])} sold`);
 pin.innerHTML=`<span>${short(c,at)}</span> ${big(c.picked[at])} picked, ${big(l[at])} forecast`;
 const w=document.querySelector('[data-at]').getBoundingClientRect(),f=field.getBoundingClientRect(),half=pin.offsetWidth/2,x=w.left-f.left+w.width/2;
 pin.style.left=`${Math.max(half+6,Math.min(f.width-half-6,x))}px`}

function keys(c){
 const nx=next(),go=nx?`<button class=np-key data-look=go data-do=next>Next: ${nx.name}</button>`:phone.matches?'<button class=np-key data-look=go data-do=back>All Crops</button>':'';
 if(c.kind==='good')return `<p class=done>${TICK}Nothing to change</p>`;
 if(c.done)return `<p class=done>${TICK}${c.done==='no'?'Left as it is':c.kind==='yield'?'Your own yield, from next year':`Promised ${weeksAhead(c.good)} ahead`}</p><button class=np-key data-look=pale data-do=undo>Undo</button>${go}`;
 return `<button class=np-key data-look=go data-do=yes>${c.kind==='yield'?'Use My Own Yield':`Promise ${ahead(c.good).replace('w','W')} Ahead`}</button><button class=np-key data-look=pale data-do=no>Leave It</button><p class="mut says">${c.kind==='yield'?'Next year’s plan uses what these beds gave.':'Earlier than that, kitchens see “likely” and no amount.'}</p>`}
const crop=()=>{const c=now();return `<button class=back2 data-do=back>${BACK}All Crops</button><div class=lead><div class=top>${pic(c)}<div><h2 class=ans>${answer(c)}</h2><p class=mut>${why(c)}</p></div></div>${leads(c)}</div>${totals(c)}${chart(c)}<div class=keys2>${keys(c)}</div>`};

function render(focus){$('main').innerHTML=`<div class=two><section class="card list" aria-label="Every crop">${list()}</section><section class="card one">${crop()}</section></div>`;place();if(focus)document.querySelector(focus)?.focus({preventScroll:true})}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset,c=now(),small=phone.matches;
 if(d.crop){S.at=d.crop;S.week=null;S.lead=7;document.body.dataset.view='crop';if(small)scrollTo(0,0);render(small?'.back2':`[data-crop=${d.crop}]`)}
 else if(d.lead){S.lead=+d.lead;for(const x of document.querySelectorAll('[data-lead]'))x.setAttribute('aria-pressed',x===b);place()}
 else if(d.do==='yes'||d.do==='no'){c.done=d.do;render(next()?'[data-do=next]':'[data-do=undo]')}
 else if(d.do==='undo'){c.done='';render('[data-do=yes]')}
 else if(d.do==='next'){S.at=next().id;S.week=null;S.lead=7;if(small)scrollTo(0,0);render('[data-do=yes]')}
 else if(d.do==='back'){document.body.dataset.view='list';scrollTo(0,0);render(`[data-crop=${S.at}]`)}});
/* a press opens the bar under the finger, which is not where a slider of even steps would put it: the months stand apart */
document.addEventListener('pointerdown',e=>{if(e.target.className!=='slide')return;const near=[...document.querySelectorAll('.week')].map(w=>{const r=w.getBoundingClientRect();return [Math.abs(r.left+r.width/2-e.clientX),+w.dataset.week]}).sort((a,b)=>a[0]-b[0])[0][1];e.preventDefault();e.target.focus({preventScroll:true});S.week=near;place()});
document.addEventListener('input',e=>{if(e.target.className==='slide'){S.week=+e.target.value;place()}});
let wide=innerWidth;addEventListener('resize',()=>{if(innerWidth!==wide){wide=innerWidth;render()}});
if(CROPS.some(c=>c.id===ask.get('crop'))){S.at=ask.get('crop');document.body.dataset.view='crop'}
if(ask.get('lead'))S.lead=+ask.get('lead');
render();document.fonts.ready.then(place);
