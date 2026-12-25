// Autopilot, round 4: the kept page, better made. The frame is parts.js; the symbols are What comes on when's (round-3/what-comes-on-when/symbols.js) with the two below added.
// One way of reading for every ask: what and why, how much (green is what it would be, gray what it is now), when, two keys. First lines stand on one baseline, second lines on another.
// zones and figures: growing/round-2/1-autopilot.js. Saturday's date: 4-clocks.js. The vents' night figures: 2-air.js. The sap test and tank 2: 3-feed.js
SYM.drip=()=>`<path d="M5 13H59" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M5 13H59" stroke="${MT}" stroke-width="4" stroke-linecap="round"/>`+[19,45].map(x=>`<path d="M${x} 18V24" stroke="${O_}" stroke-width="5" stroke-linecap="round"/><path d="M${x} 32c6 8 9.500 11.500 9.500 16.500a9.500 9.500 0 0 1-19 0c0-5 3.500-8.500 9.500-16.500Z" fill="${BL}" ${ST}/>`).join('');
// the Dosatron on its tank
SYM.feed=()=>`<path d="M6 21H58" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M6 21H58" stroke="${MT}" stroke-width="4" stroke-linecap="round"/><path d="M23 27V13a9 9 0 0 1 18 0V27Z" fill="${BL}" ${ST}/><path d="M32 28V50" ${ST}/><path d="M16.500 47H47.500L46 59H18Z" fill="#a9c78a"/><path d="M14.500 36H49.500L46 59H18Z" ${ST} fill="none"/>`;
const tile=(a,s)=>`<span class="tl ${a.k}" style="width:${s}px;height:${s}px">${sym(a.k,Math.round(s*.76))}</span>`;
const arrow=w=>`<svg viewBox="0 0 ${w} 16" width="${w}" height="16"><path d="M2 8H${w-4}M${w-10} 2l6.500 6-6.500 6" fill="none" stroke="${C.g4}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ZN=[['Front Field South',60],['Front Field North',55],['Glass Front',45],['Glass North',45],['Glass East',45],['Hill Garden',45,1],['Berry Patches',45,1]];
const ASK=[
 {k:'drip',t:'Water 7 zones, once',y:'Too dry by Sunday if not',w:['Sat, July 10','6 am'],pw:['Sat, July 10','6 am'],n:'45 to 60 min',yes:'Approve all 7',z:1},
 {k:'roof',t:'Open House A vents at',y:'Too leafy, run it warmer',w:['From today'],pw:['From today','nights 77°'],o:'78°',n:'80°',c:'nights 75° to 77°'},
 {k:'drip',t:'Water House A, once',y:'91° is on the way',w:['Sat, July 10'],pw:['Sat, July 10','beds 2 to 4'],n:'30 min',c:'beds 2 to 4'},
 {k:'feed',t:'Add potassium in House B',y:'One sap test says it is falling',w:['Today’s fill','you mix it'],pw:['Today','you mix it'],n:'1.25 lb',c:'potassium nitrate, tank 2'}];
// ---- laptop
const zn=z=>`<span><small>${z[0]}</small><b>${z[1]} min</b></span>`;
const zones=`<div class="z4">${ZN.slice(0,5).map(zn).join('')}<div>${ZN.slice(5).map(zn).join('')}<p>Their clock is offline.<br>They go when it is back.</p></div></div>`;
const row=(a,held)=>`<div class="ask4 ${held?'held':''}">${tile(a,56)}<b class="t">${a.t}</b><span class="y">${a.y}</span>${a.o?`<span class="o">${a.o}${arrow(36)}</span>`:''}<b class="n">${a.n}</b>${a.z?'':`<span class="c">${a.c}</span>`}<b class="w1">${a.w[0]}</b><span class="w2">${a.w[1]||''}</span>${held?`<span class="hl">${held}</span>`:k('Leave it','lv')+k(a.yes||'Approve','go')}</div>${a.z?zones:''}`;
const list4=(A,held={})=>`<div class="cd l4">${A.map(a=>row(a,held[a.t])).join('')}</div>`;
const HS=[['iso-a','House A'],['iso-b','House B'],['iso-glass','Glass house']];
const houses=(hold=-1)=>`<div class="cd s4"><h3>Suggestions by house</h3>${HS.map((h,i)=>`<div><img src="${HOUSES}${h[0]}.webp"><b>${h[1]}</b><span class="seg"><a class="${i==hold?'':'on'}">Suggest</a><a class="${i==hold?'hd4':''}">Hold</a></span></div>`).join('')}</div>`;
const front=(sub,b)=>lap('Houses & Fields',head('Autopilot',{mid:`<span class="mu">${sub}</span>`,keys:k('Limits','w')+k('What it did','w')}).replace('<h1>',k('Overview','w bk','l')+'<h1>'),`<div class="p4">${b}</div>`,{place:'Overview',raw:1});
const tick=s=>`<span class="tk" style="width:${s}px;height:${s}px">${ico('tick',s*.6,'#fff',3.2)}</span>`;
// ---- phone
const zl=z=>`<div><span>${z[0]}</span><b>${z[1]} min</b></div>`;
const pcard=(a,open)=>`<article class="cd c4">${tile(a,44)}<b class="t">${a.t}</b><span class="y">${a.y}</span><span class="n">${a.o?`<em>${a.o}</em>${arrow(22)}`:''}<b>${a.n}</b></span>${a.z?`<span class="ch4">${ico(open?'u':'d',20,C.mut,2.2)}</span>`:''}${open?`<div class="zl">${ZN.slice(0,5).map(zl).join('')}<div class="wt"><p>2 wait, their clock is offline</p>${ZN.slice(5).map(zl).join('')}</div></div>`:a.z?'<p class="of">2 wait, their clock is offline</p>':''}<div class="kr4"><span><b>${a.pw[0]}</b>${a.pw[1]}</span>${k('Leave it','lv')}${k('Approve','go')}</div></article>`;
const ph4=(sub,b)=>phone('Houses',phead('Autopilot',sub,'',1),`${b}<div class="t4">${['Asks 4','Limits','Did'].map((x,i)=>k(x,i?'w':'on')).join('')}</div>`,{time:'8:05'});
const doneL=`<div class="cd dn4">${tick(28)}<p><b>Water 7 zones, once</b><span>5 are sent, and the clock has them. 2 go when their clock is back.</span></p>${k('Undo','un')}</div>`;
document.body.innerHTML=`<div class="all">${front('4 wait for your yes',list4(ASK)+houses())}${front('2 wait for your yes',list4(ASK.slice(1),{'Add potassium in House B':'House B is on Hold'})+doneL+houses(1))}${ph4('4 wait for your yes',ASK.map(a=>pcard(a)).join(''))}${ph4('4 wait for your yes',ASK.map((a,i)=>pcard(a,!i)).join(''))}</div>`;
