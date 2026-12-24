// The page to press. Same markup as the boards; this file only holds what is chosen and lets things slide.
const root=document.getElementById('app'),live=document.getElementById('live'),real=innerWidth<700;
const S0={dev:real?'p':'l',D:'A',view:'today',mode:'use',farm:'full',alarm:false,silent:false,lay:{},setOn:{l:'auto',p:'auto'},done:{},msg:'',undo:null,sel:null,draft:null,hist:[],asking:false,sheet:'',kept:false};
let S=S0;const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
// a soft spring: settles without passing its place
const SPR='linear('+Array.from({length:33},(_,i)=>{const t=i/32*7.2;return(1-Math.exp(-t)*(1+t)).toFixed(4)}).join(',')+',1)',GO={duration:460,easing:SPR};
if(real){document.body.classList.add('real');phW=innerWidth-24}
const setNow=()=>(S.farm=='small'?SMALLSET:SETS[S.D])[S.dev];
const cur=()=>S.draft||S.lay[S.dev+S.farm]||setNow();
const opt=()=>({D:S.D,items:cur().filter(x=>allowed(x.id,S)),farm:S.farm,alarm:S.alarm,silent:S.silent,done:S.done,msg:S.msg,undo:S.undo?1:0,sel:S.sel,can:S.hist.length>0,setOn:S.mode=='arr'?S.dset:null,asking:S.asking,offer:S.D=='J'&&S.lay[S.dev+S.farm]&&!S.kept&&S.setOn[S.dev]!='auto'});
const html=()=>{const o=opt();return S.dev=='l'?(S.mode=='arr'?lapArr(o):S.view=='farm'?lapFarm(o):lapToday(o)):(S.mode=='arr'?(S.sheet=='gal'?phGal(o):S.sheet=='sets'?phSets(o):phArr(o)):phToday(o))};
const nodes=()=>new Map([...root.querySelectorAll('.wgrid .wg')].map(e=>[e.dataset.id,e]));
const mat=e=>getComputedStyle(e).transform;
function render(){const old=new Map([...nodes()].map(([k,e])=>[k,{t:mat(e),r:e.getBoundingClientRect()}])),sc=root.querySelector('[data-scr]'),top=sc?sc.scrollTop:0,key=S.dev+S.mode+S.sheet,same=root.dataset.k==key,sameGrid=root.dataset.g==S.dev+S.mode+S.view,f=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset:{},fid=f.id,fk=f.act?`[data-act="${f.act}"]`:f.mv?`[data-mv="${f.mv}"]`:f.size?`[data-size="${f.size}"]`:null;
 root.innerHTML=html();root.dataset.k=key;root.dataset.g=S.dev+S.mode+S.view;fitLap();const s2=root.querySelector('[data-scr]');if(s2){s2.scrollTop=same?top:0;s2.addEventListener('scroll',jumpSee,{passive:true})}jumpSee();
 if(!still)for(const[k,e]of nodes()){const o=old.get(k),t=e.style.transform;if(!o){if(old.size)e.animate([{opacity:0,transform:t+' scale(.94)'},{opacity:1,transform:t}],{duration:300,easing:'cubic-bezier(.22,.9,.3,1)'});continue}
  if(sameGrid){if(o.t!=mat(e))e.animate([{transform:o.t},{transform:t}],GO)}else{const r=e.getBoundingClientRect(),z=r.width/e.offsetWidth||1,dx=(o.r.left-r.left)/z,dy=(o.r.top-r.top)/z;if(dx||dy)e.animate([{transform:`translate(${dx}px,${dy}px) ${t}`},{transform:t}],GO)}}
 const back=fid?root.querySelector(`.wg[data-id="${fid}"]`):fk?root.querySelector(fk):null;if(back)back.focus({preventScroll:true})}
