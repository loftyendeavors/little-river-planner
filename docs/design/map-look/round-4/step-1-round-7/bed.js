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
const disc=(g,ph,cx,cy,d,o={})=>{const f=()=>{g.fillStyle='#fffefb';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill()},rim=o.rim??2.2;if(o.sh!==0)cast(g,'rgba(50,40,15,.28)',o.far?1.5:6,o.far?.3:.8,o.far?.6:2.2,f);else f();const i=IMG[ph];if(!i)return;g.save();g.beginPath();g.arc(cx,cy,d/2-rim,0,7);g.clip();g.imageSmoothingQuality='high';const z=d-2*rim;if(o.two&&IMG[o.two]){g.save();g.beginPath();g.rect(cx-z/2,cy-z/2,z/2-.6,z);g.clip();g.drawImage(i,cx-z*.75,cy-z/2,z,z);g.restore();g.save();g.beginPath();g.rect(cx+.6,cy-z/2,z/2,z);g.clip();g.drawImage(IMG[o.two],cx-z*.25,cy-z/2,z,z);g.restore()}else g.drawImage(i,cx-z/2,cy-z/2,z,z);g.restore();if(o.rim===0){g.save();g.strokeStyle='rgba(20,45,30,.16)';g.lineWidth=1.2;g.beginPath();g.arc(cx,cy,d/2-.5,0,7);g.stroke();g.restore()}};
const plus=(g,cx,cy,d)=>{g.fillStyle='#e9efe8';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill();g.strokeStyle=C.go;g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(cx-d*.15,cy);g.lineTo(cx+d*.15,cy);g.moveTo(cx,cy-d*.15);g.lineTo(cx,cy+d*.15);g.stroke()};
// how wide one plant has grown, inches, at first picking. Working figures for the drawing, not his record
const SPREAD={Lettuce:9.5,'Snap pea':9,Cucumber:15,'Bush bean':11,Onion:6,Shallot:6,Pepper:12,Carrots:6.5,Radish:4.5,Potato:15};
let LOOK='canopy';
const rgba=(c,a)=>{const h=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return`rgba(${h},${a})`};
// Rows. At garden size a row is one smooth shape, at its true place across the bed; its ends follow the round photo above and the round foot below.
// Come closer (close=1) and the plants stand in it, one by one, at their true spacing.
const rows=(g,b,q,s,x,w,Y,h,close)=>{const pad=w*(LOOK=='line'?.17:.15),u=(w-2*pad)/q.W,cx=x+w/2,X=i=>x+pad+u*i,gap=q.at.length>1?u*(q.at[1]-q.at[0]):w*.5,R0=w/2+w*.10,R1=w*.40,top=Y+w/2,bot=Y+h-w/2,arc=(R,dx)=>Math.sqrt(Math.max(0,R*R-dx*dx));
 const full=.5+.5*q.full,wd={ribbon:Math.min((SPREAD[nameOf(q)]||8)*u*full,gap*.56,w*.17),light:Math.min((SPREAD[nameOf(q)]||8)*u*full,gap*.56,w*.17),furrow:0,line:close?1.6:w*.030}[LOOK];
 if(LOOK=='furrow'){const c=document.createElement('canvas'),D=dpr(g),W=Math.ceil(w),H=Math.ceil(h);c.width=W*D;c.height=H*D;const k=c.getContext('2d');k.scale(D,D);k.translate(-x,-Y);const half=Math.min(gap/2,w*.17);
  q.at.forEach(i=>{const m=X(i),z=k.createLinearGradient(m-half,0,m+half,0);[[0,s.d,.30],[.22,s.d,.10],[.42,s.h,.75],[.58,s.h,.45],[.80,s.d,.08],[1,s.d,.30]].forEach(([p,c,a])=>z.addColorStop(p,rgba(c,a*(q.at.length==1&&(p==0||p==1)?0:1))));k.fillStyle=z;const dx=m-cx,a=top+arc(R0,Math.min(Math.abs(dx),R0*.98)),e=bot-arc(R1,Math.min(Math.abs(dx),R1*.98))+w*.05;k.fillRect(m-half,a,2*half,e-a)});
  k.globalCompositeOperation='destination-in';const f=k.createLinearGradient(0,top+R0*.6,0,bot-R1*.5);f.addColorStop(0,'rgba(0,0,0,0)');f.addColorStop(.06,'#000');f.addColorStop(.95,'#000');f.addColorStop(1,'rgba(0,0,0,0)');k.fillStyle=f;k.fillRect(x-9,Y-9,w+18,h+18);g.drawImage(c,x,Y,W,H);return}
 q.at.forEach(i=>{const m=X(i),dx=m-cx,a=top+arc(R0,dx),e=bot-arc(R1,dx);const z=g.createLinearGradient(m-wd/2,0,m+wd/2,0);if(LOOK=='ribbon'){z.addColorStop(0,rgba(s.m,.62));z.addColorStop(1,rgba(s.m,.80));g.fillStyle=z}else if(LOOK=='light'){z.addColorStop(0,rgba(s.h,.95));z.addColorStop(1,rgba(s.h,.72));g.fillStyle=z}else g.fillStyle=rgba(s.d,close?.38:.66);box(g,m-wd/2,a,wd,e-a,wd/2);g.fill();
  if(close){const A=top+R0,E=bot-R1,n=Math.round(b.l*12/q.ir),st=(E-A)/n;if(st<5.5)return;const S0=(SPREAD[nameOf(q)]||8)*u*full,r=LOOK=='line'?Math.min(S0*.34,st*.36,gap*.28):Math.min(wd*.33,st*.33);g.fillStyle=LOOK=='ribbon'?rgba(s.h,.95):LOOK=='light'?s.m:mix(s.m,s.d,.35);// one line of plants across the bed, whatever its rows' ends do
 for(let j=0;j<n;j++){g.beginPath();g.arc(m,A+(j+.5)*st,r,0,7);g.fill()}}})};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const T=(g,t,x,y,z,wt,c,al='center')=>{g.font=`${wt} ${z}px IS`;g.fillStyle=c;g.textAlign=al;g.fillText(t,x,y)};
