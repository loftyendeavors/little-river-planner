// Pointing at a bed, and picking it: a line and a tray (his choice, December 25, 10:48 am, out of four; the glow, the farm that steps back and the two together are gone).
// The line: on the bed a press would pick, at once, a little off it so it shows on a white bed too. It does not travel.
// The tray: the ground under all beds of one variety that lie side by side is a clear step lighter, so they stand together. It stands still while the hand moves among them, and flows over to the next group. A bed alone has none, only its line. Where the variety grows elsewhere, a fainter tray comes once the hand rests.
// Nothing lies on a bed: its color and its words stay as they are, and the farm keeps all its color. Only a picked bed makes the others step back, because its card is then open.
const lift0=(px,k)=>Math.max(1,Math.round(px*k*devicePixelRatio))/devicePixelRatio/k;
// asked for in the address, to lay another shape beside it: #r=.5,ph=rd
const HASH=k=>(new RegExp('[#,]'+k+'=([^,]+)').exec(decodeURIComponent(location.hash))||[])[1];
const PSHADE=()=>+getComputedStyle(document.documentElement).getPropertyValue('--shdo')||.36,around=B=>{const a=Math.min(...B.map(q=>q[0])),b=Math.min(...B.map(q=>q[1]));return[a,b,Math.max(...B.map(q=>q[0]+q[2]))-a,Math.max(...B.map(q=>q[1]+q[3]))-b]},
 // two beds belong together when they lie side by side or end to end, no more than a bed's thickness apart
 besides=(a,b,T)=>{const dx=Math.max(a[0],b[0])-Math.min(a[0]+a[2],b[0]+b[2]),dy=Math.max(a[1],b[1])-Math.min(a[1]+a[3],b[1]+b[3]);return dx<=T&&dy<-3||dy<=T&&dx<-3},
 round8=(x,y,w,h,z)=>`M${r3(x+z)} ${r3(y)}h${r3(w-2*z)}a${r3(z)} ${r3(z)} 0 0 1 ${r3(z)} ${r3(z)}v${r3(h-2*z)}a${r3(z)} ${r3(z)} 0 0 1 ${r3(-z)} ${r3(z)}h${r3(2*z-w)}a${r3(z)} ${r3(z)} 0 0 1 ${r3(-z)} ${r3(-z)}v${r3(2*z-h)}a${r3(z)} ${r3(z)} 0 0 1 ${r3(z)} ${r3(-z)}z`,
 corner=q=>Math.min(q[2],q[3])*Math.min(.5,LOOK.LK.r);
