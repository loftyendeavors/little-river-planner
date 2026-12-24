// Asks round 11's solver for the bean sowings that are drawn, and writes sow.js. node sow.cjs <folder of round 11>
const p=require('path').resolve(process.argv[2]),E=require(p+'/engine11.js'),F=E.mkFarm(require(p+'/crops.json')),C=E.cropOf(F,'bean_bush');
const L=[['Front Field North 4','b7',134],['Front Field North 10','b12',155],['Front Field North 11','b13',176],['Front Field South 6','b23',197],['Front Field South 10','b27',218]].map(([bed,id,day],i)=>{const s={id:'s'+i,c:C.id,bed,v:C.v0,day},r=E.rec(C,s),room=E.opens(F.at[bed],q=>q.c==C.id).some(g=>r.a>=g.a&&r.z<=g.z);if(!room||r.frost)throw bed;return{bed,id,a:r.a,h:r.h,e:r.e,z:r.z,lb:+r.u.toFixed(1),s}});
const fs=require('fs'),ID={};eval(fs.readFileSync(__dirname+'/look/farm.js','utf8').match(/const GARD=.*|const BED=.*/g).join('\n').replace(/const /g,'var '));BED.forEach(b=>ID[GARD[b.g]+' '+b.n]=b.id);
const wk=n=>E.give(C,L.slice(0,n).map(x=>x.s)).map((w,i)=>[E.dS(E.WK(i)),+w.toFixed(1)]).filter(w=>w[1]>0);
for(const n of [1,4,5])console.log(n,JSON.stringify(wk(n)));
const moved=L.slice(0,3).concat([{...L[4],s:{...L[4].s,day:197}}]);console.log('moved to South 10',JSON.stringify(E.give(C,moved.map(x=>x.s)).filter(w=>w>0).map(w=>+w.toFixed(1))));
require('fs').writeFileSync(__dirname+'/sow.js','const SOW='+JSON.stringify(L.map(({s,...x})=>x))+';\n// the day each bed is clear for the rest of the year, from the same file\nconst CLEAR='+JSON.stringify(F.beds.filter(b=>/^Front Field (N|S)/.test(b.k)).map(b=>[ID[b.k],E.opens(b).pop()]).filter(x=>x[0]&&x[1]&&!x[1].next).map(x=>[x[0],x[1].a]))+';\n');
