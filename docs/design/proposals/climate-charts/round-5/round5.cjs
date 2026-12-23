/* Round 5's sums: what each step does, hour by hour, from House A's 2026 record. Writes data.json's "r5". Run from this folder: node round5.cjs
   The log keeps standard time, so an hour is added. Outside air by the hour on the two 2026 days is a stand-in (data.py draws it from the daily figures). */
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'../../../..'),R=p=>path.join(root,p);
const DW=require(R('js/diseaseweather.js')),d=JSON.parse(fs.readFileSync(__dirname+'/data.json'));
const src=fs.readFileSync(R('docs/data/houses-climate-2026/results/damp_night_count.cjs'),'utf8');
const sun=eval('(()=>{const LAT=41.63,LON=-70.39;'+src.slice(src.indexOf('function sun'),src.indexOf('const next'))+'return sun})()');
const es=f=>{const c=(f-32)/1.8;return 6.112*Math.exp(17.62*c/(243.12+c))},dew=(f,rh)=>{const g=Math.log(rh/100*es(f)/6.112);return 243.12*g/(17.62-g)*1.8+32};
const L=new Map();for(const l of fs.readFileSync(R('docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'),'utf8').trim().split('\n').slice(1)){const [h,utc,,,t,rh]=l.split(',');if(h==='A'&&t!==''&&rh!=='')L.set(Date.parse(utc.replace('Z',':00Z'))+36e5,[+t,+rh])}
const E=s=>Date.parse(s+':00-04:00'),HR=36e5,at=(p,x)=>{for(let i=1;i<p.length;i++)if(p[i][0]>=x){const a=p[i-1],b=p[i];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}return p[p.length-1][1]};
const r1=x=>Math.round(x*10)/10;
/* ── the damp night: four ways it can go ── */
const now=E('2026-08-21T21:10'),od=d.damp.wx.map(w=>[w[0],w[2]]);const out={};
/* vents: the air inside takes on the outside dew point; heat: 72 °F. Each takes an hour to get there. Never damper than it was. */
function way(vent,heat){return h=>{const v=L.get(E('2026-08-21T21:00')+h*HR),k=Math.min(1,Math.max(0,h));if(!v)return null;let [t,rh]=v,dp=dew(t,rh);const T=heat&&h<=12?t+(Math.max(t,72)-t)*k:t;if(vent)dp=dp+(Math.min(dp,at(od,h))-dp)*k;return[T,Math.min(rh,100*es(dp)/es(T))]}}
const W={none:way(0,0),vent:way(1,0),heat:way(0,1),both:way(1,1)};out.damp={};
for(const [k,f] of Object.entries(W)){const pts=[];for(let h=-24;h<=14;h++){const v=h<=0?L.get(E('2026-08-21T21:00')+h*HR):f(h);pts.push([h,r1(v[0]),r1(v[1])])}
 const rd=[];for(let h=-30;h<=20;h++){const v=h<=0?L.get(E('2026-08-21T21:00')+h*HR):f(h);if(v)rd.push({ms:E('2026-08-21T21:00')+h*HR,tempF:v[0],rh:v[1]})}
 const n=DW.judgeNight({date:'2026-08-21',readings:rd,crops:['tomato'],house:{id:'A',name:'House A'},...sun('2026-08-21'),method:'wet_hours'});
 out.damp[k]={pts,eff:n.counts.effectiveWetHours,lvl:(n.risks.find(x=>x.id==='tomato-gray-mold')||{}).level,st:n.hours.map(h=>[h.hour??h.localHour,h.state||h.wet||h.status]),ev:n.counts}}
