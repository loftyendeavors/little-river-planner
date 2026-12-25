// Which bed? "Where did I see it?" The Map's garden, opened. Press a bed: it opens where it stands and shows North, Middle and South. A press on a place is a second, free choice; the same press again takes it back. With no place the find is saved for the bed alone, never for its middle.
// Look: the Map's painter (LOOK, drawLand) and its stuff for a bed (LOOK.css, the lights and shadows of .fb): number at the north end, picture at the south. All planted beds wear one of its greens here, so the open bed and the finds are what is seen. The answer and its key stand under the open bed and go with it. Movement: the Map's own spring (Sp) from its core.js. Beds, crops, varieties: his plan on July 5, 2027. The finds are examples.
// python3 shoot.py new builds "Which bed - press it.html" and takes laptop.png, phone.png (bed 8, south) and phone-2.png (bed 8, no place yet) from it
const D=185,G=1,PEST='Thrips',DPR=Math.min(3,Math.max(2,devicePixelRatio||1)),GO='linear-gradient(#24774a,#1c6340)',OPENS=.40; // OPENS: how long a bed takes to open
const NEAR={'Cucumbers':'Cukes','Bush beans':'Beans'},MANY={Shallot:'Shallots','Snap pea':'Snap peas',Cucumber:'Cucumbers','Bush bean':'Bush beans',Onion:'Onions',Pepper:'Peppers'},many=c=>MANY[c]||c; // short names on the phone: Harvest's
// here a bed's green says one thing: it is planted. The open bed comes forward one green deeper; open ground lies back near the soil
const PALE=LOOK.tone(.45),PALE0={a:LOOK.mix(LOOK.OPEN.a,LOOK.C.mid,.62),b:LOOK.mix(LOOK.OPEN.b,LOOK.C.mid,.62)};
const BEDS=specOf(G,{S:1,D}).beds.map(b=>{const p=b.parts[0],open=b.st=='open';return{n:b.n,crop:p?many(/Shallot/.test(p.p.v)?'Shallot':LOOK.nmOf(p.c)):open?'Open':'Resting',v:p?LOOK.vOf(p):'',ph:p&&p.ph,none:!p,q:p?PALE:PALE0,on:p?LOOK.tone(1):LOOK.OPEN}}),N=BEDS.length;
const RUNS=[];BEDS.forEach((b,i)=>{const r=RUNS[RUNS.length-1];r&&r.c==b.crop?r.z=i:RUNS.push({c:b.crop,a:i,z:i,none:b.none})});
const PLACES=['North','Middle','South'],GOT=()=>[{i:4,j:0,t:'Thrips'},{i:8,j:2,t:'Aphids'}],REAL=!FILM&&innerWidth<700;
const seg=(o,a,z)=>sm((o-a)/(z-a)),put=(e,k,v)=>{const c=e._c||(e._c={});if(c[k]!==v){c[k]=v;e.style[k]=v}};
const cv=(W,H)=>{const c=document.createElement('canvas');c.width=W*DPR;c.height=H*DPR;c.style.cssText=`width:${W}px;height:${H}px`;const g=c.getContext('2d');g.scale(DPR,DPR);return[c,g]};
// the Map's ground, under the shade it lays there when a garden is open (its .veil)
const ground=(g,W,H,S,ox,oy)=>{g.save();g.scale(S,S);g.translate(-ox,-oy);drawLand(g,'deep',S);g.restore();g.globalAlpha=.86;g.fillStyle='#0b3a22';g.fillRect(0,0,W,H);g.globalAlpha=1};

