// Round 2's shared parts: the bar as he agreed it on December 23, 10:02 pm, and a few rows.
const WORDS=['Today','Plan','Nursery','Houses & Fields','Harvest','Crops'],bar2=(o={})=>topbar({w:o.w||WORDS,on:o.on||'Houses & Fields'});
const lap=(on,h,b,o={})=>frame(1707,o.h||842,`${bar2()}${strip(on,o.L||PL)}<div class="hh">${h}</div>${b}`);
const back=t=>`<span class="k" style="padding:0 14px 0 8px">${ico('l',18)}${t}</span>`;
const cc=(t,s='')=>`<p class="cc">${t}${s?`<small>${s}</small>`:''}</p>`;
const col=(t,b,s)=>`<div style="flex:none">${cc(t,s)}${b}</div>`;
const nav2=(t,s,x='')=>`<div class="phd"><i>${ico('l',22)}</i><div><b>${t}</b><small class="${x}">${s}</small></div><span></span></div>`;
const keys3=(L,on)=>`<div class="pk" style="grid-template-columns:repeat(${L.length},1fr)">${L.map((x,i)=>`<span class="k ${i==on?'g':''}">${x}</span>`).join('')}</div>`;
const pho=(inner,k='',o={})=>phn(inner,o.on||'Houses',o).replace('</div><div class="nbar"',`</div>${k}<div class="nbar"`);
const pair=(a,b,g=1)=>`<div class="d2"><span class="K o">${a}</span><span class="K ${g?'g':'o'}">${b}</span></div>`;
const kp=(a,b,g=0)=>`<span class="f" style="gap:12px;flex:none"><span class="k o eq">${a}</span><span class="k eq ${g?'g':'o'}">${b}</span></span>`;
const arrow=(w=44,c='#1f6b41')=>`<svg viewBox="0 0 ${w} 16" style="width:${w}px;height:16px;flex:none"><path d="M2 8H${w-4}M${w-10} 2l6.500 6-6.500 6" fill="none" stroke="${c}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const S3=(L,on,c='sg')=>`<span class="${c}">${L.map((x,i)=>`<i class="${i==on?'on':''}">${x}</i>`).join('')}</span>`;
const board=(h,l,b,eg)=>{document.body.innerHTML=`<div class="sheet"><h1>${h}</h1><p class="lead">${l}</p>${b}<p class="eg">${eg}</p></div>`};
