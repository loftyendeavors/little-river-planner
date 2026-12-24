// The painter: draws gardens and ground into finished pictures, away from the page, so nothing is drawn while the map moves. Runs as a worker from the drawing sources; without one, it runs here between frames.
const PAINT=(()=>{const PADPX=30;
 const garden=m=>{const{g,S,dpr,o,D}=m,q=sheetOf(g),K=S*dpr,pad=Math.ceil(PADPX*dpr),L=Math.floor(q[0]*K)-pad,T=Math.floor(q[1]*K)-pad,W=Math.ceil((q[0]+q[2])*K)+pad-L,H=Math.ceil((q[1]+q[3])*K)+pad-T,f=Math.min(1,4096/Math.max(W,H)),c=mk(W*f,H*f),x=c.getContext('2d');x.scale(f*dpr,f*dpr);drawGarden(x,g,{...o,S,D,dpr:dpr*f,ox:L/K,oy:T/K});return{c,box:[L/K,T/K,W/K,H/K]}};
 const land=m=>{const{key,K,box}=m,c=mk(box[2]*K,box[3]*K),x=c.getContext('2d',{alpha:false});x.scale(K,K);x.translate(-box[0],-box[1]);drawLand(x,key,K);return{c,box}};
 const laid=m=>{const{g,W,H,dpr,o,D,photos}=m,R=RIM(g),L=laidOf(g,W,H),bw=L.w+R[0]+R[2],bh=L.h+R[1]+R[3],c=mk(bw*dpr,bh*dpr),x=c.getContext('2d');x.scale(dpr,dpr);drawLaid(x,g,{...o,W,H,D,dpr,photos,x:R[0],y:R[1]});return{c,box:[-R[0],-R[1],bw,bh]}};
 const mk=(w,h)=>{w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));if(typeof OffscreenCanvas!='undefined')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 return{garden,land,laid}})();
if(typeof document=='undefined'){const PH_={};LOOK.setPhoto(k=>PH_[k]);onmessage=async e=>{const m=e.data;
 if(m.t=='init'){try{const f=new FontFace('IS',m.font,{weight:'400 700'});await f.load();self.fonts.add(f);await Promise.all(Object.entries(m.photos).map(async([k,b])=>{PH_[k]=await createImageBitmap(b)}));postMessage({t:'ready'})}catch(err){postMessage({t:'fail',err:''+err})}return}
 if(m.t=='plan'){PLA.length=0;m.PLA.forEach(p=>PLA.push(p));plansNew();return}
 const r=PAINT[m.t](m),b=r.c.transferToImageBitmap();postMessage({t:'pic',id:m.id,b,box:r.box},[b])}}
