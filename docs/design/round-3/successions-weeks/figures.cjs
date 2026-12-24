// node figures.cjs: works out plan.js from his plan (round 13's farm.js and logic.js, round 11's engine). Nothing on the page is typed in by hand.
const fs=require('fs'),vm=require('vm'),D=__dirname+'/../../successions/',r=f=>fs.readFileSync(D+f,'utf8').replace(/^if\(typeof module.*$/m,''),m={};
vm.runInThisContext('(function(m){'+r('round-13/farm.js')+r('round-11/engine11.js')+r('round-13/logic.js')+';Object.assign(m,{J,R,F13,dayFor,answer,give,nmOf,dS,WK,CROPS})})')(m);
const id='bean_bush',price=5,S=m.J(id,1),runs=[];                     // 1: with his own three Pool Garden beds; $5 a lb is his plan's price (round-11/core.json)
S.L.map(s=>m.R(S,s)).sort((a,b)=>a.h-b.h).forEach(q=>{const l=runs[runs.length-1];l&&q.h<=l.to+1?(l.to=Math.max(l.to,q.e)):runs.push({from:q.h,to:q.e})});
const W=m.give(S.C,S.L);runs.forEach(u=>{const w=W.filter((v,i)=>v&&m.WK(i)+6>=u.from&&m.WK(i)<=u.to),x=w.filter(v=>v>Math.max(...w)/2).sort((a,b)=>a-b);u.wk=x[x.length>>1]}); // a usual week: the middle one of its full weeks
const[a,b]=runs,hole=[a.to+1,b.from-1],sow=m.dayFor(S,hole[0]);        // the latest sowing whose picking starts when the last one ends
const bed=k=>{const q=m.answer(S,k,sow,{miss:7}),p=m.F13.at[k].p.filter(x=>x.z<sow).pop();if(q.st=='shut')throw k+' is not open';return{name:k,short:m.F13.at[k].g.replace('Front Field ','')+' '+m.F13.at[k].n,ft:q.l,sow,pick:q.r.h,last:q.r.e,out:q.r.z,lb:q.r.u,wk:q.wk,usd:q.r.u*price,was:p?{n:m.nmOf(p.c),z:p.z,ph:{'French Breakfast':'french'}[p.v]}:null}};
const P={crop:m.CROPS[id].name,ph:m.CROPS[id].ph,runs,hole,beds:['Front Field Extension 1','Front Field North 11'].map(bed)}; // the two beds of the Forecast card he kept
fs.writeFileSync(__dirname+'/plan.js','const PLAN='+JSON.stringify(P)+';\n');
console.log('picked',runs.map(u=>m.dS(u.from)+' to '+m.dS(u.to)+', '+u.wk.toFixed(1)+' lb a week').join(' | '),'\nnone',m.dS(hole[0]),'to',m.dS(hole[1]),hole[1]-hole[0]+1,'days');
P.beds.forEach(q=>console.log(q.name,q.ft+' ft','sow',m.dS(q.sow),'pick',m.dS(q.pick),'to',m.dS(q.last),'out',m.dS(q.out),q.lb.toFixed(1)+' lb',q.wk.toFixed(1)+' a week','$'+q.usd.toFixed(0),q.was?q.was.n+' until '+m.dS(q.was.z):'nothing else in it before'));
