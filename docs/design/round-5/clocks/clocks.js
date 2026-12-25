// Thursday, July 8, 8:05 am. Four water clocks and their gardens. Blue is water: strong went out, pale is to come. Green is pressed. Orange is the one trouble. [garden, minutes, done today]
IC.drop='<path d="M12 3.500c3.500 4.300 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.700 5.500-10Z"/>';
const C205=[['Berry Patch Large',13],['Berry Patch Small',13],['Hill Garden',15]],C175=[['Front Field South',37,'5:16'],['Front Field North',20,'5:36'],['Glass Front',16,'5:52'],['Glass North',8,'6:00'],['Glass East',10,'6:10']],GH2=[['Beds 2 to 4',42,'6:42'],['Cherry, bed 1',36,'7:18']],BAG=[['Peppers',30,'']];
// Two questions, left to right (December 25: "Still need more clarity and visual logic"): did it run today, and does it need more. The days to come are a quiet part of their own, with their minutes.
// One scale for every bar: the whole track is 60 min, the longest run. m: minutes set, out: minutes gone. Nothing dashed (his word, December 19)
const MAX=60,wb=(m,out=m,c='')=>`<i class="tr ${c}"><i class="n" style="width:${m/MAX*100}%"></i>${out?`<i class="t" style="width:${out/MAX*100}%"></i>`:''}</i>`,none='<i class="tr"></i>';
const ok=t=>`<small class="ok">${ico('tick',18,C.g4,3)}${t}</small>`;
const days=(m,o={})=>`<span class="dy">${[0,1,2].map(i=>o[i]?`<a class="${o[i][1]}">${o[i][0]}</a>`:`<a>${m} min</a>`).join('')}</span>`;
const heads=()=>`<div class="dh a"><span></span><span></span><span class="sc0"><b>Today, Thu 8</b>60 min</span><span></span><span></span><span></span>${['Fri 9','Sat 10','Sun 11'].map(d=>`<b class="c">${d}</b>`).join('')}</div>`;
const wn=(c='',t='Water')=>`<a class="wn ${c}">${ico('drop',18,'currentColor',2)}${t}</a>`,ky=t=>`<a class="wn o">${t}</a>`;
// a row, or a row pressed: what to do opens in the row itself, and only that day is marked
const zr=(z,o={})=>`<div class="zr a ${o.on?'on':''}"><p><b>${z[0]}</b>${o.s?`<small class="${o.sc||'ho'}">${o.s}</small>`:''}</p>${o.on?`<span class="ed">${o.on}<span class="g"></span>${kx('q')}</span>`:`${o.b||wb(z[1])}<b class="mn ${o.nk?'mu':''}">${o.m||z[1]+' min'}</b>${o.w||ok(z[2]+' am')}${o.k??wn()}`}${days(z[1],o.c)}</div>`;
const clk=(t,s,rows)=>`<div class="ck"><div><b class="t20">${t}</b>${s}</div><div>${rows}</div></div>`,NK={b:none,nk:1,w:'<small class="ho">Not known</small>'};
const off=()=>`<article class="cd out wk">${clk('Clock 205',`<small class="ho">Offline since 5:12 am</small>${k('I will go and look','dk')}`,zr(C205[0],{...NK,s:'20 min more, waiting',sc:'mu',k:ky('Cancel 20 min')})+zr(C205[1],{...NK,k:'<span></span>'})+zr(C205[2],{...NK,s:'Skip Fri 9, waiting',sc:'mu',c:{0:['Skip','sk']},k:ky('Cancel skip')}))}</article>`;
const rest=o=>{const f=l=>l.map(z=>zr(z,o[z[0]]||{})).join('');return`<article class="cd wk">${clk('Clock 175','<small>Front fields, glass gardens</small>',f(C175))}${clk('Greenhouse #2','<small>House A</small>',f(GH2))}${clk('Bags clock','<small>House B</small>',f(BAG))}</article>`};
const DRY='Too dry since Tue 6';PLACES[5][1]='<em class="ho">7 dry by Sunday</em>';
const hd=`<div class="hd">${k('Equipment','w','l')}<h1 style="margin-left:8px">Watering clocks</h1><span class="mu">3 of 4 on</span><span class="g"></span><span class="k w">${star(20)}More water on Saturday?${ico('r',18,C.mut)}</span>${k('Set up','w')}</div>`;
const page=s=>lap('Houses & Fields',hd,heads()+off()+rest({Peppers:{b:wb(30,9),m:'9 of 30 min',w:'<small>3 of 10 runs</small>'},'Front Field South':{s:DRY,k:wn('go','Water 60 min'),...s}}),{place:'Equipment',raw:1});
// 60 min is the longest run, so + is pale there
const stp=v=>`<span class="st"><span class="k sq">${ico('minus',20,'currentColor',2.4)}</span><b>${v} <small>min</small></b><span class="k sq ${v==60?'mx':''}">${ico('plus',20,'currentColor',2.4)}</span></span>`;
const L1=page({}),L2=page({on:stp(60)+k('Start 60 min','go')+'<small>60 min is its longest run</small>'}),
L3=page({c:{0:['30 min','sl']},on:stp(30)+k('Save for Fri 9','go')+k('Save for every day')+k('Skip Fri 9')+'<small>Was 37 min</small>'});
// ---- the phone ----
const ph_=(t,s,b,o={})=>phone('Houses',phead(t,s,'',1),`<div class="bd" data-runs>${b}</div>`,{time:'8:05',...o}),pg=a=>`<p class="pg0"><b>${a}</b></p>`,pl=(r,c='')=>`<article class="cd pl ${c}">${r}</article>`,big=(v,s)=>`<div class="big"><b>${v}</b><span>${s}</span></div>`,gob=t=>`<div class="kr">${k(t,'go')}</div>`,pm=(i,c='')=>`<span class="k sq xl ${c}">${ico(i,24,'currentColor',2.2)}</span>`,num=(v,s)=>`<div class="f sb">${pm('minus')}${big(v,s)}${pm('plus',v==MAX?'mx':'')}</div>`;
const gr=(z,b,m,w,key=k('Water','dk'),x='')=>`<div><p><b>${z}</b>${x}<small class="ln">${b}<b>${m}</b>${w}</small></p>${key}</div>`;
const P1=ph_('Watering clocks','3 of 4 on',card({c:'out',body:`<div class="f f12">${eq('clock',40,{c:C.hotx})}<p class="g"><b class="t20">Clock 205 is offline</b><small class="mu" style="font-size:15px;display:block">Since 5:12 am. 2 changes wait</small></p>${ico('r',20,C.mut)}</div><div class="kr">${k('I will go and look','dk')}</div>`})
+pg('Clock 175')+pl(C175.map((z,i)=>gr(z[0],wb(z[1]),z[1]+' min',ok(z[2]),i?undefined:k('Water 60 min','go'),i?'':`<small class="ho">${DRY}</small>`)).join(''))
+pg('Greenhouse #2')+pl(GH2.map(z=>gr(z[0],wb(z[1]),z[1]+' min',ok(z[2]))).join('')));
const wr=(d,b,m,key='<span></span>',c='')=>`<div class="${c}"><b>${d}</b>${b}<span>${m}</span>${key}</div>`,CH=k('Change','dk'),UN=k('Undo','dk'),past=['Mon 5','Tue 6','Wed 7'].map(d=>wr(d,wb(37),'37 min',undefined,'pt')).join(''),week=r=>pg('This week')+pl(past+r,'wr'),HO=`<b class="ho">${DRY}</b>`;
const P2=ph_('Front Field South',HO,card({t:'Water it now',body:num(60,'minutes, 60 at most')+gob('Start 60 min')})+week(wr('Thu 8',wb(37),'37 min',ok('5:16'),'now')+['Fri 9','Sat 10','Sun 11'].map(d=>wr(d,wb(37,0),'37 min',CH)).join('')));
const P4=ph_('Front Field South',HO,card({t:'Watering now',body:big(54,'of 60 minutes left. Done 9:05 am')+wb(60,6,'lg')+`<div class="kr">${k('Stop','go')}</div>`})+week(wr('Thu 8',wb(37),'37 min',ok('5:16'),'now')+wr('Fri 9',wb(30,0),'30 min',UN)+wr('Sat 10',none,'Skip',UN)+wr('Sun 11',wb(37,0),'37 min',CH)),{time:'8:11'});
document.body.innerHTML=`<div style="display:flex;flex-direction:column;gap:40px;padding:40px;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color:${C.ink}">${L1+L2+L3+P1+P2+P4}</div>`;
