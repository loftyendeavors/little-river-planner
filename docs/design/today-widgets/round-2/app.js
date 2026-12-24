// The page to press. Same markup as the boards; this file holds what is chosen and lets things slide.
const root=document.getElementById('app'),live=document.getElementById('live'),real=innerWidth<700,still=matchMedia('(prefers-reduced-motion:reduce)').matches;
if(real){document.body.classList.add('real');PW=innerWidth-24}
const S={dev:real?'p':'l',D:'J',view:'today',mode:'use',farm:'full',alarm:0,lay:{},done:{},msg:'',undo:null,sel:null,draft:null,hist:[],asking:0,gal:0,open:null,hs:0};
const SPR='linear('+Array.from({length:33},(_,i)=>{const t=i/32*7.2;return(1-Math.exp(-t)*(1+t)).toFixed(4)}).join(',')+',1)',GO={duration:460,easing:SPR};
const key=()=>S.dev+S.farm,copy=a=>a.map(x=>({...x}));
const opt=()=>({D:S.D,farm:S.farm,alarm:S.alarm,items:S.mode=='arr'?S.draft:S.lay[key()],done:S.done,msg:S.msg,undo:S.undo,sel:S.sel,can:S.hist.length,asking:S.asking,open:S.open,hs:S.hs});
const html=()=>{const o=opt();return DEFS+(S.dev=='l'?(S.mode=='arr'?arrL(o):S.view=='farm'?farmL(o):todayL(o)):S.mode=='arr'?(S.gal?galP(o):arrP(o)):S.view=='farm'?farmP(o):todayP(o))};
const nodes=()=>new Map([...root.querySelectorAll('.ug .w1')].filter(e=>e.dataset.id).map(e=>[e.dataset.id,e]));
function render(from){const old=new Map([...nodes()].map(([k,e])=>[k,e.getBoundingClientRect()])),sc=root.querySelector('[data-scr]'),top=sc?sc.scrollTop:0,k=S.dev+S.mode+S.gal+S.view,same=root.dataset.k==k,ae=document.activeElement,f=ae&&ae.dataset?{...ae.dataset}:{};
 root.innerHTML=html();root.dataset.k=k;const l=root.querySelector('.lap');root.style.zoom=l?Math.min(1,innerWidth/1707):1;const s2=root.querySelector('[data-scr]');if(s2)s2.scrollTop=same?top:0;
 if(!still)for(const[id,e]of nodes()){const o=old.get(id),t=e.style.transform;if(!o){if(old.size)e.animate([{opacity:0,transform:t+' scale(.94)'},{opacity:1,transform:t}],{duration:280,easing:'cubic-bezier(.22,.9,.3,1)'});continue}const r=e.getBoundingClientRect(),z=r.width/e.offsetWidth||1,dx=(o.left-r.left)/z,dy=(o.top-r.top)/z;if(Math.abs(dx)+Math.abs(dy)>1)e.animate([{transform:`translate(${dx}px,${dy}px) ${t}`},{transform:t}],GO)}
 if(from&&!still){const c=root.querySelector('.oc9'),v=root.querySelector('.ov9'),r=c.getBoundingClientRect(),z=r.width/c.offsetWidth;c.style.transformOrigin='0 0';c.animate([{transform:`translate(${(from.left-r.left)/z}px,${(from.top-r.top)/z}px) scale(${from.width/r.width})`,opacity:.4},{transform:'none',opacity:1}],{duration:380,easing:SPR});v.animate([{backgroundColor:'#13241c00'},{}],{duration:240})}
 const sq=f.id?`.ug .w1[data-id="${f.id}"]`:f.act?`[data-act="${f.act}"]`:f.mv?`[data-mv="${f.mv}"]`:f.size?`[data-size="${f.size}"]`:'',b=S.open?root.querySelector('.oc9 button'):S.asking?root.querySelector('.as9 button'):sq&&root.querySelector(sq);if(b)b.focus({preventScroll:true})}
let tm;const say=(t,undo)=>{S.msg=t;S.undo=undo||null;live.textContent=t;clearTimeout(tm);tm=setTimeout(()=>{S.msg='';S.undo=null;const m=root.querySelector('.say9');if(m)m.remove()},8000)};
const seen=id=>{const e=root.querySelector(`.ug .w1[data-id="${id}"]`);if(e)e.scrollIntoView({block:S.dev=='p'?'center':'nearest',behavior:still?'auto':'smooth'})};
const cols=()=>S.dev=='l'?4:2,spot=id=>{const q=packU(S.draft,cols()).o.find(x=>x.id==id);return q?q.r+','+q.c:''};
const change=fn=>{S.hist.push({d:copy(S.draft),sel:S.sel});fn()};
const move=(id,d)=>{let i=S.draft.findIndex(x=>x.id==id);if(i<0||!S.draft[i+d])return;const was=spot(id);change(()=>{while(S.draft[i+d]){const a=S.draft.splice(i,1)[0];S.draft.splice(i+d,0,a);i+=d;if(spot(id)!=was)break}});live.textContent=`${NM[id]}, now ${i+1} of ${S.draft.length}`;render();seen(id)};
const start=()=>{S.mode='arr';S.gal=0;S.draft=copy(S.lay[key()]||itemsD({D:S.D,farm:S.farm}));S.first=JSON.stringify(S.draft);S.hist=[];S.sel=null;S.msg=''},stop=()=>{S.mode='use';S.draft=null;S.sel=null;S.hist=[];S.gal=0;S.asking=0};
const dirty=()=>S.mode=='arr'&&JSON.stringify(S.draft)!=S.first;
const ACT={farm(){S.view=S.view=='farm'?'today':'farm'},arrange:start,cancel(){stop();say('Nothing was changed')},undoarr(){const h=S.hist.pop();if(h){S.draft=h.d;S.sel=h.sel}},
 save(){const k=key(),was=S.lay[k];S.lay[k]=S.draft;stop();S.view='today';say('Your page is saved',()=>{S.lay[k]=was})},discard(){stop();say('Your old page stays')},keepon(){S.asking=0},gal(){S.gal=1},galdone(){S.gal=0},
 season(){change(()=>{S.draft=itemsD({D:S.D,farm:S.farm});S.sel=null});S.gal=0;live.textContent='The season’s own widgets'},undo(){const u=S.undo;S.msg='';S.undo=null;if(u)u()},nav(){if(dirty())S.asking=1;else{if(S.mode=='arr')stop();S.view='today'}},close(){S.open=null;S.hs=0},page(){const p=PG[S.open];S.open=null;S.hs=0;say('Opens '+p)},alarm(){S.alarm=0;say('Marked: you are on your way',()=>{S.alarm=1})},x(){return 1}};
