/* The Field sheet, round 5. Page one: the gardens with work, then a line a bed. Page two: each spacing of the day once, drawn like a
   builder's plan. A bed with several varieties has a page: the whole bed, and its end close up. All to scale. Points throughout. */
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)},nf=(n,d=0)=>Number(n).toLocaleString('en-US',{maximumFractionDigits:d}),esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'),el=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild},f=n=>(+n).toFixed(2);
const INK={color:false,mark:'dot'},C=(k,c)=>INK.color?c:k,BX='<i class="bx"></i>',BL='<u class="bl"></u>',TW=522;
const isTower=g=>/Tower/.test(g);
const SAME=/^(lettuce|basil|kale|parsley|cilantro|fennel|garlic|broccoli|chard|spinach|arugula|cosmos|bok choy|asparagus|celery|kohlrabi|asian eggplant|eggplant|corn)$/i;
function plain(c){const m=c.match(/^(.*?) \((.*)\)$/);let n=m?m[1]:c;if(m&&/cherry|grape/i.test(m[2]))n=m[2].toLowerCase()+' '+n.toLowerCase();n=n.toLowerCase().replace(/^(asian|swiss|chinese)/,x=>x[0].toUpperCase()+x.slice(1));
 if(SAME.test(n)||/s$/.test(n))return n;return/(ch|sh|x|o)$/.test(n)?n+'es':/[^aeiou]y$/.test(n)?n.slice(0,-1)+'ies':n+'s'}
const leafP=(x,y,a,L,w=.3)=>`<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${L*.25} ${-L*w} ${L*.7} ${-L*w} ${L} 0C${L*.7} ${L*w} ${L*.25} ${L*w} 0 0Z"/>`;
const SPRIG=()=>`<svg viewBox="0 0 20 20" width="14pt" height="14pt" fill="${C('#000','#1f6b41')}"><path d="M10 19.5V8" stroke="${C('#000','#1f6b41')}" stroke-width="1.3" fill="none" stroke-linecap="round"/>${leafP(10,9,-90,8.5)}${leafP(10,14,-150,8)}${leafP(10,14,-30,8)}</svg>`;
class Sheet{constructor(host,F){this.host=host;this.F=F;this.pages=[]}
 page(){const d=dt(this.F.today),p=el(`<section class="pg ${INK.color?'col':''}"><header class="hd"><p class="tp"><b>Field</b><span class="fm">${SPRIG()}${esc(this.F.farm)}</span><span class="pn"></span></p><h1><b>${DAYS[d.getDay()]}</b> ${MON[d.getMonth()]} ${d.getDate()}</h1></header><div class="bd"></div><footer class="ft">Printed ${DAYS[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, 7:00 am</footer></section>`);this.host.append(p);this.pages.push(p);return this.bd=p.querySelector('.bd')}
 end(){this.pages.forEach((p,i)=>p.querySelector('.pn').textContent=`Page ${i+1} of ${this.pages.length}`)}}

