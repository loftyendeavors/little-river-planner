//use figures.js
// Successions, from the beds. One crop, one question: "This crop runs out here. Which open bed fills it?"
// The ground leads: his garden, white where a bed is open from the sowing day until the beans are out. The planner's bed is the dark one.
// Figures: figures.js, worked out of his plan by figures.cjs. This file only draws.
const FN=SB.beds['Front Field North'],FS=SB.beds['Front Field South'],[HG,HN]=[SB.best.replace(/ \d+$/,''),+SB.best.match(/\d+$/)[0]],HB=SB.beds[HG].find(b=>b.n==HN);
const cnt=gs=>gs.reduce((n,g)=>n+SB.beds[g].filter(b=>b.st=='open').length,0),long=s=>s.replace('Jun ','June ').replace('Jul ','July ').replace('Aug ','August ').replace('Sep ','September ');
// ---- a garden, to scale, in the bed of the parts. Added here: the plus on an open bed, the rows of a planted one, words under a bed
const TN={open:['#fafbf7','#edf0ea'],quiet:['#eadcc4','#e2d1b4'],grow:['#dcebdc','#c4decb'],hold:[C.g4,'#185836']};
const garden=(B,{w,g,f,m,hand,words})=>{const n=B.length,W=n*w+(n-1)*g+2*m,H=20*f+2*m,id='q'+(garden.n=(garden.n||0)+1);
 let s=`<defs>${Object.entries(TN).map(([a,c])=>`<linearGradient id="${id}${a}" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}<linearGradient id="${id}s" x2=".6" y2="1"><stop stop-color="#dccab1"/><stop offset="1" stop-color="#cbb591"/></linearGradient></defs><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="${w>20?12:8}" fill="url(#${id}s)" stroke="#fffefa" stroke-width="2" style="filter:drop-shadow(0 2px 5px #282e1a33)"/>`;
 B.forEach((b,i)=>{const x=m+i*(w+g),y=m,h=b.l*f,mine=b.now&&b.now.mine,t=b.n==hand?'hold':b.st=='open'?'open':mine?'grow':'quiet',q=t!='quiet',cx=x+w/2,cy=y+w/2,d=w-6;
  s+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w/2}" fill="url(#${id}${t})"${q?' style="filter:drop-shadow(0 1px 2px #543a1666)"':''}/>`;
  if((mine||t=='hold')&&w>=20)s+=[3,21,39].map(a=>`<rect x="${x+w*(.17+.66*a/42)-2.5}" y="${y+w+3}" width="5" height="${h-w*1.85}" rx="2.5" fill="${t=='hold'?C.g3:C.g2}" opacity="${t=='hold'?.55:.5}"/>`).join('');
  if((mine||t=='hold')&&w>=20)s+=`<clipPath id="${id}c${b.n}"><circle cx="${cx}" cy="${cy}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${SB.crop.ph}.webp" x="${cx-d/2}" y="${cy-d/2}" width="${d}" height="${d}" clip-path="url(#${id}c${b.n})" preserveAspectRatio="xMidYMid slice"/>`;
  if(t=='quiet'&&b.now&&b.now.ph&&w>=20)s+=`<clipPath id="${id}c${b.n}"><circle cx="${cx}" cy="${cy}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${b.now.ph}.webp" x="${cx-d/2}" y="${cy-d/2}" width="${d}" height="${d}" clip-path="url(#${id}c${b.n})" preserveAspectRatio="xMidYMid slice" opacity=".5"/>`;
  if(t=='open'&&w>=20)s+=`<circle cx="${cx}" cy="${cy}" r="${d/2}" fill="${C.g1}"/><path d="M${cx-6} ${cy}h12M${cx} ${cy-6}v12" stroke="${C.g4}" stroke-width="2" stroke-linecap="round"/>`;
  if(w>=20)s+=tx(cx,y+h-w/2+5,b.n,{a:'middle',c:t=='hold'?'#fff':q?C.ink:'#8b7c60',b:q?600:400})});
 return`<div class="gd" style="width:${W}px">${svg(W,H,s)}${words?`<div class="wd">${B.map((b,i)=>{const t=words(b);return t?`<span style="left:${m+i*(w+g)+w/2}px">${t}</span>`:''}).join('')}</div>`:''}</div>`};
