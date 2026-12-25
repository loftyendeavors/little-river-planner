// Which bed? No page of its own (December 25: "There's a better way to handle this, figure it out"). The find is marked on the Map's own beds, in the garden the walk is already in.
// Laptop: the bed under the hand shows its three parts, and one press marks the one pressed. Phone: a press opens the bed's own row, the next press marks the part.
// It runs on top of ../../map-look/round-8 as that folder stands and changes nothing in it. Garden: Front Field North, July 5, 2027. The finds are examples.
(()=>{
const DAY=185,G=1,PEST='Thrips',PL=['North','Middle','South'],F=[{b:'b8',j:0,t:'Thrips'},{b:'b11',j:2,t:'Aphids'}],G4='#1f6b41',HOT='#b8390a';
const st=document.createElement('style');st.textContent=`
.sw{display:none!important}
.fnd .bar .on:not(.hf0){background:none!important;color:inherit!important;font-weight:400!important}.cv0{position:absolute;background:#e4ebe7}
.fnd .strip{display:none!important}#lap.fnd .head{visibility:hidden}.fnd .bar .hf0{background:#1f6b41!important;color:#fff!important;font-weight:600}
.fh{position:absolute;left:24px;right:24px;top:80px;height:48px;display:flex;align-items:center;gap:12px;z-index:9;font:400 16px/20px IS;color:#13241c}
.fh h1{font:600 30px/36px IS;letter-spacing:-.03em;margin:0}.fh .k0,.fb0 .k0{height:48px;border-radius:12px;background:#fff;display:flex;align-items:center;gap:8px;padding:0 16px;font:600 16px/20px IS;white-space:nowrap;border:0;color:#13241c}.fh .sq0{width:48px;padding:0;justify-content:center}.fh img{width:48px;height:48px;border-radius:10px;object-fit:cover;display:block}.fh .mu0{color:#52645a;font-size:16px}.fh i{flex:1}
.pt0{position:absolute;border-radius:7px;background:#ffffffdb;color:#13241c;font:600 15px/20px IS;display:grid;place-items:center;pointer-events:none}.pt0.hot{background:${G4};color:#fff}
.ln0{position:absolute;border-radius:15px;box-shadow:0 0 0 3px #fff;pointer-events:none}
.tg0{position:absolute;display:grid;place-items:center;pointer-events:none}.tg0 b{background:#fff;color:${HOT};font:600 13px/22px IS;height:22px;border-radius:7px;padding:0 6px;box-shadow:0 1px 3px #0b2a1c55}
.fb0{position:absolute;left:24px;right:24px;bottom:24px;height:56px;display:flex;align-items:center;justify-content:center;gap:12px;z-index:9;color:#13241c}.fb0 p{margin:0 12px 0 0;font:600 20px/24px IS;letter-spacing:-.015em}.fb0 small{display:block;font:400 16px/20px IS;letter-spacing:0;color:#52645a}.fb0 .k0{min-width:104px;justify-content:center}.fb0 .go0{background:${G4};color:#fff}
#pho .fh{left:12px;right:12px;top:44px;gap:8px}#pho .fh p{flex:1;margin:0 0 0 4px;font:600 20px/24px IS;letter-spacing:-.02em;white-space:nowrap}#pho .fh small{display:block;font:400 15px/20px IS;letter-spacing:0;color:#52645a}
#pho.fnd .phd,#pho.fnd .nav,#pho.fnd .ft,#pho.fnd .wd em{display:none!important}
.op0{position:absolute;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 6px}.op0 button{display:grid;place-items:center;height:48px;border:0;border-radius:8px;background:#fff;font:600 16px/20px IS;color:#13241c}.op0 button.hot{background:${G4};color:#fff}
.r0{position:absolute;right:10px;top:7px;height:22px;border-radius:7px;background:#fff;color:${HOT};font:600 13px/22px IS;padding:0 8px;box-shadow:0 1px 3px #0b2a1c40}
#pho .fb0{left:0;right:0;bottom:0;height:96px;padding:0 12px 16px;background:#fff;border-radius:18px 18px 0 0;gap:8px}#pho .fb0 p{flex:1;margin:0 0 0 4px;font:600 16px/22px IS;white-space:nowrap}#pho .fb0 small{font-size:15px}#pho .fb0 .k0{height:56px;background:#eef3f0;min-width:84px;padding:0 12px}#pho .fb0 .go0{background:${G4}}#pho .fb0 .say{flex:1;background:#dbead9;color:${G4}}`;document.head.append(st);
const sv=(d,s=20,w=2)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`,L='<path d="m15 6-6 6 6 6"/>',U='<path d="m6 15 6-6 6 6"/>',D='<path d="m6 9 6 6 6-6"/>',MIC='<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>';
const real=()=>document.body.classList.contains('pho'),box=()=>document.querySelector(real()?'#pho':'#lap'),nr=id=>+BY[id].n,who=id=>{const p=plantsAt(id,DAY)[0];return p?(real()?'':LOOK.nmOf(p.c)+', ')+LOOK.vOf(p):'Open'};
let at=null,j=null,done=null,open=null;
const mk=(c,h='')=>{const e=document.createElement('div');e.className=c;e.innerHTML=h;return e};
const head=()=>{const b=box();b.querySelector('.fh')?.remove();b.append(real()?mk('fh',`<button class="k0 sq0">${sv(L,24)}</button><p>Where are the thrips?<small>Front Field North</small></p><button class="k0 sq0">${sv(U)}</button><button class="k0 sq0">${sv(D)}</button>`):mk('fh',`<button class="k0 sq0">${sv(L,24)}</button><img src="${THRIPS}"><h1>Where are the thrips?</h1><span class="mu0">Front Field North</span><i></i><button class="k0">Whole farm</button><button class="k0 sq0">${sv(U)}</button><button class="k0 sq0">${sv(D)}</button>`))};
const foot=()=>{const b=box();b.querySelector('.fb0')?.remove();if(done){const f=mk('fb0',`<p>${PEST}, bed ${nr(done.b)}, ${PL[done.j].toLowerCase()}<small>${who(done.b)}</small></p><button class="k0 un">Undo</button><button class="k0 go0">Done</button>`);b.append(f);f.querySelector('.un').onclick=()=>{F.splice(F.indexOf(done),1);done=null;draw()}}else if(real())b.append(mk('fb0',`<button class="k0 say">${sv(MIC,22)}Say the bed</button>`))};
// ---- laptop: over the open garden's beds
const beds=()=>[...document.querySelectorAll('#lap .obs button')],parts=e=>{const w=e.offsetWidth,h=e.offsetHeight,a=52,z=h-w-2,s=(z-a-8)/3;return[0,1,2].map(i=>[e.offsetLeft+5,e.offsetTop+a+i*(s+4),w-10,s])};
const px=(e,q)=>{e.style.cssText+=`;left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px`;return e};
const lap=()=>{const o=document.querySelector('#lap .osh');o.querySelector('.f0')?.remove();const f=mk('f0');f.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:5';const ob=document.querySelector('#lap .obs'),W=o.offsetWidth,H=o.offsetHeight;f.append(px(mk('cv0'),[-40,H+53,W+80,64]));
 if(at){const e=ob.querySelector(`[data-k=${at}]`),q=[e.offsetLeft-5,e.offsetTop-5,e.offsetWidth+10,e.offsetHeight+10];f.append(px(mk('ln0'),q));parts(e).forEach((r,i)=>{if(F.some(x=>x.b==at&&x.j==i))return;const p=px(mk('pt0'+(i==j?' hot':''),PL[i]),r);f.append(p)})}
 F.forEach(x=>{const e=ob.querySelector(`[data-k=${x.b}]`);if(e){const r=parts(e)[x.j];f.append(px(mk('tg0',`<b>${x.t}</b>`),r))}});o.append(f)};
// ---- phone: the row pressed opens in the list, the rows under it move down
const pho=()=>{const g=document.querySelector('#pho .gl2');g.querySelectorAll('.op0,.r0').forEach(e=>e.remove());const B=[...g.querySelectorAll('.bd')],H=60;let past=0;
 B.forEach(e=>{e._t??=parseFloat(e.style.top)||e.offsetTop;const id=e.dataset.a.split(':')[1];e.style.top=e._t+past+'px';const bg=e.querySelector('.bg');bg.style.bottom=id==open?-H+'px':'';if(id==open){const p=mk('op0',PL.map((n,i)=>`<button data-j="${i}">${n}</button>`).join(''));p.style.cssText=`left:${e.offsetLeft}px;top:${e._t+past+42}px;width:${e.offsetWidth}px;z-index:6`;e.parentElement.append(p);past+=H}
  const m=F.filter(x=>x.b==id);if(m.length&&id!=open){const t=mk('r0',m.map(x=>`${x.t}, ${PL[x.j].toLowerCase()}`).join(' and '));e.append(t)}});
 g.querySelectorAll('.mat2,.shd2').forEach(e=>{e._h??=e.offsetHeight;e.style.height=e._h+past+'px'})};
const draw=()=>{head();foot();real()?pho():lap()};
// ---- the hand. The Map's own answers to a press are held back while a find is being marked
const third=(e,y)=>{const r=e.getBoundingClientRect(),z=r.height/e.offsetHeight,P=parts(e).map(q=>r.top+(q[1]-e.offsetTop+q[3])*z);return y<P[0]+2?0:y<P[1]+2?1:2};
const hold=t=>t.closest&&t.closest('.osh,.gl2,.map');
['pointerdown','pointerup','pointermove','pointerover','pointerout','click','mousemove','wheel'].forEach(n=>addEventListener(n,e=>{const t=e.target;if(!hold(t))return;const b=t.closest('.obs button,.bd'),k=t.closest('.op0 button');
 if(!real()||n!='wheel')e.stopImmediatePropagation();if(real()){if(n=='click'){if(k){done={b:open,j:+k.dataset.j,t:PEST};F.push(done);open=null;draw()}else if(b){const id=b.dataset.a.split(':')[1];open=open==id?null:id;done=null;draw()}}return}
 if(n=='pointermove'){const id=b?b.dataset.k:null,q=b?third(b,e.clientY):null;if(id!=at||q!=j){at=id;j=q;lap()}}
 if(n=='click'&&b){j=third(b,e.clientY);done={b:b.dataset.k,j,t:PEST};if(!F.some(x=>x.b==done.b&&x.j==j&&x.t==PEST))F.push(done);at=null;draw()}},true));
const go=async()=>{while(!window.warm)await new Promise(r=>setTimeout(r,60));const K=real()?PHO:LAP;K.V.setDay(DAY);await new Promise(r=>setTimeout(r,300));K.garden(G);await new Promise(r=>setTimeout(r,900));ACT.bed=()=>{};
 // what a find has no use for steps out: the picking dates
 if(!real())document.querySelectorAll('#lap .bar .tb').forEach(e=>{if(/Houses/.test(e.textContent))e.classList.add('hf0')});
 box().classList.add('fnd');draw();window.found=1};
window.FIND={hover:(b,q)=>{at=b;j=q;lap()},press:(b,q)=>{done={b,j:q,t:PEST};F.push(done);at=open=null;draw()},open:b=>{open=b;draw()}};go()})();