/* ---- the plan, as lines ---- */
/* tomatoes whose two rows do not fit at the plan's 48 inches stand 20 apart (his word, December 24). Anything else that does not fit is a line to write on */
const gapOf=(crop,rows,sp,w)=>rows<2?null:sp>0&&(rows-1)*sp<w*12?sp:/tomato/i.test(crop)&&rows===2?20:0;
function lines(F){const by=new Map(F.shapes.map(s=>[s.id,s])),key=b=>b.join('|'),J=F.jobs.filter(j=>j.section==='plant'),R=[];
 for(const b of F.field[F.today].beds){const s=by.get(b.id),w=s.ft?s.ft[0]:4,base={ids:[b.id],g:b.bed[0],ns:[b.bed[1]],s},lay=(crop,rows,sp,inRow)=>({w:w*12,rows,gap:gapOf(crop,rows,sp,w),inRow});
  const pls=J.flatMap(j=>j.beds.map((x,k)=>({j,x,sp:j.spec[k]}))).filter(m=>key(m.x)===key(b.bed)),out=F.outs.filter(o=>o.id===b.id);
  if(isTower(base.g)){const did=out.length?'Pick and replant':'Plant';pls.forEach(m=>R.push({...base,did,v:m.j.name,crop:plain(m.j.crop),n:44,u:'plants',tower:1}));continue}
  [...new Set(out.map(o=>plain(o.crop)))].forEach(c=>R.push({...base,did:'Pull out',crop:c,pull:1}));
  if(pls.length>1){const L=pls.map(m=>{const y=m.sp.layout;return{...m,lay:lay(m.j.crop,y?y.totalRows:m.sp.rows,m.sp.rowSp,m.sp.inRow)}}),same=new Set(L.map(x=>JSON.stringify(x.lay))).size===1;R.push({...base,did:'Plant',v:`${pls.length} varieties`,lay:same?L[0].lay:null,n:pls.reduce((n,m)=>n+m.sp.plants,0),u:'plants',several:L})}
  else pls.forEach(({j,sp})=>R.push({...base,did:'Plant',v:j.name===j.crop?'':j.name,crop:plain(j.crop),lay:lay(j.crop,sp.rows,sp.rowSp,sp.inRow),n:sp.plants,u:/pieces/.test(j.how)?'pieces':'plants'}));
  F.direct.flatMap(l=>l.beds.filter(x=>key(x.bed)===key(b.bed)).map(x=>({l,x}))).forEach(({l,x})=>R.push({...base,did:'Sow',v:l.variety,crop:plain(l.crop),lay:lay(l.crop,x.rows||1,x.rowSp,x.inRow),n:x.amount,u:'seeds'}));
 }
 /* to pull out nothing is measured: beds of one garden and one crop share a line */
 const K=new Map(),O=[];for(const r of R){const k=r.pull?r.g+r.crop:Symbol(),q=K.get(k);if(q){q.ids.push(...r.ids);q.ns.push(...r.ns)}else{K.set(k,r);O.push(r)}}return O}

/* ---- the gardens: cells of one width and one height ---- */
function groundOf(l){l=l.slice().sort((a,b)=>String(a.bed).localeCompare(String(b.bed),undefined,{numeric:true}));if(isTower(l[0].garden))return{kind:'tower',l};
 const r=(l[0].rot-90*Math.round(l[0].rot/90))*Math.PI/180,P=l.map(s=>({s,x:s.x*Math.cos(r)+s.y*Math.sin(r),y:s.y*Math.cos(r)-s.x*Math.sin(r),len:Math.max(s.W,s.L)})),dx=[],dy=[];P.forEach((p,i)=>{if(i){dx.push(Math.abs(p.x-P[i-1].x));dy.push(Math.abs(p.y-P[i-1].y))}});const md=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],up=l.length>1?md(dx)>md(dy):l[0].orient!=='EW',A=up?'x':'y',B=up?'y':'x',lanes=[];
 P.slice().sort((a,b)=>a[B]-b[B]).forEach(p=>{const q=lanes[lanes.length-1];if(q&&p[B]-q[q.length-1][B]<p.len*.6)q.push(p);else lanes.push([p])});
 return{kind:up?'up':'flat',l,lanes:lanes.map(q=>{const lo=Math.min(...q.map(p=>p[B]-p.len/2)),hi=Math.max(...q.map(p=>p[B]+p.len/2));return q.sort((a,b)=>a[A]-b[A]).map(p=>({s:p.s,a:(p[B]-p.len/2-lo)/(hi-lo),z:(p[B]+p.len/2-lo)/(hi-lo)}))})}}
const GAP=16,NAME=17,GY=11,STRIP=26;
/* two gardens across, all beds of a row one height; an odd last one runs the full width; a line of towers is a strip under them */
function ground(F,R,towers){const G=[...new Set(R.map(r=>r.g))].map(n=>({n,...groundOf(F.shapes.filter(s=>s.garden===n))})),most=g=>Math.max(...g.lanes.map(q=>q.length)),rows=[];
 G.filter(g=>g.kind!=='tower').forEach(g=>{const q=rows[rows.length-1];g.need=g.kind==='flat'?most(g)*13+12:g.lanes.length*(g.lanes.length>1?20:34)+(g.lanes.length-1)*5+12;if(q&&q.length<2)q.push(g);else rows.push([g])});
 const out=rows.map(q=>({q,need:Math.max(...q.map(g=>g.need)),wide:q.length===1&&(q[0].kind==='flat'||most(q[0])>8)}));if(towers||!out.length)G.filter(g=>g.kind==='tower').forEach(g=>out.push({q:[g],need:STRIP,wide:true,strip:true}));
 return{out,min:out.reduce((n,r)=>n+r.need+NAME,0)+(out.length-1)*GY}}