const fitLap=()=>{const l=root.querySelector('.lap');root.style.zoom=l?Math.min(1,innerWidth/1707):1};
const jumpSee=()=>{const j=root.querySelector('.jump'),f=root.querySelector('#farm');if(j&&f)j.style.display=f.getBoundingClientRect().top<innerHeight-170?'none':'flex'};
let tm;const say=(t,undo)=>{S.msg=t;S.undo=undo||null;live.textContent=t;clearTimeout(tm);tm=setTimeout(()=>{S.msg='';S.undo=null;const m=root.querySelector('.say1');if(m)m.remove()},7000)};
const PAGE1={picking:'Harvest',orders:'Orders',buy:'Seed',beds:'Plan, open beds',gaps:'Plan, the season',nursery:'Nursery, benches',weather:'Houses and fields, the forecast',night:'Houses and fields, tonight',house:'Houses and fields',auto:'Houses and fields, needs a yes',water:'Water, this week',tanks:'Feed',walk:'the walk’s problems',disease:'Disease risk',spray:'the spray log',map:'the Map',weeks:'the coming weeks',money:'Harvest, the forecast',last:'House B’s history'};
// arranging
const change=(fn)=>{S.hist.push({d:S.draft.map(x=>({...x})),s:S.dset,sel:S.sel});fn();};
const where=id=>JSON.stringify(pack(S.draft.map(x=>({...x})),1,400,168,12).pos[id]);
const move=(id,d)=>{let i=S.draft.findIndex(x=>x.id==id);const was=where(id);if(i+d<0||i+d>=S.draft.length)return;change(()=>{while(i+d>=0&&i+d<S.draft.length){const a=S.draft.splice(i,1)[0];S.draft.splice(i+d,0,a);i+=d;if(where(id)!=was)break}S.dset=''});live.textContent=`${WG[id].n}, now ${i+1} of ${S.draft.length}`;render();seen(id)};
const take=id=>{change(()=>{S.draft=S.draft.filter(x=>x.id!=id);if(S.sel==id)S.sel=null;S.dset=''});live.textContent=WG[id].n+' taken away';render()};
const size=(id,z)=>{const x=S.draft.find(q=>q.id==id),L=sizesOf(id);if(z=='next')z=L[(L.indexOf(x.z)+1)%L.length];if(!L.includes(z)||z==x.z)return;change(()=>{x.z=z;S.draft=S.draft.map(q=>q.id==id?{id,z}:q);S.dset=''});live.textContent=`${WG[id].n}, ${SZ[z].toLowerCase()}`;render();seen(id)};
const seen=id=>{const e=root.querySelector(`.wgrid .wg[data-id="${id}"]`);if(e)e.scrollIntoView({block:'nearest',behavior:still?'auto':'smooth'})};
const start=()=>{S.mode='arr';S.sheet='';S.draft=cur().filter(x=>allowed(x.id,S)).map(x=>({...x}));S.first=JSON.stringify(S.draft);S.dset=S.setOn[S.dev]||'';S.hist=[];S.sel=null;S.msg=''};
const stop=()=>{S.mode='use';S.draft=null;S.sel=null;S.hist=[];S.sheet='';S.asking=false};
const dirty=()=>S.mode=='arr'&&JSON.stringify(S.draft)!=S.first;
const ACT={farm(){S.view=S.view=='farm'?'today':'farm'},arrange:start,cancel(){stop();say('Nothing was changed')},undoarr(){const h=S.hist.pop();if(h){S.draft=h.d;S.dset=h.s;S.sel=h.sel}},
 save(){const k=S.dev+S.farm,was=S.lay[k],ws=S.setOn[S.dev],d=S.draft,s=S.dset;stop();S.lay[k]=s=='auto'?null:d;S.setOn[S.dev]=s;S.kept=false;say('Arrangement saved',()=>{S.lay[k]=was;S.setOn[S.dev]=ws})},
 discard(){stop();say('The old arrangement stays')},keepon(){S.asking=false},gal(){S.sheet='gal'},galdone(){S.sheet=''},sets(){S.sheet='sets'},setsx(){S.sheet=''},
 undo(){const u=S.undo;S.msg='';S.undo=null;if(u)u()},scout(){S.silent=!S.silent;S.msg='';live.textContent=S.silent?'Scout is silent':'Scout is back'},nav(){if(dirty())S.asking=true;else{if(S.mode=='arr')stop();S.view='today'}},
 jump(){const f=root.querySelector('#farm');f.scrollIntoView({block:'start',behavior:still?'auto':'smooth'});return 1},alarm(){S.alarm=false;say('Marked: you are on your way. It sounds again in 15 minutes if the house is still falling')},x(){return 1},
 keepset(){S.kept=true},takeset(){const k=S.dev+S.farm,was=S.lay[k],ws=S.setOn[S.dev];S.lay[k]=null;S.setOn[S.dev]='auto';say('Picking widgets are on',()=>{S.lay[k]=was;S.setOn[S.dev]=ws;S.kept=true})}};
