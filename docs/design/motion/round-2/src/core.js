// Movement, round 2. One spring for everything: critically damped, so it never swings past; three in a row, so it starts softly as well as it ends.
// Where a thing is, how fast it goes and how that speed is changing are known at every moment. A new press carries on from there.
const LEN={press:.16,small:.38,page:.5,far:.7},U={2:6.638,3:8.406,4:10.045},FA=[1,1,2,6],BC=[[1],[1,1],[1,2,1],[1,3,3,1]];
const FILM=/film/.test(location.hash);let SLOW=1,RM=!FILM&&matchMedia('(prefers-reduced-motion: reduce)').matches;
let vt=0;const due=[],held=new Map(),ticks=new Set();const clock=()=>FILM?vt:performance.now();
const later=(ms,f)=>{const o={f};if(FILM){o.t=vt+ms;due.push(o)}else o.id=setTimeout(()=>{const g=o.f;o.f=null;g&&g()},ms*SLOW);return o},drop=o=>{if(o){o.f=null;clearTimeout(o.id)}};
window.step=ms=>{vt+=ms;for(;;){due.sort((a,b)=>a.t-b.t);const o=due[0];if(!o||o.t>vt+.01)break;due.shift();const f=o.f;o.f=null;f&&f()}
 document.getAnimations().forEach(a=>{if(!held.has(a)){a.pause();held.set(a,vt-ms)}const end=a.effect.getComputedTiming().endTime,at=vt-held.get(a);if(at>=end-.01){held.delete(a);a.finish()}else a.currentTime=at});ticks.forEach(s=>s.frame())};
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),sm=v=>{v=cl(v);return v*v*(3-2*v)},r3=v=>Math.round(v*1000)/1000||0,r5=v=>Math.round(v*1e5)/1e5||0,lerp=(a,b,t)=>a+(b-a)*t;
const tf=(x,y,s,r,sy)=>`translate(${r3(x)}px,${r3(y)}px)`+(r!=null?` rotate(${r3(r)}deg)`:'')+(s!=null?` scale(${r5(s)}${sy!=null?`,${r5(sy)}`:''})`:'');
const px=/^[xyabltrwh]$|^sx$/,eps=c=>px.test(c)?.03:.0006;
// one thing's way, frame by frame. While it can't be seen, two points are enough
const path=(F,f)=>{const n=F.length-1,K=F.map((v,i)=>{const s=f(v);s.offset=i/n;return s});return K.filter((s,i)=>!i||i==n||s.opacity!=='0'||K[i-1].opacity!=='0'||K[i+1].opacity!=='0')};
class Sp{
 // v: the numbers that move. parts: [element, numbers => style] for the compositor, or a function that draws, called every frame
 constructor(v,parts=[]){this.v={...v};this.q={};this.parts=parts.filter(p=>Array.isArray(p));this.paint=parts.filter(p=>typeof p=='function');this.an=[];this.run=false;this.show(this.v)}
 time(){const a=this.an[0];return Math.max(0,a?(a.currentTime||0)/1000-this.dl:(clock()-this.t0)/1000/SLOW-this.dl)}
 // value, speed, change of speed, and its change, of one number
 d(c){const q=this.q[c];if(!this.run||!q)return[this.v[c],0,0,0];return this.dd(c,this.time())}
 dd(c,t){const{P,w}=this.q[c],e=Math.exp(-w*t),o=[];let p=P.slice();for(let i=0;i<4;i++){let s=0;for(let k=p.length-1;k>=0;k--)s=s*t+p[k];o.push(e*s);p=p.map((v,k)=>(p[k+1]||0)*(k+1)-w*v)}o[0]+=this.v[c];return o}
 at(t){const o={};for(const c in this.v){const q=this.q[c];if(!q){o[c]=this.v[c];continue}let s=0;for(let k=q.P.length-1;k>=0;k--)s=s*t+q.P[k];o[c]=this.v[c]+Math.exp(-q.w*t)*s}return o}
 now(){return this.run?this.at(this.time()):{...this.v}}
 show(v){this.parts.forEach(([e,f])=>{const s=f(v);for(const k in s){const x=s[k];e.style[k]=k=='transform'&&/^translate\(0px,0px\)( rotate\(0deg\))?( scale\(1\))?$/.test(x)||k=='opacity'&&x===1?'':x}});this.paint.forEach(f=>f(v))}
 halt(){this.an.forEach(a=>a.cancel());this.an=[];this.run=false;ticks.delete(this);cancelAnimationFrame(this.raf)}
 // led by the finger: the thing is where the finger is
 set(v){this.halt();Object.assign(this.v,v);this.show(this.v)}
 go(to,o={}){const n=o.n||3,w=U[n]/(o.d||LEN.page),D={};for(const c in this.v){D[c]=this.d(c);if(o.from&&c in o.from)D[c]=[o.from[c],0,0,0];if(o.der&&o.der[c])D[c]=o.der[c];if(o.vel&&c in o.vel)D[c]=[D[c][0],o.vel[c],0,0]}
  const old=this.an;ticks.delete(this);cancelAnimationFrame(this.raf);Object.assign(this.v,to);this.q={};let any=false;
  for(const c in this.v){const y=[D[c][0]-this.v[c],D[c][1],D[c][2],D[c][3]],P=[];for(let k=0;k<n;k++){let s=0;for(let j=0;j<=k;j++)s+=BC[k][j]*w**(k-j)*y[j];P.push(s/FA[k])}this.q[c]={P,w};if(Math.abs(y[0])>eps(c)||Math.abs(y[1])>eps(c)*30)any=true}
  const tok=this.tok={},fin=()=>{if(this.tok!==tok)return;this.halt();this.show(this.v);o.done&&o.done()};
  if(RM||!any){this.an=[];this.run=false;old.forEach(a=>a.cancel());this.show(this.v);o.done&&o.done();return this}
  let N=6;for(;N<200;N++)if(Object.keys(this.v).every(c=>{const d=this.dd(c,N/60),e=eps(c);return Math.abs(d[0]-this.v[c])<e&&Math.abs(d[1])<e*40}))break;
  this.dl=(o.w||0)/1000;this.N=N;this.run=true;this.t0=clock();
  if(this.parts.length){const F=[];for(let i=0;i<N;i++)F.push(this.at(i/60));F.push(this.v);this.an=this.parts.map(([e,f])=>e.animate(path(F,f),{duration:N/60*1000,delay:this.dl*1000,fill:'backwards',easing:'linear'}));if(SLOW!=1)this.an.forEach(a=>a.playbackRate=1/SLOW);
   // turned round in the middle: the picture on the screen is already this one, so it goes on with the next, or it would stand still for a frame
   if(old.length&&!this.dl&&!FILM)this.an.forEach(a=>a.currentTime=1000/60/SLOW);this.show(this.v);this.an[0].finished.then(fin,()=>{})}
  old.forEach(a=>a.cancel());
  if(this.paint.length){ticks.add(this);this.end=this.parts.length?null:fin;this.frame()}
  return this}
 frame(){if(!this.run){ticks.delete(this);return}const t=this.time();if(t>=this.N/60){if(this.end){ticks.delete(this);this.end()}return}const v=this.at(t);this.paint.forEach(f=>f(v));if(!FILM){cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(()=>this.frame())}}
}
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],frag=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const zoomOf=el=>{const s=el.closest('.stage');return s?s.getBoundingClientRect().width/s.offsetWidth:1};
// where a thing is seen, in its stage's own pixels
const boxIn=el=>{const st=el.closest('.stage'),z=zoomOf(el),S=st.getBoundingClientRect(),r=el.getBoundingClientRect();return{x:(r.left-S.left)/z,y:(r.top-S.top)/z,w:r.width/z,h:r.height/z}};
// every element that comes, goes or makes room has one spring of its own
const spOf=e=>e._s||(e._s=new Sp({x:0,y:0,o:1},[[e,v=>({transform:tf(v.x,v.y),opacity:cl(r3(v.o))})]]));
const enter=(e,from,o)=>spOf(e).go({x:0,y:0,o:1},{from:{x:0,y:0,o:0,...from},...o});
const leave=(e,to,o={},cb)=>{e.style.pointerEvents='none';spOf(e).go({o:0,...to},{...o,done:()=>{e.remove();cb&&cb()}})};
// things that make room go to their new places from where they are seen now, at the speed they have now. A part inside a part that also moves counts from it
const flow=(els,change,o={})=>{els=els.filter(e=>e.isConnected);const set=new Set(els),up=e=>{let p=e.parentElement;while(p&&!set.has(p))p=p.parentElement;return p},rect=e=>{const r=e.getBoundingClientRect(),p=up(e);if(!p)return[r.left,r.top,r.width];const q=p.getBoundingClientRect();return[r.left-q.left,r.top-q.top,r.width]};
 const was=els.map(e=>{const s=e._s;return{e,r:rect(e),d:s&&s.run?[s.d('x'),s.d('y'),s.d('o')]:null}});was.forEach(k=>{if(k.e._s){k.e._s.halt();k.e.style.transform=''}});change();
 was.forEach((k,i)=>{const{e,r,d}=k;if(!e.isConnected){return}const q=rect(e),z=zoomOf(e),dx=r[2]&&q[2]?(r[0]-q[0])/z:0,dy=r[2]&&q[2]?(r[1]-q[1])/z:0;if(Math.abs(dx)+Math.abs(dy)<.05&&!d)return;const s=spOf(e),D=d||[[0,0,0,0],[0,0,0,0],[1,0,0,0]];Object.assign(s.v,{x:0,y:0,o:1});s.go({},{der:{x:[dx,...D[0].slice(1)],y:[dy,...D[1].slice(1)],o:D[2]},d:o.d||LEN.page,w:d||!o.wait?0:o.wait(e,i)})})};