function gardens(F,R,H,towers){const on=new Set(R.flatMap(r=>r.ids)),{out,min}=ground(F,R,towers),cw=(TW-GAP)/2,soil=C('#dedede','#d9c3a1'),wk=C('#000','#1f6b41'),edge=C('#777','#b9a27c'),fl=out.filter(r=>!r.strip).length,add=fl?(H-min)/fl:0;let s='',Y=0;
 const box=(x,y,w,hh,num,o,nx,ny,z)=>`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(hh)}" rx="${f(Math.min(w,hh,14)*.25)}" fill="${o?wk:'#fff'}" stroke="${o?wk:edge}" stroke-width=".5"/><text x="${f(nx)}" y="${f(ny+z*.36)}" text-anchor="middle" font-size="${f(z)}" font-weight="${o?720:500}" letter-spacing="${String(num).length>1?-.5:0}" ${o?'style="fill:#fff"':''}>${num}</text>`;
 out.forEach(r=>{const hh=r.need+(r.strip?0:add);r.q.forEach((g,i)=>{const X=i*(cw+GAP),W=r.wide?TW:cw,p=6,T=Y+NAME,iw=W-2*p,ih=hh-2*p;s+=`<text x="${X}" y="${f(Y+11)}" font-size="12" font-weight="660" letter-spacing="-.15">${esc(g.n)}</text><rect x="${X}" y="${f(T)}" width="${f(W)}" height="${f(hh)}" rx="6" fill="${soil}"/>`;
  if(g.kind==='tower'){const c=iw/g.l.length,z=18;g.l.forEach((q,k)=>{const cx=X+p+(k+.5)*c,cy=T+hh/2,o=on.has(q.id);s+=box(cx-z/2,cy-z/2,z,z,q.bed,o,cx,cy,o?11.5:10)})}
  else if(g.kind==='up'){const m=Math.max(...g.lanes.map(q=>q.length)),c=iw/m,lh=(ih-(g.lanes.length-1)*5)/g.lanes.length;g.lanes.forEach((q,j)=>q.forEach((b,k)=>{const o=on.has(b.s.id),bw=Math.min(c-2.8,g.lanes.length>1?60:36),bh=(b.z-b.a)*lh,cx=X+p+(k+.5)*c,y=T+p+j*(lh+5)+b.a*lh;s+=box(cx-bw/2,y,bw,bh,b.s.bed,o,cx,bh<28?y+bh/2:y+11,o?11.5:10)}))}
  else{const m=Math.max(...g.lanes.map(q=>q.length)),c=ih/m,lw=(iw-(g.lanes.length-1)*6)/g.lanes.length;g.lanes.forEach((q,j)=>q.forEach((b,k)=>{const o=on.has(b.s.id),bh=Math.min(c-2,28),cy=T+p+(k+.5)*c,x=X+p+j*(lw+6)+b.a*lw;s+=box(x,cy-bh/2,(b.z-b.a)*lw,bh,b.s.bed,o,x+13,cy,Math.min(o?11.5:10,bh*.95))}))}});Y+=hh+NAME+GY});
 return el(`<div class="gdn"><svg width="${TW}pt" height="${f(H)}pt" viewBox="0 0 ${TW} ${f(H)}">${s}</svg></div>`)}

/* ---- the list ---- */
const tag=ns=>ns.map(n=>`<i class="no${String(n).length>2?' w':''}">${n}</i>`).join('');
const rowsT=l=>l?`<b class="v">${l.rows}</b> ${l.rows>1?'rows':'row'}${l.rows>1?`, <b class="v">${l.gap||BL} in</b>`:''}`:'';
const job=r=>`${r.did} ${r.v?`<b>${esc(r.v)}</b>${r.crop?' '+r.crop:''}`:`<b>${r.crop}</b>`}${r.ref?`, page&nbsp;${r.ref}`:''}`;
function table(R,full){const bw=Math.max(30,...R.map(r=>r.ns.reduce((n,x)=>n+(String(x).length>2?46:23.5),8))),cols=full?`${bw}pt 95pt 71pt 1fr 70pt 26pt`:`${bw}pt 1fr 40pt`;
 const row=(r,last)=>`<p class="r${last?' last':''}" style="grid-template-columns:${cols}"><span>${tag(r.ns)}</span>${full?`<span class="t ro">${rowsT(r.lay)}</span><span class="t">${r.lay?`<b class="v">${r.lay.inRow?nf(r.lay.inRow,1):BL} in</b>`:''}</span>`:''}<span class="t jo">${job(r)}</span>${full?`<span class="t hm">${r.n?`<b>${nf(r.n)}</b><i>${r.u}</i>`:''}</span>`:''}<span class="dn">${BX}</span></p>`;
 const h=[`<p class="r hdr" style="grid-template-columns:${cols}"><span>Bed</span>${full?'<span>Rows</span><span>Plants apart</span>':''}<span>Crop and job</span>${full?'<span class="hm" style="font-size:11pt;display:block">How many</span>':''}<span class="dn">Done</span></p>`];
 return{head:h[0],row,gn:g=>`<p class="r gn"><b>${esc(g)}</b></p>`}}

