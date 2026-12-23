/* The log keeps standard time, so an hour is added until November 1, as in damp-data.py. */
/* Round 4's findings from House A's 2026 record, by js/diseaseweather.js as it stands. Writes data.json's "r4". Run from this folder: node insights.cjs */
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'../../../../..'),R=p=>path.join(root,p);
const DW=require(R('js/diseaseweather.js')),src=fs.readFileSync(R('docs/data/houses-climate-2026/results/damp_night_count.cjs'),'utf8');
const sun=eval('(()=>{const LAT=41.63,LON=-70.39;'+src.slice(src.indexOf('function sun'),src.indexOf('const next'))+'return sun})()');
const next=d=>new Date(Date.parse(d+'T12:00Z')+864e5).toISOString().slice(0,10);
const by=new Map();for(const l of fs.readFileSync(R('docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'),'utf8').trim().split('\n').slice(1)){const [h,utc,date,,t,rh]=l.split(',');if(h!=='A')continue;if(!by.has(date))by.set(date,[]);by.get(date).push({ms:Date.parse(utc.replace('Z',':00Z'))+(date<'2026-11-01'?36e5:0),tempF:t===''?null:+t,rh:rh===''?null:+rh})}
const N=[];let prior;for(let d='2026-04-01';d<='2026-11-12';d=next(d)){const w=DW.judgeNight({date:d,readings:[...(by.get(d)||[]),...(by.get(next(d))||[])],crops:['tomato'],house:{id:'A',name:'House A'},...sun(d),method:'wet_hours',prior});prior=w.nextPrior;const g=(w.risks||[]).find(x=>x.id==='tomato-gray-mold');N.push({d,ok:w.dataQuality.observedHours/w.dataQuality.expectedHours>=.5,eff:w.counts?.effectiveWetHours??null,g:g?.level,hrs:w.hours})}
const i=N.findIndex(n=>n.d==='2026-08-21'),two=N.slice(i-14,i);
if(process.argv[2])console.log(JSON.stringify(N[i].hrs[2]));
const seg=n=>n.hrs.map(h=>[h.hour??h.localHour,h.state||h.wet||h.status]);
const mon={};N.filter(n=>n.ok).forEach(n=>{const m=n.d.slice(5,7);mon[m]=mon[m]||[0,0];mon[m][0]++;if(n.g==='bad')mon[m][1]++});
const out={wet:two.map(n=>[n.d,n.eff,n.g]),tonight:[N[i].eff,N[i].g],rows:N.slice(i-5,i+1).map(n=>[n.d,seg(n)]),months:mon};
let run=0;for(let k=i-1;k>=0&&N[k].g==='bad';k--)run++;out.run=run;
const d=JSON.parse(fs.readFileSync(__dirname+'/../data.json'));d.r4=out;fs.writeFileSync(__dirname+'/../data.json',JSON.stringify(d));console.log(JSON.stringify(out,null,0));
