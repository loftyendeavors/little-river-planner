// Autopilot, round 3. The start is growing/round-2/1-autopilot.js: its four asks, zones and limits. Saturday's date is 4-clocks.js, the night's vents 2-air.js and round-3/what-comes-on-when, the sap test and tank 2 are 3-feed.js.
// One rule for every ask: gray is what it is now, green is what it would be. Extra water happens once, so it has a date and no "now".
const drip=()=>`<path d="M4 15H60" stroke="${O_}" stroke-width="9" stroke-linecap="round"/><path d="M4 15H60" stroke="${MT}" stroke-width="3.500" stroke-linecap="round"/>`+[[19,33],[45,33]].map(([x,y])=>`<path d="M${x} 19V25" stroke="${O_}" stroke-width="5" stroke-linecap="round"/><path d="M${x} ${y}c5.500 7 8.500 10.500 8.500 15a8.500 8.500 0 0 1-17 0c0-4.500 3-8 8.500-15Z" fill="${BL}" stroke="${O_}" stroke-width="3" stroke-linejoin="round"/>`).join('');
SYM.drip=drip;
const dosa=h=>`<svg viewBox="0 0 74 208" style="height:${h}px;display:block"><g>${D14}</g><path d="M9 173H65L61.500 203H12.500Z" fill="#8fae6a"/></svg>`;
const face=(k,s)=>k=='feed'?`<span class="tl f1" style="--s:${s}px"><i>${dosa(s*.92)}</i></span>`:`<span class="tl c" style="--s:${s}px"><i>${sym(k,s*.74)}</i></span>`;
const chg=(a,b,x='')=>`<span class="ch3">${a?`<em>${a}</em>${arrow(38)}`:''}<b>${b}</b>${x}</span>`;
const ZN=[['Front Field South',60],['Front Field North',55],['Glass Front',45],['Glass North',45],['Glass East',45],['Hill Garden',45,1],['Berry Patches',45,1]];
const ASK=[
 {k:'drip',t:'One extra run, 7 zones',y:'Too dry by Sunday without it',w:'Sat, July 10, 6 am',w1:'Sat, July 10',yes:'Approve all 7',p:['','45 to 60 min',ico('d',16,'#52645a',2.2)],pc:'each, at 6 am',off:'2 go later, when their clock is back online'},
 {k:'roof',t:'Vent House A later',y:'Warmth steers leafy plants to fruit',w:'From today',w1:'From today',c:['78°','80°'],cc:'where vents open. Night 75° to 77°',pc:'night 75° to 77°'},
 {k:'drip',t:'One extra run, House A',y:'91° is on the way',w:'Sat, July 10',w1:'Sat, July 10',c:['','30 min'],cc:'beds 2 to 4',pc:'beds 2 to 4'},
 {k:'feed',t:'Add potassium in House B',y:'One sap test says it is falling',w:'Into today’s fill',w1:'Today',c:['none','1.25 lb'],cc:'potassium nitrate, tank 2. You mix it',pc:'in the fill you mix'}];
const row=a=>`<div class="a3">${face(a.k,64)}<span class="n3"><b>${a.t}</b><small>${a.y}</small></span><span class="c3">${a.c?chg(...a.c)+`<small>${a.cc}</small>`:''}</span><span class="w3">${a.w}</span><span class="k o">Leave it</span><span class="k g">${a.yes||'Approve'}</span></div>`;
const zones=`<div class="z7">${ZN.map(z=>`<span><b>${z[0]}</b><strong>${z[1]} min</strong>${z[2]?'<small class="hot">Clock is offline,<br>goes when it is back</small>':''}</span>`).join('')}</div>`;
const list=`<div class="w L3">${row(ASK[0])}${zones}${ASK.slice(1).map(row).join('')}</div>`;
const H=[['iso-a','House A'],['iso-b','House B'],['iso-glass','Glass house']];
const houses=`<div class="w H3"><h4>Suggestions by house</h4>${H.map(h=>`<div><img src="houses/${h[0]}.webp"><b>${h[1]}</b>${S3(['Suggest','Hold'],0)}</div>`).join('')}<p>On Hold, nothing is sent to that house.</p></div>`;
const laptop=lap('Overview',`${back('Overview')}<h2>Autopilot</h2><span class="mut">4 wait for your yes</span><span class="g1"></span><span class="k">Limits</span><span class="k">What it did</span>`,`<div class="pg" style="grid-template-columns:1fr 388px;align-items:start">${list}${houses}</div>`).replaceAll('Houses & fields','Houses & Fields');
const card=a=>`<div class="pc p3">${`<div class="f">${face(a.k,46)}<span class="g1"><span class="f sb"><b>${a.t}</b><small>${a.w1}</small></span><small>${a.y}</small></span></div>`}${a.off?`<p class="hot">${a.off}</p>`:''}<div class="f"><span class="g1">${chg(...(a.p||a.c))}<small>${a.pc}</small></span><span class="K o">Leave it</span><span class="K g">Approve</span></div></div>`;
const phone3=pho(`${nav2('Autopilot','4 wait for your yes')}${ASK.map(card).join('')}`,keys3(['Asks 4','Limits','Did'],0));
document.body.innerHTML=`<div class="sheet" style="width:2300px"><div style="display:flex;gap:40px;align-items:flex-start">${laptop}${phone3}</div></div>`;
