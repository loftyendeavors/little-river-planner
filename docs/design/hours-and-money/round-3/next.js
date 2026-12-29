/* Next year's beds, settled crop by crop. The hills are the planner's own land chart (js/landchart.js). */
const $=id=>document.getElementById(id),TICK='<svg class=i viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>',BACK='<svg class=i viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>';
const NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve'],word=n=>NUM[n]||String(n),low=s=>s.toLowerCase(),big=n=>Math.round(n).toLocaleString('en-US'),usd=n=>'$'+big(n),beds=n=>`${n} ${n===1?'bed':'beds'}`;
const at=s=>Math.round((Date.parse(s+'T00:00Z')-Date.UTC(2027,0,1))/864e5),date=(d,o)=>new Date(Date.UTC(2027,0,1+d)).toLocaleDateString('en-US',{timeZone:'UTC',...o}),day=d=>date(d,{month:'long',day:'numeric'});
const sum=(l,f)=>l.reduce((n,x)=>n+f(x),0),USUAL=446,OTHERS=33,phone=matchMedia('(max-width:760px)');
for(const c of CROPS){c.was=c.beds.length;c.all=sum(c.beds,b=>b.amt);c.each=c.all*c.price/c.was;c.over=!c.fresh.length;c.miss=c.over?c.beds.filter(b=>b.left).length:c.fresh.length;
 for(const f of c.fresh)c.beds.push({...f,fresh:true,amt:Math.round(c.all/c.was)});
 for(const b of c.beds){b.a=at(b.at);b.z=at(b.to)+1;b.mark=!!(b.left||b.fresh)}}
const bare=new Set(),pic=c=>bare.has(c.id)?`<span class=letter aria-hidden=true>${c.name[0]}</span>`:`<img src="photos/${c.id}.jpg" alt="" data-pic=${c.id}>`;
document.addEventListener('error',e=>{const id=e.target.dataset?.pic;if(id&&!bare.has(id)){bare.add(id);render()}},true);
const S={at:CROPS[0].id,put:false,every:false},now=()=>CROPS.find(c=>c.id===S.at),marked=c=>c.beds.filter(b=>b.mark).length,to=c=>c.over?c.was-marked(c):c.was+marked(c);
const settled=()=>CROPS.filter(c=>c.done),next=()=>{const i=CROPS.indexOf(now());return [...CROPS.slice(i+1),...CROPS.slice(0,i)].find(c=>!c.done)};
/* what these beds give from day a to day z, each spread evenly over the days it is picked */
const gives=(l,a,z)=>sum(l,b=>b.amt*Math.max(0,Math.min(z,b.z)-Math.max(a,b.a))/(b.z-b.a));
/* whole numbers that still add up to the total */
const whole=l=>{const out=l.map(Math.floor);let left=Math.round(sum(l,x=>x))-sum(out,x=>x);for(const i of l.map((x,i)=>[x%1,i]).sort((p,q)=>q[0]-p[0]).map(p=>p[1]))if(left-->0)out[i]++;return out};
const brief=n=>n>=1000?`${+(n/1000).toFixed(1)}k`:String(n);

function list(){
 const over=CROPS.filter(c=>c.over),few=CROPS.filter(c=>!c.over),n=settled().filter(c=>to(c)!==c.was),less=sum(n.filter(c=>c.over),c=>c.was-to(c)),more=sum(n.filter(c=>!c.over),c=>to(c)-c.was),gain=sum(n.filter(c=>!c.over),c=>(to(c)-c.was)*c.each);
 const row=c=>`<button class=crop data-crop=${c.id} aria-current=${c.id===S.at}>${pic(c)}<b>${c.name}</b><span class="${c.done?'':'miss'}">${c.done?`${TICK}${beds(to(c))}`:`${c.miss} too ${c.over?'many':'few'}`}</span></button>`;
 const tally=[less&&`${word(less)} ${less===1?'bed':'beds'} less`,more&&`${less?low(word(more)):word(more)}${less?'':more===1?' bed':' beds'} more`].filter(Boolean).join(', ');
 $('list').innerHTML=`<h2 class=ans>${S.put?'Your 2028 plan has it.':'Eight beds more than you sold, and four too few.'}</h2>
 <h3 class=grp>Grew More Than Sold</h3>${over.map(row).join('')}<h3 class=grp>Ran Out</h3>${few.map(row).join('')}
 <div class=foot2><p>${n.length?`${tally}.${gain?` About ${usd(gain)} more to sell.`:''}`:`The other ${OTHERS} crops sold about what they gave. Nothing changes until you say so.`}</p>${n.length?S.put?'<button class=np-key data-look=pale data-do=unput>Undo</button>':`<button class=np-key data-look=go data-do=put>Put ${n.length===1?'It':`These ${n.length}`} In The 2028 Plan</button>`:''}</div>`}

