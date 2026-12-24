// The painter: draws gardens and ground into finished pictures, away from the page, so nothing is drawn while the map moves. Runs as a worker from the drawing sources; without one, it runs here between frames.
const PAINT=(()=>{const PADPX=30;
 const garden=m=>{const{g,S,dpr,o,D}=m,q=sheetOf(g),K=S*dpr,pad=Math.ceil(PADPX*dpr),L=Math.floor(q[0]*K)-pad,T=Math.floor(q[1]*K)-pad,W=Math.ceil((q[0]+q[2])*K)+pad-L,H=Math.ceil((q[1]+q[3])*K)+pad-T,f=Math.min(1,4096/Math.max(W,H)),c=mk(W*f,H*f),x=c2(c);x.scale(f*dpr,f*dpr);drawGarden(x,g,{...o,S,D,dpr:dpr*f,ox:L/K,oy:T/K});return{c,box:[L/K,T/K,W/K,H/K]}};
 const land=m=>{const{key,K,box}=m,c=mk(box[2]*K,box[3]*K),x=c.getContext('2d',{alpha:false,willReadFrequently:true});x.scale(K,K);x.translate(-box[0],-box[1]);drawLand(x,key,K);return{c,box}};
 const laid=m=>{const{g,W,H,dpr,o,D,photos}=m,R=RIM(g),L=laidOf(g,W,H),bw=L.w+R[0]+R[2],bh=L.h+R[1]+R[3],c=mk(bw*dpr,bh*dpr),x=c2(c);x.scale(dpr,dpr);drawLaid(x,g,{...o,W,H,D,dpr,photos,x:R[0],y:R[1]});return{c,box:[-R[0],-R[1],bw,bh]}};
 // the year on one scale: a garden opened, the whole farm on one page, and the farm small on one day
 const rows=m=>{const{g,W,H,dpr,D,on}=m,L=rowsLaid(g,W,H),R=RRIM,bw=L.w+R[0]+R[2],bh=L.h+R[1]+R[3],c=mk(bw*dpr,bh*dpr),x=c2(c);x.scale(dpr,dpr);drawRows(x,g,{W,H,D,on,x:R[0],y:R[1]});return{c,box:[-R[0],-R[1],bw,bh]}};
 const year=m=>{const{W,H,dpr,D}=m,c=mk(W*dpr,H*dpr),x=c2(c);x.scale(dpr,dpr);drawSheet(x,{W,H,D});return{c,box:[0,0,W,H]}};let ML=null;
 const mini=m=>{const{S,dpr,D}=m,W=W0*S,H=H0*S,c=mk(W*dpr,H*dpr),x=c2(c);if(!ML||ML.k!=S*dpr){const l=mk(W*dpr,H*dpr),y=c2(l);y.scale(S*dpr,S*dpr);drawLand(y,'deep',S*dpr);ML={k:S*dpr,l}}x.drawImage(ML.l,0,0);x.scale(dpr,dpr);drawMini(x,S,D,dpr);return{c,box:[0,0,W,H]}};
 // drawn by the processor, not the graphics card: the card then has only finished pictures to show, and never waits for a shadow while the Map moves
 const c2=c=>c.getContext('2d',{willReadFrequently:true}),mk=(w,h)=>{w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));if(typeof OffscreenCanvas!='undefined')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 return{garden,land,laid,rows,year,mini}})();
if(typeof document=='undefined'){const PH_={};LOOK.setPhoto(k=>PH_[k]);onmessage=async e=>{const m=e.data;
 if(m.t=='init'){try{const f=new FontFace('IS',m.font,{weight:'400 700'});await f.load();self.fonts.add(f);await Promise.all(Object.entries(m.photos).map(async([k,b])=>{PH_[k]=await createImageBitmap(b)}));postMessage({t:'ready'})}catch(err){postMessage({t:'fail',err:''+err})}return}
 if(m.t=='plan'){PLA.length=0;m.PLA.forEach(p=>PLA.push(p));Object.assign(ROOMS,m.R);plansNew();return}
 if(m.t=='lay'){const o=m.o,T=new Set((o.turned||[]).map(String));for(const g in LAY)if(o.at[g])LAY[g].at=[...o.at[g]];Object.keys(LAY).forEach(g=>{if(g<17&&T.has(g)!=!!TURNED[g])turnIt(+g)});layNew();ZYR.clear();return}
 // a job that fails is said and passed over: the next one goes on
 try{const r=PAINT[m.t](m),b=r.c.transferToImageBitmap();postMessage({t:'pic',id:m.id,b,box:r.box},[b])}catch(err){postMessage({t:'no',id:m.id,err:''+err})}}}