class Glow{
 // host: where it lies. o.at(id): the bed's box there; o.beds(g): every bed there; o.pic(id): a bed's own picture; o.k: how large things are there
 constructor(host,o){this.o=o;this.host=host;this.e=frag('<div class="glo"><i class="sh8"></i><i class="sh8"></i><i class="fr8"></i><i class="ed8"></i><i class="ed8"></i></div>');const c=[...this.e.children];this.sh=c.slice(0,2);this.fr=c[2];this.ed=c.slice(3);host.prepend(this.e);this.on=null;this.far=[];this.ei=this.si=0;const go=()=>this.mark();
  // l t r b: the tray's sides; p: how far it reaches past the beds; a: 1 for a bed alone; g: how much it shows
  this.v={l:0,t:0,r:0,b:0,p:0,a:0,g:0};this.bx=new Sp({l:0,t:0,r:0,b:0,p:0,a:0},[v=>{Object.assign(this.v,v);go()}]);this.li=new Sp({o:0},[v=>{this.v.g=cl(v.o);go()}])}
 mark(){if(this.dirty)return;this.dirty=1;if(FILM)ticks.add(this);else requestAnimationFrame(()=>this.frame())}
 frame(){ticks.delete(this);if(!this.dirty)return;this.dirty=0;this.line()}
 // a tray at q, p past it on every side, the beds of these gardens cut out of it
 tray(e,q,p,o,gs){const w=q[2]+2*p,h=q[3]+2*p,X=q[0]-p,Y=q[1]-p,z=(this.thin||20)*Math.min(.5,LOOK.LK.r)+p,holes=gs.flatMap(g=>this.o.beds(g)).map(i=>this.o.at(i)).filter(b=>b[0]<X+w&&b[0]+b[2]>X&&b[1]<Y+h&&b[1]+b[3]>Y).map(b=>round8(b[0]-X,b[1]-Y,b[2],b[3],corner(b))).join('');e.style.cssText=`clip-path:path(evenodd,"${round8(0,0,w,h,z)}${holes}");transform:translate3d(${r3(X)}px,${r3(Y)}px,0);width:${r3(w)}px;height:${r3(h)}px;opacity:${r3(o)};visibility:visible`}
 line(){const v=this.v,f=this.fr,P=this.o.k>1?9:4.5;if(v.g>.004)this.tray(f,[v.l,v.t,v.r-v.l,v.b-v.t],v.p,v.g*cl(1-v.a*1.4),this.gs||[]);else if(f.style.visibility!='hidden')f.style.visibility='hidden';
  const L=[...(this.ex||[]).map(e=>[e,e.s.o]),...this.far.map(e=>[e,e.v*.62])];L.forEach(([e,o])=>{if(!e.fr){e.fr=frag('<i class="fr8"></i>');f.after(e.fr)}this.tray(e.fr,e.q,P,o,[e.g??(this.gs||[])[0]])});this.frs=(this.frs||[]).filter(e=>{if(L.some(x=>x[0]==e))return true;e.fr&&e.fr.remove();e.fr=null;return false});L.forEach(([e])=>this.frs.includes(e)||this.frs.push(e))}
 // the beds that belong together with this one. Back: one box when nothing else lies in it; else the row the bed stands in, and the others that join it
 group(id,kin){const at=i=>this.o.at(i),g=BY[id].g,K=kin.filter(i=>BY[i].g==g),q0=at(id),T=Math.min(q0[2],q0[3])*.9,lv=q0[2]>q0[3],walk=ok=>{const S=[id],R=K.slice();for(let i=0;i<S.length;i++)for(let j=R.length-1;j>=0;j--)if(ok(at(S[i]),at(R[j])))S.push(...R.splice(j,1));return S};
  const all=walk((a,b)=>besides(a,b,T)),box=around(all.map(at)),clear=(S,b)=>!this.o.beds(g).some(i=>{if(S.includes(i))return false;const q=at(i),x=q[0]+q[2]/2,y=q[1]+q[3]/2;return x>b[0]&&x<b[0]+b[2]&&y>b[1]&&y<b[1]+b[3]});if(clear(all,box))return{ids:all,box,ex:[]};
  const row=walk((a,b)=>besides(a,b,T)&&(lv?Math.abs(a[0]-b[0])<4&&Math.abs(a[2]-b[2])<8:Math.abs(a[1]+a[3]-b[1]-b[3])<4));return{ids:all,box:around(row.map(at)),ex:all.filter(i=>!row.includes(i))}}
 // point at a bed, or at none. kin: the beds of the same variety. pick: it is chosen: the line is its alone, and the others step back
 to(id,kin=[],o={}){const pk=!!o.pick;if(this.on==id&&this.pk==pk)return;this.on=id;this.pk=pk;drop(this.t);drop(this.t2);this.shade(pk?id:null);
  if(id==null){this.edge(null);this.gr=null;this.t=later(120,()=>{if(this.on!=null)return;this.li.go({o:0},{d:.24});this.dim([])});return}
  const G=pk?{ids:[id],box:this.o.at(id),ex:[]}:this.group(id,kin),key=G.ids.slice().sort().join()+'|'+G.box.map(Math.round),first=this.v.g<.05;this.gs=[...new Set([BY[id].g,...(this.gs||[]).slice(0,1)])];this.edge(id);if(this.gr==key)return;this.gr=key;
  const[x,y,w,h]=G.box,solo=G.ids.length<2,q=this.o.at(id),V=this.bx.now();this.thin=Math.min(q[2],q[3]);if(first||RM)this.bx.set({l:x,t:y,r:x+w,b:y+h,p:0,a:solo?1:0});
  // the side that goes ahead moves with the hand, the other follows softly
  const mx=x+w/2>(V.l+V.r)/2,my=y+h/2>(V.t+V.b)/2,L=s=>first?.3:s?.12:.2;this.bx.go({l:x,t:y,r:x+w,b:y+h,p:lift0(solo?2:this.o.k>1?10:5,1),a:solo?1:0},{n:2,d:.3,dc:{l:L(!mx),r:L(mx),t:L(!my),b:L(my)}});this.li.go({o:1},{d:.16});
  (this.ex||[]).forEach(e=>e.sp.halt());this.ex=G.ex.map(i=>{const e={q:this.o.at(i),s:{o:0}};e.sp=new Sp({o:0},[v=>{e.s.o=cl(v.o);this.mark()}]);e.sp.go({o:1},{d:.3});return e});
  // where else it grows, once the hand rests
  this.dim([]);const R=pk?[]:kin.filter(i=>!G.ids.includes(i));if(R.length)this.t2=later(150,()=>{if(this.on==null||this.gr!=key)return;const L=[],Q=R.slice();while(Q.length){const S=[Q.shift()],g=BY[S[0]].g;for(let i=0;i<S.length;i++)for(let j=Q.length-1;j>=0;j--)if(BY[Q[j]].g==g){const a=this.o.at(S[i]);if(besides(a,this.o.at(Q[j]),Math.min(a[2],a[3])*.9))S.push(...Q.splice(j,1))}const q=around(S.map(i=>this.o.at(i)));L.push(...(this.o.beds(g).some(i=>{if(S.includes(i))return false;const b=this.o.at(i),x=b[0]+b[2]/2,y=b[1]+b[3]/2;return x>q[0]&&x<q[0]+q[2]&&y>q[1]&&y<q[1]+q[3]})?S.map(i=>this.o.at(i)):[q]).map(q=>[q[0],q[1],q[2],q[3],g]))}this.dim(L)})}
 dim(L){this.far=this.far.filter(f=>f.v>.01);this.far.forEach(f=>{if(!L.some(q=>q.join()==f.k))f.sp.go({o:0},{d:.24})});L.forEach(q=>{let f=this.far.find(f=>f.k==q.join());if(!f){f={q:q.slice(0,4),k:q.join(),v:0,g:q[4]};f.sp=new Sp({o:0},[v=>{f.v=cl(v.o);this.mark()}]);this.far.push(f)}f.sp.go({o:1},{d:.3})})}
 // the line: on the bed at once, off the last one a little slower
 edge(id){const a=this.ed[this.ei],b=this.ed[this.ei^=1];[a,b].forEach(e=>e.getAnimations().forEach(x=>x.cancel()));const o=+a.style.opacity||0;a.style.opacity=0;if(o&&!RM)a.animate([{opacity:o},{opacity:0}],{duration:170*SLOW,easing:'ease-out'});if(id==null)return;const q=this.o.at(id);b.style.cssText=`transform:translate3d(${q[0]}px,${q[1]}px,0);width:${q[2]}px;height:${q[3]}px;border-radius:${corner(q)}px;opacity:1`;if(!RM)b.animate([{opacity:.35},{opacity:1}],{duration:90*SLOW,easing:'ease-out'})}
 // a bed is picked: the others step back behind it, and stay so when the next one is picked. Two sheets of shade, each with one bed cut out; one goes as the other comes
 shade(id){if(id==null&&!this.dk)return;const S=(e,o,d)=>{const n=+getComputedStyle(e).opacity;e.getAnimations().forEach(x=>x.cancel());e.style.opacity=o;e.style.visibility='visible';if(!RM)e.animate([{opacity:n},{opacity:o}],{duration:d*1000*SLOW,easing:'ease-out'}).finished.then(()=>{if(!+e.style.opacity)e.style.visibility='hidden'},()=>0);else if(!o)e.style.visibility='hidden'};S(this.sh[this.si],0,.24);this.dk=id!=null;if(id==null)return;const e=this.sh[this.si^=1],q=this.o.at(id),W=this.e.clientWidth,H=this.e.clientHeight,m=6;e.style.clipPath=`path(evenodd,"${round8(0,0,W,H,16)}${round8(q[0]-m,q[1]-m,q[2]+2*m,q[3]+2*m,corner(q)+m)}")`;S(e,PSHADE(),.24)}
 // the bed gives a little under the finger, and comes back
 press(id){if(this.on!=id||RM)return;const e=this.ed[this.ei];e.animate([{scale:1},{scale:.985}],{duration:LEN.press*1000*SLOW,easing:'ease-out',fill:'forwards'})}
 flare(){const e=this.ed[this.ei];if(RM)return;e.getAnimations().forEach(x=>x.cancel());e.animate([{scale:.985},{scale:1}],{duration:LEN.bed*1000*SLOW,easing:'cubic-bezier(.2,1.5,.35,1)'})}
 // a crop has gone in: its green runs along the bed from the picture to the number
 fill(id){if(RM)return;const q=this.o.at(id),[c,P]=this.o.pic(id),e=frag('<div class="lf8"></div>');e.style.cssText=`left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px;border-radius:${corner(q)}px`;c.style.cssText=`position:absolute;width:${c.width/devicePixelRatio}px;height:${c.height/devicePixelRatio}px`;this.e.append(e);runOver(e,c,q,P,q[2]>q[3],{d:LEN.grow}).then(()=>{c.style.left=c.style.top=-P+'px';e.append(c);later(260,()=>e.remove())})}
 // a garden opens: all of it goes, and at once
 off(){drop(this.t);drop(this.t2);this.on=null;this.gr=null;this.pk=false;this.edge(null);this.shade(null);if(!this.v.g)return;this.li.go({o:0},{d:LEN.press*2});this.dim([])}
 gone(){this.e.remove()}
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
 glowF(){if(this.gl)return this.gl;const V=this.V,O=()=>({S:V.s,D:this.d,ask:V.ask,dpr:V.dpr}),sp={},spec=g=>{const k=g+'|'+V.state(g)+V.s.toFixed(4);if(sp.k!=k){const o=O();sp.k=k;sp.G={...specOf(g,o),z:zOf(g,o)}}return sp.G};
  return this.gl=new Glow(this.q('.ovl'),{k:1,beds:g=>(GB[g]||[]).map(b=>b.id),at:id=>V.snapOf(BY[id]),pic:id=>{const q=V.snapOf(BY[id]);return bedPic(q,V.dpr,(x,b)=>LOOK.one(x,spec(BY[id].g),id,b))}})},
 // ---- in an open garden
 glowS(S){if(S.L.rows||S.g>16)return null;if(S.gl)return S.gl;const V=this.V,sp={},spec=()=>{const k=V.state(S.g)+V.ask;if(sp.k!=k){sp.k=k;sp.G=specOf(S.g,{S:1,D:this.d,next:1,ask:V.ask,lit:V.lit,show:V.show,not:V.not,say:V.say})}return sp.G},D=V.dpr,f=v=>Math.round(v*D)/D,at=id=>{const q=S.L.Q.get(id),lv=q[2]>q[3],a=f(q[0]),b=f(q[1]);return lv?[a,b,f(q[0]+q[2])-a,f(q[3])]:[a,b,f(q[2]),f(q[1]+q[3])-b]};
  return S.gl=new Glow($('.obs',S.e),{k:1.7,beds:()=>[...S.L.Q.keys()],at,pic:id=>bedPic(at(id),V.dpr,(x,q)=>{const b=spec().beds.find(b=>b.id==id);b&&LOOK.bed(x,q,{...b,on:0,lit:0,dim:0,lv:!!S.L.lv,up:!S.L.lv,nonum:!!S.L.lv||!!S.L.beside})})})},
 hoverS(S,id){if(this.mode||S!=this.sh||!S.ok)return;const G=this.glowS(S);if(!G)return;if(id==null&&this.V.bed&&S.L.Q.has(this.V.bed))id=this.V.bed;const pk=id!=null&&id==this.V.bed;G.to(id,id==null?[]:kinOf(id,this.d,S.g),{pick:pk})}});