/* ── leaf mold: damp hours a day, two-week average, and the week ahead ── */
const damp=v=>v&&Math.round(v[1])>=85&&v[0]>=50&&v[0]<=90,base=E('2026-08-21T21:00'),blk=b=>{let n=0;for(let i=0;i<24;i++)if(damp(L.get(base-(24*b+i)*HR)))n++;return n},past=[...Array(14)].map((_,i)=>blk(13-i));
let wkAll=0,wkDay=0;for(let i=0;i<168;i++){const v=L.get(base-i*HR);if(damp(v)){wkAll++;const H=new Date(base-i*HR-4*HR).getUTCHours();if(H>=9&&H<21)wkDay++}}
const each=wkAll/7,day=wkDay/7,run=nights=>{const o=[];for(let n=1;n<=7;n++){let s=past.slice(n).reduce((a,b)=>a+b,0);for(let k=1;k<=n;k++)s+=k<=nights?day:each;o.push(Math.round(s/14*100)/100)}return o};
out.leaf={each:r1(each),day:r1(day),as:run(0),one:run(1),seven:run(7),back:d.risk.damp.a.back,hour:d.risk.damp.a.hour};
/* ── gas: round 4's sums (2,700 sq ft of skin at 0.6, 82% efficient, $1.977 a therm, 9 pm to 9 am, 4 °F) ── */
const gas=(a,b)=>[a,b].map(u=>r1((1620+247.1*u)*4/.82*12/1e5*1.977));out.gas={vented:gas(2,10),shut:gas(.5,1)};
/* ── the hot day ── */
const oc=[...d.hot.out,...d.hot.wx.filter(w=>w[0]>0).map(w=>[w[0],w[1]])],H0=E('2026-07-03T14:00');out.hot={days:[]};
const day0=[];for(let h=-14;h<=9;h++)day0.push([h+14,L.get(H0+h*HR)[0],L.get(H0+h*HR)[1],r1(at(oc,h))]);out.hot.today=day0;
const tom=[];for(let h=10;h<=33;h++)tom.push([h-10,L.get(H0+h*HR)[0],L.get(H0+h*HR)[1],r1(at(oc,h))]);out.hot.tomorrow=tom;
for(let q=-9;q<=1;q++){const o=[];for(let h=0;h<24;h++){const v=L.get(E('2026-07-03T00:00')+(q*24+h)*HR);if(v&&v[0]>85)o.push(h)}out.hot.days.push([new Date(E('2026-07-03T12:00')+q*24*HR).toISOString().slice(0,10),o])}
out.hot.tomDoors=tom.filter(p=>Math.min(p[1],Math.max(p[3],0))>85).map(p=>p[0]);
d.r5=out;fs.writeFileSync(__dirname+'/data.json',JSON.stringify(d));
for(const k in out.damp)console.log(k,out.damp[k].eff,out.damp[k].lvl,out.damp[k].st.map(s=>s.join('')).join(' '),out.damp[k].pts.filter(p=>p[0]>=0).map(p=>p[2]).join(' '));
console.log(JSON.stringify(out.leaf),JSON.stringify(out.gas),JSON.stringify(out.hot));
/* hours over 85 °F by calendar day, both houses; and the two houses today and yesterday */
{const d=JSON.parse(fs.readFileSync(__dirname+'/data.json')),LB=new Map();for(const l of fs.readFileSync(R('docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'),'utf8').trim().split('\n').slice(1)){const [h,utc,,,t]=l.split(',');if(h==='B'&&t!=='')LB.set(Date.parse(utc.replace('Z',':00Z'))+36e5,+t)}
const cnt=(M,q)=>{let n=0;for(let h=0;h<24;h++){const v=M.get(E('2026-07-03T00:00')+(q*24+h)*HR);if((Array.isArray(v)?v[0]:v)>85)n++}return n};
d.r5.hot.count=[...Array(14)].map((_,i)=>{const q=i-13;return[new Date(E('2026-07-03T12:00')+q*24*HR).toISOString().slice(0,10),cnt(L,q),cnt(LB,q)]});
/* tonight's gas by heat lost through the skin: low if it holds the 40 °F forecast, high if it holds 44 °F as it did last night */
const a=d.live.houses.a,ot=d.live.wx.map(w=>[w[0],w[1]]);let lo=0,hi=0;for(let h=1;h<=14;h++){const o=at(ot,h);lo+=Math.max(0,Math.max(40,at(a.fc,h))-o);hi+=Math.max(0,44-o)}
let last=0;for(const p of a.pts.filter(p=>p[0]>-23&&p[0]<-8.5))last+=Math.max(0,p[1]-at(d.live.out,p[0]));const usd=x=>r1(x*(1620+247)/.82/1e5*1.977);d.r5.live={gas:[usd(lo),usd(hi)],last:usd(last),service:d.live.nights.slice(1).map(n=>[n[0],r1(n[1]*1.5*1.977),r1(n[2]*1.5*1.977),n[4]])};
fs.writeFileSync(__dirname+'/data.json',JSON.stringify(d));console.log(JSON.stringify(d.r5.hot.count),JSON.stringify(d.r5.live))}
