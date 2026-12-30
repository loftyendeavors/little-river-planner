/* The count of what went in, drawn on the planner's own pages: the bed is the control. */
const pics={},pic=(crop,k)=>pics[crop+k]||=(()=>{const c=document.createElement('canvas');c.width=c.height=144;PLANTS.draw(c.getContext('2d'),144,crop,k+1);return c.toDataURL('image/webp',.92)})();
const css=document.createElement('style');css.textContent=`
.wi{display:grid;gap:12px}
.wi-top{display:flex;align-items:center;gap:8px}
.wi-n{display:flex;align-items:baseline;gap:8px;margin-right:auto;min-width:0}
.wi .wi-n input{width:auto;height:auto;min-height:0;padding:0;border:0;box-shadow:none;background:none;color:var(--np-ink);font:600 48px/52px var(--np-face)!important;letter-spacing:-.03em;font-variant-numeric:tabular-nums;field-sizing:content;min-width:28px;outline-offset:4px;border-radius:8px}
.wi-n span{font:400 16px/20px var(--np-face);color:var(--np-mut)}
.wi-step{width:48px;height:48px;border:0;border-radius:12px;background:var(--np-field);color:var(--np-ink);display:grid;place-items:center}
.wi-step:disabled{opacity:.35}
.wi:not([data-touched]) .wi-step{visibility:hidden}.wi-many:not([data-touched]) .wi-step{display:none}
.wi-step svg{width:20px;height:20px;stroke:currentColor;stroke-width:2.2;fill:none;stroke-linecap:round}
.wi-bed{position:relative;touch-action:pan-y;cursor:ew-resize;-webkit-user-select:none;user-select:none}
.wi-bed svg{display:block;width:100%;overflow:visible}
.wi-grip{position:absolute;top:-6px;bottom:-6px;width:20px;margin-left:-10px;border-radius:99px;background:#fff;box-shadow:0 1px 2px rgb(19 36 28/.2),0 3px 10px rgb(19 36 28/.24);display:grid;place-items:center}
.wi-grip::before{content:"";width:3px;height:40%;border-radius:2px;background:var(--np-g4)}
.wi-foot{display:flex;justify-content:space-between;font:400 15px/20px var(--np-face);color:var(--np-mut)}.wi-foot b{font-weight:600;color:var(--np-ink)}
.wi-name{font:600 16px/20px var(--np-face);margin-right:auto}.wi-many .wi-n{margin:0}.wi.wi-many .wi-n input{font:600 30px/36px var(--np-face)!important;text-align:right}.wi-many .wi-n{min-width:0}
.np-job-card .wi{margin:4px 0}
`;document.head.append(css);
const CR='lettuce',sv=(t)=>`<svg viewBox="0 0 24 24"><path d="${t}"/></svg>`;
function bedSvg(W,o,v){const ranks=Math.ceil(o.n/o.rows),per=o.per||1,cols=Math.ceil(ranks/per),step=W/cols,H=Math.round(Math.min(step,o.max||44)*o.rows+(o.pad??12)),cut=W*v/o.n,z=Math.min(step,(H-(o.pad??12))/o.rows)*.98;
 let g='';for(let r=0;r<o.rows;r++)for(let k=0;k<cols;k++){const s=k*7+r*3,X=(k+.5)*step,Y=(o.pad??12)/2+(H-(o.pad??12))*(r+.5)/o.rows,Z=z*(.96+(s*13%7)/80);if(X-step*.5<cut-.5)g+=`<image href="${pic(CR,s%6)}" x="${X-Z/2}" y="${Y-Z/2}" width="${Z}" height="${Z}" transform="rotate(${s*60%360} ${X} ${Y})"/>`}
 const id='w'+(bedSvg.i=(bedSvg.i||0)+1);return[`<svg viewBox="0 0 ${W} ${H}" height="${H}"><defs><clipPath id="${id}"><rect width="${W}" height="${H}" rx="12"/></clipPath><clipPath id="${id}c"><rect width="${cut}" height="${H}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="${W}" height="${H}" fill="${o.bare||'#e6ebe4'}"/><rect width="${cut}" height="${H}" fill="#c3e0bf"/><g clip-path="url(#${id}c)">${g}</g></g></svg>`,cut]}
