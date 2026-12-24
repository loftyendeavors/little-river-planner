/* Round 6's sums. Round 5's, with the real outside air by the hour (hya-hourly-drawn-days.csv, Hyannis airport) in place of the stand-in,
   damp counted from a true 85%, and House B on the night of May 24, 2026. Writes data.json's "r6". Run from this folder: node round6.cjs
   The house log keeps standard time, so an hour is added. An airport report made at 8:56 is read as 9 o'clock. */
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'../../../..'),R=p=>path.join(root,p),HR=36e5;
const DW=require(R('js/diseaseweather.js')),d=JSON.parse(fs.readFileSync(__dirname+'/data.json'));
const src=fs.readFileSync(R('docs/data/houses-climate-2026/results/damp_night_count.cjs'),'utf8');
const sun=eval('(()=>{const LAT=41.63,LON=-70.39;'+src.slice(src.indexOf('function sun'),src.indexOf('const next'))+'return sun})()');
const es=f=>{const c=(f-32)/1.8;return 6.112*Math.exp(17.62*c/(243.12+c))},dew=(f,rh)=>{const g=Math.log(rh/100*es(f)/6.112);return 243.12*g/(17.62-g)*1.8+32},rhOf=(t,dp)=>Math.min(100,100*es(dp)/es(t));
const L={A:new Map(),B:new Map()};for(const l of fs.readFileSync(R('docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'),'utf8').trim().split('\n').slice(1)){const [h,utc,,,t,rh]=l.split(',');if(t!==''&&rh!=='')L[h].set(Date.parse(utc.replace('Z',':00Z'))+HR,[+t,+rh])}
const E=s=>Date.parse(s+':00-04:00'),r1=x=>Math.round(x*10)/10,W=new Map();
for(const l of fs.readFileSync(__dirname+'/hya-hourly-drawn-days.csv','utf8').trim().split('\n').slice(1)){const c=l.split(',');W.set(E(c[0].slice(0,13)+':00')+HR,{t:+c[1],dp:+c[2],dir:+c[3]||0,mph:+c[4],gust:+c[5]||0,sky:c[6]===''?null:+c[6],wx:c[7]})}
const next=x=>new Date(Date.parse(x+'T12:00Z')+864e5).toISOString().slice(0,10),out={};
/* a damp night, four ways. Vents: the air inside takes on the outside dew point. Heat: to T. Each takes an hour. Never damper than it was.
   Vents with no heat also cool the house: half way to the outside air, an assumption (it matters in May, not in August). */
function night(h,date,T){const b0=E(date+'T21:00'),at=q=>L[h].get(b0+q*HR),o=q=>W.get(b0+q*HR);
 const way=(vent,heat)=>q=>{const v=at(q);if(!v||q<=0)return v;const k=Math.min(1,q);let [t,rh]=v,dp=dew(t,rh);const on=q<=12;let t2=t;if(heat&&on)t2=t+(Math.max(t,T)-t)*k;else if(vent&&on&&o(q))t2=t+Math.min(0,(o(q).t-t)/2)*k;if(vent&&o(q))dp=dp+(Math.min(dp,o(q).dp)-dp)*k;return[t2,rhOf(t2,dp)]};
 const G={};for(const [k,v,e] of [['none',0,0],['vent',1,0],['heat',0,1],['both',1,1]]){const f=way(v,e),rd=[];for(let q=-30;q<=20;q++){const x=f(q);if(x)rd.push({ms:b0+q*HR,tempF:x[0],rh:Math.min(98.9,x[1])})}
  const n=DW.judgeNight({date,readings:rd,crops:['tomato','cucumber'],house:{id:h,name:'House '+h},...sun(date),method:'wet_hours'});const pts=[];for(let q=-24;q<=16;q++){const x=f(q);pts.push([q,r1(x[0]),r1(x[1])])}
  G[k]={pts,eff:n.counts.effectiveWetHours,run:n.counts.maxContinuousWetHours,lag:n.counts.evapLagHours,st:n.hours.map(x=>[x.hour,x.state||x.wet||x.status])}}
 G.dpIn=[];G.dpOut=[];for(let q=1;q<=11;q++){const v=at(q),i=dew(...v);G.dpIn.push(r1(i));G.dpOut.push(r1(Math.min(i,o(q).dp)))}const four=at(7),of=o(7);G.four={shut:r1(dew(...four)),vent:r1(Math.min(dew(...four),of.dp)),t:four[0],out:of.t};return G}
