// Pointing at a bed, and picking it (round 8). His word, December 24: "more smooth seamless, seems a little clumsy" and "glow should expand to encompass both rather than highlight both so they appear more as a group".
// The rest of the farm goes a little darker, once and slowly, and one clear place stays in it: the outline of all the beds of one variety that lie side by side. It stands still while the hand moves among them. To the next group the same clear place flows over: its front edge goes with the hand, its back edge follows softly, and the gold round it comes up only where it comes to rest.
// Beds are not copied, lifted or switched: they only keep their color. The bed under the hand has a fine lit edge at once, because a press picks that one bed. The same variety elsewhere keeps half its color when the hand rests, without a light of its own.
// The veil is one small picture, a third of the size it is seen at (it has no sharp edge to lose), and only the part round the light is worked out for a frame.
const lift0=(px,k)=>Math.max(1,Math.round(px*k*devicePixelRatio))/devicePixelRatio/k,liftBy=lift0;
const SHADEC=[8,40,29],SUNC=[255,241,196],GQ=3;
// the distance from a point to a box with round corners; less than nothing inside
const boxD=(x,y,b,r)=>{const dx=Math.abs(x-b[0]-b[2]/2)-b[2]/2+r,dy=Math.abs(y-b[1]-b[3]/2)-b[3]/2+r;return Math.min(Math.max(dx,dy),0)+Math.hypot(Math.max(dx,0),Math.max(dy,0))-r},
 // two shapes as one, without a corner where they meet
 meld=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k/4},
 around=B=>{const a=Math.min(...B.map(q=>q[0])),b=Math.min(...B.map(q=>q[1]));return[a,b,Math.max(...B.map(q=>q[0]+q[2]))-a,Math.max(...B.map(q=>q[1]+q[3]))-b]};
