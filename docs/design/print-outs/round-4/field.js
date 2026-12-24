/* The Field sheet, round 4. Page one is the day: the gardens with work, then one row a bed. A bed with several varieties, and a line of
   towers with several, has a page of its own. The number in black is always the bed's own number, on the drawing and in the list. */
const isTower=g=>/Tower/.test(g),isPot=s=>String(s.bed).length>3;
const SAME=/^(lettuce|basil|kale|parsley|cilantro|fennel|garlic|broccoli|chard|spinach|arugula|cosmos|yarrow|asparagus|celery|kohlrabi|asian eggplant|eggplant|sorghum|flower mix|corn)$/i;
/* the crop as the crew says it: "Tomato (Cherry)" is cherry tomatoes, "Onion (bulb)" is onions */
function plain(c){const m=c.match(/^(.*?) \((.*)\)$/);let n=m?m[1]:c;if(m&&/cherry|grape/i.test(m[2]))n=m[2].toLowerCase()+' '+n.toLowerCase();n=n.toLowerCase().replace(/^(asian|swiss|chinese)/,x=>x[0].toUpperCase()+x.slice(1));
 if(SAME.test(n)||/s$/.test(n))return n;return/(ch|sh|x|o)$/.test(n)?n+'es':/[^aeiou]y$/.test(n)?n.slice(0,-1)+'ies':n+'s'}
const inches=n=>`${nf(n,1)} in apart`;
/* one record a row: garden, bed (or beds), job, the line under it, amount; `page` when the row has a page of its own */
function fieldRows(F,off={}){const W=F.field[F.today].beds.filter(b=>!(off.towers&&isTower(b.bed[0]))&&!(off.crates&&/Crate|Potted/.test(b.bed[0]))),J=F.jobs.filter(j=>j.section==='plant'),R=[],key=b=>b.join('|');
 for(const b of W.filter(b=>!isTower(b.bed[0]))){const base={ids:[b.id],g:b.bed[0],n:b.bed[1]},pls=J.flatMap(j=>j.beds.map((x,k)=>({j,x,sp:j.spec[k]}))).filter(m=>key(m.x)===key(b.bed)),
  sow=F.direct.flatMap(l=>l.beds.filter(x=>key(x.bed)===key(b.bed)).map(x=>({l,x})));
  [...new Set(F.outs.filter(o=>o.id===b.id).map(o=>`${o.kind==='clears-at-harvest'?'Clear':'Pull out'} ${plain(o.crop)}`))].forEach(job=>R.push({...base,job}));
  if(pls.length>1){const c=[...new Set(pls.map(m=>plain(m.j.crop)))],same=c.length===1||c.every(x=>/tomatoes$/.test(x));R.push({...base,job:`Plant ${same?(c.length===1?c[0]:'tomatoes'):`${pls.length} varieties`}`,sub:same?pl(pls.length,'variety','varieties'):'',amt:`${nf(pls.reduce((n,m)=>n+m.sp.plants,0))} ${pls.some(m=>/pieces/.test(m.j.how))?'pieces':'plants'}`,page:{kind:'bed',list:pls}})}
  else pls.forEach(({j,sp})=>R.push({...base,job:`Plant ${plain(j.crop)}`,sub:[j.name===j.crop?'':esc(j.name),pl(sp.rows,'row'),inches(sp.inRow)].filter(Boolean).join(', '),amt:`${nf(sp.plants)} ${/pieces/.test(j.how)?'pieces':'plants'}`}));
  if(sow.length>1&&new Set(sow.map(s=>s.l.crop)).size===1)R.push({...base,job:`Sow ${plain(sow[0].l.crop)}`,sub:sow.map(s=>esc(s.l.variety)).join(', '),amt:`${nf(sow.reduce((n,s)=>n+s.x.ft,0))} ft`});
  else sow.forEach(({l,x})=>R.push({...base,job:`Sow ${plain(l.crop)}`,sub:[esc(l.variety),pl(x.rows||1,'row'),`${nf(x.amount)} seeds`].filter(Boolean).join(', '),amt:`${nf(x.ft)} ft`}));
  const st=b.jobs.filter(x=>/^Start picking/.test(x.what));if(st.length)R.push({...base,job:`Start picking ${[...new Set(st.map(x=>plain(x.what.replace('Start picking ',''))))].join(', ')}`,sub:esc(st.map(x=>x.amount.split(' · ')[0]).filter(Boolean).join(', '))})}
 const T=W.filter(b=>isTower(b.bed[0]));for(const g of new Set(T.map(b=>b.bed[0]))){const t=T.filter(b=>b.bed[0]===g).map(b=>({b,m:J.find(j=>j.beds.some(x=>key(x)===key(b.bed))),out:b.jobs.some(x=>/^Pull out/.test(x.what))})),one=new Set(t.map(x=>x.m&&x.m.name)).size===1,m=t[0].m,per=m?m.spec[0].plants:0,did=t.every(x=>x.out)?'Pick and replant':'Plant';
  if(!m){t.forEach(x=>R.push({ids:[x.b.id],g,n:x.b.bed[1],job:x.b.jobs[0].what}));continue}
  R.push({ids:t.map(x=>x.b.id),g,n:span(t.map(x=>x.b.bed[1])),job:one?`${did} ${plain(m.crop)}`:did,sub:one?`${esc(m.name)}${t.length>1?`, ${per} a tower`:''}`:pl(new Set(t.map(x=>x.m.name)).size,'variety','varieties'),amt:`${nf(t.reduce((n,x)=>n+x.m.spec[0].plants,0))} plants`,page:one?null:{kind:'tower',list:t,did}})}
 return R}