/* pale behind: what was picked, or what was asked for. Dark in front: the beds that stay. */
function chart(c){
 const own=c.beds.filter(b=>!b.fresh),stay=own.filter(b=>c.over?!b.mark:true),plan=c.over?stay:c.beds.filter(b=>!b.fresh||b.mark),odd=c.beds.filter(b=>b.left||b.fresh),small=phone.matches;
 const first=Math.min(...c.beds.map(b=>b.a)),last=Math.max(...c.beds.map(b=>b.z)),from=Math.max(0,first-10),end=Math.min(365,last+10);
 const weeks=[];for(let d=Math.floor(from/7)*7-10;d<end+14;d+=7)weeks.push(d);
 const way=l=>weeks.map(d=>[d+3.5,gives(l,d,d+7)]),edge=(l,x)=>{const w=way(l),i=w.findIndex(p=>p[0]>=x),[a,b]=[w[i-1],w[i]];return a[1]+(b[1]-a[1])*(x-a[0])/7},cut=l=>{const w=way(l);return [[from,edge(l,from)],...w.filter(p=>p[0]>from&&p[0]<end),[end,edge(l,end)]]};
 const top=Math.max(...way(c.beds).map(p=>p[1])),step=[5,10,20,25,50,100,200,250,500,1000,2000].find(s=>top/s<=3.5),scale=[];for(let v=0;v<=top;v+=step)scale.push([v,v?`${brief(v)}${v+step>top&&!small?' a week':''}`:'0']);
 const months=[...Array(12)].map((_,m)=>[at(`2027-${String(m+1).padStart(2,'0')}-01`),m<11?at(`2027-${String(m+2).padStart(2,'0')}-01`):365,m]).filter(([a,z])=>Math.min(z,end)-Math.max(a,from)>12);
 const mid=([a,z])=>(Math.max(a,from)+Math.min(z,end))/2,each=l=>whole(months.map(([a,z],i)=>gives(l,i?a:0,i<months.length-1?z:400))),mine=each(own),turn=each(c.beds.filter(b=>b.mark)),then=mine.map((v,i)=>c.over?v-turn[i]:v+turn[i]),cells=(l,look)=>l.map((v,i)=>[mid(months[i]),v?brief(v):'',look]);
 const peak=way(odd).reduce((p,q)=>q[1]>p[1]?q:p),best=way(own).reduce((p,q)=>q[1]>p[1]?q:p),behind=c.over?own:c.beds.filter(b=>!b.fresh||b.mark);
 const sheets=c.over?[{points:cut(own),tone:c.tone&&'was'},{points:cut(stay),tone:c.tone}]:[{points:cut(behind),outline:!c.done,tone:c.done&&c.tone?'was':undefined},{points:cut(own),tone:c.tone}];
 const total=l=>small?null:big(sum(l,b=>b.amt));
 return LRFParts.land({label:`${c.name}, ${c.unit} a week. ${answer(c)}`,from,to:end,tall:small?160:190,high:top*(small?1.5:1.36),sheets,scale,
  shade:months.filter(m=>m[2]%2).map(([a,z])=>[Math.max(a,from),Math.min(z,end)]),
  at:(m=>[Math.max(m[0],from),Math.min(m[1],end)])(months.find(([a,z])=>peak[0]<z)||months.at(-1)),
  pins:[{x:peak[0],y:edgeAt(way(c.over?own:c.beds),peak[0]),name:c.over?'Didn’t sell':'Asked for',figure:`${big(sum(odd,b=>b.amt))} ${c.unit}`,look:'strong',above:true}],
  places:months.map(m=>[mid(m),date(m[0]+2,{month:'short'})]),
  rows:c.over?[{sheet:0,name:'Picked',cells:cells(mine),total:total(own)},{sheet:1,name:'Next Year',cells:cells(then,'strong'),total:total(plan)}]
   :[{sheet:1,name:'Picked',cells:cells(mine),total:total(own)},{sheet:0,name:'Next Year',cells:cells(then,'strong'),total:total(plan)}]})}
const edgeAt=(w,x)=>w.find(p=>p[0]===x)[1];
const answer=c=>c.over?`${word(c.miss)} of ${low(word(c.was))} beds didn’t sell.`:`Kitchens asked for ${low(word(c.miss))} more ${c.miss===1?'bed':'beds'}.`;
const names=l=>l.length<2?l.join(''):`${l.slice(0,-1).join(', ')} and ${l[l.length-1]}`;

/* the beds under the weeks they are picked, side by side in as few lines as they need */
function lanes(c){
 const first=Math.min(...c.beds.map(b=>b.a)),last=Math.max(...c.beds.map(b=>b.z)),from=Math.max(0,first-10),end=Math.min(365,last+10),free=[];
 const bars=c.beds.map((b,i)=>({b,i})).sort((p,q)=>p.b.a-q.b.a).map(({b,i})=>{let n=free.findIndex(d=>d<=b.a);if(n<0)n=free.length;free[n]=b.z+1;
  return `<button class="bed ${state(c,b)}" data-bed=${i} aria-pressed=${b.mark} aria-label="${title(c,b)}" title="${title(c,b)}" style="left:${(b.a-from)/(end-from)*100}%;width:${(b.z-b.a)/(end-from)*100}%;top:${n*36}px"><span class=nm2>${b.fresh?'New Bed':b.bed}</span><span class=am>${b.fresh?'New':big(b.amt)}</span></button>`});
 return `<div class=lanes style="height:${free.length*36-4}px">${bars.join('')}</div>`}