out.a=night('A','2026-08-21',72);out.b=night('B','2026-05-24',65);
/* leaf mold: damp hours a day (85% or more, 50 to 90 °F), two-week average, a month back and a week ahead */
{const base=E('2026-08-21T21:00'),dm=v=>v&&v[1]>=85&&v[0]>=50&&v[0]<=90,blk=b=>{let n=0;for(let i=0;i<24;i++)if(dm(L.A.get(base-(24*b+i)*HR)))n++;return n},all=[...Array(43)].map((_,i)=>blk(42-i)),avg=i=>all.slice(i-13,i+1).reduce((a,b)=>a+b,0)/14;
 const past=all.slice(-14);let wk=0,dy=0;const hour=Array(24).fill(0);for(let i=0;i<336;i++){const v=L.A.get(base-i*HR),H=new Date(base-i*HR-4*HR).getUTCHours();if(dm(v)){hour[H]++;if(i<168){wk++;if(H>=9&&H<21)dy++}}}
 const each=wk/7,day=dy/7,run=n0=>[1,2,3,4,5,6,7].map(n=>{let s=past.slice(n).reduce((a,b)=>a+b,0);for(let k=1;k<=n;k++)s+=k<=n0?day:each;return Math.round(s/14*100)/100});
 out.leaf={now:Math.round(avg(42)*100)/100,back:[...Array(29)].map((_,i)=>Math.round(avg(14+i)*100)/100),as:run(0),one:run(1),seven:run(7),hour,each:r1(each),day:r1(day),soFar:past[13]}}
/* wet-leaf hours a night, from the replay, up to the night before */
{const rows=fs.readFileSync(R('docs/data/pests-and-diseases/replay/replay_2026.csv'),'utf8').trim().split('\n').slice(1).map(l=>l.split(','));
 const N=(h,a,b)=>rows.filter(r=>r[0]===h&&r[1]>=a&&r[1]<=b&&r[8]==='1').map(r=>[r[1],+r[3],r[7]]);
 out.a.nights=N('A','2026-08-08','2026-08-20');out.b.nights=N('B','2026-04-01','2026-05-23');
 out.a.months=['04','05','06','07','08'].map(m=>{const q=N('A','2026-'+m+'-01',m==='08'?'2026-08-20':'2026-'+m+'-31');return[m,q.length,q.filter(x=>x[1]>=8).length,q.filter(x=>x[1]>=5).length]})}
/* which hours the leaves were wet, the last 14 nights */
for(const [k,h,date] of [['a','A','2026-08-21'],['b','B','2026-05-24']]){const G=[];let x=new Date(Date.parse(date+'T12:00Z')-13*864e5).toISOString().slice(0,10);for(let i=0;i<14;i++,x=next(x)){if(x===date)break;const rd=[];for(const [ms,[t,rh]] of L[h])if(ms>=E(x+'T12:00')&&ms<=E(next(x)+'T14:00'))rd.push({ms,tempF:t,rh:Math.min(98.9,rh)});const n=DW.judgeNight({date:x,readings:rd,crops:['tomato','cucumber'],house:{id:h,name:h},...sun(x),method:'wet_hours'});G.push([x,n.hours.map(q=>[q.hour,(q.state||q.wet||q.status)[0]])])}out[k].grid=G}
/* gas: heat lost through the skin (2,700 sq ft at 0.6), and air let out, 82% efficient, $1.977 a therm, 9 pm to 9 am */
{const usd=b=>r1(b*12/.82/1e5*1.977);out.a.gas={shut:[.5,1].map(u=>usd((1620+247.1*u)*4)),vented:[2,10].map(u=>usd((1620+247.1*u)*4))};
 const T=65,h0=62;let o=0;for(let q=1;q<=12;q++)o+=W.get(E('2026-05-24T21:00')+q*HR).t/12;out.b.gas={shut:[.5,1].map(u=>usd((1620+247.1*u)*(T-h0))),vented:[2,10].map(u=>usd(1620*(T-h0)+247.1*(u*(T-o)-.75*(h0-o))))}}
out.a.hb={T0:68,O:68};{let o=0;for(let q=1;q<=12;q++)o+=W.get(E('2026-05-24T21:00')+q*HR).t/12;out.b.hb={T0:62,O:r1(o)}}
/* the hot day, against the real air */
{const D0=E('2026-07-03T00:00'),row=q=>{const v=L.A.get(D0+q*HR),o=W.get(D0+q*HR);return[q,v[0],v[1],o?o.t:null,o?o.dp:null]};out.hot={today:[...Array(24)].map((_,q)=>row(q)),tomorrow:[...Array(24)].map((_,q)=>{const x=row(24+q);x[0]=q;return x}),days:d.r5.hot.days,count:d.r5.hot.count};out.hot.today[0][3]??=76;out.hot.today[0][4]??=70;
 out.hot.tomDoors=out.hot.tomorrow.filter(p=>Math.min(p[1],p[3])>85).map(p=>p[0])}
