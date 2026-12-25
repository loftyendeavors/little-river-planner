// The ground: one vibrant green with the light texture of grass, and nothing on it (his word, December 24, 5:40 pm: "remove the foliage and just a beautiful vibrant green lightly textured background to quiet it").
// drawLand(x, key, S): the ground at S pixels to one, in ground units (data2.js, W0 by H0), going on well past the edges.
const GR={base:'#2f8152',lit:'#3a9160',deep:'#27724699'},GROUNDS={deep:{n:'Green',base:GR.base}};
const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
// one square of grass that repeats without a seam: short blades, most of them leaning one way, a breath lighter or darker than the ground
const TILE=260;let TL=null;const grass=K=>{if(TL&&TL.K==K)return TL.c;const n=Math.round(TILE*K),c=typeof OffscreenCanvas!='undefined'?new OffscreenCanvas(n,n):Object.assign(document.createElement('canvas'),{width:n,height:n}),g=c.getContext('2d',{willReadFrequently:true}),k=n/TILE;g.scale(k,k);g.lineCap='round';
 const set=[['#ffffff',.050,.42],['#0b3a20',.075,.42],['#d8ffb0',.040,.55],['#0b3a20',.045,.70]];set.forEach(([col,al,w],s)=>{g.strokeStyle=col;g.globalAlpha=al;g.lineWidth=w;g.beginPath();for(let i=0;i<5200;i++){const q=s*9000+i,x=rnd(q+.13)*TILE,y=rnd(q+.57)*TILE,a=-1.35+(rnd(q+.31)-.5)*1.5,l=1.6+rnd(q+.77)*2.8,dx=Math.cos(a)*l,dy=Math.sin(a)*l;for(const ox of x>TILE-6?[0,-TILE]:x<6?[0,TILE]:[0])for(const oy of y<6?[0,TILE]:y>TILE-6?[0,-TILE]:[0]){g.moveTo(x+ox,y+oy);g.quadraticCurveTo(x+ox+dx*.4,y+oy+dy*.6,x+ox+dx,y+oy+dy)}}g.stroke()});g.globalAlpha=1;TL={K,c};return c};
const drawLand=(g,key,S)=>{const t=g.getTransform(),K=Math.hypot(t.a,t.b),x0=-t.e/K,y0=-t.f/K,w=g.canvas.width/K,h=g.canvas.height/K;g.fillStyle=GR.base;g.fillRect(x0-2,y0-2,w+4,h+4);
 // the light lies over the middle of the farm
 const cx=W0/2,cy=H0*.42,l=g.createRadialGradient(cx,cy,40,cx,cy,760);l.addColorStop(0,GR.lit);l.addColorStop(.45,'#34895900');l.addColorStop(.45,'#34895900');l.addColorStop(1,GR.deep);g.fillStyle=l;g.fillRect(x0-2,y0-2,w+4,h+4);
 const c=grass(K),p=g.createPattern(c,'repeat');p.setTransform(new DOMMatrix([TILE/c.width,0,0,TILE/c.height,0,0]));g.fillStyle=p;g.fillRect(x0-2,y0-2,w+4,h+4)};
