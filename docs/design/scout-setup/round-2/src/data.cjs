// node data.cjs <the planner's folder>: asks the planner's own engine for the ten crops of the example farm (frosts May 12 and October 4, beds 30 in by 50 ft) and writes data.js.
global.window=global;const fs=require('fs'),p=require('path').resolve(process.argv[2]||'../../../../..')+'/js/';
const E=require(p+'engine.js'),IO=require(p+'planio.js'),L=require(p+'library.js'),FD=require(p+'farmdates.js');require(p+'succession.js');const RR=require(p+'rails.js');
// what the grower set himself: rows of lettuce and carrots, days of his cherry tomatoes
const OWN={lettuce_head:{rowsPerBed:3},carrot:{rowsPerBed:4},tomato_cherry:{dtm:57},beet:{rowsPerBed:3}};
const TEN=[['lettuce_head',2],['carrot',2],['kale',1],['tomato_cherry',1],['basil',1],['pepper',1],['cucumber',1],['bean_bush',1],['radish',1],['onion',1]];
const farm=own=>{const Lib=JSON.parse(JSON.stringify(L));if(own)for(const c of Lib.crops)Object.assign(c,OWN[c.id]||{});
 const core=IO.split(IO.blank(Lib,{farm:'Hollow Oak Farm',year:2027,dates:FD.fromFrosts(Lib,'05-12','10-04',2027)})).core,T=Lib.gardenTypes.field;
 core.gardens.push({id:'g1',name:'Field 1',type:'field',active:true,order:0,dtmFactor:T.dtmFactor,frost:T.frost,frostOffset:T.frostOffset||0,curveMode:'crop',gapMode:'crop',open:'',close:'',notes:''});core.beds.push({id:'f1',gardenId:'g1',bed:'1',type:'IG',orient:'NS',w:2.5,l:50,px:null,note:'',active:true});return E.create(core,Lib)};
const day0=new Date(2027,1,2),doy=d=>d?Math.round((d-new Date(2027,0,1))/864e5):null;
const ask=(e,id,at)=>{const c=e.crop(id),b=e.plan.beds[0],lead=c.method==='TP'?(c.gh||0)*7:0,min=E.addDays(day0,lead);let day=at||e.firstFieldDate(c,b,2027);if(!day||day<min)day=min;const fit=RR.propose(e,{cropId:id},{bedId:'f1',date:day}),r=fit.r||e.calc(fit.p);
 return{f:doy(day),s:doy(r.sow),a:doy(r.first),z:doy(r.last),rows:r.rows,seeds:r.seeds,plants:r.plants,ok:fit.state}};
const a=farm(0),b=farm(1),out=TEN.map(([id,n])=>{const c=a.crop(id);return{id,n,name:c.name,ds:c.method==='DS'?1:0,wk:c.gh||0,dtm:c.dtm,hw:c.hw,season:c.harvestMode==='season'?1:0,inRow:c.inRow,price:c.price,yield:c.yield,unit:c.baseUnit,per:c.yBasis,own:OWN[id]||null,lib:ask(a,id),now:ask(b,id)}});
const again=['carrot','bean_bush','radish','lettuce_head','kale'].map(id=>[id,ask(b,id,new Date(2027,5,24))]);
fs.writeFileSync('data.js','// written by data.cjs from the planner\'s engine\nconst TEN='+JSON.stringify(out,null,0).replace(/\},\{"id/g,'},\n{"id')+';\nconst AGAIN='+JSON.stringify(again)+';\nconst BEETD='+JSON.stringify(ask(b,'beet'))+';\nconst LIB='+JSON.stringify(L.crops.filter(c=>!/^(mg_|cover_)/.test(c.id)).map(c=>[c.id,c.name]))+';\n');
const D=n=>new Date(2027,0,1+n).toDateString().slice(4,10);for(const o of out)for(const k of['lib','now'])console.log(o.id,k,'sow',D(o[k].s),'field',D(o[k].f),'pick',D(o[k].a),D(o[k].z),'rows',o[k].rows,'seeds',o[k].seeds,o[k].plants,o[k].ok,'dtm',o.dtm,o.hw);console.log(again.map(([i,r])=>i+' '+D(r.f)+' '+D(r.a)+' '+D(r.z)+' '+r.ok).join('\n'));

const r2=ask(b,'radish',new Date(2027,4,3));console.log('radish twice',D(r2.a),D(r2.z));
