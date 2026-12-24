// His land on the deep green he likes. Everything that is not a garden is one hue in quiet steps: lawn, woods, drive, roofs. The pools keep a little blue.
// drawLand(x, key, S): the ground at S pixels to one, in ground units (data2.js, W0 by H0), going on well past the edges.
const GR={base:'#436b52',lawn:'#436b52',way:'#557b61',edge:'#6b9076',roof:['#3d5f4e','#345443','#4d7059','#64886f'],wood:['#2a4a3a','#30523f','#355945','#3a604a','#406851'],water:['#3d7378','#4b8488'],rim:'#6f9480',sh:'5,22,14',sa:.42},GROUNDS={deep:{n:'Deep green',base:'#30523f'}};
const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)},mixL=(a,b,t)=>LOOK.mix(a,b,t);
// where there is no wood: lawns round the gardens, the road, the house
// and its edge wanders: a wood has no straight sides
const FREE=[[10,12,262,112],[10,108,256,386],[322,10,700,330],[700,10,896,280],[466,300,978,424],[318,250,480,352]],NEVER=[[16,20,257,106],[16,120,250,376],[326,20,692,322],[716,20,893,268],[472,326,674,398],[688,278,972,420],[283,-400,315,1200]];
const wob=(x,y)=>7*Math.sin(x*.043+y*.021)+6*Math.sin(x*.017-y*.052+1.3)+4*Math.sin(x*.11+y*.09),inFree=(x,y,r)=>{const w=wob(x,y);return NEVER.some(([a,b,c,d])=>x+r>a&&x-r<c&&y+r>b&&y-r<d)||FREE.some(([a,b,c,d])=>{const e=Math.min(26,(c-a)/2),dx=Math.max(a+e-x,0,x-c+e),dy=Math.max(b+e-y,0,y-d+e);return Math.hypot(dx,dy)<e+r+w-4})};
let WOODS=null;const woods=()=>{if(WOODS)return WOODS;const out=[],cell=new Map(),key=(x,y)=>(x/18|0)+','+(y/18|0),X0=-330,Y0=-190,W=1660,H=860;
 [15.5,13,10.5,8,6,4.4,3.4].forEach((R,l)=>{const N=[1500,2400,4200,8000,9000,9000,8000][l];for(let i=0;i<N;i++){const id=l*20000+i,x=X0+rnd(id+.3)*W,y=Y0+rnd(id+.7)*H,r=R*(.88+rnd(id+.1)*.24);if(inFree(x,y,r*.92))continue;let ok=1;const cx=x/18|0,cy=y/18|0;for(let a=-2;a<=2&&ok;a++)for(let b=-2;b<=2&&ok;b++)for(const f of cell.get((cx+a)+','+(cy+b))||[]){const m=Math.max(f[2],r),n=Math.min(f[2],r);if((f[0]-x)**2+(f[1]-y)**2<(m*.70+n*.62)**2){ok=0;break}}if(!ok)continue;const c=[x,y,r,rnd(id+.9)*(r>7?2.4:r>5.5?1.6:1.2)|0,id];out.push(c);const k=key(x,y);cell.has(k)?cell.get(k).push(c):cell.set(k,[c])}});
 const near=c=>out.reduce((n,f)=>n+(f!==c&&(f[0]-c[0])**2+(f[1]-c[1])**2<((f[2]+c[2])*1.25)**2),0),A=out.filter(c=>near(c)>3),two=A.filter(c=>c[2]>6||A.some(f=>f[2]>7&&(f[0]-c[0])**2+(f[1]-c[1])**2<(f[2]+c[2]+3)**2));return WOODS=two.sort((a,b)=>a[3]-b[3]||b[2]-a[2])};
