// Delivery days, round 4: a small window over Orders. Seven days, his times, when orders close, Save.
// Filled green says: this day is on. An outline says: press, it can be changed. A time opens in the same window, at the same size.
const T={place:'col',times:'tray',save:'quiet',wheel:'new',...TRY};
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],S0={d:[1,3,5],t:[[7.5,9],[10,11.5],[14,16]],by:12,n:1};
const num=h=>{const H=Math.floor(h),m=Math.round((h-H)*60);return`${H%12||12}${m?':'+String(m).padStart(2,'0'):''}`},ap=h=>h<12?'am':'pm';
const span=([a,b])=>`${num(a)}${ap(a)!=ap(b)?' '+ap(a):''} to ${num(b)} ${ap(b)}`,hour=h=>h==12?'noon':`${num(h)} ${ap(h)}`,DB=['the same day','the day before','2 days before'];
const top=(t,back)=>`<div class="top">${back?`<span class="x l press">${ico('l',22,'#3c4c44',2.2)}</span>`:''}<b>${t}</b>${back?'':`<span class="x press">${ico('x',22,'#3c4c44',2.2)}</span>`}</div>`;
const main=s=>`${top('Delivery days')}<div class="dys">${DN.map((d,i)=>`<i class="press ${s.d.includes(i)?'on':''}">${d}</i>`).join('')}</div>
<div class="gd ${T.times}">${s.t.map(t=>`<span class="tl press">${span(t)}</span>`).join('')}<span class="tl ad press">${ico('plus',18,'#3c4c44',2.4)}Add a time</span></div>
<div class="${T.times=='tray'?'gd tray two':''}"><div class="tl cls press"><span>Orders close at <b>${hour(s.by)}, ${DB[s.n]}</b></span></div></div><span class="go press ${T.save=='quiet'?'quiet':''}">Save</span>`;
// a wheel is five lines, the one that counts in the middle band
const wheel=(at,n)=>`<span class="whl press">${[-2,-1,0,1,2].map(i=>`<i class="${['c','n','f'][Math.abs(i)]}">${at(n+i)||''}</i>`).join('')}</span>`;
const quarter=n=>`${num(n/4)} ${ap(n/4)}`;
const say=T.wheel=='old'?'Done':'Save';
const steps=v=>`<div class="stp"><span class="press">${ico('minus',22,C.ink,2.4)}</span><b>${num(v)} <small>${ap(v)}</small></b><span class="press">${ico('plus',22,C.ink,2.4)}</span></div>`;
const one=([a,b])=>`${top('Delivery time',1)}${T.wheel=='steps'?`<div class="sts">${steps(a)}<em>to</em>${steps(b)}</div>`:`<div class="wh">${wheel(quarter,a*4)}<em>to</em>${wheel(quarter,b*4)}</div>`}<div class="two2"><span class="rm press">Remove</span><span class="go press">${say}</span></div>`;
const cut=s=>`${top('Orders close',1)}<div class="wh hd2">${wheel(hour,s.by)}${wheel(i=>DB[i],s.n)}</div><div class="two2 ${T.wheel=='old'?'':'all'}">${T.wheel=='old'?'<span></span>':''}<span class="go press">${say}</span></div>`;
// the laptop: Orders as it stands, dimmed, only the key that was pressed left lit
const lapw=w=>`<div class="lapw ${T.place}"><img src="${UNDER}"><div class="dim"></div>${T.place=='mid'?'':`<div class="lit"><img src="${UNDER}"></div>`}<div class="win">${w}</div></div>`;
// the phone: the same list of orders by day, under the head every Harvest phone has
const P={let:['salanova',2.75],car:['goldstar',5],tom:['kardinata',4],che:['sparky',6],cuc:['deltastar',2.25],gra:['grapeburst',6],pep:['oranos',4.75]};
// one photo a crop, the same on every page (../../photos), as on the Harvest sheet; small ones are brought nearer
const PIC={bea:['bush_beans',1.7],car:['carrots',1.1],gra:['grape_tomatoes',2.4,'52% 45%'],cuc:['cucumbers',1.15],tom:['tomatoes',1.05],che:['cherry_tomatoes',1.9],let:['lettuce_head',1.1],pep:['peppers',1.15],kal:['kale',1.05],fen:['fennel',1.05],bas:['basil',1.05],par:['parsley',1.2]};
const pt=(x,s)=>`<span class="pt" style="width:${s}px;height:${s}px"><img src="${PARTS}../photos/${PIC[x][0]}.webp" style="transform:scale(${PIC[x][1]});transform-origin:${PIC[x][2]||'50% 50%'}"></span>`,m2=n=>'$'+n.toFixed(2);
const or=(n,L,w)=>`<div class="or"><div class="f sb"><b class="t16">${n}</b><b class="t16">${m2(L.reduce((a,l)=>a+P[l[0]][1]*l[1],0))}</b></div><span class="sm ${/short/.test(w)?'ho':''}">${w}</span><div class="ps">${L.map(l=>pt(l[0],32)).join('')}</div></div>`;
const list=`<div class="cd" style="padding:0 0 8px"><div class="ti"><b class="t16">Saturday, July 17</b><span class="mu">3 orders</span></div>${or('Wicked Oyster',[['let',48],['tom',20],['gra',12],['cuc',25]],'4 lb short')}${or('Pheasant Group',[['let',24],['cuc',15],['tom',20],['pep',8],['car',6]],'Changing')}${or('Guest Kitchen',[['cuc',8],['let',6],['che',2]],'Pack')}</div>`;
const ph=w=>phone('Harvest',phead('Harvest','Friday, July 16',k('Delivery days','w')),`<div class="kr">${k('Pick 2','w')}${k('Orders 4','go')}</div>${list}<div class="dim"></div><div class="win">${w}</div>`,{time:'8:05'});
const A=[main(S0),one(S0.t[0]),cut(S0)];document.body.innerHTML=A.map(lapw).join('')+A.map(ph).join('');
