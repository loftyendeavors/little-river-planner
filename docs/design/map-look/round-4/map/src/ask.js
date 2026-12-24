// One bed, one word: the question decides which. v: the variety; d: its next date; s: the bed's whole season, along the bed; r: projected revenue a foot; u: how much of the season it is planted.
// Revenue and use are the planner's own figures (money.js: his plan, December 23).
const ASK=[['v','Variety','What is in it'],['d','Next date','First pick, or the last one'],['s','Whole season','Each bed, March to November'],['r','Projected revenue','For the season, per bed foot'],['u','In use','Share of the season it is planted']];
const STEPS=[['#f1f3ee','#e6eae3'],['#ddeddf','#cfe4d3'],['#bfdfc6','#b0d5b9'],['#9ccbaa','#8cbf9b'],['#7ab58e','#6ba981'],['#5fa078','#54956d']].map(([a,b])=>({a,b,m:b,d:b}));
const REVTOP=(()=>{const l=Object.values(REV).map(v=>v[0]).filter(v=>v>0).sort((a,b)=>a-b),v=l[Math.min(l.length-1,Math.floor(l.length*.9))],p=10**Math.floor(Math.log10(v));return[1,1.5,2,2.5,3,4,5,6,8,10].map(k=>k*p).find(n=>n>=v)})();
const revOf=id=>REV[id]||[0,0],useOf=id=>USE[id]||0,stepR=v=>v<=0?0:Math.min(5,Math.max(1,Math.ceil(v/REVTOP*5))),stepU=v=>v>=99.5?5:v<=0?0:Math.min(4,Math.max(1,Math.ceil(v/25)));
const usd=n=>'$'+Math.round(n).toLocaleString('en-US'),sumR=g=>GB[g].reduce((n,b)=>n+revOf(b.id)[1],0),avgU=L=>{const f=L.reduce((n,b)=>n+b.fl,0);return Math.round(L.reduce((n,b)=>n+useOf(b.id)*b.fl,0)/f)};
const askable=g=>g<17,farmR=()=>BED.filter(b=>askable(b.g)).reduce((n,b)=>n+revOf(b.id)[1],0),farmU=()=>avgU(BED.filter(b=>askable(b.g)));
// a bed's year: crops with the same days are one band; bands that overlap lie side by side
const Y0D=59,Y1D=334,yearOf=id=>{const L=[];INB(id).forEach(p=>{const m=L.find(x=>Math.abs(x.a-p.a)<8&&Math.abs(x.e-p.e)<10);m?m.p.push(p):L.push({a:p.a,h:p.h,e:p.e,p:[p]})});const F=[];L.sort((a,b)=>a.a-b.a).forEach(x=>{let i=F.findIndex(e=>x.a>=e-4);if(i<0){i=F.length;F.push(0)}F[i]=x.e;x.lane=i});return{L,n:Math.max(1,F.length)}};
// what happens in the seven days from D: planting, first pick, last pick
const WEEKW={h:'Pick',e:'Last pick',a:'Plant'},weekOf=D=>{const out=new Map(),put=(id,k,d,p)=>{const o=out.get(id);if(!o||d<o.d)out.set(id,{k,d,p,more:o?(o.more||0)+1:0});else o.more++};PLA.forEach(p=>{if(BY[p.b].g>16)return;if(p.a>D&&p.a<=D+7)put(p.b,'a',p.a,p);if(p.a<=D&&p.h>D&&p.h<=D+7)put(p.b,'h',p.h,p);if(p.a<=D&&p.e>=D&&p.e<=D+7&&p.e<360)put(p.b,'e',p.e,p)});return out};
const weekWord=o=>o.k=='a'?`${LOOK.nmOf(o.p.c)}, ${dt(o.d)}`:`${WEEKW[o.k]} ${dt(o.d)}`;