/* how much heat is enough: for each setting, vents shut and cracked, the dampest hour from 11 pm to 8 am, the wet-leaf hours and the gas */
{const usd=b=>r1(b*12/.82/1e5*1.977);for(const [k,h,date,T0] of [['a','A','2026-08-21',68],['b','B','2026-05-24',62]]){const O=out[k].hb.O;out[k].need=[...Array(11)].map((_,i)=>{const T=T0+i,g=night(h,date,T),w=x=>{const v=g[x].pts.filter(p=>p[0]>=2&&p[0]<=11).map(p=>p[2]);return[Math.max(...v),g[x].eff,g[x].pts.filter(p=>p[0]>=1&&p[0]<=12&&p[2]>=85).length]};
 const shut=[.5,1].map(u=>usd((1620+247.1*u)*(T-T0))),vented=k==='a'?[2,10].map(u=>usd((1620+247.1*u)*(T-T0))):[2,10].map(u=>usd(1620*(T-T0)+247.1*(u*(T-O)-.75*(T0-O))));return{T,shut:w('heat'),vent:w('both'),gshut:shut,gvent:vented}});for(const x of ['none','vent','heat','both'])out[k][x].damp=out[k][x].pts.filter(p=>p[0]>=1&&p[0]<=12&&p[2]>=85).length}}
/* Septoria and early blight in House A: TOM-CAST points added up since April 1, nights only */
{const P=require(R('docs/data/pests-and-diseases/replay/speed_and_spots_2026.cjs')),N=require(R('docs/data/pests-and-diseases/replay/replay_2026.cjs')).nightTemps('A');let s=0;const S=[];for(const n of N){if(n.d>'2026-08-20')break;const p=n.wet==null?0:P.points(n.wet,n.f);s+=p;S.push([n.d,s])}
 out.a.tom={at:S,line:S.find(x=>x[1]>=15)[0],add:Object.fromEntries(['none','vent','heat','both'].map(w=>[w,P.points(out.a[w].eff,w==='none'||w==='vent'?68:72)]))}}
/* the weather boxes: every hour of the three days shown */
/* how long damp, counted back from now */
for(const [k,h,date] of [['a','A','2026-08-21'],['b','B','2026-05-24']]){let n=0,last=null;for(let q=0;q<24;q++){const v=L[h].get(E(date+'T21:00')-q*HR);if(v&&v[1]>=85)n++;else if(last==null)last=q}out[k].soFar=n;out[k].since=last==null?null:(21-last+1+48)%24}
out.strip={};for(const [k,s] of [['damp','2026-08-21'],['may','2026-05-24'],['hot','2026-07-03']]){let x=s;out.strip[k]=[];for(let i=0;i<3;i++,x=next(x)){const a=[];for(let h=0;h<24;h++){const w=W.get(E(x+'T00:00')+h*HR);a.push(w?[w.t,w.mph,w.gust,w.sky,/RA/.test(w.wx)?1:0,/FG/.test(w.wx)?1:0,w.dir]:null)}out.strip[k].push(a)}}
d.r6=out;fs.writeFileSync(__dirname+'/data.json',JSON.stringify(d));
for(const k of ['a','b']){console.log('\nHouse',k,JSON.stringify(out[k].four),JSON.stringify(out[k].gas));for(const w of ['none','vent','heat','both']){const q=out[k][w];console.log(w,'eff',q.eff,'unbroken',q.run,q.st.map(s=>s[0]+s[1][0]).join(' '),'| rh',q.pts.filter(p=>p[0]>=0).map(p=>p[2]).join(' '))}console.log('temp',out[k].both.pts.filter(p=>p[0]>=0).map(p=>p[1]).join(' '));console.log('nights',out[k].nights.map(n=>n[0].slice(5)+':'+n[1]).join(' '))}
for(const k of ['a','b']){for(const q of out[k].need)console.log(k,JSON.stringify(q));for(const w of ['none','vent','heat','both'])console.log(k,w,'damp hours from 10 pm to 9 am',out[k][w].damp)}console.log('Septoria',out.a.tom.line,out.a.tom.at.at(-1),JSON.stringify(out.a.tom.add));console.log(JSON.stringify(out.leaf));console.log(JSON.stringify(out.a.months));console.log('today',out.hot.today.map(p=>p[0]+':'+p[1]+'/'+p[3]).join(' '));console.log('tomorrow',out.hot.tomorrow.map(p=>p[0]+':'+p[1]+'/'+p[3]).join(' '),out.hot.tomDoors.join(','));