// one box, two contents: the old one goes, the new one comes, on one spring. dx: how far; full: side by side like pages, no fading; over: the new one comes over the old, nothing shines through
const turnTo=(box,html,o={})=>{const all=$$(':scope>.lyr',box),old=all.find(e=>!e.classList.contains('old')),n=frag('<div class="lyr"></div>'),dx=o.dx||0;n.innerHTML=html;let der=null;
 if(old){old.classList.add('old');old.style.pointerEvents='none';const s=spOf(old);if(o.over){if(RM)old.remove();else later((o.d||LEN.page)*1000,()=>old.remove())}else{if(o.full&&s.run){const X=s.d('x');der={x:[X[0]+dx,X[1],X[2],X[3]]}}if(o.full)all.filter(e=>e!=old).forEach(e=>leave(e,{x:e._s.v.x-dx,o:1},{d:o.d}));leave(old,{x:-dx,o:o.full?1:0},{d:o.d})}}
 box.append(n);if(old){const s=spOf(n);s.go({x:0,o:1},{from:{x:dx,o:o.full?1:0},der,d:o.d})}return n};
// a sentence that changes: the new words come as the old go, in the same place
const say=(el,h)=>{if(el._h===h)return;const first=el._h===undefined;el._h=h;const old=$$(':scope>.sy:not(.old)',el)[0],n=frag(`<span class="sy">${h}</span>`);if(old){old.classList.add('old');leave(old,{},{d:.3})}el.append(n);if(!first)enter(n,{},{d:LEN.small})};
// a marker that is a window: under it the same words stand in white, so a word turns white exactly where the marker is
class Mark{constructor(box,copy,cls=''){this.box=box;this.copy=copy;this.a=frag(`<div class="mw ${cls}" aria-hidden="true"><div class="mw2"><div class="mw3"></div></div></div>`);box.append(this.a);const b=this.a.firstElementChild,c=this.c=b.firstElementChild;this.W=box.offsetWidth;this.s=new Sp({l:0,r:0},[[this.a,v=>({transform:tf(v.l,0)})],[b,v=>({transform:tf(v.r-v.l-this.W,0)})],[c,v=>({transform:tf(this.W-v.r,0)})]]);this.sync()}
 sync(){this.c.innerHTML=this.copy()}
 to(b,first){const W=this.box.offsetWidth;if(!W)return;const v={l:b.offsetLeft,r:b.offsetLeft+b.offsetWidth};if(W!=this.W){this.W=W;first=true}first?this.s.set(v):this.s.go(v,{d:LEN.page})}}
