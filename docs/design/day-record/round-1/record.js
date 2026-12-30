/* A day's record on Today. The page is the planner's own (today.js); only what stands under the days is new. */
const small=matchMedia('(max-width:700px)'),ask=new URLSearchParams(location.search),NOW='2027-06-25',PICS=window.PHOTOS||{};
const S={day:ask.get('day')||NOW,done:ask.has('done')||!!ask.get('day'),open:null,said:null};
const ICON={tick:'M5 12.6l4.6 4.6L19 7.6',pen:'M4.500 19.500l1-4.500L15.800 4.700a1.800 1.800 0 0 1 2.600 0l.9.9a1.800 1.800 0 0 1 0 2.600L9 18.500ZM14 6.500l3.500 3.500',close:'M6 6l12 12M18 6 6 18',right:'m9 5 7 7-7 7',left:'m15 5-7 7 7 7',drop:'M12 4c3.500 4.200 5.500 7 5.500 9.800a5.500 5.500 0 0 1-11 0C6.500 11 8.500 8.200 12 4Z'};
const icon=n=>`<svg class=np-icon viewBox="0 0 24 24" aria-hidden=true><path d="${ICON[n]}"/></svg>`,num=n=>n.toLocaleString('en-US'),day=()=>WEEK[S.day],date=(iso,o)=>new Date(iso+'T12:00').toLocaleDateString('en-US',o),live=()=>S.day===NOW;
const img=(id,say='')=>PICS[id]?`<img src="${PICS[id]}" alt="${say}">`:`<i aria-hidden=true>${id.replace(/^[vm]_/,'')[0].toUpperCase()}</i>`;
const one=(n,u)=>n===1?u.replace(/ches$/,'ch').replace(/s$/,''):u,much=x=>[num(x.n),one(x.n,x.unit)].filter(Boolean).join(' '),plural=(n,w)=>`${num(n)} ${w}${n===1?'':'s'}`;
const isJob=x=>!['pick','water'].includes(x.kind),jobsDone=()=>day().did.filter(isJob).length;
const KINDS=[['pick','Picked'],['water','Watered'],['sow','Sown'],['plant','Planted Out'],['other','Also Done']];
/* what a kind adds up to, each unit by itself: pounds are never added to bunches */
function sums(list){const by=new Map;for(const x of list){const u=/^(tray|sheet|row)$/.test(x.unit)?x.unit+'s':x.unit;by.set(u,(by.get(u)||0)+x.n)}return[...by].map(([u,n])=>much({n,unit:u})).join(', ')}
const title=()=>{const d=day(),n=jobsDone();return!d.did.length?'Nothing Was Recorded':d.left?.length?`${n} Of ${n+d.left.length} Jobs Done`:live()?`All ${n} Jobs Are Done`:`${n} ${n===1?'Job':'Jobs'} Done`};
const tile=(x,i)=>{const planned=day().planned?.[x.name];return `<button class=np-got data-rec=${i} aria-expanded=${S.open===i} ${x.was?'data-saved':''} aria-label="${x.name}, ${x.place}, ${much(x)}. Open"><span class=np-shot>${img(x.pic)}<b>${planned?`${num(x.n)} of ${planned}`:much(x)}${small.matches||planned||much(x).length>9?'':icon(x.was||isJob(x)?'tick':'pen')}</b></span><span>${x.name}</span><small>${x.place}</small></button>`};
function wall(){const d=day();return KINDS.map(([k,name])=>{const l=d.did.map((x,i)=>[x,i]).filter(([x])=>x.kind===k);if(!l.length)return'';return `<section class=np-sort data-kind=${k} ${l.length<3?'data-alone':''} style="--n:${l.length}"><h3>${name}<span>${k==='other'||l.length<2?'':sums(l.map(x=>x[0]))}</span></h3>${l.map(([x,i])=>tile(x,i)).join('')}</section>`}).join('')}
const key=(say,act,look='',more='')=>`<button class=np-key type=button data-look="${look}" data-do=${act} ${more}>${say}</button>`;
function waiting(){const l=day().left||[];if(!live())return `<section class=np-card data-short><header><h3>Something Missing?</h3></header><p>A harvest or a watering from ${date(S.day,{weekday:'long'})} can still be added.</p><div class=np-adds>${key('Add A Harvest','add','pale')}${key('Add A Watering','add','pale')}</div></section>`;
 const moved=day().moved;
 return `${l.length||moved?`<section class=np-card><header><h3>${l.length?'Still Waiting':'Moved To Tuesday'}</h3></header>${l.map((x,i)=>`<div class=np-wait><button class=np-ring role=checkbox aria-checked=false aria-label="Planted out ${x.name}" data-tick=${i}><i>${icon('tick')}</i></button>${img(x.pic)}<p><b>${x.kind==='sow'?'Sow':'Plant Out'} ${x.name}</b><small>${much(x)}, ${x.place}</small></p></div>${x.free?`<p class=np-hot style="margin:4px 0 0">Bed not free until ${x.free}</p>${key('Put It Off To Tuesday','off','go')}`:''}`).join('')}${moved?`<div class=np-wait data-plain>${img(moved.pic)}<p><b>Plant Out ${moved.name}</b><small>${much(moved)}, ${moved.place}</small></p></div>${key('Undo','unoff','pale')}`:''}</section>`:''}
 <section class=np-card><header><h3>Tomorrow</h3><span>2 jobs</span></header>${TOMORROW.map(x=>`<div class=np-wait data-plain>${img(x.pic)}<p><b>${x.say}</b><small ${x.why?'data-look=hot':''}>${x.why||x.place}</small></p><span>${x.n}</span></div>`).join('')}<div class=np-gap></div>${key('Open Saturday','sat','pale','')}</section>`}
