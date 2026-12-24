//use ../round-1/assets.js
//use geo.js
//use ../round-2/crate2.js
//use ../round-2/crate.js
// The kept page of ../round-2/board.js on the shared parts. Same towers, same crates, same figures: 7 towers on May 6, 6 crates on March 1.
const T=(n,h,x,y)=>{const g=GEO[n],w=g.w*h;return`<div class="tw"><span class="sh" style="left:${x-37*g.cm*h+4}px;top:${y+h-11*g.cm*h}px;width:${74*g.cm*h}px;height:${11*g.cm*h}px"></span><img src="../round-2/tw/${n}.webp" style="left:${x-w/2}px;top:${y}px;height:${h}px;width:${w}px"></div>`};
const STEP={E:C.g1,K:C.g2,C:C.g3,Y:C.g4,B:'#b9c7bf'},NM={E:'Expertise',K:'Cook',C:'Codex',Y:'Cecelia'},LEAF={E:'expertise',K:'cook',C:'codex',Y:'cecelia'};
const S7=[[['E',11]],[['K',11]],[['C',11]],[['Y',11]],[['E',9],['K',2]],[['K',6],['C',5]],[['C',3],['Y',8]]],WHERE=['Row 1, 15','Row 1, 16','Row 2, 1','Row 2, 2','Row 2, 3','Row 2, 4','Row 2, 5'];
const tot={};S7.flat().forEach(([v,n])=>tot[v]=(tot[v]||0)+4*n);
// a section's height, and the top of the first one, inside a tower h high
const sH=h=>{const r=GEO.t0.rows,p=(r[10]-r[0])/10;return{p:p*h,t:(r[0]-p*.5)*h}};
const run=(x,y,h,b,s,c='')=>`<div class="run ${c}" style="left:${x}px;top:${y}px;height:${h}px"><i></i><div><b>${b}</b><span>${s}</span></div></div>`;
// rockwool, 14 rows of 7, lying
const wool=(runs,w=150)=>{const g=w/14,c=runs.flatMap(([v,n])=>Array(n*7).fill(STEP[v]));let s='';for(let i=0;i<98;i++)s+=`<rect x="${(i/7|0)*g+.8}" y="${i%7*g+.8}" width="${g-1.6}" height="${g-1.6}" rx="2.2" fill="${c[i]||'#fff'}" ${c[i]?'':'stroke="#c3cfc8"'}/>`;return svg(w,g*7,s)};
// ---- towers, laptop ----
const TH=478,TY=42,SC=sH(TH),CX=i=>i<4?92+i*230:112+i*230;
const towers=S7.map((t,i)=>{let y=0;const x=CX(i);return T('t'+i,TH,x,TY)+t.map(([v,n])=>{const a=TY+SC.t+y*SC.p;y+=n;return run(x+48,a+3,n*SC.p-6,NM[v],n*4+' plants')}).join('')+`<b class="wh" style="left:${x-80}px;top:${TY+TH+5}px">${WHERE[i]}</b>`}).join('');
const sht=(r,t,b)=>`<div class="sht">${wool(r)}<div><b>${t}</b>${b}</div></div>`;
const lapT=lap('Plan',head('7 towers, May 6',{mid:['E','K','C','Y'].map(v=>`<span class="chip"><img src="${A.plants[LEAF[v]].img}"><b class="t20">${tot[v]}</b>${NM[v]}</span>`).join('')+k('Add','w'),keys:k('Plant 308','go')}),
card({w:12,c:'flat',body:`<b class="gp" style="left:24px">Whole towers</b><b class="gp" style="left:${CX(4)-68}px">Shared by two</b><i class="vl" style="left:${CX(4)-84}px"></i>${towers}`})+
card({w:12,body:`<div class="shs">${[[['E',13],['K',1]],[['K',11],['C',3]],[['C',9],['Y',5]],[['Y',7]]].map((r,i)=>sht(r,'Sheet '+(i+1),r.map(([v])=>`<span><i style="background:${STEP[v]}"></i>${NM[v]}</span>`).join(''))).join('')}${sht([['B',7]],'Basil’s','<span>Half empty</span>')}${k('Save a sheet','o')}</div>`}),{rows:'558px 108px'});
// ---- towers, phone ----
const foot=(...h)=>`<div class="foot">${h.join('')}</div>`,two=(a,b)=>`<div class="kr">${k(a,'o')}${k(b,'go')}</div>`,job=(t,s,b)=>phone('',phead(t,s,'',1),b,{nav:0});
const phT=(()=>{const h=804,x=128,s=sH(h),y0=-28,at=l=>y0+s.t+l*s.p;return job('Tower 5 of 7','Row 2, 3. 24 of 44 planted',`<div class="area">${T('fill',h,x,y0)}${Array.from({length:11},(_,l)=>`<span class="no ${l==6?'on':l>6?'nx':''}" style="top:${at(l)+s.p/2-10}px">${l+1}</span>`).join('')}<div class="bx" style="left:${x-82}px;width:164px;top:${at(6)}px;height:${s.p}px"></div>${[[0,6,'Planted','Expertise, 24'],[6,3,'Expertise','12 plants, sheet 1'],[9,2,'Cook','8 plants, sheet 2']].map(([a,n,b,c],i)=>run(x+98,at(a)+4,n*s.p-8,b,c,i?'nx':'')).join('')}</div>`+foot(two('Undo','Rest planted')))})();
const phP=job('Which ports?','Tower Row 2, 14 and 15',`<div class="area">${T('p2',724,126,-14)}<div style="position:absolute;left:246px;top:150px;width:132px"><b class="t20" style="display:block">Two a section, opposite</b><b style="font:600 64px/64px IS;letter-spacing:-.05em;display:block;margin:12px 0 4px">22</b><span class="mu">plants a tower<br>49 plugs in all</span></div></div>`+foot(`<div class="pk po">${[['p1',44],['p2',22],['p3',20],['p4',40]].map(([n,c],i)=>`<a class="${i==1?'on':''}"><img src="../round-2/tw/${n}.webp" style="left:${28-GEO[n].w*44}px"><b>${c}</b></a>`).join('')}</div>`,`<div class="kr">${k('Plant 22 a tower','go')}</div>`));
// ---- crates, laptop ----
const n6=plants(6,0,{arr:'mid'}),t6=tally(n6,6),by=v=>n6.filter(p=>p.v==v).length,sp=n=>Math.ceil(n*1.1-1e-9),S=20,L3=lay(3,0),CL0=116;
// the photo as it stands in the net, so that a key and its squares look alike
const rd=(v,z)=>`<img class="ft" src="${C2.ph[HV[v].ph]}" style="width:${z}px;height:${z}px">`;
const heads=t6.slice(0,3).map((t,c)=>`<p class="cn" style="top:16px;left:${CL0+(L3.X(c)+1.4)*S}px;width:${CW*S}px"><b>Crate ${c+1}</b><span>${t.all} plants</span></p>`).join('');
const fl=['N','P','S'].map(v=>`<div class="fl"><div class="nm">${rd(v,52)}<p><b>${HV[v].n}</b><small>${by(v)} plants, ${sp(by(v))} with spares</small></p></div>${seg(['Every other','1','2'],1)}</div>`).join('');
const inch=svg(86,580,`<path d="M46 ${1.4*S+2}V${7.4*S-2}M41 ${1.4*S+2}h10M41 ${7.4*S-2}h10" fill="none" stroke="${C.mut}" stroke-width="1.5" stroke-linecap="round"/><g transform="rotate(-90 34 ${4.4*S})">${tx(34,4.4*S-2,'6 in',{a:'middle',c:C.ink,b:600,z:16})}</g>`,`position:absolute;left:${CL0-60}px;top:42px`);
const lapC=lap('Plan',head('Flower Crates, March 1',{mid:`<span class="mu" style="font:400 16px/20px IS">6 crates in a row, ${n6.length} plants</span>`,keys:k('Plant 6 crates','go')}),
card({w:9,c:'flat bench',body:`${heads}<div style="position:absolute;left:${CL0}px;top:42px">${row(3,0,{S,arr:'mid',mode:'photo',r:2})}</div>${inch}<div class="f" style="position:absolute;left:${CL0+1.4*S}px;top:584px;gap:24px;height:86px">${k('','sq w','l')}<span style="position:relative">${row(6,0,{S:3.2,arr:'mid',mode:'photo',m:.4,r:2.1,nw:.2})}<i class="bx" style="left:-4px;top:-4px;width:${48*3.2+8}px;height:${24.8*3.2+8}px"></i></span>${k('','sq w','r')}<span class="mu" style="font:400 16px/20px IS">Crates 1 to 3 of 6</span></div>`})+
card({w:3,t:'Plants in a square',body:`<div class="col g sb">${fl}<div class="ar">${[['mid','Tall in middle'],['lines','In lines'],['mix','Mixed']].map(([a,n],i)=>`<a class="${i?'':'on'}">${row(3,0,{S:2.35,arr:a,mode:'photo',m:.3,r:2.3,nw:.2})}${n}</a>`).join('')}</div><div class="f sb"><b class="t20">Crates</b><span class="st"><span class="k sq">${ico('minus',24,'currentColor',2.2)}</span><b>6</b><span class="k sq">${ico('plus',24,'currentColor',2.2)}</span></span></div></div>`}));
// ---- crates, phone: crate 2 stands between its neighbors under one net ----
const pS=21,cr=o=>`<div class="area" style="flex:none">${row(3,0,{S:pS,arr:'mid',from:24-390/pS/2,to:24+390/pS/2,m:1.6,r:2,...o})}</div><div class="fill"></div>`;
const pC1=job('Crate 2 of 6','8 plants. Snapdragons first',cr({mode:'photo',sel:'N',only:1,planted:p=>p.c==0})+foot(`<div class="pk fw">${['N','P','S'].map(v=>`<a class="${v=='N'?'on':''}">${rd(v,40)}<b>${t6[1][v]}</b><span>${HV[v].n}</span></a>`).join('')}</div>`,two('Undo','Snapdragons planted')));
const pC2=job('Crate 2 planted','4 snapdragons, 4 stock',cr({mode:'plant',empty:p=>p.c==2})+foot(`<div class="pk n6">${[1,2,3,4,5,6].map(i=>`<a class="${i<3?'dn':''}">${i<3?ico('tick',20,C.g4,3):i}</a>`).join('')}</div>`,two('Undo','On to crate 3')));
// ---- how many, and how the crates stand ----
HV.L={n:'Lisianthus',s:'lisi'};
const HW=(per,v,t,s)=>{const K=12.1,f=()=>v,q=tally(plants(3,0,{per,f}),3);return cap(t,`<div class="bench bg" style="position:relative;padding:36px 0 4px 16px">${q.map((x,c)=>`<p class="cn" style="top:12px;left:${16+(16*c+1.2)*K}px;width:${16*K}px"><b>${x.all}</b></p>`).join('')}${row(3,0,{S:K,per,f,mode:'plant',m:1.2,g:per==2?.72:per==.5?1.3:1.05})}</div>`,s)};
const c9=tally(plants(9,0,{f:()=>'P'}),9),c8=tally(plants(8,2,{f:()=>'P'}),8),sum=a=>a.reduce((x,y)=>x+y.all,0);
const CR=(n,gap,t)=>{const K=14.4,m=gap?2.2:1.2;return`<div style="position:relative;padding-top:28px;margin-top:12px">${t.map((q,c)=>`<p class="cn" style="top:0;left:${(c*(16+gap)+m)*K}px;width:${16*K}px"><b>${q.all}</b></p>`).join('')}${row(n,gap,{S:K,f:()=>'P',mode:'plant',m,g:1.05})}</div>`};
const way=(t,s,b,c='')=>`<div class="bg ${c}"><div class="cap f f12" style="margin:0">${t}</div><p class="t16">${s}</p>${b}</div>`;
// a piece of the kept board, at half size
const old=(x,y,w,h)=>`<div class="old" style="width:${w/2}px;height:${h/2}px"><img src="../round-2/board.webp" style="width:1260px;left:${-x/2}px;top:${-y/2}px"></div>`;
console.log(sum(c9),sum(c8),n6.length,JSON.stringify(tot));
board('Towers and flower crates','The page you kept, on the shared parts.',
sec('Towers',across(lapT,phT)),
sec('Flower crates, with their net',across(lapC,pC1)),
sec('',across(cap('Which ports',phP),cap('Crate 2, planted',pC2),`<div><b class="t30" style="display:block;margin-bottom:12px">How many, from the net</b><div class="hm">${HW(1,'P','One a square','Stock, 6 in apart')}${HW(2,'L','Two a square','Lisianthus, 3 in by 6')}${HW(.5,'N','Every other square','Pinched snapdragons, 8½ in apart')}<p class="t16" style="align-self:center;padding:0 24px">The counts are exact for a 6 inch net. Which flower takes how many is an example: you set it once for each flower.</p></div></div>`)),
sec('How the crates stand',`<div style="display:grid;gap:16px">${way(`Crates 2 inches apart ${tag('Recommended','y')}`,`Every crate is the same: 12 plants, none nearer than 2 inches to its edge. 8 crates, ${sum(c8)} plants in 12 feet.`,CR(8,2,c8),'bench')}${way('Crates touching',`12, 8, 12. One plant in four sits an inch from the edge. 9 crates, the same ${sum(c9)} plants in 12 feet.`,CR(9,0,c9),'bench')}</div><p class="t16" style="margin-top:16px">All of this is drawn for a 6 by 6 inch net, Hortonova’s for laying flat over flowers. The 6 by 7 is its upright one, and four squares of it do not fit a crate.</p>`),
sec('The page you kept',across(old(756,287,1707,842),old(756,2266,1707,842),old(707,1234,406,860),old(707,3213,406,860))),
`<p class="eg">The 7 towers, their places, 44 ports, 10% spares, the crate’s size and March 1 are yours. The four lettuces, what is planted, 6 mixed crates and the look of the crate are examples.</p>`);
