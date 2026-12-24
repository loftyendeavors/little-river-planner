// Round 11's working out, for every crop in crops.json. A sowing is looked up there; nothing here invents a day or an amount.
// Days count from January 1. Weeks run Monday to Sunday, April 12 to November 7.
const MOS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MO0=[0,31,59,90,120,151,181,212,243,273,304,334,365];
const mOf=d=>{let m=11;while(MO0[m]>d)m--;return m},dS=d=>MOS[mOf(d)]+' '+(d-MO0[mOf(d)]+1),dTo=(a,b)=>mOf(a)==mOf(b)?`${dS(a)} to ${b-MO0[mOf(b)]+1}`:`${dS(a)} to ${dS(b)}`;
const W0=101,WN=30,WK=i=>W0+7*i,wkOf=d=>Math.floor((d-W0)/7),FROST=304,S0=W0,S9=W0+7*WN-1;
const mkFarm=D=>{const beds=D.beds.map((b,i)=>({x:b.x,k:b.g+' '+b.n,g:b.g,n:b.n,l:b.l,i,p:b.p.map(q=>({...q,z:q.z??400}))})),at={};beds.forEach(b=>at[b.k]=b);return{D,beds,at,crops:D.crops,sow:Object.keys(D.crops).filter(id=>D.crops[id].vs)}};
// open stretches of a bed, with some of its plantings lifted out (skip) and others put in (add: [from, to])
const opens=(b,skip,add=[])=>{const P=b.p.filter(q=>!(skip&&skip(q))).map(q=>[q.a,q.z,q]).concat(add).sort((x,y)=>x[0]-y[0]),g=[];let t=S0,prev=null;for(const[a,z,q]of P){if(a>t)g.push({a:t,z:a-1,prev,next:q});if(z+1>t){t=z+1;prev=q}}if(t<=S9)g.push({a:t,z:365,prev,next:null});return g};
const FAC={fennel:.75};                                            // Forecast counts three fennel heads in four
// one crop on the farm: its own plantings (they may move) and every bed's days for it
const mkCrop=(F,id)=>{const q=F.crops[id],fac=FAC[id]||1,vs=q.vs,n={};F.beds.forEach(b=>b.p.forEach(p=>{if(p.c==id)n[p.v]=(n[p.v]||0)+1}));const v0=vs.slice().sort((a,b)=>(n[b]||0)-(n[a]||0))[0],own=[];
 F.beds.forEach(b=>b.p.forEach(p=>{if(p.c==id&&q.t[p.v])own.push({id:'o'+own.length,own:1,c:id,bed:b.k,v:p.v,day:p.a,was:p.a,wasBed:b.k,share:b.p.filter(x=>x.c==id&&x.a==p.a).length})}));
 return{id,F,q,name:q.n,unit:q.u,fac,v0,own,days:{},memo:new Map()}};
const Tv=(C,v)=>C.q.t[v]||C.q.t[C.v0];
const rec=(C,s)=>{const r=Tv(C,s.v)[s.day];return r?{sow:r[0],a:s.day,h:r[1],e:r[2],z:r[3],u:r[4]*C.F.at[s.bed].l*((C.F.at[s.bed].x||{})[C.id]||1)*C.fac/(s.share||1),frost:r[5],trays:r[6]}:null};
// days a crop can go in one bed, his own plantings of it lifted out
const bedDays=(C,k,v)=>{const m=k+'|'+v;if(C.days[m])return C.days[m];const G=opens(C.F.at[k],p=>p.c==C.id),T=Tv(C,v),o=[];for(const d in T)if(!T[d][5]&&T[d][2]<=S9+14&&G.some(g=>+d>=g.a&&T[d][3]<=g.z))o.push(+d);return C.days[m]=o};
const weeksOf=(C,s)=>{const k=s.bed+'|'+s.v+'|'+s.day+'|'+(s.share||1);let w=C.memo.get(k);if(w)return w;w=Array(WN).fill(0);const r=rec(C,s);if(r){const q=r.u/(r.e-r.h+1);for(let i=0;i<WN;i++)w[i]=q*Math.max(0,Math.min(r.e,WK(i)+6)-Math.max(r.h,WK(i))+1)}C.memo.set(k,w);return w};
const give=(C,L)=>{const w=Array(WN).fill(0);for(const s of L){if(s.c&&s.c!=C.id)continue;const p=weeksOf(C,s);for(let i=0;i<WN;i++)w[i]+=p[i]}return w};
const asked=S=>i=>WK(i)>=S.first&&WK(i)<=S.last&&(!S.on||S.on.includes(i));
const kindOf=(v,want)=>v<want*.12?'none':v<want*.8?'short':v<=want*1.6?'ok':'more';
const cost=(C,S,L)=>{const w=give(C,L),on=asked(S);let c=0;for(let i=0;i<WN;i++){const x=w[i]/S.want;if(on(i)){if(x<.8)c+=3+5*(.8-x);else if(x<.98)c+=.6*(1-x);if(x>1.15)c+=1.6*(x-1.15)}else c+=(S.kind=='big'?1.6:.25)*x}
 return c+L.reduce((n,s)=>n+(s.own?s.day!=s.was?.35:0:1.5+.01*C.F.at[s.bed].l),0)+.25*new Set(L.map(s=>C.F.at[s.bed].g)).size};