// a frame round a place: its four sides move, its line keeps its thickness
class Frame{constructor(host,o={}){const w=o.w||3,r=o.r||8,c=o.c||'#fff',C=2*r;this.g=frag(`<div class="frm" style="opacity:0">${['border-radius:'+r+'px 0 0 0;border-right:0;border-bottom:0','border-radius:0 '+r+'px 0 0;border-left:0;border-bottom:0','border-radius:0 0 0 '+r+'px;border-right:0;border-top:0','border-radius:0 0 '+r+'px 0;border-left:0;border-top:0'].map(s=>`<i style="width:${r}px;height:${r}px;border:${w}px solid ${c};${s}"></i>`).join('')}${[0,1].map(()=>`<i style="width:100px;height:${w}px;background:${c}"></i>`).join('')}${[0,1].map(()=>`<i style="width:${w}px;height:100px;background:${c}"></i>`).join('')}</div>`);host.append(this.g);const k=[...this.g.children];
  const at=(e,f)=>[e,v=>({transform:f(v)})];this.s=new Sp({l:0,t:0,r:0,b:0},[at(k[0],v=>tf(v.l,v.t)),at(k[1],v=>tf(v.r-r,v.t)),at(k[2],v=>tf(v.l,v.b-r)),at(k[3],v=>tf(v.r-r,v.b-r)),at(k[4],v=>tf(v.l+r,v.t,(v.r-v.l-C)/100,null,1)),at(k[5],v=>tf(v.l+r,v.b-w,(v.r-v.l-C)/100,null,1)),at(k[6],v=>tf(v.l,v.t+r,1,null,(v.b-v.t-C)/100)),at(k[7],v=>tf(v.r-w,v.t+r,1,null,(v.b-v.t-C)/100))]);this.o=new Sp({o:0},[[this.g,v=>({opacity:r3(cl(v.o))||'0'})]])}
 to(q,first){const v={l:q[0],t:q[1],r:q[0]+q[2],b:q[1]+q[3]};if(first||this.o.v.o==0&&!this.o.run)this.s.set(v);else this.s.go(v,{d:LEN.page});this.o.go({o:1},{d:LEN.small})}
 off(){this.o.go({o:0},{d:.3})}}
