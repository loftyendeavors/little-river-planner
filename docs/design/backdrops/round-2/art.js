// Original backdrops, drawn by rule. Each: (W,H,dpr,opt) → canvas. Nothing here is traced from a picture.
const TAU=2*Math.PI, clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)), css=(c,a=1)=>`rgba(${c.map(v=>Math.round(v)).join(',')},${a})`, blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const ramp=(list,t)=>{const n=list.length-1,x=clamp(t)*n,i=Math.min(n-1,Math.floor(x));return blend(list[i],list[i+1],x-i)};
function rnd(seed){let s=seed;const n=()=>(s=s*16807%2147483647)/2147483647;n();return{n,f:(a,b)=>a+(b-a)*n()}}
function noise(seed){const r=rnd(seed),p=Array.from({length:512},()=>r.n());const g=(i,j)=>p[((i*73856093)^(j*19349663))&511];
 return(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return mix(mix(g(i,j),g(i+1,j),a),mix(g(i,j+1),g(i+1,j+1),a),b)*2-1}}
function sheet(W,H,dpr){const c=document.createElement('canvas');c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);const g=c.getContext('2d');g.scale(dpr,dpr);return[c,g]}
/** a stroke whose thickness changes along it: pts [x,y,w] */
function brush(g,pts){const n=pts.length;if(n<2)return;const L=[],R=[];for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,w=pts[i][2]/2;L.push([pts[i][0]-dy/l*w,pts[i][1]+dx/l*w]);R.push([pts[i][0]+dy/l*w,pts[i][1]-dx/l*w])}
 g.beginPath();g.moveTo(...L[0]);for(const p of L)g.lineTo(...p);for(const p of R.reverse())g.lineTo(...p);g.closePath();g.fill()}
function grain(c,much,seed){const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height),a=d.data,r=rnd(seed);for(let i=0;i<a.length;i+=4){const k=(r.n()-.5)*much;a[i]+=k;a[i+1]+=k;a[i+2]+=k}g.putImageData(d,0,0)}

