// The printed sheets, laid out page by page as js/traymapview.js does it: a block that does not fit goes to the next page whole.
// Every figure comes from data/*.json, written by the planner's own functions on the made-up farm (gather.py, orders.py).
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)},long=s=>`${DAYS[dt(s).getDay()]}, ${MON[dt(s).getMonth()]} ${dt(s).getDate()}`,sh=s=>`${MON[dt(s).getMonth()].slice(0,3)} ${dt(s).getDate()}`;
const nf=(n,d=0)=>Number(n).toLocaleString('en-US',{maximumFractionDigits:d}),pl=(n,a,b)=>`${nf(n)} ${n===1?a:b||a+'s'}`,BX='<i class="bx"></i>',esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const el=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
let uid=0;const low=s=>/^Asian/.test(s)?s:s.toLowerCase();
/* The look. INK.color is set by build.py; every page is laid out the same way in both. */
const INK={color:false},C=(k,c)=>INK.color?c:k;
const PAL=['#dccd9b','#bf7d6b','#dfbdb2','#977367'],TONE=['a','b','c','d'];
const leafP=(x,y,a,L,w=.3)=>`<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${L*.25} ${-L*w} ${L*.7} ${-L*w} ${L} 0C${L*.7} ${L*w} ${L*.25} ${L*w} 0 0Z"/>`;
const SPRIG=()=>`<svg viewBox="0 0 20 20" width="14pt" height="14pt" fill="${C('#000','#1f6b41')}"><path d="M10 19.500V8" stroke="${C('#000','#1f6b41')}" stroke-width="1.300" fill="none" stroke-linecap="round"/>${leafP(10,9,-90,8.5)}${leafP(10,14,-150,8)}${leafP(10,14,-30,8)}</svg>`;
class Sheet{constructor(host,what,title,farm,printed,cls=''){Object.assign(this,{host,what,title,farm,printed,cls});this.pages=[];this.page()}
 page(){const[a,b]=this.title.includes(', ')?this.title.split(', '):['',this.title],p=el(`<section class="pg ${this.cls} ${INK.color?'col':''}"><header class="hd"><p class="tp"><b>${this.what}</b><span class="fm">${SPRIG()}${esc(this.farm)}</span><span class="pn"></span></p><h1>${a?`<b>${a}</b> ${b}`:`<b>${b}</b>`}</h1></header><div class="bd"></div><footer class="ft">Printed ${this.printed}</footer></section>`);this.host.append(p);this.pages.push(p);this.bd=p.querySelector('.bd');return this.bd}
 fits(){return this.bd.scrollHeight<=this.bd.clientHeight+.5}
 add(h,after){const e=typeof h==='string'?el(h):h;this.bd.append(e);if(after)after(e);if(!this.fits()&&this.bd.children.length>1){e.remove();const l=this.bd.lastElementChild,head=l&&(l.classList.contains('sec')||(e.classList.contains('sign')&&this.bd.children.length>1))?l:null;if(head)head.remove();this.page();if(head)this.bd.append(head);this.bd.append(e)}return e}
 /* what is left of a page is for the pencil: faint lines, from two up */
 notes(w='Notes',max=9,least=2){const n=el(`<div class="nt"><span>${w}</span></div>`);this.bd.append(n);for(let i=0;i<max;i++){n.append(el('<i></i>'));if(!this.fits()){n.lastElementChild.remove();break}}if(n.querySelectorAll('i').length<least){n.remove();return false}return true}
 end(){this.pages.forEach((p,i)=>p.querySelector('.pn').textContent=`Page ${i+1} of ${this.pages.length}`)}}
