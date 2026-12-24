// What the gardens lie on: his front field on a deep green ground. Everything that is not a garden is one hue in quiet steps.
// land: lawn; way: drive and paths; roof: side, near, far, ridge; wood: the woods' floor, then crowns dark to light; sh: shadow; ink: letters
const GROUND={
 deep:{land:'#436b52',way:'#567b62',roof:['#37594b','#2f4f43','#416454','#4a6e5d'],wood:['#2a4a3a','#30523f','#355945','#3a604a'],sh:'5,22,14',sa:.42,ink:'#f3f8f3',lit:.09}};
const VIEW={x:452,y:13,s:3.6},BEDS_AT={'Front Field North':{x0:512.2,x1:710.9,y:87.4,l:56.5},'Front Field South':{x0:512.2,x1:710.9,y:158.8,l:56.5}},
 LEVEL_AT={'FF Ext North':[[771.9,63.5,12],[780.9,78.4,18],[783.8,92.6,20]],'Front Field Extension':[[804.7,135,35],[804.7,147.6,35],[804.7,160.3,35]]};
// the woods, as on his own map: flat rounds packed close, small ones in the gaps, the same places every time. Each has a thin deeper rim away from the light, nothing else
const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
const FIELD=[[453,38,748,216],[748,44,836,176],[752,175,864,275],[440,204,760,275]],inField=(x,y,r)=>FIELD.some(([a,b,c,d])=>x+r>a&&x-r<c&&y+r>b&&y-r<d);
const WOODS=(()=>{const big=TREES.filter(t=>!(t[0]>752&&t[0]<864&&t[1]>150&&t[1]<255)&&!(t[0]<735&&t[1]>205)&&!(t[0]>500&&t[0]<725&&t[1]>40)).map(t=>[t[0],t[1],t[2]*.92,t[3]]),all=[...big];
 for(let i=0;i<9000;i++){const x=430+rnd(i+.3)*520,y=-14+rnd(i+.7)*300,r=[10,8,6.4,4.8,3.6][Math.min(4,i/1500|0)]*(.88+rnd(i+.1)*.26);if(inField(x,y,r))continue;if(!big.some(t=>Math.hypot(t[0]-x,t[1]-y)<34))continue;if(all.some(f=>Math.hypot(f[0]-x,f[1]-y)<Math.max(f[2],r)*.62+Math.min(f[2],r)*.62))continue;all.push([x,y,r,rnd(i+.9)*(r>7?2.3:r>5.5?1.6:1.2)|0])}return all})();
// the hedge between path and field, clipped: the same rounds, small, in two rows
const HEDGE=[...Array(34)].map((_,i)=>[610.5+(i>>1)*6.05+(i%2)*3,i%2?220.6:215.6,4.3+rnd(i+.2)*.9,i%2?0:rnd(i+.6)*1.7|0]),TOPS=[...WOODS,...HEDGE];
const land=(g,W,H,G)=>{const{x,y,s}=VIEW,k=dpr(g)*s,rr=(a,b,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,b,w,h,r);g.fill()},cir=(p,a,b,r)=>{p.moveTo(a+r,b);p.arc(a,b,r,0,7)};g.fillStyle=G.land;g.fillRect(0,0,W,H);
 g.save();g.scale(s,s);g.translate(-x,-y);
 const up=(h,f,m=1)=>{g.save();g.shadowColor=`rgba(${G.sh},${G.sa*1.5*m})`;g.shadowBlur=h*1.5*k;g.shadowOffsetX=h*.3*k;g.shadowOffsetY=h*.9*k;f();g.restore()};
 // drive, path and the two ways into the field
 [[440,216,162,90,0],[592,190,10,40,0],[596,228,165,15,0],[717,190,14,110,0]].forEach(q=>rr(...q,G.way));
 // woods and hedge: one shadow for all, then the crowns, deep ones first
 const all=new Path2D;TOPS.forEach(t=>cir(all,t[0],t[1],t[2]+1.2));up(5,()=>{g.fillStyle=G.wood[0];g.fill(all)});
 [...TOPS].sort((a,b)=>a[3]-b[3]||b[2]-a[2]).forEach(([a,b,r,c])=>{g.fillStyle=G.wood[c?1:0];g.beginPath();g.arc(a,b,r,0,7);g.fill();g.fillStyle=G.wood[c+1];g.beginPath();g.arc(a-r*.055,b-r*.075,r*.905,0,7);g.fill()});
 // the garage: four planes, light from the upper left
 up(4.5,()=>rr(756,179,104,69,1.2,G.roof[0]));g.fillStyle=G.roof[2];g.fill(new Path2D('M757 179H859L828 213H790Z'));g.fillStyle=G.roof[1];g.fill(new Path2D('M757 248H859L828 213H790Z'));g.fillStyle=G.roof[0];g.fill(new Path2D('M860 180V247L828 213Z'));g.strokeStyle=G.roof[3];g.lineWidth=.45;g.stroke(new Path2D('M757 180L790 213H828L859 180M790 213L757 247M828 213L859 247'));
 g.restore()};
const plot=(g,x,y,w,h,G)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);C.soil.forEach((c,i)=>q.addColorStop([0,.45,1][i],c));const f=()=>{g.fillStyle=q;box(g,x,y,w,h,9);g.fill()};cast(g,`rgba(${G.sh},${G.sa*1.1})`,26,3,11,f);cast(g,`rgba(${G.sh},${G.sa})`,4,1,2,f);g.strokeStyle='#fffefa';g.lineWidth=1.8;g.stroke()};
const scene=(g,W,H,key)=>{const G=GROUND[key],{x,y,s}=VIEW,X=v=>(v-x)*s,Y=v=>(v-y)*s,w=14.19*s*.56,m=17;land(g,W,H,G);
 const name=(t,o,a,b)=>{T(g,t,a,b,17,640,G.ink,'left');if(o){const l=g.measureText(t).width;T(g,o,a+l+9,b,16,480,G.ink,'left')}};
 const open=b=>b.filter(b=>!b.now[0]).length,say=(b,n)=>n==b.length?'All open':n?n+' open':'';
 for(const[n,p]of Object.entries(BEDS_AT)){const b=PLAN[n],h=p.l*s,l=X(p.x0)-w/2,t=Y(p.y)-h/2+(n.endsWith('South')?14:-6);plot(g,l-m,t-m,X(p.x1)-X(p.x0)+w+2*m,h+2*m,G);b.forEach((q,i)=>bed(g,q,l+(X(p.x1)-X(p.x0))*i/(b.length-1),t,w,h));name(n,say(b,open(b)),l-m+2,t-m-11)}
 for(const[n,p]of Object.entries(LEVEL_AT)){const b=PLAN[n],lw=w,L=p.map(q=>[X(q[0])-q[2]*56.5/20*s/2,Y(q[1])-lw/2+(n=='FF Ext North'?0:6),q[2]*56.5/20*s]),a=Math.min(...L.map(q=>q[0])),z=Math.max(...L.map(q=>q[0]+q[2])),t=L[0][1];plot(g,a-m,t-m,z-a+2*m,L.at(-1)[1]+lw-t+2*m,G);b.forEach((q,i)=>bed(g,q,L[i][0],L[i][1],lw,L[i][2],{lie:1}));name(n,say(b,open(b)),a-m+2,t-m-11)}};
const pic=(c,o)=>{const D=2,W=1707,H=842;c.width=W*D;c.height=H*D;c.style.width=W+'px';c.style.height=H+'px';const g=c.getContext('2d');g.scale(D,D);scene(g,W,H,o.w)};
