// Delivery days, round 4: a small window over Orders. Seven days, his times, when orders close, Save.
// Filled green says: this day is on. An outlined key says: press, it opens. One time opens in the same window, at the same size.
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],S0={d:[1,3,5],t:[[7.5,9],[10,11.5],[14,16]],by:12,n:1};
const num=h=>{const H=Math.floor(h),m=Math.round((h-H)*60);return`${H%12||12}${m?':'+String(m).padStart(2,'0'):''}`},ap=h=>h<12?'am':'pm';
const span=([a,b])=>`${num(a)}${ap(a)!=ap(b)?' '+ap(a):''} to ${num(b)} ${ap(b)}`;
const hour=h=>h==12?'noon':`${num(h)} ${ap(h)}`,DB=['the same day','the day before','2 days before'];
const tile=t=>`<span class="tl press">${t}</span>`;
const main=s=>`<div class="top"><b>Delivery days</b><span class="x press">${ico('x',22,'#3c4c44',2.2)}</span></div>
<div class="dys">${DN.map((d,i)=>`<i class="press ${s.d.includes(i)?'on':''}">${d}</i>`).join('')}</div>
<div class="gd">${s.t.map(t=>tile(span(t))).join('')}<span class="tl ad press">${ico('plus',18,'#3c4c44',2.4)}Add a time</span></div>
<div class="tl cls press"><span>Orders close at <b>${hour(s.by)}, ${DB[s.n]}</b></span></div><span class="go press">Save</span>`;
// a wheel is five lines, the one that counts in the middle band
const wheel=(at,n,c='')=>`<span class="whl press ${c}">${[-2,-1,0,1,2].map(i=>`<i class="${['c','n','f'][Math.abs(i)]}">${at(n+i)||''}</i>`).join('')}</span>`;
const quarter=n=>`<b>${num(n/4)}</b><small>${ap(n/4)}</small>`;
const inside=(title,w,keys)=>`<div class="top"><span class="x l press">${ico('l',22,'#3c4c44',2.2)}</span><b>${title}</b></div>${w}<div class="two2">${keys}</div>`,done='<span class="go press">Done</span>';
const one=([a,b])=>inside('Delivery time',`<div class="wh">${wheel(quarter,a*4)}<em>to</em>${wheel(quarter,b*4)}</div>`,`<span class="rm press">Remove</span>${done}`);
const cut=s=>inside('Orders close',`<div class="wh hd">${wheel(hour,s.by,'w1')}${wheel(i=>DB[i],s.n,'w1')}</div>`,`<span></span>${done}`);
// Orders under it, as round 7 has it, and one key more
const put=(page,n,w)=>page.replace(new RegExp(`(</div>){${n}}$`),`<div class="dim"></div><div class="win">${w}</div>${'</div>'.repeat(n)}`);
const lapO=A.L.replace(/(<small>2027<\/small>)<svg.*?<\/svg>/,'$1').replace('Today <i class="nb">3</i>','Today').replace('<span class="k">Kitchens</span>','<span class="k">Delivery days</span><span class="k">Kitchens</span>');
const lapU=UNDER?A.L.replace(/<div class="bx">[^]*$/,`<img src="${UNDER}" style="width:1707px;height:842px;display:block"></div></div></div>`):lapO;
const day=(d,n,L)=>`<div class="w" style="padding:0 0 4px;margin-bottom:8px">${A.dh(d,n)}${L.map(l=>A.or(...l)).join('')}</div>`;
const phO=ho(`${top0('Harvest','Friday, July 16').replace('<span class="scb2">','<span class="dk">Delivery days</span><span class="scb2">')}${PO(1,'2 crops','4')}${day('Saturday, July 17','3 orders',[['Wicked Oyster',A.WO,'4 lb short','#b8390a'],['Pheasant Group',A.PG,'Changing','#1f6b41'],['Guest Kitchen',A.GK,'Pack','#8a5200']])}`,{t:'8:05'}).replace('<em class="nb">3</em>','');
const W=main(S0),W2=one(S0.t[0]),W3=cut(S0);
document.body.innerHTML=`<div class="sheet">${put(lapU,3,W)}${put(lapU,3,W2)}${put(lapU,3,W3)}${put(phO,1,W)}${put(phO,1,W2)}${put(phO,1,W3)}</div>`;
