//use figures.js
// Successions, from the beds. One crop, one question: "This crop runs out here. Which open bed fills it?"
// The ground leads: his garden, white where a bed is open from the sowing day until the beans are out. The planner's bed is the dark one.
// Figures: figures.js, worked out of his plan by figures.cjs. This file only draws.
const FN=SB.beds['Front Field North'],FS=SB.beds['Front Field South'],[HG,HN]=[SB.best.replace(/ \d+$/,''),+SB.best.match(/\d+$/)[0]],HB=SB.beds[HG].find(b=>b.n==HN);
const cnt=(...gs)=>gs.reduce((n,g)=>n+SB.beds[g].filter(b=>b.st=='open').length,0),long=s=>s.replace('Jun ','June ').replace('Jul ','July ').replace('Aug ','August ').replace('Sep ','September '),short=s=>s.replace('Front Field ','');
// ---- a garden in the bed of the parts. Added to it here: the plus on an open bed, the rows of a planted one, a faint photo on a taken one, words under a bed.
// wide: every bed at its true width (laptop). Not wide: taken beds stand thin, so the open ones are wide enough for a thumb (phone)
const TN={open:['#fafbf7','#edf0ea'],quiet:['#eadcc4','#e2d1b4'],grow:['#dcebdc','#c4decb'],hold:[C.g4,'#185836']};
const garden=(B,{W,w,f,m,hand,words,thin,mid})=>{const n=B.length,H=20*f+2*m,id='q'+(garden.n=(garden.n||0)+1),kind=b=>b.n==hand?'hold':b.st=='open'?'open':b.now&&b.now.mine?'grow':'quiet',wd=b=>!thin||/hold|open/.test(kind(b))?w:kind(b)=='grow'?mid:thin,g=(W-2*m-B.reduce((s,b)=>s+wd(b),0))/(n-1),mids=[];
 let x=m,s=`<defs>${Object.entries(TN).map(([a,c])=>`<linearGradient id="${id}${a}" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}<linearGradient id="${id}s" x2=".6" y2="1"><stop stop-color="#dccab1"/><stop offset="1" stop-color="#cbb591"/></linearGradient></defs><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="12" fill="url(#${id}s)" stroke="#fffefa" stroke-width="2" style="filter:drop-shadow(0 2px 5px #282e1a33)"/>`;
 B.forEach(b=>{const t=kind(b),v=wd(b),y=m,h=b.l*f,q=t!='quiet',cx=x+v/2,cy=y+v/2,d=v-6,ph=t=='hold'||t=='grow'?SB.crop.ph:b.now?b.now.ph:b.soon?b.soon.ph:'';mids.push(cx);
  s+=`<rect x="${x}" y="${y}" width="${v}" height="${h}" rx="${v/2}" fill="url(#${id}${t})"${q?' style="filter:drop-shadow(0 1px 2px #543a1666)"':''}/>`;
  if(v>=36&&(t=='grow'||t=='hold'))s+=[3,21,39].map(a=>`<rect x="${x+v*(.17+.66*a/42)-2.5}" y="${y+v+3}" width="5" height="${h-v*1.85}" rx="2.5" fill="${t=='hold'?C.g3:C.g2}" opacity=".5"/>`).join('');
  if(v>=20&&ph&&t!='open')s+=`<clipPath id="${id}c${b.n}"><circle cx="${cx}" cy="${cy}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${ph}.webp" x="${cx-d/2}" y="${cy-d/2}" width="${d}" height="${d}" clip-path="url(#${id}c${b.n})" preserveAspectRatio="xMidYMid slice"${q?'':' opacity=".5"'}/>`;
  if(t=='open')s+=`<circle cx="${cx}" cy="${cy}" r="${d/2}" fill="${C.g1}"/><path d="M${cx-7} ${cy}h14M${cx} ${cy-7}v14" stroke="${C.g4}" stroke-width="2" stroke-linecap="round"/>`;
  if(v>=20)s+=tx(cx,y+h-v/2+(v>44?6:5),b.n,{a:'middle',c:t=='hold'?'#fff':q?C.ink:'#8b7c60',b:q?600:400,z:v>44?16:13});x+=v+g});
 return`<div class="gd" style="width:${W}px">${svg(W,H,s)}${words?`<div class="wd">${B.map((b,i)=>{const t=words(b);return t?`<span style="left:${mids[i]}px">${t}</span>`:''}).join('')}</div>`:''}</div>`};
// under a bed: his sowing, the one offered, and how long an open bed is open
const under=b=>b===HB?`<b class="gr">sow ${SB.sow}</b>`:b.now&&b.now.mine?`sown ${SB.own[0].sow}`:b.st=='open'?`<i class="mu">${b.all?'all season':b.next?'to '+b.next.a:'from '+b.prev.z}</i>`:'';
// ---- the bed's own season, one piece: open, the beans (pale while they grow, dark while he picks), open. Over it, the weeks with no beans.
// The months stand at their first days, April 12 to November 1. big: the laptop's, larger letters, "pick" in the dark end and no line under it
const strip=(w,Hh=48,big)=>{const[a0,z0]=SB.season,X=d=>(d-a0)/(z0-a0)*w,a=X(SB.sowDay),h=X(SB.pickDays[0]),e=X(SB.pickDays[1]+1),g0=X(SB.gapDays[0]),g1=X(SB.gapDays[1]+1),T=big?60:62,id='s'+(strip.n=(strip.n||0)+1),p=Hh-8,d=p-6,z=big?15:13,y=T+Hh/2+5,q=big?0:8;
 return svg(w,T+Hh+(big?0:24),`${[4,5,6,7,8,9].map(m=>tx(X(MD[m]),big?14:13,MON[m],{a:'middle',z})).join('')}
 <path d="M${g0+2} ${T-10}H${g1-2}" stroke="${C.hot}" stroke-width="4" stroke-linecap="round"/>${tx((g0+g1)/2,T-20,`no beans, ${SB.gapWeeks} weeks`,{a:'middle',c:C.hotx,b:600,z})}
 <rect y="${T}" width="${w}" height="${Hh}" rx="${Hh/2}" fill="${C.trk}"/><rect x="1.5" y="${T+1.5}" width="${w-3}" height="${Hh-3}" rx="${Hh/2-1.5}" fill="#fafbf7"/>
 <clipPath id="${id}"><rect x="${a}" y="${T+4}" width="${e-a}" height="${p}" rx="${p/2}"/></clipPath><g clip-path="url(#${id})"><rect x="${a}" y="${T}" width="${e-a}" height="${Hh}" fill="${C.g1}"/><rect x="${h}" y="${T}" width="${e-h}" height="${Hh}" fill="${C.g4}"/></g>
 <clipPath id="${id}p"><circle cx="${a+p/2}" cy="${T+Hh/2}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${SB.crop.ph}.webp" x="${a+3}" y="${T+7}" width="${d}" height="${d}" clip-path="url(#${id}p)" preserveAspectRatio="xMidYMid slice"/>
 ${tx((a+q)/2,y,`open ${HB.before} weeks`,{a:'middle',z})}${tx((e+w-q)/2,y,`open ${HB.after} weeks`,{a:'middle',z})}${w>400?tx(a+p+4,y+(big?1:0),'Beans',{c:C.ink,z:big?16:15,b:600}):''}
 ${big?tx((h+e)/2-2,y,'pick',{a:'middle',c:'#fff',b:600,z}):tx((h+e)/2,T+Hh+18,`pick ${SB.pick[0]} to ${SB.pick[1].split(' ')[1]}`,{a:'middle',c:C.g4,b:600})}`)};
// what the sowing gives, said where he chooses
const gives=`<p><b>Fills ${HB.fills} of ${SB.gapWeeks} weeks</b><small>${Math.round(HB.wk)} lb a week</small></p>`;
// ---- laptop
const crop=`<span class="f f12 crop"><span class="k w pick">${photo(SB.crop.ph,40)}<b class="t20">${SB.crop.name}</b>${ico('d',20,C.mut,2)}</span><b class="ho t20">run out ${long(SB.out)}</b></span>`;
const gk=(t,n,on)=>`${t} <span class="mu">${n}${on?' open':''}</span>`,lg=B=>garden(B,{W:1078,w:38,f:10.85,m:16,hand:B===SB.beds[HG]?HN:0,words:under});
const left=`<div class="grd"><div class="f">${seg([gk('Front Field',cnt('Front Field North','Front Field South'),1),gk('Extension',cnt('FF Ext North','Front Field Extension')),gk('Pool Garden',cnt('Pool Garden'))])}</div>
<h4>Front Field North</h4>${lg(FN)}<h4>Front Field South</h4>${lg(FS)}</div>`;
// the card stands beside the garden of the bed in hand, as tall as it: the bed, its season, what it gives, the key
const answer=`<article class="cd ans"><div class="one"><span class="mu">Sow ${long(SB.sow)} in</span><b class="t30">${SB.best}</b><span class="mu">${HB.l} ft</span></div>${strip(516,48,1)}<div class="cf"><p><b>Fills ${HB.fills} of ${SB.gapWeeks} weeks</b><small>${Math.round(HB.wk)} lb a week, ${long(SB.pick[0])} to ${SB.pick[1].split(' ')[1]}</small></p>${k('Add this sowing','go')}</div></article>`;
const L=lap('Plan',head('Plan',{tabs:['Map','Timeline','Successions'],on:2,mid:crop}),left+answer);
// ---- phone: the crop is the page's name. One garden at a time; its open beds are wide enough to press, the taken ones stand thin
const P=phone('More',`<div class="hd">${k('','sq w','l')}${photo(SB.crop.ph,40)}<h1><span class="f" style="gap:4px">${SB.crop.name}${ico('d',20,C.mut,2)}</span><small style="color:${C.hotx};font-weight:600">run out ${long(SB.out)}</small></h1></div>`,
`${seg([gk('North',cnt('Front Field North')),gk('South',cnt('Front Field South')),gk('Extension',cnt('FF Ext North','Front Field Extension')),gk('Pool',cnt('Pool Garden'))])}
${garden(FN,{W:366,w:52,mid:26,thin:10,f:11.8,m:12,hand:HN})}
<article class="cd"><div><span class="mu">Sow ${long(SB.sow)} in</span> <b>${short(SB.best)}</b><span class="mu">, ${HB.l} ft</span></div>${strip(334,44)}<div class="cf">${gives}</div></article>
<div class="kr">${k('Add this sowing','go')}</div>`);
board('Successions, from the beds','',sec('',L),sec('',P));
