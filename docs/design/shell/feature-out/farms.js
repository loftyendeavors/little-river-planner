// The Map page's ground and gardens for three farms. Little River is his plan on July 8; the other two are made up.
GROUNDS.r4={base:'#dde7db',lawn:'#e1eadf',path:'#ecf1ea',gravel:'#e6ede4',plot:'#dbe5d9',hedge:'#cddbcd',water:'#cfddd9',rim:'#f3f7f2',white:'#f3f7f2',ts:'#284634',sh:'#284634',roof:['#c9d6ca','#bfcdc1','#d3ded3'],wood:['#c6d6c7'],ta:.12,sa:.12};
const WD={0:15.6,1:14.19,2:14.19,3:12.6,4:14,5:18.6,6:18.6,7:12.6,8:12.6,9:14,10:16,11:15,12:15,13:14,14:12,15:15,16:7},HS=[5,6,15];
const NG={1:[0,-9],2:[0,8],13:[0,-5],12:[0,2],14:[0,4],5:[-9,0],15:[-12,0],6:[12,0],16:[15,0]};
const bx=b=>{const n=NG[b.g]||[0,0],t=b.g==17||b.g==18,L=t?6:b.g==11?37:b.l*2.825,W=t?6:(b.wd||WD[b.g]||14)*.6,x=b.x+n[0],y=b.y+n[1];return b.e?[x-L/2,y-W/2,L,W]:[x-W/2,y-L/2,W,L]};
const boxG=(B,m=5)=>{const q=B.map(bx),a=Math.min(...q.map(r=>r[0]))-m,t=Math.min(...q.map(r=>r[1]))-m;return[a,t,Math.max(...q.map(r=>r[0]+r[2]))+m-a,Math.max(...q.map(r=>r[1]+r[3]))+m-t]};
// S pixels to one of the ground, (cx,cy) in the middle. nm: [garden, name, side]
const gardensOn=(g,W,H,o)=>{const{S,cx,cy,data,names}=o,X=x=>(x-cx)*S+W/2,Y=y=>(y-cy)*S+H/2,fs=o.fs||16;
 const by={};data.forEach(b=>(by[b.g]=by[b.g]||[]).push(b));
 const plate=(k,B)=>{const[a,t,w,h]=boxG(B,k==16?4:5);if((o.house||HS).includes(+k)){cast(g,'rgba(40,70,52,.24)',12,1,5,()=>{g.fillStyle=PALE.house;box(g,X(a),Y(t),w*S,h*S,7);g.fill()});g.strokeStyle='#fff';g.lineWidth=2;g.stroke()}else plotR(g,X(a),Y(t),w*S,h*S,7,.5)};
 if(by[17])by[17]=[...by[17],...(by[18]||[])],delete by[18];
 for(const k in by)plate(k,by[k]);
 for(const k in by)by[k].forEach(b=>{let[a,t,w,h]=bx(b);a=X(a);t=Y(t);w*=S;h*=S;if(k==17){g.fillStyle=tone(b).m;g.beginPath();g.arc(a+w/2,t+h/2,w/2,0,7);g.fill();return}const bare=o.bare||Math.min(w,h)<9;if(b.e)bed(g,b,a,t,h,w,{far:1,lie:1,bare});else B0(g,b,a,t,w,h,{far:1,bare})});
 if(o.crates){const a=X(857),t=Y(650),w=182*S,h=42*S;plotR(g,a-5*S,t-5*S,w+10*S,h+10*S,7,.5);const n=42,cw=w/n;for(let r=0;r<4;r++)for(let i=0;i<n;i++){const k=(r>1?1:0)*n+i;g.fillStyle=k<20||(k>42&&k<60)?'#93c7a0':k<34||(k>=60&&k<76)?'#c2e3ca':'#dcefe0';box(g,a+i*cw,t+r*h/4,cw-1.2,h/4-1.4,1.5);g.fill()}T(g,'Crates',a-3*S,t-5*S-8,fs,600,C.ink,'left')}
 names.forEach(([k,n,al])=>{if(!by[k]&&!(k==17&&by[17]))return;const[a,t,w]=boxG(by[k]),op=by[k].filter(b=>!b.now[0]).length,x=al=='r'?X(a+w)-1:al=='c'?X(a+w/2):X(a)+1,y=Y(t)-8;T(g,n,x,y,fs,600,C.ink,al=='r'?'right':al=='c'?'center':'left');if(op&&!al){const z=g.measureText(n).width;T(g,op==by[k].length?'All open':op+' open',x+z+8,y,fs,500,C.go,'left')}})};