/** o: n planned, rows, per (ranks an icon stands for), v, on(v), say(v) */
function control(o){const el=document.createElement('div');el.className='wi'+(o.name?' wi-many':'');let v=o.v??o.n;
 el.innerHTML=`<div class="wi-top">${o.name?`<span class="wi-name">${o.name}</span>`:''}<label class="wi-n"><input inputmode="numeric" aria-label="Plants that went in"><span></span></label><button class="wi-step" aria-label="One fewer">${sv('M5 12h14')}</button><button class="wi-step" aria-label="One more">${sv('M5 12h14M12 5v14')}</button></div><div class="wi-bed" role="slider" tabindex="0" aria-label="Where the plants end" aria-valuemin="0" aria-valuemax="${o.n}"></div>${o.say?'<div class="wi-foot"></div>':''}`;
 const inp=el.querySelector('input'),of=el.querySelector('.wi-n span'),bed=el.querySelector('.wi-bed'),[less,more]=el.querySelectorAll('.wi-step'),foot=el.querySelector('.wi-foot');
 const draw=()=>{const W=bed.clientWidth;if(!W)return;const[s,c]=bedSvg(W,o,v);bed.innerHTML=s+`<i class="wi-grip" style="left:${Math.min(W-6,Math.max(6,c))}px"></i>`;if(document.activeElement!==inp)inp.value=v;of.textContent=v===o.n?(o.name?'':'plants'):`of ${o.n}${o.name?'':' plants'}`;less.disabled=v<=0;more.disabled=v>=o.n;bed.setAttribute('aria-valuenow',v);if(foot)foot.innerHTML=o.say(v)};
 const set=(x,quiet)=>{if(!quiet)el.dataset.touched='';v=Math.max(0,Math.min(o.n,x));draw();if(!quiet)o.on?.(v)};
 const at=e=>{const r=bed.getBoundingClientRect(),raw=(e.clientX-r.left)/r.width*o.n;set(Math.round(raw/o.rows)*o.rows)};
 bed.addEventListener('pointerdown',e=>{bed.setPointerCapture(e.pointerId);at(e)});bed.addEventListener('pointermove',e=>{if(bed.hasPointerCapture(e.pointerId))at(e)});
 bed.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();set(v+d)}});
 less.onclick=()=>set(v-1);more.onclick=()=>set(v+1);inp.oninput=()=>{if(/^\d+$/.test(inp.value))set(+inp.value)};inp.onblur=draw;inp.onfocus=()=>inp.select();
 new ResizeObserver(draw).observe(bed);el.set=set;el.draw=draw;return el}
const photo=src=>{for(const t of document.querySelectorAll('.thumb img'))if(/Marsh|Flint|Willow|Zephyr|Indigo|Lettuce/i.test(t.closest('button,header,li,section,div[data-line]')?.textContent||''))t.src=src};
/** The open job's card, with the bed in place of the plants' figure and of the boxes under More. */
function wentCard(key,list,src,forecast){const card=document.querySelector('.np-job-card'),go=card.querySelector('[data-hook=tasks-card-done]'),lab=go.querySelector('span')||go,D=LRFSowView.desk,val={};
 src&&card.querySelector('header img')&&(card.querySelector('header img').src=src);
 const p=card.querySelector('header+p');const facts=card.querySelector('.np-facts');facts?.firstElementChild.remove();
 const box=document.createElement('div');box.style.cssText='display:grid;gap:20px';const total=list.reduce((a,x)=>a+x.n,0);
 const tell=()=>{const n=list.reduce((a,x)=>a+Number(val[x.id]??x.n),0);lab.textContent=n===total?'Planted out':n?`${n} planted out`:'None went in';D.type(key,{...val})};
 for(const x of list)box.append(control({...x,on:v=>{val[x.id]=String(v);tell()},say:forecast&&(v=>`<span><b>${forecast(v)} heads</b></span><span>first picked Jun 1</span>`)}));
 p.replaceWith(box);const strip=[...card.children].find(c=>c.matches('.np-off-strip,.np-off')&&c.compareDocumentPosition(go)&4);box.after(go);
 const more=card.querySelector('[data-hook=tasks-card-more] span');if(more)more.textContent='Its season, note, skip it';const wait=facts&&[...facts.children].find(f=>/wait/i.test(f.textContent))?.querySelector('b')?.textContent;
 card.querySelector('.np-off-strip')&&(e=>{while(e.parentElement!==card)e=e.parentElement;e.remove()})(card.querySelector('.np-off-strip'));facts?.remove();for(const c of card.querySelectorAll('.np-to-map'))c.remove();
 const say=[...card.querySelectorAll('.np-off *')].find(e=>e.children.length===0&&/^Put off to$/.test(e.textContent.trim()));if(say&&wait){say.style.cssText='display:flex;justify-content:space-between';say.innerHTML=`<span>Put off to</span><span style="color:${/no/.test(wait)?'var(--np-hot-ink)':'var(--np-g4)'}">${/no/.test(wait)?'Can’t wait any longer':'Can wait '+wait}</span>`}
 for(const c of box.children)c.draw();return box}
