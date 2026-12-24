// node data.cjs: takes six crops out of round 11's solver file, with every bed and what the plan of December 21 has in it, and writes farm.js. Nothing is worked out here.
const fs=require('fs'),D=require('../round-11/crops.json'),K=['bean_bush','lettuce_head','carrot','radish','fennel','pea'],o={beds:D.beds,crops:{}};
for(const id in D.crops){const{t,...q}=D.crops[id];o.crops[id]=K.includes(id)?{...q,t}:{n:q.n,f:q.f}}
fs.writeFileSync(__dirname+'/farm.js','const FARM='+JSON.stringify(o)+';\n');console.log(fs.statSync(__dirname+'/farm.js').size>>10,'KB');
