// The figures in season.html, from the planner's own rules (js/farmcore.js, #1021) on the 2026 record.
// usage, from the repository root: node docs/design/proposals/826/season-figures.cjs
const R=require('path').join(__dirname,'../../../..'),fs=require('fs'),F=require(R+'/js/farmcore.js');
const csv=p=>{const [h,...l]=fs.readFileSync(R+'/docs/data/houses-climate-2026/'+p,'utf8').trim().split('\n').map(x=>x.replace('\r','').split(','));return l.map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const n=v=>v===''||v===undefined?null:+v,ex=new Map(csv('data/season_days_2026.csv').map(r=>[r.house+r.date,r]));
const rows=csv('results/houses_daily_inside_outside.csv').filter(r=>r.date>='2026-04-02'&&r.date<='2026-11-12').map(r=>{const x=ex.get(r.house+r.date);return{house:r.house.toLowerCase(),date:r.date,...Object.fromEntries(['night','rhnight','onight','ornight','max','omax','omean','ventday','h1h'].map(k=>[k,n(r[k])])),nightOpen:n(x.night_open),mj:n(x.sun_mj),spd:n(x.set_day),spn:n(x.set_night),h1d:n(x.h1_day),h1at:x.h1_day===''?null:Object.fromEntries([66,68,70,72,74].map(k=>[k,+x['h1_at_'+k]]))}});
const c=F.seasonChanges(rows,{tomato:['a'],guide:{day:[66,70],night:[62,65]}}),w=c.checks.find(x=>x.id==='wide').by;
const DAY=[null,74,72,70,68,66],W=[null,68,70,72,74],SH=[0,.3,.5],m=(o,how)=>F.seasonTotals(rows,{tomato:['a'],...o},how),O={};
for(const how of['low','mid','high'])O[how]={
 damp:{A:[0,1].map(dry=>[0,1].map(lit=>W.map(warm=>m({dry,lit,warm},how).a.damp))),B:[0,1].map(dry=>[0,1].map(stray=>m({dry,stray},how).b.damp))},
 hot:{A:SH.map(shade=>[m({shade},how).a.hot]),B:SH.map(shade=>[0,1].map(x=>m({shade,wide:x?w:null},how).b.hot)),Glass:SH.map(shade=>[m({shade},how).glass.hot])},
 gas:{A:DAY.map(day=>[0,1].map(dry=>[0,1].map(lit=>W.map(warm=>m({day,dry,lit,warm},how).a.gas)))),B:[0,1].map(dry=>[0,1].map(stray=>m({dry,stray},how).b.gas))}};
const L=c.settings.find(s=>s.id==='shade').lightLost,k=s=>s.id;
O.light={A:[0,L.a[.3],L.a[.5]],B:[0,L.b[.3],L.b[.5]],Glass:[0,L.glass[.3],L.glass[.5]]};O.warmup=[0,...Object.values(c.settings.find(s=>s.id==='warm').warmer)];O.checks=c.checks;
console.log(JSON.stringify(O));
