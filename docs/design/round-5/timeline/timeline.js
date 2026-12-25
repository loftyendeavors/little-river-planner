//use ../../library/rating-board-3/redraw/data.js
//use plan.js
//use figures.js
//use bars.js
const FF='Front Field North',G=n=>BEDS.find(g=>g.n==n);BEDS.forEach(g=>g.r=OPENBEDS[g.n]?`${OPENBEDS[g.n]} beds with room this season`:'');
const TABS=['Map','Timeline'],PL=['Whole farm','Field','Houses','Towers','Crates'],UP=1,dn=s=>s+ico('d',18,'currentColor',2);
const KEYS=k('Sowing days','w')+k('Crop library','w')+k(dn('Months'),'w'),og=n=>k(`Open ground <span class="gr">${n} beds this season</span>`,'w');
const H1=(on=0)=>head('Plan',{tabs:TABS,on:1,mid:seg(PL,on),keys:KEYS+og(NOPEN)});
const H2=n=>head('Plan',{tabs:TABS,on:1,mid:k('Whole farm','w pl','l')+`<b class="t20 nw gn">${n}</b>`+k('','sq w','u')+k('','sq w','d'),keys:KEYS+og(OPENBEDS[n])});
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
const OC=fam(G(FF).b.find(b=>b.n=='7').p.find(p=>p.c=='Onion').k).pick; // this bed's weeks in the onions' own color, the other beds' gray, the empty one orange
const onW=(w,h)=>{const M=Math.max(...ON),H=h-48,W=w/ON.length,B=W*.72;return svg(w,h,ON.map((v,i)=>{const y=Math.max(4,v/M*H),e=i==gap,t=e?'Sep 6':(i==6||i==9)?(i==9?'Sep 27':''):ONL[i];return`<rect x="${i*W+(W-B)/2}" y="${20+H-y}" width="${B}" height="${y}" rx="${Math.min(6,y/2)}" fill="${e?C.hot:i>gap?OC:'var(--edge)'}"/>${i&&Math.round(v)==Math.round(ON[i-1])?'':tx(i*W+W/2,14+H-y,Math.round(v),{a:'middle',c:e?C.hotx:C.ink,b:i>=gap?600:400,z:15})}${t?tx(i*W+W/2,h-6,t,{a:'middle',c:e?C.hotx:C.mut,b:e?600:400}):''}`}).join(''))};
const pick1=`<b class="t30">Pick Sep 13 to Oct 3</b>`,rows1=`<div class="f3"><span>Sow</span><b>Apr 20</b><span>200-cell trays</span><span>In the bed</span><b>Jun 15</b><span>300 plants</span><span>Yield</span><b>108 lb</b><span>$216</span></div>`,none1=`<div><p class="f sb"><b class="t20 ho">No onions Sep 6 to 12</b><span class="mu">lb a week</span></p><p>A week sooner fills it, pick Sep 6 to 26</p></div>`;
const bar1=()=>card({w:3,c:'side',body:top('tropea','Red Long of Tropea','Onions, bed 7')+pick1+rows1+`<div class="ln"></div>`+none1+onW(359,281)+`<div class="kk mta">${k('Other day')}${k('Sow Apr 13, plant Jun 8','go')}</div>`});
// open ground
const PHT={'Monstrosum Tall Mix':'strawflower','Always Sunny Gold':'sunny','Quirk':'quirk','Evening Star':'evening','':'gatsbi','Rosé':'rose','Nabai Spring Pak Choi':'nabai','Dragon':'fennel','Terek':'kohlrabi'},FT=FITS[FF+' 2 197'],UN={stem:'stems',head:'heads',each:'heads',lb:'lb'};
const put=(i)=>{const f=FT[i];return{c:f.c,v:f.v,k:f.k,a:f.a,h:f.h,e:f.e,z:f.z,ph:PHT[f.v]}};
const fr=(f,on,m)=>`<div class="fr1 ${on?'on':''}">${photo(PHT[f.v],m?40:40)}<p><b>${NM(f.c)}</b><small>Pick ${dt(f.h)} to ${dt(f.h).slice(0,3)==dt(f.e).slice(0,3)?dt(f.e).slice(4):dt(f.e)}</small></p><span class="r"><b class="t20">${usd(f.usd)}</b><small>${f.u} ${f.c=='Sunflower'?'stems':UN[f.un]}</small></span></div>`;
// December 25, his yes: crops that fill a gap first, and of those the one that earns most, the same rule and the same words as on Successions. Shown on bed 10, open all season. On bed 2, open from Jul 17, no crop reaches a gap, so what earns most still stands first there
Object.assign(PHT,{'Chameleon Kale':'chameleon','Pink Button':'pinkbutton','Dragon\u2019s Tongue':'dragon',"Dragon's Tongue":'dragon','Double Click Mix':'cosmos','Birthday Party Mix':'zinnia','Rosé':'rose'});Object.assign(UN,{bunch:'bunches'});
const F10=FITS[FF+' 10 101'],by=c=>F10.find(f=>f.c==c),SHORT10=[by('Kale'),{...by('Carrots'),s:143,a:143,h:213,e:242},{...by('Bush bean'),s:155,a:155,h:212,e:232}],GAP10=['none Aug 9 to 29','none Aug 2 to Sep 12','none Aug 2 to 29'],put10=f=>({c:f.c.replace('Button','buttons'),v:f.v.replace(' Kale',''),k:f.k,o:101,a:f.a,h:f.h,e:f.e,z:f.z,ph:PHT[f.v]});
const CP={Kale:'kale',Carrots:'carrots','Bush bean':'bush_beans','Bachelor’s Button':'bachelor_s_buttons',Strawflower:'strawflowers',Cosmos:'cosmos',Sunflower:'sunflowers',Zinnia:'zinnias',Cucumber:'cucumbers'},fr2=(f,on)=>fr(f,on).replace(/<img class="ft" src="[^"]*"/,`<img class="ft" src="${PARTS}../photos/${CP[f.c]}.webp"`).replace('Bachelor’s Button<','Bachelor’s buttons<').replace('Zinnia<','Zinnias<');
const OLD=globalThis.WAY=='old',first=OLD?F10[0]:SHORT10[0],gf=(f,i)=>fr2(f,i==0).replace(/<small>Pick[^<]*<\/small>/,`<small class="gp1">${GAP10[i]}</small>`);
const open10=()=>card({w:3,c:'side',body:top('','Bed 10, open all season','29 weeks to first frost')+(OLD?`<div class="fits">${F10.slice(0,7).map((f,i)=>fr2(f,i==0)).join('')}</div><p class="mu f sb more">${F10.length-7} more fit<b class="gr">Show all</b></p>`:`<div class="fits"><h5>Fills weeks you run short</h5>${SHORT10.map(gf).join('')}<h5>Earns most, if it sells</h5>${F10.filter(f=>!SHORT10.some(x=>x.c==f.c)).slice(0,3).map(f=>fr2(f,0)).join('')}</div><p class="mu f sb more">${F10.length-6} more fit<b class="gr">Show all</b></p>`),foot:[`Sow ${dt(first.s)}`,`in the bed ${dt(first.a)}`,k(OLD?'Plan bachelor’s buttons':'Plan kale','go')]});
const open1=()=>card({w:3,c:'side',body:top('','Bed 2, open from Jul 17','15 weeks to first frost, after snap peas')+`<div class="fits">${FT.slice(0,7).map((f,i)=>fr(f,i==0)).join('')}</div><p class="mu f sb more">${FT.length-7} more fit<b class="gr">Show all</b></p>`,foot:['Sow Jun 19','in the bed Jul 17',k('Plan strawflowers','go')]});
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
const PTL=(o={})=>TL({w:366,ll:34,a0:100,b0:304,hb:UP?24:30,p:UP?47:42,up:UP,fs:15,ax:48,corner:'',days:0,frost:0,short:1,body:({bed})=>`<div class="ph1">${(o.beds||G(FF).b).map(b=>bed(b,G(FF))).join('')}</div>`,...o});
const pbox=(b,h)=>`<article class="cd flat" data-runs style="${h?`height:${h}px`:'flex:1;min-height:0'}">${b}</article>`,ph0=phead(FF,'7 with room this season',k('','sq w','u')+k('','sq w','d'),1);
const pA=()=>phone('More',ph0,pbox(PTL())+`<div class="kr">${k('Open ground','w')}${k('Sowing days','w')}</div>`);
const some=(...a)=>a.map(n=>G(FF).b.find(b=>b.n==n));
const pB=()=>phone('More',ph0,pbox(PTL({beds:some('6','7','8'),press:'Red Long of Tropea',bed:'7'}),UP?189:174)+card({c:'',body:top('tropea','Red Long of Tropea','Onions, bed 7')+pick1+rows1+none1+onW(334,UP?111:126)+`<div class="kr">${k('Other day')}${k('Sow Apr 13, plant Jun 8','go')}</div>`}));
const pC=()=>phone('More',ph0,pbox(PTL({beds:some('1','2','3'),bed:'2',put:put(0)}),UP?189:174)+card({st:'flex:1 1 0;min-height:0',body:top('','Bed 2, from Jul 17','15 weeks to first frost')+`<div class="fits">${FT.slice(0,5).map((f,i)=>fr(f,i==0,1)).join('')}</div><div class="kr mta">${k(`${FT.length-5} more`)}${k('Plan strawflowers','go')}</div>`}));
const L2=(a,b)=>across(cap(...a),cap(...b)),half=h=>`<div class="half">${h}</div>`;
board('Timeline: the bars you kept, calm again','Nothing is written in the picking part. Open ground shows only where a crop can still finish, and that is where you press to sow.',
sec('The whole farm',across(farm(),pA())+notes(['<b>Open ground is white, with a plus.</b> It says from when. Press it for what fits and what it earns.','<b>The bar is clean.</b> Pale while it grows, strong while you pick. Point at it and its days show.','<b>Press a garden’s name</b> and it opens alone.','<b>42 of your 87 field beds have room.</b> This key leaves only those.'])),
sec('One garden, its onions pressed',across(garden({press:'Red Long of Tropea',bed:'7'},bar1()),pB()),'Whole farm, top left, brings the farm back'),
sec('Open ground pressed',across(garden({bed:'10',put:put10(first)},open10()),pC()),'The crop you choose stands in the bed at once'),
sec('',L2(['What moved',half(moved()),'The old place stays pale until you say yes'],['Further down: houses',half(houses()),'The same bars'])),
sec('',L2(['Towers and crates',half(towers()),'The same bars'],['Last time',pict('../../library/rating-board-6/timeline/pics/before.webp',966),'The drawing you liked better'])),
'<div class="ask"><b>Which crop should stand first on open ground?</b> The one that earns most, as drawn, or the one your Forecast is short of.</div>',`<p class="eg">Beds, crops, days, pounds and dollars are from your plan for 2027. What fits is worked out from your crops’ own days and prices. The onions’ week sooner is counted on the same number of days.</p>`);