// one garden with its open bed. K: W, y, h (a bed's top and length), w (a bed), wo (the open bed), g (between), x0 (the first bed's left), roll: the row slides, near (short crop names), up (the crops' line over the beds), strip
const garden=(box,K,told)=>{
 const S={at:7,pl:null,F:GOT(),cam:0},grow=K.wo-K.w,step=K.w+K.g,H=K.h,e=Math.round(K.w*.078*2)/2,d=K.w-2*e,m=7,gp=4,
  // the open bed: its number, three places of one size, its picture. Everything keeps the same edge
  dO=K.wo-28,p0=K.w/2+22,p1=H-14-dO-m-1,ph=(p1-p0-2*gp)/3,top=j=>p0+j*(ph+gp),mid=j=>top(j)+ph/2,
  nc=K.w/2,pc=H-K.w/2,po=H-K.wo/2,ft=H-e-d; // middle of the number; middle of the picture, closed and open; top of the closed picture
 const total=N*K.w+grow+(N-1)*K.g,rest=i=>K.roll?cl(K.W/2-i*step-K.wo/2,K.W-K.x0-total,K.x0):K.x0,name=c=>K.near&&NEAR[c]||c;
 const el=frag(`<div class="gdn">${RUNS.map(r=>`<p class="run${r.none?' op':''}" style="top:${K.y-K.up}px"><i></i><b>${name(r.c)}</b><i></i></p>`).join('')}${BEDS.map(b=>`<div class="bd${b.none?' no0':''}" style="top:${K.y}px;height:${H}px;background:${LOOK.css(b.q)}"><i class="front" style="background:${LOOK.css(b.on)}"></i>
  ${PLACES.map((s,j)=>`<div class="pt" style="left:${m}px;right:${m}px;top:${r3(top(j))}px;height:${r3(ph)}px"><u></u><b>${s}</b><b class="wt">${s}</b></div>`).join('')}
  ${b.ph?`<span class="pic" style="width:${d}px;height:${d}px;margin-left:${-d/2}px;top:${pc-d/2}px"><img src="${PHO[b.ph]}" draggable="false"></span>`:''}<span class="no" style="top:${nc-12}px"><b>${b.n}</b></span></div>`).join('')}</div>`);box.append(el);
 const B=$$('.bd',el).map((x,i)=>({x,im:$('.pic',x),p:$$('.pt',x).map(p=>({p,u:$('u',p),d:$('b',p),l:$('.wt',p)})),n:$('.no',x),fr:$('.front',x),m:[]})),R=$$('.run',el).map((x,i)=>({x,b:$('b',x),l:$$('i',x),r:RUNS[i],w:LOOK.tw(name(RUNS[i].c),16,640)}));
 const ST=K.strip,sb=ST&&$('.win',ST.el),sp=ST&&$$('u',ST.el);
 // what is found stays on its bed, in a word, where it was seen; in the open bed it stands under the name of its place. Found on the bed, no place said: the bed's number carries it
 const mark=f=>{const q=frag(`<div class="mk${f.j==null?' all':''}">${f.j==null?`<i>${BEDS[f.i].n}</i>`:''}<b>${f.t}</b></div>`);B[f.i].x.append(q);const o={f,m:q,b:$('b',q)};B[f.i].m.push(o);f._m=o;return o};
 // the middle of the k-th of n words at one place, closed and open; and how far the place's own name steps up
 const zc=(j,k,n)=>j==null?nc:j==0?nc+36+26*k:j==1?H/2+26*(k-(n-1)/2):ft-24-26*(n-1-k),zo=(j,k,n)=>j==null?nc:mid(j)-13*n+27+26*k;
 S.F.forEach(mark);
 const P={},Q={};BEDS.forEach((b,i)=>{P['o'+i]=i==S.at?1:0;[0,1,2].forEach(j=>Q[i+'_'+j]=0)});P.xcam=rest(S.at);
 let O=P,F=Q;const draw=()=>{const cam=O.xcam;let X=cam;const L=[],Z=[];
  B.forEach((b,i)=>{const o=O['o'+i],W=K.w+grow*o,x=X;L.push(x);Z.push(x+W);X+=W+K.g;put(b.x,'transform',`translate3d(${r3(x)}px,0,0)`);const off=x>K.W+14||x+W<-14;put(b.x,'visibility',off?'hidden':'visible');if(off)return;
   put(b.x,'width',r3(W)+'px');put(b.fr,'opacity',r3(cl(o)));b.im&&put(b.im,'transform',`translateY(${r3((po-pc)*o)}px) scale(${r5(1+(dO/d-1)*o)})`);
   const a=seg(o,.22,.80);b.p.forEach((p,j)=>{const f=F[i+'_'+j],hit=b.m.filter(q=>q.f.j===j).length,wh=seg(f,.25,.65),dy=`translateY(${-13*hit}px)`;put(p.p,'opacity',r3(a));put(p.u,'opacity',r3(f));put(p.d,'transform',dy);put(p.l,'transform',dy);put(p.d,'opacity',r3(1-wh));put(p.l,'opacity',r3(wh))});
   b.m.forEach(q=>{const j=q.f.j,L=b.m.filter(v=>v.f.j===j),k=L.indexOf(q),c=zc(j,k,L.length);put(q.m,'transform',`translateY(${r3(c+(zo(j,k,L.length)-c)*o)}px)`);j==null&&put(q.b,'opacity',r3(1-seg(o,.02,.35)))})});
  // the crop over its beds, in the middle of what is seen of them
  R.forEach(r=>{const a=Math.max(10,L[r.r.a]),z=Math.min(K.W-10,Z[r.r.z]),w=z-a,o=cl(1-(r.w-(w+K.g-4))/8);put(r.x,'opacity',r3(w>0?o:0));if(w<=0||!o)return;const c=(a+z)/2,l=(w-r.w)/2-12;put(r.b,'transform',`translateX(${r3(c-r.w/2)}px)`);[[a+3],[z-3-Math.max(0,l)]].forEach(([x],k)=>{put(r.l[k],'transform',`translateX(${r3(x)}px) scaleX(${r5(Math.max(0,l)/100)})`);put(r.l[k],'opacity',r3(r.r.a==r.r.z?0:cl((l-9)/8)))})});
  // the small garden: bright are the beds seen below, green is the open one
  if(K.seam){let n=0,q=0;for(let i=0;i<N;i++){n+=O['o'+i];q+=(L[i]+Z[i])/2*O['o'+i]}K.seam(q/(n||1))}
  if(ST){let n=0,q=0;for(let i=0;i<N;i++){n+=O['o'+i];q+=i*O['o'+i];put(sp[i],'opacity',r3(sm((Math.min(K.W,Z[i])-Math.max(0,L[i]))/(Z[i]-L[i])*1.6-.5)))}const x=q/(n||1)*ST.p;put(sb,'transform',`translateX(${r3(x)}px)`);put(sb.firstElementChild,'transform',`translateX(${r3(-x)}px)`)}};
 const A=new Sp(P,[v=>{O=v;draw()}]),C=new Sp(Q,[v=>{F=v;draw()}]);
 const tell=ms=>{drop(S.t);S.t=later(ms,()=>told(S))};
 const light=o=>{const q={};BEDS.forEach((b,k)=>[0,1,2].forEach(n=>q[k+'_'+n]=k==S.at&&n===S.pl?1:0));C.go(q,o)};
 // another bed: it opens, nothing in it is chosen yet. The open bed: the place, or take the place back
 const pick=(i,j=null)=>{S.added=null;if(i!=S.at){const to={xcam:rest(i)};BEDS.forEach((b,k)=>to['o'+k]=k==i?1:0);S.at=i;S.pl=null;A.go(to,{d:OPENS});light({d:.2});tell(90);return}
  if(j!=null)S.pl=S.pl===j?null:j;if(K.roll&&Math.abs(A.v.xcam-rest(i))>.5)A.go({xcam:rest(i)},{d:OPENS});light({d:.2});tell(40)};
 const at=(cx,cy)=>{const r=el.parentElement.getBoundingClientRect(),z=r.width/el.parentElement.offsetWidth;return[(cx-r.left)/z,(cy-r.top)/z]},bedAt=x=>{let X=O.xcam-K.g/2;for(let i=0;i<N;i++){const W=K.w+grow*O['o'+i]+K.g;if(x<X+W)return i;X+=W}return N-1},third=y=>cl(Math.floor((y-K.y-p0+gp/2)/(ph+gp)),0,2);
 // the row: a press opens a bed, a press on a place takes it; on the phone a finger pulls the row along
 let h=null;const zone=box;zone.addEventListener('pointerdown',ev=>{if(ev.button||ev.target.closest('.k'))return;const[x,y]=at(ev.clientX,ev.clientY);if(ST&&y>ST.y-7&&y<ST.y+ST.h+7){h={s:1};zone.setPointerCapture(ev.pointerId);scrub(x);return}if(y<K.y-6||y>K.y+H+6||x<O.xcam-K.g||x>O.xcam+total+K.g)return;h={x,y,cam:O.xcam,t:[[ev.timeStamp,x]]};zone.setPointerCapture(ev.pointerId)});
 const scrub=x=>{const i=cl(Math.floor((x-ST.x)/ST.p),0,N-1);if(i!=S.at)pick(i)};
 zone.addEventListener('pointermove',ev=>{if(!h)return;const[x]=at(ev.clientX,ev.clientY);if(h.s)return scrub(x);if(!h.m&&Math.abs(x-h.x)<8||!K.roll)return;if(!h.m){h.m=1;h.x=x;h.cam=O.xcam}h.t.push([ev.timeStamp,x]);if(h.t.length>6)h.t.shift();let c=h.cam+x-h.x;const lo=K.W-K.x0-total,hi=K.x0;if(c>hi)c=hi+(c-hi)*.3;if(c<lo)c=lo+(c-lo)*.3;A.v.xcam=c;delete A.q.xcam;if(!A.run)A.show(A.v)});
 const end=ev=>{if(!h)return;const k=h;h=null;if(k.s)return;const[x,y]=at(ev.clientX,ev.clientY);if(!k.m){if(ev.type=='pointercancel')return;if(!K.roll&&Math.hypot(x-k.x,y-k.y)>12)return;pick(bedAt(k.x),third(k.y));return}const a=k.t[0],b=k.t[k.t.length-1],v=ev.timeStamp-b[0]>80||b[0]==a[0]?0:(b[1]-a[1])/(b[0]-a[0])*1000,far=O.xcam+v*.18;let X=K.x0,best=K.x0;for(let i=0;i<N;i++){if(Math.abs(X-far)<Math.abs(best-far))best=X;X-=step+(i==S.at?grow:0)}A.go({xcam:cl(best,K.W-K.x0-total,K.x0)},{vel:{xcam:v},d:.5})};
 zone.addEventListener('pointerup',end);zone.addEventListener('pointercancel',end);
 const add=()=>{const f={i:S.at,j:S.pl,t:PEST},was=S.F.find(q=>q.i==f.i&&q.j===f.j);if(was)drops(was);S.F.push(f);const q=mark(f);S.added={f,was};draw();enter(q.m.firstElementChild,{},{d:.3});told(S)},drops=f=>{S.F=S.F.filter(q=>q!=f);const o=f._m;B[f.i].m=B[f.i].m.filter(q=>q!=o);o.m.remove()};
 const undo=()=>{const a=S.added;if(!a)return;drops(a.f);if(a.was){S.F.push(a.was);mark(a.was)}S.added=null;draw();told(S)},on=()=>{S.added=null;S.pl=null;light({d:.3});told(S)};
 return{S,pick,add,undo,on,el}};