function swell(W,H,dpr,o={}){
 const [c,g]=sheet(W,H,dpr),z=W<600?.62:1,R=rnd(o.seed||12),far=rgb(o.far||'#3f8f7f'),near=rgb(o.near||'#08332d'),ink=rgb(o.ink||'#e6efdf');
 const N=W<600?15:12,wob=noise(5);
 g.fillStyle=css(far);g.fillRect(0,0,W,H);
 for(let i=0;i<N;i++){
  const t=i/(N-1),base=mix(-H*.02,H*1.10,Math.pow(t,1.22)),amp=mix(13,47,t)*z,len=mix(330,760,t)*z,ph=R.f(0,TAU),ph2=R.f(0,TAU),ph3=R.f(0,TAU),gap=(mix(H*.055,H*.17,t));
  const waves=[[amp,len,ph],[amp*.42,len*.57,ph2],[amp*.6,len*1.9,ph3]];
  // the shape of the water, `d` below its face: the wave dies away with depth, its crests lean to the right
  const at=(u,d)=>{let x=u,y=base+d*1;for(const[a,l,p]of waves){const k=TAU/l,e=a*Math.exp(-k*d*.75),q=k*u+p;x-=.82*e*Math.sin(q)-.35*e*Math.cos(q);y-=e*Math.cos(q)}return[x,y]};
  const crest=u=>{let s=0,m=0;for(const[a,l,p]of waves){s+=a*Math.cos(TAU/l*u+p);m+=a}return s/m};
  const us=[];for(let u=-160;u<=W+160;u+=5)us.push(u);
  const body=blend(far,near,Math.pow(t,.8)),deep=blend(body,near,.55);
  g.beginPath();us.forEach((u,j)=>{const p=at(u,0);j?g.lineTo(...p):g.moveTo(...p)});g.lineTo(W+200,H+300);g.lineTo(-200,H+300);g.closePath();
  g.save();g.shadowColor=css(near,o.shade??.5);g.shadowBlur=26*z*dpr;g.shadowOffsetY=-7*z*dpr;
  const f=g.createLinearGradient(0,base-amp,0,base+gap*1.7);f.addColorStop(0,css(blend(body,ink,o.glow??.10)));f.addColorStop(.35,css(body));f.addColorStop(1,css(deep));g.fillStyle=f;g.fill();g.restore();
  // lines cut along it, thin in the hollow and thick where the light meets the crest
  const step=mix(5.2,11,t)*z*(o.open||1),rows=Math.ceil((gap+amp*2.2)/step);
  for(let r=1;r<rows;r++){
   const d=r*step*(1+.012*r),off=R.f(0,900);let run=[];const flush=()=>{if(run.length>5){const n=run.length;run.forEach((p,j)=>{p[2]*=Math.min(1,j/9,(n-1-j)/9)});brush(g,run)}run=[]};
   const fade=1-ease(.3,1,r/rows)*.72;g.fillStyle=css(ink,(o.line||.62)*fade);
   for(const u of us){const p=at(u,d+wob(u/140+off,r)*step*.28),cr=crest(u),w=(mix(.7,1.7,t)*(.35+.75*clamp(.5+cr*.75))+.5*wob(u/60+off,3.3))*z*1.25;
    if(wob(u/190+off*.7,r*.31)+cr*.5<-.42||w<.18){flush();continue}run.push([p[0],p[1],w])}
   flush()}
  // the crest itself: a white edge that swells on the side the light comes from
  const e=us.map(u=>{const p=at(u,0),cr=clamp((crest(u)-.12)/.75),slope=clamp(.5-1.1*(at(u+6,0)[1]-at(u-6,0)[1])/14);return[p[0],p[1]+(1+cr*slope*mix(5,13,t)*z)/2,1.1*z+cr*(.25+.75*slope)*mix(5,13,t)*z]});
  g.fillStyle=css(ink,(o.edge||.9));brush(g,e);
  for(let k=1;k<4;k++){const q=us.map(u=>{const cr=clamp((crest(u+k*len*.02)-.30)/.6),slope=clamp(.55-1.1*(at(u+6,0)[1]-at(u-6,0)[1])/14),p=at(u,step*k*1.25*(1+.5*cr));return[p[0],p[1],cr*(.25+.75*slope)*mix(4.4,9.5,t)*z*(1-k*.24)]});let run=[];g.fillStyle=css(ink,(.88-.12*k)*(o.streak??1));for(const p of q){if(p[2]<.25){if(run.length>3)brush(g,run);run=[]}else run.push(p)}if(run.length>3)brush(g,run)}
  }
 return c}

