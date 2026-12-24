const $=(h)=>{const d=document.createElement('div');d.innerHTML=h;return d.firstElementChild},nt=a=>a.map((t,i)=>`<p><i>${i+1}</i><span>${t}</span></p>`).join('');
const N='Front Field North',So='Front Field South',XN='FF Ext North',P='Pool Garden',beans=A=>A.act('crop:bean_bush'),J2=A=>{beans(A);A.bed(N+' 10');A.bed(N+' 11')};
const step=(i,t,s)=>`<div class="stp"><div class="tx"><i>${i}</i><h3>${t}</h3><p>${s}</p></div><div class="fr" id="s${i}"></div></div>`;
document.body.innerHTML=`<div class="sheet"><h1>Successions: press beds, and the weeks fill</h1><p class="lead">Hold a crop. The beds that can take its next sowing turn white. Each one you press fills its weeks.</p>
<div class="duo"><div><h2>Before</h2><div class="old"></div></div><div><h2>Now</h2><div class="hf"><div id="now"></div></div></div></div>
<div class="nts">${nt(['<b>One box is one week.</b> Full is what you asked for. A hole is orange, and so is too much.','<b>The next sowing,</b> with the day the planner picked so that picking never stops.','<b>White beds fit.</b> Dimmer is the wrong size, dimmest had the same family. The rest are taken.'])}</div>
<h2 class="mt">Three ways in, one page</h2><div class="ways"><div><p><b>From the Map:</b> press an open bed, then the crop.</p><div class="cr" id="w1"></div></div><div><p><b>From Forecast:</b> press weeks with nothing.</p><div class="cr fc"></div></div><div><p><b>From a crop.</b></p><div class="cr" id="w3"></div></div></div>
<h2 class="mt">The job, step by step</h2><div class="stps">
${step(1,'Beds answer','Sowing 1 is in your plan. The planner asks for the next on June 5.')}${step(2,'Press a bed','North 10 takes sowing 2. The page asks for June 26.')}
${step(3,'Pull one later','Sowing 3 a week later: one week with 1 lb, then one with 6.4 lb too much.')}${step(4,'Move it, or take it out','Press the sowing, then another white bed. Now it is in Extension North 3.')}
${step(5,'Or Scout does the rest','One press fills the open weeks. One press takes it back.')}${step(6,'No bed is open','At 26 lb a week the beds run out. Two ways out: a shorter bed, or an earlier day.')}
</div>
<h2 class="mt">At the size of your laptop</h2><div class="big"><div class="stage"><div id="lap"></div></div><div class="side">${nt(['<b>Set how much a week.</b> Every box is measured against it.','<b>Press a sowing</b> to pull it a week, move it or take it out.','<b>The reason stands in words</b> only on the bed you point at.','<b>The number is the same</b> on the bed and under the weeks.','<b>One green key</b> says what goes into your plan. Nothing does before.']).replace(/<p><i>(\d)/g,(m,d)=>`<p><i>${+d+3}`)}<div class="pt0"><h3>What a bed says when you point at it</h3><div id="pts"></div></div><div class="dn"><h3>After you press it</h3><div id="done"></div></div></div></div>
<h2 class="mt">The same page with other crops</h2><div class="stps oth"><div class="oc"><p><b>Lettuce:</b> picked in three days, so a bed a week. The day is the day you sow the trays.</p><div class="fr" id="o1"></div></div><div class="oc"><p><b>Carrots,</b> as your plan has them: 20 lb a week is passed twice, and six weeks have none.</p><div class="fr" id="o2"></div></div></div>
<h2 class="mt">On the phone</h2><div class="phs">${[['Beds answer','The number on each garden: beds that fit'],['Beds pressed','Three weeks for each press'],['One sowing pulled','The hole and the overlap show'],['Scout did the rest','Undo, or add them'],['Added','What follows, in one line']].map((t,i)=>`<div><h3>${t[0]}</h3><p>${t[1]}</p><div id="p${i}"></div></div>`).join('')}</div>
<div class="ask"><p><b>Your own beans, a question.</b> Your plan has none from August 2 to 29, then about 21 lb a week in September, because Pool Garden 4, 5 and 6 are all sown July 12. Sown June 28, June 7 and July 19 instead, they give 6 to 8 lb every week to October 3. Shall I move them? I would.</p><div class="fr" id="q"></div></div>
<p class="ex">Real: beds, plantings, days, pounds and heads, from your plan of December 21. Examples: 7 lb, 26 lb, 80 heads and 20 lb a week, and their first and last weeks. On the bean pages your three Pool Garden beds of beans are left out, so those beds show open. Lettuce in towers is not counted.</p></div>`;
const M=(id,o,f)=>{const A=mount(document.getElementById(id),{still:1,...o});f(A);A.draw();return A};
const pt={W:900,gardens:[N,XN]};
M('now',{},J2);M('w1',{W:940,gardens:[N,XN]},A=>A.bed(N+' 10'));M('w3',{W:940,gardens:[N,XN]},A=>0);
M('s1',pt,beans);M('s2',pt,A=>{beans(A);A.bed(N+' 10')});
M('s3',pt,A=>{J2(A);A.bed(So+' 6');A.act('pick:'+A.S.L[2].id);A.act('shift:7')});
M('s4',pt,A=>{J2(A);A.bed(So+' 6');A.act('pick:'+A.S.L[2].id);A.bed(XN+' 3')});
M('s5',{...pt,gardens:[So,XN]},A=>{J2(A);A.act('rest:')});
M('s6',{...pt,gardens:[P,XN],real:1},A=>{beans(A);A.S.want=26;A.act('rest:')});
{const A=M('lap',{},A=>{J2(A);A.bed(So+' 6')});A.hover(N+' 2')}
{const S=J('bean_bush');[['North 10',155],['North 11',176],['South 6',197]].forEach(([k,d])=>S.L.push(put(S,'Front Field '+k,d)));const A=answers(S,218,{miss:7});document.getElementById('pts').innerHTML=[[N+' 12',1],['Front Field Extension 1',.66],[N+' 2',.32],[N+' 5',0]].map(([k,o])=>{const x=A[k];return`<div class="pr"><i style="${o?`background:linear-gradient(rgba(255,255,255,${o}),rgba(255,255,255,${o})),#d3b993`:'background:#cbc49d'}"></i><p><b>${short(k)}</b>${x.why}${/fit|amount/.test(x.st)?`, ${fz(x.wk)} lb a week`:''}</p></div>`}).join('')}
M('done',{W:520,gardens:[N]},A=>{J2(A);A.bed(So+' 6');A.bed(So+' 10');A.act('add:')});
M('o1',{W:1130,gardens:[N,XN]},A=>{A.act('crop:lettuce_head');A.act('rest:')});M('o2',{W:1130,gardens:[N,XN],real:1},A=>A.act('crop:carrot'));
const ph={phone:1};M('p0',ph,beans);M('p1',ph,J2);M('p2',ph,A=>{J2(A);A.bed(So+' 6');A.act('pick:'+A.S.L[2].id);A.act('shift:7')});M('p3',ph,A=>{J2(A);A.act('rest:')});M('p4',ph,A=>{J2(A);A.act('rest:');A.act('add:')});
M('q',{W:2256,gardens:[P],real:1},A=>beans(A));
document.fonts.ready.then(()=>{const mk=(root,sel,n,dx=0,dy=0,i=0)=>{const s=document.querySelectorAll(root+' '+sel)[i];if(!s)return console.log('no mark '+n+sel);const h=document.querySelector('.sheet'),a=s.getBoundingClientRect(),b=h.getBoundingClientRect();h.append($(`<i class="mkk" style="left:${a.left-b.left+dx}px;top:${a.top-b.top+dy}px">${n}</i>`))};
mk('#now','.xcell',1,-14,-16);mk('#now','.xhand',2,-22,8);mk('#now','.xbh[data-b="Front Field South 10"]',3,2,102);
mk('#lap','.xaim',4,-14,-14);mk('#lap','.xsow',5,-30,3);mk('#lap','.xtip',6,-16,-14);mk('#lap','.xnn',7,32,-1,3);mk('#lap','.skey.solid',8,-16,-14)});
