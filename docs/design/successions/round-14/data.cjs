// node data.cjs: works out every sowing on the board with round 11's engine and his plan of December 21, and writes succ-data.js. Nothing on the page is typed by hand.
const E=require('../round-11/engine11.js'),D=require('../round-11/crops.json'),F=E.mkFarm(D),fs=require('fs');
const doy=(m,d)=>[0,31,59,90,120,151,181,212,243,273,304,334][m-1]+d-1,short=k=>k.replace('Front Field ','').replace('FF Ext North','Ext North');
// weekly pounds from April 12, 29 weeks to November 1, one planting: even over its picking days
const wks=L=>{const w=Array(29).fill(0);L.forEach(s=>{const q=s.u/(s.e-s.h+1);for(let i=0;i<29;i++)w[i]+=q*Math.max(0,Math.min(s.e,107+7*i)-Math.max(s.h,101+7*i)+1)});return w.map(x=>+x.toFixed(2))};
const own=id=>{const C=E.cropOf(F,id);return C.own.map(s=>{const r=E.rec(C,s);return{bed:short(s.bed),ft:C.F.at[s.bed].l/(s.share||1),a:s.day,h:r.h,e:r.e,z:r.z,u:r.u,own:1}})};
// radish, Donato: a sowing every n days, first picked on `first`, until picking has reached `last`; each goes in the first open bed, 20 ft of it
const T=D.crops.radish.t.Donato,OPEN=['Front Field North 10','Front Field North 11','Front Field South 6','Front Field South 10','FF Ext North 3','Front Field Extension 1','Front Field Extension 2','Pool Garden 4','Pool Garden 5','Pool Garden 6','Front Field North 2'];
const series=(n,first,last)=>{const L=[],end={};for(let h=first;h<=last;h+=n){const a=Object.keys(T).map(Number).filter(d=>T[d][1]<=h).pop(),t=T[a],k=OPEN.find(k=>(end[k]||0)<a&&E.opens(F.at[k]).some(g=>a>=g.a&&t[3]<=g.z));if(!k)throw'no bed for '+E.dS(a);end[k]=t[3];L.push({bed:short(k),ft:20,a,h:t[1],e:t[2],z:t[3],u:t[4]*20})}return{n,L,w:wks(L)}};
const R={own:own('radish'),every:{}};R.w=wks(R.own);for(const n of[7,10,14])R.every[n]=series(n,doy(5,18),doy(9,12));
// beans as planned, and the three Pool Garden beds of July 12 on other days: the offer he has not answered
const B={own:own('bean_bush')};B.w=wks(B.own);const C=E.cropOf(F,'bean_bush'),MV={'Pool Garden 5':doy(6,7),'Pool Garden 4':doy(6,28),'Pool Garden 6':doy(7,19)};
B.moved=C.own.map(s=>{const d=MV[s.bed]??s.day,r=E.rec(C,{...s,day:d});return{bed:short(s.bed),ft:20,a:d,was:s.day,h:r.h,e:r.e,z:r.z,u:r.u}}).sort((x,y)=>x.a-y.a);B.mw=wks(B.moved);
fs.writeFileSync(__dirname+'/succ-data.js','const RAD='+JSON.stringify(R)+';\nconst BEAN='+JSON.stringify(B)+';\n');
const p=L=>L.map(s=>`${s.bed} ${E.dS(s.a)} pick ${E.dTo(s.h,s.e)} clear ${E.dS(s.z)} ${s.u.toFixed(1)}`).join('\n ');
for(const n in R.every){const q=R.every[n];console.log('\nevery',n,q.L.length,'sowings',new Set(q.L.map(s=>s.bed)).size,'beds',q.L.reduce((a,s)=>a+s.u,0).toFixed(1),'lb\n',p(q.L),'\n with plan',q.w.map((x,i)=>(x+R.w[i]).toFixed(1)).join(' '))}
console.log('own',R.own.reduce((a,s)=>a+s.u,0),R.own.reduce((a,s)=>a+s.ft,0),'ft');console.log('beans\n',p(B.moved),B.w.join(' '),'\n',B.mw.join(' '),B.own.reduce((a,s)=>a+s.u,0),B.moved.reduce((a,s)=>a+s.u,0));
