//use ../../forecast-crops/round-1/data.js
//use sow.js
//data D ../../forecast-crops/round-3/fc-data.js V Q SH OP PD FD sP sF nowD NOWP sA sT A T PW W0 NA OFF pct n1
// Forecast: To sell (April 12), Picked (July 8), Asked (June 1). One frame for all three: a crop a row, a week a column, the farm's dollars over them.
// Green is what he has that week. Pale orange is where he is short, and on To sell it is the key that fills it (it opens the succession panel on the Map).
const HOW=globalThis.WAY||{print:'M'};
const NW=38,kk=v=>v>=1000?(v/1000).toFixed(1)+'k':n0(v);
// whole numbers, except where rounding would move a crop's season by more than 2% (basil, raspberry, seasoning pepper, all in lb) or a picked week would read 0
const sum=a=>a.reduce((x,y)=>x+y,0),DEC=r=>r.u=='lb'&&Math.abs(sum(r.k.map(v=>Math.round(v)))/sum(r.k)-1)>.02,cell=(r,v)=>v>=10||!DEC(r)&&v>=.5?n0(v):String(+v.toFixed(1));
const NM={Cucumber:'Cucumbers','Bush bean':'Bush beans',Onion:'Onions',Pepper:'Peppers','Tomatoes, grape':'Grape tomatoes','Tomato, cherry':'Cherry tomatoes','Tomato, determinate':'Determinate tomatoes','Asian Eggplant':'Asian eggplants',Radish:'Radishes',Raspberry:'Raspberries',Blackberry:'Blackberries',Potato:'Potatoes','Sunflower, single':'Sunflowers','Snap pea':'Snap peas','Seasoning Pepper':'Seasoning peppers','Bok Choy':'Bok choy'},nm=r=>NM[r.n]||r.n;
const KT={p:['Vegetables',66395],m:['Microgreens',22608],f:['Flowers',12931]};
const RP={p:['#e6f2e7','#cfe5d3','#b5d8bd','#9bcaa7'],m:KIND.tray,f:['#e6f2e7','#cfe5d3','#b5d8bd','#9bcaa7']},CK={p:C.g3,m:'#d3a953',f:'#dda0b9'};
const PIC={Kale:'kale',Lettuce:'lettuce_head',Tomatoes:'tomatoes',Cucumber:'cucumbers',Pepper:'peppers','Tomatoes, grape':'grape_tomatoes','Tomato, cherry':'cherry_tomatoes',Carrots:'carrots',Basil:'basil',Cabbage:'cabbage',Fennel:'fennel','Asian Eggplant':'asian_eggplants',Radish:'radishes',Raspberry:'raspberries',Potato:'potatoes',Turnips:'hakurei_turnips',Onion:'onions',Parsley:'parsley','Bush bean':'bush_beans','Snap pea':'snap_peas','Sunflower, single':'sunflowers','Bok Choy':'bok_choy'};
const pic=(r,s)=>PIC[r.n]?`<img class="ft" src="${PARTS}../photos/${PIC[r.n]}.webp" style="width:${s}px;height:${s}px">`:photo(r.ph,s);
// short: three weeks or more with none between two pickings, as the kept drawing counts them. Cool-season crops in summer are left white
const COOL=['Radish','Turnips','Snapdragon','Stock'];
const holes=r=>{if(COOL.includes(r.n))return[];const a=r.k.findIndex(v=>v),z=NW-1-[...r.k].reverse().findIndex(v=>v),o=[];for(let i=a;i<=z;i++)if(!r.k[i]){let j=i;while(!r.k[j])j++;if(j-i>2)o.push([i,j-i]);i=j}return o};
const DAY=i=>101+i*7;
const by=(a,b)=>b.w-a.w,SHORT=FC.filter(r=>holes(r).length).sort(by),sowBy=r=>holes(r).map(h=>((SOW[r.n]||[]).find(x=>x[0]==DAY(h[0]))||[])[1]),SH2=[...SHORT].sort((a,b)=>sowBy(a)[0]-sowBy(b)[0]),VEG=FC.filter(r=>r.g=='p'&&!SHORT.includes(r)).sort(by);
const dt=d=>{let m=11;while(MD[m]>d)m--;return[m,d-MD[m]+1]},span=([i,n])=>{const a=dt(DAY(i)),b=dt(DAY(i+n)-1);return`${MON[a[0]]} ${a[1]} to ${a[0]==b[0]?'':MON[b[0]]+' '}${b[1]}`};
const FM=['','','','April','May','June','July','August','September','October','November','December'],mo=i=>dt(DAY(i))[0];
const byK=Array.from({length:NW},(_,i)=>{const o={p:0,m:0,f:0};FC.forEach(r=>o[r.g]+=r.k[i]*r.price);return o});
// ---- the grid. g: first week, how many, how wide, how far the last month runs on to the card's edge
const grid=(i0,N,cw,edge)=>{const X=q=>q*cw,W=N*cw,ms=[];for(let q=0;q<N;q++)if(!ms.length||ms[ms.length-1][0]!=mo(i0+q))ms.push([mo(i0+q),q]);
const end=q=>(ms[q+1]||[0,N])[1],last=new Set(ms.map((m,q)=>end(q)-1));
const back=h=>svg(W+edge,h,ms.map(([m,q],n)=>n%2?'':`<rect x="${X(q)}" width="${X(end(n)-q)+(end(n)==N?edge:0)}" height="${h}" fill="#f1f4f2"/>`).join(''));
// a run of weeks is one smooth bar; only a new month opens it a little. c(q): [words, color, letter color, weight] or 0
let id=0;const run=(c,extra='')=>{let s='';for(let q=0,j;q<N;q=j){if(!c(q)){j=q+1;continue}j=q;while(j<N&&c(j))j++;const n=`r${i0}_${cw}_${run.k=(run.k||0)+1}`;s+=`<clipPath id="${n}"><rect x="${X(q)+1}" width="${X(j-q)-2}" height="24" rx="7"/></clipPath><g clip-path="url(#${n})">`;for(let i=q;i<j;i++){const[t,f,l,b]=c(i);s+=`<rect x="${X(i)}" width="${last.has(i)?cw-1:cw+.5}" height="24" fill="${f}"/>${i>q&&c(i-1)[0]==t&&c(i-1)[1]==f&&(HOW.print=='A'||HOW.print=='M'&&!last.has(i-1))?'':tx(X(i)+cw/2,17,t,{a:'middle',c:l||C.ink,b:b||400,z:15})}`}s+='</g>'}return svg(W,24,s+extra)};
// the farm's dollars by week. Only the best week of each month says its figure
const H=72,head2=(bars,now)=>{const M=Math.max(...bars.map(b=>sum(b.map(p=>p[0])))),T=bars.map(b=>sum(b.map(p=>p[0]))),B=20+H;let s='';bars.forEach((b,q)=>{const h=Math.max(2,T[q]/M*H),y=B-h,rr=Math.min(5,h/2),n=`t${i0}_${cw}_${q}_${head2.k=(head2.k||0)+1}`;let at=B;s+=`<clipPath id="${n}"><path d="M${X(q)+2} ${B}V${y+rr}q0-${rr} ${rr}-${rr}H${X(q+1)-2-rr}q${rr} 0 ${rr} ${rr}V${B}Z"/></clipPath><g clip-path="url(#${n})">`;b.forEach(([v,c])=>{const p=T[q]?v/T[q]*h:0;at-=p;s+=`<rect x="${X(q)}" y="${at}" width="${cw}" height="${p+.4}" fill="${c}"/>`});s+='</g>'});
ms.forEach(([m,q],n)=>{let t=q;for(let i=q;i<end(n);i++)if(T[i]>T[t])t=i;const top=T[t]==M;s+=tx(X(t)+cw/2,B-Math.max(2,T[t]/M*H)-6,kk(T[t]),{a:'middle',c:top?C.ink:C.mut,b:top?600:400,z:15})+tx(X(q)+8,B+21,FM[m],{c:C.ink,b:600,z:15})});
for(let q=0;q<N;q++){if(q==now)s+=`<rect x="${X(q)+3}" y="${B+28}" width="${cw-6}" height="20" rx="7" fill="${C.g4}"/>`;s+=tx(X(q)+cw/2,B+43,dt(DAY(i0+q))[1],{a:'middle',c:q==now?'#fff':C.mut,b:q==now?600:400})}return svg(W,B+50,s)};
return{X,W,back,run,head2}};
const tone=(r,v)=>{const f=v/Math.max(...r.k);return RP[r.g][f>.8?3:f>.5?2:f>.25?1:0]};
const SH1='#fcd9c8'; // short: a stretch you can press, or a week under
// ---- the left column: a photo, a name, an amount and its unit, each on its own line from top to bottom
const lead=(r,mid,n,u,strip)=>`<div class="fr"><span class="ph0">${pic(r,24)}</span><b class="n">${nm(r)}</b>${mid}<span class="r">${n}</span><span class="mu u">${u}</span>${strip}</div>`;
// ---------- To sell
const G1=grid(0,NW,34,16),top1=`<div class="tp"><div class="lt0"><p class="one"><b class="t30">$101,934</b><span class="mu">projected revenue</span></p>${Object.entries(KT).map(([g,[t,v]])=>`<p class="ky"><i style="background:${CK[g]}"></i><span>${t}</span><span class="r">${usd(v)}</span></p>`).join('')}<p class="ky se"><i></i><span></span><span class="r mu">Season</span></p></div>${G1.head2(byK.map((o,i)=>{const S=o.p+o.m+o.f;return'pmf'.split('').map(g=>[o[g]/S*TOT[i],CK[g]])}),0)}</div>`;
const line=r=>lead(r,'',n0(r.t),r.u,G1.run(q=>r.k[q]?[cell(r,r.k[q]),tone(r,r.k[q])]:0));
const day=d=>{const[m,n]=dt(d);return MON[m]+' '+n};
// a stretch with none is the key that fills it, and says the last day he can sow for it
const gap=r=>holes(r).map(([i,n],q)=>{const d=sowBy(r)[q],x=G1.X(i)+G1.X(n)/2;return`<rect x="${G1.X(i)+1}" y="-12" width="${G1.X(n)-2}" height="48" rx="12" fill="${SH1}"/>${d?tx(x,5,'Sow by',{a:'middle',c:C.hotx,z:13})+tx(x,26,day(d),{a:'middle',c:C.hotx,b:600,z:20}):tx(x,17,`Fill ${n} weeks`,{a:'middle',c:C.hotx,b:600,z:15})}`}).join('');
const short=r=>{const c=q=>r.k[q]?[cell(r,r.k[q]),tone(r,r.k[q])]:0;return lead(r,'',n0(r.t),r.u,G1.run(c,gap(r))).replace('class="fr"','class="fr big"').replace(/24px/g,'40px')};
const TABS=['Harvest sheet','Orders','Inventory','Invoices','Forecast'],hd=(d,v,x='')=>head(d,{tabs:TABS,on:4,keys:x+seg(['To sell','Picked','Asked'],v)+k('Send a list','pale')});
const toSell=lap('Harvest',hd('Monday, April 12',0,`<span class="k q sh1">Amounts by week${ico('d',16,'currentColor',2.2)}</span>`),
`<article class="cd fc s1" data-runs style="grid-column:span 12"><i class="bk">${G1.back(700)}</i>${top1}<h4 class="ho">Weeks with none</h4>${SH2.map(short).join('')}<h4>Vegetables, herbs and fruit</h4>${VEG.map(line).join('')}</article>`);
// ---------- Picked and Asked: the same frame, May to October, and what to do beside it
const vs=(a,{w=374,h=72}={})=>{const M=Math.max(...a.map(x=>Math.max(x[0],x[1]))),B=w/a.length,Hh=h-38;let s='';a.forEach((x,i)=>{const L=i*B+2,Wd=B-4,p=x[0]/M*Hh,f=x[1]/M*Hh,y=17+Hh,few=a.length>6;s+=(f>p+.5?`<rect x="${L}" y="${y-f}" width="${Wd}" height="${f}" rx="5" fill="${SH1}"/>`:'')+(x[0]?`<rect x="${L}" y="${y-Math.max(2,p)}" width="${Wd}" height="${Math.max(2,p)}" rx="${Math.min(5,Math.max(2,p)/2)}" fill="${RP.p[3]}"/>`:'')+(p>f+.5?`<path d="M${L} ${y-f}h${Wd}" stroke="${C.g4}" stroke-width="1.5" stroke-dasharray="4 3"/>`:'')+tx(L+Wd/2,y-Math.max(p,f,2)-5,`${D.n1(x[0])} of ${D.n1(x[1])}`,{a:'middle',c:C.ink,b:600})+tx(L+Wd/2,y+18,x[2],{a:'middle'})});return svg(w,h,s)};
const todo=(r,s,tone,p,l,g,key,go)=>`<article class="cd td"><div class="f sb"><div class="nm">${pic(r,40)}<p><b>${nm(r)}</b><small class="${tone}">${s}</small></p></div>${kx()}</div>${p}<div class="cf"><p><b>${l}</b><small>${g}</small></p>${k(key,go?'go':'')}</div></article>`;
const G2=grid(D.W0,D.NA,32,16),wk=j=>{const[m,d]=dt(DAY(D.W0+j));return MON[m]+' '+d};
const page2=(cls,big,small,h1,h2,bars,now,rows,cards)=>`<article class="cd fc ${cls}" data-runs style="grid-column:span 9"><i class="bk">${G2.back(700)}</i><div class="tp"><div class="lt0"><b class="t30">${big}</b><p class="mu">${small}</p><p class="se2 mu"><span class="r">${h1}</span><span class="r">${h2}</span></p></div>${G2.head2(bars,now)}</div>${rows}</article><div class="sd" style="grid-column:span 3">${cards.join('')}</div>`;
const V=n=>D.V.find(x=>x.n==n);
const PB=TOT.slice(D.W0,D.W0+D.NA).map((v,j)=>j<D.PW?[[D.PD[j],C.g3],[Math.max(0,D.FD[j]-D.PD[j]),SH1]]:j==9?[[D.nowD,C.g3],[v-D.nowD,'#dcebde']]:[[v,'#dcebde']]);
const first=['Cucumber','Radish','Kale'].map(V),PR=[...first,...[...D.V].sort((a,b)=>b.r.w-a.r.w).filter(x=>!first.includes(x))];
const mark=x=>x.F?`<b class="r ${x.d<=-D.OFF?'ho':x.d>=D.OFF?'gr':'z'}">${D.pct(x.d)}</b>`:'<span></span>';
const prow=x=>lead(x.r,mark(x),n0(x.F?x.left:Math.min(x.left,x.r.t)),x.r.u,G2.run(j=>{const f=j<10?x.f[j]:x.r.k[D.W0+j]||0,p=x.p[j];if(!f)return 0;if(j<D.PW)return p==null?0:f>=2&&p/f-1<=-D.OFF?[D.n1(p),SH1,C.hotx,600]:[D.n1(p),RP.p[3]];if(j==9&&D.NOWP[x.n])return[D.n1(D.NOWP[x.n]),RP.p[3]];return[cell(x.r,f),RP.p[0],C.mut]}));
const pr=(x,a,b)=>x.p.slice(a,b).map((v,i)=>[v,x.f[a+i],wk(a+i)]);
const T3=(w=374)=>[todo(V('Cucumber').r,'29% under its forecast last week','ho',vs(pr(V('Cucumber'),5,9),{w}),'Sow 35 ft by July 9','238 lb more, from September 3','Plan it',1),todo(V('Radish').r,'24% under, every week','ho',vs(pr(V('Radish'),0,3),{w}),'0.75 to 0.57 lb a foot','Fall comes down to $412','Lower it'),todo(V('Kale').r,'21% over, every week','gr',vs(pr(V('Kale'),3,9),{w}),'Offer 9 bunches more a week','$27 a week, to August 1','Offer it')];
const picked=lap('Harvest',hd('Thursday, July 8',1),page2('s2',usd(D.sP),`of ${usd(D.sF)} forecast`,'Off by','Still to come',PB,9,PR.map(prow).join(''),T3()));
const AR=[...D.SH,...D.OP],S=n=>D.SH.find(x=>x.n==n);
const arow=x=>lead(x.r,`<span class="r">${x.ask||''}</span>`,x.short>1?`<b class="ho">${n0(x.sh)} short</b>`:usd(x.open),'',G2.run(j=>{const v=x.L[j];return v<-.05?['−'+cell(x.r,-v),SH1,C.hotx,600]:x.f[j]?[cell(x.r,Math.abs(v)),tone({g:'p',k:x.L},v)]:0}));
const sv=(x,w)=>vs(x.L.map((v,j)=>[v,j]).filter(y=>y[0]<-.05).slice(0,6).map(([v,j])=>[x.f[j],x.q[j],wk(j)]),{w});
const A3=(w=374)=>[todo(S('Carrots').r,'78 lb short, August 2 to September 12','ho',sv(S('Carrots'),w),'Sow 35 ft on June 14','Fills 5 of the 6 weeks, $244','Plan it',1),todo(S('Kale').r,'68 bunches short in 4 weeks','ho',sv(S('Kale'),w),'20 bunches asked a week','No bed is picked yet','Find a bed'),todo(S('Bush bean').r,'29 lb short in 5 weeks','ho',sv(S('Bush bean'),w),'6 lb asked a week','No bed is picked yet','Find a bed')];
const asked=lap('Harvest',hd('Tuesday, June 1',2,k('Kitchens <span class="nb">1</span>','w')),page2('s3',usd(D.A),`asked of ${usd(D.T)}`,'A week','Still open',D.sT.map((v,j)=>[[D.sA[j],C.g3],[TOT[D.W0+j]-D.sA[j],'#cfe5d3']]),4,AR.map(arow).join(''),A3()));
// ---------- phone: the same, a crop's season as one bar
const PW=152,D0=MD[3],PX=(d,w)=>Math.min(w,(d-D0)/(365-D0)*w),WX=(i,w)=>PX(DAY(i),w),bar3=(r,w=PW)=>{let s='';for(let i=0,j;i<NW;i=j){if(!r.k[i]){j=i+1;continue}j=i;while(j<NW&&r.k[j])j++;const id='b'+(bar3.n=(bar3.n||0)+1);s+=`<clipPath id="${id}"><rect x="${WX(i,w)}" width="${WX(j,w)-WX(i,w)}" height="16" rx="5"/></clipPath><g clip-path="url(#${id})">`;for(let q=i;q<j;q++)s+=`<rect x="${WX(q,w)}" width="${WX(q+1,w)-WX(q,w)+.4}" height="16" fill="${tone(r,r.k[q])}"/>`;s+='</g>'}return svg(w,16,s)};
const mbk=(h,w=PW)=>svg(w,h,[3,4,5,6,7,8,9,10,11].map((m,q)=>{const a=PX(MD[m],w),b=PX(MD[m+1],w);return`${q%2?'':`<rect x="${a}" width="${b-a+(q==8?16:0)}" height="${h}" fill="#f1f4f2"/>`}${tx((a+b)/2,29,MON[m][0],{a:'middle'})}`}).join(''));
const ALL=[...FC].filter(r=>r.g=='p').sort(by),PS=(v,big,small,a,b)=>phone('Harvest',phead('Forecast','',`<b class="t20 r">${big}<small class="mu s13" style="display:block">${small}</small></b>`,1),`<div class="full">${seg(['To sell','Picked','Asked'],v)}</div>${a}${b}`,{time:'7:05'});
const EV=(back,rows)=>`<article class="cd ev fill" data-runs>${back}<h3 class="t20 f">Every crop${ico('d',16,C.mut,2.2)}</h3>${rows}</article>`,er=(r,s,x)=>`<div><div class="nm">${pic(r,32)}<p><b>${nm(r)}</b><small>${s}</small></p></div>${x}</div>`;
const phone1=PS(0,'$101,934','projected revenue',`<article class="cd sh"><h3 class="t20 ho">Weeks with none</h3>${SH2.map(r=>{const h=holes(r);return`<div><div class="nm">${pic(r,40)}<p><b>${nm(r)}</b><small>${h.map(span).join(', ')}</small></p></div><span class="fl">Sow by <b>${day(sowBy(r)[0])}</b></span></div>`}).join('')}</article>`,EV(`<i class="bk">${mbk(420)}</i>`,ALL.slice(0,5).map(r=>er(r,`${n0(r.t)} ${r.u}`,bar3(r))).join('')));
const phone2=PS(1,usd(D.sP),`of ${usd(D.sF)} forecast`,T3(334)[0],EV('',PR.slice(1,8).map(x=>er(x.r,`${n0(x.P)} of ${n0(x.F)} ${x.r.u}`,mark(x))).join('')));
document.body.innerHTML=`<div class="sheet"><div style="display:flex;flex-wrap:wrap;gap:40px">${toSell}${picked}${asked}${phone1}${phone2}</div></div>`;