const clash=(C,s,L)=>{const r=rec(C,s);return!r||L.some(q=>{if(q==s||q.id==s.id||q.bed!=s.bed)return false;const C2=q.c==C.id?C:cropOf(C.F,q.c),x=rec(C2,q);return x&&r.a<=x.z&&x.a<=r.z&&!(q.own&&s.own&&q.day==s.day)})};
const CC=new Map(),cropOf=(F,id)=>{let c=CC.get(id);if(!c)CC.set(id,c=mkCrop(F,id));return c};
// the planner's answer: his own plantings may go in on another day in their bed, open beds are added, until no change is better. hand: stays as he set it
const propose=(C,S,L0,o={})=>{const off=new Set(o.off||[]);let best=null;const wkday=d=>(d-W0)%7==0,was=o.calm&&new Map(L0.map(s=>[s.id,s.day])),cost_=was?(C,S,L)=>cost(C,S,L)+L.reduce((n,s)=>n+(was.get(s.id)!=s.day?1.1:0),0):cost;
 const step=L=>{let c=cost_(C,S,L);for(let g=0;g<40;g++){let b=c-1e-6,to=null;const used=new Set(L.map(s=>s.bed)),tryy=M=>{const k=cost_(C,S,M);if(k<b){b=k;to=M}};
   L.forEach((s,i)=>{if(s.hand)return;bedDays(C,s.bed,s.v).forEach(d=>{if((wkday(d)||d==s.was)&&d!=s.day){const n={...s,day:d};if(!clash(C,n,L))tryy(L.map((q,j)=>j==i?n:q))}});if(!s.own&&!o.calm)tryy(L.filter((_,j)=>j!=i))});
   if(!o.noNew)C.F.beds.forEach(b=>{if(used.has(b.k)||off.has(b.k)||b.l>60)return;bedDays(C,b.k,C.v0).forEach(d=>{if(wkday(d))tryy([...L,{id:'n'+b.k,c:C.id,bed:b.k,v:C.v0,day:d}])})});
   if(!to)break;L=to;c=b}return[c,L]};
 for(const st of o.calm?[L0]:[L0,L0.map(s=>s.hand||!s.own?s:{...s,day:s.was})]){const r=step(o.calm?st:st.filter(s=>s.own||s.hand));if(!best||r[0]<best[0])best=r}
 for(let i=0;i<best[1].length&&!o.calm;i++){const s=best[1][i];if(s.own||s.hand)continue;const r=step(best[1].filter(q=>q!=s));if(r[0]<best[0]-1e-6){best=r;i=-1}}
 return sortL(best[1])};
