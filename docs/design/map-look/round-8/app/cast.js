// A garden opens out of its own place and goes back there. What travels is the garden itself: its soil, every bed with its photo, its rows and its number, and then its words. The painter hands it over in pieces (PAINT.cast); only place, size and opacity move, on springs, so it can be turned round at any moment.
// Beds go within their soil: where the soil is (p) and where the bed is in it (q) are two numbers, so no bed ever stands past the edge. The bed under the hand is quickest, the others take up to LAG longer; the words of a bed come when it lands.
// A bed is in three pieces when its shape changes on the way: its two ends keep their round and the photo stays a photo, only the middle grows longer.
class Cast{
 constructor(key,g,pics){this.key=key;this.g=g;this.pics=pics;this.state=''}
 // the pieces into canvases that are already there. host: where they move; o: the opened soil's box
 dress(host,o){if(this.F)return;const F=this.F=frag('<div class="cast"></div>'),B=this.B=new Map(),W=this.W=[];F.style.opacity='0';this.pics.forEach(p=>{const c=p.c||small(p.b),[X,Y,w,h]=p.q;p.b=p.c=null;c.classList.add('pc3');F.append(c);if(p.k=='word'){c.style.left=X+o[0]+'px';c.style.top=Y+o[1]+'px';W.push({ids:p.ids,s:new Sp({y:0,o:0},[[c,v=>({transform:`translate3d(0,${r3(v.y)}px,0)`,opacity:''+r3(cl(v.o))})]])});return}
   const id=p.k=='soil'?'soil':p.id,to=p.k=='soil'?null:p.to;let b=B.get(id);if(!b)B.set(id,b={id,lv:p.lv,to:to&&[to[0]+o[0],to[1]+o[1],to[2],to[3]],sl:[]});b.sl.push([c,p.k,p.q])});
  this.R0=this.R1=o;const rel=q=>[(q[0]-o[0])/o[2],(q[1]-o[1])/o[3],q[2]/o[2],q[3]/o[3]];B.forEach(b=>{b.to=b.to||o;b.fa=b.fb=rel(b.to);b.s=new Sp({p:1,q:1,a:0},b.sl.map(([c,k,q])=>[c,v=>({transform:this.put(b,k,q,this.box(b,v))})]))});
  const at=$(':scope>.osh',host);at?at.before(F):host.prepend(F);this.pics=null;this.fo=new Sp({o:0},[[F,v=>({opacity:''+r3(cl(v.o))})]]);this.home=null;return this}
 // the pictures handed to their canvases a few at a time, while nothing else moves; f: what then
 prep(f){const L=this.pics,g=()=>{if(this.run==-1||this.pics!=L)return;let n=0;for(const p of L)if(!p.c&&n<4){p.c=small(p.b);p.b=null;n++}n?requestAnimationFrame(g):f&&f()};L?g():f&&f()}
 // the farm as it lies now: where the soil and every bed come from, or go back to
 far(c){const S=this.R0=c.soil;this.B.forEach((b,id)=>{const f=id=='soil'?S:c.from.get(id);b.f=f||b.f||S;b.fa=[(b.f[0]-S[0])/S[2],(b.f[1]-S[1])/S[3],b.f[2]/S[2],b.f[3]/S[3]]})}
 // where a bed is: in the soil as it lies at this moment. How thick it is goes by its own length, never by the soil's: so it is never fat on the way, and its pictures stay round. a: how far the opened garden stood aside
 box(b,v){const m=(A,B,t)=>A.map((x,i)=>x+(B[i]-x)*t),Z=m(this.R0,this.R1,v.p),r=m(b.fa,b.fb,v.q);const w=r[2]*Z[2],h=r[3]*Z[3],o={x:Z[0]+r[0]*Z[2]+v.a,y:Z[1]+r[1]*Z[3],w,h,q:v.q};if(b.id=='soil'||!b.f)return o;const[l,t]=b.lv?[2,3]:[3,2],F=b.f,E=b.to,d=E[l]-F[l],u=Math.abs(d)>12?cl(((b.lv?w:h)-F[l])/d):cl(v.q),T=F[t]+(E[t]-F[t])*u;if(b.lv){o.y+=(h-T)/2;o.h=T}else{o.x+=(w-T)/2;o.w=T}return o}
 // where one piece of a bed is when the bed is at v. A tower stays round, and small on the way: the row turns like a string of beads
 put(b,k,[X,Y],v){const[,,W,H]=b.to,t3=(x,y,a,c)=>`translate3d(${r3(x)}px,${r3(y)}px,0) scale(${r5(a)},${r5(c)})`,lv=b.lv,T=Math.min(W,H);if(k=='w'&&b.f&&Math.abs(W/H-1)<.12){const f=Math.min(b.f[2],b.f[3]),g=f+(T-f)*Math.pow(cl(v.q),2.2)*Math.max(1,v.q),d=g/T;return t3(v.x+v.w/2-g/2+X*d,v.y+v.h/2-g/2+Y*d,d,d)}if(k=='w'||k=='soil'){const a=v.w/W,c=v.h/H;return t3(v.x+X*a,v.y+Y*c,a,c)}const s=lv?v.h/H:v.w/W;
  if(k=='a')return lv?t3(v.x+X*s,v.y+Y*s,s,s):t3(v.x+X*s,v.y+v.h-(H-Y)*s,s,s);if(k=='c')return lv?t3(v.x+v.w-(W-X)*s,v.y+Y*s,s,s):t3(v.x+X*s,v.y+Y*s,s,s);
  const m=Math.max(.0005,((lv?v.w:v.h)-2*T*s)/((lv?W:H)-2*T));return lv?t3(v.x+T*s+(X-T)*m,v.y+Y*s,m,s):t3(v.x+X*s,v.y+T*s+(Y-T)*m,s,m)}
 // the names the beds carry on the farm go with them and fade on the way: the hidden pictures the light uses (glow.js), lent for the time
 names(gl){if(!gl)return;this.B.forEach((b,id)=>{if(b.nm||id=='soil')return;const i=gl.L.get(id),c=i&&i.p.firstChild;if(!c||i.k!=gl.o.key(id))return;const q=i.q,P=6;b.nm={i,k:i.k,c,css:c.style.cssText};c.style.left=c.style.top='0';c.classList.add('pc3');b.sl[b.sl.length-1][0].after(c);b.s.parts=b.s.parts.filter(p=>p[0]!=c);b.s.parts.push([c,z=>{const v=this.box(b,z),s=b.lv?v.h/q[3]:v.w/q[2];return{transform:`translate3d(${r3(v.x-P*s)}px,${r3(b.lv?v.y-P*s:v.y+v.h-(q[3]+P)*s)}px,0) scale(${r5(s)})`,opacity:''+r3(cl(1-z.q/.24))}}])})}
 giveBack(){this.B&&this.B.forEach(b=>{const n=b.nm;if(!n)return;b.nm=null;b.s.halt();b.s.parts=b.s.parts.filter(p=>p[0]!=n.c);n.c.classList.remove('pc3');n.c.remove();if(n.i.k==n.k&&!n.i.p.firstChild){n.c.style.cssText=n.css;n.i.p.append(n.c)}})}
 // c: {from: where each bed lies on the farm, soil: the soil there, at: the hand, gl: the farm's light, dark: the farm is not to be seen, w: wait, dx: the opened garden stood this far aside, done}
 go(on,c){const run=this.run=(this.run||0)+1,fresh=this.state=='',rest=this.state=='open';this.state=on?'on':'off';if(fresh||rest)this.far(c);const S=c.soil,at=c.at||[S[0]+S[2]/2,S[1]+S[3]/2],D=new Map();let mx=1,left=0;this.B.forEach((b,id)=>{const f=b.f,d=id=='soil'?0:Math.hypot(f[0]+f[2]/2-at[0],f[1]+f[3]/2-at[1]);D.set(id,d);mx=Math.max(mx,d)});if(!c.dark)this.names(c.gl);
  const w0=c.w||0,soft=!c.dark&&![...this.B.values()].some(b=>b.nm),d=LEN.garden*(on?1:.84),fin=()=>{this.state=on?'open':'home';c.done&&c.done()},one=()=>{if(this.run==run&&!--left){if(!on&&soft)this.fo.go({o:0},{d:LEN.press,done:fin});else fin()}};
  // how much it shows is settled before anything moves: a garden closed before its pieces have begun is home at once, and must then be gone
  if(rest)this.fo.set({o:1});if(c.dark)this.fo.go({o:on?1:0},{d:on?LEN.small:LEN.garden*.62,w:on?w0:0,...(fresh?{from:{o:on?0:1}}:{})});else if(on&&fresh&&soft)this.fo.go({o:1},{d:LEN.press*1.4,from:{o:0}});else this.fo.set({o:1});left=this.B.size;
  this.B.forEach((b,id)=>{const k=id=='soil'?0:D.get(id)/mx;b.s.go({p:on?1:0,q:on?1:0,a:0},{d,dc:{q:d*(1+LAG*k*(on?1:.5))},e:.3,w:w0,done:one,...(fresh?{from:{p:on?0:1,q:on?0:1,a:0}}:!on&&c.dx?{from:{a:c.dx}}:{})})});
  this.W.forEach(x=>{const k=Math.min(...x.ids.map(i=>D.get(i)??0))/mx;if(on)x.s.go({y:0,o:1},{d:LEN.small,w:w0+LEN.garden*((this.in?690:430)+LAG*600*k),...(fresh?{from:{y:14,o:0}}:{})});else x.s.go({y:5,o:0},{d:.15})});}
 // it has done its part: the finished picture lies in its place, or the farm does
 hide(){if(this.F&&this.fo){this.fo.set({o:0});if(this.state=='home'){this.giveBack();this.state=''}}}
 // set out in its opened state, unseen: ready to go home
 park(){this.state='open';this.B.forEach(b=>b.s.set({p:1,q:1,a:0}));this.W.forEach(x=>x.s.set({y:0,o:1}));return this}
 // shown once, too faint to see, so the first real frame costs nothing
 prime(){if(FILM||!this.F)return;this.F.style.opacity='.006';requestAnimationFrame(()=>requestAnimationFrame(()=>{if(this.F&&(this.state=='open'||!this.state)&&!this.fo.v.o)this.F.style.opacity='0'}))}
 gone(){this.run=-1;if(!this.F){this.pics&&this.pics.forEach(p=>p.c&&smallOff(p.c));this.pics=null;return}this.giveBack();this.B.forEach(b=>{b.s.halt();b.sl.forEach(s=>smallOff(s[0]))});const L=this.W.map(x=>{x.s.halt();return x.s.parts[0][0]});L.forEach(smallOff);this.F.remove();this.F=null}
}
Object.assign(Desk.prototype,{
 castKey(g){const V=this.V,[W,H]=this.room();return[g,this.d,V.state(g).replace(V.bed||'~',''),V.ask,V.lit?[...V.lit.keys()].join()+'/'+V.show.join():'',W,H,V.dpr,TURNED[g]?1:0,(V.s*14.6).toFixed(1)].join('|')},
 // ask the painter for a garden in pieces. pri: how soon; f: what then
 castWant(g,pri,f){if(this.ph||RM||this.rowsIn(g))return;const V=this.V,k=this.castKey(g),C0=this.casts||(this.casts=new Map()),A=this.castAsk||(this.castAsk=new Map()),c=C0.get(g);if(c&&c.key==k){f&&f(c);return}const a=A.get(g);if(a&&a.k==k){f&&a.f.push(f);if(f&&ST.jobs.has(a.slot))ST.jobs.get(a.slot).pri=pri;return}
  const[W,H]=this.room(),L=laidOf(g,W,H),F=V.castFrom(g),three=castBoxes(g,L).some(([id,q])=>{const f=F.get(id);return f&&Math.abs(q[2]/q[3]-1)>.12&&Math.abs(f[2]/f[3]/(q[2]/q[3])-1)>.03}),n={k,f:f?[f]:[],slot:f||pri<7?'cast'+g:'castw'+pri};A.set(g,n);
  ST.ask(n.slot,{t:'cast',g,W,H,dpr:V.dpr,three,o:{lit:V.lit,show:V.show,not:V.not,on:null,say:V.say,ask:V.ask},D:this.d},pri,all=>{if(A.get(g)==n)A.delete(g);const N=new Cast(k,g,all),was=C0.get(g),S=this.sh;if(was&&was.state!='on'&&was.state!='off'){was.gone();C0.delete(g)}else if(was){was.old=1}
   C0.delete(g);C0.set(g,N);this.castTrim();n.f.length?n.f.forEach(f=>f(N)):N.prep(()=>{if(!S&&this.sh||N.F||this.casts.get(g)!=N)return;
   // the open garden has changed: the pieces that will carry it home are laid ready
   if(S&&this.sh==S&&S.g==g&&S.ok&&this.castKey(g)==k){this.castSet(N,S);N.park().prime();S.C=N}})})},
 castTrim(){const L=[...this.casts.entries()];for(const[g,c]of L){if(this.casts.size<=4)break;if(c.state=='on'||c.state=='off'||this.sh&&this.sh.g==g||this.sh&&this.sh.C==c)continue;c.gone();this.casts.delete(g)}},
 castSet(C,S){if(C.F)return C;const E=S?[S.e.offsetLeft,S.e.offsetTop]:this.spotOf(C.g),L=S?S.L:laidOf(C.g,...this.room());C.in=!!L.beside;return C.dress(this.q('.ovl'),[E[0],E[1],L.w,L.h])},
 // where the corner of an opened garden lies
 spotOf(g){const V=this.V,[W,H]=this.room(),L=laidOf(g,W,H),D=V.dpr,f=v=>Math.round(v*D)/D;return[f((V.mw-L.w)/2),f(112+Math.max(0,(H-L.h)/2.2))]},
 castFar(g,at){const V=this.V;return{from:V.castFrom(g),soil:V.scr(sheetOf(g)),at,gl:this.gl}},
 // the hand comes down on a garden, or on the arrow to one: its pieces are laid ready before it lifts
 ready(g){if(g==null||this.ph||RM||this.sh&&this.sh.g==g)return;this.castWant(g,0,C=>C.prep(()=>{if(!C.F&&!(this.sh&&this.sh.g==g)&&C.pics){this.castSet(C);C.prime()}}))}
});
addEventListener('pointerdown',e=>{const k=CUR;if(!k||k.ph)return;const a=e.target.closest('[data-a^="gturn:"]');if(a&&k.sh){const i=GO.indexOf(k.g)+ +a.dataset.a.slice(6);k.ready(GO[(i+GO.length)%GO.length])}else if(!k.sh&&(!k.mode||k.mode=='og')&&e.target.closest('.map')&&k.tb!=null)k.ready(BY[k.tb].g==18?17:BY[k.tb].g)},true);