let dragged=0;
root.addEventListener('click',e=>{if(dragged){dragged=0;return}const q=s=>e.target.closest(s);let b;
 if(b=q('[data-x]')){take(b.dataset.x);return}
 if(b=q('[data-add]')){const id=b.dataset.add;change(()=>{S.draft=[{id,z:'W'},...S.draft];S.sel=S.dev=='l'?id:null;S.dset=''});live.textContent=WG[id].n+' added, first in the column';render();return}
 if((b=q('[data-mv]'))&&S.sel){move(S.sel,+b.dataset.mv);return}
 if((b=q('[data-size]'))&&S.sel){size(S.sel,b.dataset.size);return}
 if(b=q('[data-set]')){const v=b.dataset.set;change(()=>{S.draft=(S.farm=='small'?SMALLSET:SETS[v=='auto'?S.D:v])[S.dev].map(x=>({...x}));S.dset=v;S.sel=null});S.sheet='';render();return}
 if(S.mode=='arr'&&(b=q('.wgrid .wg'))){S.sel=S.sel==b.dataset.id?null:b.dataset.id;render();return}
 if(b=q('[data-do]')){const w=b.closest('.wg');if(!w)return;const id=w.dataset.id,t=b.dataset.do;if(/^Opens/.test(t)){say(t);render();return}S.done[id]=t;say(t,()=>{delete S.done[id]});render();return}
 if(b=q('[data-act]')){const r=ACT[b.dataset.act]&&ACT[b.dataset.act]();if(!r)render();return}
 if((b=q('.wgrid .wg'))&&S.mode=='use'){say('Opens '+PAGE1[b.dataset.id]);render()}});