class Glow{
 // host: where it lies. o.at(id): the bed's box there; o.beds(): every bed there; o.pic(id): a bed's own picture; o.shade: the shade's box, or null for all of the host; o.k: how large things are there
 constructor(host,o){this.o=o;this.e=frag('<div class="glo"><canvas class="shd8"></canvas><i class="ed8"></i><i class="ed8"></i></div>');[this.c,...this.ed]=this.e.children;host.prepend(this.e);this.host=host;this.L=new Map();this.on=null;this.kin=[];this.h=null;this.far=[];this.ei=0;const go=()=>this.mark();
  this.v={o:0,l:0,t:0,r:0,b:0,g:0,f:0};this.q=null;
  this.ss=new Sp({o:0},[v=>{this.v.o=cl(v.o);go()}]);this.bx=new Sp({l:0,t:0,r:0,b:0},[v=>{Object.assign(this.v,v);go()}]);this.li=new Sp({o:0},[v=>{this.v.g=cl(v.o);go()}]);this.fl=new Sp({o:0},[v=>{this.v.f=v.o;go()}])}
 size(){const s=this.o.shade,W=s?s[2]:this.host.clientWidth,H=s?s[3]:this.host.clientHeight,w=Math.ceil(W/GQ),h=Math.ceil(H/GQ);if(this.c.width!=w||this.c.height!=h||!this.I){this.c.width=w;this.c.height=h;this.c.style.cssText=`left:${s?s[0]:0}px;top:${s?s[1]:0}px;width:${w*GQ}px;height:${h*GQ}px;`+(s?'clip-path:inset(0 round 16px)':'');this.x=this.c.getContext('2d');this.I=this.x.createImageData(w,h);this.U=new Uint32Array(this.I.data.buffer)}}
 mark(){if(this.dirty)return;this.dirty=1;if(FILM)ticks.add(this);else this.raf=requestAnimationFrame(()=>this.frame())}
 frame(){ticks.delete(this);if(!this.dirty)return;this.dirty=0;this.draw()}
 draw(){const v=this.v;if(v.o<.004){if(this.shown){this.c.style.visibility='hidden';this.shown=0}return}this.size();if(!this.shown){this.c.style.visibility='visible';this.shown=1}
  const k=this.o.k,{width:W,height:H}=this.c,U=this.U,deep=v.o,soft=24*k,gw=11*k,R=10*k,A=[SHADEC[0],SHADEC[1],SHADEC[2]],full=Math.round(deep*255),flat=(full<<24|A[2]<<16|A[1]<<8|A[0])>>>0;U.fill(flat);
  const pad=6*k,B=v.r>v.l?[v.l-pad,v.t-pad,v.r-v.l+2*pad,v.b-v.t+2*pad]:null,q=this.q,go=q?Math.max(Math.abs(v.l-q[0]),Math.abs(v.t-q[1]),Math.abs(v.r-q[2]),Math.abs(v.b-q[3])):0,rest=(1-cl(go/(26*k)))**2,gold=v.g*rest,X=B?(this.ex||[]).map(e=>[[e.q[0]-pad,e.q[1]-pad,e.q[2]+2*pad,e.q[3]+2*pad],e.s.o]):[],F=this.far.filter(f=>f.v>.01),ring=v.f>.002?(1-v.f)*70*k:0,rA=v.f>.002?v.f*.8:0,M=soft*2.3+ring;
  // only where something is lit
  const Z=[];B&&Z.push(B);X.forEach(e=>Z.push(e[0]));const areas=[];if(Z.length)areas.push([around(Z),0]);F.forEach(f=>areas.push([f.q,f]));
  areas.forEach(([q,f])=>{const m=f?soft:M,x0=Math.max(0,Math.floor((q[0]-m)/GQ)),x1=Math.min(W,Math.ceil((q[0]+q[2]+m)/GQ)),y0=Math.max(0,Math.floor((q[1]-m)/GQ)),y1=Math.min(H,Math.ceil((q[1]+q[3]+m)/GQ));for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const x=(i+.5)*GQ,y=(j+.5)*GQ,n=j*W+i;
    if(f){const d=boxD(x,y,[f.q[0]-pad,f.q[1]-pad,f.q[2]+2*pad,f.q[3]+2*pad],R),t=cl(1-d/(soft*.8)),a=(U[n]>>>24)/255*(1-.86*f.v*t*t*(3-2*t));U[n]=(Math.round(a*255)<<24|U[n]&0xffffff)>>>0;continue}
    let d=B?boxD(x,y,B,Math.min(R,B[2]/2,B[3]/2)):1e6;for(const e of X)d=meld(d,boxD(x,y,e[0],R)+(1-e[1])*soft*1.6,18*k);
    const t=cl(d/soft),sa=deep*t*t*(3-2*t);let g=gold*(d>0?Math.exp(-(d*d)/(gw*gw*.34))*.62+Math.exp(-(d*d)/(gw*gw*4))*.38:Math.max(0,1+d/(pad*.8)))*.50;if(rA&&d>0){const u=(d-ring)/(16*k);g+=rA*Math.exp(-u*u)*(1-ring/(80*k))}g=Math.min(.95,g);
    const a=1-(1-sa)*(1-g);if(a<.003){U[n]=0;continue}const c=z=>Math.round((SUNC[z]*g+SHADEC[z]*sa*(1-g))/a);U[n]=(Math.round(a*255)<<24|c(2)<<16|c(1)<<8|c(0))>>>0}});
  this.x.putImageData(this.I,0,0)}
 // the beds that belong together with this one: the same variety, side by side or end to end. Back: one box when nothing else lies in it; else the row the bed stands in, and the others that join it
 group(id,kin){const at=i=>this.o.at(i),g=BY[id].g,K=kin.filter(i=>BY[i].g==g),q0=at(id),T=Math.min(q0[2],q0[3])*.9,lv=q0[2]>q0[3],touch=(a,b)=>{const dx=Math.max(a[0],b[0])-Math.min(a[0]+a[2],b[0]+b[2]),dy=Math.max(a[1],b[1])-Math.min(a[1]+a[3],b[1]+b[3]);return dx<=T&&dy<-3||dy<=T&&dx<-3},walk=ok=>{const S=[id],R=K.slice();for(let i=0;i<S.length;i++)for(let j=R.length-1;j>=0;j--)if(ok(at(S[i]),at(R[j])))S.push(...R.splice(j,1));return S};
  const all=walk(touch),box=around(all.map(at)),clear=(S,b)=>!this.o.beds(g).some(i=>{if(S.includes(i))return false;const q=at(i),x=q[0]+q[2]/2,y=q[1]+q[3]/2;return x>b[0]&&x<b[0]+b[2]&&y>b[1]&&y<b[1]+b[3]});if(clear(all,box))return{ids:all,box,ex:[]};
  const row=walk((a,b)=>touch(a,b)&&(lv?Math.abs(a[0]-b[0])<4&&Math.abs(a[2]-b[2])<8:Math.abs(a[1]+a[3]-b[1]-b[3])<4));return{ids:all,box:around(row.map(at)),ex:all.filter(i=>!row.includes(i))}}
 // point at a bed, or at none. kin: the beds of the same variety. pick: it is chosen; the shade is deeper and the light is that bed's alone
 to(id,kin=[],o={}){const pk=!!o.pick;if(this.on==id&&this.pk==pk)return;this.on=id;this.pk=pk;drop(this.t);drop(this.t2);
  if(id==null){this.edge(null);this.gr=null;this.t=later(170,()=>{if(this.on!=null)return;this.li.go({o:0},{d:.5});this.ss.go({o:0},{d:.62});this.dim([])});return}
  this.edge(id);const G=pk?{ids:[id],box:this.o.at(id),ex:[]}:this.group(id,kin),key=G.ids.slice().sort().join()+'|'+G.box.map(Math.round);this.ss.go({o:pk?DEEP.pick:DEEP.point},{d:this.v.o<.02?.55:.4});if(this.gr==key)return;const first=this.v.o<.05;this.gr=key;
  const[x,y,w,h]=G.box;const Q=this.q=[x,y,x+w,y+h],V=this.bx.now(),n=8*this.o.k;if(first||RM)this.bx.set({l:x+n,t:y+n,r:x+w-n,b:y+h-n});const L=first?V0=>.34:s=>s?.17:.36,mx=x+w/2>(V.l+V.r)/2,my=y+h/2>(V.t+V.b)/2;this.bx.go({l:Q[0],t:Q[1],r:Q[2],b:Q[3]},{n:2,d:.3,dc:{l:L(!mx),r:L(mx),t:L(!my),b:L(my)}});this.li.go({o:1},{d:first?.5:.3});
  (this.ex||[]).forEach(e=>e.sp.halt());this.ex=G.ex.map(i=>{const e={q:this.o.at(i),s:{o:0}};e.sp=new Sp({o:0},[v=>{e.s.o=cl(v.o);this.mark()}]);e.sp.go({o:1},{d:.4});return e});
  // where else it grows: half out of the shade, once the hand rests
  this.dim([]);const R=pk?[]:kin.filter(i=>!G.ids.includes(i));if(R.length)this.t2=later(150,()=>{if(this.on==null||this.gr!=key)return;const L=[],Q=R.slice();while(Q.length){const S=[Q.shift()],g=BY[S[0]].g;for(let i=0;i<S.length;i++)for(let j=Q.length-1;j>=0;j--)if(BY[Q[j]].g==g){const a=this.o.at(S[i]),b=this.o.at(Q[j]),T=Math.min(a[2],a[3])*.9,dx=Math.max(a[0],b[0])-Math.min(a[0]+a[2],b[0]+b[2]),dy=Math.max(a[1],b[1])-Math.min(a[1]+a[3],b[1]+b[3]);if(dx<=T&&dy<-3||dy<=T&&dx<-3)S.push(...Q.splice(j,1))}const q=around(S.map(i=>this.o.at(i)));L.push(...(this.o.beds(g).some(i=>{if(S.includes(i))return false;const b=this.o.at(i),x=b[0]+b[2]/2,y=b[1]+b[3]/2;return x>q[0]&&x<q[0]+q[2]&&y>q[1]&&y<q[1]+q[3]})?S.map(i=>this.o.at(i)):[q]))}this.dim(L)})}
 dim(L){this.far=this.far.filter(f=>f.v>.01);this.far.forEach(f=>{if(!L.some(q=>q.join()==f.q.join()))f.sp.go({o:0},{d:.34})});L.forEach(q=>{let f=this.far.find(f=>f.q.join()==q.join());if(!f){f={q,v:0};f.sp=new Sp({o:0},[v=>{f.v=cl(v.o);this.mark()}]);this.far.push(f)}f.sp.go({o:1},{d:.5})})}
 // the fine edge of light: on the bed at once, off the last one a little slower. It does not travel
 edge(id){const a=this.ed[this.ei],b=this.ed[this.ei^=1];[a,b].forEach(e=>e.getAnimations().forEach(x=>x.cancel()));const o=+a.style.opacity||0;a.style.opacity=0;if(o&&!RM)a.animate([{opacity:o},{opacity:0}],{duration:190*SLOW,easing:'ease-out'});if(id==null)return;const[x,y,w,h]=this.o.at(id);b.style.cssText=`transform:translate3d(${x}px,${y}px,0);width:${w}px;height:${h}px;border-radius:${Math.min(w,h)*Math.min(.5,LOOK.LK.r)}px;opacity:1`;if(!RM)b.animate([{opacity:.35},{opacity:1}],{duration:90*SLOW,easing:'ease-out'})}
 press(id){if(this.on!=id||RM)return;this.li.go({o:.55},{d:LEN.press})}
 // let go: the light goes out from the bed's edge once
 flare(id){if(RM)return;this.li.go({o:1},{d:.3});this.fl.set({o:1});this.fl.go({o:0},{d:.85,n:2})}
 warm(){}stale(){}
 // a crop has gone in: its green runs along the bed from the picture to the number
 fill(id){if(RM)return;const q=this.o.at(id),[c,P]=this.o.pic(id),e=frag('<div class="lf8"></div>');e.style.cssText=`left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px;border-radius:${Math.min(q[2],q[3])*Math.min(.5,LOOK.LK.r)}px`;c.style.cssText=`position:absolute;width:${c.width/devicePixelRatio}px;height:${c.height/devicePixelRatio}px`;this.e.append(e);runOver(e,c,q,P,q[2]>q[3],{d:LEN.grow}).then(()=>{c.style.left=c.style.top=-P+'px';e.append(c);later(260,()=>e.remove())})}
 // a garden opens: the light and the shade go together, and at once
 off(){drop(this.t);drop(this.t2);this.on=null;this.gr=null;this.pk=false;this.edge(null);if(!this.v.o)return;[this.li,this.ss].forEach(s=>s.go({o:0},{d:LEN.press*2}));this.dim([])}
 gone(){this.e.remove()}
}
// how deep the shade is: pointing, and a bed picked
const DEEP={point:.28,pick:.46};
// a picture of a bed runs along the bed from its photo's end, with a round front, over what lies there. back: it draws in again to the photo, and goes. q: the bed's box; P: how far the picture reaches past it
const runOver=(host,c,q,P,lv,o={})=>{const[,,w,h]=q,e=frag('<i class="rn"><i class="rn"></i></i>'),m=e.firstChild,L=Math.max(0,(lv?w:h)-Math.min(w,h)),at=d=>lv?`translate3d(${-d}px,0,0)`:`translate3d(0,${d}px,0)`;[e,m].forEach(x=>{x.style.width=w+'px';x.style.height=h+'px'});if(o.at){e.style.left=q[0]+'px';e.style.top=q[1]+'px'}c.style.left=c.style.top=-P+'px';m.append(c);if(o.under){o.under.style.left=o.under.style.top='0';e.prepend(o.under)}host.append(e);
 const O={duration:(o.d||LEN.grow)*1000*SLOW,delay:(o.w||0)*SLOW,easing:o.back?'cubic-bezier(.5,.02,.3,1)':'cubic-bezier(.3,.05,.12,1)',fill:'both'},F=(a,b)=>o.back?[{transform:b},{transform:a}]:[{transform:a},{transform:b}];const A=m.animate(F(at(o.flat?0:L),at(0)),O);c.animate(F(at(o.flat?0:-L),at(0)),O);if(o.flat)m.animate([{opacity:0},{opacity:1,offset:.6},{opacity:1}],{...O,easing:'linear'});if(o.back)e.animate([{opacity:1},{opacity:1,offset:.72},{opacity:0}],{...O,easing:'linear'});else if(o.fresh)e.animate([{opacity:0},{opacity:1,offset:.22},{opacity:1}],{...O,easing:'linear'});
 return A.finished.then(()=>{c.getAnimations().forEach(a=>a.cancel());e.remove()},()=>e.remove())};