/* one tray, to its real proportions: 10 by 20 inches outside whatever its cells, so all are one size and the cells change */
function defs(id,s){return INK.color?'':`<defs><pattern id="${id}b" width="${2.5*s}" height="${2.5*s}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#fff"/><rect width="${.62*s}" height="9"/></pattern><pattern id="${id}c" width="${2.7*s}" height="${2.7*s}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#fff"/><circle cx="${1.35*s}" cy="${1.35*s}" r="${.62*s}"/></pattern><pattern id="${id}d" width="9" height="${2.4*s}" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#fff"/><rect width="9" height="${.6*s}"/></pattern></defs>`}
const fillOf=(i,id)=>INK.color?PAL[i%4]:i%4===0?'#dedede':`url(#${id}${TONE[i%4]})`;
function tray(t,o){const id='t'+(++uid),W=o.w,H=W*2,rim=o.big?6:o.wk?2.6:3.6,nw=o.wk?0:o.big?16:13,top=o.big?12:0;
 const sp=[];let c=1;t.parts.forEach((p,i)=>{if(p.from>c)sp.push({from:c,to:p.from-1});sp.push({p,i,from:p.from,to:p.to});c=p.to+1});if(c<=t.rows)sp.push({from:c,to:t.rows});
 const G=o.big?5:o.wk?1.6:3,ih=H-rim*2-(sp.length-1)*G,py=ih/t.rows,px=(W-rim*2)/t.cols,bands=[],f=n=>n.toFixed(2);let y=top+rim,s='';
 sp.forEach(b=>{const y0=y;if(o.wk){const h=py*(b.to-b.from+1);if(b.p||INK.color)s+=`<rect x="${rim}" y="${f(y)}" width="${W-rim*2}" height="${f(h)}" rx="1.300" fill="${b.p?fillOf(b.i,id):'#fff'}" ${INK.color?'':'stroke="#000" stroke-width=".5"'}/>`;y+=h}
  else for(let r=b.from;r<=b.to;r++){const g=o.big?.95:.5,w=px-g*2,h=py-g*2,rx=Math.min(w,h)*.27;
   for(let x=0;x<t.cols;x++){const cx=nw+rim+x*px;s+=`<rect x="${f(cx+g)}" y="${f(y+g)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${b.p?fillOf(b.i,id):'#fff'}" ${INK.color?(b.p?`stroke="#5b4a40" stroke-width="${o.big?.5:.35}"`:''):`stroke="${b.p?'#000':'#a4a4a4'}" stroke-width="${b.p?(o.big?.6:.42):.4}"`}/>`;
    if(o.big&&b.p){const n=Math.min(4,Math.round(o.per(b.p))),R=1.5,X=cx+px/2,Y=y+py/2,q=py*.17,at=n===1?[[0,0]]:n===2?[[-q,0],[q,0]]:n===3?[[-q,q*.8],[q,q*.8],[0,-q]]:[[-q,-q],[q,-q],[-q,q],[q,q]];
     if(!INK.color&&b.i%4)s+=n===1?`<circle cx="${f(X)}" cy="${f(Y)}" r="3.100" fill="#fff"/>`:`<rect x="${f(X-q-2.6)}" y="${f(Y-(n===2?0:q)-2.6)}" width="${f(2*q+5.2)}" height="${f((n===2?0:2*q)+5.2)}" rx="2.600" fill="#fff"/>`;
     s+=at.map(a=>`<circle cx="${f(X+a[0])}" cy="${f(Y+a[1])}" r="${R}" fill="${C('#000','#2a201c')}"/>`).join('')}}
   if(py>=9.6||r===b.from||(r===t.rows&&(b.to-b.from)*py>=9))s+=`<text x="${nw-4}" y="${f(y+py/2+3.1)}" text-anchor="end" font-size="9">${r}</text>`;y+=py}
  bands.push({...b,top:y0-top,bottom:y-top});y+=G});
 const rx=o.big?9:o.wk?3.4:5.5;
 return{bands,H,top,html:`<svg width="${nw+W+1}pt" height="${H+top+1}pt" viewBox="0 0 ${nw+W+1} ${H+top+1}">${defs(id,o.big?1:.82)}${o.big?`<text x="${nw+W/2}" y="8" text-anchor="middle" font-size="9">Stake end</text>`:''}<rect x="${nw+.5}" y="${top+.5}" width="${W-1}" height="${H-1}" rx="${rx}" ${INK.color?'fill="#dde7e1" stroke="#b4c8bc" stroke-width=".7"':`fill="#fff" stroke="#000" stroke-width="${o.big?1.1:.8}"`}/>${s}</svg>`}}