const tag=n=>/^[\d–, ]+$/.test(String(n))?`<i class="no">${n}</i>`:'<i class="no sq"></i>';
/* every garden level, its beds as they lie on the farm; one height, so they stand in rows */
function groundOf(l){l=l.slice().sort((a,b)=>String(a.bed).localeCompare(String(b.bed),undefined,{numeric:true}));
 if(l.some(isPot))return{kind:'pot',l};if(isTower(l[0].garden))return{kind:'tower',l};
 const r=(l[0].rot-90*Math.round(l[0].rot/90))*Math.PI/180,P=l.map(s=>({s,x:s.x*Math.cos(r)+s.y*Math.sin(r),y:s.y*Math.cos(r)-s.x*Math.sin(r),len:Math.max(s.W,s.L)}));
 let dx=[],dy=[];P.forEach((p,i)=>{if(i){dx.push(Math.abs(p.x-P[i-1].x));dy.push(Math.abs(p.y-P[i-1].y))}});const md=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],up=l.length>1?md(dx)>md(dy):l[0].orient!=='EW',A=up?'x':'y',B=up?'y':'x',lanes=[];
 P.slice().sort((a,b)=>a[B]-b[B]).forEach(p=>{const q=lanes[lanes.length-1];if(q&&p[B]-q[q.length-1][B]<p.len*.6)q.push(p);else lanes.push([p])});
 return{kind:up?'up':'flat',l,lanes:lanes.map(q=>{const lo=Math.min(...q.map(p=>p[B]-p.len/2)),hi=Math.max(...q.map(p=>p[B]+p.len/2));return q.sort((a,b)=>a[A]-b[A]).map(p=>({s:p.s,a:(p[B]-p.len/2-lo)/(hi-lo),z:(p[B]+p.len/2-lo)/(hi-lo)}))})}}