const under=b=>b.n==HN&&b===HB?`<b class="gr">sow ${SB.sow}</b>`:b.now&&b.now.mine?`sown ${SB.own[0].sow}`:b.st=='open'?`<i class="mu">${b.all?'all season':b.next?'to '+b.next.a:'from '+b.prev.z}</i>`:b.soon?`<i class="mu">to ${b.soon.to}</i>`:'';
// ---- one bed's season: open, the beans, open. Above it, the weeks with no beans
const strip=(w,o={})=>{const[a0,z0]=SB.season,X=d=>(d-a0)/(z0-a0)*w,a=X(SB.sowDay),h=X(SB.pickDays[0]),e=X(SB.pickDays[1]+1),z=X(SB.clearDay+1),g0=X(SB.own[0].ed+1),g1=X(doy('Sep 5')),T=62,Hh=44,id='s'+(strip.n=(strip.n||0)+1),d=Hh-8;
 return svg(w,T+Hh+24,`${[3,4,5,6,7,8,9].filter(m=>w>400||m>3).map(m=>tx(X(Math.max(a0,MD[m]))+(m==3?14:0),13,MON[m])).join('')}
 <path d="M${g0+2} ${T-10}H${g1-2}" stroke="${C.hot}" stroke-width="4" stroke-linecap="round"/>${tx((g0+g1)/2,T-20,'no beans',{a:'middle',c:C.hotx,b:600})}
 <rect y="${T}" width="${w}" height="${Hh}" rx="${Hh/2}" fill="${C.trk}"/><rect x="1.5" y="${T+1.5}" width="${w-3}" height="${Hh-3}" rx="${Hh/2-1.5}" fill="#fafbf7"/>
 <clipPath id="${id}"><rect x="${a}" y="${T}" width="${z-a}" height="${Hh}" rx="${Hh/2}"/></clipPath><g clip-path="url(#${id})"><rect x="${a}" y="${T}" width="${z-a}" height="${Hh}" fill="${C.g1}"/><rect x="${h}" y="${T}" width="${e-h}" height="${Hh}" fill="${C.g4}"/></g>
 <clipPath id="${id}p"><circle cx="${a+Hh/2}" cy="${T+Hh/2}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${SB.crop.ph}.webp" x="${a+4}" y="${T+4}" width="${d}" height="${d}" clip-path="url(#${id}p)" preserveAspectRatio="xMidYMid slice"/>
 ${tx(a/2,T+27,`open ${HB.before} weeks`,{a:'middle'})}${tx((z+w)/2,T+27,`open ${HB.after} weeks`,{a:'middle'})}${w>400?tx(a+Hh+4,T+27,'Beans',{c:C.ink,z:15,b:600}):''}
 ${tx((h+e)/2,T+Hh+18,`pick ${SB.pick[0]} to ${SB.pick[1].split(' ')[1]}`,{a:'middle',c:C.g4,b:600})}`)};
const crop=`<span class="f f12 crop"><span class="k w pick">${photo(SB.crop.ph,40)}<b class="t20">${SB.crop.name}</b>${ico('d',20,C.mut,2)}</span><b class="ho t20">run out ${long(SB.out)}</b></span>`;
const amount=`<p><b>${Math.round(HB.wk)} lb a week</b><small>${Math.round(HB.u)} lb in all, ${usd(HB.usd)}</small></p>`;
// ---- laptop
const gk=(t,n,on)=>`${t} <span class="mu" style="margin-left:6px;font-weight:400">${n}${on?' open':''}</span>`;
const left=`<div class="grd"><div class="f">${seg([gk('Front Field',cnt(['Front Field North','Front Field South']),1),gk('Extension',cnt(['FF Ext North','Front Field Extension'])),gk('Pool Garden',cnt(['Pool Garden']))])}</div>
<h4>Front Field North</h4>${garden(FN,{w:38,g:34,f:10.85,m:16,hand:HG=='Front Field North'?HN:0,words:under})}
<h4>Front Field South</h4>${garden(FS,{w:38,g:34,f:10.85,m:16,hand:HG=='Front Field South'?HN:0,words:under})}</div>`;
const bedIn=`<div><div class="mu">Sow ${long(SB.sow)} in</div><div class="t30">${SB.best}</div><div class="mu">${HB.l} ft, open ${HB.all?'all season':''}</div></div>`;
const answer=`<article class="cd ans">${bedIn}${strip(500)}<div class="cf">${amount}${k('Add this sowing','go')}</div></article>`;
const L=lap('Plan',head('Plan',{tabs:['Map','Timeline','Successions'],on:2,mid:crop}),left+answer);
// ---- phone: the crop is the page's name, the same garden small, two wide arrows turn to the next open bed
const pg=B=>garden(B,{w:14,g:10,f:4.4,m:8,hand:B===SB.beds[HG]?HN:0});
const P=phone('More',`<div class="hd">${k('','sq w','l')}${photo(SB.crop.ph,40)}<h1><span class="f" style="gap:4px">${SB.crop.name}${ico('d',20,C.mut,2)}</span><small style="color:${C.hotx};font-weight:600">run out ${long(SB.out)}</small></h1></div>`,`<div class="pgd"><h4>Front Field North</h4>${pg(FN)}<h4>Front Field South</h4>${pg(FS)}</div>
<article class="cd"><div class="f turn">${k('','sq','l')}<div class="g"><b class="t20">${short(SB.best)}</b><div class="mu">1 of ${SB.open} open beds</div></div>${k('','sq','r')}</div><div class="mu">Sow ${long(SB.sow)}. ${HB.l} ft, open ${HB.all?'all season':''}</div>${strip(334)}<div class="cf">${amount}</div></article>
<div class="kr">${k('Add this sowing','go')}</div>`);
function short(s){return s.replace('Front Field ','')}
board('Successions, from the beds','',sec('',L),sec('',P));