const words=S=>{const b=BEDS[S.at],p=S.added?S.added.f.j:S.pl,where=`bed ${b.n}${p==null?'':', '+PLACES[p].toLowerCase()}`;return S.added?[`${PEST} added`,where[0].toUpperCase()+where.slice(1)]:[`${PEST}, ${where}`,b.none?b.crop+' bed':[b.crop,b.v].filter(Boolean).join(', ')]};
// words that change: the old ones are gone before the new ones are there. The place alone changes: the words before it stand still
const turn=(el,h)=>{if(el._h===h)return;const first=el._h===undefined;el._h=h;const old=$$(':scope>.sy:not(.old)',el)[0],n=frag(`<span class="sy">${h}</span>`);if(old){old.classList.add('old');leave(old,{},{d:.14})}el.append(n);if(!first)enter(n,{},{d:.26,w:70})};
const ANS='<b><em></em><em></em></b><small></small>',answer=(A,S)=>{const[a,b]=words(S),k=a.split(', ');const[x,y]=$$('b>em',A);turn(x,k.slice(0,2).join(', '));turn(y,k[2]?', '+k[2]:'');turn($('small',A),b)};
const THR=`<img class="thr" src="${PHO.thrips}" draggable="false">`,key=(a,c,t)=>`<button class="k ${c}" data-a="${a}">${t}</button>`;
const act=(el,g)=>el.addEventListener('click',ev=>{const k=ev.target.closest('[data-a]');if(k&&!k.closest('.old')&&g[k.dataset.a])g[k.dataset.a]()});
const phone=(host,W,H,real)=>{const cs=getComputedStyle(document.documentElement),sa=k=>parseFloat(cs.getPropertyValue(k))||0,T=real?Math.max(10,sa('--st')+4):48,pb=real?Math.max(16,sa('--sb')):28,low=real&&H<760,sh=(low?124:138)+pb,nx=48,by=H-sh-nx-(low?4:10),ys=T+(low?58:64),y=ys+(low?70:78),h=by-y-(low?2:6);
 const p=(W-32)/N,b=20,e=frag(`<div class="fo${low?' low':''}" style="width:${W}px;height:${H}px"><div class="tm"><span>9:20</span><i></i></div><div class="tp" style="top:${T}px"><span class="k sq">${ic('l',22)}</span><div class="ttl"><b>Where are the thrips?</b><small>Front Field North</small></div>${THR}</div>
 <div class="str" style="top:${ys}px;left:16px;width:${W-32}px">${BEDS.map((q,i)=>`<div style="left:${r3(i*p+(p-b)/2)}px">${q.n}<u style="background:${LOOK.css(q.q)}">${q.n}</u></div>`).join('')}<div class="win" style="left:${r3((p-b)/2)}px"><p>${BEDS.map((q,i)=>`<b style="left:${r3(i*p)}px">${q.n}</b>`).join('')}</p></div></div>
 <div class="nx" style="top:${by}px"><span class="k">${ic('map',20)}All gardens</span><span class="k">Front Field South${ic('r',20)}</span></div><div class="sh" style="height:${sh}px"><p class="ans">${ANS}</p><div class="ks"></div></div></div>`);host.append(e);
 const[c,g]=cv(W,H);ground(g,W,H,1.6,380,-60);LOOK.sheet(g,[-20,y,W+40,h],{k:1,r:0});e.prepend(c);
 const w=Math.round((W-26-52)/5*2)/2,A=$('.ans',e),Q=$('.ks',e),told=S=>{answer(A,S);turn(Q,S.added?key('undo','w','Undo')+key('on','g','Walk on'):`<span class="k sq w">${ic('mic',24)}</span>${key('add','g','Add thrips')}`)};
 const G=garden(e,{W,y:y+12,h:h-24,w,wo:w+26,g:9,x0:9,roll:1,near:1,up:39,strip:{el:$('.str',e),p,b,x:16,y:ys,h:36,w:W-32}},told);act(e,G);told(G.S);return G};
