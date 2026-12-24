/* ---------- stem size: one wheel ---------- */
const KEY=()=>`walk-mm|${screen.width}x${screen.height}@${devicePixelRatio}`;let mmMem=null;
/** Pixels in one real millimeter on this phone, or null until he has laid a card on it. A changed screen or zoom asks again. */
const MMPX=()=>{try{const v=parseFloat(localStorage.getItem(KEY()));if(v>3&&v<12)return v}catch(_){}return mmMem};
const keepMM=v=>{mmMem=v;try{localStorage.setItem(KEY(),v.toFixed(3))}catch(_){}};
const CARD=53.98,CARDH=85.6,LO=6,HI=16,SZ=@@SIZES@@,two=n=>String(n).padStart(2,'0');let trial=null;
const buzz=n=>{if(navigator.vibrate)navigator.vibrate(n)},midOf=()=>[...S.mm].sort((a,b)=>a-b)[1];
/** One stem at its true width, its middle at x, its leaf joint under the top. lit 0..1: from pale and soft to sharp. */
function drawStem(g,mm,x,top,px,lit,flip){const n=clamp(Math.round(mm),LO,HI),[w,cx]=SZ.stem[n],q=mm*px/w,W=SZ.size[0]*q,H=SZ.size[1]*q,a=pic['w'+two(n)],b=pic['s'+two(n)];g.save();g.translate(x,top);if(flip)g.scale(-1,1);if(lit<.995&&b.naturalWidth)g.drawImage(b,-cx*q,0,W,H);if(lit>.005&&a.naturalWidth){g.globalAlpha=lit;g.drawImage(a,-cx*q,0,W,H)}g.restore();return H}
function sheet(c,h){const W=c.clientWidth,d=DPR();if(c.width!==Math.round(W*d)||c.height!==Math.round(h*d)){c.width=Math.round(W*d);c.height=Math.round(h*d);c.style.height=h+'px'}const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,W,h);g.imageSmoothingQuality='high';return[g,W]}
const ready=(k,f)=>k.forEach(n=>{const i=pic[n];if(!i.complete||!i.naturalWidth)i.addEventListener('load',f,{once:true})});
const DOTS=()=>`<div class="dt" aria-hidden="true">${[0,1,2].map(j=>`<i class="${S.mm[j]?'ok':''} ${j===S.pl?'at':''}"></i>`).join('')}</div>`;
/** The wheel. The finger moves it exactly; let go and it coasts to one size in a single movement. A press on a stem brings that stem to the middle. */
function wheel(){let i=S.pl,had=S.mm[i]||0,from=had||S.mm[i-1]||11,v=from,x=clamp(Math.round(from),LO,HI),on=!!had,run=0,vel=0,D=null,last=Math.round(x),gap=132,px=6.04,up_=0,flung=false,seq=0;
  function key(){return on?(i<2?'Next plant':'Done'):i&&S.mm[i-1]?`Same, ${S.mm[i-1]} mm`:'Skip the stems'}
  const show=plain({stage:0,q:'',photo:'<div class="cal wl"><i class="lt"></i><canvas></canvas></div>',head:()=>[on||S.mm[i-1]?'*':'Slide to your stem',on||S.mm[i-1]?WORDS[wordOf(v)]+'.':'Got calipers? Press here.',key()],lay:()=>{if(up_){fitW();paint()}}});
  const sh=$('.sh'),ph=$('.ph');sh.insertAdjacentHTML('afterbegin',DOTS());sh.insertAdjacentHTML('beforeend','<button class="ty" aria-label="Type or say the size"></button><input class="tn" inputmode="decimal" autocomplete="off" aria-label="Millimeters">');ph.setAttribute('role','slider');ph.tabIndex=0;ph.setAttribute('aria-label','Stem size');ph.setAttribute('aria-valuemin',LO);ph.setAttribute('aria-valuemax',HI);
  const q=()=>{$('.tx small').textContent=`Plant ${i+1} of 3, 6 in. below the tip`;fit()};
  function fitW(){px=MMPX()||6.04;const W=ph.clientWidth;gap=Math.max(20.5*px,W*.335)}
  /* the numbers ride with their stems; at rest there is one */
  function num(){const r=$('.rl');if(!(on||S.mm[i-1])){if(r.dataset.t!=='ask'){r.dataset.t='ask';r.innerHTML='<b class="md">Slide to your stem</b>'}return}
    if(r.dataset.t!=='mm'){r.dataset.t='mm';r.innerHTML='<b class="dg"></b><b class="dg"></b><b class="un">mm</b>'}const f=Math.floor(x+1e-6),[a,b,u]=r.children,L=[a,b].map((e,k)=>{const n=f+k,t=n<LO||n>HI?'':String(!D&&Math.abs(v-n)<.5?v:n);if(e.textContent!==t)e.textContent=t;return[e,n-x,e.offsetWidth]}),wd=L[1][2]?L[0][2]*(1-(x-f))+L[1][2]*(x-f):L[0][2],um=u.offsetWidth,q=wd+um+9,ed=(r.clientWidth-q)/2+wd;u.style.transform=`translate3d(${ed+9}px,0,0)`;
    for(const[e,d,w]of L){const near=Math.abs(d)<=.5;e.style.transform=`translate3d(${ed-w+d*30}px,0,0)`;e.style.opacity=near?1-Math.abs(d)*1.1:0}}
  function paint(){const c=$('.wl canvas');if(!c||ph.closest('.was'))return;const h=sh.offsetTop+46,[g,W]=sheet(c,h),top=Math.min(0,h-4.4*25.4*px);
    const N=[];for(let n=Math.max(LO,Math.floor(x-W/2/gap-1));n<=Math.min(HI,Math.ceil(x+W/2/gap+1));n++)N.push(n);N.sort((a,b)=>Math.abs(b-x)-Math.abs(a-x)).forEach(n=>{const l=clamp(1-Math.abs(n-x)*1.35,0,1);drawStem(g,n,W/2+(n-x)*gap,top,px,l*l*(3-2*l))});num()}
  function say(){const n=clamp(Math.round(x),LO,HI);if(n!==last){last=n;buzz(4)}const p=$('.tx p'),t=on||S.mm[i-1]?WORDS[wordOf(on&&!D&&!run?v:n)]+'.':'Got calipers? Press here.';if(p.textContent!==t)p.textContent=t;const k=$('[data-n]'),y=key();if(k.textContent!==y)k.textContent=y;k.classList.toggle('w',!on&&!S.mm[i-1]);k.classList.toggle('sf',!on&&!S.mm[i-1]);ph.setAttribute('aria-valuenow',n);ph.setAttribute('aria-valuetext',on?v+' millimeters':'Not chosen')}
  /** One continuous movement from wherever it is, at the speed it has, to a size. No overshoot, no step at the end. */
  function coast(to,v0,done){const k=run=++seq,A=x-to;if(calm||Math.abs(A)<.0005&&!v0){x=to;run=0;paint();say();done&&done();return}const r=-v0/A,w=r>0?clamp(r,7.2,15):11,B=v0+w*A,s=performance.now();(function step(t){if(run!==k||!ph.isConnected)return;const q=Math.max(0,(t-s)/1000),e=Math.exp(-w*q);x=to+(A+B*q)*e;vel=(B-w*(A+B*q))*e;if(Math.abs(x-to)<.0012&&Math.abs(vel)<.02){x=to;vel=0;run=0;paint();say();done&&done();return}paint();say();requestAnimationFrame(step)})(s)}
  const pick=(n,v0=0)=>{on=true;flung=!!v0;v=n;coast(clamp(Math.round(n),LO,HI),v0,()=>{})};
  ph.addEventListener('pointerdown',e=>{if(e.button||D||e.target.closest('button'))return;const mov=run>0&&flung&&Math.abs(vel)>1;run=0;vel=0;D={id:e.pointerId,x:e.clientX,x0:x,far:false,mov,s:[[e.timeStamp,e.clientX]]};ph.setPointerCapture(e.pointerId);$('.tn').blur()});
  let due=0;const soon=()=>{if(due)return;due=1;requestAnimationFrame(()=>{due=0;if(ph.isConnected){paint();say()}})};
  ph.addEventListener('pointermove',e=>{if(!D||e.pointerId!==D.id)return;const dx=e.clientX-D.x;if(!D.far){if(Math.abs(dx)<6)return;D.far=true;D.x+=Math.sign(dx)*6;on=true}D.s.push([e.timeStamp,e.clientX]);while(D.s.length>2&&e.timeStamp-D.s[0][0]>90)D.s.shift();
    let w=D.x0-(e.clientX-D.x)/gap;const give=o=>.55*o/(1+.55*o);if(w<LO)w=LO-give(LO-w);if(w>HI)w=HI+give(w-HI);x=w;v=clamp(Math.round(x),LO,HI);soon()});
  const up=e=>{if(!D||e.pointerId!==D.id)return;const d=D;D=null;if(!d.far){if(e.type==='pointerup'&&!d.mov){const r=ph.getBoundingClientRect(),n=clamp(Math.round(x+(e.clientX-r.left-r.width/2)/gap),LO,HI);buzz(6);pick(n)}else pick(clamp(Math.round(x),LO,HI));return}
    const a=d.s[0],b=d.s[d.s.length-1],dt=b[0]-a[0];let s=dt>8&&e.timeStamp-b[0]<70?-(b[1]-a[1])/dt*1000/gap:0;s=clamp(s,-34,34);if(x<LO||x>HI)s=0;pick(clamp(Math.round(x+s*.24),LO,HI),s)};
  ph.addEventListener('pointerup',up);ph.addEventListener('pointercancel',up);ph.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
  ph.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d){e.preventDefault();pick(clamp(Math.round(v)+(on?d:0),LO,HI))}};
  /* calipers: press the number, type or say it */
  const f=$('.tn');$('.ty').onclick=()=>{f.value='';sh.classList.add('typ');f.focus();$('.tx p').textContent=Ear?'Type it, or say it.':'Type it.';hear()};
  const got=n=>{if(n>=4&&n<=20){on=true;v=Math.round(n*10)/10;coast(clamp(Math.round(v),LO,HI),0);buzz(10)}};
  f.onblur=()=>{sh.classList.remove('typ');const n=parseFloat(f.value);f.value='';hush();got(n);say();num()};f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
  function hear(){if(!Ear)return;hush();const r=new Ear();ear=r;r.lang='en-US';r.onresult=e=>{const n=sizes([...e.results].map(z=>z[0].transcript).join(' '))[0];if(n){f.value=n;f.blur()}};r.onerror=r.onend=()=>{if(ear===r)ear=null};try{r.start()}catch(_){}}
  $('[data-n]').onclick=()=>{if(performance.now()-t0<300)return;if(!on&&!S.mm[i-1]){S.mm=[0,0,0];S.pl=0;return next()}S.mm[i]=on?v:S.mm[i-1];buzz(10);if(i<2){S.pl=++i;had=S.mm[i]||0;on=!!had;v=had||S.mm[i-1];t0=performance.now();$('.dt').outerHTML=DOTS();const s=$('.tx small');q();if(!calm)s.animate([{transform:'translateX(28px)',opacity:0},{transform:'none',opacity:1}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});coast(clamp(Math.round(v),LO,HI),0);say();num()}else to('stem')};
  up_=1;q();fitW();ready([...Array(HI-LO+1)].flatMap((_,k)=>['w'+two(k+LO),'s'+two(k+LO)]),()=>soon());
  if(!had&&!S.mm[i-1]&&way&&!calm){x-=1.6;paint();setTimeout(()=>{if(!D&&!on&&ph.isConnected)coast(clamp(Math.round(from),LO,HI),0)},430)}else paint();say();
  WH={at(q){run=0;D={};on=true;x=q;v=Math.round(q);paint();say()},get x(){return x},get v(){return v},get gap(){return gap},get px(){return px},got}}
