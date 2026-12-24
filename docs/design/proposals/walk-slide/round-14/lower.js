/* ---------- lean and lower: asked, never told ---------- */
/* one row of tomatoes on its strings, put together from rendered parts, so every vine can be let down and moved along by itself */
const RW=@@ROW@@,CZ=Math.cos(14*Math.PI/180),SY=Math.sin(14*Math.PI/180),WIREZ=66,GAPX=15,HDS=[1.2,-1.4,2.0,-.3,1.7,-1.0,.7,2.2,-.6],PARTS=['t0','t1','t2','hook','elbow','lying'];
const FT=['6 in.','1 ft','18 in.','2 ft'],INCH=[6,12,18,24],ez=t=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
/** g, W, H, s (px an inch), wy (the wire's place), cx (px of the row's middle), amt(i): inches let down for vine i, lv(i): 0 uneven heads, 1 level */
function rowArt(g,W,H,s,wy,cx,amt,lv,o={}){const X=x=>cx+x*s,Z=(z,y=0)=>wy+(WIREZ-z)*CZ*s-y*SY*s,put=(n,x,z,y=0)=>{const p=RW[n],im=pic['r_'+n];if(im.naturalWidth)g.drawImage(im,X(x+p[0]),Z(z,y)-p[1]*s,p[2]*s,p[3]*s)};
  /* the garden: tan with a thin white edge, a pale bed on it, as in the set-up film */
  const y0=Z(0,34),y1=Z(0,27),y2=Z(0,-12),y3=y2+3.4*s,y4=o.edge??H;g.fillStyle='#fff';g.fillRect(0,y0-2.5,W,2.5);let a=g.createLinearGradient(0,y0,0,y3+12*s);a.addColorStop(0,'#cbb38e');a.addColorStop(1,'#d2bb97');g.fillStyle=a;g.fillRect(0,y0,W,y4-y0);
  if(o.edge!=null){g.fillStyle='#fff';g.fillRect(0,y4,W,3);const q=g.createLinearGradient(0,y4+3,0,y4+18);q.addColorStop(0,'#14291f2e');q.addColorStop(1,'#14291f00');g.fillStyle=q;g.fillRect(0,y4+3,W,15)}
  a=g.createLinearGradient(0,y3,0,y3+1.6*s);a.addColorStop(0,'#5a43264d');a.addColorStop(1,'#5a432600');g.fillStyle=a;g.fillRect(0,y3,W,1.6*s);a=g.createLinearGradient(0,y1,0,y2);a.addColorStop(0,'#e8ede5');a.addColorStop(1,'#f5f8f2');g.fillStyle=a;g.fillRect(0,y1,W,y2-y1);a=g.createLinearGradient(0,y2,0,y3);a.addColorStop(0,'#e3e8de');a.addColorStop(1,'#d2d8cb');g.fillStyle=a;g.fillRect(0,y2,W,y3-y2);g.fillStyle='#ffffffb0';g.fillRect(0,y2-1,W,1.5);
  const n=Math.ceil(W/2/s/GAPX)+5,V=[];for(let i=-n;i<=n;i++){const k=(i+90)%9,am=amt(i),t=lv(i),seen=am<=12?am:12+(am-12)*.55;V.push({i,x:i*GAPX+am*GAPX/12,r:(i-2)*GAPX,hd:62.6+HDS[k]*(1-t)-seen,lane:((i+90)%3-1)*4.2,v:(i+90)%3})}
  /* shade under each vine */
  for(const v of V){g.save();g.translate(X(v.x),Z(0,2));g.scale(1,.2);const q=g.createRadialGradient(0,0,0,0,0,9*s);q.addColorStop(0,'#3d4a2a2b');q.addColorStop(1,'#3d4a2a00');g.fillStyle=q;g.beginPath();g.arc(0,0,9*s,0,7);g.fill();g.restore()}
  a=g.createLinearGradient(0,Z(0,12),0,Z(0,-11));for(const[t,o_]of[[0,0],[.18,.03],[.36,.1],[.5,.14],[.64,.1],[.82,.03],[1,0]])a.addColorStop(t,`rgba(84,68,38,${o_})`);g.fillStyle=a;g.fillRect(0,Z(0,12),W,Z(0,-11)-Z(0,12));
  /* the bare vine along the bed, from the root to its bend */
  for(const v of V){g.save();g.translate(X(v.r+.4),Z(0,v.lane));g.scale(1,.34);const q=g.createRadialGradient(0,0,0,0,0,2.6*s);q.addColorStop(0,'#4a3b2055');q.addColorStop(1,'#4a3b2000');g.fillStyle=q;g.beginPath();g.arc(0,0,2.6*s,0,7);g.fill();g.restore()}
  for(const v of [...V].sort((a,b)=>b.lane-a.lane||a.i-b.i)){const e=X(v.x-10),l=X(v.r-3);if(X(v.x+4)<0||l>W)continue;g.save();g.beginPath();g.rect(l,0,e-l,H+99);g.clip();put('lying',v.r,0,v.lane);g.restore();put('elbow',v.x,0,v.lane)}
  const line=(c,w,x1,y1,x2,y2)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};line('#73807a',Math.max(1.6,.34*s),-5,wy,W+5,wy);line('#ffffff8c',.8,-5,wy-.6,W+5,wy-.6);
  for(const v of V){if(X(v.x)<-18*s||X(v.x)>W+18*s)continue;const x=X(v.x),sy=wy+6*CZ*s,hy=Z(v.hd)+4*s;line('#8f9b8f',Math.max(1.5,.26*s),x,sy,x,hy);line('#fff',Math.max(1,.17*s),x,sy,x,hy);put('t'+v.v,v.x,v.hd);put('hook',v.x,WIREZ)}
  return{X,Z}}