const num=t=>t.more?`${t.wool?'Sheets':'Trays'} ${t.at} to ${t.at+t.more-1} of ${t.of}`:t.wool?`Sheet ${t.at} of ${t.of}`:t.of>1?`Tray ${t.at} of ${t.of}`:'',size=t=>`${t.cells}-cell ${t.wool?'sheet':'tray'}`;
/* a label starts level with its first row and is pushed down only where rows are few; the bar beside the tray holds it to its rows */
function place(box,H){const a=[...box.querySelectorAll('.lb')].map(e=>({e,top:+e.dataset.t,h:e.offsetHeight*.75}));let y=0;for(const x of a){x.top=Math.max(x.top,y);y=x.top+x.h+1}let f=H;for(let i=a.length-1;i>=0;i--){if(a[i].top+a[i].h>f)a[i].top=Math.max(0,f-a[i].h);f=a[i].top-1}y=0;for(const x of a){x.top=Math.max(x.top,y);y=x.top+x.h+1;x.e.style.top=x.top+'pt';const b=x.e.previousElementSibling;if(b&&b.classList.contains('br')){const t=parseFloat(b.style.top),z=t+parseFloat(b.style.height),n=Math.max(t,x.top+15);if(z-n<3)b.remove();else{b.style.top=n+'pt';b.style.height=z-n+'pt'}}}box.style.height=Math.max(H,y)+'pt'}
const rowsT=(a,b)=>a===b?`row ${a}`:`rows ${a}–${b}`,cap=s=>s[0].toUpperCase()+s.slice(1),run=(t,p)=>p.before?`carries on from ${t.wool?'sheet':'tray'} ${t.at-1}`:p.after?`goes on in ${t.wool?'sheet':'tray'} ${t.at+1}`:'';
const uses=(d,key)=>d.lines.find(l=>l.key===key);
const crops=t=>t.crops.map((c,i)=>i?low(c):c).join(' and ');
const bar=b=>b.bottom-b.top<19?'':`<i class="br" style="top:${b.top+15.5}pt;height:${b.bottom-b.top-16.5}pt;${INK.color?`background:${PAL[b.i%4]}`:''}"></i>`;
const lots=n=>`<span class="g">${'<i class="lt"></i>'.repeat(n)}</span>`;
function big(t,d,u){const v=tray(t,{big:1,w:118,per:p=>uses(d,p.key).perCell}),mix=t.crops.length>1;
 return{v,html:`<div class="tr"><p class="th"><b>${esc(crops(t))}</b><span class="e">${u?num(t):`${t.cells} cells, ${t.rows} by ${t.cols}${num(t)?', '+num(t).toLowerCase():''}`}</span></p><div class="tb">${v.html}<div class="lbs" style="margin-top:${v.top}pt">${v.bands.map((b,k)=>b.p?`${bar(b)}<div class="lb" data-t="${b.top}"><i class="bx"></i><b class="n">${esc(b.p.name)}</b><span>${nf(b.p.amount)} seeds, ${nf(uses(d,b.p.key).perCell,1)} a cell</span><span>${cap(rowsT(b.from,b.to))}${mix?', '+low(b.p.crop):''}</span>${t.more?`${lots(t.more)}<span>${t.more} alike, ${nf(b.p.amount*t.more)} seeds in all</span>`:run(t,b.p)?`<span>${cap(run(t,b.p))}</span>`:''}</div>`:`<div class="lb em" data-t="${b.top}"><span>${cap(rowsT(b.from,b.to))} empty</span></div>`).join('')}</div></div></div>`}}
function small(t,d,u,hd){const v=tray(t,{w:52});
 return{v,html:`<div class="tr mi"><p class="th"><b>${size(t)}</b><span>${t.more?t.at+' to '+(t.at+t.more-1)+' of '+t.of:t.of>1?t.at+' of '+t.of:''}</span>${hd?'<i>Rows</i><i>A cell</i><i>Seeds</i>':''}</p><div class="tb">${v.html}<div class="lbs">${v.bands.map(b=>{if(!b.p)return`<div class="lb em" data-t="${b.top}"><span>${cap(rowsT(b.from,b.to))} empty</span></div>`;const u=uses(d,b.p.key),short=u.onHand<u.want;return`${bar(b)}<div class="lb" data-t="${b.top}"><i class="bx"></i><b class="n">${esc(b.p.name)}</b><span class="q">${b.from===b.to?b.from:b.from+'–'+b.to}</span><span class="q">${nf(u.perCell,1)}</span><b class="q">${nf(b.p.amount)}</b><small>${esc(b.p.crop)}${short?`, have ${nf(u.onHand)}`:''}</small>${t.more?lots(t.more):''}</div>`}).join('')}</div></div></div>`}}
