// Autopilot, round 4: the kept page, better made. The frame is parts.js; the symbols are What comes on when's (round-3/what-comes-on-when/symbols.js) with the two below added.
// One way of reading for every ask: what and why, how much (green is what it would be, gray what it is now), when, two keys. First lines stand on one baseline, second lines on another.
// zones and figures: growing/round-2/1-autopilot.js. Saturday's date: 4-clocks.js. The vents' night figures: 2-air.js. The sap test and tank 2: 3-feed.js
SYM.drip=()=>`<path d="M5 13H59" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M5 13H59" stroke="${MT}" stroke-width="4" stroke-linecap="round"/>`+[19,45].map(x=>`<path d="M${x} 18V24" stroke="${O_}" stroke-width="5" stroke-linecap="round"/><path d="M${x} 32c6 8 9.500 11.500 9.500 16.500a9.500 9.500 0 0 1-19 0c0-5 3.500-8.500 9.500-16.500Z" fill="${BL}" ${ST}/>`).join('');
// the Dosatron on its tank
SYM.feed=()=>`<path d="M6 21H58" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M6 21H58" stroke="${MT}" stroke-width="4" stroke-linecap="round"/><path d="M23 27V13a9 9 0 0 1 18 0V27Z" fill="${BL}" ${ST}/><path d="M32 28V50" ${ST}/><path d="M16.500 47H47.500L46 59H18Z" fill="#a9c78a"/><path d="M14.500 36H49.500L46 59H18Z" ${ST} fill="none"/>`;
PLACES.find(p=>p[0]=='Fields')[1]='<em class="ho">7 dry by Sunday</em>'; // FAMILY.md
const tile=(a,s)=>`<span class="tl ${a.k}" style="width:${s}px;height:${s}px">${sym(a.k,Math.round(s*.76))}</span>`;
const arrow=w=>`<svg viewBox="0 0 ${w} 16" width="${w}" height="16"><path d="M2 8H${w-4}M${w-10} 2l6.500 6-6.500 6" fill="none" stroke="${C.g4}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ZN=[['Front Field South',60],['Front Field North',55],['Glass Front',45],['Glass North',45],['Glass East',45],['Hill Garden',45,1],['Berry Patches',45,1]];
// What it saw: r [the reading now, what it is, where the line is]; p the same in one line, for the phone.
// Soil 53% and 42%, 60% the line: growing/round-4-autopilot (wet). House A 63% and 57%: growing/round-1/house.js (days7). 91° is the forecast outside: water-and-steering, r15.
// Stems: Monday's walk 12, 13, 12 mm (phone-layout/round-5/walk.js), over 12 is leafy (walk-round-7/rules.js). 189 to 203 ppm, June 21, half the usual step: growing/round-2/3-feed.js
const ASK=[
 {k:'drip',t:'Water 7 zones',n:'45 to 60 min more',y:'No rain came',r:['53%','soil in Front Field South','42% by Sunday, too dry under 60%'],p:'soil, too dry under 60%',w:['Sat, July 10','6 am'],yes:'Approve all 7',z:1},
 {k:'roof',t:'Open House A vents at',n:'80°, not 78°',y:'Warmer days turn leaf to fruit',r:['13 mm','thickest stem, Monday’s walk','over 12 is too leafy'],p:'stem, over 12 is too leafy',w:['From today','nights 77°, not 75°'],pw:['From today','nights 77°']},
 {k:'drip',t:'Water House A',n:'30 min more',y:'91° outside on Saturday',r:['63%','soil in beds 2 to 4','57% by Friday, too dry under 60%'],p:'soil, under 60% on Friday',w:['Sat, July 10'],pw:['Sat, July 10','beds 2 to 4']},
 {k:'feed',t:'Add potassium nitrate, House B,',pt:'Add potassium in House B,',n:'1.25 lb',y:'One sap test says it is falling',r:['189 ppm','potassium in the feed','203 with it, half the usual step'],p:'in the feed, sap test falling',w:['Today’s fill','tank 2, you mix it'],pw:['Today','you mix it']}];
// ---- laptop
const zn=z=>`<span class="${z[2]?'ho4':''}"><small>${z[0]}</small><b>${z[1]} min</b></span>`;
const zones=`<div class="z4">${ZN.map(zn).join('')}<p>Their clock is offline.<br>They go when it is back.</p></div>`;
const keysOf=(a,first)=>k('Leave it','lv')+k(a.yes||'Approve',first?'go':'ap');
const row=(a,held,first)=>`<div class="ask4 ${held?'held':''}">${tile(a,56)}<b class="t">${a.t} <em>${a.n}</em></b><span class="y">${a.y}</span><b class="n">${a.r[0]}</b><span class="c1">${a.r[1]}</span><span class="c2">${a.r[2]}</span><b class="w1">${a.w[0]}</b><span class="w2">${a.w[1]||''}</span>${held?`<span class="hl">${held}</span>`:keysOf(a,first)}</div>${a.z?zones:''}`;
const list4=(A,held={})=>`<div class="cd l4">${A.map((a,i)=>row(a,held[a.t],!i)).join('')}</div>`;
const HS=[['iso-a','House A'],['iso-b','House B'],['iso-glass','Glass house']];
const houses=(hold=-1)=>`<div class="cd s4"><h3>Suggestions by house</h3>${HS.map((h,i)=>`<div><b>${h[1]}</b><span class="seg"><a class="${i==hold?'':'on'}">Suggest</a><a class="${i==hold?'hd4':''}">Hold</a></span></div>`).join('')}</div>`;
const front=(sub,b)=>lap('Houses & Fields',head('Autopilot',{mid:`<span class="mu">${sub}</span>`,keys:k('Limits','w')+k('What it did','w')}).replace('<h1>',k('Overview','w bk','l')+'<h1>'),`<div class="p4">${b}</div>`,{place:'Overview',raw:1});
const tick=s=>`<span class="tk" style="width:${s}px;height:${s}px">${ico('tick',s*.6,'#fff',3.2)}</span>`;
// ---- phone
const zl=z=>`<div><span>${z[0]}</span><b>${z[1]} min</b></div>`;
const pcard=(a,open,first)=>`<article class="cd c4">${tile(a,44)}<b class="t">${a.pt||a.t} <em>${a.n}</em></b><span class="y"><b>${a.r[0]}</b> ${a.p}</span>${a.z?`<span class="ch4">${ico(open?'u':'d',20,C.mut,2.2)}</span>`:''}${open?`<div class="zl">${ZN.slice(0,5).map(zl).join('')}<div class="wt"><p>2 wait, their clock is offline</p>${ZN.slice(5).map(zl).join('')}</div></div>`:a.z?'<p class="of">2 wait, their clock is offline</p>':''}<div class="kr4"><span><b>${(a.pw||a.w)[0]}</b>${(a.pw||a.w)[1]}</span>${keysOf({},first)}</div></article>`;
const ph4=(sub,b)=>phone('Houses',phead('Autopilot',sub,'',1),`${b}<div class="t4"><div>${['Asks 4','Limits','What it did'].map((x,i)=>k(x,i?'':'on')).join('')}</div></div>`,{time:'8:05'});
const doneL=`<div class="cd dn4">${tick(28)}<p><b>Water 7 zones</b><span>5 are sent, and the clock has them. 2 go when their clock is back.</span></p>${k('Undo','un')}</div>`;
document.body.innerHTML=`<div class="all">${front('4 wait for your yes',list4(ASK)+houses())}${front('2 wait for your yes',list4(ASK.slice(1),{'Add potassium nitrate, House B,':'House B is on Hold'})+doneL+houses(1))}${ph4('4 wait for your yes',ASK.map((a,i)=>pcard(a,0,!i)).join(''))}${ph4('4 wait for your yes',ASK.map((a,i)=>pcard(a,!i,!i)).join(''))}</div>`;
