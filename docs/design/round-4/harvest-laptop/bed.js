// Copied from map-look/round-4/step-1-round-9/bed.js (the bed he kept). Changed for Harvest: QUIET, and in bed() the photo and number by o.today
// The planted bed. A pill bed on soil, a round photo set into its head, its number at the foot, each row of plants one flat soft strip.
// White is open: a bed, or a row of a bed. Green deepens from planting to the first picking; being picked is a clear step deeper.
// How near he is decides what shows: far = photo and green; garden = rows; close = every plant.
const C={soil:['#dccab1','#d6c09f','#c9b28e'],ink:'#1b2c23',mut:'#53655b',num:'#46504a',go:'#1f6b41'};
const OPEN={a:'#fafbf7',b:'#edf0ea'},PICK={a:'#93c7a0',b:'#80b790',m:'#5b9e75',h:'#c0e2c8',d:'#3f7d59'};
const NAME={'Onion (bulb)':'Onion','Cucumber (Vining)':'Cucumber','Seasoning Pepper':'Pepper','Tomatoes (Indeterminate)':'Tomatoes','Tomato (Cherry)':'Cherry tomatoes','Tomatoes (Grape)':'Grape tomatoes','Asian Eggplant':'Eggplant'};
const VAR={'Cuisse de Poulet Shallot':'Cuisse de Poulet','Glow Stix Sunrise Mix':'Glow Stix Sunrise','Aji Dulce 1':'Aji Dulce','Orange Sparky XSL F1':'Orange Sparky','Sunorange F1':'Sunorange','GrapeBurst F1':'GrapeBurst'};
const PHN={'Nabai Spring Pak Choi':'nabai','Orange Sparky XSL F1':'sparky','Sunorange F1':'sunorange','GrapeBurst F1':'grapeburst','Chameleon Kale':'chameleon'};
// inches one plant has spread at its first picking. Working figures for the drawing, not his record
const SPREAD={Lettuce:9.5,'Snap pea':9,Cucumber:14,'Bush bean':11,Onion:6,Shallot:6,Pepper:12,Carrots:6.5,Radish:4.5,Potato:14,Tomatoes:15,'Cherry tomatoes':15,'Grape tomatoes':15,Fennel:9,Kale:14,Eggplant:15,'Bok Choy':8};
const nameOf=q=>/Shallot/.test(q.v||'')?'Shallot':NAME[q.c]||q.c,day=s=>{const[,m,d]=s.split('-');return['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+ +d};
const hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),mix=(a,b,t)=>{a=hx(a);b=hx(b);return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')},rgba=(c,a)=>`rgba(${hx(c)},${a})`;
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)},dpr=g=>{const t=g.getTransform();return Math.hypot(t.a,t.b)};
const cast=(g,c,b,x,y,f)=>{g.save();const D=dpr(g);g.shadowColor=c;g.shadowBlur=b*D;g.shadowOffsetX=x*D;g.shadowOffsetY=y*D;f();g.restore()};
const T=(g,t,x,y,z,wt,c,al='center')=>{g.font=`${wt} ${z}px IS`;g.fillStyle=c;g.textAlign=al;g.fillText(t,x,y)};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const tone=b=>{const q=b.now[0];if(!q)return OPEN;if(b.now.some(q=>q.pick))return PICK;const t=Math.max(...b.now.map(q=>q.full));return{a:mix('#ebf4e8','#c2e3ca',t),b:mix('#e1eedf','#aed6b8',t),m:mix('#b3d4bc','#87ba97',t),h:mix('#f6fbf4','#e3f2e5',t),d:mix('#7fa98d','#5c9371',t)}};
// Harvest only: a bed not on today's list keeps its rows and its green, paler
const QUIET=b=>{const s=b.now[0]?tone({now:b.now.map(q=>({...q,pick:false,full:q.pick?.5:q.full*.5}))}):OPEN;return s};
const IMG={},load=()=>Promise.all(Object.entries(PHOTO).map(([k,s])=>new Promise(r=>{const i=new Image;i.onload=()=>{IMG[k]=i;r()};i.src=s})));
const soil=(g,x,y,w,h,r,k)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);q.addColorStop(0,C.soil[0]);q.addColorStop(.45,C.soil[1]);q.addColorStop(1,C.soil[2]);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(40,50,30,.18)',34*k,3*k,14*k,f);cast(g,'rgba(40,40,20,.20)',5*k,1*k,2*k,f);g.strokeStyle='#fffefa';g.lineWidth=Math.max(1.2,2*k);g.stroke()};
// the head of a bed: photo, two halves for two varieties, the crop's line icon where there is no photo, a plus where nothing grows
const head=(g,b,cx,cy,d,far)=>{const q=b.now[0];if(!q){if(far)return;g.fillStyle='#e9efe8';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill();g.strokeStyle=C.go;g.lineWidth=2;g.lineCap='round';const a=Math.min(9,d*.16);g.beginPath();g.moveTo(cx-a,cy);g.lineTo(cx+a,cy);g.moveTo(cx,cy-a);g.lineTo(cx,cy+a);g.stroke();return}
 const im=b.now.slice(0,2).map(q=>IMG[q.ph||PHN[q.v]]);if(!im[0]){g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.arc(cx,cy,d/2,0,7);g.fill();const k=KIND[nameOf(q)];if(k&&!far)icon(g,k,cx,cy+d*.29,d*.62);return}
 g.save();g.imageSmoothingQuality='high';g.beginPath();g.arc(cx,cy,d/2,0,7);g.clip();if(im[1])im.forEach((m,i)=>{g.save();g.beginPath();g.rect(i?cx+1:cx-d/2,cy-d/2,d/2-1,d);g.clip();g.drawImage(m,cx-d*(i?.25:.75),cy-d/2,d,d);g.restore()});else g.drawImage(im[0],cx-d/2,cy-d/2,d,d);g.restore();
 g.strokeStyle=far?'rgba(255,255,255,.85)':'rgba(20,45,30,.16)';g.lineWidth=far?1:1.2;g.beginPath();g.arc(cx,cy,d/2-.4,0,7);g.stroke()};