// dragging: the others make room as it passes; what is let go settles in the open place
let G1=null;
root.addEventListener('pointerdown',e=>{if(S.mode!='arr'||S.sheet||e.button)return;const w=e.target.closest('.wgrid .wg');if(!w||e.target.closest('.x1'))return;if(e.pointerType!='mouse'&&S.sel!=w.dataset.id)return;G1={w,id:w.dataset.id,x:e.clientX,y:e.clientY,pid:e.pointerId,on:0}});
addEventListener('pointermove',e=>{if(!G1||e.pointerId!=G1.pid)return;const g=G1;g.cx=e.clientX;g.cy=e.clientY;if(!g.on){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<7)return;g.on=1;g.was=S.draft.map(x=>({...x}));g.ws=S.dset;const r=g.w.getBoundingClientRect();g.z=r.width/g.w.offsetWidth;g.gx=(g.x-r.left)/g.z;g.gy=(g.y-r.top)/g.z;g.box=g.w.parentElement;g.w.classList.add('lift');g.slot=document.createElement('div');g.slot.className='slot';g.box.prepend(g.slot);place(g);tick1()}e.preventDefault();follow(g)},{passive:false});
const follow=g=>{const b=g.box.getBoundingClientRect();g.px=(g.cx-b.left)/g.z-g.gx;g.py=(g.cy-b.top)/g.z-g.gy;g.w.style.transform=`translate(${g.px}px,${g.py}px) scale(1.03)`;const cx=g.px+g.w.offsetWidth/2,cy=g.py+g.w.offsetHeight/2,me=S.draft.find(x=>x.id==g.id),L=S.draft.filter(x=>x.id!=g.id);let best=0,bd=1e9;for(let i=0;i<=L.length;i++){const t=[...L.slice(0,i),me,...L.slice(i)],p=layArr(t).pos[g.id],d=Math.hypot(p.x+p.w/2-cx,p.y+p.h/2-cy);if(d<bd-1){bd=d;best=i}}const nw=[...L.slice(0,best),me,...L.slice(best)];if(nw.map(x=>x.id).join()!=S.draft.map(x=>x.id).join()){S.draft=nw;place(g)}};
const layArr=t=>pack(t.map(x=>({...x,z:fit(x.id,x.z,bestDay(x.id,S.D))})),1,S.dev=='l'?400:phW,168,S.dev=='l'?12:8);
const place=g=>{const p=layArr(S.draft);for(const e of g.box.querySelectorAll('.wg')){const q=p.pos[e.dataset.id];if(e==g.w){Object.assign(g.slot.style,{width:q.w+'px',height:q.h+'px'});const t=`translate(${q.x}px,${q.y}px)`;if(g.slot.style.transform&&!still)g.slot.animate([{transform:mat(g.slot)},{transform:t}],GO);g.slot.style.transform=t;continue}const t=`translate(${q.x}px,${q.y}px)`;if(!e.classList.contains(q.z)){e.classList.remove('S','W','T');e.classList.add(q.z);const x=e.querySelector('.x1');e.innerHTML=face(e.dataset.id,q.z,bestDay(e.dataset.id,S.D),{silent:S.silent,on:S.draft.map(y=>y.id)});e.append(x)}const from=mat(e);e.style.width=q.w+'px';e.style.height=q.h+'px';e.style.transform=t;if(mat(e)!=from&&!still)e.animate([{transform:from},{transform:t}],GO)}g.box.style.height=p.h+'px'};
const tick1=()=>{if(!G1||!G1.on)return;const s=root.querySelector('[data-scr]'),r=s?s.getBoundingClientRect():{top:48,bottom:innerHeight},v=G1.cy<r.top+70?-9:G1.cy>r.bottom-(s?230:70)?9:0;if(v){s?s.scrollTop+=v:scrollBy(0,v);follow(G1)}requestAnimationFrame(tick1)};
const drop=()=>{const g=G1;G1=null;if(!g||!g.on)return;dragged=1;setTimeout(()=>dragged=0,60);if(g.was.map(x=>x.id).join()!=S.draft.map(x=>x.id).join()){S.hist.push({d:g.was,s:g.ws,sel:S.sel});S.dset='';live.textContent=`${WG[g.id].n}, now ${S.draft.findIndex(x=>x.id==g.id)+1} of ${S.draft.length}`}S.sel=g.id;render()};
addEventListener('pointerup',drop);addEventListener('pointercancel',()=>{if(G1&&G1.on)S.draft=G1.was;const o=G1&&G1.on;G1=null;if(o)render()});
root.addEventListener('keydown',e=>{const w=e.target.closest('.arr .wg');if(e.key=='Escape'&&S.mode=='arr'){if(S.asking)S.asking=false;else if(S.sheet)S.sheet='';else S.sel=null;render();return}if(!w||e.target!=w)return;const id=w.dataset.id,k=e.key;if(k=='Enter'||k==' '){e.preventDefault();S.sel=S.sel==id?null:id;render()}else if(/^Arrow/.test(k)){e.preventDefault();move(id,k=='ArrowUp'||k=='ArrowLeft'?-1:1)}else if(k=='Delete'||k=='Backspace'){e.preventDefault();take(id)}else if(k=='+'||k=='='||k=='-'){const L=sizesOf(id),i=L.indexOf(S.draft.find(x=>x.id==id).z)+(k=='-'?-1:1);if(L[i])size(id,L[i])}});
// what is only for trying
const T1=document.querySelector('.try');T1.addEventListener('change',e=>{const v=e.target.value;if(e.target.name=='day')S.D=v;if(e.target.name=='dev'){S.dev=v;S.view='today'}if(e.target.name=='farm'){S.farm=v=='alarm'?'full':v;S.alarm=v=='alarm';if(v=='empty'||v=='small'){S.D='A';T1.querySelector('[name=day]').value='A'}}S.done={};S.msg='';stop();S.view='today';root.dataset.g='';scrollTo(0,0);render()});
addEventListener('resize',()=>{if(real)phW=innerWidth-24;render()});
render();