/* ---- a builder's drawing of a bed's end ---- */
const LN=()=>C('#000','#13241c'),BAND=i=>C(['#c4c4c4','#fff'][i],['#94c5a0','#dbead9'][i]),PL=()=>C('#000','#13301f');
/* a measure: a thin line with a short slanted stroke at each end, its figure beside it, never on the bed */
function chain(at,y,lab,o={}){const v=o.v;let s='';const P=(a,b)=>v?`${f(b)} ${f(a)}`:`${f(a)} ${f(b)}`;s+=`<path d="M${P(at[0]-(o.over??4),y)}L${P(at[at.length-1]+(o.over??4),y)}${at.map(a=>`M${P(a,y-4.5)}L${P(a,y+4.5)}`).join('')}${at.map(a=>`M${P(a-2.6,y+(v?-2.6:2.6))}L${P(a+2.6,y+(v?2.6:-2.6))}`).join('')}" fill="none" stroke="${LN()}" stroke-width=".8"/>`;
 lab.forEach((t,i)=>{if(t==null)return;const m=(at[i]+at[i+1])/2;s+=v?`<text x="${f(y+9)}" y="${f(m+(o.z||14)*.36)}" font-size="${o.z||14}" font-weight="700">${t}</text>`:t===''?`<path d="M${f(m-Math.min(13,(at[i+1]-at[i])/2-3))} ${f(y+20)}H${f(m+Math.min(13,(at[i+1]-at[i])/2-3))}" stroke="${LN()}" stroke-width="1"/>`:`<text x="${f(m)}" y="${f(y+17)}" text-anchor="middle" font-size="${o.z||14}" font-weight="700">${t}</text>`});return s}
/* l: layout; k: points an inch; len: inches of bed shown; the bed's end is at the foot */
function endOf(l,k,len,o={}){const W=l.w*k,H=len*k,gap=l.gap||(l.rows>1?l.w/l.rows:0),e=(l.w-gap*(l.rows-1))/2,xs=[...Array(l.rows)].map((_,i)=>(e+i*gap)*k),bw=Math.min(8,Math.max(3.2,(l.rows>1?gap:20)*.42),Math.max(1.8,1.7*e))*k,st=l.inRow,first=st/2,shown=o.plants||3,y=i=>H-(first+i*st)*k;let s='';
 const cid='c'+(++endOf.n);
 s+=`<defs><clipPath id="${cid}"><rect x="0" y="0" width="${f(W)}" height="${f(H)}"/></clipPath></defs><rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="${C('#fff','#fff')}"/><g clip-path="url(#${cid})">${xs.map((x,i)=>`<rect x="${f(x-bw/2)}" y="-9" width="${f(bw)}" height="${f(H+9-Math.min(first*.4,2)*k)}" rx="${f(Math.min(bw/2,6))}" fill="${BAND(o.half?i:0)}" stroke="${LN()}" stroke-width=".45"/>`).join('')}</g>`;
 /* the cut: a builder's break line; below it the bed's two sides and its end */
 const b=H*0,z=6,m=W/2;s+=`<path d="M0 ${b}V${f(H)}H${f(W)}V${b}" fill="none" stroke="${LN()}" stroke-width="1.5" stroke-linejoin="round"/><path d="M-7 ${b}H${f(m-5)}L${f(m-2)} ${b-z}L${f(m+2)} ${b+z}L${f(m+5)} ${b}H${f(W+7)}" fill="none" stroke="${LN()}" stroke-width=".8"/>`;
 const r=Math.min(3.4,Math.max(2.1,st*k*.16),bw*.36);for(const x of xs)for(let i=0;i<shown&&first+i*st<len-1;i++)s+=INK.mark==='bar'?`<path d="M${f(x-bw/2)} ${f(y(i))}H${f(x+bw/2)}" stroke="${PL()}" stroke-width="2"/>`:`<circle cx="${f(x)}" cy="${f(y(i))}" r="${f(r)}" fill="${PL()}"/>`;
 (o.next||[]).forEach(v=>{s+=`<path d="M0 ${f(H-v*k)}H${f(W)}" stroke="${LN()}" stroke-width="1.5"/><text x="${f(W+9)}" y="${f(H-v*k+4)}" font-size="11.5" font-weight="600">${feet(v/12)}</text>`});
 /* across: edge, row, row, edge */
 const all=Math.min(e,l.rows>1?gap:99)*k>=33,u=v=>nf(v,1)+(all?' in':''),yy=H+13,g=l.gap||'';s+=chain([0,...xs,W],yy,l.gap===0?['',...Array(l.rows-1).fill(''),'']:[u(e),...Array(l.rows-1).fill(u(g)),u(e)],{over:0});
 /* along: from the end to the first plant, then plant to plant */
 const n=Math.min(shown-1,2),pts=[H,...[...Array(n+1)].map((_,i)=>y(i))].reverse();s+=chain(pts,W+13,st*k<14.5?[nf(st,1)+' in',...Array(n).fill(null)]:[...Array(n).fill(nf(st,1)+' in'),nf(first,1)+' in'],{v:1,over:0,z:st*k<20?12:14});
 return{s,W,H,w:W+13+42,h:H+34}}