// what is pressed opens: a window that has the pressed row's own edges grows to the card's, its picture and its name go with it, and it closes the same way
let CARDS=[];
class Card{constructor(st,row,html,o={}){this.o=o;this.st=st;this.row=row;const e=this.e=frag(`<div class="wv ${o.cls||''}" ${o.css?`style="${o.css}"`:''}><div class="wv2"><div class="wv3"><div class="cc">${html}</div></div></div></div>`);this.scrim=o.scrim?frag('<div class="scrim" data-a="shut"></div>'):null;this.sh=frag('<div class="shd"></div>');if(this.scrim)st.append(this.scrim);else st.append(this.sh);st.append(e);
  o.set&&o.set(e.querySelector('.cc'));const H=this.H=e.offsetHeight,F=this.F=boxIn(e);if(!this.scrim)this.sh.style.cssText=`left:${F.x}px;top:${F.y}px;width:${F.w}px;height:${F.h}px`;const w2=e.firstElementChild,w3=w2.firstElementChild,cc=this.cc=w3.firstElementChild;
  const R=this.from(),parts=o.wide?[[e,v=>({transform:tf(v.l,v.a+v.y),clipPath:`inset(0px ${r3(cl(F.w-v.r+v.l,0,F.w))}px ${r3(cl(H-v.b+v.a,0,H))}px 0px round ${r3(lerp(6,20,cl(v.k)))}px)`})]]:[[e,v=>({transform:tf(0,v.a+v.y)})],[w2,v=>({transform:tf(0,v.b-v.a-H)})],[w3,v=>({transform:tf(0,H+v.a-v.b)})]];
  if(o.tint){const t=frag(`<i style="position:absolute;inset:0;z-index:9;pointer-events:none;background:${o.tint}"></i>`);e.append(t);parts.push([t,v=>({opacity:r3(1-sm(v.k/.4))||'0'})])}
  // the row itself, going out as the card's words come in
  const im=$('.ph,.lt',row),to=$(o.to||'.hh .ph,.hh .lt,.cdh .ph,.cdh .lt',cc),nm=$('.g1 p,.bw p b,p b',row),nt=$('.hh p,.cdh p',cc);
  if(o.copy!==false){const c=this.copy=row.cloneNode(true);c.removeAttribute('data-a');c.classList.add('rcp');const rb=boxIn(row);c.style.cssText+=`;position:absolute;margin:0;left:${rb.x-F.x}px;top:0;width:${rb.w}px;height:${rb.h}px;pointer-events:none`;$$('[data-a]',c).forEach(x=>x.removeAttribute('data-a'));w3.append(c);parts.push([c,v=>({opacity:r3(1-sm(v.k*1.7))||'0'})]);const ci=$('.ph,.lt',c);if(ci&&to)ci.style.visibility='hidden'}
  const T0=R.a,W3=()=>F.y+R.a;
  if(im&&to&&o.out)fly(im,to,{d:o.d||LEN.page});else if(to&&!im)parts.push([to,v=>({opacity:r3(sm((v.k-.25)/.65))||'0'})]);else if(im&&to){const p=boxIn(im),q=boxIn(to),dx=p.x-q.x,dy=(p.y-W3())-(q.y-F.y),k0=p.w/q.w;to.style.transformOrigin='0 0';to.style.position='relative';to.style.zIndex=3;parts.push([to,v=>{const m=1-v.k;return{transform:tf(dx*m,dy*m,lerp(1,k0,m))}}])}
  const near=nt&&nt.parentElement;if(near&&(!nm||o.out))parts.push([near,v=>({opacity:r3(sm((v.k-.25)/.65))||'0'})]);else if(nm&&near){const p=boxIn(nm),q=boxIn(nt),dx=p.x-q.x,dy=(p.y-W3())-(q.y-F.y);parts.push([near,v=>({transform:tf(dx*(1-v.k),dy*(1-v.k)),opacity:r3(sm((v.k-.2)/.6))||'0'})])}
  const hd=$('.hh,.cdh',cc);[...(hd||cc.firstElementChild).parentElement.children].forEach(x=>{if(x===hd||x.contains(to))return;parts.push([x,v=>({opacity:r3(sm((v.k-.25)/.65))||'0'})])});
  if(this.scrim)parts.push([this.scrim,v=>({opacity:r3(cl(v.z))||'0'})]);else parts.push([this.sh,v=>({opacity:r3((o.wide?sm((v.k-.7)/.3):sm(v.k))*cl(v.z))||'0'})]);
  this.s=new Sp({a:R.a,b:R.b,l:R.l,r:R.r,k:0,y:0,z:0},parts);row.classList.add('lifted');this.s.go({a:0,b:H,l:0,r:F.w,k:1,z:1},{d:o.d||LEN.page});CARDS.push(this);if(this.scrim)this.pull(e)}
 from(){const r=this.row.isConnected&&this.row.offsetParent?boxIn(this.row):null,F=this.F;const X=this.o.wide&&r?{l:r.x-F.x,r:r.x+r.w-F.x}:{l:0,r:F.w};return r?{a:r.y-F.y,b:r.y+r.h-F.y,...X}:{a:this.H*.4,b:this.H*.6,...X}}
 // goes back into the row it came from; way 'down': it is done with, and leaves by the way the hand would send it
 shut(way,cb){if(this.gone)return;this.gone=1;CARDS=CARDS.filter(c=>c!=this);this.e.style.pointerEvents='none';if(this.scrim)this.scrim.style.pointerEvents='none';const end=()=>{this.e.remove();this.sh.remove();this.scrim&&this.scrim.remove();this.row.classList.remove('lifted');cb&&cb()};this.o.end&&this.o.end();
  if(way=='down'){this.row.classList.remove('lifted');this.s.go({y:this.H+60,z:0},{d:LEN.page,done:end})}else if(way=='fade'){this.row.classList.remove('lifted');const o=new Sp({o:1},[[this.e,v=>({opacity:r3(cl(v.o))||'0'})]]);o.go({o:0},{d:.3,done:end});this.s.go({z:0},{d:.3})}else{const R=this.from();this.s.go({a:R.a,b:R.b,l:R.l,r:R.r,k:0,y:0,z:0},{d:LEN.page,done:end})}}
 // the hand may pull it down by its head. It follows one to one; let go, it keeps the speed the hand gave it
 pull(e){const h=$('.hh,.cdh',e);if(!h)return;h.style.touchAction='none';let y0=null,t,v=0,ly;h.addEventListener('pointerdown',p=>{if(p.target.closest('[data-a]'))return;y0=p.clientY-this.s.now().y*zoomOf(e);ly=p.clientY;t=p.timeStamp;v=0;h.setPointerCapture(p.pointerId)});h.addEventListener('pointermove',p=>{if(y0==null||this.gone)return;const z=zoomOf(e),dt=Math.max(1,p.timeStamp-t);v=v*.6+.4*((p.clientY-ly)/z/dt*1000);ly=p.clientY;t=p.timeStamp;const y=(p.clientY-y0)/z;const s=this.s.now();this.s.set({...s,y:y>0?y:y*.2})});const up=()=>{if(y0==null||this.gone)return;y0=null;const y=this.s.v.y;if(y<1)return this.s.go({a:0,b:this.H,l:0,r:this.F.w,k:1,z:1,y:0});if(y+v*.18>120){this.gone=0;this.o.pulled?this.o.pulled(v):this.shut()}else this.s.go({a:0,b:this.H,l:0,r:this.F.w,k:1,z:1,y:0},{n:2,d:LEN.page,vel:{y:v}})};h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up)}}