// one bed drawn by itself, at the size it has now
const bedPic=(q,dpr,draw)=>{const P=6,c=document.createElement('canvas');c.width=Math.round((q[2]+2*P)*dpr);c.height=Math.round((q[3]+2*P)*dpr);const x=c.getContext('2d',{willReadFrequently:true});x.scale(dpr,dpr);LOOK.setPhoto(k=>PHB[k]);draw(x,[P,P,q[2],q[3]]);return[c,P]};
const kinOf=(id,D,g)=>{const p=plantsAt(id,D)[0],v=p&&LOOK.vOf(p);return p?BED.filter(b=>(g==null?b.g<17:b.g==g)&&b.id!=id&&plantsAt(b.id,D).some(q=>q.c==p.c&&LOOK.vOf(q)==v)).map(b=>b.id):[]};
Object.assign(Desk.prototype,{
 // ---- on the farm
 glowF(){if(this.gl)return this.gl;const V=this.V,O=()=>({S:V.s,D:this.d,ask:V.ask,dpr:V.dpr}),sp={};const spec=g=>{const k=g+'|'+V.state(g)+V.s.toFixed(4);if(sp.k!=k){const o=O();sp.k=k;sp.G={...specOf(g,o),z:zOf(g,o)}}return sp.G};
  return this.gl=new Glow(this.q('.ovl'),{k:1,beds:g=>(GB[g]||[]).map(b=>b.id),at:id=>V.snapOf(BY[id]),key:id=>{const q=V.snapOf(BY[id]);return V.dpr+'.'+this.d+V.ask+q.map(v=>v.toFixed(1)).join()+plantsAt(id,this.d).map(p=>PLA.indexOf(p)+'.'+p.h).join()},pic:id=>{const q=V.snapOf(BY[id]);return bedPic(q,V.dpr,(x,b)=>LOOK.one(x,spec(BY[id].g),id,b))}})},
 warmF(){if(this.ph||this.V.playing)return;const g=this.glowF();g.stale(this.V.s<this.V.home().s*1.06&&!this.mode&&!this.sh?BED.filter(b=>b.g<17&&SHOW(b.g)).map(b=>b.id):null)},
 // ---- in an open garden
 glowS(S){if(S.L.rows||S.g>16)return null;if(S.gl)return S.gl;const V=this.V,sp={},spec=()=>{const k=V.state(S.g)+V.ask;if(sp.k!=k){sp.k=k;sp.G=specOf(S.g,{S:1,D:this.d,next:1,ask:V.ask,lit:V.lit,show:V.show,not:V.not,say:V.say})}return sp.G},D=V.dpr,f=v=>Math.round(v*D)/D,at=id=>{const q=S.L.Q.get(id),lv=q[2]>q[3],a=f(q[0]),b=f(q[1]);return lv?[a,b,f(q[0]+q[2])-a,f(q[3])]:[a,b,f(q[2]),f(q[1]+q[3])-b]};
  return S.gl=new Glow($('.obs',S.e),{k:1.7,beds:()=>[...S.L.Q.keys()],shade:[0,0,S.L.w,S.L.h],at,key:id=>V.dpr+'.'+this.d+V.ask+plantsAt(id,this.d).map(p=>PLA.indexOf(p)+'.'+p.h+'.'+p.e).join()+(V.lit?1:0),pic:id=>bedPic(at(id),V.dpr,(x,q)=>{const b=spec().beds.find(b=>b.id==id);b&&LOOK.bed(x,q,{...b,on:0,lit:0,dim:0,lv:!!S.L.lv,up:!S.L.lv,nonum:!!S.L.lv||!!S.L.beside})})})},
 hoverS(S,id){if(this.mode||S!=this.sh||!S.ok)return;const G=this.glowS(S);if(!G)return;if(id==null&&this.V.bed&&S.L.Q.has(this.V.bed))id=this.V.bed;const pk=id!=null&&id==this.V.bed;G.to(id,id==null?[]:kinOf(id,this.d,S.g),{pick:pk})}});
