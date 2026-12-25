// The ground of the Map (round 8): one deep green, darker toward its edges. His word, December 24, 9:23 pm: "go back to an attractive dark green radiant for now".
// The light set has no ground to draw at all: flat, the page's own sage grey, so nothing lies under the gardens.
// The deep green's light is a layer of its own (app/air.js), so it can go where the work is without the ground being drawn again.
// Drawn and turned down the same evening: pale grounds, the shade of leaves, the relief of the land. The heights of the land are kept in make/, with where they come from.
const GROUNDS={light:{n:'Light',base:'#e4ebe7',edge:'#e4ebe7',light:null,flat:1},duo:{n:'Light page, deep gardens',base:'#e4ebe7',edge:'#e4ebe7',light:null,flat:1},loam:{n:'Dark soil',base:'#e4ebe7',edge:'#e4ebe7',light:null,flat:1},earth:{n:'The app\'s soil',base:'#e4ebe7',edge:'#e4ebe7',light:null,flat:1},green:{n:'Green',base:OK(.392,.079,156),edge:OK(.300,.060,157),light:OK(.484,.100,155)}};
const landKey=k=>({g:GROUNDS[k]?k:'light'}),px3=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const LW=1480,LH=780,newP=(w,h)=>typeof OffscreenCanvas!='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});
// a sand of its own under every tone, one step lighter or darker, so a wide soft light never shows as rings
const sandy=()=>{let r=48271;return()=>(r=(r*48271)%2147483647)/2147483647-.5},ease3=t=>t*t*(3-2*t);
const PICS=new Map(),landPic=key=>{if(PICS.has(key))return PICS.get(key);const T=GROUNDS[landKey(key).g],W=LW,H=LH,c=newP(W,H),x=c.getContext('2d',{willReadFrequently:true}),I=x.createImageData(W,H),D=I.data,B=px3(T.base),E=px3(T.edge),s=sandy();
 for(let y=0,n=0;y<H;y++)for(let i=0;i<W;i++,n+=4){const f=ease3(Math.min(1,Math.hypot((i/W-.5)/.56,(y/H-.44)/.60))),q=s()*1.7;for(let k=0;k<3;k++)D[n+k]=Math.round(B[k]+(E[k]-B[k])*f+q);D[n+3]=255}
 x.putImageData(I,0,0);PICS.set(key,c);return c};
// the light: one wide soft round of a brighter green, thick in its middle and nothing at its edge
const SHW=900,SHH=560,shinePic=key=>{const l0=GROUNDS[landKey(key).g].light;if(!l0)return newP(1,1);const L=px3(l0),c=newP(SHW,SHH),x=c.getContext('2d',{willReadFrequently:true}),I=x.createImageData(SHW,SHH),D=I.data,s=sandy();for(let y=0,n=0;y<SHH;y++)for(let i=0;i<SHW;i++,n+=4){const t=1-Math.min(1,Math.hypot(i/SHW*2-1,y/SHH*2-1)),a=ease3(t)*.94*255;D[n]=L[0];D[n+1]=L[1];D[n+2]=L[2];D[n+3]=a>.5?Math.round(a+s()*2.2):0}x.putImageData(I,0,0);return c};
// drawLand(x, key, S): the ground at S pixels to one, in ground units (data2.js, W0 by H0), going on well past the edges. lit: with its light, for a picture that stands by itself
const LBOX=[-300,-150,1620,780],SBOX=[-80,-190,1180,800],drawLand=(g,key,S,lit)=>{const t=g.getTransform(),K=Math.hypot(t.a,t.b),x0=-t.e/K,y0=-t.f/K,w=g.canvas.width/K,h=g.canvas.height/K,hh=LBOX[2]*LH/LW;g.fillStyle=GROUNDS[landKey(key).g].base;g.fillRect(x0-2,y0-2,w+4,h+4);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(landPic(key),LBOX[0],LBOX[1]+LBOX[3]/2-hh/2,LBOX[2],hh);if(lit)g.drawImage(shinePic(key),...SBOX)};
