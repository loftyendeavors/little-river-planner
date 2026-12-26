// The farm walk: round 12's look (../../proposals/walk-slide/round-12, a few pages of round 13) on the shared parts. Words, figures and keys are round 12's and 13's, one for one.
// Pictures: round 12's own. The plant is a strip of 13 frames, spindly to bullish; three small photos come from the same pictures at 640 px (walk-plant-reading).
const PS='../../proposals/walk-slide/',PIC=n=>PS+'round-9/pics/'+n+'.webp',PR=n=>'../../water-and-steering/walk-plant-reading/pictures/'+n+'.webp';
const room=`<img class="bg0" src="${PS}room.webp">`,fade='<i class="fade0"></i>';
// one frame of the plant: pos 0 spindly, 6 balanced, 9 lush, 12 bullish
const plant=(pos,side,left,top,c='')=>`<i class="pl0 ${c}" style="width:${side}px;height:${side}px;left:${left}px;top:${top}px;background-image:url(${PS}look.webp);background-size:${side*13}px ${side}px;background-position:${-pos*side}px 0"></i>`;
const marks=n=>`<span class="mk0">${[1,2,3,4,5].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</span>`;
const top0=(a,b,n)=>`<div class="hd">${n?k('','sq w','l'):''}<div class="tl0 ${n?'':'st0'}"><p><b>${a}</b> ${b}</p>${n?marks(n):''}</div><span class="k sq w">${crest(34)}</span>${kx('w')}</div>`;
const say=(q,w,p)=>`<div class="say0"><p><b>${q}</b></p><h2 class="t48">${w}</h2><p>${p}</p></div>`;
const rail=(a,on)=>`<div class="rail0">${a.map((x,i)=>`<a class="${i==on?'on':''}">${x}</a>`).join('')}</div>`;
const W5=['Spindly','Lean','Balanced','Lush','Bullish'];
const walk=(hd,pic,body)=>phone('',hd,`<div class="pic0">${pic}</div>${body}`,{nav:0});
const kr=(...a)=>`<div class="kr">${a.join('')}</div>`;
// how far the flower stands below the tip, on balanced plants: 2.8 to 7.2 of the frame's 19 parts, as in round 12
const gap=(side,left,top)=>{const y1=top+side*2.8/19+4,y2=top+side*7.2/19-8,x=left+side/2-11,b=`M${x} ${y1}V${y2}M${x-6} ${y1}h12M${x-6} ${y2}h12`;return`<svg class="gp0"><path d="${b}" stroke="#fff" stroke-width="6" opacity=".85"/><path d="${b}" stroke="${C.ink}" stroke-width="2.5"/></svg><span class="lb0" style="right:calc(100% - ${x-16}px);top:${(y1+y2)/2-16}px">3 to 5 in.</span>`};

const plants=walk(top0('House A','Plants',1),room+plant(6,556,-83,78)+gap(556,-83,78)+fade,
 `<span class="g"></span>${say('How do most full-size tomatoes look?','Balanced','Leaves open by noon. Stem 10 to 12 mm.')}${rail(W5,2)}${kr(k('Looks balanced','go'))}`);

const hs=(h,a,b,key)=>`<section class="hs0"><img src="${PIC('house'+h)}">${h=='A'?'<i class="up0"></i>':''}${fade}<div><h2 class="t48">House ${h}</h2><p>${a}</p><p>${b}</p>${k('Walk House '+h,key+' b')}</div></section>`;
const start=walk(top0('Walk','Monday, June 28'),'',`<div class="st1">${hs('A','Leaf mold in bed 3 is still open.','Also today: midday, and soil in bed 3.','go')}${hs('B','No problems open.','Also today: a leak check in bed 2.','w')}<div class="out0"><p><b class="t20">Outside</b><span class="mu">Fields, flowers, towers, one meter</span></p>${k('Look','w b')}</div></div>`);

const NEW=[[PIC('thrips'),'Pests','50% 70%'],[PR('t-sept'),'Leaves','50% 70%'],[PIC('kdef'),'Feeding',''],[PR('t-crack'),'Fruit, flowers',''],[PR('t-graystem'),'Stems, roots',''],[PIC('leakB'),'Drip, water','']];
const fresh=walk(top0('House A','Problems',3),'',`<div class="mz0">${NEW.map(([f,t,o])=>`<a><img src="${f}" style="${o?'object-position:'+o:''}"><b>${t}</b></a>`).join('')}</div>${say('Press where you see it','Anything new?','Pests, spots, a leak, a dry spot.')}${kr(k('Photo','w sm0'),k('Nothing new','go'))}`);

