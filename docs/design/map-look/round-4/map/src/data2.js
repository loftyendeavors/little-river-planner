// what the drawings ask of his plan (farm.js): boxes, days, neighbors
const BY=Object.fromEntries(BED.map(b=>[b.id,b])),GB=BED.reduce((o,b)=>((o[b.g]=o[b.g]||[]).push(b),o),{}),PB={},plansNew=()=>{for(const k in PB)delete PB[k];PLA.forEach(p=>(PB[p.b]=PB[p.b]||[]).push(p));Object.values(PB).forEach(l=>l.sort((a,b)=>a.a-b.a))};plansNew();
const INB=id=>PB[id]||[],JD=188,MS=[0,31,59,90,120,151,181,212,243,273,304,334],MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],dt=d=>{let m=11;while(MS[m]>d)m--;return MO[m]+' '+(d-MS[m]+1)};
// Where every garden stands on the drawing, and how thick its beds are. Not to scale, by hand (Claude's; he said yes on December 24): the gardens keep their order, their side of the road and the way their beds lie, and give up the lawn between them, so a bed is thick enough to carry its photo and its crop's name from the whole farm.
// at: the soil's corner. up: beds stand upright. T: how thick a bed is. p: from one bed to the next. L: how long the longest is. out: soil kept free past the beds for a name that has no room inside
const PF=20/56.5,W0=974,H0=400,HOUSE=[5,6,15],PADS=5;
const LAY={7:{at:[16,22],T:13,p:16,L:110},8:{at:[150,22],T:13,p:16,L:68},10:{at:[16,133],up:1,T:13,p:18.6,L:63,gap:5},0:{at:[149,133],up:1,T:13,p:18.6,L:199},1:{at:[280,22],up:1,T:13,p:18.6,L:87},2:{at:[280,143],up:1,T:13,p:18.6,L:87},
 9:{at:[582,22],T:13,p:16,L:102},3:{at:[582,143],T:13,p:16,L:114},11:{at:[424,275],T:13,p:16,L:62,two:1,gap:5},13:{at:[728,22],T:13,p:16,L:104},12:{at:[728,117],up:1,T:13,p:18.6,L:48.5,gap:5},4:{at:[824,117],T:13,p:16,L:78,out:22},14:{at:[776,244],T:13,p:16,L:80},
 15:{at:[580,294],up:1,T:13,p:18.6,L:88},5:{at:[638,294],up:1,T:13,p:24,L:88,out:10},17:{at:[759,294],p:5.6},6:{at:[814,294],up:1,T:13,p:18.6,L:88},16:{at:[890,294],up:1,T:13,p:16.6,L:82},19:{at:[280,322]}};
const ranks=(L,d)=>{const o=[];[...L].sort((a,b)=>a-b).forEach(v=>{if(!o.length||v-o[o.length-1]>d)o.push(v)});return v=>{let i=0;o.forEach((x,j)=>{if(v>=x-.5)i=j});return i}},BOX=new Map(),SHT={};
const layOf=g=>{if(SHT[g])return;const A=LAY[g],[X,Y]=A.at;if(g==19){SHT[g]=[X,Y,136,53];return}
 if(g==17){[17,18].forEach((q,j)=>GB[q].forEach((b,i)=>BOX.set(b.id,[X+12.6+j*8,Y+4.6+i*A.p,5,5])));SHT[17]=SHT[18]=[X,Y,38.2,98.2];return}
 const B=GB[g],mx=Math.max(...B.map(b=>b.fl)),cx=b=>b.e?b.x-b.fl/PF/2:b.x,rx=ranks(B.map(cx),A.up?1.5:25),ry=ranks(B.map(b=>b.y),A.up?40:5),y0=Math.min(...B.map(b=>b.y-b.fl/PF/2));let w=0,h=0;
 B.forEach(b=>{const len=A.two||g==10||g==12?A.L:b.fl/mx*A.L,q=A.up?[X+PADS+rx(cx(b))*A.p,Y+PADS+(g==16?(b.y-b.fl/PF/2-y0)*.7:ry(b.y)*(A.L+(A.gap||0))),A.T,len]:[X+PADS+(A.two?rx(cx(b))*(A.L+(A.gap||0)):0),Y+PADS+ry(b.y)*A.p,len,A.T];BOX.set(b.id,q);w=Math.max(w,q[0]+q[2]-X);h=Math.max(h,q[1]+q[3]-Y)});SHT[g]=[X,Y,w+PADS+(A.out||0),h+PADS]};
const boxOf=b=>{layOf(b.g==18?17:b.g);return[...(BOX.get(b.id)||[-1e4,-1e4,0,0])]},sheetOf=g=>{layOf(g==18?17:g);return[...SHT[g]]};
const CRQ=[LAY[19].at[0]+4.5,LAY[19].at[1]+4.5,127,44],CR=[['Lily',36],['Lisianthus',25],['Snapdragon',28],['Sunflower',29],['Gladiolus',15],['Calla',12],['Stock',9]];
const till=(id,d)=>{const q=OPN.find(x=>x[0]==id&&x[1]<=d&&x[2]>=d);return q?q[2]:0},plantsAt=(id,d)=>INB(id).filter(p=>p.a<=d&&p.e>=d),isOpen=(id,d)=>!plantsAt(id,d).length&&!!till(id,d);
// [garden, its name on the map, where the name starts, a nudge]. far: 0 = only shown near, because the group has one name
const NAMES=[[1,'Front Field North'],[2,'Front Field South'],[9,'FF Ext North'],[3,'Front Field Extension'],[7,'Berry Patch'],[8,'Berry Small'],[10,'Pool Garden'],[0,'Hill Garden'],[11,'Dahlia Garden'],[13,'Glass GH North'],[12,'Front'],[4,'East'],[14,'South'],[15,'Cukes'],[5,'House A'],[17,'Towers'],[6,'House B'],[16,'Raspberries'],[19,'Crates']];
// the crates, three level bands so a name has room (which crate holds what is not in his plan's places; the counts are his)
const CRB=[[['Lily',36,'lily'],['Gladiolus',15,'']],[['Sunflower',29,'procut'],['Lisianthus',25,'']],[['Snapdragon',28,'potomac'],['Calla',12,'havana'],['Stock',9,'stoxrose']]];
