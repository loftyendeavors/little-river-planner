// What the Forecast and Crop data boards share.
const TG=[['Today'],['Plan'],['Nursery'],['Houses & fields'],['Harvest','Forecast','Orders'],['Crops']];
const bar2=(on,sub)=>`<div class="bx"><span class="farm">Little River <small>2027</small>${ico('d',12,'#52645a',2.4)}</span>${TG.map(g=>g[0]==on&&g.length>1?`<span class="gp"><b>${g[0]}</b>${g.slice(1).map(x=>`<span class="tb ${x==sub?'on':''}">${x}</span>`).join('')}</span>`:`<span class="tb ${g[0]==on?'on':''}">${g[0]}${g[0]=='Today'?' <i class="nb">3</i>':''}</span>`).join('')}<span class="g1"></span><span class="ac">${ico('find',18)}Find</span><span class="ac">Loose ends <i class="nb">3</i></span><span class="ac">${ico('undo',18)}Undo</span><span class="ac"><span class="dt">${ico('tick',12,'#fff',3.4)}</span>Saved${ico('d',12,'currentColor',2.4)}</span><span class="ac sc">${crest(26)}Scout<span>${ico('mic',18,'#1f6b41')}</span></span></div>`;
const SW=(L,on)=>`<span class="SW">${L.map((x,i)=>`<i class="${i==on?'on':''}">${x}</i>`).join('')}</span>`;
const VIEWS=on=>SW(['To sell','Picked','Asked'],on);
const cc=(t,s='')=>`<p class="cc">${t}${s?`<small>${s}</small>`:''}</p>`,col=(t,b,s)=>`<div style="flex:none">${cc(t,s)}${b}</div>`;
const nav2=(t,s)=>`<div class="phd"><i>${ico('l',22)}</i><div><b>${t}</b><small>${s}</small></div><span></span></div>`;
const pho=(inner,k='',o={})=>phn(inner,o.on||'Harvest',o).replace('</div><div class="nbar"',`</div>${k}<div class="nbar"`);
const pair=(a,b,c='')=>`<div class="d2 ${c}"><span class="K o">${a}</span><span class="K g">${b}</span></div>`;
const dd=(t)=>`<span class="dd">${t}${ico('d',13,'#52645a',2.4)}</span>`,xk=`<span class="k o sq" style="height:36px;width:36px">${ico('x',17)}</span>`;
const board=(h,l,b,eg)=>{document.body.innerHTML=`<div class="sheet"><h1>${h}</h1><p class="lead">${l}</p>${b}<p class="eg">${eg}</p></div>`};
const FB={};for(const r of FC)FB[r.n]=r;
const n1=v=>v>=10||v==Math.round(v)?nf(v):v.toFixed(1);
const arrow=(w=40,c='#1f6b41')=>`<svg viewBox="0 0 ${w} 16" style="width:${w}px;height:16px;flex:none"><path d="M2 8H${w-4}M${w-10} 2l6.500 6-6.500 6" fill="none" stroke="${c}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
