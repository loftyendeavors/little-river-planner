// What the gardens lie on. One piece of his real land (front field, garage, drive, woods), drawn three times in ONE color each. Nothing differs but how deep that color is.
// land: the open ground; far: the ground a little further down; way: drive and paths; roof: buildings; wood: three tones of tree; sh: shadow; ink: letters
const GROUND={
 pale:{land:'#dde7db',far:'#d3dfd2',way:'#eaf0e8',roof:['#c9d6ca','#bfcdc1','#d3ded3'],wood:['#bfd0c1','#c6d6c7','#cddbcd'],sh:'40,70,52',sa:.16,ink:'#1b2c23',lit:.30},
 mid:{land:'#a9c49a',far:'#9dba8f',way:'#bcd2ae',roof:['#8fac86','#84a27c','#9cb792'],wood:['#7fa078','#88a980','#92b189'],sh:'30,58,30',sa:.24,ink:'#14251a',lit:.16},
 deep:{land:'#3f6651',far:'#385d49',way:'#4c735e',roof:['#33564a','#2d4e42','#3b6052'],wood:['#28483a','#2d5041','#335848'],sh:'6,24,16',sa:.42,ink:'#f3f8f3',lit:.09}};
const VIEW={x:462,y:14,s:3.8},BEDS_AT={'Front Field North':{x0:512.2,x1:710.9,y:87.4,l:56.5},'Front Field South':{x0:512.2,x1:710.9,y:158.8,l:56.5}},
 LEVEL_AT={'FF Ext North':[[771.9,63.5,12],[780.9,78.4,18],[783.8,92.6,20]],'Front Field Extension':[[804.7,135,35],[804.7,147.6,35],[804.7,160.3,35]]};
// the woods: one soft canopy in three layers, each a little lighter and further in. No single trees. rounds -> blurred -> cut at a clean edge
const canopy=(g,W,H,list,soft,color,sh,lift)=>{const D=dpr(g),{x,y,s}=VIEW,mk=()=>{const c=document.createElement('canvas');c.width=W*D;c.height=H*D;return c},a=mk(),p=a.getContext('2d');p.scale(D*s,D*s);p.translate(-x,-y);p.filter=`blur(${soft*s*D}px)`;const all=new Path2D;list.forEach(([a,b,r])=>{all.moveTo(a+r,b);all.arc(a,b,r,0,7)});p.fill(all);
 const im=p.getImageData(0,0,W*D,H*D),d=im.data,edge=soft*s*D*1.1;const c=hx(color);for(let i=0;i<d.length;i+=4){const v=d[i+3];d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=Math.max(0,Math.min(255,(v-128)*edge+128))}const o=mk();o.getContext('2d').putImageData(im,0,0);
 g.save();g.setTransform(1,0,0,1,0,0);g.shadowColor=sh;g.shadowBlur=lift*1.7*D;g.shadowOffsetX=lift*.25*D;g.shadowOffsetY=lift*.7*D;g.drawImage(o,0,0);g.restore()};
const land=(g,W,H,G)=>{const{x,y,s}=VIEW,k=dpr(g)*s;g.fillStyle=G.land;g.fillRect(0,0,W,H);
 g.save();g.scale(s,s);g.translate(-x,-y);
 const lg=g.createRadialGradient(640,120,40,680,130,330);lg.addColorStop(0,`rgba(255,255,255,${G.lit*.30})`);lg.addColorStop(1,`rgba(${G.sh},${G.sa*.22})`);g.fillStyle=lg;g.fillRect(x,y,W/s,H/s);
 g.fillStyle=G.way;g.beginPath();g.roundRect(400,216,203,90,4);g.fill();
 const up=(h,f)=>{g.save();g.shadowColor=`rgba(${G.sh},${G.sa*1.6})`;g.shadowBlur=h*1.5*k;g.shadowOffsetX=h*.3*k;g.shadowOffsetY=h*.9*k;f();g.restore()};
 up(5,()=>{g.fillStyle=G.roof[0];g.beginPath();g.roundRect(756,179,104,69,1.5);g.fill()});g.fillStyle=G.roof[2];g.fill(new Path2D('M757 179H859L828 213H790Z'));g.fillStyle=G.roof[1];g.fill(new Path2D('M757 248H859L828 213H790Z'));
 g.restore();
 const L=TREES.filter(t=>!(t[0]>752&&t[0]<864&&t[1]>150)&&!(t[0]<735&&t[1]>205)&&!(t[0]>500&&t[0]<725&&t[1]>38)),at=(k,dx,dy,add,f=()=>1)=>L.filter(f).map(([a,b,r])=>[a+r*dx,b+r*dy,r*k+add]);
 canopy(g,W,H,at(1.12,0,0,4),9,G.wood[0],`rgba(${G.sh},${G.sa*1.3})`,14);
 canopy(g,W,H,at(1.12,0,0,4).map(([a,b,r])=>[a+6,b-8,r]),9,G.wood[1],`rgba(${G.sh},${G.sa*.35})`,7)};
const plot=(g,x,y,w,h,G)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);C.soil.forEach((c,i)=>q.addColorStop([0,.45,1][i],c));const f=()=>{g.fillStyle=q;box(g,x,y,w,h,9);g.fill()};cast(g,`rgba(${G.sh},${G.sa*1.1})`,26,3,11,f);cast(g,`rgba(${G.sh},${G.sa})`,4,1,2,f);g.strokeStyle='#fffefa';g.lineWidth=1.8;g.stroke()};
const scene=(g,W,H,key)=>{const G=GROUND[key],{x,y,s}=VIEW,X=v=>(v-x)*s,Y=v=>(v-y)*s,w=14.19*s*.56,m=17;land(g,W,H,G);
 const name=(t,o,a,b)=>{T(g,t,a,b,17,640,G.ink,'left');if(o){const l=g.measureText(t).width;T(g,o,a+l+9,b,16,480,G.ink,'left')}};
 const open=b=>b.filter(b=>!b.now[0]).length,say=(b,n)=>n==b.length?'All open':n?n+' open':'';
 for(const[n,p]of Object.entries(BEDS_AT)){const b=PLAN[n],h=p.l*s,l=X(p.x0)-w/2,t=Y(p.y)-h/2+(n.endsWith('South')?14:-6);plot(g,l-m,t-m,X(p.x1)-X(p.x0)+w+2*m,h+2*m,G);b.forEach((q,i)=>bed(g,q,l+(X(p.x1)-X(p.x0))*i/(b.length-1),t,w,h));name(n,say(b,open(b)),l-m+2,t-m-11)}
 for(const[n,p]of Object.entries(LEVEL_AT)){const b=PLAN[n],lw=w,L=p.map(q=>[X(q[0])-q[2]*56.5/20*s/2,Y(q[1])-lw/2+(n=='FF Ext North'?0:6),q[2]*56.5/20*s]),a=Math.min(...L.map(q=>q[0])),z=Math.max(...L.map(q=>q[0]+q[2])),t=L[0][1];plot(g,a-m,t-m,z-a+2*m,L.at(-1)[1]+lw-t+2*m,G);b.forEach((q,i)=>bed(g,q,L[i][0],L[i][1],lw,L[i][2],{lie:1}));name(n,say(b,open(b)),a-m+2,t-m-11)}};
const pic=(c,o)=>{const D=2,W=1707,H=842;c.width=W*D;c.height=H*D;c.style.width=W+'px';c.style.height=H+'px';const g=c.getContext('2d');g.scale(D,D);scene(g,W,H,o.w)};
