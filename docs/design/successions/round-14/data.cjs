// node data.cjs: works out every sowing on the board with round 11's engine and his plan of December 21, and writes succ-data.js. Nothing on the page is typed by hand.
const E=require('../round-11/engine11.js'),D=require('../round-11/crops.json'),F=E.mkFarm(D),fs=require('fs');
const doy=(m,d)=>[0,31,59,90,120,151,181,212,243,273,304,334][m-1]+d-1,short=k=>k.replace('Front Field ','').replace('FF Ext North','Ext North');
// weekly pounds from April 12, 29 weeks to November 1, one planting: even over its picking days
const wks=L=>{const w=Array(29).fill(0);L.forEach(s=>{const q=s.u/(s.e-s.h+1);for(let i=0;i<29;i++)w[i]+=q*Math.max(0,Math.min(s.e,107+7*i)-Math.max(s.h,101+7*i)+1)});return w.map(x=>+x.toFixed(2))};
const own=id=>{const C=E.cropOf(F,id);return C.own.map(s=>{const r=E.rec(C,s);return{bed:short(s.bed),ft:C.F.at[s.bed].l/(s.share||1),a:s.day,h:r.h,e:r.e,z:r.z,u:r.u,own:1}})};
// the planner's own summer gap for each crop, js/library.js "blackout": picked in it, "expect bolting or bitterness" (js/engine.js)
const LIB=JSON.parse('{'+fs.readFileSync(__dirname+'/../../../../js/library.js','utf8').match(/"blackout": \{.*?\]\}/)[0]+'}').blackout,gapOf=id=>LIB[id]?LIB[id].map(x=>doy(...x.split('-').map(Number))):null;
const HOT={Radish:gapOf('radish'),Turnips:gapOf('turnip'),Carrots:gapOf('carrot'),'Bush bean':gapOf('bean_bush'),Kale:gapOf('kale'),Lettuce:gapOf('lettuce_head'),Fennel:gapOf('fennel'),Cucumber:gapOf('cucumber'),Basil:gapOf('basil')};
// rep: the crop before it in that bed this year, in the plan or on the page, is of the same family. hot: days of its picking in the summer gap
const flag=(L,id)=>L.map(s=>{const b=F.beds.find(b=>short(b.k)==s.bed),fam=D.crops[id].f,g=gapOf(id),prev=b.p.filter(p=>p.z<s.a).map(p=>[p.z,D.crops[p.c].f]).concat(L.filter(q=>q.bed==s.bed&&q.z<s.a).map(q=>[q.z,fam])).sort((x,y)=>y[0]-x[0])[0];return{...s,rep:!!prev&&prev[1]==fam,hot:g?Math.max(0,Math.min(s.e,g[1])-Math.max(s.h,g[0])+1):0}});
// one sowing for each first picking day asked, in the first bed open for all its days
const OPEN=['Front Field North 10','Front Field North 11','Front Field South 6','Front Field South 10','FF Ext North 3'];
const series=(id,v,ft,picks,beds=OPEN)=>{const T=D.crops[id].t[v],L=[],end={};for(const h of picks){const a=Object.keys(T).map(Number).filter(d=>T[d][1]<=h).pop(),t=T[a],k=beds.find(k=>F.at[k].l>=ft&&(end[k]||0)<a&&E.opens(F.at[k]).some(g=>a>=g.a&&t[3]<=g.z));if(!k)throw'no bed for '+E.dS(a);end[k]=t[3];L.push({bed:short(k),ft,a,h:t[1],e:t[2],z:t[3],u:t[4]*ft})}return{L:flag(L,id),w:wks(L)}};
// carrots, Gold Star. once: what Forecast offers, 35 ft on June 14 in Extension 2. Then 20 ft beds, 30 and 14 days apart, from the first week with none
const G=(a,n,k)=>Array.from({length:k},(_,i)=>a+n*i),CAR={own:own('carrot'),once:series('carrot','Gold Star',35,[doy(8,11)],['Front Field Extension 2']),e30:series('carrot','Gold Star',20,G(doy(8,2),30,2)),e14:series('carrot','Gold Star',20,G(doy(8,2),14,3))};CAR.w=wks(CAR.own);
// radish, Donato, 20 ft, 10 days apart, picked only outside the summer gap: the last spring picking ends the day before it, the first fall one starts the day after
const [g0,g1]=gapOf('radish'),R={gap:[g0,g1],own:own('radish'),cool:series('radish','Donato',20,[...G(g0-30,10,3),...G(g1+1,10,3)])};R.w=wks(R.own);
// beans as planned, and the three Pool Garden beds of July 12 on other days: the offer he has not answered
const B={own:own('bean_bush')};B.w=wks(B.own);const C=E.cropOf(F,'bean_bush'),MV={'Pool Garden 5':doy(6,7),'Pool Garden 4':doy(6,28),'Pool Garden 6':doy(7,19)};
B.moved=C.own.map(s=>{const d=MV[s.bed]??s.day,r=E.rec(C,{...s,day:d});return{bed:short(s.bed),ft:20,a:d,was:s.day,h:r.h,e:r.e,z:r.z,u:r.u}}).sort((x,y)=>x.a-y.a);B.mw=wks(B.moved);
fs.writeFileSync(__dirname+'/succ-data.js','const HOT='+JSON.stringify(HOT)+';\nconst CAR='+JSON.stringify(CAR)+';\nconst RAD='+JSON.stringify(R)+';\nconst BEAN='+JSON.stringify(B)+';\n');
const p=L=>L.map(s=>`${s.bed} ${s.ft} ft ${E.dS(s.a)} pick ${E.dTo(s.h,s.e)} clear ${E.dS(s.z)} ${s.u.toFixed(1)}${s.rep?' SAME FAMILY BEFORE':''}${s.hot?' hot '+s.hot+' days':''}`).join('\n ');
console.log(HOT);for(const[n,q,o]of[['carrots once',CAR.once,CAR],['carrots 30',CAR.e30,CAR],['carrots 14',CAR.e14,CAR],['radish cool',R.cool,R]])console.log('\n'+n,q.L.reduce((a,s)=>a+s.u,0).toFixed(1),'lb\n',p(q.L),'\n with plan',q.w.map((x,i)=>(x+o.w[i]).toFixed(1)).join(' '));
console.log('\nbeans\n',p(B.moved));