const alike=l=>l.reduce((a,t)=>{const q=a[a.length-1],f=x=>x.parts.length===1&&!x.emptyFrom;if(q&&f(q)&&f(t)&&q.parts[0].key===t.parts[0].key){q.more=(q.more||1)+1;return a}a.push({...t});return a},[]).flatMap(t=>t.more===2?[{...t,more:0},{...t,more:0,at:t.at+1}]:[t]);
const uniform=l=>l.every(t=>t.cells===l[0].cells);
const pairs=(s,list,make,d,gap)=>{const u=uniform(list);list=alike(list);for(let i=0;i<list.length;i+=2){const a=[make(list[i],d,u,!i)];if(list[i+1])a.push(make(list[i+1],d,u,!i));s.add(`<div class="trs" style="margin-bottom:${gap}pt">${a.map(x=>x.html).join('')}</div>`,e=>e.querySelectorAll('.lbs').forEach((b,k)=>place(b,a[k].v.H)))}};
const stakes=d=>d.trays.reduce((n,t)=>n+t.parts.length,0)+d.live.reduce((n,l)=>n+l.trays,0);
const liveB=(d,s)=>`<div class="live ${s||''}">${d.live.map(l=>`<p>${lots(l.trays)}<span><b>${esc(l.name)}</b><br>${pl(l.trays,'tray')}</span></p>`).join('')}</div>`;
const sec=(t,x,e)=>`<div class="sec"><h2>${t}</h2>${x?`<span>${x}</span>`:''}${e?`<span class="e">${e}</span>`:''}</div>`,whose=D=>D.live[0].demand?'for '+esc(D.live[0].demand.replace(/ · .*/,'')):'';
const sizesT=m=>m.sizes.map(z=>[z.n,`${z.cells}-cell ${z.wool?(z.n===1?'sheet':'sheets'):(z.n===1?'tray':'trays')}`]);
const sign=(...a)=>`<div class="sign">${a.map(x=>`<span>${x[0]}</span><i style="flex:${x[1]}"></i>`).join('')}</div>`,STOP='Stopped early? Draw a line where you stopped.';
const PR=f=>`${DAYS[dt(f.today).getDay()]}, ${MON[dt(f.today).getMonth()]} ${dt(f.today).getDate()}, ${dt(f.today).getFullYear()}, 7:00 am`;
const readyL=(D,L)=>[...sizesT(D.mat),L?[L,L===1?'live tray':'live trays']:0,D.bags?[D.bags,`${D.bags===1?'bag':'bags'} of mix`]:0,[stakes(D),'stakes']].filter(Boolean);
const seedL=D=>D.mat.seeds.map(x=>{const u=uses(D,x.key);return{...x,hand:u.onHand,sh:Math.max(0,u.want-u.onHand)}});
/* Sow, way A: the timetable. What to bring out and the seed across the top, the trays two by two */
function seedsB(D){const S=seedL(D),two=S.length>4,h=two?Math.ceil(S.length/2):S.length;
 return`<div class="seeds">${(two?[0,1]:[0]).map(k=>`<div><p class="h"><i></i><i>Seed</i><i>Sow</i><i>Have</i><i>Short</i></p>${S.slice(k*h,k?undefined:h).map(x=>`<p>${BX}<b>${esc(x.name)}</b><span>${nf(x.amount)}</span><span>${nf(x.hand)}</span><b class="sh">${x.sh?nf(x.sh):''}</b></p>`).join('')}</div>`).join('')}</div>`}
function sowFull(host,F,off={}){const D=pick(F,off),s=new Sheet(host,'Sow',long(F.today),F.farm,PR(F)),L=D.live.reduce((n,l)=>n+l.trays,0);
 s.add(`<div class="rdy"><div class="strip">${readyL(D,L).map(z=>`<p>${BX}<b>${z[0]}</b><span>${z[1]}${/bag/.test(z[1])?`, ${nf(D.mix,1)} cu ft`:''}</span></p>`).join('')}</div>${seedsB(D)}</div>`);
 const P=D.trays.filter(t=>!t.wool),R=D.trays.filter(t=>t.wool),g=l=>uniform(l)?`${l[0].cells} cells, ${l[0].rows} rows of ${l[0].cols}`:'';
 if(P.length){s.add(sec('Trays',g(P),STOP));pairs(s,P,big,D,21)}
 if(D.live.length)s.add(`<div>${sec('Live trays',whose(D))}${liveB(D)}</div>`);
 if(R.length){if(P.length||D.live.length){const l=s.bd.lastElementChild.getBoundingClientRect(),b=s.bd.getBoundingClientRect();if((b.bottom-l.bottom)*.75<300){s.notes();s.page()}}s.add(sec('Rockwool sheets',g(R),STOP));pairs(s,R,big,D,21)}
 if(!R.length)s.notes('Notes',6);s.add(sign(['Sown by',2],['Time',1],...(R.length?[['Notes',4]]:[])));s.end();return s}