let WH=null;
/** The three together, each over its own box. The middle one is the reading. Press a box to do that plant again. */
function stem(){if(!S.mm.every(Boolean))S.mm=S.mm.map((v,j)=>v||[13,11,12][j]);const m=midOf(),k=S.mm.indexOf(m),z=Math.sign((S.look.full??3)-2),w=m<8?-1:m>12?1:0,W=WORDS[wordOf(m)];
  plain({stage:0,q:'The middle of the three',photo:`<div class="cal wl"><canvas></canvas></div><div class="slots ab">${S.mm.map((v,j)=>`<button data-p="${j}" class="${j===k?'mid':''}"><small>Plant ${j+1}</small><b>${v}</b></button>`).join('')}</div>`,head:()=>[`${m} mm`,!w?`${W}. No change from the stems.`:w===z||!z?w>0?`${W}. Counts toward more fruit.`:`${W}. Counts toward more leaf.`:`${W}, but the plants looked ${WORDS[S.look.full].toLowerCase()}.`,'Next'],lay:t=>{$('.slots').style.bottom=$('.pg').clientHeight-t+18+'px';re()}});
  function re(){const c=$('.wl canvas');if(!c||c.closest('.was'))return;const t=$('.sh').offsetTop-18-46,[g,w]=sheet(c,t+20),px=MMPX()||6.04;S.mm.forEach((v,j)=>drawStem(g,v,14+(w-28)*(j+.5)/3,Math.min(0,t+20-4.4*25.4*px),px,j===k?1:0,S.mm.indexOf(v)<j))}
  ready(S.mm.flatMap(v=>['w'+two(clamp(Math.round(v),LO,HI)),'s'+two(clamp(Math.round(v),LO,HI))]),re);re();
  $$('[data-p]').forEach(b=>b.onclick=()=>{S.pl=+b.dataset.p;to('wheel','bwd')})}