const PADT=6.5,NAMEH=19,GAPX=12,GAPY=13;
function gardens(F,R,budget){const on=new Set(R.flatMap(r=>r.ids)),by=new Map();F.shapes.forEach(s=>{if(!by.has(s.garden))by.set(s.garden,[]);by.get(s.garden).push(s)});
 const G=[...new Set(R.map(r=>r.g))].map(n=>({n,...groundOf(by.get(n))})),most=g=>g.lanes?Math.max(...g.lanes.map(q=>q.length)):0;
 const nat=(g,p)=>{const nm=g.n.length*6.6+4;return Math.max(nm,g.kind==='up'?most(g)*p+PADT*2:g.kind==='tower'?g.l.length*Math.min(p,30)+PADT*2:g.kind==='pot'?150:g.lanes.length*(g.lanes.length>1?74:104)+(g.lanes.length-1)*7+PADT*2)};
 const pack=p=>{const rows=[];for(const g of G){const w=nat(g,p),q=rows[rows.length-1];if(q&&q.w+GAPX+w<=522){q.g.push(g);q.w+=GAPX+w}else rows.push({g:[g],w})}return rows};
 const need=r=>r.g.every(g=>g.kind==='tower')?34:Math.max(64,...r.g.map(g=>g.kind==='flat'?most(g)*15+PADT*2:g.kind==='up'?g.lanes.length*46+PADT*2:0));
 const size=rows=>rows.reduce((n,r)=>n+need(r)+NAMEH,0)+(rows.length-1)*GAPY;const top=G.length===1?52:34,fewest=pack(17).length;let p=top,rows;for(;p>=17;p-=.5){rows=pack(p);if(rows.every(r=>r.w<=522)&&(size(rows)<=budget||rows.length===fewest))break}p=Math.max(17,p);
 const flex=rows.filter(r=>!r.g.every(g=>g.kind==='tower')),spare=Math.max(0,budget-size(rows)),add=flex.length?Math.min(G.length===1?90:44,spare/flex.length):0;let y=0,s='';const f=n=>n.toFixed(2),soil=C('#dcdcdc','#dccdb0'),bedc=C('#fff','#f6f9f5'),wk=C('#000','#1f6b41');
 const bed=(q,x,y,w,h,flat)=>{const o=on.has(q.id),nx=flat?x+(o?14:11):x+w/2,ny=flat?y+h/2+(o?4.700:3.600):y+(o?16:13);return`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="3" fill="${o?wk:bedc}"/>`+(isPot(q)?`<text x="${f(x+9)}" y="${f(y+h/2+4)}" font-size="11.500" font-weight="${o?700:500}" ${o?'style="fill:#fff"':''}>${esc(q.bed)}</text>`:`<text x="${f(nx)}" y="${f(ny)}" text-anchor="middle" font-size="${o?(flat||String(q.bed).length<2?13:Math.min(13,w*.74)).toFixed(1):10}" font-weight="${o?700:500}" letter-spacing="${String(q.bed).length>1?-.5:0}" ${o?'style="fill:#fff"':''}>${q.bed}</text>`)};
 for(const r of rows){const H=need(r)+(flex.includes(r)?add:0),sum=r.w-(r.g.length-1)*GAPX,ex=Math.min(522-(r.g.length-1)*GAPX,sum*(G.length===1&&r.w<330?1:rows.length>1&&r.w<300?1.25:2));let x=0;
  for(const g of r.g){const w=nat(g,p)*ex/sum,t=y+NAMEH;s+=`<text x="${f(x)}" y="${f(y+12)}" font-size="13" font-weight="660" letter-spacing="-.2">${esc(g.n)}</text><rect x="${f(x)}" y="${f(t)}" width="${f(w)}" height="${f(H)}" rx="6" fill="${soil}"/>`;const iw=w-PADT*2,ih=H-PADT*2,X=x+PADT,Y=t+PADT;
   if(g.kind==='tower'){const c=iw/g.l.length;g.l.forEach((q,i)=>{const o=on.has(q.id),z=Math.min(c-3,ih);s+=`<rect x="${f(X+i*c+(c-z)/2)}" y="${f(Y+(ih-z)/2)}" width="${f(z)}" height="${f(z)}" rx="4" fill="${o?wk:bedc}"/><text x="${f(X+i*c+c/2)}" y="${f(Y+ih/2+(o?4.400:3.600))}" text-anchor="middle" font-size="${o?12.5:10}" font-weight="${o?700:500}" letter-spacing="${String(q.bed).length>1?-.5:0}" ${o?'style="fill:#fff"':''}>${q.bed}</text>`})}
   else if(g.kind==='pot'){const c=(ih+3)/g.l.length;g.l.forEach((q,i)=>{s+=bed(q,X,Y+i*c,iw,c-3)})}
   else if(g.kind==='up'){const m=most(g),c=iw/m,lh=(ih-(g.lanes.length-1)*7)/g.lanes.length;g.lanes.forEach((q,j)=>q.forEach((b,i)=>{const bw=Math.min(c-3.4,40);s+=bed(b.s,X+i*c+(c-bw)/2,Y+j*(lh+7)+b.a*lh,bw,(b.z-b.a)*lh)}))}
   else{const m=most(g),c=ih/m,lw=(iw-(g.lanes.length-1)*7)/g.lanes.length;g.lanes.forEach((q,j)=>q.forEach((b,i)=>{const bh=Math.min(c-3.200,26);s+=bed(b.s,X+j*(lw+7)+b.a*lw,Y+i*c+(c-bh)/2,(b.z-b.a)*lw,bh,true)}))}
   x+=w+GAPX}y+=NAMEH+H+GAPY}
 const h=y-GAPY;return{h,html:`<div class="gdn"><svg width="522pt" height="${f(h)}pt" viewBox="0 0 522 ${f(h)}">${s}</svg></div>`}}
