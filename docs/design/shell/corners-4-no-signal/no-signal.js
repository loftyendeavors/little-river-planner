//use ../../forecast-crops/round-1/data.js
//use ../../today-widgets/round-1/data.js
//use ../../today-widgets/round-5/today.js
// No signal, and a save that failed, from the parts. What it says and does is ../corners-2/no-signal.png (kept December 24). The page behind is the newest Today (today-widgets/round-5): its list, dial and widgets come from that file.
document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="../../today-widgets/round-5/today.css">');
Object.assign(IC,{nosig:'<path d="M4 4l16 16M8.500 15.800a5 5 0 0 1 7 0M5.200 12.400a9.700 9.700 0 0 1 4.300-2.500M13.500 9.600a9.700 9.700 0 0 1 5.300 2.800M2 9a14.500 14.500 0 0 1 4.600-2.900M10.600 4.900A14.500 14.500 0 0 1 22 9M12 19.300h.01"/>',cam:'<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4Z"/><circle cx="12" cy="13" r="3.500"/>',pause:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>'});
const qDn=ico('d',16,C.mut,2.2),qTick=(s=20)=>`<span class="rg on" style="width:${s}px;height:${s}px">${ico('tick',s*.6,'#fff',3.4)}</span>`;
// her line. Silenced it is the planner's own: no head, no Silence key
const qLn=(sp,ph,t,s,keys='',o={})=>`<div class="says ${o.bad?'bad':''} ${ph?'onph':''} ${o.inl?'inl':''}"><div class="top">${sp?crest(36):''}<p><b class="${o.bad?'ho':''}">${t}</b><small>${s}</small></p>${ph&&!o.inl?'':(sp&&!o.bad?k('Silence','q'):'')+keys}</div>${ph&&!o.inl?`<div class="kr">${sp&&!o.bad?k('Silence','q'):''}${keys}</div>`:''}${o.wait?`<div class="wait">${ico('pause',24,C.mut,1.6)}<span>${o.wait}</span><span>step 3 of 4</span></div>`:''}</div>`;
const Q={drop:(sp,ph)=>qLn(sp,ph,'No signal. Keep working.',`It’s kept on this ${ph?'phone':'laptop'}.`,'',{inl:1}),
 back:(sp,ph)=>qLn(sp,ph,'Signal’s back, 2 sent','Saturday’s water and the photo','',{inl:1}),
 ask:(sp,ph)=>qLn(sp,ph,'Still want House A’s vents at 78°?',ph?'Set at 8:05. It’s 81° in there now.':'You set it at 8:05 am. It’s 81° in there now.',k('Leave it')+k('Send 78°','go')),
 bad:(sp,ph)=>qLn(sp,ph,'20 lb of cucumbers isn’t saved','Everything before it is saved.',k('Save it','go'),{bad:1}),
 mid:(sp,ph)=>qLn(sp,ph,'20 lb of cucumbers isn’t saved','Everything before it is saved.',k('Save it','go'),{bad:1,wait:ph?'Friday’s cucumbers wait':'Moving cucumbers to Friday waits for this'})};
// what waits, and take it back
const qWL=[['houses','House A, vents at 78°','Not sent. Set 8:05 am',1],['drop','Front Field South, 60 min','Not sent. For Saturday',1],['cam','Photo of thrips, House A','Not sent',0]],qWP=[qWL[0],['drop','Water, 60 min','Saturday. Not sent',1],['cam','Photo of thrips','Not sent',0]];
const qList=(sp,ph)=>`<section class="cd ${ph?'wph':'wlap'}"><div class="f wh">${sp?crest(ph?32:36):''}<h3 class="t20">3 waiting for signal</h3><span class="g"></span>${k('Close')}</div>${(ph?qWP:qWL).map(x=>`<div class="rw" style="grid-template-columns:44px 1fr auto;--rh:64px"><span class="icq">${ico(x[0],24,C.g4)}</span><p><b>${x[1]}</b><small>${x[2]}</small></p>${x[3]?k('Take back'):'<span></span>'}</div>`).join('')}<div class="kept">${qTick(24)}12 changes are kept on this ${ph?'phone':'laptop'}</div></section>`;
// the right end of the bar: Scout's place, where it stands for hours
const qEnd=(sp,st)=>{const say=t=>`<a class="mark">${t}</a>`,sc=`<a class="sc">${crest(28)}Scout ${ico('mic',20,C.g4)}</a>`,sil=`<a class="sil"><i>${crest(28)}</i>Scout, silent</a>`,no=ico('nosig',20);
 if(st=='off')return sp?say(`${crest(28)}No signal <span>3 waiting</span>${qDn}`):say(`${no}No signal <span>3 waiting</span>${qDn}`)+sil;
 if(st=='drop')return sp?say(`${crest(28)}No signal`):say(`${no}No signal`)+sil;
 if(st=='back')return sp?sc:say(`${qTick()}Signal’s back <span>2 sent</span>`)+sil;
 if(st=='ask')return say(`1 waiting${qDn}`)+(sp?sc:sil);return sp?sc:sil};
const qSwap=(h,a,b)=>{if(!h.includes(a))throw Error('Today changed: '+a);return h.replace(a,b)};
// readings that are old: gray, with the time they were read
const qOld=()=>{let h=W.house();[['<span>Houses</span>','<span>read at 7:50 am</span>'],['inside now','at 7:50 am'],['class="cd "','class="cd old"']].forEach(r=>h=qSwap(h,...r));return h};
const qWater=()=>qSwap(qSwap(W.water(),'45 to 60 in all 7','Not sent yet'),k('Leave','q')+k('Approve','go'),k('Take back'));
const qLap=(sp,o={})=>{const st=o.st||'off',on=st!='off'&&st!='drop';let h=lap('Today',top_('Thursday, July 8')+WKJ,span(6,(o.line||'')+work(TOTS,JOBS))+span(3,on?W.house():qOld())+span(3,W.pick()+(on?W.water():qWater())));
 return h.replace(/<a class="sc">.*?<\/a>(?=<\/div>)/,qEnd(sp,st)).replace(/<\/div>$/,(o.pop?qList(sp):'')+'</div>')};
const qStrip=(sp,n=3)=>`<div class="strip">${sp?crest(32):ico('nosig',24)}<b>No signal</b>${n?`<span class="mu">${n} waiting</span><span class="g"></span>${qDn}`:''}</div>`;
const qPh=(sp,slot,time,runs=1)=>phone('Today',phead('Thursday, July 8','8 jobs, <b class="ho">2 late</b>',k('Week','w')+(sp?'':`<span class="k sq w pale">${crest(32)}</span>`)),pwk()+slot+`<div class="ptot"><a><b class="t20">265</b><br>heads to pick</a><a><b class="t20">294</b><br>to set out</a><a class="o"><b class="t20">4</b><br>sheets to sow</a></div>`+card({c:'jl',body:`<div ${runs?'data-runs':''} class="jobs">${list({cols:'1fr auto 24px',rows:PJ,h:54})}</div>`}),{time});
const qCut=(h,x,y,w,H)=>`<div class="cut" style="width:${w}px;height:${H}px"><div style="margin:${-y}px 0 0 ${-x}px">${h}</div></div>`;
const qLine=[12,188],qBar=[863,0]; // where a piece is cut: her line over the list, or the right end of the bar
const qRow=(t,s,H,a)=>`<div class="st9"><div class="cap">${t}<small>${s}</small></div>${across(...a.map(x=>x[1]?qCut(x[0],...x[1],844,H):qCut(x[0],0,0,390,H)))}</div>`,PS='../corners-2/shots/';
const qSt=(n,t)=>[[qLap(1,{st:n,line:Q[n](1)}),qLine],[qPh(1,Q[n](1,1),t)],[qLap(0,{st:n,line:Q[n](0)}),qLine],[qPh(0,Q[n](0,1),t)]];
board('No signal, and a save that failed','What you kept, on the newest Today. Scout says it in her one line. Silenced, the planner still shows it, without her.',
sec('For hours',across(qLap(1),qPh(1,qStrip(1),'8:40',0),qPh(0,qStrip(0),'8:40',0)),'one small mark in Scout’s place, and old readings go gray. Laptop and first phone: Scout speaking. Second phone: silenced'),
`<section class="sec duo"><h2>Scout speaking</h2><h2>Scout silenced</h2></section>`,
qRow('The signal drops','Her line shows for 8 seconds, then only the mark. Silenced, only the mark.',368,[[qLap(1,{st:'drop',line:Q.drop(1)}),qLine],[qPh(1,Q.drop(1,1),'7:52')],[qLap(0,{st:'drop'}),qBar],[qPh(0,qStrip(0,0),'7:52')]]),
qRow('Pressed','What waits, and take it back.',536,[[qLap(1,{pop:1}),qBar],[qPh(1,qList(1,1),'8:40')],[qLap(0,{pop:1}),qBar],[qPh(0,qList(0,1),'8:40')]]),
qRow('The signal is back','For 8 seconds. It names only what has gone.',368,[[qLap(1,{st:'back',line:Q.back(1)}),qLine],[qPh(1,Q.back(1,1),'9:25')],[qLap(0,{st:'back'}),qBar],[qPh(0,Q.back(0,1),'9:25')]]),
qRow('A house setting older than an hour','The one question. Nothing goes to the house until you press.',368,qSt('ask','9:25')),
qRow('A save that failed','The only orange line, one key. It stays until it is saved.',368,qSt('bad','10:10')),
qRow('It fails while Scout is on a job','The failed save goes first. Her job waits in the same line, then goes on by itself.',368,qSt('mid','10:10')),
sec('The page you kept',`<div class="across old">${['lap.png','ph1.png','ph0.png','lap-list.png'].map(x=>`<img src="${PS+x}" style="height:421px">`).join('')}</div>`),
`<p class="eg">The jobs and beds are from your plan. The signal, the times, the temperatures, what waits and the 20 lb are examples.</p>`);
