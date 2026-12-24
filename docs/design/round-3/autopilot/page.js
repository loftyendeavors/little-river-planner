// Autopilot, round 3, second drawing. The start is growing/round-2/1-autopilot.js: its four asks, zones and limits. Saturday's date is 4-clocks.js, the vents' night figures 2-air.js, the sap test and tank 2 3-feed.js.
// One way of reading for every ask: what and why, the figure (green is what it would be, gray what it is now), when, two keys. All new figures stand on one edge.
SYM.drip=()=>`<path d="M5 13H59" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M5 13H59" stroke="${MT}" stroke-width="4" stroke-linecap="round"/>`+[19,45].map(x=>`<path d="M${x} 18V24" stroke="${O_}" stroke-width="5" stroke-linecap="round"/><path d="M${x} 32c6 8 9.500 11.500 9.500 16.500a9.500 9.500 0 0 1-19 0c0-5 3.500-8.500 9.500-16.500Z" fill="${BL}" ${ST}/>`).join('');
// the Dosatron on its tank, in the same line and colors as the rest
SYM.feed=()=>`<path d="M6 21H58" stroke="${O_}" stroke-width="10" stroke-linecap="round"/><path d="M6 21H58" stroke="${MT}" stroke-width="4" stroke-linecap="round"/><path d="M23 27V13a9 9 0 0 1 18 0V27Z" fill="${BL}" ${ST}/><path d="M32 28V50" ${ST}/><path d="M16.500 47H47.500L46 59H18Z" fill="#a9c78a"/><path d="M14.500 36H49.500L46 59H18Z" ${ST} fill="none"/>`;
const tile=(k,s=60)=>`<span class="tl ${k=='feed'?'g':''}" style="width:${s}px;height:${s}px">${sym(k,s*.74)}</span>`;
const ZN=[['Front Field South',60],['Front Field North',55],['Glass Front',45],['Glass North',45],['Glass East',45],['Hill Garden',45,1],['Berry Patches',45,1]];
const ASK=[
 {k:'drip',t:'Water 7 zones, once',y:'Too dry by Sunday if not',w:['Sat, July 10','6 am'],pw:'Sat, July 10, 6 am',yes:'Approve all 7',n:'45 to 60 min',z:1},
 {k:'roof',t:'Open House A vents at',y:'Too leafy, run it warmer',w:['From today'],pw:'From today, nights 77°',o:'78°',n:'80°',c:'nights 75° to 77°'},
 {k:'drip',t:'Water House A, once',y:'91° is on the way',w:['Sat, July 10'],pw:'Sat, July 10, beds 2 to 4',n:'30 min',c:'beds 2 to 4'},
 {k:'feed',t:'Add potassium in House B',y:'One sap test says it is falling',w:['Today’s fill','you mix it'],pw:'Today, you mix it',n:'1.25 lb',c:'potassium nitrate, tank 2'}];
const zones=`<div class="z7">${ZN.map(z=>`<span><b>${z[0]}</b><strong>${z[1]} min</strong></span>`).join('')}<p class="hot">Their clock is offline. They go when it is back.</p></div>`;
const row=a=>`<div class="a3">${tile(a.k)}<span><b class="t">${a.t}</b><small>${a.y}</small></span><span class="was">${a.o?`${a.o}${arrow(38)}`:''}</span><span>${a.z?'':`<b class="n">${a.n}</b><small>${a.c}</small>`}</span><span class="when">${a.w[0]}<small>${a.w[1]||''}</small></span><span class="k o">Leave it</span><span class="k g">${a.yes||'Approve'}</span></div>${a.z?zones:''}`;
const list=A=>`<div class="w L3">${A.map(row).join('')}</div>`;
const HS=[['iso-a','House A'],['iso-b','House B'],['iso-glass','Glass house']];
const houses=`<div class="w H3"><h4>Suggestions by house</h4>${HS.map(h=>`<div><img src="houses/${h[0]}.webp"><b>${h[1]}</b>${S3(['Suggest','Hold'],0)}</div>`).join('')}<p>On Hold, nothing is sent to that house.</p></div>`;
const lapA=(head,left,right)=>lap('Overview',head,`<div class="pg" style="grid-template-columns:${right?'1fr 388px':'1fr'};align-items:start">${left}${right||''}</div>`).replaceAll('Houses & fields','Houses & Fields');
const front=(sub,left)=>lapA(`${back('Overview')}<h2>Autopilot</h2><span class="mut">${sub}</span><span class="g1"></span><span class="k">Limits</span><span class="k">What it did</span>`,left,houses);
const card=a=>`<div class="pc p3"><div>${sym(a.k,28)}<b class="t">${a.t}</b><span class="n">${a.o?`<em>${a.o}</em>${arrow(22)}`:''}${a.n}${a.z?ico('d',16,'#52645a',2.4):''}</span></div><div class="s"><span>${a.y}</span><span>${a.pw}</span></div>${a.z?'<p class="hot">2 wait, their clock is offline</p>':''}${pair('Leave it','Approve')}</div>`;
const T3=on=>keys3(['Asks'+(on.n?' '+on.n:''),'Limits','Did'],on.i);
const phA=(sub,b,on,x='')=>pho(`${nav2('Autopilot',sub)}${b}${x}`,T3(on));
const show=h=>{document.body.innerHTML=`<div class="sheet" style="width:2300px"><div style="display:flex;gap:40px;align-items:flex-start">${h}</div></div>`};
show(front('4 wait for your yes',list(ASK))+phA('4 wait for your yes',ASK.map(card).join(''),{n:4,i:0}));