// near: the pale green deepens from planting day to the first picking; picking itself stays a clear step deeper
const mix=(a,b,t)=>{const h=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));a=h(a);b=h(b);return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
const PICK={a:'#8ec29b',b:'#7cb38c',m:'#589a70',h:'#b4dabc',d:'#2f6b48'};
const tone=(b,near)=>{const q=b.now[0];if(!q)return S.open;if(q.pick)return near?PICK:S.pick;if(!near)return S.grow;const t=Math.max(...b.now.map(q=>q.full));return{a:mix('#eaf3e7','#bcdbc2',t),b:mix('#dfecdd','#abcfb3',t),m:mix('#aed0b7','#82b692',t),h:mix('#fbfdf9','#e0f0e2',t),d:mix('#6f9a7e','#4d8262',t)}};
const garden=(g,x,y,G)=>{const{beds,p,h,big,num='foot',merge=1,near=0}=G,n=beds.length,w=p*(G.ratio||.56),m=G.m||(big?28:5.5),k=big?1:.5,W=n*p-(p-w)+2*m,H=h+2*m,r=w/2,mid=(i,j)=>x+m+(i*p+j*p+w)/2;
 soil(g,x,y,W,H,big?16:5,k);beds.forEach((b,i)=>{b.now.forEach(q=>q.ph=q.ph||PHN[q.v]);const q=b.now[0],two=b.now[1]&&b.now[1].ph,s=tone(b,near),X=x+m+i*p,cx=X+w/2,Y=y+m;piece(g,X,Y,w,h,r,s,k);
  if(!big){if(q)disc(g,q.ph,cx,Y+w/2,w-1.2,{sh:0,rim:.6,two});return}
  const e=w>100?7:w>50?4:3;q?disc(g,q.ph,cx,Y+w/2,w-2*e,{sh:0,rim:0,two}):plus(g,cx,Y+w/2,w-2*e);
  const foot=num=='foot';T(g,b.n,cx,foot?Y+h-w/2+5.500:Y+w+20,15,640,q&&q.pick?'#1d4a32':C.num);b.now.forEach(q=>rows(g,b,q,s,X,w,Y,h,G.close))});
 if(!big)return[W,H];const same=(a,b)=>merge&&(a.now[0]?b.now[0]&&nameOf(a.now[0])==nameOf(b.now[0]):!b.now[0]),sv=(a,b)=>merge&&a.now[0]&&b.now[0]&&!a.now[1]&&a.now[0].v==b.now[0].v;
 for(let i=0,j;i<n;i=j+1){j=i;while(j+1<n&&same(beds[i],beds[j+1]))j++;const q=beds[i].now[0];T(g,q?nameOf(q):'Open',mid(i,j),y-18,18,640,q?C.ink:C.go)}
 beds.forEach((b,i)=>{const q=b.now[0];T(g,q?q.pick?'Until '+day(q.last):'Pick '+day(q.first):b.next?'Until '+day(b.next):'All season',mid(i,i),y+H+29,15,q&&q.pick?640:500,q&&q.pick?C.go:C.ink)});
 for(let i=0,j;i<n;i=j+1){j=i;while(j+1<n&&sv(beds[i],beds[j+1]))j++;let ty=y+H+50;beds[i].now.forEach(q=>{g.font='450 14px IS';fit(g,VAR[q.v]||q.v,(j-i+1)*p-10).forEach(t=>{T(g,t,mid(i,j),ty,14,450,C.mut);ty+=17});ty+=5})}return[W,H]};
// beds that lie level: the photo at the left end, words left and right
const level=(g,x,y,{beds,p,h})=>{const w=p*.66,m=22,W=h+2*m,H=beds.length*p-(p-w)+2*m;soil(g,x,y,W,H,13,1);beds.forEach((b,i)=>{b.now.forEach(q=>q.ph=q.ph||PHN[q.v]);const q=b.now[0],s=q?q.pick?S.pick:S.grow:S.open,Y=y+m+i*p,cy=Y+w/2,X=x+m;piece(g,X,Y,h,w,w/2,s,1);q?disc(g,q.ph,X+w/2,cy,w-6,{sh:0,rim:1.8}):plus(g,X+w/2,cy,w-6);T(g,b.n,X+w+14,cy+5,15,640,C.num);
 b.now.forEach(q=>{const x0=X+w+34,x1=X+h-w*.42,n=Math.round(b.l*12/q.ir),st=(x1-x0)/n;g.fillStyle=s.m;q.at.forEach(a=>{const yy=Y+w*.13+w*.74*a/q.W;if(st<4){box(g,x0,yy-.9,x1-x0,1.8,.9);g.fill()}else for(let j=0;j<n;j++){box(g,x0+(j+.2)*st,yy-1,st*.6,2,1);g.fill()}})});
 T(g,q?nameOf(q):'Open',x-16,cy-(q?3:-5),17,640,q?C.ink:C.go,'right');if(q){T(g,VAR[q.v]||q.v,x-16,cy+15,14,450,C.mut,'right');T(g,'Pick '+day(q.first),x+W+16,cy+5,15,500,C.ink,'left')}});return[W,H]};
const ground=(g,W,H)=>{const q=g.createLinearGradient(0,0,W*.4,H);q.addColorStop(0,'#dfe8dd');q.addColorStop(1,'#d6e1d4');g.fillStyle=q;g.fillRect(0,0,W,H)};