const lum=c=>{const[r,g,b]=hx(c).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b},far2=(a,b)=>{a=lum(a);b=lum(b);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
// the color of a strip: s.m laid over the bed as thin as asked, but never closer to the bed than LEAST
const LEAST=1.30,ink=(s,on,t,least=LEAST)=>{let c=mix(on,s.m,t);for(;far2(c,on)<least&&t<1;t+=.02)c=mix(on,s.m,t);for(let k=0;far2(c,on)<least&&k<1;k+=.02)c=mix(s.m,s.d,k);return c};
// rows. Each one a flat strip with round ends at its true place, all starting and ending on one line. From SHOWN px of bed width the plants show in it, each a flat round as wide as it has spread; single plants come in softly between SHOWN and 180 px; plants that have met close up into one row with a waved edge, as in the field
const SHOWN=100;let PLANTS='strip'; // dots = as sent before; wave; strip
const rows=(g,b,s,x,w,Y,h)=>{const W0=b.w*12,pad=w*.13,u=(w-2*pad)/W0,X=i=>x+pad+u*Math.min(W0,Math.max(0,i)),all=[...b.now.flatMap(q=>q.at),...b.free].sort((a,z)=>a-z),gap=all.length>1?u*Math.min(...all.slice(1).map((v,i)=>v-all[i])):w*.5,near=w>=SHOWN;
 const A=Y+w+(near?w*.09:7),E=Y+h-(near?w*.66:w*.80),spread=q=>(SPREAD[nameOf(q)]||8)*u*(.46+.54*q.full);
 const wide=q=>Math.min(spread(q),gap*.62,...q.at.map(i=>2*(Math.min(X(i)-x,x+w-X(i))-w*.085))),strip=(m,z)=>g.roundRect(m-z/2,A,z,E-A,z/2);
 g.fillStyle=`rgba(253,254,252,${s==PICK?.78:.78})`;g.beginPath();b.free.forEach(i=>strip(X(i),wide(b.now[0])));g.fill();
 b.now.forEach(q=>{const z=wide(q),n=Math.round(b.l*12/q.ir),t=(s==PICK?.56:.66)*(gap<w*.2?.9:1),sh=p=>{const f=g.createLinearGradient(0,Y,0,Y+h),l=LEAST+(z<4.5&&gap>6?.06:0),a=mix(s.a,ink(s,s.a,t,l),p),e=mix(s.b,ink(s,s.b,t,l),p);f.addColorStop(0,a);f.addColorStop(.4,a);f.addColorStop(1,e);return f},full=sh(1);let st=(E-A)/n;const plants=near&&st>=6;
  const r=z/2,over=Math.max(0,r-st/2),A2=A+over,met=plants&&spread(q)/u>=q.ir;
  if(!met&&!(plants&&PLANTS!=='dots')){g.fillStyle=plants?sh(Math.max(.54,Math.min(.88,.88-(w-SHOWN)/80*.34))):full;g.beginPath();q.at.forEach(i=>strip(X(i),z));g.fill()}if(!plants)return;
  st=(E-A-2*over)/n;g.fillStyle=full;const how=PLANTS;
  // wave: one flat strip a row, widest at each plant and slimmer between two, the slimmer the less they have spread. When they have met it is nearly straight
  if(how==='wave'||how==='strip'){const reach=Math.min(1,spread(q)/u/q.ir),waist=how==='strip'?1:.22+.62*reach*reach,grow=Math.max(0,Math.min(1,(w-SHOWN)/80)),lo=1-(1-waist)*grow;st=(E-A-2*r)/(n-1);g.beginPath();q.at.forEach(i=>{const m=X(i),a=A+r,z=E-r,R=y=>r*(lo+(1-lo)*(.5+.5*Math.cos((y-a)/st*2*Math.PI)));g.moveTo(m+r,a);for(let y=a;y<=z;y+=.5)g.lineTo(m+R(y),y);g.lineTo(m+r,z);g.arc(m,z,r,0,Math.PI);for(let y=z;y>=a;y-=.5)g.lineTo(m-R(y),y);g.lineTo(m-r,a);g.arc(m,a,r,Math.PI,2*Math.PI);g.closePath()});g.fill();return}
  if(!met){g.shadowColor=ink(s,s.a,t);g.shadowBlur=w*.017*dpr(g)}
  q.at.forEach(i=>{const m=X(i);g.beginPath();for(let j=0;j<n;j++){const y=A2+(j+.5)*st;g.moveTo(m+r,y);g.arc(m,y,r,0,7)}g.fill();if(met)g.fillRect(m-r*.80,A2+st/2,r*1.60,(n-1)*st)});g.shadowBlur=0})};
// one bed, head at the top. lie=1: it lies level, head to the left (turned as a whole; photo and number stay upright)
const bed=(g,b,x,y,w,h,o={})=>{const s=o.today&&!o.done?PICK:QUIET(b),far=o.far,k=far?.5:1;g.save();if(o.lie){g.translate(x,y+w);g.rotate(-Math.PI/2)}else g.translate(x,y);const up=(cx,cy,f)=>{g.save();g.translate(cx,cy);if(o.lie)g.rotate(Math.PI/2);f();g.restore()};
 const q=o.lie?g.createLinearGradient(w,0,0,0):g.createLinearGradient(0,0,0,h);q.addColorStop(0,s.a);q.addColorStop(.4,s.a);q.addColorStop(1,s.b);const f=()=>{g.fillStyle=q;box(g,0,0,w,h,w/2);g.fill()};cast(g,'rgba(84,58,22,.26)',5*k,1.2*k,2.6*k,f);cast(g,'rgba(84,58,22,.40)',1.2*k,.5*k,.9*k,f);
 const e=far?.7:w>100?8:w>50?4.5:3.5;up(w/2,w/2,()=>o.today&&head(g,b,0,0,w-2*e,far));if(!far){if(b.now[0])rows(g,b,s,0,w,0,o.lie?h-w*.1:h);up(w/2,h-w/2,()=>T(g,b.n,0,5.500,o.today?18:15,o.today?640:450,o.today?'#12382a':'#6b776f'))}g.restore()};
const when=b=>{const q=b.now[0];return q?q.pick?'Until '+day(q.last):'Pick '+day(q.first):b.next?'Until '+day(b.next):'All season'};
// a garden whose beds stand upright. Crop above, when and variety below; what neighbors share is said once
const garden=(g,x,y,{beds,p,h,ratio=.56,m=28,far,close})=>{const n=beds.length,w=p*ratio;if(far)m=5.5;const W=n*p-(p-w)+2*m,H=h+2*m,mid=(i,j)=>x+m+(i*p+j*p+w)/2;soil(g,x,y,W,H,far?5:16,far?.5:1);beds.forEach((b,i)=>bed(g,b,x+m+i*p,y+m,w,h,{far,close}));if(far)return[W,H];
 const run=(key,f)=>{for(let i=0,j;i<n;i=j+1){j=i;while(j+1<n&&key(beds[i])===key(beds[j+1]))j++;f(beds[i],i,j)}};
 run(b=>b.now[0]?nameOf(b.now[0]):'Open',(b,i,j)=>{const t=b.now[0]?nameOf(b.now[0]):'Open';T(g,t,mid(i,j),y-(close?40:18),18,640,b.now[0]?C.ink:C.go);if(j>i){const l=g.measureText(t).width/2+11,c=mid(i,j),Y=y-24;g.strokeStyle='rgba(27,44,35,.20)';g.lineWidth=1.2;g.lineCap='round';g.beginPath();[[mid(i,i)-w/2,c-l],[c+l,mid(j,j)+w/2]].forEach(([p,q])=>{if(q-p>6){g.moveTo(p,Y);g.lineTo(q,Y)}});g.stroke()}if(close&&b.now[0]){const q=b.now[0],k=q.at.length;T(g,`${k} row${k>1?'s':''}, plants ${q.ir} in. apart`,mid(i,j),y-18,15,450,C.mut)}});
 beds.forEach((b,i)=>{const on=b.now[0]&&b.now[0].pick;T(g,when(b),mid(i,i),y+H+29,15,on?640:500,on?C.go:C.ink)});
 run(b=>b.now.map(q=>q.v).join('|')||b.n,(b,i,j)=>{let ty=y+H+50;b.now.forEach(q=>{if(!q.v)return;g.font='450 14px IS';fit(g,VAR[q.v]||q.v,(j-i+1)*p-10).forEach(t=>{T(g,t,mid(i,j),ty,14,450,C.mut);ty+=17});ty+=5})});return[W,H]};
// a garden whose beds lie level
const level=(g,x,y,{beds,p,h,ratio=.62,m=24})=>{const w=p*ratio,W=h+2*m,H=beds.length*p-(p-w)+2*m;soil(g,x,y,W,H,16,1);beds.forEach((b,i)=>{const Y=y+m+i*p,cy=Y+w/2,q=b.now[0];bed(g,b,x+m,Y,w,h,{lie:1});if(q)T(g,VAR[q.v]||q.v,x-18,cy+5,14,450,C.mut,'right');T(g,when(b),x+W+18,cy+5,15,q&&q.pick?640:500,q&&q.pick?C.go:C.ink,'left')});const nm=b=>b.now[0]?nameOf(b.now[0]):'Open',L=x-170;for(let i=0,j;i<beds.length;i=j+1){j=i;while(j+1<beds.length&&nm(beds[j+1])==nm(beds[i]))j++;const a=y+m+i*p,z=y+m+j*p+w,c=(a+z)/2;T(g,nm(beds[i]),L,c+6,18,640,beds[i].now[0]?C.ink:C.go);if(j>i){g.strokeStyle='rgba(27,44,35,.20)';g.lineWidth=1.2;g.beginPath();g.moveTo(L,a);g.lineTo(L,c-20);g.moveTo(L,c+20);g.lineTo(L,z);g.stroke()}}
 return[W,H]};
const ground=(g,W,H)=>{const q=g.createLinearGradient(0,0,W*.4,H);q.addColorStop(0,'#dfe8dd');q.addColorStop(1,'#d6e1d4');g.fillStyle=q;g.fillRect(0,0,W,H)};
