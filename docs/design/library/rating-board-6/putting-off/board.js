const BAS=JOB({ph:'P',t:'Sow Purple Basil',s:'For Wicked Oyster',f:[['Sow','2 trays of 50'],['Due','Mon 12',1],['Sown today, ready','May 20']],y:'Sown'});
const card9x=h=>`<div class="jc on9">${h}</div>`,cp=(t,h)=>`<div><h3>${t}</h3>${h}</div>`;
const nt=a=>`<div class="nt4">${a.map((t,i)=>`<p><i>${i+1}</i><span>${t}</span></p>`).join('')}</div>`;
const HP=(s='Apr 15, <em>2 late</em>')=>ph3('Thursday '+ico('d',18),s,'<span class="pk">Week</span>'+arr),DP=(x={})=>dts(['','3 done',0,'4 left',0,'1 job',0].map((v,i)=>x[i]??(i==0?'2 late':v)),3,12,{td:3});
const PSEED=n=>gp3(gh3('seed',`Seed ${n} beds`,`${n} jobs`)+(n>3?jo('donato','Donato','Front Field North 7','20 ft'):'')+jo('french','French Breakfast','Front Field Extension 1','35 ft')+jo('blushella','Blushella','Front Field Extension 2','35 ft')+jo('donato','Donato','Front Field Extension 3','35 ft'));
const PLATE=gp3(`<div class="gh3"><b style="color:#b8390a">Late</b><span>since Monday</span></div>`+jo('P','Purple Basil','Sow, for Wicked Oyster',tr1(T_.P,2))+jo('T','Thai Basil','Sow, for Wicked Oyster',tr1(T_.T,2))+`<div class="lf">${ky('All to tomorrow')}${ky('All done')}</div>`);
const PDONE=gp3(`<div class="gh3">${tkc(24)}<b style="color:var(--mut)">Done today</b><span>3 jobs</span></div>`);
const base=(x={},s)=>HP(s)+DP(x)+`<div class="ls3">${PLATE}${PSEED(4)}</div>`,SHT=(h)=>PH('Today',base(),`<div class="vl8"></div><div class="sheet9"><div class="jc">${h}</div></div>`);
const S1=SHT(JOB()),S2=PH('Today',HP()+DP({3:'3 left'})+`<div class="ls3">${PLATE}${PSEED(3)}</div>`,MSG('donato','Donato, to Monday','First radishes May 10, not May 6')),S3=SHT(TWR(358)),S4=SHT(CAL);
const S5=PH('Today',HP('Apr 15, 3 of 7 done')+DP({0:'12 done',4:'2 jobs'})+`<div class="ls3">${PSEED(4)}${PDONE}</div>`,MSG('','2 jobs, to tomorrow','Basil ready May 21, not May 17'));
const S6=PH('Today',base(),`<div class="vc"><div class="f">${head(40)}<p>“Put Donato off to Thursday”<b>To Thu 22?</b>First radishes May 13, not May 6</p></div><div class="two9">${ky('No')}${ky('Yes','g')}</div></div>`);
const S7=SHT(WAY(358));
document.body.innerHTML=`<div class="sheet"><h1>Putting off a job, still two presses</h1>
<h2>Before, and now</h2><div class="b2"><div><h3 class="bh">Before</h3><img src="${HERE}pics/before-laptop.webp"></div><div><h3 class="bh">Now</h3><div class="half9">${PAGE().replace(' alone','').replace('id="jobcard"','')}</div></div></div>
<h2>Now, at the size of your laptop <small>Press the job, press Tomorrow</small></h2><div class="stage" id="main">${PAGE({h:842})}</div>
${nt(['<b>Seeded comes first, then three days.</b> Note, seed used and skip wait behind More.','<b>Late jobs go together,</b> in one press.','<b>The answer stands here,</b> in white, with Undo. See below.'])}
<h2>What a press opens <small>At true size, the same on the phone</small></h2><div class="c4 stage">${cp('One late job',card9x(BAS))}${cp('The next crop is in the way',card9x(WAY()))}${cp('Towers: one line for five rounds',card9x(TWR()))}${cp('Pick a day',card9x(CAL))}</div>
${nt(['<b>It says which crop moves, from when, to when.</b> The bed shows the old place pale, the new one in full.','<b>Move both, or keep the day.</b> Nothing moves before your yes.','<b>Green days fit. A press on one does it.</b> The others are only pale.'])}
<div class="v2" style="margin-top:32px"><div><h3 class="bh">After the press</h3><div class="crop">${MSG('donato','Donato, to Monday','First radishes May 10, not May 6')}</div></div><div><h3 class="bh">By voice, in Scout’s line</h3><div class="crop">${sline('Donato to Thu 22? <em>First radishes May 13, not May 6</em>',ky('No')+ky('Yes','g'))}</div></div></div>
<h2>On the phone</h2><div class="ph7">${[['Before','<img src="'+HERE+'pics/before-phone.webp" class="bfp">'],['Now: the job, pressed',S1],['Monday, pressed',S2],['Pick a day',S4],['The next crop is in the way',S7],['Towers, one line for five rounds',S3],['All to tomorrow, pressed',S5],['By voice',S6]].map(x=>`<div><h3>${x[0]}</h3>${x[1].replace('<div class="fr3"','<div class="fr3 alone"')}</div>`).join('')}</div>
<p class="ex">Jobs, beds, crops and days are from your plan for 2027. What is late, done or said is an example, and the moved days are counted from the plan’s own.</p></div>`;
const q=(r,s,n,mp,i=0)=>{const e=document.querySelector(r).querySelectorAll(s)[i];if(!e)return console.log('no mark',s);e.dataset.m=n;e.dataset.mp=mp};
q('#main','#jobcard',1,'2,2');q('#main','.lf',2,'2,8');q('#main','.sl',3,'0,0');
q('.c4','.jc',1,'4,0',1);q('.c4','.two9',2,'8,12',0);q('.c4','.cg',3,'10,60');