const sortL=L=>L.slice().sort((a,b)=>a.day-b.day||a.bed.localeCompare(b.bed));
// what he picks today and what is asked by default: his usual week, from his first picking to his last
const usual=C=>{const w=give(C,C.own),mx=Math.max(...w),z=w.filter(x=>x>mx*.2).sort((a,b)=>a-b),want=Math.max(1,Math.round(z[Math.floor((z.length-1)*.35)]||10));let a=w.findIndex(x=>x>=want*.5),b=w.length-1;while(b>a&&w[b]<.4)b--;if(a<0){a=12;b=21}if(b-a<7)b=Math.min(28,a+9);return{want,first:WK(a),last:WK(b),kind:'week'}};
const sized=(S,k)=>k>=10?Math.round(k/5)*5:Math.round(k);
// the four kinds. Each gives what is asked and the sowings
const pickLen=C=>{const T=Tv(C,C.v0),d=Object.keys(T)[40];return Math.max(1,Math.round((T[d][2]-T[d][1]+1)/7))};
const chain=(C,k,L,from=S0)=>{const o=[],T=Tv(C,C.v0),D=bedDays(C,k,C.v0);let t=from;for(;;){const d=D.find(x=>x>=t&&!clash(C,{id:'c'+x,c:C.id,bed:k,v:C.v0,day:x},L));if(d==null||T[d][2]>S9)break;o.push({id:'c'+k+d,c:C.id,bed:k,v:C.v0,day:d,hand:1});t=T[d][3]+1}return o};
const KIND={
 week:(C,U)=>{const S={...U,kind:'week'};return{S,L:propose(C,S,C.own)}},
 big:(C,U)=>{const p=pickLen(C),rest=U.rest||2,S={...U,want:U.big||sized(U,U.want*2),kind:'big',rest,on:[]};for(let i=wkOf(U.first);i<=wkOf(U.last);i+=p+rest)if(WK(i+p-1)<=U.last+14&&i+p<=WN){for(let j=0;j<p;j++)S.on.push(i+j);S.last=Math.max(S.first+7,WK(i+p-1))}return{S,L:propose(C,S,C.own)}},
 bed:(C,U)=>{const fix=C.own.map(s=>({...s,hand:1}));let b=null;C.F.beds.forEach(q=>{if(U.bed&&U.bed!=q.k||q.l>60)return;const L=chain(C,q.k,fix),u=L.reduce((n,s)=>n+rec(C,s).u,0),v=L.length*1e4+(q.l<=20?1e3:0)+u;if(L.length&&(!b||v>b.v))b={v,L,k:q.k}});const S={...U,kind:'bed',bed:b?b.k:null};return{S,L:sortL([...fix,...(b?b.L:[])])}},
 day:(C,U)=>{const w=give(C,C.own);let i=U.day!=null?wkOf(U.day):-1;if(i<0){for(let j=wkOf(U.first);j<=wkOf(U.last)&&i<0;j++)if(w[j]<U.want*.12&&(w[j+1]||0)<U.want*.12)i=j+1;if(i<0)i=Math.round((wkOf(U.first)+wkOf(U.last))/2)}const S={...U,want:U.big||sized(U,U.want*3),kind:'day',day:WK(i),on:[i]},T={...S,first:WK(i),last:WK(i)};return{S:T,L:propose(C,T,C.own.map(s=>({...s,hand:1})))}}};
// ground: open stretches with his sowings on the page in them
const rooms=(F,L,k)=>{const ids=new Set(L.filter(s=>s.own).map(s=>s.c));return opens(F.at[k],p=>ids.has(p.c),L.filter(s=>s.bed==k).map(s=>{const r=rec(cropOf(F,s.c),s);return[r.a,r.z,{c:s.c,a:r.a,z:r.z,mine:s}]}))};
const lenW=g=>Math.round(((g.next?g.z+1:FROST)-g.a)/7);
// one sowing of a crop in one open stretch, on the day that fills the emptiest weeks
const place=(C,S,L,k,g)=>{let b=-1e9,to=null;const w=give(C,L);for(const d of bedDaysIn(C,g)){const s={id:'g'+k+d,c:C.id,bed:k,v:C.v0,day:d,hand:1},p=weeksOf(C,s);let q=0;for(let i=0;i<WN;i++){const r=Math.max(0,S.want-w[i]);q+=Math.min(p[i],r)*(WK(i)>=S.first&&WK(i)<=S.last?1:.7)-Math.max(0,p[i]-r)*.15}q=q/S.want-(d-g.a)*.012;if(q>b){b=q;to=s}}return to};
const bedDaysIn=(C,g)=>{const T=Tv(C,C.v0),o=[];for(const d in T)if(+d>=g.a&&T[d][3]<=g.z&&!T[d][5]&&T[d][2]<=S9)o.push(+d);return o};
// what fits one stretch, best first: dollars, less when the crop before or after is of the same family
const fits=(F,g,k,not)=>F.sow.map(id=>{const C=cropOf(F,id);if(id==not)return null;const D=bedDaysIn(C,g);if(!D.length)return null;const d=D[0],s={id:'f'+k+d,c:id,bed:k,v:C.v0,day:d,hand:1},r=rec(C,s),fam=C.q.f,same=fam&&[g.prev,g.next].some(p=>p&&F.crops[p.c]&&F.crops[p.c].f==fam);return{C,s,r,usd:r.u*C.q.pr,same,score:r.u*C.q.pr*(same?.45:1)}}).filter(Boolean).sort((a,b)=>b.score-a.score);
let MINW=null;const usable=(F,g,k)=>fits(F,g,k).length>0;
if(typeof module!=='undefined')module.exports={mkFarm,cropOf,propose,usual,KIND,rec,give,rooms,fits,dS,dTo,WK,place,lenW,kindOf,asked,wkOf,opens,usable};
