// His land on the deep green he likes. Everything that is not a garden is one hue in quiet steps: lawn, woods, drive, roofs. The pools keep a little blue.
// drawLand(x, key, S): the ground at S pixels to one, in ground units (data2.js, W0 by H0), going on well past the edges.
const GR={base:'#436b52',lawn:'#436b52',way:'#557b61',edge:'#6b9076',roof:['#3d5f4e','#345443','#4d7059','#64886f'],wood:['#2a4a3a','#30523f','#355945','#3a604a','#406851'],water:['#3d7378','#4b8488'],rim:'#6f9480',sh:'5,22,14',sa:.42},GROUNDS={deep:{n:'Deep green',base:'#30523f'}};
const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)},mixL=(a,b,t)=>LOOK.mix(a,b,t);
// where there is no wood: lawns round the gardens, the road, the house
// and its edge wanders: a wood has no straight sides
// PLAIN: a farm whose road, house and pools aren't drawn yet, placed by the rule (place.js): lawn round its gardens, woods beyond
const PLAIN=0;
const FREE=PLAIN?[[4,4,W0-4,H0+2]]:[[8,8,234,350],[266,8,574,250],[560,8,962,216],[266,240,574,392],[570,232,968,398]],NEVER=PLAIN?GALL.map(g=>{const q=sheetOf(g);return[q[0]-7,q[1]-18,q[0]+q[2]+7,q[1]+q[3]+7]}):[[12,16,232,346],[274,16,568,250],[576,16,704,206],[722,16,946,270],[274,262,566,390],[574,284,968,396],[236,-400,270,1200]];
const wob=(x,y)=>7*Math.sin(x*.043+y*.021)+6*Math.sin(x*.017-y*.052+1.3)+4*Math.sin(x*.11+y*.09),inFree=(x,y,r)=>{const w=wob(x,y);return NEVER.some(([a,b,c,d])=>x+r>a&&x-r<c&&y+r>b&&y-r<d)||FREE.some(([a,b,c,d])=>{const e=Math.min(26,(c-a)/2),dx=Math.max(a+e-x,0,x-c+e),dy=Math.max(b+e-y,0,y-d+e);return Math.hypot(dx,dy)<e+r+w-4})};
let WOODS=null;const woods=()=>{if(WOODS)return WOODS;const out=[],cell=new Map(),key=(x,y)=>(x/18|0)+','+(y/18|0),X0=-330,Y0=-190,W=1660,H=860;
 [15.5,13,10.5,8,6,4.4,3.4].forEach((R,l)=>{const N=[1500,2400,4200,8000,9000,9000,8000][l];for(let i=0;i<N;i++){const id=l*20000+i,x=X0+rnd(id+.3)*W,y=Y0+rnd(id+.7)*H,r=R*(.88+rnd(id+.1)*.24);if(inFree(x,y,r*.92))continue;let ok=1;const cx=x/18|0,cy=y/18|0;for(let a=-2;a<=2&&ok;a++)for(let b=-2;b<=2&&ok;b++)for(const f of cell.get((cx+a)+','+(cy+b))||[]){const m=Math.max(f[2],r),n=Math.min(f[2],r);if((f[0]-x)**2+(f[1]-y)**2<(m*.70+n*.62)**2){ok=0;break}}if(!ok)continue;const c=[x,y,r,rnd(id+.9)*(r>7?2.4:r>5.5?1.6:1.2)|0,id];out.push(c);const k=key(x,y);cell.has(k)?cell.get(k).push(c):cell.set(k,[c])}});
 const near=c=>out.reduce((n,f)=>n+(f!==c&&(f[0]-c[0])**2+(f[1]-c[1])**2<((f[2]+c[2])*1.25)**2),0),A=out.filter(c=>near(c)>3),two=A.filter(c=>c[2]>6||A.some(f=>f[2]>7&&(f[0]-c[0])**2+(f[1]-c[1])**2<(f[2]+c[2]+3)**2));return WOODS=two.sort((a,b)=>a[3]-b[3]||b[2]-a[2])};
