// node figures.cjs: asks the planner's own engine for every crop of its library on the example farm (frosts May 12 and October 4, beds 30 in by 50 ft), the first year, from February 2. Writes figures.js. Built from ../round-2/src/data.cjs.
global.window=global;const fs=require('fs'),p=require('path').resolve(__dirname,'../../../..')+'/js/';
const E=require(p+'engine.js'),IO=require(p+'planio.js'),L=require(p+'library.js'),FD=require(p+'farmdates.js');require(p+'succession.js');const RR=require(p+'rails.js');
const OWN={lettuce_head:{rowsPerBed:3},carrot:{rowsPerBed:4},tomato_cherry:{dtm:57},beet:{rowsPerBed:3}};
const Lib=JSON.parse(JSON.stringify(L));for(const c of Lib.crops)Object.assign(c,OWN[c.id]||{});
const core=IO.split(IO.blank(Lib,{farm:'Hollow Oak Farm',year:2027,dates:FD.fromFrosts(Lib,'05-12','10-04',2027)})).core,T=Lib.gardenTypes.field;
core.gardens.push({id:'g1',name:'Field 1',type:'field',active:true,order:0,dtmFactor:T.dtmFactor,frost:T.frost,frostOffset:T.frostOffset||0,curveMode:'crop',gapMode:'crop',open:'',close:'',notes:''});core.beds.push({id:'f1',gardenId:'g1',bed:'1',type:'IG',orient:'NS',w:2.5,l:50,px:null,note:'',active:true});
const e=E.create(core,Lib),day0=new Date(2027,1,2),doy=d=>d?Math.round((d-new Date(2027,0,1))/864e5):null;
const ask=id=>{const c=e.crop(id),b=e.plan.beds[0],min=E.addDays(day0,c.method==='TP'?(c.gh||0)*7:0);let day=e.firstFieldDate(c,b,2027);if(!day||day<min)day=min;const fit=RR.propose(e,{cropId:id},{bedId:'f1',date:day}),r=fit.r||e.calc(fit.p);
 return{id,ds:c.method==='DS'?1:0,wk:c.gh||0,dtm:c.dtm,hw:c.hw,season:c.harvestMode==='season'?1:0,inRow:c.inRow,tray:c.tray,spc:c.spc||1,f:doy(day),s:doy(r.sow),a:doy(r.first),z:doy(r.last),rows:r.rows,seeds:r.seeds,plants:r.plants,ok:fit.state}};
const out=L.crops.filter(c=>!/^(mg_|cover_)/.test(c.id)).map(c=>{try{return ask(c.id)}catch(x){return{id:c.id,err:String(x)}}});
fs.writeFileSync(__dirname+'/figures.js','// written by figures.cjs from the planner\'s engine\nconst ALL='+JSON.stringify(out).replace(/\},\{"id/g,'},\n{"id')+';\n');
const D=n=>n==null?'-':new Date(2027,0,1+n).toDateString().slice(4,10);for(const o of out)console.log(o.id,o.err||[D(o.s),D(o.f),D(o.a),D(o.z),o.seeds,o.spc,o.tray,o.ok].join(' '));