function opened(){const x=day().did[S.open],p=x.kind==='pick',w=x.kind==='water',head=`<header><p><b>${x.name}</b><small>${isJob(x)&&x.crop!==x.name?`${x.crop}, `:''}${x.place}${w?`, ${x.at}`:''}</small></p><button class=np-key data-look=quiet data-do=shut aria-label=Close>${icon('close')}</button></header><div class=np-shot>${img(x.pic)}</div>`;
 if(x.was)return `<section class="np-card np-one">${head}<p class=np-saved>${icon('tick')}Saved, ${much(x)}</p><p class=mut>Was ${num(x.was.n)} ${x.unit}</p><div class=np-two>${key('Undo','undo','pale')}${key('Close','shut')}</div></section>`;
 if(p||w)return `<section class="np-card np-one" data-new>${head}<label class=np-one-n><input type=number inputmode=decimal min=0 value=${x.n} aria-label="${w?'Minutes of water':'Amount picked'}" style="--ch:${String(x.n).length}" data-box=n><small>${w?'min':x.unit}</small></label>${p?`<label class=np-culls>Culls<span><input type=number inputmode=decimal min=0 value=${x.culls} data-box=culls>${x.unit}</span></label>`:''}<div class=np-two>${key('Take Back','back','quiet')}${key('Save','save','go','disabled')}</div></section>`;
 const planned=day().planned?.[x.name],verb=x.kind==='sow'?'Sown':x.kind==='plant'?'Planted out':'Done';
 return `<section class="np-card np-one" data-new>${head}<dl><div><dt>${verb}</dt><dd>${planned?`${num(x.n)} of ${planned} ${x.unit}`:much(x)}</dd></div><div><dt>On</dt><dd>${date(S.day,{weekday:'short',month:'short',day:'numeric'})}</dd></div>${x.first?`<div><dt>First picking</dt><dd>${x.first}</dd></div>`:''}</dl><div class=np-two>${key('Take Back','back','quiet')}${key('See The Bed','bed','pale')}</div></section>`}
