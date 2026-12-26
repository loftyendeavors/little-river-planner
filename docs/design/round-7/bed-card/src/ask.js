// The planner's own engine, asked while he works: which beds take a crop on the day he looks at, what a crop does in another bed, what still fits in ground that came open. One plan (core.json) stands behind the beds and the answers.
const PLAN=(()=>{const E=LRFEngine;let eng,n=0,memo=new Map();const ORIG=new Map(CORE.plantings.map(p=>[p.id,p])),fresh=()=>{eng=E.create(CORE,LRFLibrary);n++;memo.clear()};fresh();
 const field=id=>fieldOf(BY[id].g),SOIL=BED.filter(b=>b.g<16&&CB[b.id]);
 // what the frost or the season takes from a picking, in a few words
 const caution=(x,r)=>{let t='';try{t=(eng.warnings(x,r)||[]).map(w=>w.t||'').join(' ')}catch(e){}let m=t.match(/(\d+) of (\d+) days are picked/);return m?`frost ends it after ${m[1]} of ${m[2]} picking days`:/summer gap/.test(t)?'may bolt in the heat':(m=t.match(/Only (\d+) harvest days remain of a (\d+)/))?`${m[1]} of ${m[2]} picking days left`:''};
 const fits=(c,D)=>{const k=c+D;let F=memo.get(k);if(F)return F;const V=CROPV[c],x={id:'_new',cropId:V[0],varietyId:V[1]};F=SOIL.filter(b=>isOpen(b.id,D)).map(b=>{const f=fitIn(eng,E,CB[b.id],x,D,field(b.id));return f&&{id:b.id,h:f.h,e:f.e,s:f.s,w:caution({...x,bedId:CB[b.id],date:isoOf(D)},f.r)}}).filter(Boolean);memo.set(k,F);return F};
 // no bed takes it today: the first day one does
 const firstDay=(c,D)=>{for(let d=D+1;d<=330;d+=3)if(fits(c,d).length)return d;return null};
 const add=(c,id,D)=>{const V=CROPV[c],p={id:'new'+n+'-'+id,bedId:CB[id],cropId:V[0],varietyId:V[1],date:isoOf(D)};if(!V[1])delete p.varietyId;CORE.plantings.push(p);ORIG.set(p.id,p);fresh();return p.id},drop=id=>{const i=CORE.plantings.findIndex(p=>p.id==id);if(i>=0)CORE.plantings.splice(i,1);fresh()};
 // the same crop in another bed on the same day: a house gives other dates than a field
 const inBed=(p,to)=>{const o=ORIG.get(p.id);if(!o||!CB[to])return null;const f=fitIn(eng,E,CB[to],o,p.a,field(to));return f&&{h:f.h,e:f.e}},put=(p,id)=>{const o=ORIG.get(p.id);if(o)o.bedId=CB[id];fresh()};
 // ground that came open here: how many of his crops could still go in
 const rooms=()=>{const N={};SOIL.forEach(b=>openOf(b.id).forEach(o=>{const k=b.id+':'+o[0]+':'+o[1];if(ROOMS[k]!=null)return;let c=0;for(const q in CROPV){for(let d=Math.max(o[0],46);d<=Math.min(o[1]-14,field(b.id)?290:330);d+=5)if(fitIn(eng,E,CB[b.id],{id:'_new',cropId:CROPV[q][0],varietyId:CROPV[q][1]},d,field(b.id))){c++;break}if(c>=4)break}ROOMS[k]=N[k]=c}));return N};
 return{fresh,fits,firstDay,add,drop,inBed,put,rooms,get eng(){return eng}}})();
// today, as a day of the plan's year (before January 1 it is a day of December), and the day the Map opens on: today while things grow, the fullest day of the plan in the off months
const TODAY=Math.max(-31,Math.min(364,Math.floor((Date.now()-new Date(2027,0,1))/864e5))),PEAK=peakOf(),GROWING=TODAY>=Y0&&TODAY<=FROST1,OPENS=GROWING?TODAY:PEAK;