/* Sow, way B: the seed packet. One column that lists, one that shows; a drawing of the plant; names larger still */
const wf=s=>s.replace('<path','<path fill="#fff"');
const DRAW={
 herb:()=>{let s='<path d="M20 47V22M20 38 9 26M20 38 31 26M20 30 13 16M20 30 27 16"/>';for(const[x,y]of[[20,15],[8,21],[32,21],[12,9],[28,9]])for(const a of[-150,-90,-30])s+=wf(leafP(x,y+4,a,7,.34));return s},
 basil:()=>{let s='<path d="M20 47V8"/>';for(const[y,L]of[[36,17],[24,14],[13,9]])for(const a of[-28,208])s+=wf(leafP(20,y,a,L,.36))+`<path d="M20 ${y}l${(Math.cos(a*Math.PI/180)*L*.75).toFixed(1)} ${(Math.sin(a*Math.PI/180)*L*.75).toFixed(1)}"/>`;return s+wf(leafP(20,9,-90,8,.36))},
 lettuce:()=>{const w=(r,n,ry)=>{let d='';for(let i=0;i<=n*6;i++){const a=Math.PI+i/(n*6)*Math.PI,q=r+Math.sin(i/6*Math.PI*2)*1.3;d+=(i?'L':'M')+(20+Math.cos(a)*q).toFixed(1)+' '+(38+Math.sin(a)*q*ry).toFixed(1)}return`<path fill="#fff" d="${d}C36 46 27 48 20 48S4 46 ${20-r} 38Z"/>`};return w(18,9,1.5)+w(13,7,1.35)+w(8,5,1.2)+'<path d="M20 47V32M14 46 10 32M26 46l4-14"/>'},
 snap:()=>{let s='<path d="M20 48V6"/>';for(let i=0;i<6;i++){const y=34-i*5.4,r=5.6-i*.65;for(const d of[-1,1])s+=`<path fill="#fff" d="M20 ${y}c${d*r*.4} ${-r} ${d*r*1.8} ${-r*.9} ${d*r*1.7} .4c${d*.3} ${r*.9} ${-d*r*1.1} ${r*.9} ${-d*r*1.7} -.4Z"/>`}return s+wf(leafP(20,46,-35,13,.16))+wf(leafP(20,46,215,13,.16))}};
const drawOf=c=>/Basil/.test(c)?'basil':/Lettuce/.test(c)?'lettuce':/Snap/.test(c)?'snap':'herb',plant=(c,h)=>`<svg class="pl" viewBox="0 0 40 50" width="${h*.8}pt" height="${h}pt" fill="none" stroke="${C('#000','#1f6b41')}" stroke-width="${(50/h*.75).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round">${DRAW[drawOf(c)]()}</svg>`;
function sowPacket(host,F){const D=pick(F,{}),s=new Sheet(host,'Sow',long(F.today),F.farm,PR(F),'pk'),L=D.live.reduce((n,l)=>n+l.trays,0),S=seedL(D);
 const mk=(t,w)=>{const v=tray(t,{big:1,w,per:p=>uses(D,p.key).perCell}),mix=t.crops.length>1;return`<div class="pt"><p class="th"><b>${esc(crops(t))}</b><span class="e">${num(t)||size(t)}</span></p><div class="tb">${v.html}<div class="lbs" data-h="${v.H}" style="margin-top:${v.top}pt">${v.bands.map(b=>b.p?`${bar(b)}<div class="lb" data-t="${b.top}"><i class="bx"></i>${w>130?plant(b.p.crop,42):''}<b class="n">${esc(b.p.name)}</b><span>${nf(b.p.amount)} seeds, ${nf(uses(D,b.p.key).perCell,1)} a cell</span><span>${cap(rowsT(b.from,b.to))}${mix?', '+low(b.p.crop):''}</span>${w<130?plant(b.p.crop,38):''}</div>`:`<div class="lb em" data-t="${b.top}"><span>${cap(rowsT(b.from,b.to))} empty</span></div>`).join('')}</div></div></div>`},fix=e=>e.querySelectorAll('.lbs').forEach(b=>place(b,+b.dataset.h));
 s.add(`<div class="side"><div><h2>Bring</h2>${readyL(D,L).map(z=>`<p class="r">${BX}<b>${z[0]}</b><span>${z[1]}</span></p>`).join('')}<h2>Seed</h2><p class="r h"><i></i><i></i><i>Sow</i><i>Have</i></p>${S.map(x=>`<p class="r s">${BX}<b>${esc(x.name)}</b><span>${nf(x.amount)}</span><span>${nf(x.hand)}</span></p>`).join('')}<h2>Live trays</h2>${D.live.map(l=>`<p class="r v">${BX}<b>${esc(l.name)}</b><span>${pl(l.trays,'tray')}</span></p>`).join('')}</div><div>${D.trays.filter(t=>!t.wool).map(t=>mk(t,134)).join('')}</div></div>`,fix);
 s.page();s.add(`<div class="four">${D.trays.filter(t=>t.wool).map(t=>mk(t,116)).join('')}</div>`,fix);s.add(sign(['Sown by',2],['Time',1],['Notes',4]));s.end();return s}
