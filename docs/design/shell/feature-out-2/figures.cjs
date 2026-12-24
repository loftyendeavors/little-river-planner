// node figures.cjs: what each part still gives from July 8, 2027 on, in dollars, by the planner's own forecast (js/forecast.js) on his plan of December 21 (successions/round-11/core.json).
const D=__dirname+'/../../',R=__dirname+'/../../../../js/',E=require(R+'engine.js'),F=require(R+'forecast.js'),Lib=require(R+'library.js'),vm=require('vm');
const FC=vm.runInNewContext(require('fs').readFileSync(D+'forecast-crops/round-1/data.js','utf8')+';FC'),eng=E.create(require(D+'successions/round-11/core.json'),Lib),m=F.build(eng);
const cut=11237/3120/4; // he keeps 10% of the full size tomatoes, as the revenue of December 23 has it
const months=Array(12).fill(0),crops={};let towers=0;
for(const r of m.rows)for(const x of r.plantings){const g=x.r.g.name,p=x.price*(r.name=='Tomatoes (Indeterminate)'?cut:1);x.avail.forEach((q,i)=>{const d=x.lo+i;if(d<188||d>=365)return;if(/Production House|Cuke/.test(g)){months[new Date(2027,0,1+d).getMonth()]+=q*p;const c=crops[r.name]=crops[r.name]||[0,0];c[0]+=q;c[1]+=q*p}if(/Tower/.test(g))towers+=q*p})}
const left=r=>(r.k.slice(13).reduce((a,b)=>a+b,0)+r.k[12]*4/7)/r.k.reduce((a,b)=>a+b,0)*r.w; // week 12 begins July 5
const crates=FC.filter(r=>/Calla|Gladi|Lily|Lisian|Snapdr|Stock|Sunflower, single/.test(r.n)).reduce((s,r)=>s+left(r),0);
console.log({greenhouses:Math.round(months.reduce((a,b)=>a+b)),months:months.map(Math.round),crops,towers:Math.round(towers),crates:Math.round(crates)});