endOf.n=0;
const title=l=>l.rows>1?`${l.rows} rows, ${l.gap||BL} in. Plants ${nf(l.inRow,1)} in`:`1 row. Plants ${nf(l.inRow,1)} in`;
const HEAD=33+3+6+18+46.5;  /* where a page's body begins */
/* two across, two down: the fold falls between them */
function layPage(S,cells){for(let i=0;i<cells.length;i+=4){const bd=S.page();cells.slice(i,i+4).forEach((c,j)=>{const x=(j%2)*(TW+GAP)/2,y=(j>>1)?396+14-HEAD:12;bd.append(el(`<div class="cell" style="left:${x}pt;top:${y}pt;width:${(TW-GAP)/2}pt">${c}</div>`))})}}
const DH=188;
function layCell(q){const l=q.lay,k=Math.min(4.05,194/l.w),e=endOf(l,k,DH/k);return`<p class="ct"><b>${q.crops.join(', ').replace(/^./,c=>c.toUpperCase())}</b></p><p class="cs">${q.where}</p><svg style="margin-top:14pt" width="${f(e.w)}pt" height="${f(e.h)}pt" viewBox="0 0 ${f(e.w)} ${f(e.h)}">${e.s}</svg>`}
/* a tower from the side: eleven sections, four cups a section (the fourth is behind) */
function towerSvg(parts,H){const sh=(H-28)/11,w=sh*Math.min(1.5,35/sh),cx=w*1.05,st=`stroke="${LN()}" stroke-width=".8" stroke-linejoin="round"`,r=Math.min(2.8,sh*.15);let s='';
 for(let i=0;i<11;i++){const y=i*sh,p=parts&&parts.find(p=>i+1>=p.from&&i+1<=p.to);s+=`<rect x="${f(cx-w/2)}" y="${f(y)}" width="${f(w)}" height="${f(sh)}" fill="${p?BAND(p.t):'#fff'}" ${st}/>`+[-1,0,1].map(d=>{const x=cx+d*w*.62,Y=y+sh*.36,q=sh*.27;return`<path d="M${f(x-q)} ${f(Y)}H${f(x+q)}L${f(x+q*.55-d*q*.5)} ${f(y+sh*.8)}H${f(x-q*.55-d*q*.5)}Z" fill="#fff" ${st}/><circle cx="${f(x)}" cy="${f(Y)}" r="${f(r)}" fill="${PL()}"/>`}).join('')}
 s+=`<path d="M${f(cx-w*.98)} ${f(H-28)}H${f(cx+w*.98)}L${f(cx+w*.8)} ${f(H)}H${f(cx-w*.8)}Z" fill="#fff" stroke="${LN()}" stroke-width="1.3" stroke-linejoin="round"/>`;return{s,sh,w:w*2.05,cx}}