// a press: the key gives at once; it is taken when the finger lifts near where it came down, wherever the thing has gone meanwhile
const ACT={};let dn=null,fingers=0;const KEYS='.k,.key,.q3 button,.cg button',prs=e=>e._p||(e._p=new Sp({s:1},[[e,v=>({transform:tf(0,0,v.s)})]]));
const act=(el,e)=>{const[a,...p]=el.dataset.a.split(':');if(el.getAttribute('aria-disabled')!='true'&&ACT[a])ACT[a](p.join(':'),el,e)};
addEventListener('pointerdown',e=>{fingers++;const el=e.target.closest('[data-a]');dn=el&&{el,x:e.clientX,y:e.clientY};if(el&&el.matches(KEYS)&&el.getAttribute('aria-disabled')!='true')prs(el).go({s:.965},{n:2,d:LEN.press})},true);
const lift=e=>{fingers=Math.max(0,fingers-1);const d=dn;dn=null;if(d&&d.el._p)prs(d.el).go({s:1},{d:LEN.small});if(e.type=='pointercancel'||!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>14)return;if(d.el.isConnected)act(d.el,e)};
addEventListener('pointerup',lift,true);addEventListener('pointercancel',lift,true);
addEventListener('keydown',e=>{if((e.key=='Enter'||e.key==' ')&&document.activeElement&&document.activeElement.dataset.a){e.preventDefault();const r=document.activeElement.getBoundingClientRect();act(document.activeElement,{clientX:r.x+r.width/2,clientY:r.y+r.height/2})}if(e.key=='Escape'&&ACT.esc)ACT.esc()});
const btn=(a,h,c='k',x='')=>`<button type="button" class="${c}" data-a="${a}" ${x}>${h}</button>`;
// one thing seen in two places goes from the first to the second and becomes it
const fly=(from,to,o={})=>{if(RM||!from||!to)return;const st=to.closest('.stage'),b=boxIn(to),a=from.w?from:boxIn(from);if(!a.w||!b.w)return;const c=to.cloneNode(true);c.classList.add('flying');c.style.cssText+=`;position:absolute;margin:0;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;z-index:60;transform-origin:0 0;pointer-events:none;visibility:visible`;st.append(c);const was=to.style.visibility;to.style.visibility='hidden';const k=a.w/b.w;new Sp({k:1},[[c,v=>({transform:tf((a.x-b.x)*v.k,(a.y-b.y)*v.k,lerp(1,k,v.k)),...(o.fade?{opacity:r3(1-sm((.35-v.k)/.35))||'0'}:{})})]]).go({k:0},{d:o.d||LEN.far,done:()=>{c.remove();to.style.visibility=was;o.done&&o.done()}})};

