// Delivery days, second round: the page is one sentence. "Every (days) chefs pick (times), orders close at (noon) (the day before)".
// Green says one thing: this day is on. A raised key with an arrow says one thing: press, it opens.
// Draw: flock /tmp/chrome.lock python3 shoot.py new (laptop.png, phone.png, phone-2.png)
C.tom[2]=4;
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const S0={d:[1,3,5],t:[[7.5,9],[10,11.5],[14,16]],by:12,n:1};
const num=h=>{const H=Math.floor(h),m=Math.round((h-H)*60);return`${H%12||12}${m?':'+String(m).padStart(2,'0'):''}`},ap=h=>h<12?'am':'pm';
const hour=h=>h==12?'noon':`${num(h)} ${ap(h)}`,bef=n=>n==0?'the same day':n==1?'the day before':n+' days before';
const arr=`<span class="ar">${ico('d',18,'#52645a',2.4)}</span>`;
const time=([a,b])=>`<b>${num(a)}${ap(a)!=ap(b)?` <small>${ap(a)}</small>`:''}</b><em>to</em><b>${num(b)} <small>${ap(b)}</small></b>`;
const wheel=v=>`<span class="whl press">${[-.5,-.25,0,.25,.5].map(d=>`<i class="${d?Math.abs(d)>.3?'f':'':'c'}"><b>${num(v+d)}</b><small>${ap(v+d)}</small></i>`).join('')}</span>`;
const open=([a,b])=>`<div class="op"><div class="w2">${wheel(a)}<em>to</em>${wheel(b)}</div><div class="k2"><span class="press">Remove</span><span class="press g">Done</span></div></div>`;
const sen=(s,sel=-1)=>`<div class="sen"><p>Every</p><div class="dys">${DN.map((d,i)=>`<i class="press ${s.d.includes(i)?'on':''}">${d}</i>`).join('')}</div>
<p>chefs pick</p><div class="tms">${s.t.map((t,i)=>i==sel?open(t):`<div class="ky2 press"><span class="tx2">${time(t)}</span>${arr}</div>`).join('')}<div class="add press">${ico('plus',20,'#3c4c44',2.4)}Add a time</div></div>
<p>orders close at</p><div class="ord"><div class="ky2 press"><span class="tx2">${hour(s.by)}</span>${arr}</div><div class="ky2 press"><span class="tx2">${bef(s.n)}</span>${arr}</div></div></div>`;
const lapP=s=>frame(1707,842,`${bar2({on:'Harvest'})}<div class="vw hd"><span class="bk">${ico('l',18)}Orders</span><span class="day">Deliveries</span></div>${sen(s)}`);
const phP=(s,sel)=>ho(`<div class="phd"><i>${ico('l',22)}</i><div><b>Deliveries</b></div><span></span></div>${sen(s,sel)}`,{t:'8:05'});
document.body.innerHTML=`<div class="sheet">${lapP(S0)}${phP(S0)}${phP(S0,0)}</div>`;
