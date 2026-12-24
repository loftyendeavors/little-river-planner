const J=PLAN['2027-07-08'],N=J['Front Field North'];
const CL=[0,3,4,2,8].map(i=>N[i]);
const two=[0,8].map(i=>N[i]);
const SHOW={
 ways:[820,(g,W)=>[['dots','1','A dot for each plant (last board)'],['wave','2','One row, wider at each plant'],['strip','3','A plain row, spacing in words']].forEach(([k,n,t],i)=>{PLANTS=k;const p=236,w=180,x=76+i*546;T(g,n,x,50,26,680,C.go,'left');T(g,t,x+26,50,20,660,C.ink,'left');garden(g,x,128,{beds:two,p,ratio:w/p,h:w*20/3.5,m:30,close:1});PLANTS='strip'})],
 north:[700,(g,W)=>garden(g,(W-(14*104+104*.56+56))/2,68,{beds:N,p:104,h:480})],
 close:[760,(g,W)=>{const p=320,w=p*.56;garden(g,(W-(5*p-(p-w)+80))/2,84,{beds:CL,p,h:w*20/3.5,m:40,close:1})}],
 step:[900,(g,W)=>{const beds=[N[0],N[3]];[[90,104,'Garden size','Rows only.'],[488,104*110/58,'Halfway','Twice as near. The plants start to show.'],[1040,320,'Close','Three times as near. Lettuce plants show one by one.']].forEach(([x,p,t,l],i)=>{const w=p*.56;T(g,t,x,48,20,660,C.ink,'left');T(g,l,x,72,16,450,C.mut,'left');garden(g,x,136,{beds,p,h:i?w*20/3.5:480,m:[28,32,40][i]})})}],
 south:[700,(g,W)=>garden(g,(W-(14*104+104*.56+56))/2,68,{beds:J['Front Field South'],p:104,h:480})],
 more:[760,(g,W)=>{const hd=(t,s,x,y)=>{T(g,t,x,y,20,660,C.ink,'left');T(g,s,x+g.measureText(t).width+10,y,16,450,C.mut,'left')};
  hd('Hill Garden, July 8','80 ft beds, two varieties in a bed',64,54);garden(g,64,116,{beds:J['Hill Garden'],p:108,h:474,ratio:.46});
  hd('Front Field Extension, May 5','beds that lie level',650,54);level(g,850,84,{beds:PLAN['2027-05-05']['Front Field Extension'],p:72,h:620});
  hd('Front Field North through the season','at the size it has on the whole farm',650,452);[['2027-05-05','May 5'],['2027-07-08','July 8'],['2027-09-15','September 15']].forEach(([d,t],i)=>{const x=650+i*334;garden(g,x,478,{beds:PLAN[d]['Front Field North'],p:18.6,h:72,ratio:.6,far:1});T(g,t,x,590,16,600,C.ink,'left')});
  T(g,'From far away the rows go. The photo and the green stay.',650,650,16,450,C.mut,'left')}]};
const pic=(c,o)=>{const D=2,W=1707,[H,f]=SHOW[o.w];c.width=W*D;c.height=H*D;c.style.width=W+'px';c.style.height=H+'px';const g=c.getContext('2d');g.scale(D,D);ground(g,W,H);f(g,W)};
