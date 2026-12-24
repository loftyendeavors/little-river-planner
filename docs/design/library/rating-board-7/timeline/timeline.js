//use ../../rating-board-3/redraw/data.js
//use plan.js
//use figures.js
//use bars.js
const FF='Front Field North',G=n=>BEDS.find(g=>g.n==n);BEDS.forEach(g=>g.r=OPENBEDS[g.n]?`${OPENBEDS[g.n]} beds with room`:'');
const TABS=['Map','Timeline','Successions'],PL=['Whole farm','Field','Houses','Towers','Crates'],KEYS=k('Sowing days','w')+k('Crop library','w')+`<span class="seg">${['Days','Weeks','Months'].map((x,i)=>`<a class="${i==2?'on':''}">${x}</a>`).join('')}</span>`;
const H1=(on=0,og=1)=>head('',{tabs:TABS,on:1,mid:seg(PL,on),keys:KEYS+(og?k(`Open ground <span class="gr">${NOPEN} beds</span>`,'w'):'')});
const H2=(n)=>head('',{tabs:TABS,on:1,mid:k('Whole farm','w','l')+`<b class="t20 nw gn">${n}</b><span class="mu nw">${G(n).b.length} beds, ${G(n).l} ft each</span>`+k('','sq w','u')+k('','sq w','d'),keys:KEYS+k(`Open ground <span class="gr">${OPENBEDS[n]} beds</span>`,'w')});
const flat=(b,w=12,c='')=>`<article class="cd flat ${c}" data-runs style="grid-column:span ${w}">${b}</article>`;
// the whole farm
const farm=()=>lap('Plan',H1(),flat(TL({body:({gd})=>BEDS.map(gd).join('')})));
// one garden, with its card beside it
const ONE=(o={})=>TL({w:1241,b0:313,hb:32,p:42,fs:16,ll:64,rr:0,corner:'Bed',body:({bed})=>`<div class="one">${G(FF).b.map(b=>bed(b,G(FF))).join('')}</div>`,...o});
const garden=(o,c)=>lap('Plan',H2(FF),flat(ONE(o),9,'whole')+c);
const top=(ph,t,s)=>`<div class="f12 f">${ph?photo(ph,48):''}<p class="g"><b class="t20">${t}</b><br><span class="mu">${s}</span></p>${kx()}</div>`;
const four=a=>`<div class="fo">${a.map(x=>`<p><span class="mu">${x[0]}</span><b class="t20">${x[1]}</b><small class="s13 mu">${x[2]}</small></p>`).join('')}</div>`;
// onions a week, from Forecast: the weeks of July 19 to September 27
const ON=FC.find(r=>r.n=='Onion').k.slice(14,25),ONL=['Jul 19','','','Aug 9','','','Aug 30','','','Sep 20',''],gap=ON.indexOf(0);
const onW=(w,h)=>cols(ON.map((v,i)=>[i==gap?'Sep 6':(i==6||i==9)?(i==9?'Sep 27':''):ONL[i],v,v?(i>gap?'s':''):'h',i==gap]),{w,h,fmt:v=>Math.round(v)});
const bar1=()=>card({w:3,c:'side',body:top('tropea','Red Long of Tropea','Onion, bed 7')+`<div class="f sb"><b class="t30">$216</b><span class="mu">108 lb, 300 plants</span></div>`+four([['First picking','Sep 13','90 days in the bed'],['Last picking','Oct 3','picked for 21 days'],['Sow','Apr 20','200-cell trays'],['In the bed','Jun 15','8 weeks from sowing']])+`<div class="ln"></div><p class="f sb"><b>Onions, lb a week</b><span class="ho"><b>None Sep 6 to 12</b></span></p>`+onW(374,248)+`<p class="f sb mta"><b>A week sooner fills it</b><span class="mu">Pick Sep 6 to 26</span></p><div class="kk">${k('Put off')}${k('Other day')}${k('Move to Jun 8','go')}</div>`});
// open ground
const PHT={'Monstrosum Tall Mix':'strawflower','Always Sunny Gold':'sunny','Quirk':'quirk','Evening Star':'evening','':'gatsbi','Rosé':'rose','Nabai Spring Pak Choi':'nabai','Dragon':'fennel','Terek':'kohlrabi'},FT=FITS[FF+' 2 197'],UN={stem:'stems',head:'heads',each:'',lb:'lb'};
const put=(i)=>{const f=FT[i];return{c:f.c,v:f.v,k:f.k,a:f.a,h:f.h,e:f.e,z:f.z,ph:PHT[f.v]}};
const fr=(f,on,m)=>`<div class="fr1 ${on?'on':''}">${photo(PHT[f.v],m?40:40)}<p><b>${f.c}</b><small>Pick ${dt(f.h)} to ${dt(f.h).slice(0,3)==dt(f.e).slice(0,3)?dt(f.e).slice(4):dt(f.e)}</small></p><span class="r"><b class="t20">${usd(f.usd)}</b><small>${f.u} ${UN[f.un]}</small></span></div>`;
const open1=()=>card({w:3,c:'side',body:top('','Bed 2, open from Jul 17','15 weeks to first frost, after snap peas')+`<div class="fits">${FT.slice(0,8).map((f,i)=>fr(f,i==0)).join('')}</div><p class="mu f sb">${FT.length-8} more fit<b class="gr">Show all</b></p>`,foot:['Sow Jun 19','in the bed Jul 17',k('Plan strawflower','go')]});
// what moved
const MVS=[['14','KN-Bravo','knbravo','A week sooner'],['4','Purple Heart','purpleheart','Two weeks later'],['5','Purple Heart','purpleheart','Two weeks later']].map((x,i)=>({g:FF,b:x[0],v:x[1],ph:x[2],t:x[3],n:i+1,...MOV[FF+' '+x[0]]}));
const RWK=[21,22,23,24,25,26,27,28],two=(w,h)=>{const M=40,H=h-24,W=w/RWK.length;return svg(w,h,RWK.map((i,j)=>{const a=RADISH[0][i],b=RADISH[1][i],x=j*W;return`<rect x="${x+2}" y="${H-a/M*(H-20)}" width="${W*.42}" height="${a/M*(H-20)}" rx="4" fill="${C.trk}"/><rect x="${x+2+W*.42}" y="${H-b/M*(H-20)}" width="${W*.42}" height="${b/M*(H-20)}" rx="4" fill="${C.g3}"/>${tx(x+2+W*.63,H-b/M*(H-20)-5,Math.round(b),{a:'middle',c:C.ink,b:600})}${j%2?'':tx(x+2,h-4,WKS[i])}`}).join(''))};
const mvR=m=>`<div class="fr1"><i class="no st0">${m.n}</i>${photo(m.ph,40)}<p><b>Bed ${m.b}</b><small>${m.t}</small></p><span class="r"><b>Sow ${dt(m.a)}</b><small>was ${dt(m.oa)}</small></span></div>`;
const moved=()=>garden({moved:MVS},card({w:3,c:'side',body:`<div class="f f12">${crest(48)}<p class="g"><b class="t20">Radishes, spread out</b><br><span class="mu">Six weeks of picking, not four</span></p>${kx()}</div><div class="f sb"><p><b class="t30">27 lb</b><br><span class="mu">in the fullest week</span></p><p class="r"><b class="t30 mu">37 lb</b><br><span class="mu">as planned</span></p></div>${two(374,236)}<div class="fits">${MVS.map(mvR).join('')}</div>`,foot:['','',`<div class="kk g">${k('Keep as it is')}${k('Move all 3','go')}</div>`]}));
// further down
CRA.forEach(g=>g.b.forEach(b=>b.p.forEach(p=>p.ph=b.ph)));TOW.forEach(g=>g.r=g.r.replace('April','Apr').replace('September','Sep'));HOUSE.forEach(g=>g.r='');HOUSE[1].r='1 bed with room';HOUSE[1].room={1:[[194,364,0,0]]};
const houses=()=>lap('Plan',H1(0),flat(TL({corner:'Houses',body:({gd})=>HOUSE.map(gd).join('')})));
const towers=()=>lap('Plan',H1(0),flat(TL({ll:140,corner:'Towers',body:({gd,sec})=>TOW.map(gd).join('')+sec('Crates and pots','117 plantings')+CRA.map(gd).join('')})));
// the phone: the same bars, one garden
const PTL=(o={})=>TL({w:366,ll:36,a0:99,b0:304,hb:30,p:42,fs:15,ax:48,corner:'',days:0,frost:0,short:1,body:({bed})=>`<div class="ph1">${(o.beds||G(FF).b).map(b=>bed(b,G(FF))).join('')}</div>`,...o});
const pbox=(b,h)=>`<article class="cd flat" data-runs style="${h?`height:${h}px`:'flex:1;min-height:0'}">${b}</article>`,ph0=phead(FF,'15 beds, 7 with room',k('','sq w','u')+k('','sq w','d'),1);
const pA=()=>phone('More',ph0,pbox(PTL())+`<div class="kr">${k('Open ground','w')}${k('Sowing days','w')}</div>`);
const some=(...a)=>a.map(n=>G(FF).b.find(b=>b.n==n));
const pB=()=>phone('More',ph0,pbox(PTL({beds:some('6','7','8','9'),press:'Red Long of Tropea',bed:'7'}),216)+card({c:'',body:top('tropea','Red Long of Tropea','Onion, bed 7, $216, 108 lb')+four([['First picking','Sep 13',''],['Last picking','Oct 3',''],['Sow','Apr 20',''],['In the bed','Jun 15','']])+`<p class="f sb"><b>Onions, lb a week</b><span class="ho"><b>None Sep 6 to 12</b></span></p>`+onW(334,124)+`<div class="kr">${k('Put off')}${k('Move to Jun 8','go')}</div>`}));
const pC=()=>phone('More',ph0,pbox(PTL({beds:some('1','2','3'),bed:'2',put:put(0)}),174)+card({st:'flex:1 1 0;min-height:0',body:top('','Bed 2, from Jul 17','15 weeks to first frost')+`<div class="fits">${FT.slice(0,5).map((f,i)=>fr(f,i==0,1)).join('')}</div><div class="kr mta">${k(`${FT.length-5} more`)}${k('Plan strawflower','go')}</div>`}));
const L2=(a,b)=>across(cap(...a),cap(...b)),half=h=>`<div class="half">${h}</div>`;
board('Timeline: the bars you kept, calm again','Nothing is written in the picking part. Open ground shows only where a crop can still finish, and that is where you press to sow.',
sec('The whole farm',across(stage(farm(),[[1,1110,470],[2,880,349],[3,350,412],[4,1682,80]]),pA())+notes(['<b>Open ground is white with a green ring.</b> It says from when, how many crops fit, and what the best one earns.','<b>The bar is clean.</b> Pale while it grows, strong while you pick. Point at it and its days show.','<b>Press a garden’s name</b> and it opens alone.','<b>42 of your 87 field beds have room.</b> This key leaves only those.'])),
sec('One garden, its onions pressed',across(garden({press:'Red Long of Tropea',bed:'7'},bar1()),pB()),'Whole farm, top left, brings the farm back'),
sec('Open ground pressed',across(garden({bed:'2',put:put(0)},open1()),pC()),'The crop you choose stands in the bed at once'),
sec('',L2(['What moved',half(moved()),'The old place stays pale until you say yes'],['Further down: houses',half(houses()),'The same bars'])),
sec('',L2(['Towers and crates',half(towers()),'The same bars'],['Last time',pict('../../rating-board-6/timeline/pics/before.webp',966),'The drawing you liked better'])),
'<div class="ask"><b>Which crop should stand first on open ground?</b> The one that earns most, as drawn, or the one your Forecast is short of.</div>',`<p class="eg">Beds, crops, days, pounds and dollars are from your plan for 2027. What fits is worked out from your crops’ own days and prices. The onions’ week sooner is counted on the same number of days.</p>`);
