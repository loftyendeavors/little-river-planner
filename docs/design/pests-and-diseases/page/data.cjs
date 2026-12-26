/* Figures for the drawing, from the repository's own records. Run from the root: node docs/design/pests-and-diseases/page/data.cjs */
'use strict';
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'../../../..'),D=path.join(root,'docs/data/pests-and-diseases');
const R=require(path.join(D,'replay/replay_2026.cjs')),S=require(path.join(D,'replay/speed_and_spots_2026.cjs'));
function csv(f){const t=fs.readFileSync(path.join(D,f),'utf8').trim(),o=[];let r=[''],q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){r[r.length-1]+='"';i++}else q=false}else r[r.length-1]+=c}else if(c==='"')q=true;else if(c===',')r.push('');else if(c==='\n'){o.push(r);r=['']}else if(c!=='\r')r[r.length-1]+=c}o.push(r);const h=o.shift();return o.map(x=>Object.fromEntries(h.map((k,i)=>[k,x[i]])))}
const MO={Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12},md=s=>{const[a,b]=s.split(' ');return String(MO[a]).padStart(2,'0')+String(b).padStart(2,'0')};
const crops=csv('crops_in_plan_2026-12-22.csv').map(c=>{const[a,b]=c.first_in_last_out_2027.split(' to ');return{crop:c.crop,n:+c.plantings,a:md(a),b:md(b),t:c.threats_main_first.split(' ')}});
const threats=csv('threats.csv').map(t=>({id:t.threat,n:t.name,crops:t.crops_in_the_plan,places:t.places,mark:t.mark,when:t.when_on_the_farm,about:t.is_it_about,wx:t.weather_rule,def:t.what_makes_it_worse_or_better,look:t.look_for_and_where,next:t.after_that,miss:t.what_is_missing,trust:t.trust,span:crops.filter(c=>c.t.includes(t.threat)).map(c=>[c.a,c.b])}));
const N={A:R.nights('A',0),B:R.nights('B',0)},avg={A:R.average(R.damp('A',0),14)};
let sum=0;const pts=N.A.map(n=>{const p=n.wet==null?0:S.points(n.wet,n.f);sum+=p;return p});
const nights=N.A.map((n,i)=>[n.d.slice(5).replace('-',''),n.wet,avg.A.get(n.d)==null?null:Math.round(avg.A.get(n.d)*100)/100,pts.slice(Math.max(0,i-6),i+1).reduce((a,b)=>a+b,0),N.B[i].wet,N.B[i].downy==='suits'?1:0]);
const five=R.fiveNights(N.A).map(d=>d.slice(5).replace('-',''));let run=0,rem=0;for(const n of N.A){run=n.h85>=8?run+1:0;if(run>5&&(run-5)%7===0)rem++}
const gray=R.starts(N.A.map(n=>[n.d,n.ok&&n.wet>=8]),7).map(d=>d.slice(5).replace('-',''));
let c=0;const sept=R.starts(N.A.map((n,i)=>{c+=pts[i];return[n.d,c>=35&&nights[i][3]>11]}),3).map(d=>d.slice(5).replace('-',''));
const near=['Massachusetts','Bristol','Hampshire','Norfolk','Worcester','Middlesex','Franklin','South Deerfield','Long Island'];
const reports=csv('reports_ma_2026.csv').filter(r=>near.some(k=>r.place.includes(k))&&!/none|expected|Hudson/i.test(r.what+' '+(/none/.test(r.place)?'none':''))).map(r=>[r.threat,r.issue_date.slice(5).replace('-',''),r.place]);
const out={threats,nights,reports,alerts:{five,rem,gray,sept}};fs.writeFileSync(path.join(__dirname,'data.json'),JSON.stringify(out));
console.log(threats.length,'threats',crops.reduce((a,c)=>a+c.n,0),'plantings',JSON.stringify(out.alerts),reports.length,'reports',nights.find(n=>n[0]==='0821'),nights.find(n=>n[0]==='0524'),threats.filter(t=>!t.span.length).map(t=>t.id));