function towerCell(r){const H=DH+34,t=towerSvg(null,H),x=t.w+12;return`<p class="ct"><b>${r.crop.replace(/^./,c=>c.toUpperCase())}</b></p><p class="cs">${esc(r.g)}, tower ${r.ns.join(', ')}</p><svg style="margin-top:14pt" width="240pt" height="${H}pt" viewBox="0 0 240 ${H}">${t.s}${chain([0,H-28],x,[null],{v:1,over:0})}<text x="${x+10}" y="${f((H-28)/2-3)}" font-size="14" font-weight="700">11 sections</text><text x="${x+10}" y="${f((H-28)/2+14)}" font-size="14" font-weight="700">4 plants each</text></svg>`}

/* ---- a bed with several varieties ---- */
const feet=v=>{const t=Math.round(v*12),a=Math.floor(t/12),b=t%12;return b?`${a} ft ${b} in`:`${a} ft`};
function bedPage(S,r){const bd=S.page(),L=r.s.ft[1],wf=r.s.ft[0],H=552,top=58,k=H/L,W=wf*k,X=58,M=r.several.map(m=>({...m,f:m.sp.fp})).sort((a,b)=>a.f.a0-b.f.a0||a.f.x0-b.f.x0),ns=r.s.orient==='NS',l=M[0].lay,half=M.some(m=>m.f.x1-m.f.x0<.99);
 bd.append(el(`<p class="ttl"><b>${esc(r.g)}</b>${tag(r.ns)}<span class="e">${nf(wf,1)} by ${L} ft, ${nf(r.n)} plants</span></p>`));
 const gap=l.gap||l.w/l.rows,e=(l.w-gap*(l.rows-1))/2,bw=Math.max(5,Math.min(9,gap*.42)*k/12);let s=`<rect x="${X}" y="0" width="${f(W)}" height="${H}" fill="${C('#fff','#fff')}"/>`;
 const cuts=[];M.forEach(m=>{const a=H-m.f.a1*k,b=H-m.f.a0*k,rs=m.sp.layout?m.sp.layout.rowStart:0;for(let c=0;c<m.sp.rows;c++)s+=`<rect x="${f(X+(e+(rs+c)*gap)*k/12-bw/2)}" y="${f(a+4)}" width="${f(bw)}" height="${f(b-a-8)}" rx="${f(bw/2)}" fill="${BAND(half?rs+c:0)}" stroke="${LN()}" stroke-width=".45"/>`;cuts.push(m.f.a0);m.mid=(a+b)/2;m.a=a;m.b=b});
 const F0=[...new Set(cuts.map(c=>c<.2?0:c))].concat(L);F0.forEach(v=>{const y=H-v*k;s+=`<path d="M${X-6} ${f(y)}H${f(X+W+(half?0:20))}" stroke="${LN()}" stroke-width="${v===0||v===L?1.4:.9}"/><text x="${X-10}" y="${f(y+(v===L?9:v===0?-1:4))}" text-anchor="end" font-size="11.5" font-weight="600">${feet(v)}</text>`});
 s+=`<rect x="${X}" y="0" width="${f(W)}" height="${H}" fill="none" stroke="${LN()}" stroke-width="1.4"/>`;
 if(ns)s+=`<text x="${f(X+W/2)}" y="-6" text-anchor="middle" font-size="11.5">North</text><text x="${f(X+W/2)}" y="${H+14}" text-anchor="middle" font-size="11.5">South</text>`;
 bd.append(el(`<svg style="position:absolute;left:0;top:${top}pt" width="${f(X+W)}pt" height="${H}pt" viewBox="0 0 ${f(X+W)} ${H}">${s}</svg>`));
 const nx=X+W+20,bx=326,n=M.length,put=(m,y,sw)=>{const c=plain(m.j.crop),t=m.j.standing&&m.j.standing[0]?m.j.standing[0].at:[],tr=t.length?`, tray${t.length>1?'s':''} ${t.join(' and ')}`:'';bd.append(el(`<div class="nm" style="left:${f(nx+(sw!=null?16:0))}pt;top:${f(top+y-(sw!=null?23:23))}pt"><b>${esc(m.j.name)}</b><span>${sw!=null?(sw?'Right row':'Left row'):c.replace(/^./,x=>x.toUpperCase())}</span><span>${m.sp.plants} plants${tr}</span></div>`));bd.append(el(`<i class="bx" style="position:absolute;left:${bx-15}pt;top:${f(top+y-7.5)}pt"></i>`));if(sw!=null)bd.append(el(`<svg style="position:absolute;left:${f(nx)}pt;top:${f(top+y-21)}pt" width="9pt" height="42pt" viewBox="0 0 9 42"><rect x=".4" y=".4" width="8" height="41" rx="4" fill="${BAND(sw)}" stroke="${LN()}" stroke-width=".6"/></svg>`))};
 if(half)M.forEach((m,i)=>put(m,H/2+(i-(n-1)/2)*70,m.sp.layout.rowStart));else M.forEach(m=>put(m,m.mid));
 /* close up: the first stretch, long enough to see where the next variety starts */
 const cx=350,room=TW-cx,ck=(room-56)/l.w,one=half?999:(M[0].f.a1-M[0].f.a0)*12,per=Math.round(M[0].sp.plants/M[0].sp.rows),short=one<90,len=short?Math.round((M[1]?M[1].f.a0:one/12)*12)+10:Math.min(72,L*12),E=endOf(l,ck,len,{half,plants:short?per:3,next:short?[Math.round(M[1].f.a0*12)]:[]});
 bd.append(el(`<div class="cell" style="left:${cx}pt;top:${top}pt"><p style="font-size:16pt;line-height:20pt;font-weight:690;letter-spacing:-.02em;white-space:nowrap">${l.rows} rows, ${l.gap||BL} in</p><p style="font-size:16pt;line-height:20pt;font-weight:690;letter-spacing:-.02em">Plants ${nf(l.inRow,1)} in</p><svg style="margin-top:16pt" width="${f(E.w)}pt" height="${f(E.h)}pt" viewBox="0 0 ${f(E.w)} ${f(E.h)}">${E.s}</svg></div>`))}

