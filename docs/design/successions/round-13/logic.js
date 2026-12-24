// The working out of round 13. Days, pounds and what a bed is free for all come from round 11's engine and file; this only asks them in his order.
const F13=mkFarm(FARM),CROPS={bean_bush:{ph:'dragon',name:'Bush beans',one:'beans',want:7,step:1,from:192,to:296,seed:9},lettuce_head:{ph:'gatsbi',name:'Lettuce',want:80,step:10,from:178,to:275},carrot:{ph:'honeysnax',name:'Carrots',want:20,step:5,from:171,to:289},radish:{ph:'purpleheart',name:'Radishes',want:12,step:2,from:150,to:289},fennel:{ph:'fennel',name:'Fennel',want:40,step:10,from:185,to:275},pea:{ph:'snap',name:'Snap peas',want:6,step:1,from:171,to:226}};
const LEFT=p=>p.c=='bean_bush'&&p.a==192; // his three Pool Garden beds of beans of July 12, left out of the example
const short=k=>k.replace('Front Field Extension','Extension').replace('Front Field ','').replace('FF Ext North','Ext North').replace('Glass GH Garden (East) - Shade','Shade').replace('Glass GH Garden ','Glass ').replace('Glass GH ','Glass ');
const nmOf=c=>({tomato:'Tomatoes',tomato_cherry:'Cherry tomatoes',onion:'Onions',carrot:'Carrots',radish:'Radishes',pea:'Peas',cucumber:'Cucumbers',bean_bush:'Beans',lettuce_head:'Lettuce',potato:'Potatoes',pepper:'Peppers',cabbage:'Cabbage',kale:'Kale',fennel:'Fennel',parsley:'Parsley',basil:'Basil',kohlrabi:'Kohlrabi',dahlia:'Dahlias',zinnia:'Zinnias',cosmos:'Cosmos',eggplant_asian:'Eggplant',raspberry:'Raspberries',blackberry:'Blackberries'}[c]||F13.crops[c].n.replace(' (Branching)','').replace('Tomatoes (Grape)','Grape tomatoes').replace('Tomato (Determinate)','Tomatoes').replace('Seasoning Pepper','Peppers'));
const J=(id,real)=>{const C=cropOf(F13,id),q=CROPS[id];const own=C.own.filter(s=>real||id!='bean_bush'||s.day!=192).map((s,i)=>({id:'o'+i,own:1,bed:s.bed,day:s.day,v:s.v,was:s.day,wasBed:s.bed,c:id,share:s.share}));return{id,real:!!real,C,want:q.want,from:q.from,to:q.to,L:own,own,off:[],next:null}};
const lifted=(S)=>p=>p.c==S.id||(!S.real&&LEFT(p));
const R=(S,s)=>rec(S.C,s);
const sorted=S=>S.L.slice().sort((a,b)=>R(S,a).h-R(S,b).h||a.bed.localeCompare(b.bed,'en',{numeric:true}));
const weeks=(S,L=S.L)=>{const w=give(S.C,L),o=[];for(let i=0;i<WN;i++)if(WK(i)+6>=S.from&&WK(i)<=S.to)o.push({i,d:WK(i),v:w[i]});return o};
// the next day that needs picking: the first asked week that is short, or the day after the last picking when that ends in the week before
const need=(S,L=S.L,wk)=>{const W=weeks(S,L),x=wk!=null?W.find(w=>w.d==wk):W.find((w,i)=>w.v<S.want*.8&&!(w.v>=S.want*.5&&W[i+1]&&W[i+1].v>=S.want));if(!x)return null;const rs=L.map(s=>R(S,s)),e=rs.filter(r=>r.e-r.h>=7&&r.e<x.d&&r.e>=x.d-7).map(r=>r.e+1);return{wk:x.d,D:e.length?Math.max(...e):x.d,miss:S.want-x.v}};
// the latest sowing whose first picking is no later than that day
const dayFor=(S,D)=>{const T=Tv(S.C,S.C.v0);let b=null;for(const d in T)if(!T[d][5]&&T[d][1]<=D&&(b==null||+d>b))b=+d;return b!=null&&T[b][1]>=D-6?b:null};
const G20=(S,d)=>{const T=Tv(S.C,S.C.v0)[d];return T?T[4]*20*S.C.fac:0};
// what a bed answers for one sowing: fit, amount (free, but gives another amount), family (the same family stood there), shut
const answer=(S,k,d,o={})=>{const b=F13.at[k],s={id:'try',c:S.id,bed:k,v:S.C.v0,day:d},T=Tv(S.C,S.C.v0)[d];if(!T)return{st:'shut',why:'Too late to pick'};const r=R(S,s),mine=S.L.filter(x=>x.bed==k&&x.id!=o.skip).map(x=>{const q=R(S,x);return[q.a,q.z,{c:S.id,a:q.a,z:q.z,own13:1}]});
 const all=b.p.filter(p=>!lifted(S)(p)).map(p=>[p.a,p.z,p]).concat(mine).sort((x,y)=>x[0]-y[0]);const hit=all.find(([a,z])=>a<=r.z&&z>=r.a);
 const wk=r.u/Math.max(1,(r.e-r.h+1)/7),wkS=r.e-r.h<7?r.u:wk;
 if(hit||r.frost){const p=hit&&hit[2];return{st:'shut',mine:p&&p.own13,why:r.frost?'Frost comes first':hit[0]<=r.a?`${nmOf(p.c)} until ${hit[1]>=400?'winter':dS(hit[1])}`:`${nmOf(p.c)} from ${dS(hit[0])}`,block:p,s}}
 const prev=all.filter(x=>x[1]<r.a).pop(),fam=F13.crops[S.id].f,same=prev&&fam&&F13.crops[prev[2].c].f==fam,g=G20(S,d);const per=u=>u/Math.max(1,(r.e-r.h+1)/7),miss=o.miss??S.want,full=Math.min(miss,per(g));
 const A={s,r,wk:per(r.u),l:b.l};if(same)return{...A,st:'family',why:`${nmOf(prev[2].c)} until ${dS(prev[1])}, the same family`};
 return per(r.u)<full*.8?{...A,st:'amount',why:`${b.l} ft`}:per(r.u)>Math.max(per(g),miss)*1.3?{...A,st:'amount',why:`${b.l} ft`}:{...A,st:'fit',why:`${b.l} ft`}};