const ROWH=40,FHEAD=a=>`<p class="fr fh"><span>Garden</span><span>Bed</span><span class="jo"><span>Job</span><span class="r">${a?'Amount':''}</span></span><span class="r">Done</span></p>`;
const fRow=(r,first,k)=>`<p class="fr${first?' f1':''}"><span class="gn">${first?esc(r.g):''}</span>${tag(r.n)}<span class="jo"><b>${r.job}</b><span class="am">${r.amt||''}</span>${r.sub||r.page?`<small>${r.sub||''}${r.page?`${r.sub?', ':''}<b data-ref="${k}" class="${r.sub?'':'up'}"></b>`:''}</small>`:''}</span>${BX}</p>`;
function field(host,F,off={}){const s=new Sheet(host,'Field',long(F.today),F.farm,PR(F),'fld'),R=fieldRows(F,off),room=s.bd.clientHeight*.75,list=R.length*ROWH+20,left=room-list-30-74;
 if(!R.length){s.add('<p class="none">No field work today.</p>');s.notes('Notes',9);s.end();return s}
 s.add(gardens(F,R,left>=(R.length>8?110:150)?Math.min(left,300):190).html);const HD=FHEAD(R.some(r=>r.amt));s.add(HD);
 R.forEach((r,i)=>{const e=s.add(fRow(r,!i||R[i-1].g!==r.g,i));if(e===s.bd.firstElementChild){{s.bd.prepend(el(HD));const p=s.pages.length;s.pages[p-2].querySelector('.ft').append(el(`<b>${R.length-i} more on page ${p}</b>`))}if(i&&R[i-1].g===r.g){e.classList.add('f1');e.firstElementChild.textContent=r.g}}});
 s.notes('Notes',5);
 R.forEach((r,i)=>{if(!r.page)return;s.page();const n=s.pages.length;host.querySelectorAll(`[data-ref="${i}"]`).forEach(e=>{if(!e.textContent)e.textContent=(e.className?'P':'p')+'age '+n});(r.page.kind==='bed'?bedPage:towerPage)(s,F,r);s.notes('Notes',3)});
 s.end();return s}
const big2=(r,t)=>`<div class="ttl"><h2>${esc(r.g)}</h2>${tag(r.n)}<span class="e">${t}</span></div>`;
/* a seedling from above: two leaves and the next two */
const seedl=(x,y,z,a=0)=>`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a})">${[0,180].map(q=>leafP(0,0,q,z,.36)).join('')}${[90,270].map(q=>leafP(0,0,q,z,.36)).join('')}</g>`;
const from=j=>j.standing&&j.standing[0]?`${cap(j.wool?'sheet':'tray')}${j.standing[0].at.length>1?'s':''} ${j.standing[0].at.length>2?span(j.standing[0].at):j.standing[0].at.join(' and ')}, sown ${sh(j.standing[0].sown)}`:'';
/* a bed with several varieties, drawn as the trays are: to its real length, the feet at its side, each variety beside its own ground */
function bedPage(s,F,r){const q=F.shapes.find(x=>x.id===r.ids[0]),L=q.ft?q.ft[1]:Math.round(q.L*.25),M=r.page.list.map(m=>({...m,f:m.sp.fp})).sort((a,b)=>b.f.a1-a.f.a1||a.f.x0-b.f.x0),H=488,W=168,X=26,k=H/L,f=n=>n.toFixed(2),ns=Math.abs(q.rot)<30&&q.orient!=='EW',top=ns?17:4;let g='';const marks=new Set([0,L]);
 M.forEach((m,i)=>{const{a0,a1,x0,x1}=m.f,y=top+H-a1*k+1,h=(a1-a0)*k-2,x=X+x0*W+1.2,w=(x1-x0)*W-2.4;m.top=y;m.h=h;m.half=x1-x0<.99?(x0<.01?'Left':'Right'):'';marks.add(Math.round(a0*10)/10);marks.add(Math.round(a1*10)/10);
  g+=`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="5" fill="${C(i%2?'#fff':'#ececec',i%2?'#f6f9f5':'#e3eee6')}" stroke="${C('#000','#1f6b41')}" stroke-width=".8"/>`;
  const rows=m.sp.rows,per=Math.round(m.sp.plants/rows),st=h/per,z=Math.max(2.4,Math.min(8.5,st*.44,w/rows*.32));for(let c=0;c<rows;c++)for(let n=0;n<per;n++)g+=seedl(x+w*(c+.5)/rows,y+st*(n+.5),z,45)});
 const ft=[...marks].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>L*.02);
 const svg=`<svg width="${X+W+4}pt" height="${H+top+(ns?18:6)}pt" viewBox="0 0 ${X+W+4} ${H+top+(ns?18:6)}" fill="${C('#000','#1f6b41')}">${ns?`<text x="${X+W/2}" y="10" text-anchor="middle" font-size="11">North</text><text x="${X+W/2}" y="${top+H+14}" text-anchor="middle" font-size="11">South</text>`:''}<rect x="${X-3}" y="${top-3}" width="${W+6}" height="${H+6}" rx="8" fill="${C('#dcdcdc','#dccdb0')}"/>${g}${ft.map(v=>`<text x="${X-8}" y="${f(top+H-v*k+(v===0?-1:v===L?8:3.800))}" text-anchor="end" font-size="11">${nf(v)}</text>`).join('')}</svg>`;
 s.add(big2(r,`${L} ft, ${r.amt}`));
 s.add(`<div class="bp">${svg}<div class="lbs2">${M.map(m=>`<div class="lb2" data-t="${m.top}"><p><b>${esc(m.j.name)}</b>${BX}</p><span>${m.half?`${m.half} side, `:''}${cap(plain(m.j.crop)).replace(/^./,c=>m.half?c.toLowerCase():c)}</span><span>${nf(m.sp.plants)} ${/pieces/.test(m.j.how)?'pieces':'plants'}, ${pl(m.sp.rows,'row')}, ${inches(m.sp.inRow)}</span>${from(m.j)?`<span>${from(m.j)}</span>`:''}</div>`).join('')}</div></div>`,e=>{let y=0;e.querySelectorAll('.lb2').forEach(b=>{y=Math.max(y,+b.dataset.t);b.style.top=y+'pt';y+=b.offsetHeight*.75+8})})}