/* the nursery's day on one page */
function nurseryOne(host,F,off={}){const D=pick(F,off),s=new Sheet(host,'Nursery',long(F.today),F.farm,PR(F),'nur'),L=D.live.reduce((n,l)=>n+l.trays,0);
 s.add(`<div class="strip">${readyL(D,L).map(z=>`<p>${BX}<b>${z[0]}</b><span>${z[1]}</span></p>`).join('')}</div>`);
 pairs(s,[...D.trays.filter(t=>!t.wool),...D.trays.filter(t=>t.wool)],small,D,12);
 if(L)s.add(`<div>${sec('Live trays',whose(D))}${liveB(D,'s')}</div>`);
 const isT=g=>/Tower/.test(g),J=F.jobs.filter(j=>j.date===F.today&&j.nursery&&!(off.towers&&j.wool)),T=J.filter(j=>j.section==='plant'&&j.beds.some(b=>isT(b[0]))),out=J.filter(j=>!T.includes(j)).map(j=>({n:j.name,c:j.crop.toLowerCase(),w:j.section==='harden'?'harden off':'to '+j.beds.map(b=>b.join(' ')).join(', '),a:j.section==='harden'?pl(j.trays,'tray'):`${nf(j.plants)} plants`}));
 if(T.length)out.push({n:[...new Set(T.map(j=>j.crop))].map((x,i)=>i?x.toLowerCase():x).join(', '),c:'',w:`to ${T[0].beds[0][0]} ${span(T.flatMap(j=>j.beds.map(b=>b[1])))}`,a:pl(new Set(T.flatMap(j=>j.standing.flatMap(x=>x.ids))).size,'sheet')});
 if(out.length)s.add(`<div>${sec('Off the benches')}<div class="also">${out.map(o=>`<p>${BX}<span><b>${esc(o.n)}</b> ${o.c}</span><span>${esc(o.w)}</span><span>${o.a}</span></p>`).join('')}</div></div>`);
 s.add(sign(['Done by',2],['Time',1],['Notes',4]));s.end();return s}
const span=a=>{const n=a.map(Number);if(n.some(isNaN)||n.length<2)return a.join(', ');n.sort((x,y)=>x-y);return n[n.length-1]-n[0]===n.length-1?`${n[0]}–${n[n.length-1]}`:n.join(', ')};
/* features off: what is hidden is left out before anything is laid out, so the page closes up by itself */
function pick(F,off){const d=F.days[F.today],tr=d.trays.filter(t=>!(off.towers&&t.wool)),keys=new Set(tr.flatMap(t=>t.parts.map(p=>p.key))),live=off.live?[]:d.live,mix=(tr.filter(t=>!t.wool).length*F.mixEach.t128)+(off.live?0:F.fill.mix-d.mat.mix);
 return{...d,trays:tr,live,mix,bags:mix>0?Math.ceil(mix/F.bag-1e-9):0,mat:{...d.mat,sizes:d.mat.sizes.filter(z=>!(off.towers&&z.wool)),seeds:d.mat.seeds.filter(x=>keys.has(x.key))}}}
