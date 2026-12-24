// The planted bed. White is open, pale is growing, deep is being picked; a line is a row, a dash a plant. G: {beds, place, day, p: from bed to bed, h: length}
const C={soil:['#dccab1','#d6c09f','#c9b28e'],ink:'#1b2c23',mut:'#53655b',num:'#46504a',go:'#1f6b41'};
const S={open:{a:'#f8faf5',b:'#eceee9'},grow:{a:'#dcebda',b:'#cde1ce',m:'#86b495'},pick:{a:'#96c7a2',b:'#84b994',m:'#4f9068'}};
const NAME={'Onion (bulb)':'Onion','Cucumber (Vining)':'Cucumber','Seasoning Pepper':'Pepper','Tomatoes (Indeterminate)':'Tomatoes','Tomato (Cherry)':'Cherry','Tomatoes (Grape)':'Grape'},VAR={'Cuisse de Poulet Shallot':'Cuisse de Poulet','Glow Stix Sunrise Mix':'Glow Stix Sunrise','Aji Dulce 1':'Aji Dulce'};
const PHN={'Nabai Spring Pak Choi':'nabai'};
const nameOf=q=>/Shallot/.test(q.v)?'Shallot':NAME[q.c]||q.c,day=s=>{const[,m,d]=s.split('-');return['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+ +d};
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)},dpr=g=>g.getTransform().a;
const cast=(g,c,b,x,y,f)=>{g.save();const D=dpr(g);g.shadowColor=c;g.shadowBlur=b*D;g.shadowOffsetX=x*D;g.shadowOffsetY=y*D;f();g.restore()};
const soil=(g,x,y,w,h,r,k)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);q.addColorStop(0,C.soil[0]);q.addColorStop(.45,C.soil[1]);q.addColorStop(1,C.soil[2]);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(40,50,30,.18)',34*k,3*k,14*k,f);cast(g,'rgba(40,40,20,.20)',5*k,1*k,2*k,f);g.strokeStyle='#fffefa';g.lineWidth=Math.max(1.2,2*k);g.stroke()};
const piece=(g,x,y,w,h,r,s,k)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,s.a);q.addColorStop(.4,s.a);q.addColorStop(1,s.b);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(84,58,22,.26)',5*k,1.2*k,2.6*k,f);cast(g,'rgba(84,58,22,.40)',1.2*k,.5*k,.9*k,f)};
const IMG={},load=()=>Promise.all(Object.entries(PHOTO).map(([k,s])=>new Promise(r=>{const i=new Image;i.onload=()=>{IMG[k]=i;r()};i.src=s})));
// a round photo with a fine white rim; o.k small on the far view
const disc=(g,ph,cx,cy,d,o={})=>{const f=()=>{g.fillStyle='#fffefb';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill()},rim=o.rim??2.2;if(o.sh!==0)cast(g,'rgba(50,40,15,.28)',o.far?1.5:6,o.far?.3:.8,o.far?.6:2.2,f);else f();const i=IMG[ph];if(!i)return;g.save();g.beginPath();g.arc(cx,cy,d/2-rim,0,7);g.clip();g.imageSmoothingQuality='high';const z=d-2*rim;if(o.two&&IMG[o.two]){g.save();g.beginPath();g.rect(cx-z/2,cy-z/2,z/2-.6,z);g.clip();g.drawImage(i,cx-z*.75,cy-z/2,z,z);g.restore();g.save();g.beginPath();g.rect(cx+.6,cy-z/2,z/2,z);g.clip();g.drawImage(IMG[o.two],cx-z*.25,cy-z/2,z,z);g.restore()}else g.drawImage(i,cx-z/2,cy-z/2,z,z);g.restore()};
const plus=(g,cx,cy,d)=>{cast(g,'rgba(50,40,15,.18)',5,.6,1.8,()=>{g.fillStyle='#f8faf5';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill()});g.strokeStyle=C.go;g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(cx-d*.15,cy);g.lineTo(cx+d*.15,cy);g.moveTo(cx,cy-d*.15);g.lineTo(cx,cy+d*.15);g.stroke()};
const rows=(g,b,q,s,x,w,y0,y1)=>{const pad=w*.13,W=2.1,ft=b.l,n=Math.round(ft*12/q.ir),step=(y1-y0)/n;g.fillStyle=s.m;q.at.forEach(i=>{const X=x+pad+(w-2*pad)*i/q.W;if(step<4){box(g,X-W/2,y0,W,y1-y0,W/2);g.fill();return}const L=step<9?step*.62:step*.56;for(let j=0;j<n;j++){box(g,X-W/2,y0+(j+.5)*step-L/2,W,L,W/2);g.fill()}})};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const T=(g,t,x,y,z,wt,c,al='center')=>{g.font=`${wt} ${z}px IS`;g.fillStyle=c;g.textAlign=al;g.fillText(t,x,y)};
const garden=(g,x,y,G)=>{const{beds,place,p,h,big,date}=G,n=beds.length,w=p*(G.ratio||.62),d=w,m=big?26:5.5,k=big?1:.5,on=place=='soil',gap=big?10:2.2,top=on?d+gap:0,W=n*p-(p-w)+2*m,H=h+top+2*m,r=place=='end'?w/2:big?9:3;
 soil(g,x,y,W,H,big?13:4.5,k);beds.forEach((b,i)=>{b.now.forEach(q=>q.ph=q.ph||PHN[q.v]);const q=b.now[0],two=b.now[1]&&b.now[1].ph,s=q?q.pick?S.pick:S.grow:S.open,X=x+m+i*p,cx=X+w/2,Y=y+m+top;
  piece(g,X,Y,w,h,r,s,k);if(on)q?disc(g,q.ph,cx,y+m+d/2,d,big?{}:{far:1,rim:.7}):big&&plus(g,cx,y+m+d/2,d);
  if(!big){if(q&&place=='end')disc(g,q.ph,cx,Y+w/2,w-1.4,{sh:0,rim:.6,two});return}const in0=place=='end'?w+4:0;if(place=='end')q?disc(g,q.ph,cx,Y+w/2,w-(w>55?8:6),{sh:0,rim:w>55?2:1.6,two}):plus(g,cx,Y+w/2,w-8);
  T(g,b.n,cx,Y+24+in0,15,640,C.num);b.now.forEach(q=>rows(g,b,q,s,X,w,Y+38+in0,Y+h-(place=='end'?26:16)));
  if(place=='above'){q?disc(g,q.ph,cx,y-46-d/2,d):plus(g,cx,y-46-d/2,d)}
  T(g,q?nameOf(q):'Open',cx,y-18,17,640,q?C.ink:C.go);
  T(g,q?q.pick?'Until '+day(q.last):'Pick '+day(q.first):b.next?'Until '+day(b.next):'All season',cx,y+H+28,15,q&&q.pick?640:500,q&&q.pick?C.go:C.ink);
  if(q){g.font='450 14px IS';let ty=y+H+48;b.now.forEach(q=>{g.font='450 14px IS';fit(g,VAR[q.v]||q.v,p-10).forEach(t=>{T(g,t,cx,ty,14,450,C.mut);ty+=17});ty+=5})}});return[W,H]};