const answers=(S,d,o)=>Object.fromEntries(F13.beds.map(b=>[b.k,answer(S,b.k,d,o)]));
const ORDER=['Front Field North','Front Field South','FF Ext North','Front Field Extension','Pool Garden'];
const best=(S,d,o={})=>{const last=sorted(S).pop(),A=answers(S,d,o),rank=k=>{const b=F13.at[k];return(last&&F13.at[last.bed].g==b.g?-1:0)+ORDER.indexOf(b.g)+(ORDER.includes(b.g)?0:30)+Math.abs(b.l-20)*.1+(+b.n)*.001};return Object.keys(A).filter(k=>A[k].st==(o.st||'fit')&&!S.off.includes(k)).sort((a,b)=>rank(a)-rank(b))[0]};
// two ways out when no bed fits: the open bed nearest to 20 ft, and the nearest earlier day with a bed that fits
const waysOut=(S,d,o={})=>{const A=answers(S,d,o),am=Object.keys(A).filter(k=>A[k].st=='amount').sort((a,b)=>Math.abs(A[a].wk-(o.miss??S.want))-Math.abs(A[b].wk-(o.miss??S.want)))[0];let e=null;for(let x=d-1;x>=d-28&&!e;x--){const k=best(S,x,o);if(k)e={k,day:x,r:answer(S,k,x,o).r}}return{short:am&&{k:am,...A[am]},early:e}};
let NID=0;const put=(S,k,d)=>({id:'n'+(++NID),c:S.id,bed:k,v:S.C.v0,day:d});
const rest=S=>{const T={...S,L:S.L.slice()},add=[];for(let g=0;g<40;g++){const n=need(T);if(!n)break;const d=dayFor(T,n.D);if(d==null)break;const k=best(T,d,{miss:n.miss});if(!k)break;const s=put(T,k,d);T.L.push(s);add.push(s)}return add};
const changes=S=>{const add=S.L.filter(s=>!s.own),mv=S.L.filter(s=>s.own&&(s.day!=s.was||s.bed!=s.wasBed)),out=S.own.filter(o=>!S.L.some(s=>s.id==o.id));return{add,mv,out,n:add.length+mv.length+out.length}};
if(typeof module!='undefined')module.exports={J,weeks,need,dayFor,answers,best,waysOut,rest,sorted,changes,put,R,CROPS,answer,dS,dTo,short};