// one crown from above: a middle and a few uneven lobes, one flat color
const crown=(x,y,r,id)=>{const p=new Path2D,n=r>9?9:r>6?7:5,a0=rnd(id+.31)*6.28,add=(a,b,q)=>{p.moveTo(a+q,b);p.arc(a,b,q,0,7)};add(x,y,r*.78);for(let i=0;i<n;i++){const v=rnd(id*1.7+i*.9),a=a0+(i+(rnd(id*3.1+i*1.3)-.5)*.9)/n*6.283,q=r*(.20+v*.30),d=r*(.93+rnd(id*2.3+i)*.09)-q;add(x+d*Math.cos(a),y+d*Math.sin(a),q)}return p};
const drawLand=(g,key,S)=>{const G=GR,rr=(a,b,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,b,w,h,r);g.fill()},t=g.getTransform(),K=Math.hypot(t.a,t.b),x0=-t.e/K,y0=-t.f/K,x1=x0+g.canvas.width/K,y1=y0+g.canvas.height/K;
 const up=(h,f,m=1)=>{g.save();g.shadowColor=`rgba(${G.sh},${G.sa*1.5*m})`;g.shadowBlur=h*1.5*K;g.shadowOffsetX=h*.3*K;g.shadowOffsetY=h*.9*K;f();g.restore()};
 g.fillStyle=G.lawn;g.fillRect(x0-2,y0-2,x1-x0+4,y1-y0+4);
 if(!PLAIN){
 // the road, the drive, the ways to the house, the field and the houses: one shape with a thin lighter edge
 const w=new Path2D('M244 -400L244 -40C244 60 241 120 242 210C242.500 240 243 252 243 270V1200H262V391Q262 388 265 388H566Q569 388 569 385V382Q569 379 566 379H265Q262 379 262 376V286H296V277H265Q262 277 262 274V270C262 250 261.500 240 261 210C260 120 263 60 263 -40V-400Z');g.fillStyle=G.way;g.fill(w);g.strokeStyle=G.edge;g.lineWidth=.6;g.stroke(w);
 const roof=(x,y,w,h,ins)=>{up(4.5,()=>rr(x,y,w,h,1.2,G.roof[0]));const a=x+ins,b=x+w-ins,m=y+h/2,P=(d,c)=>{g.fillStyle=c;g.fill(new Path2D(d))};P(`M${x} ${y}H${x+w}L${b} ${m}H${a}Z`,G.roof[2]);P(`M${x} ${y+h}H${x+w}L${b} ${m}H${a}Z`,G.roof[1]);g.strokeStyle=G.roof[3];g.lineWidth=.45;g.stroke(new Path2D(`M${x} ${y}L${a} ${m}H${b}L${x+w} ${y}M${a} ${m}L${x} ${y+h}M${b} ${m}L${x+w} ${y+h}`))};
 // the house: a long roof, a wing, a porch; the garage; the pool house
 roof(390,268,24,24,9);roof(294,262,88,34,17);roof(110,314,24,20,8);
 // the pool, and the glass house between its gardens
 up(1.2,()=>rr(107.5,136,29,162,3,G.rim),.6);rr(110.5,139,23,156,1.6,G.water[0]);rr(110.5,139,23,3,1,'rgba(10,40,44,.28)');
 up(3,()=>rr(784,118,26,109,1.6,G.rim),.8);rr(785.4,119.4,23.2,106.2,1,G.water[0]);g.strokeStyle='rgba(190,225,220,.30)';g.lineWidth=.6;g.beginPath();for(let y=125.9;y<224;y+=6.5){g.moveTo(786,y);g.lineTo(808,y)}g.moveTo(797,120);g.lineTo(797,225);g.stroke();
 }
 // the woods: one shadow for all, then flat crowns, deep ones first
 const L=woods().filter(c=>c[0]+20>x0&&c[0]-20<x1&&c[1]+24>y0&&c[1]-24<y1),all=new Path2D;L.forEach(c=>all.addPath(crown(c[0],c[1],c[2]+.9,c[4])));up(5,()=>{g.fillStyle=G.wood[0];g.fill(all)});
 L.forEach(([a,b,r,c,id])=>{g.fillStyle=G.wood[c?1:0];g.fill(crown(a,b,r+.2,id));g.fillStyle=G.wood[c+1];g.fill(crown(a-r*.05,b-r*.07,r*.92,id));if(r>6){g.fillStyle=mixL(G.wood[c+1],G.wood[Math.min(4,c+2)],.42);g.fill(crown(a-r*.17,b-r*.21,r*.56,id+500))}})};