/** Asked on the walk. Yes lets the picture down by what he lowers, one vine after the other, and opens how far. */
function lowered(h){const A=h==='A',R=S[A?'low':'lowB'];let P_=null,p=null,anim=0,gap=R.yes?0:1,cur=R.yes?INCH[R.ft]:0,lev=R.yes?1:0,wave=null;
  const text=()=>`${R.rows?R.rows.length+(R.rows.length===1?' row':' rows'):'Every row'}, ${FT[R.ft]}`;
  P_=page({tint:['#cfe3c4','#cfe3c4','#cfe3c4','#cfe3c4'],stage:0,q:A?'House A, tomatoes':'House B, cucumbers',g:'linear-gradient(90deg,#e6ecdf,#cfe3c4)',photo:(A?'':BG())+'<canvas class="rowc"></canvas>',words:FT,say:FT.map(()=>''),val:R.ft,put:j=>{R.ft=j;if(R.yes&&A)go(INCH[j])},step:96,head:()=>[R.yes?text():'Lowered this week?',''],key:()=>R.yes?'Save':'Yes',left:'<button class="k w" data-no></button>',paint:()=>paint()});
  p=$('#app>.pg:not(.was)');p.classList.add('low');if(!A)p.classList.add('cu');
  function paint(){if(!p)return;const c=$('.rowc',p);if(!c||c.closest('.was'))return;const t=$('.sh',p).offsetTop,W=c.clientWidth;if(!W||!t)return;if(!A){strip(c,'cuke',6);return}
    const H=t+76,[g,w]=sheet(c,H),wy=86,s=(t-wy-8)/80;rowArt(g,w,H,s,wy,w/2-4*s,i=>wave?wave(i)[0]:cur,i=>wave?wave(i)[1]:lev,{edge:t-4+gap*(innerHeight<700?28:36)})}
  /** All of them follow a change of how far; the first time they go one after the other, the leading vine first. */
  function go(to){const k=++anim,f=cur,s=performance.now(),first=lev===0;if(calm){cur=to;lev=1;gap=0;wave=null;paint();return}
    if(first){const T=1500,G=230;lev=1;cur=to;wave=()=>[0,0];(function st(t){if(k!==anim||!p.isConnected)return;const q=t-s;wave=i=>{const e=ez((q-(3-clamp(i,-4,3))*G)/T);return[to*e,e]};gap=1-(1-(1-clamp(q/420,0,1))**3);if(q>=T+7*G)wave=null;paint();if(wave)requestAnimationFrame(st)})(s);return}
    (function st(t){if(k!==anim||!p.isConnected)return;const e=1-(1-clamp((t-s)/420,0,1))**3;wave=null;cur=f+(to-f)*e;paint();if(e<1)requestAnimationFrame(st)})(s)}
  const no=$('[data-no]',p),yes=$('[data-n]',p);
  function mode(){p.classList.toggle('ask',!R.yes);no.textContent=R.yes?'Not every row':'No';$('.rail',p).inert=!R.yes;P_.show()}
  no.onclick=()=>{if(performance.now()-t0<300)return;if(R.yes)return to(A?'rows':'rowsB');R.yes=0;next()};
  yes.onclick=()=>{if(performance.now()-t0<300)return;if(R.yes)return next();R.yes=1;t0=performance.now();buzz(12);mode();if(A)go(INCH[R.ft])};
  mode();ready(PARTS.map(n=>'r_'+n),paint);paint();LW={set(a,l,w){gap=0;cur=a;lev=l;wave=w||null;anim++;paint()}}}
let LW=null;
/** Which rows: his beds, two rows each, all of them lowered until he presses one off. */
function rows(h){const A=h==='A',R=S[A?'low':'lowB'],BD=A?[4,3,2,1]:[1],all=BD.flatMap(b=>['W','E'].map(k=>b+k)),on=()=>R.rows||all;
  const show=plain({stage:0,q:'Press a row you did not lower',flat:1,photo:`<div class="rwf"><div style="max-height:${BD.length*150+24}px">${BD.map(b=>`<b>Bed ${b}</b>${['W','E'].map(k=>`<button data-r="${b+k}">${k==='W'?'West':'East'}<i>${TK}</i></button>`).join('')}`).join('')}</div></div>`,head:()=>[`${on().length} of ${all.length} rows`,`${FT[R.ft]} each.`,'Done'],lay:t=>{$('.rwf').style.height=t-18+'px'}});
  const re=()=>$$('[data-r]').forEach(e=>{const y=on().includes(e.dataset.r);e.classList.toggle('on',y);e.setAttribute('aria-pressed',y)});re();$$('[data-r]').forEach(e=>e.onclick=()=>{const L=on().slice(),i=L.indexOf(e.dataset.r);i<0?L.push(e.dataset.r):L.length>1&&L.splice(i,1);R.rows=L.length===all.length?null:L;buzz(8);re();show()})}
