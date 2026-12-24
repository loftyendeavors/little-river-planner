//use figures.js
// Successions, from the beds, round 2. The beds at the left are the live answer: the whole repeating succession stands in them, each sowing numbered.
// The right pane is the control panel, one column in the order he thinks: crop, kind, how much, when, where, then the plantings. One part open at a time.
// Figures: figures.js, worked out of his plan by figures.cjs. This file only draws.
const U=SB.su,FN=SB.beds['Front Field North'],FS=SB.beds['Front Field South'];
const long=s=>s.replace('Jun ','June ').replace('Jul ','July ').replace('Aug ','August ').replace('Sep ','September '),short=s=>s.replace('Front Field ','');
const sown=g=>Object.fromEntries(U.sow.filter(s=>s.g==g).map(s=>[s.num,s])),room=g=>(U.room[g]||[]).map(b=>b.n);
// ---- a garden, in the bed kept on the Map: photo at the head, a word along the bed, its number at the foot. A bed with room is white with a green edge and a plus.
// A sowing of this succession is the dark bed: its number at the head, "Sow Jun 5" along it. thin: on the phone the beds that can't be pressed stand thin
const TN={open:['#fafbf7','#edf0ea'],quiet:['#eadcc4','#e2d1b4'],grow:['#dcebdc','#c4decb'],hold:[C.g4,'#185836']};
const garden=(B,g,{W,w,f,m,thin,mid})=>{const n=B.length,H=20*f+2*m,id='q'+(garden.n=(garden.n||0)+1),S=sown(g),R=room(g),kind=b=>S[b.n]?'hold':R.includes(b.n)?'open':b.now&&b.now.mine?'grow':'quiet',wd=b=>!thin||/hold|open/.test(kind(b))?w:kind(b)=='grow'?mid:thin,gap=(W-2*m-B.reduce((s,b)=>s+wd(b),0))/(n-1);
 let x=m,s=`<defs>${Object.entries(TN).map(([a,c])=>`<linearGradient id="${id}${a}" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}<linearGradient id="${id}s" x2=".6" y2="1"><stop stop-color="#dccab1"/><stop offset="1" stop-color="#cbb591"/></linearGradient></defs><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="12" fill="url(#${id}s)" stroke="#fffefa" stroke-width="2" style="filter:drop-shadow(0 2px 5px #282e1a33)"/>`;
 B.forEach(b=>{const t=kind(b),v=wd(b),y=m,h=b.l*f,q=t!='quiet',cx=x+v/2,cy=y+v/2,d=v-6,ph=t=='grow'?SB.crop.ph:b.now?b.now.ph:b.soon?b.soon.ph:'',big=v>44,
   word=(tt,c,bw)=>v>=36?`<text transform="translate(${cx-(big?6:5)} ${y+v+6}) rotate(90)" style="font:${bw} ${big?16:15}px IS;fill:${c}">${tt}</text>`:'';
  s+=`<rect x="${x}" y="${y}" width="${v}" height="${h}" rx="${v/2}" fill="url(#${id}${t})"${q?' style="filter:drop-shadow(0 1px 2px #543a1666)"':''}${t=='open'?` stroke="${C.g4}" stroke-width="2"`:''}/>`;
  if(v>=20&&ph&&t!='open'&&t!='hold')s+=`<clipPath id="${id}c${b.n}"><circle cx="${cx}" cy="${cy}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${ph}.webp" x="${cx-d/2}" y="${cy-d/2}" width="${d}" height="${d}" clip-path="url(#${id}c${b.n})" preserveAspectRatio="xMidYMid slice"${q?'':' opacity=".5"'}/>`;
  if(t=='open')s+=`<circle cx="${cx}" cy="${cy}" r="${d/2-2}" fill="${C.g1}"/><path d="M${cx-7} ${cy}h14M${cx} ${cy-7}v14" stroke="${C.g4}" stroke-width="2" stroke-linecap="round"/>`;
  if(t=='hold')s+=`<circle cx="${cx}" cy="${cy}" r="${d/2}" fill="#fff"/>${tx(cx,cy+(big?7:6),S[b.n].n,{a:'middle',c:C.g4,b:600,z:big?20:16})}`+word('Sow '+S[b.n].sow,'#fff',600);
  if(t=='grow')s+=word('Picked to '+SB.own[0].e,C.ink,400);
  if(v>=20)s+=tx(cx,y+h-v/2+(big?6:5),b.n,{a:'middle',c:t=='hold'?'#fff':q?C.ink:'#8b7c60',b:q?600:400,z:big?16:13});x+=v+gap});
 return svg(W,H,s)};
// ---- the kinds of succession, as small pictures of beds over the season: pale while it grows, dark while he picks
const KP={week:[[0,0],[1,28],[2,56]],days:[[0,0],[1,16],[2,32]],back:[[0,0],[0,74],[1,8],[1,82]]};
const kpic=(k,z=1)=>{const w=136*z,rh=12*z,g=6*z,G=44*z,P=28*z,id='k'+(kpic.n=(kpic.n||0)+1);return svg(w,3*rh+2*g,`${[0,1,2].map(r=>k=='back'&&r==2?'':`<rect y="${r*(rh+g)}" width="${w}" height="${rh}" rx="${rh/2}" fill="${C.trk}"/>`).join('')}${KP[k].map(([r,x],i)=>`<clipPath id="${id}${i}"><rect x="${x*z}" y="${r*(rh+g)}" width="${Math.min(w-x*z,G+P)}" height="${rh}" rx="${rh/2}"/></clipPath><g clip-path="url(#${id}${i})"><rect x="${x*z}" y="${r*(rh+g)}" width="${G}" height="${rh}" fill="${C.g2}"/><rect x="${x*z+G}" y="${r*(rh+g)}" width="${P}" height="${rh}" fill="${C.g4}"/></g>`).join('')}`)};
const KINDS=[['week','A weekly amount','The same pounds every week. The days apart are found.',`Here: ${U.sow.length} beds, ${U.apart} days apart`],['days','Every so many days','A bed sown on a steady beat. You set the days.',`Here, at 14 days: ${U.kinds.every14.length} beds`],['back','Back to back','A bed sown again the day it clears.',U.kinds.b2b.length>1?`Here: ${U.kinds.b2b.length} sowings in one bed`:'Here: no second sowing before frost']];
// ---- the panel. A line says its present answer and opens in place; one part is open at a time
const line=(l,v,s='',o={})=>`<div class="ln ${o.c||''}"><span class="lb mu">${l}</span>${o.pre||''}<p class="g"><b>${v}</b>${s?`<small>${s}</small>`:''}</p>${o.post||''}${ico(o.open?'u':'d',20,C.mut,2)}</div>`;
const weeksRow=w=>{const n=U.weeks.length,g=4,c=(w-g*(n-1))/n;return`<div class="wk" style="width:${w}px">${U.weeks.map((x,i)=>{const mo=x.d.split(' ')[0],first=!i||U.weeks[i-1].d.split(' ')[0]!=mo;return`<span style="width:${c}px"><i class="mu">${first?mo:''}</i><b class="${x.neu?'nw2':''}">${Math.round(x.v)}</b></span>`}).join('')}</div>`};
const plant=s=>`<div class="pl"><span class="no">${s.n}</span><p class="g"><b>${short(s.bed)}</b><small>open ${s.before} weeks before, ${s.after} after</small></p><p class="r"><b>Sow ${s.sow}</b><small>pick ${span(s.pick)}</small></p>${ico('x',20,C.mut,2)}</div>`;
const span=p=>p[0].split(' ')[0]==p[1].split(' ')[0]?`${p[0]} to ${p[1].split(' ')[1]}`:`${p[0]} to ${p[1]}`;
const fills=`<b class="gr">${U.left?`${SB.gapWeeks-U.left} of ${SB.gapWeeks} empty weeks filled`:`all ${SB.gapWeeks} empty weeks filled`}</b>`;
const L1=()=>line('Crop',SB.crop.name,SB.crop.v,{c:'top',pre:photo(SB.crop.ph,40),post:`<p class="r"><b class="ho">run out ${long(SB.out)}</b><small>${SB.gapWeeks} weeks with none</small></p>`});
const L3=line('How much',`${U.want} lb a week`,`a bed every ${U.apart} days`),L4=line('When',`Pick ${long(U.from)} to ${long(U.to)}`),L5=line('Where','Front Field North','then Front Field South');
const foot=`<div class="cf ft"><p><b>${U.sow.length} beds, ${Math.round(U.lb)} lb</b><small>${usd(U.usd)}</small></p>${k('See on Timeline','q')}${k(`Add ${U.sow.length} plantings`,'go')}</div>`;
const panel=open=>`<article class="cd pn">${L1()}${open=='kind'?`<div class="op"><div class="f sb"><span class="lb mu">Kind</span>${ico('u',20,C.mut,2)}</div><div class="kd">${KINDS.map((q,i)=>`<div class="kc ${i?'':'on'}">${kpic(q[0])}<b>${q[1]}</b><small class="mu">${q[2]}</small><small class="gr">${q[3]}</small></div>`).join('')}</div></div>`:line('Kind',KINDS[0][1],'',{pre:kpic('week',.5)})}${L3}${L4}${L5}
${open=='kind'?line('Plantings',U.sow.length,'',{post:fills}):`<div class="op"><div class="f sb"><span><span class="lb mu">Plantings</span><b>${U.sow.length}</b></span>${fills}</div>${weeksRow(500)}${U.sow.map(plant).join('')}</div>`}<span class="g"></span>${foot}</article>`;
const lg=(B,g)=>`<h4>${g}</h4>${garden(B,g,{W:1078,w:38,f:13.3,m:16})}`;
const left=`<div class="grd">${lg(FN,'Front Field North')}${lg(FS,'Front Field South')}</div>`;
const lapP=open=>lap('Plan',head('Plan',{tabs:['Map','Timeline','Successions'],on:2,keys:k('Kept successions','w')+k('New','w','plus')}),left+panel(open));
// ---- phone: beds first, one garden at a time under the Map's own garden head; the panel is a sheet from the foot
const ph1=`<div class="hd">${k('','sq w','l')}${photo(SB.crop.ph,40)}<h1>${SB.crop.name}<small style="color:${C.hotx};font-weight:600">run out ${long(SB.out)}</small></h1></div>`;
const gh=`<div class="f gh">${k('','sq w','l')}<div class="g"><b class="t20">Front Field North</b><div class="mu">${Object.keys(sown('Front Field North')).length} sowings here</div></div>${k('','sq w','r')}</div>`;
const pgd=garden(FN,'Front Field North',{W:366,w:52,mid:26,thin:10,f:13.4,m:12});
const sum=`<article class="cd sm"><i class="grab"></i><div class="f"><p class="g"><b>${U.want} lb a week, ${U.from} to ${U.to}</b><small class="gr">${U.left?'':'all '}${SB.gapWeeks-U.left} empty weeks filled</small></p>${k('Change','')}</div>${U.sow.map(s=>`<div class="pl"><span class="no">${s.n}</span><p class="g"><b>${short(s.bed)}, sow ${s.sow}</b><small>open ${s.before} weeks before, ${s.after} after</small></p></div>`).join('')}</article>`;
const P1=phone('More',ph1,`${gh}${pgd}<span class="g"></span>${sum}<div class="kr">${k(`Add ${U.sow.length} plantings`,'go')}</div>`);
const P2=phone('More',ph1,`${gh}${pgd}<div class="sheet2"><i class="grab"></i>${line('Crop',SB.crop.name,SB.crop.v)}${line('Kind',KINDS[0][1],'',{post:kpic('week',.5)})}${L3}${L4}${L5}${line('Plantings',U.sow.length,'',{post:fills.replace('empty weeks','weeks')})}<div class="kr">${k(`Add ${U.sow.length} plantings`,'go')}</div></div>`);
board('Successions, from the beds','',sec('',lapP()),sec('',lapP('kind')),sec('',across(P1,P2)));
