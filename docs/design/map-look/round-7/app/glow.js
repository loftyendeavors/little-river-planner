// Pointing at a bed, and picking it: one light that goes over the farm. The farm falls into dusk; the light stands on the bed under the hand, and goes on to the next one when the hand does. The beds of the same variety come out of the dusk after it, the nearest first.
// Every bed has a picture of its own, made while nobody looks, that lies hidden exactly over the bed. Pointed at, it is solid from its first frame and rises. Only place, size and opacity move, so nothing is drawn under the hand.
// a bed is lifted by whole screen pixels and never enlarged, so its letters and its photo stay sharp
const liftBy=(px,k)=>Math.max(1,Math.round(px*k*devicePixelRatio))/devicePixelRatio/k;
class Glow{
 // host: where the pictures lie. o.at(id): the bed's box there; o.pic(id): [canvas, pad]; o.key(id): what the picture shows; o.shade: the dusk's box, or null for all of the host
 constructor(host,o){this.o=o;this.e=frag('<div class="glo"><i class="dusk"></i><i class="rip"></i><i class="sun"><u></u></i></div>');[this.sh,this.rp,this.sn]=this.e.children;if(o.shade)this.sh.style.cssText=`left:${o.shade[0]}px;top:${o.shade[1]}px;width:${o.shade[2]}px;height:${o.shade[3]}px;border-radius:16px`;host.prepend(this.e);this.L=new Map();this.on=null;this.kin=[];
  this.ss=new Sp({o:0},[[this.sh,v=>({opacity:''+r3(cl(v.o))})]]);
  // the light: its middle, its measure, how bright. It is soft and has no edge; the crisp edge is the bed's own, and comes up on it as the light arrives
  this.bw=this.bh=10;this.li=new Sp({x:0,y:0,w:10,h:10,o:0},[[this.sn,v=>({transform:`translate3d(${r3(v.x-this.bw/2)}px,${r3(v.y-this.bh/2)}px,0) scale(${r5(v.w/this.bw)},${r5(v.h/this.bh)})`,opacity:''+r3(cl(v.o))})]])}
 // a bed's own picture, made once for what it shows. k: how far it has risen
 item(id){let i=this.L.get(id);if(!i){const e=frag('<div class="lf"><b></b><u></u><div class="lp"></div></div>');this.e.append(e);i={e,k:'',m:3,z:.04,sh:e.children[0],ed:e.children[1],p:e.children[2]};
   // it stays solid while it is anywhere but in its place; only there, where it covers the bed it came from to the pixel, does it go
   i.s=new Sp({k:0,r:0},[[e,v=>({transform:`translate3d(${i.x||0}px,${r3((i.y||0)-v.k*i.m)}px,0) scale(${r5(1+v.k*i.z)})`,opacity:i.up?'1':''+r3(cl(v.k*6))})],[i.sh,v=>({opacity:''+r3(cl(v.k))})],[i.ed,v=>({opacity:''+r3(cl(v.r))})]]);this.L.set(id,i)}
  const k=this.o.key(id);if(i.k!=k){i.k=k;const q=this.o.at(id),[c,P]=this.o.pic(id);i.q=q;i.x=q[0];i.y=q[1];const w=q[2],h=q[3];i.e.style.width=w+'px';i.e.style.height=h+'px';i.p.textContent='';if(c){c.style.cssText=`left:${-P}px;top:${-P}px;width:${c.width/devicePixelRatio}px;height:${c.height/devicePixelRatio}px`;i.p.append(c)}i.s.halt();i.s.show(i.s.v)}return i}
 warm(ids){const L=[...ids],n=this.wn=(this.wn||0)+1,f=()=>{if(this.wn!=n||!this.e.isConnected)return;const t=performance.now();while(L.length&&performance.now()-t<5)this.item(L.shift());if(L.length)(window.requestIdleCallback||setTimeout)(f,{timeout:900});else if(!this.pm&&!FILM){this.pm=1;this.prime()}};(window.requestIdleCallback||setTimeout)(f,{timeout:900})}
 // his laptop's graphics take up to half a second the first time they meet a picture. So each is shown once, too faint to see, a few at a time, before the hand comes
 prime(){const L=[...this.L.values()],f=()=>{const P=L.splice(0,8).filter(i=>i.s.v.k==0&&!i.s.run);P.forEach(i=>[i.e,i.sh,i.ed].forEach(e=>e.style.opacity='.012'));if(!this.ss.v.o)this.sh.style.opacity='.004';if(!this.li.v.o)this.sn.style.opacity='.004';requestAnimationFrame(()=>requestAnimationFrame(()=>{P.forEach(i=>{if(i.s.v.k==0)[i.e,i.sh,i.ed].forEach(e=>e.style.opacity='0')});if(L.length&&this.e.isConnected)f();else{if(!this.ss.v.o)this.sh.style.opacity='0';if(!this.li.v.o)this.sn.style.opacity='0'}}))};f()}
 rise(id,k,o,r=0){const i=this.item(id);i.up=k>0;i.s.go({k,r},{d:LEN.bed,...o});return i}
 // back into its place, quicker than it rose
 sink(x){x.up=0;x.e.style.zIndex=2;x.s.go({k:0,r:0},{d:LEN.bed*.75})}
 // where a bed stands once it has risen by k
 high(i,k){const q=i.q,z=1+k*i.z;return{x:q[0]+q[2]/2,y:q[1]+q[3]/2-k*i.m,w:q[2]*z,h:q[3]*z}}
 // the light goes to a bed; from nowhere, it comes up where the bed is
 light(b,o={}){const s=this.li,w=Math.round(b.w),h=Math.round(b.h),far=s.v.o?Math.hypot(b.x-s.v.x,b.y-s.v.y):0;if(w!=this.bw||h!=this.bh){this.bw=w;this.bh=h;this.sn.style.width=w+'px';this.sn.style.height=h+'px'}s.go({...b,o:1},{d:o.d||LEN.light+Math.min(.12,far/6000),from:s.v.o||s.run?null:{x:b.x,y:b.y,w:b.w*.94,h:b.h*.94,o:0}})}
 // point at a bed (or at none). kin: the beds of the same variety. pick: it is chosen: the others go back into the dusk, the dusk is deeper, and it stands higher
 to(id,kin=[],o={}){if(id!=null&&this.eo&&this.eo.run)this.eo.set({o:1});const pk=!!o.pick;if(this.on==id&&this.pk==pk)return;const was=this.on,old=this.kin;this.on=id;this.kin=pk?[]:kin;this.pk=pk;drop(this.t);const S=new Set(id==null?[]:[id,...this.kin]);[was,...old].forEach(i=>{if(i==null||S.has(i))return;const x=this.L.get(i);x&&this.sink(x)});
  if(id==null){this.li.go({o:0},{d:LEN.bed});this.t=later(60,()=>{if(this.on==null)this.ss.go({o:0},{d:LEN.dusk})});return}
  const x=this.item(id),K=pk?1.7:1;x.m=liftBy(3,K);x.z=0;x.e.style.zIndex=4;this.rise(id,K,pk?{n:2,d:LEN.small}:{},1);this.light(this.high(x,K));
  const c=this.mid(id),R=this.kin.map(i=>{const m=this.mid(i);return[i,Math.hypot(m[0]-c[0],m[1]-c[1])]}).sort((a,b)=>a[1]-b[1]),far=Math.max(1,...R.map(k=>k[1]));
  const rest=()=>{if(this.on!=id)return;this.ss.go({o:pk?1:.84},{d:LEN.dusk});R.forEach(([i,d])=>{const y=this.item(i);y.e.style.zIndex=3;y.m=liftBy(1.5,1);y.z=0;this.rise(i,1,{d:LEN.small,w:30+d/far*STEP*2})})};
  if(pk||this.ss.v.o>0||RM)rest();else this.t=later(80,rest)}
 mid(id){const q=this.o.at(id);return[q[0]+q[2]/2,q[1]+q[3]/2]}
 // the finger comes down on a bed: it gives. Let go, the light goes out from its edge once
 press(id){if(this.on!=id||RM)return;const x=this.L.get(id);x&&x.s.go({k:this.pk?.9:.15},{d:LEN.press});const q=x&&this.high(x,this.pk?.9:.15);q&&this.li.go(q,{d:LEN.press})}
 flare(id){if(RM)return;const x=this.item(id),b=this.high(x,1.7),r=this.rp,g=Math.min(b.w,b.h)*.62+10,w=Math.round(b.w+2*g),h=Math.round(b.h+2*g);r.style.width=w+'px';r.style.height=h+'px';const at=(a,c)=>`translate3d(${r3(b.x-w*a/2)}px,${r3(b.y-h*c/2)}px,0) scale(${r5(a)},${r5(c)})`;r.getAnimations().forEach(a=>a.cancel());r.animate([{transform:at(b.w/w,b.h/h),opacity:.95},{transform:at(1,1),opacity:0}],{duration:LEN.far*1000*SLOW,easing:'cubic-bezier(.12,.7,.25,1)'})}
 // new days, other questions: the hidden pictures are out of date
 stale(ids){this.L.forEach(i=>{if(i.s.v.k<.01)i.k=''});if(ids)this.warm(ids)}
 // a crop has gone in: its green runs along the bed from the picture to the number, and the bed settles
 fill(id){const x=this.item(id),c=x.p.firstChild;if(RM||!c)return;x.e.style.zIndex=5;this.rise(id,1,{},1);const q=x.q,h=runOver(x.e,c,q,6,q[2]>q[3],{d:LEN.grow});later(LEN.grow*1000+240,()=>{if(this.on!=id)this.sink(x)});h.then(()=>x.p.append(c))}
 // a garden opens: the light, the dusk and the beds in it go together, and at once
 off(){drop(this.t);if(this.on==null&&!this.ss.v.o&&!this.li.v.o)return;const L=[this.on,...this.kin].map(i=>i!=null&&this.L.get(i)).filter(Boolean);this.on=null;this.kin=[];this.pk=false;const o=this.eo||(this.eo=new Sp({o:1},[[this.e,v=>({opacity:r3(cl(v.o))||'0'})]]));o.go({o:0},{d:LEN.press*1.5,done:()=>{if(this.on==null){L.forEach(x=>{x.up=0;x.s.halt();x.s.set({k:0,r:0})});this.li.set({o:0});this.ss.set({o:0})}o.set({o:1})}})}
 gone(){this.wn=0;this.e.remove()}
}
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
  return this.gl=new Glow(this.q('.ovl'),{at:id=>V.snapOf(BY[id]),key:id=>{const q=V.snapOf(BY[id]);return V.dpr+'.'+this.d+V.ask+q.map(v=>v.toFixed(1)).join()+plantsAt(id,this.d).map(p=>PLA.indexOf(p)+'.'+p.h).join()},pic:id=>{const q=V.snapOf(BY[id]);return bedPic(q,V.dpr,(x,b)=>LOOK.one(x,spec(BY[id].g),id,b))}})},
 warmF(){if(this.ph||this.V.playing)return;const g=this.glowF();g.stale(this.V.s<this.V.home().s*1.06&&!this.mode&&!this.sh?BED.filter(b=>b.g<17&&SHOW(b.g)).map(b=>b.id):null)},
 // ---- in an open garden
 glowS(S){if(S.L.rows||S.g>16)return null;if(S.gl)return S.gl;const V=this.V,sp={},spec=()=>{const k=V.state(S.g)+V.ask;if(sp.k!=k){sp.k=k;sp.G=specOf(S.g,{S:1,D:this.d,next:1,ask:V.ask,lit:V.lit,show:V.show,not:V.not,say:V.say})}return sp.G},D=V.dpr,f=v=>Math.round(v*D)/D,at=id=>{const q=S.L.Q.get(id),lv=q[2]>q[3],a=f(q[0]),b=f(q[1]);return lv?[a,b,f(q[0]+q[2])-a,f(q[3])]:[a,b,f(q[2]),f(q[1]+q[3])-b]};
  return S.gl=new Glow($('.obs',S.e),{shade:[0,0,S.L.w,S.L.h],at,key:id=>V.dpr+'.'+this.d+V.ask+plantsAt(id,this.d).map(p=>PLA.indexOf(p)+'.'+p.h+'.'+p.e).join()+(V.lit?1:0),pic:id=>bedPic(at(id),V.dpr,(x,q)=>{const b=spec().beds.find(b=>b.id==id);b&&LOOK.bed(x,q,{...b,on:0,lit:0,dim:0,lv:!!S.L.lv,up:!S.L.lv,nonum:!!S.L.lv||!!S.L.beside})})})},
 hoverS(S,id){if(this.mode||S!=this.sh||!S.ok)return;const G=this.glowS(S);if(!G)return;if(id==null&&this.V.bed&&S.L.Q.has(this.V.bed))id=this.V.bed;const pk=id!=null&&id==this.V.bed;G.to(id,id==null?[]:kinOf(id,this.d,S.g),{pick:pk})}});
