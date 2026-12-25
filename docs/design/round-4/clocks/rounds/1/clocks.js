// Thursday, July 8, 8:05 am. Four water clocks and their gardens. Blue is water: strong went out, pale is to come. Green is pressed. Orange is the one trouble. [garden, minutes, done today]
IC.drop='<path d="M12 3.500c3.500 4.300 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.700 5.500-10Z"/>';
const C205=[['Berry Patch Large',13],['Berry Patch Small',13],['Hill Garden',15]],C175=[['Front Field South',37,'5:16'],['Front Field North',20,'5:36'],['Glass Front',16,'5:52'],['Glass North',8,'6:00'],['Glass East',10,'6:10']],GH2=[['Beds 2 to 4',42,'6:42'],['Cherry, bed 1',36,'7:18']],BAG=[['Peppers',30,'']];
// water: one length a minute on the whole page. c: p ran, t ran today, n to come, u not known. out: minutes gone out of a bar still running; runs: how many runs it is cut in
const wb=(m,c,{z=2.3,out,runs}={})=>runs?`<i class="wb cut_" style="width:${m*z}px">${Array.from({length:runs},(_,i)=>`<i class="${i<out?'t':c}"></i>`).join('')}</i>`:`<i class="wb ${c}" style="width:${m*z}px">${out!=null?`<i style="width:${out*z}px"></i>`:''}</i>`;
const heads=`<div class="dh"><span></span><span></span><span></span>${['Mon 5','Tue 6','Wed 7','Thu 8','Fri 9','Sat 10','Sun 11'].map((d,i)=>`<span class="${i==3?'td':'ps'}"><b>${d}</b>${i<3?'ran':i==3?'today':'to come'}</span>`).join('')}</div>`;
const wn=(c='',t='Water now')=>`<a class="wn ${c}">${ico('drop',18,'currentColor',2)}${t}</a>`,ky=t=>`<a class="wn o">${t}</a>`;
const day=(m,t=m+' min',c='')=>`<a class="dy ${c}">${t}</a>`;
const tod=(m,w,b,c='')=>`<span class="to ${c}"><b>${m} min</b><span>${b}</span><small>${w}</small></span>`;
const zr=(z,o={})=>`<div class="zr"><p><b>${z[0]}</b>${o.s?`<small class="${o.sc||'ho'}">${o.s}</small>`:''}</p>${o.k??wn()}${[0,1,2].map(()=>`<span class="pa">${wb(z[1],'p')}</span>`).join('')}${o.td||tod(z[1],`done ${z[2]} am`,wb(z[1],'t'))}${[4,5,6].map(i=>o.c&&o.c[i]||day(z[1])).join('')}${o.op||''}</div>`;
const clk=(t,s,rows)=>`<div class="ck"><div><b class="t20">${t}</b>${s}</div><div>${rows}</div></div>`;
const unk=m=>tod(m,'not known',wb(m,'u'));
const off=`<article class="cd out wk">${clk('Clock 205',`<small class="ho">Offline since 5:12 am</small>${k('I will go and look','go')}`,zr(C205[0],{td:unk(13),s:'20 min now, waiting',sc:'mu',k:ky('Cancel')})+zr(C205[1],{td:unk(13),k:'<span></span>'})+zr(C205[2],{td:unk(15),c:{4:'<span class="dy sk">Skip, waiting</span>'},k:ky('Cancel skip')}))}</article>`;
const rest=o=>{const f=l=>l.map(z=>zr(z,o[z[0]]||{})).join('');return`<article class="cd wk">${clk('Clock 175','<small>Front fields, glass gardens</small>',f(C175))}${clk('Greenhouse #2','<small>House A</small>',f(GH2))}${clk('Bags clock','<small>House B</small>',f(BAG))}</article>`};
const PEP={Peppers:{td:tod(30,'3 of 10 runs',wb(30,'n',{runs:10,out:3}))}},DRY='Too dry since Tue 6';
const hd=`<div class="hd">${k('Equipment','w','l')}<h1 style="margin-left:8px">Clocks</h1><span class="mu">3 of 4 on</span><span class="g"></span><span class="k w">${star(20)}More water on Saturday?${ico('r',18,C.mut)}</span>${k('Set up','w')}</div>`;
const page=s=>lap('Houses & Fields',hd,heads+off+rest({...PEP,'Front Field South':{s:DRY,k:wn('go'),...s}}),{place:'Equipment',raw:1});
// pressed: a small window under the key or the day it came from
const op=(st,a,t,s,keys)=>`<div class="op" style="${st};--a:${a}"><p><b class="t20">${t}</b><small>${s}</small></p>${keys}${kx('q')}</div>`;
const stp=v=>`<span class="st"><span class="k sq">${ico('minus',20,'currentColor',2.4)}</span><b>${v} <small>min</small></b><span class="k sq">${ico('plus',20,'currentColor',2.4)}</span></span>`;
const L1=page({}),
L2=page({k:wn('on'),op:op('left:0;width:640px','253px','Water it now','60 min is its longest run',stp(20)+k('Start 20 min','go'))}),
L3=page({k:wn(),c:{4:day(30,'30 min','on')},op:op('right:0;width:960px','594px','Friday’s water','Was 37 min. 60 min is its longest run',stp(30)+k('Skip Fri 9','o')+k('Save for every day','o')+k('Save for Fri 9','go'))});
// ---- the phone ----
const Z={z:1.6},pg=(a,b='')=>`<p class="pg0"><b>${a}</b><span>${b}</span></p>`,pl=r=>`<article class="cd pl">${r}</article>`,ph_=(t,s,b,o={})=>phone('Houses',phead(t,s,'',1),`<div class="bd" data-runs>${b}</div>`,{time:'8:05',...o}),big=(v,s)=>`<div class="big"><b>${v}</b><span>${s}</span></div>`,gob=t=>`<div class="kr">${k(t,'go')}</div>`,pm=i=>`<span class="k sq xl">${ico(i,24,'currentColor',2.2)}</span>`,num=(v,s)=>`<div class="f sb">${pm('minus')}${big(v,s)}${pm('plus')}</div>`;
const dk=`<span class="k sq dk">${ico('drop',22,'currentColor',2)}</span>`,gr=(z,b,w,key=dk,x='')=>`<div><p><b>${z}</b>${x}<small class="f">${b}${w}</small></p>${key}</div>`;
const P1=ph_('Clocks','3 of 4 on',card({c:'out',body:`<div class="f f12">${eq('clock',40,{c:C.hotx})}<p class="g"><b class="t20">Clock 205 is offline</b><small class="mu" style="font-size:15px;display:block">Since 5:12 am. 2 changes wait</small></p>${ico('r',20,C.mut)}</div>${gob('I will go and look')}`})
+pg('Clock 175')+pl(C175.map((z,i)=>gr(z[0],wb(z[1],'t',Z),`${z[1]} min, done ${z[2]}`,i?dk:k('Water now','go','drop'),i?'':`<small class="ho">${DRY}</small>`)).join(''))
+pg('Greenhouse #2')+pl(GH2.map(z=>gr(z[0],wb(z[1],'t',Z),`${z[1]} min, done ${z[2]}`)).join(''))+pg('Bags clock')+pl(gr('Peppers',wb(30,'n',{...Z,runs:10,out:3}),'9 of 30 min')));
const wr=(d,s,b,key='',c='')=>`<div class="${c}"><p><b>${d}</b>${s?`<small>${s}</small>`:''}</p><span>${b}</span>${key}</div>`,CH=k('Change','dk'),UN=k('Undo','dk'),past=['Mon 5','Tue 6','Wed 7'].map(d=>wr(d,'',wb(37,'p',Z),'','pt')).join(''),week=r=>pg('This week')+`<article class="cd pl wr">${past}${r}</article>`,HO=`<b class="ho">${DRY}</b>`;
const P2=ph_('Front Field South',HO,card({t:'Water it now',body:num(20,'minutes, 60 at most')+gob('Start 20 min')})+week(wr('Today, Thu 8','37 min, done 5:16 am',wb(37,'t',Z),'','now')+['Fri 9','Sat 10','Sun 11'].map(d=>wr(d,'37 min',wb(37,'n',Z),CH)).join('')));
const P4=ph_('Front Field South',HO,card({t:'Watering now',body:big(14,'of 20 minutes left. Done 8:25 am')+`<i class="wb n lg"><i style="width:30%"></i></i><div class="kr">${k('Stop','dk')}</div>`})+week(wr('Today, Thu 8','37 min, 20 more now',wb(57,'n',{...Z,out:43}),'','now')+wr('Fri 9','30 min, was 37',wb(30,'n',Z),UN)+wr('Sat 10','Skipped','',UN)+wr('Sun 11','37 min',wb(37,'n',Z),CH)),{time:'8:11'});
document.body.innerHTML=`<div style="display:flex;flex-direction:column;gap:40px;padding:40px;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color:${C.ink}">${L1+L2+L3+P1+P2+P4}</div>`;
