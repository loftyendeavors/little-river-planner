/* Next year's beds, settled crop by crop from what sold, what didn't and what kitchens asked for. */
const $=id=>document.getElementById(id),TICK='<svg class=i viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>',BACK='<svg class=i viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>';
const NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve'],word=n=>NUM[n]||String(n),low=s=>s.toLowerCase(),big=n=>Math.round(n).toLocaleString('en-US'),usd=n=>'$'+big(n),beds=n=>`${n} ${n===1?'bed':'beds'}`,day=s=>new Date(s+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
const sum=(l,f)=>l.reduce((n,x)=>n+f(x),0),USUAL=446,OTHERS=33;
for(const c of CROPS){c.was=c.beds.length;c.all=sum(c.beds,b=>b.amt);c.sold=sum(c.beds.filter(b=>!b.left),b=>b.amt);c.each=c.all*c.price/c.was;c.long=Math.max(...c.beds.map(b=>b.ft));c.per=c.all/c.was;
 for(let i=0;i<c.more;i++)c.beds.push({fresh:true,ft:sum(c.beds.slice(0,c.was),b=>b.ft)/c.was,amt:Math.round(c.per)});for(const b of c.beds)b.mark=!!(b.left||b.fresh);c.over=!c.more}
const bare=new Set(),pic=c=>bare.has(c.id)?`<span class=letter aria-hidden=true>${c.name[0]}</span>`:`<img src="photos/${c.id}.jpg" alt="" data-pic=${c.id}>`;
document.addEventListener('error',e=>{const id=e.target.dataset?.pic;if(id&&!bare.has(id)){bare.add(id);render()}},true);
const S={at:CROPS[0].id,put:false},now=()=>CROPS.find(c=>c.id===S.at),marked=c=>c.beds.filter(b=>b.mark).length,to=c=>c.over?c.was-marked(c):c.was+marked(c);
const settled=()=>CROPS.filter(c=>c.done),next=()=>{const i=CROPS.indexOf(now());return [...CROPS.slice(i+1),...CROPS.slice(0,i)].find(c=>!c.done)};
function list(){
 const over=CROPS.filter(c=>c.over),few=CROPS.filter(c=>!c.over),n=settled().filter(c=>to(c)!==c.was),less=sum(n.filter(c=>c.over),c=>c.was-to(c)),more=sum(n.filter(c=>!c.over),c=>to(c)-c.was),gain=sum(n.filter(c=>!c.over),c=>(to(c)-c.was)*c.each);
 const row=c=>`<button class=crop data-crop=${c.id} aria-current=${c.id===S.at}>${pic(c)}<b>${c.name}</b><span class="${c.done?'':c.over?'over':'few'}">${c.done?`${TICK}${beds(to(c))}`:c.over?`${c.beds.filter(b=>b.left).length} too many`:`${c.more} too few`}</span></button>`;
 const tally=[less&&`${word(less)} ${less===1?'bed':'beds'} less`,more&&`${less?low(word(more)):word(more)}${less?'':more===1?' bed':' beds'} more`].filter(Boolean).join(', ');
 $('list').innerHTML=`<h2 class=ans>${S.put?'Your 2028 plan has it.':'Eight beds more than you sold, and four too few.'}</h2>
 <h3 class=grp>Grew More Than Sold</h3>${over.map(row).join('')}<h3 class=grp>Ran Out</h3>${few.map(row).join('')}
 <div class=foot2><p>${n.length?`${tally}.${gain?` About ${usd(gain)} more to sell.`:''}`:`The other ${OTHERS} crops sold about what they gave. Nothing changes until you say so.`}</p>${n.length?S.put?'<button class=np-key data-look=pale data-do=unput>Undo</button>':`<button class=np-key data-look=go data-do=put>Put ${n.length===1?'It':`These ${n.length}`} In The 2028 Plan</button>`:''}</div>`}