/** Scout's large job, with the same bed in it. */
function bigBed(src,ph){if(src)photo(src);const t=[...document.querySelectorAll('h1,h2,h3,b,strong,p')].filter(e=>e.offsetParent&&e.textContent.trim()==='Plant out Marsh Spire'&&e.getBoundingClientRect().height>24).sort((a,b)=>parseFloat(getComputedStyle(b).fontSize)-parseFloat(getComputedStyle(a).fontSize))[0];const words=t.parentElement;for(const i of document.querySelectorAll('img'))if(src&&i.offsetWidth>100)i.src=src;
 const host=document.createElement('div');host.className='wi wi-big';host.style.cssText='margin-top:12px';host.innerHTML='<div class="wi-bed" style="cursor:default"></div>';words.append(host);const o={n:60,rows:2,per:ph?3:1.5,max:ph?34:40};
 const n=[...words.querySelectorAll('*')].find(e=>!e.children.length&&/^60 plants?$/.test(e.textContent.trim()));
 const put=v=>{const b=host.firstChild;b.innerHTML=bedSvg(b.clientWidth,{...o,bare:'#dfe6de'},v)[0];if(n)n.textContent=v===60?'60 plants':v+' of 60 plants'};put(60);window.scoutBed=put;
 const $=k=>document.querySelector(`[data-hook=guide-${k}]`);
 window.heardIt=()=>{const h=$('heard'),box=h.parentElement;[...box.children].forEach(c=>c.hidden=c!==h);h.hidden=false;h.textContent='Only 40 went in'};
 window.backIt=()=>{const h=$('heard');h.hidden=true;[...h.parentElement.children].forEach(c=>c.hidden=c===h||/sg-wait/.test(c.className));$('ask').textContent='Save 40 of the 60?';const k=[...h.parentElement.querySelectorAll('button')].filter(b=>b.offsetParent);k[0].textContent='No';k[k.length-1].textContent='Yes, 40 planted'}}
/** A finished job recorded at two times is two lines, each with its own Undo. */
function twins(name,list){const all=[...document.querySelectorAll('#tkRows .np-do')].filter(r=>r.querySelector('.np-did')&&r.textContent.includes(name));const row=all[0];for(const x of list){const c=row.cloneNode(true);c.querySelector('.np-which')?.remove();c.querySelector('.np-do-name small').textContent=x.where;row.before(c)}row.remove();const f=document.querySelector('[data-hook=tasks-done-fold]');if(f)f.firstChild.textContent=f.firstChild.textContent.replace(/^1 done/,'2 done')}
/** The planting's own card: the same bed, holding what was recorded. */
function onCard(n,v){const c=document.querySelector('[data-hook=card-count]'),box=c.closest('label,.card-count')||c;const w=document.createElement('div');w.style.cssText='display:grid;gap:12px;grid-column:1/-1;width:100%;padding:8px 0 4px';const k=document.createElement('button');k.type='button';k.style.cssText='display:none;height:48px;border:0;border-radius:12px;background:var(--np-g4);color:#fff;font:600 16px/20px var(--np-face)';
 const el=control({n,rows:2,per:3,v,on:x=>{k.style.display=x===v?'none':'block';k.textContent='Save '+x}});w.append(el,k);box.replaceWith(w);w.scrollIntoView({block:'center'});el.draw()}
Object.assign(window,{twins,onCard,bigBed,control,wentCard,photo,bedSvg});
