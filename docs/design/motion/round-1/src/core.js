// Movement, in one place. Four lengths, two curves, one switch. Every moving thing on the page goes through mv(); every wait goes through later().
const T={press:120,move:240,page:300,far:400},ARRIVE='cubic-bezier(.22,.9,.3,1)',TRAVEL='cubic-bezier(.45,.05,.15,1)';
const FILM=/film/.test(location.hash);let SLOW=1,RM=!FILM&&matchMedia('(prefers-reduced-motion: reduce)').matches;
// the page's own clock, so a film can step it frame by frame
let vt=0;const due=[],held=new Map();
const later=(ms,f)=>{const o={f};if(FILM){o.t=vt+ms;due.push(o)}else o.id=setTimeout(()=>{const g=o.f;o.f=null;g&&g()},ms*SLOW);return o};
const drop=o=>{if(o){o.f=null;clearTimeout(o.id)}};
window.step=ms=>{vt+=ms;for(;;){due.sort((a,b)=>a.t-b.t);const o=due[0];if(!o||o.t>vt)break;due.shift();const f=o.f;o.f=null;f&&f()}
 document.getAnimations().forEach(a=>{if(!held.has(a)){a.pause();held.set(a,vt);a.currentTime=0;return}const end=a.effect.getComputedTiming().endTime,at=vt-held.get(a);if(at>=end-.01){held.delete(a);a.finish()}else a.currentTime=at})};
// move el from one state to another. The page is already in its end state, so nothing waits for this and a press is taken at once
const mv=(el,from,to={},o={})=>{if(!el||RM)return null;const k=Array.isArray(from)?from:[from,to];return el.animate(k,{duration:(o.d||T.move)*SLOW,easing:o.e||ARRIVE,delay:(o.w||0)*SLOW,fill:o.fill||'backwards',iterations:o.n||1,direction:o.dir||'normal'})};
const after=(a,f)=>a?a.finished.then(f,()=>{}):f();
const still=el=>el.getAnimations().forEach(a=>a.cancel());
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const frag=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const zoomOf=el=>{const s=el.closest('.stage');return s?s.getBoundingClientRect().width/s.offsetWidth:1};
// things that change place slide there from where they are seen now, even in the middle of an earlier slide
const slideTo=(els,change,o={})=>{const was=els.map(e=>e.isConnected?e.getBoundingClientRect():null);change();els.forEach((e,i)=>{if(!e.isConnected||!was[i])return;e.getAnimations().filter(a=>a.id=='flip').forEach(a=>a.cancel());const r=e.getBoundingClientRect(),z=zoomOf(e),dx=(was[i].left-r.left)/z,dy=(was[i].top-r.top)/z;if(!r.width||!was[i].width||Math.abs(dx)+Math.abs(dy)<.6)return;const a=mv(e,{transform:`translate(${dx}px,${dy}px)`},{transform:'none'},{d:T.page,...o});if(a)a.id='flip'})};
// one thing seen in two places: it goes from the first to the second
const fly=(from,to,o={})=>{if(RM||!from||!to)return null;const st=to.closest('.stage'),z=zoomOf(to),S=st.getBoundingClientRect(),a=from.getBoundingClientRect?from.getBoundingClientRect():from,b=to.getBoundingClientRect();if(!a.width||!b.width)return null;
 const c=to.cloneNode(true),W=to.offsetWidth||b.width/z,H=to.offsetHeight||b.height/z;c.classList.add('flying');c.style.cssText+=`;position:absolute;margin:0;left:${(b.left-S.left)/z}px;top:${(b.top-S.top)/z}px;width:${W}px;height:${H}px;z-index:60;transform-origin:0 0;pointer-events:none`;st.append(c);to.style.visibility='hidden';
 const m=mv(c,{transform:`translate(${(a.left-b.left)/z}px,${(a.top-b.top)/z}px) scale(${a.width/b.width})`},{transform:'none'},{d:T.page,...o});const end=()=>{c.remove();to.style.visibility=''};m.finished.then(end,end);return m};
// a press: taken when the finger comes down on a thing and lifts near the same spot, wherever the thing has gone meanwhile
const ACT={};let dn=null,fingers=0;
const act=(el,e)=>{const[a,...p]=el.dataset.a.split(':');if(el.getAttribute('aria-disabled')!='true'&&ACT[a])ACT[a](p.join(':'),el,e)};
addEventListener('pointerdown',e=>{fingers++;const el=e.target.closest('[data-a]');dn=el&&{el,x:e.clientX,y:e.clientY};if(el&&el.matches('.k,.tabk,.key')&&el.getAttribute('aria-disabled')!='true')mv(el,{transform:'scale(.97)'},{transform:'none'},{d:T.press*1.5})},true);
const lift=e=>{fingers=Math.max(0,fingers-1);const d=dn;dn=null;if(e.type=='pointercancel'||!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>14)return;if(d.el.isConnected)act(d.el,e)};
addEventListener('pointerup',lift,true);addEventListener('pointercancel',lift,true);
addEventListener('keydown',e=>{if((e.key=='Enter'||e.key==' ')&&document.activeElement&&document.activeElement.dataset.a){e.preventDefault();const r=document.activeElement.getBoundingClientRect();act(document.activeElement,{clientX:r.x+r.width/2,clientY:r.y+r.height/2})}if(e.key=='Escape'&&ACT.esc)ACT.esc()});
const btn=(a,h,c='k',x='')=>`<button type="button" class="${c}" data-a="${a}" ${x}>${h}</button>`;