const state=(c,b)=>b.fresh?b.mark?c.done?'in':'ask':'off':b.mark?c.done?'out':'left':'',where=b=>b.fresh?'A new bed':b.bed,title=(c,b)=>`${where(b)}, ${big(b.amt)} ${c.unit}, picked from ${day(b.a)}`;
/* a finger can't press a bar a week wide, so a phone lists the beds in question, and all of them when asked */
function rows(c){const l=c.beds.map((b,i)=>({b,i})).filter(({b})=>S.every||b.mark||b.left||b.fresh);
 return `<div class=bedlist>${l.map(({b,i})=>`<button class="line ${state(c,b)}" data-bed=${i} aria-pressed=${b.mark}><i></i><b>${where(b)}</b><span>${big(b.amt)} from ${date(b.a,{month:'short',day:'numeric'})}</span></button>`).join('')}${c.over&&!c.done?`<button class=every data-do=every>${S.every?'Fewer Beds':`All ${c.was} Beds`}</button>`:''}</div>`}

function crop(){
 const c=now(),m=marked(c),nx=next(),hit=c.beds.filter(b=>b.mark);
 const says=c.over?m?`${c.done?'Left out':'Leave out'} ${names(hit.map(b=>b.bed))}.`:`Every bed stays.`:m?`${c.done?'Added, with the first picking':'First picking'} ${names(hit.map(b=>day(b.a)))}.`:'No bed is added.';
 $('crop').innerHTML=`<button class=back2 data-do=back>${BACK}All Crops</button><div class=top>${pic(c)}<div><p class=nm>${c.name}</p><h2 class=ans>${answer(c)}</h2><p class=mut>${c.say} A bed brought ${usd(c.each)}; your average is ${usd(USUAL)}.</p></div></div><div class=hills></div>
 ${phone.matches?rows(c):''}<div class=keys2>${c.done?`<p class=done>${TICK}${beds(to(c))} next year</p><button class=np-key data-look=pale data-do=undo>Undo</button>${nx?`<button class=np-key data-look=go data-do=next>Next: ${nx.name}</button>`:'<button class="np-key phone" data-look=go data-do=back>See Them All</button>'}`
  :`${m?`<button class=np-key data-look=go data-do=yes>${c.over?'Leave Out':'Add'} ${m}</button>`:''}<button class=np-key data-look=${m?'pale':'go'} data-do=keep>Keep ${c.was}</button>`}<p class="mut says">${says}</p></div>`;
 const land=chart(c);$('crop').querySelector('.hills').append(land);
 if(!phone.matches){const r=land.querySelector('.np-land-rows')||land;r.insertAdjacentHTML('beforeend',`<div class="np-land-row bedrow" data-rule=true><span role=rowheader>Beds</span>${lanes(c)}</div>`);fitNames()}}
/* a bed says its name where the bars have room for one, and what it gave where one hasn't */
function fitNames(){const l=$('crop').querySelector('.lanes');if(!l)return;l.classList.remove('short');const no=[...l.querySelectorAll('.bed')].filter(b=>b.querySelector('.nm2').offsetWidth+8>b.clientWidth).length>1;l.classList.toggle('short',no);l.previousElementSibling.textContent=no?`Beds, ${now().unit}`:'Beds'}
addEventListener('resize',fitNames);document.fonts.ready.then(fitNames);
function render(focus){list();crop();if(focus)document.querySelector(focus)?.focus()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button'),c=now();if(!b)return;const d=b.dataset,small=phone.matches;
 if(d.crop){S.at=d.crop;S.every=false;document.body.dataset.view='crop';if(small)scrollTo(0,0);render(small?'.back2':`[data-crop=${d.crop}]`)}
 else if(d.bed){const x=c.beds[d.bed];x.mark=!x.mark;c.done=false;S.put=false;render(`[data-bed="${d.bed}"]`)}
 else if(d.do==='every'){S.every=!S.every;render('.every')}
 else if(d.do==='yes'){c.done=true;S.put=false;S.every=false;render(next()?'[data-do=next]':'[data-do=undo]')}
 else if(d.do==='keep'){for(const x of c.beds)x.mark=false;c.done=true;S.put=false;S.every=false;render(next()?'[data-do=next]':'[data-do=undo]')}
 else if(d.do==='undo'){for(const x of c.beds)x.mark=!!(x.left||x.fresh);c.done=false;S.put=false;render('[data-do=yes]')}
 else if(d.do==='next'){S.at=next().id;S.every=false;if(small)scrollTo(0,0);render('[data-do=yes]')}
 else if(d.do==='back'){document.body.dataset.view='list';scrollTo(0,0);render(`[data-crop=${S.at}]`)}
 else if(d.do==='put'){S.put=true;render('[data-do=unput]')}
 else if(d.do==='unput'){S.put=false;render('[data-do=put]')}});
phone.addEventListener('change',()=>render());
const ask=new URLSearchParams(location.search).get('crop');if(CROPS.some(c=>c.id===ask)){S.at=ask;document.body.dataset.view='crop'}
render();
