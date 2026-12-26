// The stem wheel. wheel(root, {big, W, H, pl, mm, x, done}) draws the page into root and makes it work; page.js takes its pictures from it, build.py makes the page to press.
// One number, x (the millimeter in the middle), moves every stem, figure and word. A second, p, 0 to 1, brings the three plants together at the end. Only transform and opacity change while it moves.
const LO=6,HI=16,PX=6.04,WORDS=['Spindly','Lean','Balanced','Lush','Bullish'],EDGE=[7.5,9.5,12.5,14.5]; // the walk's limits: under 8, 8 and 9, 10 to 12, 13 and 14, 15 up
const wordOf=v=>v<8?0:v<10?1:v<=12?2:v<15?3:4,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)},r3=n=>+n.toFixed(3);
const midOf=a=>[...a].sort((p,q)=>p-q)[1];
function wheel(root,o={}){
  const big=o.big,$=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)],calm=o.calm??matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S={pl:o.pl||0,mm:[...(o.mm||[0,0,0])],done:!!o.done,typing:false};let x=o.x||11,p=S.done?1:0,v=0,typed=0;
  const marks=`<div class="mks" role="img" aria-label="Part 1 of 5"><i class="on"></i><i></i><i></i><i></i><i></i></div>`,key=(i,c,l,t='')=>`<button class="k sq w ${c}" aria-label="${l}">${i=='scout'?crest(32):ico(i,20,'currentColor',2.2)}${t}</button>`;
  const stem=(n,c='')=>{const[w,cx]=SZ.stem[n],q=n*PX/w,st=`left:${r3(-cx*q)}px;width:${r3(SZ.size[0]*q)}px`;return`<div class="s ${c}" data-n="${n}"><img class="so" alt="" src="${PIC('s',n)}" style="${st}"><img class="sh" alt="" src="${PIC('w',n)}" style="${st}"></div>`};
  const N=[...Array(HI-LO+1)].map((_,k)=>k+LO);
  const wh=`<div class="wh" role="slider" tabindex="0" aria-label="Stem size" aria-valuemin="6" aria-valuemax="16">${N.map(n=>stem(n)).join('')}<div class="trio"></div><div class="fade"></div>${N.map(n=>`<div class="n" data-n="${n}"><b>${n}</b><small>mm</small></div>`).join('')}${WORDS.map(w=>`<div class="wd">${w}</div>`).join('')}</div>`;
  root.innerHTML=big?`<div class="lap wk" style="--W:${o.W||1707}px;--H:${o.H||842}px">${bar('Houses & Fields')}<div class="hd">${key('l','','Back')}<h1>House A</h1><span class="t20 mu" style="font-weight:400">Plants</span>${marks}<span class="g"></span>${key('x','','Close')}</div><div class="two"><div class="cd flat">${wh}</div><div class="cd side"><div class="ch"><h3>Stem size</h3><span class="lb"></span></div><div class="tr"></div><div class="rs"></div><div class="kr"></div></div></div></div>`
   :`<div class="ph wk" style="--W:${o.W||390}px;--H:${o.H||844}px;${o.still?"--T:54px":""}">${o.still?`<div class="clk"><span>7:05</span><i></i></div>`:""}${wh}<div class="top">${key('l','','Back')}<div class="ttl"><span><b>House A</b> Plants</span>${marks}</div>${key('scout','','Scout')}${key('x','','Close')}</div><div class="ftr"><p class="lb"></p><div class="gap"></div><div class="tr"></div><div class="kr"></div></div></div>`;
  const el=$('.wh'),SS=$$('.wh>.s').map(e=>({e,n:+e.dataset.n,sh:e.querySelector('.sh'),so:e.querySelector('.so')})),NN=$$('.n').map(e=>({e,n:+e.dataset.n,b:e.querySelector('b'),u:e.querySelector('small')})),WW=$$('.wd');let TR=[];
  // ---- where things stand ----
  let W,gap,cx,foot,top,ny,wy;
  const at=n=>big?cx+(n-11)*gap:cx+(n-x)*gap,cell=j=>16+(W-32)*(j+.5)/3;
  function size(){W=el.clientWidth;cx=W/2;const h=el.clientHeight;
    if(big){gap=(W-148)/10;foot=h-132;ny=h-112;wy=h-56}else{gap=Math.max(20.5*PX,W*.335);foot=$('.ftr').offsetTop-10;ny=foot+34;wy=ny+68}
    top=Math.max(big?-64:-52,foot-675);const f=$('.fade'),F=big?130:112;f.style.top=foot-F+'px';f.style.height=h-foot+F+'px';f.style.setProperty('--at',F+'px');fit()}
  function fit(){for(const k of NN){k.w=k.b.offsetWidth;k.uw=k.u.offsetWidth+8;k.u.style.left=80+k.w/2+8+'px'}}
  const lit=d=>smooth(1-Math.abs(d)*1.25);
  let shown=0;
  function paint(){
    for(const s of SS){const l=lit(s.n-x),X=at(s.n),off=X<-190||X>W+190,twin=p>0&&!big&&S.mm.includes(s.n)?0:1;s.e.style.transform=`translate3d(${r3(X)}px,${top}px,0)`;s.sh.style.opacity=r3(l);s.so.style.opacity=r3(1-l*l);s.e.style.zIndex=l>.5?2:1;s.e.style.opacity=big||!p?'':twin*r3(1-p);s.e.style.visibility=off?'hidden':'visible'}
    // the three plants come from where they stood on the wheel to stand over their own boxes
    TR.forEach(t=>{const l=lit(t.n-x)*(1-p)+(t.j===t.m?1:0)*p,X=at(t.n)*(1-p)+cell(t.j)*p;t.e.style.transform=`translate3d(${r3(X)}px,${top}px,0)`;t.sh.style.opacity=r3(l);t.so.style.opacity=r3(1-l*l);t.e.style.zIndex=l>.5?2:1});
    for(const k of NN){const d=k.n-x,l=lit(d),z=(big?.4167:.4688)+(big?.5833:.5312)*l,X=at(k.n)-l*k.uw/2;k.e.style.transform=`translate3d(${r3(X)}px,${ny}px,0) scale(${r3(z)})`;k.e.style.opacity=r3((.6+.4*l)*(big?1:1-p*(1-l)));k.u.style.opacity=r3(smooth((l-.45)/.55));k.e.style.visibility=X<-18||X>W+18?'hidden':'visible'}
    const n=clamp(Math.round(x),LO,HI),own=typed&&Math.abs(x-Math.round(clamp(typed,LO,HI)))<.5?wordOf(typed):-1;
    WW.forEach((e,i)=>{const a=i?smooth((x-EDGE[i-1])/.16):1,b=i<4?1-smooth((x-EDGE[i]+.16)/.16):1;e.style.opacity=own<0?r3(a*b):+(own===i);e.style.transform=`translate3d(${r3(big?at(clamp(x,LO,HI)):cx)}px,${wy}px,0)`});
    if(n!==shown){if(shown&&D&&navigator.vibrate)navigator.vibrate(4);shown=n;el.setAttribute('aria-valuenow',n)}
    el.setAttribute('aria-valuetext',`${typed||n} millimeters, ${WORDS[wordOf(typed||n)]}`)}
  // ---- the figures under it ----
  const now=()=>typed||clamp(Math.round(x),LO,HI);
  function tray(){const m=S.done?S.mm.indexOf(midOf(S.mm)):S.pl;if(!$('.tr>i')){$('.tr').innerHTML='<i></i>'+[0,1,2].map(j=>`<button data-p="${j}"></button>`).join('');$$('[data-p]').forEach(b=>b.onclick=()=>plant(+b.dataset.p))}
    $('.tr>i').style.transform=`translateX(${m*100}%)`;$$('[data-p]').forEach((b,j)=>{const f=S.mm[j]&&(S.done||j!==S.pl)?S.mm[j]:0;b.innerHTML=`Plant ${j+1}${f?`<b>${f}</b>`:''}`;b.classList.toggle('on',j===m);b.setAttribute('aria-pressed',j===m)});
    $('.lb').textContent=S.done?'The middle of the three':'6 in. below the tip'}
  function keys(){const k=$('.kr'),rest=S.mm.filter((q,j)=>j!==S.pl&&!q).length;
    k.innerHTML=S.typing?`<label class="fd on"><input inputmode="decimal" autocomplete="off" aria-label="Millimeters"><small>mm</small></label><button class="k go" data-k>Use it</button>`:S.done?`<button class="k go" data-k>Next</button>`:`<button class="k tk ${big?'':'w'}" data-t>${big?'Type a caliper reading':'Type it'}</button><button class="k go" data-k>${rest?'Next plant':'Done'}</button>`;
    const m=S.done?midOf(S.mm):0,r=$('.rs');if(r)r.innerHTML=m?[['Last Monday','12 mm'],['Counts toward',m<8?'More leaf':m>12?'More fruit':'No change']].map(([a,b])=>`<p><span>${a}</span><b>${b}</b></p>`).join(''):'',r.style.display=m?'':'none';
    const t=$('[data-t]'),i=$('.kr input');if(t)t.onclick=()=>{S.typing=true;keys();$('.kr input').focus()};
    if(i)i.onkeydown=e=>{if(e.key==='Enter')$('[data-k]').click();if(e.key==='Escape'){S.typing=false;keys()}};
    $('[data-k]').onclick=()=>{if(S.typing){const q=Math.round(parseFloat(i.value)*10)/10;S.typing=false;keys();if(q>=4&&q<=20)go(q,.42);return}if(!S.done)next()}}
  // a reading that isn't on the wheel, 11.4, stands under the nearest stem as it was typed
  function name(q){typed=Number.isInteger(q)&&q>=LO&&q<=HI?0:q;for(const k of NN){const t=typed&&k.n===clamp(Math.round(q),LO,HI)?String(q):String(k.n);if(k.b.textContent!==t)k.b.textContent=t}fit()}
  function go(q,T=.42){name(q);glide(clamp(Math.round(q),LO,HI),0,T)}
  function trio(){const m=S.mm.indexOf(midOf(S.mm)),c=q=>clamp(Math.round(q),LO,HI);$('.trio').innerHTML=S.done&&!big?S.mm.map(q=>stem(c(q))).join(''):'';TR=[...$('.trio').children].map((e,j)=>({e,j,m,n:c(S.mm[j]),sh:e.querySelector('.sh'),so:e.querySelector('.so')}))}
  function next(){S.mm[S.pl]=now();const q=[1,2].map(d=>(S.pl+d)%3).find(j=>!S.mm[j]);if(q!=null){S.pl=q;tray();keys();return}S.done=true;trio();paint();tray();keys();go(midOf(S.mm),.6)}
  function plant(j){if(S.done){S.done=false;S.pl=j;tray();keys();go(S.mm[j],.5);return}if(j===S.pl)return;S.mm[S.pl]=now();S.pl=j;tray();keys();if(S.mm[j])go(S.mm[j],.5)}
  // ---- how it moves ----
  // Let go: one spring that keeps the finger's speed and never passes the size it lands on. The first frame already moves.
  let id=0,T0=0;function glide(to,v0=0,T=.42){const me=++id,P=S.done?1:0;if(calm){x=to;p=P;v=0;if(!p)trio();return paint()}
    const A=x-to,Q=p-P,toward=A?-v0/A:0,w=clamp(Math.max(6.6/T,toward),0,34);if(toward>w)v0=-w*A;const B=v0+w*A;T0=0;
    requestAnimationFrame(function step(t){if(id!==me)return;if(!T0)T0=t-1000/60;const s=(t-T0)/1000,e=Math.exp(-w*s);x=to+(A+B*s)*e;v=(B-w*(A+B*s))*e;p=P+Q*(1+w*s)*e;if(Math.abs(x-to)<.002&&Math.abs(v)<.02&&Math.abs(p-P)<.002){x=to;p=P;v=0;if(!p&&TR.length)trio();return paint()}paint();requestAnimationFrame(step)})}
  let D=null,due=0;
  el.onpointerdown=e=>{if(D||e.button)return;if(S.typing){S.typing=false;keys()}id++;D={id:e.pointerId,x:e.clientX,x0:x,far:0,mov:Math.abs(v)>1,s:[[e.timeStamp,e.clientX]]};v=0;el.setPointerCapture(e.pointerId)};
  el.onpointermove=e=>{if(!D||e.pointerId!==D.id)return;const d=e.clientX-D.x;if(!D.far){if(Math.abs(d)<5)return;D.far=1;D.x+=Math.sign(d)*5;if(typed)name(Math.round(x));if(S.done){S.done=false;S.pl=S.mm.indexOf(midOf(S.mm));p=0;trio();tray();keys()}}D.s.push([e.timeStamp,e.clientX]);while(D.s.length>2&&e.timeStamp-D.s[0][0]>80)D.s.shift();
    const q=D.x0+(e.clientX-D.x)/gap*(big?1:-1),g=u=>.5*u/(1+.7*u);x=q<LO?LO-g(LO-q):q>HI?HI+g(q-HI):q;if(!due){due=1;requestAnimationFrame(()=>{due=0;paint()})}};
  el.onpointerup=el.onpointercancel=e=>{if(!D||e.pointerId!==D.id)return;const d=D;D=null;
    if(!d.far){const X=e.clientX-el.getBoundingClientRect().left;if(S.done){const j=big?S.mm.indexOf(midOf(S.mm)):clamp(Math.floor((X-16)/(W-32)*3),0,2);return e.type==='pointerup'?plant(j):glide(Math.round(x))}
      if(e.type!=='pointerup'||d.mov)return glide(clamp(Math.round(x),LO,HI),0,.3);const n=clamp(Math.round(big?11+(X-cx)/gap:x+(X-cx)/gap),LO,HI);return typed&&n===Math.round(typed)?glide(n,0,.38):go(n,.38)}
    const a=d.s[0],b=d.s.at(-1),dt=b[0]-a[0];let q=dt>8&&e.timeStamp-b[0]<60?(b[1]-a[1])/dt*1000/gap*(big?1:-1):0;q=clamp(q,-30,30);if(x<LO||x>HI)q=0;const to=clamp(Math.round(x+q*.2),LO,HI);glide(to,q,clamp(.36+.05*Math.abs(to-x),.36,.62))};
  el.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d&&!S.done){e.preventDefault();go(clamp(Math.round(x)+d,LO,HI),.3)}};
  // the phone's keyboard lifts the figures and keys above it
  const vv=window.visualViewport,lift=()=>{const f=$('.ftr');if(f)f.style.transform=S.typing?`translateY(${-Math.max(0,innerHeight-vv.height-vv.offsetTop)}px)`:''};if(vv&&!big&&!o.still)vv.addEventListener('resize',lift);
  tray();keys();trio();size();paint();document.fonts.ready.then(()=>{size();paint()});
  return{S,at:q=>{id++;x=q;paint()},glide,go,size:()=>{size();paint()},get x(){return x},get p(){return p},get gap(){return gap},get typed(){return typed}}}