/* ---- towers shared by varieties: T=[{n,parts:[{name,crop,from,to}]}] ---- */
function sharedTowers(bd,g,T){const c=TW/T.length,H=430;bd.append(el(`<p class="ttl"><b>${esc(g)}</b>${tag(T.map(t=>t.n))}<span class="e">11 sections, 4 plants each</span></p>`));
 T.forEach((t,i)=>{const x=i*c,ps=t.parts.map((p,k)=>({...p,t:k%2})),q=towerSvg(ps,H),num=[...Array(11)].map((_,k)=>`<text x="14" y="${f((k+.5)*q.sh+4)}" text-anchor="end" font-size="11">${k+1}</text>`).join('');
  const bars=ps.map(p=>`<path d="M${f(20+q.w+5)} ${f((p.from-1)*q.sh+3)}V${f(p.to*q.sh-3)}" stroke="${LN()}" stroke-width="1.6"/>`).join('');
  bd.append(el(`<div class="cell" style="left:${f(x)}pt;top:52pt"><svg width="${f(q.w+30)}pt" height="${H}pt" viewBox="0 0 ${f(q.w+30)} ${H}">${num}<g transform="translate(20 0)">${q.s}</g>${bars}</svg><p style="position:absolute;left:0;top:${H+10}pt;width:${f(40+q.cx*2)}pt;display:grid;place-items:center">${tag([t.n])}</p>${ps.map(p=>`<div class="nm" style="left:${f(q.w+33)}pt;top:${f((p.from-1+p.to)/2*q.sh-23)}pt"><b>${p.name}</b><span>${(p.to-p.from+1)*4} plants</span>${BX.replace('"bx"','"bx" style="margin-top:3pt"')}</div>`).join('')}</div>`))})}