/** Once on each phone: a bank card gives the true size of a millimeter. Pull the green edge to the card, or press beside it. */
function card(){trial=trial||MMPX()||6.04;const L=8;plain({stage:0,q:'Once on this phone',photo:'<div class="cal cl"><div class="cd"><i class="chip"></i><i class="st"></i><i class="st"></i><b class="ed"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span></b></div></div>',head:()=>['Lay a bank card here','Pull the green edge to meet it.','It fits'],left:'<button class="k w" data-no>Skip</button>',lay:()=>re()});
  function re(){const e=$('.cd');if(!e)return;const t=$('.sh').offsetTop-22;$('.cal').style.height=t+'px';e.style.left=L+'px';e.style.width=trial*CARD+'px';e.style.height=trial*CARDH+'px';e.style.top=t-14-trial*CARDH+'px';$('.ed span').style.right=-Math.min(27,$('.cal').clientWidth-L-trial*CARD-4)+'px'}
  const mx=()=>(innerWidth>430?430:innerWidth)-L-20,set=w=>{trial=clamp(w,170,mx())/CARD;re()},c=$('.cal');let D=null;
  c.onpointerdown=e=>{D={x:e.clientX,w:trial*CARD,far:0};c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!D)return;if(Math.abs(e.clientX-D.x)>4)D.far=1;if(D.far)set(D.w+e.clientX-D.x)};c.onpointerup=c.onpointercancel=e=>{if(D&&!D.far){const r=$('.ed').getBoundingClientRect(),d=e.clientX-r.left;set(trial*CARD+Math.sign(d)*(Math.abs(d)>70?4:.5));buzz(4)}D=null};
  $('.ed').tabIndex=0;$('.ed').onkeydown=e=>{const d={ArrowRight:.5,ArrowLeft:-.5}[e.key];if(d)set(trial*CARD+d)};
  $('[data-no]').onclick=()=>{S.nocard=1;to('wheel')};$('[data-n]').onclick=()=>{keepMM(trial);to('wheel')};re()}