// one crown from above: a middle and a few uneven lobes, one flat color
const crown=(x,y,r,id)=>{const p=new Path2D,n=r>9?9:r>6?7:5,a0=rnd(id+.31)*6.28,add=(a,b,q)=>{p.moveTo(a+q,b);p.arc(a,b,q,0,7)};add(x,y,r*.78);for(let i=0;i<n;i++){const v=rnd(id*1.7+i*.9),a=a0+(i+(rnd(id*3.1+i*1.3)-.5)*.9)/n*6.283,q=r*(.20+v*.30),d=r*(.93+rnd(id*2.3+i)*.09)-q;add(x+d*Math.cos(a),y+d*Math.sin(a),q)}return p};
const drawLand=(g,key,S)=>{const G=GR,rr=(a,b,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,b,w,h,r);g.fill()},t=g.getTransform(),K=Math.hypot(t.a,t.b),x0=-t.e/K,y0=-t.f/K,x1=x0+g.canvas.width/K,y1=y0+g.canvas.height/K;
 const up=(h,f,m=1)=>{g.save();g.shadowColor=`rgba(${G.sh},${G.sa*1.5*m})`;g.shadowBlur=h*1.5*K;g.shadowOffsetX=h*.3*K;g.shadowOffsetY=h*.9*K;f();g.restore()};
 g.fillStyle=G.lawn;g.fillRect(x0-2,y0-2,x1-x0+4,y1-y0+4);
 // the road, the drive, the ways to the house, the field and the houses: one shape with a thin lighter edge
 const w=new Path2D('M291 -400L291 -40C291 60 283 120 285 210C286 236 288 252 288 270V1200H310V322Q310 319 313 319H676Q679 319 679 316V310Q679 307 676 307H567Q564 307 564 304V196H554V304Q554 307 551 307H493Q490 307 490 304V190H480V304Q480 307 477 307H313Q310 307 310 304V270C310 250 308 236 307 210C305 120 313 60 313 -40V-400Z');g.fillStyle=G.way;g.fill(w);g.strokeStyle=G.edge;g.lineWidth=.6;g.stroke(w);
 const roof=(x,y,w,h,ins)=>{up(4.5,()=>rr(x,y,w,h,1.2,G.roof[0]));const a=x+ins,b=x+w-ins,m=y+h/2,P=(d,c)=>{g.fillStyle=c;g.fill(new Path2D(d))};P(`M${x} ${y}H${x+w}L${b} ${m}H${a}Z`,G.roof[2]);P(`M${x} ${y+h}H${x+w}L${b} ${m}H${a}Z`,G.roof[1]);g.strokeStyle=G.roof[3];g.lineWidth=.45;g.stroke(new Path2D(`M${x} ${y}L${a} ${m}H${b}L${x+w} ${y}M${a} ${m}L${x} ${y+h}M${b} ${m}L${x+w} ${y+h}`))};
 // the house: a long roof, a wing, a porch; the garage; the pool house
 roof(424,262,34,32,13);roof(344,222,122,48,24);roof(502,226,44,38,16);roof(114,306,30,24,10);
 // a clipped hedge before the house
 up(1.8,()=>rr(344,206.5,122,6.4,2,G.wood[0]));rr(344.4,206.6,121,5.4,1.8,G.wood[2]);
 // the pool, and the glass house between its gardens
 up(1.2,()=>rr(110,138,37,158,3,G.rim),.6);rr(113.5,141.5,30,151,1.6,G.water[0]);rr(113.5,141.5,30,3,1,'rgba(10,40,44,.28)');
 up(3,()=>rr(768,124,32,98,1.6,G.rim),.8);rr(769.4,125.4,29.2,95.2,1,G.water[0]);g.strokeStyle='rgba(190,225,220,.30)';g.lineWidth=.6;g.beginPath();for(let y=131;y<220;y+=6.4){g.moveTo(770,y);g.lineTo(798,y)}g.moveTo(784,126);g.lineTo(784,220);g.stroke();
 // the woods: one shadow for all, then flat crowns, deep ones first
 const L=woods().filter(c=>c[0]+20>x0&&c[0]-20<x1&&c[1]+24>y0&&c[1]-24<y1),all=new Path2D;L.forEach(c=>all.addPath(crown(c[0],c[1],c[2]+.9,c[4])));up(5,()=>{g.fillStyle=G.wood[0];g.fill(all)});
 L.forEach(([a,b,r,c,id])=>{g.fillStyle=G.wood[c?1:0];g.fill(crown(a,b,r+.2,id));g.fillStyle=G.wood[c+1];g.fill(crown(a-r*.05,b-r*.07,r*.92,id));if(r>6){g.fillStyle=mixL(G.wood[c+1],G.wood[Math.min(4,c+2)],.42);g.fill(crown(a-r*.17,b-r*.21,r*.56,id+500))}})};