/* the towers of a line seen from the side; the ones to replant stand full, and the list under them keeps page one's columns */
function towerPage(s,F,r){const l=F.shapes.filter(x=>x.garden===r.g).sort((a,b)=>+a.bed-+b.bed),on=new Set(r.ids),c=522/l.length,H=150;let g='';
 l.forEach((q,i)=>{const x=i*c+c/2,o=on.has(q.id),w=Math.min(9,c*.3),t=7;g+=`<rect x="${x-w/2}" y="6" width="${w}" height="${H}" rx="3" fill="${C('#fff','#f6f9f5')}" stroke="${o?C('#000','#1f6b41'):C('#a4a4a4','#b4c8bc')}" stroke-width=".8"/>`;
  for(let n=0;n<9;n++){const y=16+n*(H-16)/9;if(o)g+=leafP(x+w/2-.5,y+3,-28,c*.33,.34)+leafP(x-w/2+.5,y+3,208,c*.33,.34)}
  g+=o?`<circle cx="${x}" cy="${H+22}" r="11" fill="${C('#000','#1f6b41')}"/><text x="${x}" y="${H+26.500}" text-anchor="middle" font-size="13" font-weight="700" style="fill:#fff">${q.bed}</text>`:`<text x="${x}" y="${H+26}" text-anchor="middle" font-size="11">${q.bed}</text>`});
 s.add(big2(r,r.amt));s.add(`<div class="twp"><svg width="522pt" height="${H+36}pt" viewBox="0 0 522 ${H+36}" fill="${C('#000','#1f6b41')}"><path d="M0 ${H+6}H522" stroke="${C('#000','#b4c8bc')}" stroke-width="1"/>${g}</svg></div>`);
 s.add(`<p class="fr fh tw"><span>Tower</span><span class="jo"><span>${r.page.did}</span><span class="r">Amount</span></span><span class="r">Done</span></p>`);
 const Q=[];r.page.list.forEach(x=>{const z=Q[Q.length-1];if(z&&z.m===x.m)z.b.push(x.b.bed[1]);else Q.push({m:x.m,b:[x.b.bed[1]]})});
 Q.forEach(x=>s.add(`<p class="fr f1 tw">${tag(span(x.b))}<span class="jo"><b>${esc(x.m.name)}</b><span class="am">${nf(x.m.spec[0].plants*x.b.length)} plants</span><small>${cap(plain(x.m.crop))}${from(x.m)?', '+from(x.m).toLowerCase().replace(/sown (.)/,(a,c)=>'sown '+c.toUpperCase()):''}</small></span>${BX}</p>`))}
