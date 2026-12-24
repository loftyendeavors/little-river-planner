// node figures.cjs: reads his plan (successions/round-13/farm.js, plan of December 21) through round 11's engine and round 13's logic,
// and writes figures.js: what the page shows. Nothing is made up here; the page only draws it.
const fs=require('fs'),vm=require('vm'),D=__dirname+'/../../successions/',M=__dirname+'/../../map-look/round-4/step-1-round-9/';
const m={exports:{}};vm.runInThisContext('(function(module){'+fs.readFileSync(D+'round-13/farm.js','utf8')+fs.readFileSync(D+'round-11/engine11.js','utf8').replace(/if\(typeof module.*$/m,'')+fs.readFileSync(D+'round-13/logic.js','utf8').replace(/if\(typeof module.*$/m,'')+';module.exports={J,weeks,need,dayFor,answers,best,rest,R,dS,short,F13,opens,Tv,rec,WK,nmOf,FROST,S0,cropOf,chain,answer}})')(m);
const X=m.exports,pm={};new Function('m',fs.readFileSync(M+'plan.js','utf8')+';m.P=PLAN')(pm);
const VAR={};Object.values(pm.P).forEach(g=>Object.values(g).forEach(B=>B.forEach(b=>b.now.forEach(q=>{if(q.v)VAR[q.v]={ph:q.ph,ir:q.ir,at:q.at,c:q.c}}))));
const PHN={'Orange Sparky XSL F1':'sparky','Sunorange F1':'sunorange','GrapeBurst F1':'grapeburst'}; // photos the map names by hand
const BYCROP={lettuce_head:'gatsbi'}; // South 9's lettuce has no variety in his plan: his other lettuce stands in for the photo
const PR=JSON.parse(fs.readFileSync(D+'round-11/crops.json','utf8')).crops.bean_bush.pr;
const ID='bean_bush',S=X.J(ID,1),W0=X.weeks(S),n=X.need(S),day=X.dayFor(S,n.D),A=X.answers(S,day,{miss:n.miss}),best=X.best(S,day,{miss:n.miss});
const wk=d=>Math.floor(d/7),own=S.L.map(s=>({bed:s.bed,sow:X.dS(s.day),...(r=>({h:X.dS(r.h),e:X.dS(r.e),z:X.dS(r.z),hd:r.h,ed:r.e,u:+r.u.toFixed(1)}))(X.R(S,s))}));
const NONE=1.5,back=W0.find(x=>x.d>n.wk&&x.v>=S.want*.8).d,gapW=W0.map((w,i)=>w.d>=n.wk&&w.d<back&&w.v<NONE?i:-1).filter(i=>i>=0); // a week with under 1.5 lb counts as none
const beds={};let open=0;
for(const b of X.F13.beds){const a=A[b.k],st=a.st=='shut'?'no':'open',on=b.p.find(p=>p.a<=day&&p.z>=day),nx=b.p.filter(p=>p.a>day).sort((x,y)=>x.a-y.a)[0],pv=b.p.filter(p=>p.z<day).sort((x,y)=>y.z-x.z)[0];
 const o={n:+b.n,l:b.l,st};if(on){const v=VAR[on.v]||{};o.now={c:X.nmOf(on.c),v:on.v||'',ph:v.ph||PHN[on.v]||'',pick:on.h<=day&&on.e>=day,full:+Math.max(0,Math.min(1,(day-on.a)/Math.max(1,on.h-on.a))).toFixed(2),ir:v.ir||8,at:v.at||[11,21,31],mine:on.c==ID,until:X.dS(on.z),h:X.dS(on.h),e:X.dS(on.e)}}
 else if(st=='no'&&nx)o.soon={c:X.nmOf(nx.c),from:X.dS(nx.a),ph:(VAR[nx.v]||{}).ph||PHN[nx.v]||BYCROP[nx.c]||''}; // bare on the sowing day, but a crop goes in before the beans are out: taken
 if(st=='open'){open++;const r=a.r,g=X.opens(b).find(g=>g.a<=r.a&&g.z>=r.z),end=g.next?g.z+1:X.FROST;
  Object.assign(o,{fit:a.st,wk:+a.wk.toFixed(1),u:+r.u.toFixed(1),usd:Math.round(r.u*PR),from:g.a,to:end,all:g.a==X.S0&&!g.next,before:wk(r.a-g.a),after:wk(end-(r.z+1)),prev:g.prev?{c:X.nmOf(g.prev.c),z:X.dS(g.prev.z)}:null,next:g.next?{c:X.nmOf(g.next.c),a:X.dS(g.next.a)}:null,
   // the same weeks with this bed sown
   weeks:X.weeks(S,S.L.concat([{id:'t',c:ID,bed:b.k,v:S.C.v0,day}])).map(w=>+w.v.toFixed(1))});o.fills=gapW.filter(i=>o.weeks[i]>=NONE).length}
 (beds[b.g]=beds[b.g]||[]).push(o)}
for(const g in beds)beds[g].sort((a,b)=>a.n-b.n);
const r=A[best].r,first=own[0],nextOwn=own.filter(o=>o.hd>first.ed).sort((a,b)=>a.hd-b.hd)[0];
const out={crop:{id:ID,name:'Bush beans',ph:'dragon',v:S.C.v0,price:PR},want:S.want,own,
 out:X.dS(first.ed),back:X.dS(back),gapWeeks:gapW.length,gapDays:[first.ed+1,nextOwn.hd-1],
 sow:X.dS(day),sowDay:day,pick:[X.dS(r.h),X.dS(r.e)],pickDays:[r.h,r.e],clear:X.dS(r.z),clearDay:r.z,season:[X.S0,X.FROST],
 best,open,weeks:W0.map(w=>({d:X.dS(w.d),day:w.d,v:+w.v.toFixed(1)})),beds};
fs.writeFileSync(__dirname+'/figures.js','// written by figures.cjs from his plan of December 21. Do not edit.\nconst SB='+JSON.stringify(out)+';\n');
// the figures, printed to check by eye
console.log(out.crop.name,'| none from',out.out,'| back',out.back,'|',out.gapWeeks,'weeks with none, by days',X.dS(out.gapDays[0]),'to',X.dS(out.gapDays[1]),'| sow',out.sow,'| pick',out.pick.join(' to '),'| bed clear',out.clear,'| best',best,'| open beds',open,'| $'+PR+' a lb');
console.log('his own:',own.map(o=>`${X.short(o.bed)} sown ${o.sow}, picked ${o.h} to ${o.e}, ${o.u} lb`).join('; '));
console.log('weeks now:',out.weeks.map(w=>w.d+' '+w.v).join(', '));
for(const g in beds){const o=beds[g].filter(b=>b.st=='open');if(o.length)console.log(g+':',o.map(b=>`${b.n} (${b.l} ft, ${b.fit}, ${b.wk} lb a week, ${b.u} lb, $${b.usd}, fills ${b.fills} of ${out.gapWeeks}, ${b.all?'all season':'open '+X.dS(b.from)+' to '+X.dS(b.to-1)}, ${b.before} wk before, ${b.after} wk after${b.prev?', after '+b.prev.c+' '+b.prev.z:''}${b.next?', before '+b.next.c+' '+b.next.a:''})`).join('; '))}
console.log('with',best+':',beds['Front Field North'].find(b=>b.n==10).weeks.join(' '));
console.log('Front Field North on',out.sow+':',beds['Front Field North'].map(b=>b.n+' '+(b.now?b.now.c+(b.now.pick?' (picking)':'')+' '+b.now.full:b.st=='open'?'OPEN':'bare, '+b.soon.c+' from '+b.soon.from+' ('+b.soon.ph+')')).join(' | '));
console.log('Front Field South on',out.sow+':',beds['Front Field South'].map(b=>b.n+' '+(b.now?b.now.c+(b.now.pick?' (picking)':'')+' '+b.now.full:b.st=='open'?'OPEN':'bare, '+b.soon.c+' from '+b.soon.from+' ('+b.soon.ph+')')).join(' | '));

// ---- round 2: the whole succession. A weekly amount (his usual 7 lb), picked from the first empty day to the last (August 1 to September 4):
// round 13's rest() asks the engine for the next sowing until no week in that stretch is short. Nothing is typed in here.
{const S2=X.J(ID,1);S2.to=out.gapDays[1];const add=X.rest(S2),T=X.Tv(S2.C,S2.C.v0),all=X.J(ID,1),wk=d=>Math.floor(d/7),was=X.weeks(all),now=X.weeks(all,all.L.concat(add));
 const sow=add.map((s,i)=>{const b=X.F13.at[s.bed],r=X.R(S2,s),g=X.opens(b).find(g=>g.a<=r.a&&g.z>=r.z);return{n:i+1,bed:s.bed,g:b.g,num:+b.n,l:b.l,sow:X.dS(r.a),pick:[X.dS(r.h),X.dS(r.e)],clear:X.dS(r.z),u:+r.u.toFixed(1),wk:+(r.u/((r.e-r.h+1)/7)).toFixed(1),before:wk(r.a-g.a),after:wk((g.next?g.z+1:X.FROST)-(r.z+1)),hold:{grow:r.h-r.a,pick:r.e-r.h+1,turn:r.z-r.e}}});
 // beds that could still take one of these sowings (pressing one moves a sowing there)
 const room={};for(const b of X.F13.beds){if(add.some(s=>s.bed==b.k))continue;const days=add.filter(s=>X.answer(S2,b.k,s.day,{}).st!='shut').map(s=>X.dS(s.day));if(days.length)(room[b.g]=room[b.g]||[]).push({n:+b.n,l:b.l,days})}
 // the other two kinds, for the same stretch, so each picture can say what it would do here
 const every=g=>{const L=[];for(let d=add[0].day;T[d]&&T[d][1]<=out.gapDays[1];d+=g)L.push(X.dS(d));return L},b2b=X.chain(S2.C,add[0].bed,all.L,add[0].day).map(s=>X.dS(s.day));
 const last=now.findIndex(w=>w.v<NONE);
 out.su={want:S2.want,from:X.dS(out.gapDays[0]),to:X.dS(out.gapDays[1]),apart:add.length>1?add[1].day-add[0].day:null,sow,room,lb:+sow.reduce((n,s)=>n+s.u,0).toFixed(1),usd:Math.round(sow.reduce((n,s)=>n+s.u,0)*PR),
  weeks:now.slice(0,last<0?now.length:last).map((w,i)=>({d:X.dS(w.d),v:+w.v.toFixed(1),was:+was[i].v.toFixed(1),neu:gapW.includes(i)})),left:gapW.filter(i=>now[i].v<NONE).length,
  kinds:{every14:every(14),b2b}};
 fs.writeFileSync(__dirname+'/figures.js','// written by figures.cjs from his plan of December 21. Do not edit.\nconst SB='+JSON.stringify(out)+';\n');
 console.log('\nSUCCESSION 7 lb a week, pick',out.su.from,'to',out.su.to,'| days apart',out.su.apart,'|',out.su.lb,'lb, $'+out.su.usd,'| empty weeks left',out.su.left);
 sow.forEach(s=>console.log(' ',s.n,s.bed,'sow',s.sow,'pick',s.pick.join(' to '),'clear',s.clear,s.wk,'lb a week | open',s.before,'weeks before,',s.after,'after | holds',JSON.stringify(s.hold)));
 console.log('  weeks:',out.su.weeks.map(w=>w.d+' '+w.v+(w.neu?'*':'')).join(', '));
 console.log('  room:',Object.entries(room).map(([g,b])=>g+' '+b.map(x=>x.n+'('+x.days.join('/')+')').join(' ')).join(' | '));
 console.log('  every 14 days:',out.su.kinds.every14.join(', '),'| back to back in',add[0].bed+':',b2b.join(', '))}
