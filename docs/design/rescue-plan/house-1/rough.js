/* Two other kinds of page for the same planting: the house from above (form 2), and the house's season as hills (form 3). */
(function(){
'use strict';
const {h}=LRFUI,E=LRFEngine,P=LRFParts,Q=new URLSearchParams(location.search),plan=drawnPlan(),c=houseCase(plan,'p0109','2027-04-20'),eng=c.eng;
const M=['January','February','March','April','May','June','July','August','September','October','November','December'],day=d=>`${M[d.getMonth()]} ${d.getDate()}`;
const title=t=>t.replace(/(^|[\s-])[a-z]/g,x=>x.toUpperCase()),base=n=>title(LRFUI.cropName(n).split(' · ')[0].replace(/^(Indeterminate|Vining) /,'').toLowerCase());
const all=[c.again,c.bought('2027-04-27'),...c.rest],nameOf=x=>x.again?'Tomatoes Again':x.bought?'Tomatoes, Bought In':base(x.crop.name);
const beds=plan.beds.filter(b=>b.gardenId===c.r.b.gardenId),inBed=b=>plan.plantings.filter(p=>p.bedId===b.id).map(p=>({p,r:eng.calc(p)})).sort((a,b)=>(a.p.startFt||0)-(b.p.startFt||0));
let pick=+(Q.get('pick')||0);const failed=new Set((Q.get('beds')||'4').split(',')),root=document.body.appendChild(h('main.np'));
const choices=()=>h('div.pick',{role:'radiogroup','aria-label':'What goes in'},all.map((x,i)=>h('label',h('input',{type:'radio',name:'x',checked:i===pick,onchange:()=>{pick=i;draw()}}),h('b',nameOf(x)),h('span',`From ${day(x.first)}`))));
function above(){
 const lost=beds.filter(b=>failed.has(b.bed)),lb=lost.flatMap(inBed).reduce((n,q)=>n+eng.yieldOf(q.p,q.r).units,0),n=lost.length;
 return[h('h1',n?n===4?'All of House A Failed':n===1?`Bed ${lost[0].bed} Failed`:`${n} Beds Failed`:'Which Beds Failed?'),h('p',n?`${Math.round(lb).toLocaleString('en-US')} lb is lost. Press every bed that failed.`:'Press every bed that failed.'),
  h('div.house',beds.map(b=>h('button.bed',{'aria-pressed':String(failed.has(b.bed)),'aria-label':`Bed ${b.bed}`,'data-rows':inBed(b).some(q=>q.r.layout)?'':null,onclick:()=>{failed.has(b.bed)?failed.delete(b.bed):failed.add(b.bed);draw()}},inBed(b).map(q=>h('span',(eng.variety(q.p.varietyId)||{}).name.replace(/( XSL)? F1$/,'')))))),
  h('div.nums',{'aria-hidden':'true'},beds.map(b=>h('span',b.bed))),n?h('h2',n===1?'What Goes In?':'What Goes in All of Them?'):null,n?choices():null,h('div.gap'),n?P.key(`Plant ${n===1?'Bed '+lost[0].bed:n+' Beds'}`,()=>{},{look:'go',big:true}):null]}
/* feet of bed being picked in each week: the one height that is known, for the plan has no pounds a week here */
function season(){
 const from=E.s2d('2027-05-17'),weeks=Array.from({length:29},(_,i)=>E.addDays(from,i*7)),on=(a,z,w)=>Math.max(0,Math.min(7,E.dayDiff(z,w)+1)-Math.max(0,E.dayDiff(a,w)))/7;
 const feet=(w,skip)=>beds.reduce((n,b)=>n+Math.min(40,inBed(b).filter(q=>q.p.id!==skip).reduce((m,q)=>m+Math.max(0,on(q.r.first,q.r.last,w))*Math.min(40,q.p.ft||40),0)),0);
 const x=all[pick],line=f=>weeks.map((w,i)=>[i+.5,f(w)]),left=line(w=>feet(w,'p0109')),had=line(w=>feet(w)),will=line(w=>feet(w,'p0109')+40*Math.max(0,on(x.first,x.last,w)));
 const at=d=>E.dayDiff(d,from)/7,months=[5,6,7,8,9,10].map(m=>[at(new Date(2027,m,15)),M[m].slice(0,3)]);
 return[h('h1',`House A Is a Bed Short Until ${day(x.first)}`),h('p',`Bed 4 would have picked from ${day(c.lost.first)}. ${nameOf(x)} picks for ${x.weeks} weeks.`),
  h('div.card',P.land({label:'Feet of bed picked each week in House A',from:0,to:29,low:0,high:190,tall:210,sheets:[{points:had,outline:true},{points:will},{points:left}],scale:[[0,'0'],[80,'80 ft'],[160,'160 ft']],pins:[{x:at(x.first)+1.5,sheet:1,name:nameOf(x),figure:day(x.first),look:'strong'}],places:months})),
  choices(),h('div.gap'),P.key(`Plant Bed 4`,()=>{},{look:'go',big:true})]}
function draw(){root.replaceChildren(...(Q.get('form')==='3'?season():above()).filter(Boolean))}
draw();
})();