/* ---- a flower crate, 16 by 24 inches, under a net of 6 inch squares; crates stand 2 inches apart ---- */
function crate(bd,g,rows,n){const k=13,W=16*k,H=24*k,X=0,Y=52,P=[2,8,14],Q=[3,9,15,21],c=LN();bd.append(el(`<p class="ttl"><b>${esc(g)}</b>${tag(['1–'+n])}<span class="e">${n} crates alike, ${n*12} plants</span></p>`));let s='',y=0;
 rows.forEach((r,i)=>{s+=`<rect x="0" y="${y*6*k}" width="${W}" height="${r.n*6*k}" fill="${BAND(i%2)}"/>`;r.a=y*6*k;y+=r.n;r.b=y*6*k});
 s+=`<path d="${[-1,5,11,17].map(x=>`M${x*k} -9V${H+9}`).join('')}${[0,6,12,18,24].map(v=>`M${-k-7} ${v*k}H${W+k+7}`).join('')}" stroke="${c}" stroke-width=".7" fill="none"/><rect width="${W}" height="${H}" fill="none" stroke="${c}" stroke-width="2.2"/>`;
 P.forEach(x=>Q.forEach(v=>s+=`<circle cx="${x*k}" cy="${v*k}" r="3.6" fill="${PL()}"/>`));s+=chain([0,...P.map(x=>x*k),W],H+20,['2','6','6','2'],{over:0});
 s+=chain([0,...Q.map(v=>v*k),H],W+k+20,['3 in','6 in','6 in','6 in','3 in'],{v:1,over:0});
 bd.append(el(`<svg style="position:absolute;left:${k+7}pt;top:${Y}pt" width="${W+90}pt" height="${H+45}pt" viewBox="0 0 ${W+90} ${H+45}">${s}</svg>`));
 rows.forEach(r=>bd.append(el(`<div class="nm" style="left:340pt;top:${Y+(r.a+r.b)/2-16}pt"><b>${r.name}</b><span>${r.n*3} plants a crate</span></div>`),el(`<i class="bx" style="position:absolute;right:0;top:${Y+(r.a+r.b)/2-7.5}pt"></i>`)))}

/* ---- a day ---- */
function field(host,F){const S=new Sheet(host,F),R=lines(F);let bd=S.page();const full=R.some(r=>r.lay);
 /* each spacing once */
 const Q=new Map();R.filter(r=>r.lay&&!r.several).forEach(r=>{const k=[r.lay.w,r.lay.rows,r.lay.gap,r.lay.inRow].join(),q=Q.get(k)||{lay:r.lay,crops:[],at:new Map()};if(!q.crops.includes(r.crop))q.crops.push(r.crop);q.at.set(r.g,[...(q.at.get(r.g)||[]),...r.ns]);Q.set(k,q)});
 const cells=[...Q.values()].map(q=>{q.where=[...q.at].map(([g,n])=>`${esc(g)} ${n.join(', ')}`).join('; ');return layCell(q)}),T=R.filter(r=>r.tower);if(cells.length%4&&T.length===1)cells.push(towerCell(T[0]));
 let pn=1+Math.ceil(cells.length/4);R.filter(r=>r.several).forEach(r=>r.ref=++pn);
 const t=table(R,full),G=new Set(R.map(r=>r.g)).size,HH=20,room=792-24-16-HEAD-9-14-22-3,n=R.length;   /* what the drawing and the lines share */
 let tw=true,min=ground(F,R,true).min;if((room-min-G*HH)/n<23.9){tw=false;min=ground(F,R,false).min}   /* on the fullest day a tower is found by its number: the strip goes, the lines keep their air */
 const top=G===1?230:260,want=Math.max(min,Math.min(top,min*1.3)),hh=Math.min(30,Math.max(22.7,(room-want-G*HH)/n),Math.max(22.7,(room-min-G*HH)/n));let mh=Math.max(min,Math.min(top,room-hh*n-G*HH));
 /* the fold falls on a line, not on a bed */
 const at=[];let y=HEAD+9+mh+14+22,g0='';R.forEach(r=>{if(r.g!==g0){at.push(y);y+=HH;g0=r.g}else at.push(y);y+=hh});at.push(y);const near=at.map(v=>396-v).sort((a,b)=>Math.abs(a)-Math.abs(b))[0];if(mh+near>=min&&mh+near<=room-hh*n-G*HH+.1)mh+=near;
 const m=gardens(F,R,mh,tw);bd.append(m);const box=el(`<div style="padding-top:14pt;--h:${f(hh)}pt" class="${hh<26?'tight':''}"></div>`);bd.append(box);box.append(el(t.head));let g='';R.forEach((r,i)=>{if(r.g!==g){box.append(el(t.gn(r.g)));g=r.g}box.append(el(t.row(r,i===R.length-1)))});
 window.info=(window.info||[]).concat(`${F.today}: line ${f(hh)} map ${f(mh)}`);
 layPage(S,cells);R.filter(r=>r.several).forEach(r=>bedPage(S,r));S.end();return S}