const laptop=host=>{const W=1683,H=750,w=76,gp=31,wo=108,tot=14*(w+gp)+wo+52,x0=Math.round((W-tot)/2),y=124,h=534,e=frag(`<div class="lp"><div id="lap"><div class="bar"><span class="fm">Little River<small>2027</small></span>${['Today','Plan','Nursery','Houses &amp; Fields','Harvest','Crops'].map(t=>`<a${/Houses/.test(t)?' class="on"':''}>${t}</a>`).join('')}<span class="g1"></span><a>${PI.ico('find',20)}Find</a><a>Loose ends <span class="nb">3</span></a><a>${PI.ico('undo',20)}Undo</a><a class="sc">${PI.crest(28)}Scout ${PI.ico('mic',20,'#1f6b41')}</a></div>
 <div class="map"><div class="tp"><span class="k sq">${ic('l',22)}</span>${THR}<div class="ttl"><b>Where are the thrips?</b><small>Front Field North</small></div><span class="g1"></span><span class="k d">${ic('map',20)}All gardens</span><span class="k d">Front Field South${ic('r',20)}</span></div>
 <div class="ft"><p class="ans">${ANS}</p><div class="ks"></div></div></div></div></div>`);host.append(e);
 const M=$('.map',e),[c,g]=cv(W,H);ground(g,W,H,W/1010,0,-20);LOOK.sheet(g,[x0,y,tot,h],{k:1,r:16,lift:1});M.prepend(c);
 const A=$('.ans',e),Q=$('.ks',e),ft=$('.ft',e),told=S=>{answer(A,S);turn(Q,S.added?key('undo','d','Undo')+key('on','wh','Walk on'):key('add','wh','Add thrips'))};
 const G=garden(M,{W,y:y+20,h:h-40,w,wo,g:gp,x0:x0+26,up:50,seam:x=>put(ft,'transform',`translateX(${r3(cl(x,340,W-290))}px)`)},told);act(e,G);told(G.S);return G};
const page=()=>{const d=document.body;d.innerHTML='';if(REAL||innerWidth<700&&!FILM){d.className='one';window.PH=phone(d,innerWidth,innerHeight,true);return}d.className='both';const s=frag('<div class="duo"></div>');d.append(s);window.LA=laptop(s);window.PH=phone(s,390,844);const fit=()=>{const z=Math.min(1,(innerWidth-64)/(1707+390+40),(innerHeight-24)/850);s.style.transform=`scale(${z})`;s.style.left=Math.max(0,Math.floor((innerWidth-2137*z)/2))+'px';s.style.top=Math.max(0,Math.floor((innerHeight-844*z)/2))+'px'};fit();addEventListener('resize',fit)};
if(REAL){let w=innerWidth,h=innerHeight,t;addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(()=>{if(innerWidth!=w||Math.abs(innerHeight-h)>4){w=innerWidth;h=innerHeight;page()}},180)})}