function pads(W,H,dpr,o={}){
 const [c,g]=sheet(W,H,dpr),z=W<600?.62:1,R=rnd(o.seed||7),n1=noise(3),n2=noise(9);
 const water=(o.water||['#062b2c','#0e4a49']).map(rgb),leaf=(o.leaf||['#0b4030','#15603f','#2b8350','#62a959','#a9cf6d']).map(rgb),vein=rgb(o.veins||'#d9ebc8'),big=o.big||1,sh=o.shadow||'rgba(2,24,22,.62)';
 const w=g.createLinearGradient(0,0,W*.4,H);w.addColorStop(0,css(water[1]));w.addColorStop(1,css(water[0]));g.fillStyle=w;g.fillRect(0,0,W,H);
 // the open water: one bend across the page
 const mid=y=>{const t=y/H;return W*(.66-.36*t+.115*Math.sin(t*5.6+.2)+.03*Math.sin(t*12))},half=y=>W*(W<600?.12:.042)*(1+.45*Math.sin(y/H*4+1.2))+14*z;
 const slant=(x,y)=>Math.abs(x-mid(y))/1.25-half(y);
 for(let i=0;i<46;i++){const y0=H*i/46+R.f(-8,8),l=R.f(30,130)*z,x0=mid(y0)+R.f(-1,1)*half(y0);g.fillStyle=css(vein,.10);const p=[];for(let s=0;s<=20;s++){const q=s/20;p.push([x0+(q-.5)*l,y0+3*Math.sin(q*7+i),1.5*z*Math.sin(Math.PI*q)])}brush(g,p)}
 const all=[];for(let tries=0;tries<26000&&all.length<2600;tries++){
    const x=R.f(-60,W+60),y=R.f(-60,H+60),bg=.5+.5*n1(x/260/z,y/260/z),r=(tries<2600?mix(38,82,Math.pow(clamp(bg+R.f(-.25,.25)),1.3)):R.f(o.least||11,34))*z*big,s=slant(x,y);
  if(s<r*.72)continue;const crowd=r>36*z?.74:.80;let ok=true;for(const q of all)if((q.x-x)**2+(q.y-y)**2<((q.r+r)*crowd)**2){ok=false;break}
  if(ok)all.push({x,y,r,s})}
 all.sort((a,b)=>a.r-b.r||a.y-b.y);
 for(const q of all){
  const{x,y,r}=q,turn=R.f(0,TAU),tone=clamp(.40+(o.range??1)*(.36*n2(x/330/z,y/330/z)+R.f(-.16,.16)+.10*(r/(82*z))-.12*(y/H))),col=ramp(leaf,tone),lx=-.34,ly=-.42;
  const rim=a=>r*(1+.030*Math.sin(3*a+turn)+.022*Math.sin(7*a+turn*2)+.012*Math.sin(13*a)),cut=.035+.05*R.n(),shape=()=>{g.beginPath();g.moveTo(x+Math.cos(turn)*r*.10,y+Math.sin(turn)*r*.10);for(let k=0;k<=72;k++){const a=turn+cut+(TAU-2*cut)*k/72,q=rim(a);g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath()};
  g.save();shape();g.shadowColor=sh;g.shadowBlur=.28*r*dpr;g.shadowOffsetX=.07*r*dpr;g.shadowOffsetY=.15*r*dpr;
  const f=g.createRadialGradient(x+lx*r,y+ly*r,r*.05,x,y,r*1.15);f.addColorStop(0,css(blend(col,leaf[4],.22)));f.addColorStop(.6,css(col));f.addColorStop(1,css(blend(col,leaf[0],.42)));g.fillStyle=f;g.fill();g.restore();
  g.save();shape();g.clip();
  const ribs=Math.max(9,Math.round(r/z/3.1)),hx=x+Math.cos(turn)*r*.10,hy=y+Math.sin(turn)*r*.10;
  for(let k=0;k<ribs;k++){const a=turn+cut+(TAU-2*cut)*(k+.5)/ribs,len=rim(a)*.97,light=.20+.30*clamp(.5-.5*(Math.cos(a)*.6+Math.sin(a)*.8));g.fillStyle=css(vein,light*(o.vein||1));const p=[];for(let s=0;s<=10;s++){const q=s/10,b=a+.10*Math.sin(q*3+k)*q;p.push([hx+Math.cos(b)*len*q,hy+Math.sin(b)*len*q,mix(1.5,.45,q)*z*clamp(r/(40*z),.55,1.25)])}brush(g,p);
   if(r>30*z){for(const side of[-1,1]){const p2=[];for(let s=0;s<=6;s++){const q=.58+.40*s/6,b=a+side*(s/6)*(TAU/ribs)*.36;p2.push([hx+Math.cos(b)*len*q,hy+Math.sin(b)*len*q,.62*z])}brush(g,p2)}}}
  g.restore();
  g.save();shape();g.lineWidth=1.1*z;const e=g.createLinearGradient(x-r*.7,y-r*.7,x+r*.7,y+r*.7);const ed=o.rim??1;e.addColorStop(0,css(vein,.62*ed));e.addColorStop(.5,css(vein,.14*ed));e.addColorStop(1,css(vein,.04*ed));g.strokeStyle=e;g.stroke();g.restore()}
 if(o.boat!==0){const by=H*(o.boat||.30),bx=mid(by),a=Math.atan2(8,mid(by+8)-mid(by));g.save();g.translate(bx,by);g.rotate(a);g.scale(z,z);
  for(const k of[1,2,3]){g.strokeStyle=css(vein,.24/k);g.lineWidth=1.2;g.beginPath();g.moveTo(-30-k*16,-6-k*7);g.quadraticCurveTo(-8,-3-k*2,24,0);g.quadraticCurveTo(-8,3+k*2,-30-k*16,6+k*7);g.stroke()}
  g.save();g.shadowColor='rgba(0,16,16,.7)';g.shadowBlur=12*dpr;g.shadowOffsetX=4*dpr;g.shadowOffsetY=8*dpr;const hull=()=>{g.beginPath();g.moveTo(40,0);g.quadraticCurveTo(12,-11,-34,-5.5);g.lineTo(-36,5.5);g.quadraticCurveTo(12,11,40,0);g.closePath()};hull();g.fillStyle='#a9743f';g.fill();g.restore();
  g.save();g.scale(.84,.72);hull();g.fillStyle='#5e3b20';g.fill();g.restore();g.fillStyle='#c79257';for(const x of[-18,2,20])g.fillRect(x,-6.2+Math.abs(x)*.04,3.4,12.4-Math.abs(x)*.08);
  g.strokeStyle='#dcc08c';g.lineWidth=1.8;g.beginPath();g.moveTo(-14,3);g.lineTo(-46,21);g.stroke();
  g.fillStyle='#1c3b45';g.beginPath();g.ellipse(-12,0,7,8.4,0,0,TAU);g.fill();g.fillStyle='#f1e3b4';g.beginPath();g.arc(-11,0,6.6,0,TAU);g.fill();g.strokeStyle='#c9b06f';g.lineWidth=.8;for(const r of[2.2,4.4]){g.beginPath();g.arc(-11,0,r,0,TAU);g.stroke()}g.restore()}
 return c}

function valley(W,H,dpr,o={}){
 const[c,g]=sheet(W,H,dpr),z=W<600?.62:1,R=rnd(o.seed||31),n1=noise(6);
 const P=(o.leaf||['#0e4634','#1f6a47','#3f8c52','#79ad58','#b9cf74']).map(rgb),mist=rgb(o.mist||'#bfdcc9'),ink=rgb(o.ink||'#f0f4d8'),dark=rgb(o.dark||'#0a3529'),wa=(o.water||['#bfe0dc','#5fa6a3']).map(rgb),say=o.say??1,vary=o.vary??1;
 const top=H*.168,mid=y=>{const t=clamp((y-top)/(H-top),0,1.3);return W*(.60+.17*Math.sin(t*6.4+.6)*Math.pow(t,.55)-.10*t)},half=y=>{const t=clamp((y-top)/(H-top),0,1.3);return(4+74*Math.pow(t,1.3))*z};
 const s=g.createLinearGradient(0,0,0,H*.3);s.addColorStop(0,css(blend(mist,ink,o.sky??.45)));s.addColorStop(1,css(mist));g.fillStyle=s;g.fillRect(0,0,W,H);
 // hills far off
 for(let i=0;i<4;i++){const y0=H*(.055+.035*i);g.beginPath();g.moveTo(-9,H);for(let x=-9;x<=W+9;x+=6)g.lineTo(x,y0+26*n1(x/210+i*9,i*3.3)+9*n1(x/70,i*5));g.lineTo(W+9,H);g.closePath();g.fillStyle=css(blend(mist,P[1],.12+.13*i));g.fill()}
 const wg=g.createLinearGradient(0,top,0,H);wg.addColorStop(0,css(wa[0]));wg.addColorStop(1,css(wa[1]));g.beginPath();for(let y=top;y<=H+20;y+=5)g.lineTo(mid(y)-half(y)*1.3,y);for(let y=H+20;y>=top;y-=5)g.lineTo(mid(y)+half(y)*1.3,y);g.closePath();g.fillStyle=wg;g.fill();
 for(let i=0;i<150;i++){const y0=mix(top,H*1.02,Math.pow(R.n(),.75)),k=R.f(-.95,.95),L=mix(20,150,(y0-top)/(H-top))*z,q=[];for(let j=0;j<=22;j++){const y=y0+L*j/22;q.push([mid(y)+k*half(y),y,mix(.8,2.4,(y-top)/(H-top))*z*Math.sin(Math.PI*j/22)])}g.fillStyle=css(i%3?ink:P[1],(i%3?.55:.25)*say);brush(g,q)}
 const N=19;for(let i=0;i<N;i++){const t=i/(N-1),side=i%2?1:-1,yb=mix(H*.17,H*1.22,Math.pow(t,1.22)),rise=mix(34,215,t)*z*R.f(.8,1.2),lenW=W*R.f(.5,.75),seed=R.f(0,99);
  const face=x=>{const m=mid(yb)+side*half(yb)*.96,away=side*(x-m)/lenW;return away<0?yb:yb-rise*Math.sin(Math.min(away*2.3,1.9))*ease(-.06,.30,away)*(1+.10*n1(x/160/z,seed))-rise*.12*n1(x/85/z+seed,3)*Math.min(1,away*6)};
  const xs=[];for(let x=-20;x<=W+20;x+=4)if(side*(x-mid(yb)-side*half(yb)*.96)>=-2)xs.push(x);if(xs.length<3)continue;const bank=y=>mid(y)+side*half(y)*(1+.12*n1(y/60/z,seed)),shape=()=>{g.beginPath();const road=[];for(let y=yb;y<=H+40;y+=5)road.push([bank(y),y]);const line=xs.map(x=>[x,face(x)]);if(side>0){g.moveTo(...line[0]);line.forEach(p=>g.lineTo(...p));g.lineTo(W+60,H+60);road.reverse().forEach(p=>g.lineTo(...p))}else{g.moveTo(-60,H+60);line.forEach(p=>g.lineTo(...p));road.forEach(p=>g.lineTo(...p))}g.closePath()};
  const tone=clamp((o.tone??.30)+R.f(-.18,.42)*vary-.10*t),col=blend(ramp(P,tone),mist,.34*(1-t)*(1-t));g.save();shape();g.shadowColor=css(dark,o.shade??.45);g.shadowBlur=20*z*dpr*t+4;g.shadowOffsetY=-5*z*dpr*t;const f=g.createLinearGradient(0,yb-rise,0,yb+rise*.7);f.addColorStop(0,css(blend(col,P[4],.34)));f.addColorStop(.5,css(col));f.addColorStop(1,css(blend(col,P[0],.55)));g.fillStyle=f;g.fill();g.restore();
  g.save();shape();g.clip();
  // its fields: each lies between two lines that run down the hill, and has a way of its own to be worked
  const bend=(x,d)=>x+side*d*.55*Math.sin(d/rise*1.2+seed)+d*.2,cuts=[xs[0]-60];while(cuts[cuts.length-1]<xs[xs.length-1]+160)cuts.push(cuts[cuts.length-1]+R.f(130,300)*z*mix(.5,1.15,t));
  for(let k=0;k<cuts.length-1;k++){const a=cuts[k],b=cuts[k+1],kind=Math.floor(R.f(0,4.6)),D=rise*2.1,q=(x,d)=>[bend(x,d),face(clamp(x,xs[0],xs[xs.length-1]))+d],ftone=blend(ramp(P,clamp(tone+R.f(-.26,.26)*vary)),mist,.34*(1-t)*(1-t));
   g.save();g.beginPath();for(let x=a;x<=b;x+=6)g.lineTo(...q(x,-3));for(let d=0;d<=D;d+=8)g.lineTo(...q(b,d));for(let x=b;x>=a;x-=6)g.lineTo(...q(x,D));for(let d=D;d>=0;d-=8)g.lineTo(...q(a,d));g.closePath();const f2=g.createLinearGradient(0,yb-rise,0,yb+rise*.8);f2.addColorStop(0,css(blend(ftone,P[4],.35)));f2.addColorStop(1,css(blend(ftone,P[0],.5)));g.fillStyle=f2;g.fill();g.clip();
   const u=mix(3.6,11,t)*z,thin=mix(.7,1.9,t)*z;
   if(kind===0||kind===4){g.fillStyle=css(ink,.42*say);for(let d=u;d<D;d+=u*(1+d/D*.5)){const p=[];for(let x=a-6;x<=b+6;x+=7){const e=q(x,d);p.push([e[0],e[1],thin*(.7+.5*n1(x/30,d))])}brush(g,p)}}
   else if(kind===1){g.fillStyle=css(dark,.34*say);for(let x=a;x<b;x+=u*1.25){const p=[];for(let d=0;d<=D;d+=9){const e=q(x,d);p.push([e[0],e[1],thin*1.35])}brush(g,p)}}
   else if(kind===2){for(let d=u;d<D;d+=u*1.35)for(let x=a+(Math.round(d/u)%2)*u*.7;x<b;x+=u*1.5){const e=q(x,d);g.fillStyle=css(dark,.40*say);g.beginPath();g.arc(e[0]+u*.14,e[1]+u*.18,u*.46,0,TAU);g.fill();g.fillStyle=css(blend(ftone,P[4],.55*say));g.beginPath();g.arc(e[0],e[1],u*.40,0,TAU);g.fill()}}
   else{g.fillStyle=css(ink,.45*say);for(let d=u*.8;d<D;d+=u*.8)for(let x=a+R.f(0,u);x<b;x+=u*1.7){const e=q(x+R.f(-1,1),d);brush(g,[[e[0]-u*.34,e[1],.2],[e[0],e[1]-u*.05,thin],[e[0]+u*.34,e[1],.2]])}}
   g.restore();const hedge=[];for(let d=-2;d<=D;d+=7){const e=q(a,d);hedge.push([e[0],e[1],mix(1.6,5,t)*z*(1+.5*n1(d/9,k))])}g.fillStyle=css(dark,.62*say);brush(g,hedge)}
  g.restore();
  const edge=xs.map(x=>[x,face(x)+1,mix(1,2.8,t)*z*(.7+.5*n1(x/40,seed))]);g.fillStyle=css(ink,.72*say);brush(g,edge);
  const shore=[];for(let y=yb;y<=H+40;y+=6)shore.push([bank(y),y,mix(1,3.4,(y-top)/(H-top))*z]);g.fillStyle=css(ink,.6*say);brush(g,shore)}
 return c}


// the three as they are offered: dark for the Map, pale for every other page
const QUIET={
 pads:{fn:pads,strength:.60,dim:.86,dark:{leaf:['#0f4335','#14503c','#1c6147','#2a7351','#3f875b'],water:['#0a3633','#0f4541'],veins:'#bcdcb8',vein:.46,rim:.45,big:1.3,least:20,range:.72,shadow:'rgba(2,24,22,.42)',boat:.30},
  pale:{leaf:['#c3d5cb','#cddcd3','#d7e4db','#e0eae2','#e8f0e8'],water:['#cfdfdb','#d8e5e1'],veins:'#ffffff',vein:.95,rim:.8,big:1.3,least:20,range:.8,shadow:'rgba(60,100,85,.20)',boat:0}},
 valley:{fn:valley,strength:.55,dim:.86,dark:{leaf:['#114a38','#1a5a42','#266c4c','#377d54','#4e8f5c'],mist:'#2f6f5e',sky:.04,ink:'#cfe3c4',dark:'#0a3a2d',water:['#6fa9a0','#3f8380'],say:.50,vary:.62,tone:.34,shade:.28},
  pale:{leaf:['#c2d6c9','#cbdcd0','#d5e3d8','#dee9de','#e7efe3'],mist:'#dde8e2',sky:.6,ink:'#ffffff',dark:'#9dbcab',water:['#e6f0ee','#cfe0dd'],say:.62,vary:.8,tone:.42,shade:.10}},
 swell:{fn:swell,strength:.55,dim:.86,dark:{far:'#2a7566',near:'#0d3f38',ink:'#cfe5d6',line:.40,edge:.62,streak:.45,open:1.55,shade:.32,glow:.06},
  pale:{far:'#e2ebe6',near:'#c6d8ce',ink:'#ffffff',line:.85,edge:1,streak:.7,open:1.55,shade:.10,glow:.25}}};
const quiet=(W,H,dpr,o)=>QUIET[o.k].fn(W,H,dpr,QUIET[o.k][o.mode||'dark']);