function lines(O){const m=new Map(),K=O.orders.slice().sort((a,b)=>a.name.localeCompare(b.name));K.forEach((o,k)=>o.lines.forEach(l=>{const key=l.name+'|'+(l.variety||'');if(!m.has(key))m.set(key,{name:l.name,row:l.row,unit:l.unit,v:l.variety||'',t:0,c:K.map(()=>0)});const r=m.get(key),n=(l.approved??l.requested)/1000;r.t+=n;r.c[k]+=n}));
 const L=[...m.values()].sort((a,b)=>a.name.localeCompare(b.name)||(a.v===''?1:b.v===''?-1:a.v.localeCompare(b.v)));L.forEach(r=>{r.beds=O.beds.filter(b=>b.crop===r.row&&(!r.v||b.variety===r.v)).sort((a,b)=>a.order-b.order);r.many=new Set(O.beds.filter(b=>b.crop===r.row).map(b=>b.variety)).size>1});return{K,L}}
const unit=(n,u)=>u==='lb'?'lb':u==='bunch'?(n===1?'bunch':'bunches'):n===1?u:u+'s';
function pack(host,F,O,off={}){const{K,L:L0}=lines(O),L=off.crates?L0.filter(r=>r.beds.some(b=>!/Crate/.test(b.garden))):L0,s=new Sheet(host,off.orders?'Pick':'Pick and pack',long('2027-07-30'),F.farm,'Friday, July 30, 2027, 6:00 am'),k=off.orders?[]:K;
 const bedsT=r=>{const g=new Map();r.beds.filter(b=>!(off.crates&&/Crate/.test(b.garden))).forEach(b=>{const x=g.get(b.garden)||[];if(!x.includes(b.bed))x.push(b.bed);g.set(b.garden,x)});return[...g].map(([a,b])=>/Crates/.test(b[0])?b.join(', '):`${a} ${b.join(', ')}`).map(x=>x.replace(/ /g,'\u00a0')).join(', ')};
 const cols=`grid-template-columns:${off.orders?'150pt 1fr 84pt 84pt 14pt':`119pt 1fr 73pt 44pt ${k.map(()=>'45pt').join(' ')}`}`;
 s.add(`<div class="pp"><p class="h" style="${cols}"><span>Crop</span><span>Pick from</span><span class="r">Pick</span><span class="pd">Picked</span>${k.map(o=>`<span class="kc">${esc(o.name)}</span>`).join('')}${off.orders?'<i></i>':''}</p>${L.map((r,i)=>{const first=!i||L[i-1].name!==r.name;return`<p class="${first?'c':'m'}" style="${cols}"><span>${first?`<b class="n">${esc(r.name)}</b>`:''}${r.v?`<small>${esc(r.v)}</small>`:r.many?'<small>any variety</small>':''}</span><span>${esc(bedsT(r))}</span><span class="r"><b>${nf(r.t,1)}</b> ${unit(r.t,r.unit)}</span><span class="pd"><i></i></span>${k.map((o,j)=>`<span class="kc">${r.c[j]?`<b>${nf(r.c[j],1)}</b>${BX}`:''}</span>`).join('')}${off.orders?BX:''}</p>`}).join('')}</div>`);
 s.add(sign(['Picked by',2],['Into the cooler at',1],['Notes',3]));
 if(k.length){s.page();for(const[j,o]of k.entries()){const mine=L.filter(r=>r.c[j]);s.bd.append(el(`<div class="slip"><p class="st"><b>${esc(o.name)}</b><span>${esc(o.note||'')}</span></p><p class="su">${long(o.day)}, from ${esc(F.farm)}</p><div class="it">${mine.map(r=>`<p><b>${nf(r.c[j],1)}</b><span>${unit(r.c[j],r.unit)}</span><span><b>${esc(r.name)}</b>${r.v?' '+esc(r.v):''}</span>${BX}</p>`).join('')}</div>${sign(['Packed by',2],['Crates',1],['Received by',2])}</div>`))}}
 s.end();return s}