const LRN=[[1,'Front Field North'],[2,'Front Field South'],[9,'FF Ext North'],[3,'Front Field Extension'],[7,'Berry Patch'],[8,'Berry Small'],[10,'Pool Garden'],[0,'Hill Garden'],[11,'Dahlia Garden'],[13,'Glass House Gardens'],[15,'Cuke Tunnel','r'],[5,'House A'],[17,'Towers','c'],[6,'House B','c'],[16,'Raspberries']];
const little=(off,v)=>(g,W,H)=>{const S=v.S;g.save();g.translate(W/2-v.cx*S,H/2-v.cy*S);g.scale(S,S);drawLand(g,'r4',S*2);g.restore();gardensOn(g,W,H,{...v,data:JUL8.filter(b=>!off.includes(b.g)),names:LRN,crates:!off.includes(19)})};
const ALL={S:1.1,cx:640,cy:362,bare:1},NOT={S:1.24,cx:640,cy:331},CROP={S:1.02,cx:940,cy:560,fs:15,bare:1},OFF=[5,6,15,16,17,18,19];
DRAW.lrAll=little([],ALL);DRAW.lrOff=little(OFF,NOT);DRAW.cropAll=little([],CROP);DRAW.cropOff=little([17,18,16,19],CROP);
// ---- two made-up farms. A garden is [name, x, y of its first bed's middle, beds, feet, lying level, plantings by bed]
const PK={};[...JUL5,...JUL8].forEach(b=>b.now.forEach(q=>PK[q.ph]=PK[q.ph]||q));
const pl=(ph,pick,full=.8)=>({...(PK[ph]||{c:'',v:ph,at:[],ir:6}),ph,pick:!!pick,full,f0:0,f1:9});
const mk=(k,x,y,l,e,wd,list)=>list.map((p,i)=>({g:k,n:String(i+1),w:4,l,x:e?x:x+i*wd,y:e?y+i*wd:y,e,wd,free:[],next:null,now:p?[].concat(p):[]}));
const n=(k,a)=>Array(k).fill(a);
const MG=[...mk(40,330,170,60,0,19,[...n(3,pl('gatsbi',1)),...n(2,pl('salanova',0,.5)),...n(3,pl('hakurei',1)),0,0,...n(4,pl('goldstar',0,.8))]),...mk(41,330,392,60,0,19,[...n(5,pl('contessa',0,.7)),...n(3,pl('eggplant',0,.6)),...n(4,pl('mellow',1)),0,0]),...mk(42,744,125,75,1,19,[...n(3,pl('tropea',0,.8)),...n(3,pl('chameleon',1))]),...mk(43,744,318,75,1,19,[...n(2,pl('snap',1)),0,...n(3,pl('dragon',0,.9)),pl('caraflex',0,.4),0])];
const FF=[...mk(50,300,190,50,0,20,[...n(5,pl('dahlia',0,.7)),...n(4,pl('zinnia',1)),...n(3,pl('cosmos',1)),pl('strawflower',1),pl('strawflower',1),0]),...mk(51,300,384,50,0,20,[...n(4,pl('madame',1)),...n(3,pl('potomac',0,.6)),...n(4,pl('sunny',1)),...n(2,pl('marigoldf',0,.8)),0,0]),...mk(52,718,168,48,0,21,[...n(3,pl('lisianthus',1)),pl('stoxpink',0,.5),pl('stoxrose',0,.5)]),...mk(53,776,336,60,1,19,[...n(2,pl('yarrow',1)),...n(2,pl('kisses',0,.7)),pl('sahara',1),0])];
const own=(shape,data,names,v)=>(g,W,H)=>{const S=v.S;g.fillStyle='#dde7db';g.fillRect(0,0,W,H);g.save();g.translate(W/2-v.cx*S,H/2-v.cy*S);g.scale(S,S);
 const P=(d,c)=>{g.fillStyle=c;g.fill(new Path2D(d))};g.save();g.shadowColor='rgba(40,70,52,.20)';g.shadowBlur=26*S;g.shadowOffsetY=8*S;shape.wood.forEach(d=>P(d,'#c6d6c7'));g.restore();shape.way.forEach(d=>P(d,'#ecf1ea'));
 shape.roof.forEach(([x,y,w,h])=>{cast(g,'rgba(40,70,52,.24)',10,2,6,()=>{g.fillStyle='#c9d6ca';g.fillRect(x,y,w,h)});g.fillStyle='#d3ded3';g.fillRect(x,y,w,h/2)});g.restore();gardensOn(g,W,H,{...v,data,names})};
const S1={wood:['M-300 -300H1500V30Q1100 60 1020 40Q700 10 520 44Q300 60 180 30Q150 200 190 330Q200 480 120 600H-300Z','M1010 40Q1040 200 1000 330Q990 470 1100 640H1500V-100Z'],way:['M598 -200H622V490H598Z','M598 486H1500V510H598Z'],roof:[[700,520,150,62],[872,528,70,46]]};
const S2={wood:['M-300 -300H1500V60Q900 40 640 66Q420 90 230 70Q200 240 214 380Q220 520 90 660H-300Z','M930 60Q960 260 930 420Q960 560 1160 660H1500V-100Z'],way:['M-300 486H1500V512H-300Z','M622 60H648V500H622Z'],roof:[[690,524,130,58]]};
DRAW.mg=own(S1,MG,[[40,'North Field'],[41,'South Field'],[42,'Road Beds'],[43,'Barn Beds']],{S:1.5,cx:592,cy:300});
DRAW.ff=own(S2,FF,[[50,'Upper Field'],[51,'Lower Field'],[52,'Tunnel'],[53,'Perennials']],{S:1.62,cx:575,cy:300,house:[52]});
const MORE=['dahlia','zinnia','cosmos','strawflower','madame','potomac','sunny','marigoldf','lisianthus','stoxpink','stoxrose','yarrow','kisses','sahara','hakurei','caraflex','tropea','salanova','gatsbi','goldstar','contessa','eggplant','mellow','chameleon','snap','dragon'];