// beds that lie level: the photo at the left end, words left and right
const level=(g,x,y,{beds,p,h})=>{const w=p*.66,m=22,W=h+2*m,H=beds.length*p-(p-w)+2*m;soil(g,x,y,W,H,13,1);beds.forEach((b,i)=>{b.now.forEach(q=>q.ph=q.ph||PHN[q.v]);const q=b.now[0],s=q?q.pick?S.pick:S.grow:S.open,Y=y+m+i*p,cy=Y+w/2,X=x+m;piece(g,X,Y,h,w,w/2,s,1);q?disc(g,q.ph,X+w/2,cy,w-6,{sh:0,rim:1.8}):plus(g,X+w/2,cy,w-6);T(g,b.n,X+w+14,cy+5,15,640,C.num);
 b.now.forEach(q=>{const x0=X+w+34,x1=X+h-w*.42,n=Math.round(b.l*12/q.ir),st=(x1-x0)/n;g.fillStyle=s.m;q.at.forEach(a=>{const yy=Y+w*.13+w*.74*a/q.W;if(st<4){box(g,x0,yy-.9,x1-x0,1.8,.9);g.fill()}else for(let j=0;j<n;j++){box(g,x0+(j+.2)*st,yy-1,st*.6,2,1);g.fill()}})});
 T(g,q?nameOf(q):'Open',x-16,cy-(q?3:-5),17,640,q?C.ink:C.go,'right');if(q){T(g,VAR[q.v]||q.v,x-16,cy+15,14,450,C.mut,'right');T(g,'Pick '+day(q.first),x+W+16,cy+5,15,500,C.ink,'left')}});return[W,H]};
const ground=(g,W,H)=>{g.fillStyle='#dbe5d9';g.fillRect(0,0,W,H);const bl=p=>cast(g,'#13241c14',18,0,3,()=>{g.fillStyle='#cfdbce';g.fill(new Path2D(p))});bl(`M0 0H${W}V26C${W*.86} 46 ${W*.74} 6 ${W*.6} 20S${W*.3} 48 ${W*.16} 22S${W*.04} 74 0 92Z`);bl(`M${W} ${H*.7}C${W*.97} ${H*.75} ${W*.965} ${H*.86} ${W*.95} ${H}H${W}Z`)};
