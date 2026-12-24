// The page frame of today-widgets/round-4 and chef-and-orders/round-3-harvest, with the kept row of houses under the bar.
WORDS.length=0;WORDS.push('Today','Plan','Nursery','Houses & Fields','Harvest','Crops');
const ky=(t,c='')=>`<span class="ky ${c}">${t}</span>`,sq=(s,c='o')=>`<span class="ky sq ${c}">${ico(s,20,'currentColor',2.2)}</span>`;
const lap3=(on,h,b,H=842,L=PL)=>`<div class="fr" style="width:1707px;height:${H}px">${topbar({w:WORDS,on:'Houses & Fields'}).replace('Houses & Fields','Houses &amp; Fields')}${strip(on,L)}<div class="h3h">${h}</div><div class="pg3">${b}</div></div>`;
const back3=t=>`<span class="ky w" style="padding:0 16px 0 10px">${ico('l',18)}${t}</span>`;
const dot=(n,l,t)=>`<i class="mk" style="left:${l}px;top:${t}px">${n}</i>`;
const nts=a=>`<div class="nts3">${a.map((x,i)=>`<p><i>${i+1}</i><span>${x}</span></p>`).join('')}</div>`;
const H2=(t,s='')=>`<h2>${t}${s?`<small>${s}</small>`:''}</h2>`;
const bn=(n,l,p,sb='',sn='')=>`<div class="sec bn"><div>${H2('Before',sb)}<div class="pr"><img src="before-${n}-laptop.png" style="width:841px;height:415px;border-radius:10px;display:block"><img src="before-${n}-phone.png" style="width:195px;height:422px;display:block"></div></div><div>${H2('Now',sn)}<div class="pr"><div class="hf">${l}</div><div class="hf">${p}</div></div></div></div>`;
const head3=(t,l)=>`<h1>${t}</h1><p class="lead">${l}</p>`;
const put=h=>{document.body.innerHTML=`<div class="sheet">${h}</div>`};
