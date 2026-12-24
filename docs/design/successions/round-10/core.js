// The working out. DATA[crop]={crop,unit,own,beds,mine}: every sowing js/succession.js allows, from solve.cjs. Nothing here invents a date or an amount:
// a sowing is looked up, and the weeks add its pounds over its picking days.
const MOS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MOL=['January','February','March','April','May','June','July','August','September','October','November','December'],MO0=[0,31,59,90,120,151,181,212,243,273,304,334,365];
const mOf=d=>{let m=11;while(MO0[m]>d)m--;return m},dS=d=>MOS[mOf(d)]+' '+(d-MO0[mOf(d)]+1),dL=d=>MOL[mOf(d)]+' '+(d-MO0[mOf(d)]+1),dTo=(a,b)=>mOf(a)==mOf(b)?`${dS(a)} to ${b-MO0[mOf(b)]+1}`:`${dS(a)} to ${dS(b)}`;
const W0=122,WN=26,WK=i=>W0+7*i;                                   // Monday May 3 to the week of October 25
const mkCrop=(raw,mine)=>{const at={},beds=raw.beds.map(b=>{const k=b.bed.join(' '),day={};b.by.forEach(r=>day[r[0]]=r.slice(1));const o={k,g:b.bed[0],n:b.bed[1],l:b.l,day,held:b.held,why:b.why};at[k]=o;return o}),own=raw.own.map((p,i)=>{const k=p.bed.join(' ');return{id:'o'+i,own:1,bed:k,v:p.v,day:p.a,was:p.a}});
 const mday={};(mine?mine.beds:[]).forEach(b=>{const d={};b.by.forEach(r=>d[r[0]]=r.slice(1));mday[b.bed.join(' ')+'|'+b.v]=d});return{name:raw.crop,unit:raw.unit||'',beds,at,own,mday,trays:raw.trays}};
const rec=(C,s)=>{const d=(C.mday[s.bed+'|'+s.v]||C.at[s.bed]&&C.at[s.bed].day||{})[s.day];return d?{sow:d[0],a:s.day,h:d[1],e:d[2],z:d[3],u:d[4],frost:d[5]}:null};
const part1=(C,s)=>{const M=C.memo||(C.memo=new Map()),k=s.bed+'|'+(s.own?s.v:'')+'|'+s.day;let w=M.get(k);if(!w){w=Array(WN).fill(0);const r=rec(C,s);if(r){const q=r.u/(r.e-r.h+1);for(let i=0;i<WN;i++)w[i]=q*Math.max(0,Math.min(r.e,WK(i)+6)-Math.max(r.h,WK(i))+1)}w.fr=r&&r.frost?1:0;M.set(k,w)}return w};
const give=(C,L)=>{const w=Array(WN).fill(0);for(const s of L){const p=part1(C,s);for(let i=0;i<WN;i++)w[i]+=p[i]}return w};
// what a week is, against what was asked: none, short, ok, more
const kind=(v,want)=>v<want*.12?'none':v<want*.8?'short':v<=want*1.6?'ok':'more';
const asked=S=>i=>WK(i)>=S.first&&WK(i)<=S.last;
const cost=(C,S,L)=>{const w=give(C,L),on=asked(S);let c=0;for(let i=0;i<WN;i++){const x=w[i]/S.want;if(on(i)){if(x<.8)c+=3+5*(.8-x);else if(x<.98)c+=.6*(1-x);if(x>1.15)c+=1.6*(x-1.15)}else c+=.25*x}
 const far=new Set(L.map(s=>C.at[s.bed]?C.at[s.bed].g:''));return c+L.reduce((n,s)=>n+(s.own?s.day!=s.was?.35:0:1.5+.01*C.at[s.bed].l),0)+.25*far.size+L.reduce((n,s)=>n+(part1(C,s).fr?.5:0),0)};
// the planner's proposal: his own plantings may be sown on another day in the bed they have, and open beds are added, until no change makes it better.
// fixed: what he set by hand stays; off: beds he took out are not offered again
const propose=(C,S,L0,o={})=>{const off=new Set(o.off||[]),days=k=>Object.keys(C.at[k]?C.at[k].day:{}).map(Number);let best=null;
 const step=L=>{let c=cost(C,S,L),id=0;for(let guard=0;guard<40;guard++){let b=c-1e-6,to=null;const used=new Set(L.map(s=>s.bed)),tryy=M=>{const k=cost(C,S,M);if(k<b){b=k;to=M}};
   L.forEach((s,i)=>{if(s.hand)return;const D=C.mday[s.bed+'|'+s.v]?Object.keys(C.mday[s.bed+'|'+s.v]).map(Number):days(s.bed);D.forEach(d=>{if((d-122)%7==0||d==s.was)tryy(L.map((q,j)=>j==i?{...q,day:d}:q))});if(!s.own){tryy(L.filter((_,j)=>j!=i))}});
   if(!o.noNew)C.beds.forEach(b=>{if(used.has(b.k)||off.has(b.k)||b.l>60)return;for(const d in b.day)if((d-122)%7==0)tryy([...L,{id:'n'+b.k,bed:b.k,v:o.v||'',day:+d}])});
   if(!to)break;L=to;c=b}return[c,L]};
 for(const st of [L0,L0.map(s=>s.hand||!s.own?s:{...s,day:s.was})]){const r=step(st.filter(s=>s.own||s.hand||s.keep));if(!best||r[0]<best[0])best=r}
 for(let i=0;i<best[1].length;i++){const s=best[1][i];if(s.own||s.hand)continue;const r=step(best[1].filter(q=>q!=s));if(r[0]<best[0]-1e-6){best=r;i=-1}}
 return best[1].slice().sort((a,b)=>a.day-b.day)};
// one bed more, the one that does most for the weeks asked
const oneMore=(C,S,L,o={})=>{const used=new Set(L.map(s=>s.bed)),off=new Set(o.off||[]);let b=1e9,to=null;C.beds.forEach(q=>{if(used.has(q.k)||off.has(q.k)||o.only&&o.only!=q.k)return;for(const d in q.day){if((d-122)%7||q.day[d][1]<S.first-6||q.day[d][1]>S.last)continue;if(o.week!=null){const r=q.day[d];if(!(r[1]<=WK(o.week)&&r[2]>=WK(o.week)+6))continue}const s={id:'n'+q.k,bed:q.k,v:o.v||'',day:+d,keep:1},c=cost(C,S,[...L,s]);if(c<b){b=c;to=s}}});return to};
const verdict=(C,S,L)=>{const w=give(C,L),on=asked(S),runs=[];for(let i=0;i<WN;i++){if(!on(i))continue;const k=kind(w[i],S.want),r=runs[runs.length-1];if(r&&r.k==k&&r.b==i-1){r.b=i;r.t+=w[i]}else runs.push({k,a:i,b:i,t:w[i]})}
 const n=k=>runs.filter(r=>r.k==k).reduce((t,r)=>t+r.b-r.a+1,0);return{w,runs,none:n('none'),short:n('short'),more:n('more'),ok:n('ok')}};
if(typeof module!=='undefined')module.exports={mkCrop,rec,give,propose,oneMore,verdict,dS,WK,cost};
