// Delivery days. Copied from ../../delivery-windows/round-3/page.js and board.js (the phone); only sizes, weights, the ends of a time, no dates, and one name (Orders close) changed. Draw: flock /tmp/chrome.lock python3 shoot.py new
C.tom[2]=4;
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],DF=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const hm=(h,ap=1)=>{if(h==12)return'noon';const H=Math.floor(h),m=Math.round((h-H)*60);return`${H%12||12}${m?':'+String(m).padStart(2,'0'):''}${ap?H<12?' am':' pm':''}`};
const rg=([a,b])=>hm(a,(a<12)!=(b<12)&&b!=12||b==12)+' to '+hm(b);
const cap1=s=>s[0].toUpperCase()+s.slice(1),bef=n=>n==0?'the same day':n==1?'the day before':n+' days before';
const cd=(i,n)=>DF[(i-n+14)%7];
const ev=d=>d.length==7?'Every day':'Every '+d.map(i=>DN[i]).join(', ');
const S0={d:[1,3,5],t:[[7.5,9],[10,11.5],[14,16]],by:12,n:1};
const BT='';
const a=5,z=21,x=(v,W)=>(v-a)/(z-a)*W;
const dbar=(W,b,l)=>{let o='',q='';for(let v=a+1;v<z;v++)o+=`<i class="hr1" style="left:${x(v,W)}px"></i>`;for(let v=a+1;v<z;v+=2)q+=`<span class="ax1" style="left:${x(v,W)}px">${hm(v)}</span>`;return`<div class="dbw" style="width:${W}px"><div class="db">${o}${b}</div>${q}${l}</div>`};
const times=(W,T)=>dbar(W,T.map(t=>`<i class="bl" style="left:${x(t[0],W)}px;width:${x(t[1],W)-x(t[0],W)}px"></i>`).join(''),T.map(t=>`<span class="lb" style="left:${(x(t[0],W)+x(t[1],W))/2}px">${rg(t)}</span>`).join(''));
const cut=(W,by)=>dbar(W,`<i class="opn" style="width:${x(by,W)}px"></i>${BT}<i class="kb" style="left:${x(by,W)}px"></i>`,`<span class="lb" style="left:${x(by,W)}px">${cap1(hm(by))}</span>`);
const step=t=>`<span class="stp3"><i>${ico('minus',18,'#13241c',2.4)}</i><span>${t}</span><i>${ico('plus',18,'#13241c',2.4)}</i></span>`;
const fact=(l,b,k='')=>`<div class="fa"><small>${l}</small><b>${b}</b>${k}</div>`;
const day=(i,c='')=>`<b class="dy">${DF[i]}</b>`;
const week=s=>`<div class="wk7">${DN.map((d,i)=>{const on=s.d.includes(i);return`<div class="dc press ${on?'on':''}">${day(i)}${on?`<p>Orders close<u>${cd(i,s.n)}, ${hm(s.by)}</u></p>`:''}</div>`}).join('')}</div>`;
const lapP=(s,BW)=>frame(1707,842,`${bar2({on:'Harvest'})}<div class="vw hd"><span class="bk">${ico('l',18)}Orders</span><span class="day">Deliveries</span></div>
<div class="st"><section>${fact('Days',ev(s.d))}${week(s)}</section>
<section>${fact('Times',s.t.length+' each day',`<span class="ky">${ico('plus',18)}Add a time</span>`)}${times(BW,s.t)}</section>
<section>${fact('Orders close',cap1(hm(s.by))+', '+bef(s.n),step(s.n+(s.n==1?' day before':' days before')))}${cut(BW,s.by)}</section></div>`);
const go=ico('r',18,'#52645a',2.2);
const phP=s=>ho(`<div class="phd"><i>${ico('l',22)}</i><div><b>Deliveries</b></div><span></span></div><h5>${ev(s.d)}</h5><div class="d7">${DN.map((d,i)=>`<i class="${s.d.includes(i)?'on':''}">${d}</i>`).join('')}</div><h5>Times</h5><div class="gp">${s.t.map(t=>`<div>${rg(t)}${go}</div>`).join('')}<div class="ad">${ico('plus',20,'#1f6b41',2.4)}Add a time</div></div><h5>Orders close</h5><div class="gp"><div>${cap1(hm(s.by))}, ${bef(s.n)}${go}</div>${s.d.map(i=>`<div class="cl1 ${i==s.d[0]?'f1st':''}"><b>For ${DF[i]}</b><u>${cd(i,s.n)}, ${hm(s.by)}</u></div>`).join('')}</div>`,{t:'8:05'});
document.body.innerHTML=`<div class="sheet">${lapP(S0,1275)}${phP(S0)}</div>`;