const DONE=(id,yes)=>{const D=S.D,W={house:HOUSE,beds:BEDW,pick:PICK,weeks:WEEK,seed:SEEDW,map:MAPW,water:WATERW,weather:SKY}[id][D];if(id=='house'&&S.hs)return yes?'House A opens its vents at 80°':'House A stays at 78°';return yes?W.done:id=='seed'?'Opens Count seed':'Left as it was'};
root.addEventListener('click',e=>{const q=s=>e.target.closest(s);let b;
 if(b=q('[data-hs]')){if(S.open=='house'){S.hs=+b.dataset.hs;render();return}}
 if(b=q('[data-do]')){if(S.mode=='arr')return;const id=b.closest('.w1').dataset.id,yes=b.dataset.do=='1',t=DONE(id,yes);S.open=null;if(/^Opens/.test(t)){S.hs=0;say(t);render();return}S.hs=0;S.done[id]=t;say(t,()=>{delete S.done[id]});render();return}
 if(S.open&&(b=q('.oc9'))&&!q('[data-act="close"]:not(.ov9)')&&!q('[data-act="page"]'))return;
 if(b=q('[data-add]')){const id=b.dataset.add;change(()=>{S.draft=[...S.draft,{id,z:'M'}];S.sel=id});S.gal=0;live.textContent=NM[id]+' added';render();seen(id);return}
 if(b=q('[data-take]')){const id=b.dataset.take;change(()=>{S.draft=S.draft.filter(x=>x.id!=id);S.sel=null});live.textContent=NM[id]+' taken away';render();return}
 if((b=q('[data-mv]'))&&S.sel){move(S.sel,+b.dataset.mv);return}
 if((b=q('[data-size]'))&&S.sel){const z=b.dataset.size;if(S.draft.find(x=>x.id==S.sel).z!=z){change(()=>{S.draft=S.draft.map(x=>x.id==S.sel?{...x,z}:x)});live.textContent=NM[S.sel]+', '+ZN[z].toLowerCase();render();seen(S.sel)}return}
 if(S.mode=='arr'&&(b=q('.ug .w1'))){S.sel=S.sel==b.dataset.id?null:b.dataset.id;render();return}
 if(b=q('[data-act]')){const r=ACT[b.dataset.act]();if(!r)render();return}
 if(b=q('.ug .w1')){const id=b.dataset.id;if(S.done[id])return;if(!speaks(id,S.D)){say('Opens '+PG[id]);render();return}const r=b.getBoundingClientRect();S.open=id;S.hs=0;S.msg='';live.textContent=NM[id]+' opened';render(r)}});
document.addEventListener('keydown',e=>{const w=e.target.closest&&e.target.closest('.w1[tabindex]');if(e.key=='Escape'){if(S.open)ACT.close();else if(S.asking)S.asking=0;else if(S.sel)S.sel=null;else return;render();return}
 if(!w||e.target!=w)return;if(e.key=='Enter'||e.key==' '){e.preventDefault();w.click()}else if(S.mode=='arr'&&/Arrow/.test(e.key)){e.preventDefault();S.sel=w.dataset.id;move(S.sel,/Left|Up/.test(e.key)?-1:1)}else if(S.mode=='arr'&&/Delete|Backspace/.test(e.key)){e.preventDefault();const id=w.dataset.id;change(()=>{S.draft=S.draft.filter(x=>x.id!=id);S.sel=null});render()}});
document.querySelector('.try').addEventListener('change',e=>{const n=e.target.name,v=e.target.value;stop();S.open=null;S.msg='';S.done={};if(n=='day')S.D=v;if(n=='dev')S.dev=v;if(n=='farm'){S.farm=v=='small'?'small':'full';S.alarm=v=='alarm'?1:0}if(S.farm=='small'){S.D='A';document.querySelector('[name=day]').value='A'}S.view='today';render()});
addEventListener('resize',()=>{if(real)PW=innerWidth-24;render()});document.fonts.ready.then(()=>render());render();