const PEN=(s=32)=>`<svg class="ico" viewBox="0 0 24 24" style="width:${s}px;height:${s}px;stroke:currentColor;stroke-width:2.2"><path d="M5 19l1-4.500L16.500 4a2 2 0 0 1 3 3L9 17.500z"/></svg>`;
const big=on=>`<span class="rg ${on?'on':''}">${on?ico('tick',24,'#fff',3.2):''}</span>`;
const job=(t,s,p,on)=>`<a class="${on?'on':''}">${big(on)}<p><b class="t20">${t}</b>${on?'':`<span class="mu">${s}</span>`}</p>${on?'':p?`<img src="${PIC(p)}">`:`<i>${PEN()}</i>`}</a>`;
const done=walk(top0('House A','Jobs',4),room+fade,`<div class="jb0">${job('Lower the plants','','',1)}${job('Take off the moldy leaves','Leaf mold, bed 3','mold')}${job('Fix the door latch','Yours, added June 21','')}</div>${say('What got done last week?','1 of 3 done','The rest come back this week.')}${kr(k('Next','go'))}`);

const move=walk(top0('House A','The move',5),room+plant(9,556,-83,78)+fade,
 `<span class="g"></span><span class="lb0 md0">Full size, lush two Mondays running</span>${say('This week’s move','More fruit','Leave 5 on each new cluster, not 4.')}${kr(k('Other ways','w'))}${kr(k('Not this week','w'),k('Use it','go'))}`);

// House A as on the Map: bed 4 at the left, north at the top, a line between two varieties. Feet as in round 12
const BED=[[4,[40]],[3,[20,20],[1,50]],[2,[13,13,14],[2,80]],[1,[6.7,6.7,6.7,6.7,6.6,6.6]]],num=n=>`<i class="no0">${n}</i>`;
const again=(n,t,s)=>`<div class="ag0">${num(n)}<p><b>${t}</b><span class="mu">${s}</span></p></div>`;
const end=walk(top0('House A','Done',5),room+fade,`<span class="g"></span><div class="cd en0"><div class="f3">${[['Full size','Lush'],['Cherry','Balanced'],['The move','More fruit']].map(x=>`<p><span class="mu">${x[0]}</span><b class="t20">${x[1]}</b></p>`).join('')}</div>
<div class="gd0">${BED.map(([b,v,m])=>`<div><span>${v.map(x=>`<i style="flex:${x}"></i>`).join('')}${m?`<em style="top:${m[1]}%">${num(m[0])}</em>`:''}</span><b>Bed ${b}</b></div>`).join('')}</div>
<p><b>Asked again next Monday</b></p>${again(1,'Leaf mold','Bed 3, middle')}${again(2,'Thrips','Bed 2, south')}</div>
${say('Monday, June 28','House A done','5 jobs are on Today.')}${kr(k('Change','w sm0'),k('Walk House B','go'))}`);

const WK=[['look','Leave 5 fruit on each new cluster','This week’s move'],['mold','Take off the moldy leaves','Bed 3. Not done last week'],['moist','Reseat the soil meter','Bed 3'],['thrips','Treat the thrips','Bed 2, south'],['','Fix the door latch','Yours']];
const week=walk(top0('House A','The move',5),room+fade,`<span class="g"></span><div class="wk0">${WK.map(([p,t,s])=>`<div>${p=='look'?`<span class="th0">${plant(9,100,-18,0)}</span>`:p?`<img src="${PIC(p)}">`:`<i>${PEN(28)}</i>`}<p><b>${t}</b><span class="mu">${s}</span></p></div>`).join('')}</div>${say('This week in House A','5 jobs','They go on Today when you finish.')}${kr(k('Add one','w sm0'),k('Finish House A','go'))}`);

const laptop=lap('Houses & Fields',`<div class="hd">${k('','sq w','l')}<h1>House A</h1><span class="mu t20 pt0">Plants</span>${marks(1)}<span class="g"></span>${kx('w')}</div>`,
 `<div class="two0"><div class="pan0">${room}${plant(6,920,287,-10,'ed0')}${gap(920,287,-10)}</div><div class="cd sd0">${say('How do most full-size tomatoes look?','Balanced','Leaves open by noon. Stem 10 to 12 mm.')}${rail(W5,2)}${k('Looks balanced','go b')}</div></div>`,{raw:1});
document.body.innerHTML=`<div style="display:flex;flex-direction:column;gap:40px;padding:40px;color:${C.ink};font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased">${laptop}${plants}${start}${fresh}${done}${move}${end}${week}</div>`;