/* the week on the wall */
function week(host,F,off={}){const s=new Sheet(host,'Week',`${MON[dt(F.wk[0]).getMonth()]} ${dt(F.wk[0]).getDate()} to ${dt(F.wk[6]).getDate()}`,F.farm,PR(F),'wks'),isT=g=>/Tower/.test(g);
 s.add('<div class="wkh"><i></i><span>Nursery</span><span>Field</span></div>');
 const w=(t,x)=>`<p class="wl">${BX}<span><b>${t}</b> ${x}</span></p>`;
 for(const d of F.wk){const D=F.days[d],tr=D.trays.filter(t=>!(off.towers&&t.wool)),J=F.jobs.filter(j=>j.date===d&&!(off.towers&&j.wool)),n=[],f=[],by=new Map();
  tr.flatMap(t=>t.parts).forEach(p=>{const x=by.get(p.crop)||new Set();x.add(p.name);by.set(p.crop,x)});
  if(tr.length){n.push(`<div class="mt">${tr.map(t=>`<span>${tray(t,{w:19,wk:1}).html}${t.cells}</span>`).join('')}</div>`);n.push(w('Sow',[...by].map(([c,v])=>`${c.toLowerCase()}${v.size>1?` (${v.size})`:''}`).join(', ')))}
  if(D.live.length&&!off.live)n.push(w('Live trays',D.live.map(l=>`${l.name.toLowerCase()} ${l.trays}`).join(', ')));
  const h=J.filter(j=>j.section==='harden');if(h.length){const ids=new Set(h.flatMap(j=>j.standing.flatMap(x=>x.ids)));n.push(w('Harden off',`${[...new Set(h.map(j=>j.crop.toLowerCase()))].join(', ')}: ${pl(ids.size,'tray').replace(' ','\u00a0')}`))}
  const P=J.filter(j=>j.section==='plant'),T=P.filter(j=>j.beds.some(b=>isT(b[0]))),T2=new Map();P.filter(j=>!T.includes(j)).forEach(j=>{const k=j.crop+'|'+j.beds.map(b=>b.join(' ')).join(', '),x=T2.get(k)||{c:j.crop,b:j.beds.map(b=>b.join(' ')).join(', '),n:0};x.n+=j.plants;x.u=/pieces/.test(j.how)?' pieces':'';T2.set(k,x)});
  T2.forEach(x=>f.push(w('Plant',`${x.c.toLowerCase()}, ${nf(x.n)}${x.u} in ${esc(x.b)}`)));
  if(T.length){const c=new Map();T.forEach(j=>c.set(j.crop,(c.get(j.crop)||0)+j.beds.length));f.push(w('Plant',`${T[0].beds[0][0]} ${span(T.flatMap(j=>j.beds.map(b=>b[1])))}: ${[...c].map(([a,b])=>`${a.toLowerCase()} ${b}`).join(', ')}`))}
  F.direct.filter(l=>l.date===d).forEach(l=>l.beds.forEach(b=>f.push(w('Sow',`${l.crop.toLowerCase()}, ${b.ft} ft in ${b.bed.join(' ')}`))));
  s.add(`<div class="wk"><p class="d"><b>${dt(d).getDate()}</b><span>${DAYS[dt(d).getDay()].slice(0,3)}</span></p><div>${n.join('')}</div><div>${f.join('')}</div></div>`)}
 if(!s.notes())s.add(sign(['Notes',4]));s.end();return s}
/* stakes for the day's trays; what is left of the sheet is blank stakes for what is added by hand */
function tags(host,F){const D=pick(F,{}),s=new Sheet(host,'Stakes',long(F.today),F.farm,PR(F)),A=[];
 D.trays.forEach(t=>t.parts.forEach(p=>{const x=uses(D,p.key).to[0];A.push({n:p.name,c:p.crop,l:`${sh(F.today)}, out ${sh(x.out)}`,w:`${x.bed.filter(b=>!(/Yard/.test(b))).join(' ')}`})}));
 D.live.forEach(l=>{for(let i=0;i<l.trays;i++)A.push({n:l.name,c:'Live tray',l:sh(F.today),w:l.demand.replace(/ · .*/,'')})});while(A.length%22)A.push(null);
 for(let i=0;i<A.length;i+=22)s.add(`<div class="tgs">${A.slice(i,i+22).map(a=>`<div class="tg">${a?`<b>${esc(a.n)}</b><span>${esc(a.c)}, ${esc(a.w)}</span><span>Sown ${a.l}</span>`:''}</div>`).join('')}</div>`);
 s.end();return s}
