// node app/rule.cjs: his farm placed by the rule for new farms (src/place.js), into /tmp/lay.json; then python3 app/build.py --rule writes /tmp/map-rule.html
const fs=require('fs'),place=require(__dirname+'/../src/place.js');const F=new Function(fs.readFileSync(__dirname+'/../src/farm.js','utf8').replace(/\bconst /g,'var ')+';return{BED,GARD}')(),PF=20/56.5;
const G={};F.BED.forEach(b=>{const g=b.g==18?17:b.g;(G[g]=G[g]||[]).push({x:b.x*PF,y:b.y*PF,len:b.fl||12,turned:!!b.e})});G[19]=[{x:948*PF,y:671*PF,len:24,wid:9,turned:true}];
const t=process.hrtime.bigint(),r=place(Object.entries(G).map(([id,beds])=>({id,beds,several:id==5,p:id==17?5.6:0,size:id==17?[38.2,98.2]:id==19?[145,53]:null})));console.log(Number(process.hrtime.bigint()-t)/1e6,'ms',r.W,r.H,(r.W/r.H).toFixed(2));
fs.writeFileSync('/tmp/lay.json',JSON.stringify(r));console.log(Object.entries(r.LAY).map(([k,v])=>F.GARD[k]+' '+v.at.join(',')).join(' | '));