function crop(){
 const c=now(),m=marked(c),left=c.beds.filter(b=>b.left).length,nx=next();
 $('crop').innerHTML=`<button class=back2 data-do=back>${BACK}All Crops</button><div class=top>${pic(c)}<div><p class=nm>${c.name}</p><h2 class=ans>${c.over?`${word(left)} of ${low(word(c.was))} beds didn’t sell.`:`Kitchens asked for ${low(word(c.more))} more ${c.more===1?'bed':'beds'}.`}</h2><p class=mut>${c.say}</p></div></div>
 <div class=plot style="--n:${c.beds.length};--m:${c.beds.length>7?6:c.beds.length}">${c.beds.map((b,i)=>{const out=c.done?(b.left?b.mark:b.fresh?!b.mark:b.mark):b.fresh?!b.mark:false,said=b.fresh?'New':day(b.at);return `<button class="bed${b.fresh?' new':b.mark?' left':''}${out?' out':''}" data-bed=${i} style="--l:${Math.round(b.ft/c.long*100)}%" aria-pressed=${b.mark} aria-label="${b.fresh?'A new bed':`${b.bed}, picked from ${said}, ${b.amt} ${c.unit}`}${b.mark?c.over?', to leave out':', to add':''}"><i><em>${out?(b.fresh?'Not added':'Out'):b.fresh?'+':big(b.amt)}</em></i>${said}</button>`}).join('')}</div>
 <p class=read><span class=far>A taller bed held more feet. On it: its ${c.unit}, and the day picking began.</span>${c.over?'<span><i style="background:#566f84"></i>Didn’t sell. Press any bed to change which.</span>':'<span><i style="background:#b5d9ab"></i>Asked for. Press one to leave it off.</span>'}</p>
 <div class=figs2><p><b>${big(c.all)}</b><span>${c.unit} picked</span></p><p><b>${c.over?big(c.sold):'All'}</b><span>sold</span></p><p><b>${usd(c.each)}</b><span>a bed, average ${usd(USUAL)}</span></p></div>
 <div class=keys2>${c.done?`<p class=done>${TICK}${beds(to(c))[0].toUpperCase()+beds(to(c)).slice(1)} next year</p><button class=np-key data-look=pale data-do=undo>Undo</button>${nx?`<button class=np-key data-look=go data-do=next>Next: ${nx.name}</button>`:'<button class="np-key phone" data-look=go data-do=back>See Them All</button>'}`
  :`<button class=np-key data-look=go data-do=yes ${m?'':'disabled'}>${c.over?`Leave Out ${m||'These'}`:`Add ${m||'These'}`}</button><button class=np-key data-look=pale data-do=keep>Keep ${c.was}</button>`}</div>`}
function render(focus){list();crop();if(focus)document.querySelector(focus)?.focus({preventScroll:true})}
/* The bed goes down first, then the words change. */
function settle(c){const sel=c.beds.map((b,i)=>c.over&&b.mark?i:-1).filter(i=>i>=0);for(const i of sel)$('crop').querySelector(`[data-bed="${i}"]`).classList.add('out');c.done=true;S.put=false;setTimeout(()=>render('[data-do=next],[data-do=back].phone'),matchMedia('(prefers-reduced-motion: reduce)').matches?0:sel.length?260:0)}
const view=v=>{document.body.dataset.view=v;scrollTo(0,0)};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const c=now(),d=b.dataset;
 if(d.crop){S.at=d.crop;view('crop');render(`[data-crop=${d.crop}]`)}
 else if(d.bed){if(c.done){c.done=false}else{const x=c.beds[d.bed];if(c.over||x.fresh)x.mark=!x.mark}S.put=false;render(`[data-bed="${d.bed}"]`)}
 else if(d.do==='yes')settle(c);
 else if(d.do==='keep'){for(const x of c.beds)x.mark=false;c.done=true;render('[data-do=next]')}
 else if(d.do==='undo'){c.done=false;for(const x of c.beds)x.mark=!!(x.left||x.fresh);S.put=false;render('[data-do=yes]')}
 else if(d.do==='next'){S.at=next().id;view('crop');render('[data-do=yes]')}
 else if(d.do==='back'){view('list');render()}
 else if(d.do==='put'){S.put=true;render('[data-do=unput]')}
 else if(d.do==='unput'){S.put=false;render('[data-do=put]')}});
const q=new URLSearchParams(location.search);if(q.get('crop')){S.at=q.get('crop');document.body.dataset.view='crop'}render();