/* the rest of Today, with this day's own words in its head and its strip */
function faces(root){for(const t of root.querySelectorAll('.thumb')){const src=t.querySelector('img')?.src||'',id=Object.entries(FACES).find(([k])=>src.includes(k))?.[1]||FACES[t.textContent.trim()];t.innerHTML=PICS[id]?`<img src="${PICS[id]}" alt="">`:''}}
function draw(){
 const T=TODAY[small.matches?'small':'wide'];document.body.className=T.cls;document.body.dataset.view='sow';document.body.innerHTML=T.html;const root=document.querySelector('.np-today'),head=root.firstElementChild,week=root.querySelector('.np-week');faces(document);
 for(const b of week.children){const d=b.dataset.day;b.setAttribute('aria-pressed',d===S.day);b.toggleAttribute('data-lit',d===S.day);const w=WEEK[d];if(w&&!small.matches){const n=w.did.filter(isJob).length;const say=n?`<b>${n}</b> done`:'No jobs';b.querySelector('small').innerHTML=`<span>${say}${w.left?.length?`, <b>${w.left.length}</b> waiting`:''}</span><span>${say}</span>`}}
 const name=root.querySelector('.np-title-key').firstChild;name.textContent=date(S.day,small.matches?{weekday:'short',month:'short',day:'numeric'}:{weekday:'long',month:'long',day:'numeric'});
 const nav=head.querySelector('nav');if(nav&&live()){nav.children[0].insertAdjacentHTML('afterend','<button type=button data-page=done>Done</button>');for(const b of nav.children)b.toggleAttribute('aria-current',false);(S.done?nav.children[1]:nav.children[0]).setAttribute('aria-current','page')}
 const total=[...root.querySelectorAll('.np-sums button')].find(b=>b.dataset.work==='done'),fold=root.querySelector('.np-do-fold');if(total)total.dataset.do='record';if(fold){fold.dataset.do='record';fold.firstChild.textContent='13 done today, 29 lb picked';fold.querySelector('path').setAttribute('d',ICON.right)}
 if(S.done){
  while(week.nextSibling)week.nextSibling.remove();
  if(small.matches){head.innerHTML=`<button class=np-key data-look=white data-bare data-do=today aria-label=Back>${icon('left')}</button><h1>${name.textContent}<small>${title().toLowerCase().replace(/^./,c=>c.toUpperCase())}</small></h1>`}
  const none=!day().did.length,lead=none?`<div class=np-none-day><h2>Nothing Was Recorded</h2><p>No jobs were planned for ${date(S.day,{weekday:'long',month:'long',day:'numeric'})}.</p></div>`:`${small.matches?'':`<h2>${title()}</h2><p>Press a photo to open it or put it right.</p>`}<div class=np-wall>${wall()}</div>`,open=S.open!=null&&!small.matches;
  const main=`<section class=np-card>${lead}</section>`,side=`<div class=np-rec-side>${open?opened():waiting()}</div>`,rec=document.createElement('div');rec.className='np-rec';rec.innerHTML=small.matches&&live()&&day().left?.length?splitPhone(main):main+side;root.append(rec);
  if(S.open!=null&&small.matches)document.body.insertAdjacentHTML('beforeend',`<div class="np np-today np-sheet-up" data-phone data-do=shut role=dialog aria-modal=true>${opened()}</div>`);
 }
 if(S.said)document.body.insertAdjacentHTML('beforeend',`<p class=np-rec-note role=status>${S.said}</p>`);
}
/* on a phone what still waits comes first, then the photos, then tomorrow */
function splitPhone(main){const box=document.createElement('div');box.innerHTML=waiting();const [a,b]=box.children;return `<div class=np-rec-side>${a.outerHTML}</div>${main}<div class=np-rec-side>${b.outerHTML}</div>`}
let gone;const say=t=>{clearTimeout(gone);S.said=t;gone=setTimeout(()=>{S.said=null;document.querySelector('.np-rec-note')?.remove()},2600)};
const keepAt=f=>{const at=[scrollY,document.querySelector('.np-rec>.np-card')?.scrollTop,document.querySelector('#swWrap,.stage')?.scrollTop];const act=document.activeElement?.dataset?.rec;f();draw();scrollTo(0,at[0]);if(act!=null)document.querySelector(`[data-rec="${act}"]`)?.focus({preventScroll:true})};
const acts={shut(){S.open=null},record(){S.done=true;S.day=NOW},today(){S.done=false;S.day=NOW;S.open=null},
 save(){const d=day().did,x=d[S.open],v=k=>+document.querySelector(`[data-box=${k}]`)?.value||0;d[S.open]={...x,n:v('n'),culls:v('culls'),was:x}},
 undo(){const d=day().did;d[S.open]=d[S.open].was},
 back(){const d=day(),[x]=d.did.splice(S.open,1);S.open=null;if(isJob(x)&&live())(d.left??=[]).push(x);say(`${x.name} taken back`)},
 off(){const d=day();d.moved=d.left.shift()},unoff(){const d=day();(d.left??=[]).unshift(d.moved);delete d.moved},
 bed(){say('This opens the bed on the Map')},add(){say('This opens the window that is there today, on this day')},sat(){say('Saturday opens as it does now')}};
document.addEventListener('click',e=>{
 const r=e.target.closest('[data-rec]'),t=e.target.closest('[data-tick]'),k=e.target.closest('[data-do]'),d=e.target.closest('.np-week [data-day]'),p=e.target.closest('nav [data-page]');
 if(r)return keepAt(()=>{S.open=S.open===+r.dataset.rec?null:+r.dataset.rec});
 if(t)return keepAt(()=>{const d=day(),[x]=d.left.splice(+t.dataset.tick,1);d.did.push(x)});
 if(k&&!(k.classList.contains('np-sheet-up')&&e.target!==k))return keepAt(acts[k.dataset.do]);
 if(d)return keepAt(()=>{if(!WEEK[d.dataset.day])return say('Days to come open as they do now');S.day=d.dataset.day;S.open=null;if(S.day!==NOW)S.done=true});
 if(p)return keepAt(()=>{if(['done','day'].includes(p.dataset.page)){S.done=p.dataset.page==='done';S.open=null}else say('As it is now')});
});
document.addEventListener('input',e=>{if(!e.target.dataset.box)return;const x=day().did[S.open],v=k=>+document.querySelector(`[data-box=${k}]`)?.value||0;e.target.style.setProperty('--ch',Math.max(1,e.target.value.length));const b=document.querySelector('[data-do=save]'),n=v('n');b.disabled=!(n>0)||n===x.n&&v('culls')===(x.culls||0);b.innerHTML=b.disabled?'Save':`Save ${num(n)} <span style="text-transform:none">${one(n,x.unit)}</span>`});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.open!=null)keepAt(acts.shut);if(e.key==='Enter'&&e.target.dataset?.box&&!document.querySelector('[data-do=save]').disabled)keepAt(acts.save)});
small.addEventListener('change',draw);if(ask.has('open'))S.open=+ask.get('open');draw();