// ---- drawn ahead. The farm is a big drawing with soft shadows; drawn once into a picture, it only has to be moved.
// Done while nothing is moving, so a first press finds everything ready
const RAST=new Map(),rast=(t,w,h)=>{if(!RAST.has(t))RAST.set(t,(async()=>{const k=Math.min(3,Math.max(1,(FILM?1:devicePixelRatio)*zoomOf(innerWidth<700?$('#pho'):lap()))),im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(t.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace(/(<svg[^>]*>)/,'$1'+/<defs>[\s\S]*<\/defs>/.exec(FARM2.DEFS)[0]));await im.decode();const b=await createImageBitmap(im,{resizeWidth:Math.round(w*k),resizeHeight:Math.round(h*k),resizeQuality:'high'});return b})());return RAST.get(t)};
const still=f=>{if(FILM)return setTimeout(f,60);let n=0;const go=()=>{n=ticks.size||fingers||document.getAnimations().some(a=>a.playState=='running'&&a.effect.getComputedTiming().iterations!=Infinity)?0:n+1;n>5?f():setTimeout(go,40)};go()};
const picOf=async(host,now)=>{const v=$('svg',host);if(!v||v.querySelector('text'))return;const w=v.width.baseVal.value,h=v.height.baseVal.value,t=v.outerHTML;const put=async()=>{const b=await rast(t,w,h);if(!v.isConnected)return;const c=document.createElement('canvas');c.width=b.width;c.height=b.height;c.style.cssText=`display:block;width:${w}px;height:${h}px`;c.getContext('2d').drawImage(b,0,0);v.replaceWith(c)};if(now)return put();return new Promise(r=>still(()=>put().then(r)))};
