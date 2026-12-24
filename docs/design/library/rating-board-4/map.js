// The farm, drawn. farm({view,scale,date|season,way,...}) gives one <svg>; every size in it is a screen pixel, so a name is as large as it says.
const JD=188,MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MS=[0,31,59,90,120,151,181,212,243,273,304,334],dd=n=>{let m=11;while(MS[m]>n)m--;return MO[m]+' '+(n-MS[m]+1)};
const PF=20/56.5;                                                        // feet in one pixel of the ground
const cv=document.createElement('canvas').getContext('2d'),tw=(s,z=100,w=640)=>{cv.font=`${w} 100px IS`;return cv.measureText(s).width*z/100};
const rgb=k=>[1,3,5].map(i=>parseInt(k.slice(i,i+2),16)),hex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v+(y[i]-v)*t))},lum=k=>{const v=rgb(k).map(x=>(x/=255)<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]},inkOn=k=>lum(k)>.2?'#13241c':'#fff';
const hsl=k=>{const[r,g,b]=rgb(k).map(v=>v/255),M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,d=M-m,s=d?d/(1-Math.abs(2*l-1)):0;let h=0;if(d)h=M==r?((g-b)/d+6)%6:M==g?(b-r)/d+2:(r-g)/d+4;return[h*60,s,l]},toHex=(h,s,l)=>{const f=n=>{const q=(n+h/30)%12,a=s*Math.min(l,1-l);return 255*(l-a*Math.max(-1,Math.min(q-3,9-q,1)))};return hex([f(0),f(8),f(4)])};
// growing: the crop's own hue, light. Picking: the crop's color itself
const PALE=k=>{const[h,s,l]=hsl(k);return toHex(h,Math.min(.5,s*1.05+.03),.70+.24*l)},OPENC='#e4f3ea',OPENT='#1b6a43',SOIL='#e9ddc6',EDGE='#cdb996';
const BY=Object.fromEntries(BED.map(b=>[b.id,b])),INB=id=>PLA.filter(p=>p.b==id).sort((a,b)=>a.a-b.a);
// how wide a bed is drawn, on the ground's own pixels: nearly up to its neighbor, so its name has room. Its length is true.
const WIDE={0:14.2,1:12.8,2:12.8,3:11.4,4:12.8,5:16.6,6:16.6,7:12,8:12,9:12,10:15,11:15.6,12:14.6,13:12.8,14:14,15:14,16:6};
const box=b=>{let L=b.fl/PF,W=WIDE[b.g]||b.fw/PF;if(b.g==11)L=38.5;if(b.id=='crates'){L=181.5;W=41.7}return b.e||b.id=='crates'?[b.x-L/2,b.y-W/2,L,W]:[b.x-W/2,b.y-L/2,W,L]};
// ---- what stands where: cells, each a crop on a stretch of a bed ----
const cellsOn=(b,d)=>{const L=b.fl,out=[];INB(b.id).filter(p=>p.a<=d&&p.e>=d).sort((p,q)=>p.a0-q.a0).forEach(p=>{out.push({b,c:p.c,k:p.k,vs:[p],f0:p.a0/L,f1:Math.min(1,p.a1/L),r:p.r,pick:p.h<=d,p})});return out};
const whole=cs=>cs.length>1&&cs.every(c=>c.r&&c.c==cs[0].c)&&cs.reduce((n,c)=>n+c.r.count,0)>=cs[0].r.total?[{...cs[0],r:null,vs:cs.flatMap(c=>c.vs)}]:cs;
const cellsSeason=b=>{const L=b.fl,seq=[];INB(b.id).forEach(p=>{const q=seq[seq.length-1];if(q&&q.c==p.c)q.vs.push(p),q.e=Math.max(q.e,p.e);else{const s=seq.find(x=>x.c==p.c&&x.e>p.a);s?s.vs.push(p):seq.push({c:p.c,k:p.k,a:p.a,e:p.e,vs:[p]})}});
 if(!seq.length)return[];const same=seq.length>1&&seq.every(s=>s.a==seq[0].a),w=same?seq.map(s=>s.vs.reduce((n,p)=>n+p.ft,0)):seq.map(s=>s.e-s.a+7),T=w.reduce((a,c)=>a+c,0);let f=w.map(x=>x/T);
 if(seq.length==2&&!same)f=f[0]>.75?[.66,.34]:f[0]<.35?[.36,.64]:f[0]>.5?[.6,.4]:[.5,.5];let at=0;return seq.map((s,i)=>{const c={b,c:s.c,k:s.k,vs:s.vs,f0:at,f1:at+=f[i],pick:1,sea:1};return c})};
const rectOf=(c)=>{const[x,y,w,h]=box(c.b),n=c.r?c.r.count/c.r.total:1,s=c.r?c.r.start/c.r.total:0;return c.b.e?[x+w*c.f0,y+h*s,w*(c.f1-c.f0),h*n]:[x+w*s,y+h*c.f0,w*n,h*(c.f1-c.f0)]};
// ---- neighbors of one crop become one planting ----
const runs=(cells,join)=>{const R=[];cells.forEach(c=>{c.q=rectOf(c)});const used=new Set();
 cells.forEach(c=>{if(used.has(c))return;const run=[c];used.add(c);let grew=join;while(grew){grew=false;cells.forEach(o=>{if(used.has(o)||o.c!=c.c||o.b.g!=c.b.g||o.r||c.r||!!o.pick!=!!c.pick&&!c.sea)return;const hit=run.some(m=>{const[a,b]=[m.q,o.q];if(m.b==o.b)return Math.abs(m.f1-o.f0)<.03||Math.abs(o.f1-m.f0)<.03;const e=m.b.e,al=e?[a[0],a[2],b[0],b[2]]:[a[1],a[3],b[1],b[3]],ac=e?[a[1],a[3],b[1],b[3]]:[a[0],a[2],b[0],b[2]],gap=ac[0]<ac[2]?ac[2]-ac[0]-ac[1]:ac[0]-ac[2]-ac[3],ov=Math.min(al[0]+al[1],al[2]+al[3])-Math.max(al[0],al[2]);return gap<5.2&&gap>-6&&ov>.55*Math.min(al[1],al[3])});if(hit){run.push(o);used.add(o);grew=true}})}
  R.push({c:c.c,k:c.k,cells:run,pick:c.pick,sea:c.sea,b:c.b})});return R};
const uni=rs=>{const x=Math.min(...rs.map(r=>r[0])),y=Math.min(...rs.map(r=>r[1]));return[x,y,Math.max(...rs.map(r=>r[0]+r[2]))-x,Math.max(...rs.map(r=>r[1]+r[3]))-y]},core=rs=>{const x=Math.max(...rs.map(r=>r[0])),y=Math.max(...rs.map(r=>r[1]));return[x,y,Math.min(...rs.map(r=>r[0]+r[2]))-x,Math.min(...rs.map(r=>r[1]+r[3]))-y]};
// the largest a name can stand in a box, lying or standing, on one line or two
const fitName=(t,w,h,max,min=11,wt=640)=>{const sp=t.split(' '),two=sp.length>1?[sp.slice(0,-1).join(' '),sp[sp.length-1]]:null,u=tw(t,1,wt),v=two&&Math.max(tw(two[0],1,wt),tw(two[1],1,wt)),C=[];
 C.push({z:Math.min(max,(w-5)/u,(h-1)/.98)},{z:Math.min(max,(h-3)/u,(w-1)/.98),v:1});if(two)C.push({z:Math.min(max,(w-6)/v,(h-2)/2.12),two},{z:Math.min(max,(h-4)/v,(w-2)/2.12),v:1,two});
 let b=null;C.forEach(c=>{const s=c.z-(c.v?(w>h*.9?3:.6):0)-(c.two?1.2:0);if(c.z>=min&&(!b||s>b.s))b={...c,s}});return b};
const putName=(x,y,t,f,o={})=>f.two?f.two.map((l,i)=>txt(x+(f.v?(i-.5)*f.z*1.08:0),y+(f.v?0:(i-.5)*f.z*1.08),l,f.z,{...o,v:f.v})).join(''):txt(x,y+(f.v?0:.5),t,f.z,{...o,v:f.v});
const esc=s=>s.replace(/&/g,'&amp;');
const txt=(x,y,t,z,o={})=>`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${z.toFixed(1)}" font-weight="${o.w||640}" fill="${o.f||'#13241c'}" text-anchor="${o.a||'middle'}"${o.v?` transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})"`:''}${o.o?` opacity="${o.o}"`:''}${o.halo?` stroke="${o.halo}" stroke-width="${o.hw||3}" stroke-linejoin="round" paint-order="stroke"`:''} dominant-baseline="central" letter-spacing="${o.ls||'-.01em'}">${esc(t)}</text>`;
const rr=(q,r,f,a='')=>`<rect x="${q[0].toFixed(2)}" y="${q[1].toFixed(2)}" width="${Math.max(.1,q[2]).toFixed(2)}" height="${Math.max(.1,q[3]).toFixed(2)}" rx="${r}" fill="${f}" ${a}/>`;
const plate=(x,y,w,h,s='')=>`<g filter="url(#pl)">${rr([x,y,w,h],8,'#fff')}</g>${s}`;
let uid=0;
const till=(id,d)=>{const q=OPN.find(x=>x[0]==id&&x[1]<=d&&x[2]>=d);return q?q[2]:0};
const farm=o=>{const[X,Y,W,H]=o.view,S=o.scale,id='f'+(++uid),w=W*S,h=H*S,P=q=>[(q[0]-X)*S,(q[1]-Y)*S,q[2]*S,q[3]*S],px=x=>(x-X)*S,py=y=>(y-Y)*S;
 const way=o.way||'B',big=S>3,min=o.min||11,seen=b=>{const q=P(box(b));return q[0]<w+40&&q[1]<h+40&&q[0]+q[2]>-40&&q[1]+q[3]>-40},beds=BED.filter(b=>b.t!='36 Site'&&b.id!='crates'&&seen(b)),out=[],lab=[],miss=[];
 const cells=beds.flatMap(b=>o.season?cellsSeason(b):S>3?cellsOn(b,o.date??JD):whole(cellsOn(b,o.date??JD)));
 const dim=b=>o.dim&&o.dim(b);
 // the ground under each garden's beds
 const GR={};beds.forEach(b=>{(GR[b.g]=GR[b.g]||[]).push(box(b))});if(!o.noplate)Object.entries(GR).forEach(([g,rs])=>{const q=uni(rs);[...(g==11?[[q[0],q[1],38.5,q[3]],[q[0]+q[2]-38.5,q[1],38.5,q[3]]]:[q])].forEach(q=>{const m=g==16?1.6:2.2,p=P([q[0]-m,q[1]-m,q[2]+2*m,q[3]+2*m]);out.push(`<g filter="url(#so)">${rr(p,Math.min(12,3+S*1.4),SOIL)}</g>`+rr([p[0]+.5,p[1]+.5,p[2]-1,p[3]-1],Math.min(12,3+S*1.4),'none',`stroke="${EDGE}"`))})});
 // open ground: the bed itself, pale green when it is free all season or free today
 const occ=new Set(cells.map(c=>c.b.id)),rad=Math.min(8,2.2+S*.9);
 const bedRow=[],rest=[];beds.forEach(b=>{if(!occ.has(b.id)&&!o.season&&!till(b.id,o.date??JD)){rest.push(b);return}if(!occ.has(b.id)||cells.some(c=>c.b==b&&c.r))bedRow.push({b,c:'\u0000'+(o.season?364:till(b.id,o.date??JD)),k:OPENC,f0:0,f1:1,vs:[],pick:1,sea:1,half:occ.has(b.id)})});
 const all=[...runs(bedRow.filter(c=>!c.half),!o.noJoinOpen),...bedRow.filter(c=>c.half).map(c=>({c:c.c,k:c.k,cells:[Object.assign(c,{q:rectOf(c)})],pick:1,half:1,b:c.b})),...runs(cells,way=='B')];
 all.forEach(r=>{const open=r.c[0]=='\u0000',mode=o.lit?o.lit(r):'',pale=!o.season&&!r.pick&&!open;let base=open?OPENC:pale?PALE(r.k):r.k;if(way=='C'&&!open)base=PALE(r.k);if(mode=='back')base=mix(base,'#efe6d3',.72);
  const rs=r.cells.map(c=>P(c.q)),U=uni(rs),n=r.cells.length,K=(()=>{const e=r.b.e,a=core(rs),u=U;if(n<2)return u;const same=new Set(r.cells.map(c=>c.b.id)).size==1;if(same)return u;return e?[a[0],u[1],a[2],u[3]]:[u[0],a[1],u[2],a[3]]})();r.U=U;r.K=K;r.base=base;r.mode=mode;
  // joined: each bed grows to meet the next, and a seam stays where the path was
  const e=r.b.e,seam=mix(base,open?'#8dc4a4':'#13241c',open?.5:lum(base)>.45?.2:.34),sm=Math.max(1,Math.min(2,S*.5));
  out.push(`<g filter="url(#be)" ${o.pick&&r.cells.some(c=>c.b.id==o.pick)?'':''}>`+(n>1?rr(U,rad,base):rs.map(q=>rr(q,rad,base)).join(''))+'</g>');
  if(n>1){const cut=[...new Set(r.cells.map(c=>c.b))].map(b=>P(box(b))).sort((a,b)=>e?a[1]-b[1]:a[0]-b[0]);for(let i=1;i<cut.length;i++){const a=cut[i-1],b=cut[i],m=e?(a[1]+a[3]+b[1])/2:(a[0]+a[2]+b[0])/2;out.push(e?rr([U[0]+1.5,m-sm/2,U[2]-3,sm],0,seam):rr([m-sm/2,U[1]+1.5,sm,U[3]-3],0,seam))}
   // several varieties along one bed: a finer seam
   r.cells.forEach(c=>{if(r.cells.some(d=>d!=c&&d.b==c.b&&Math.abs(d.f0-c.f1)<.03)){const q=P(c.q);out.push(e?rr([q[0]+q[2]-.5,q[1]+3,1,q[3]-6],0,seam):rr([q[0]+3,q[1]+q[3]-.5,q[2]-6,1],0,seam))}})}
  if(way=='A'&&!open)r.cells.forEach(c=>{const q=P(c.q),p=c.vs[0],rows=p&&p.rw||2,nr=big||S>2?Math.min(4,rows||2):2,L=c.b.e?q[2]:q[3],T=c.b.e?q[3]:q[2],R=Math.max(1.1,Math.min(T/nr/2.5,L/9)),st=R*2.35,m=Math.floor((L-3)/st),lf=c.k;let g='';const[a0,a1]=o.aGap?o.aGap(r,c):[.3,.7];for(let i=0;i<m;i++){const f=(i+.5)/m;if(f>a0&&f<a1)continue;for(let j=0;j<nr;j++){const u=c.b.e?q[0]+f*L:q[0]+(j+.5)*T/nr,v=c.b.e?q[1]+(j+.5)*T/nr:q[1]+f*L;g+=`<circle cx="${u.toFixed(1)}" cy="${v.toFixed(1)}" r="${R.toFixed(1)}" fill="${pale?mix(lf,'#ffffff',.35):lf}"/>`+(R>2.4?`<circle cx="${(u-R*.25).toFixed(1)}" cy="${(v-R*.3).toFixed(1)}" r="${(R*.45).toFixed(1)}" fill="${mix(lf,'#ffffff',pale?.6:.28)}"/>`:'')}}out.push(rr(q,rad,mix('#8a6f4d',SOIL,.25))+g)});
  if(way=='C'&&!open)r.cells.forEach(c=>{const q=P(c.q),t=Math.max(3,S*1.5);out.push(c.b.e?rr([q[0],q[1],r.pick||o.season?q[2]:t,o.season||!r.pick?0:q[3]],rad,r.k)+rr([q[0],q[1],t*1.2,q[3]],1.5,r.k):rr([q[0],q[1],q[2],t*1.2],1.5,r.k)+(r.pick&&!o.season?rr([q[0],q[1]+q[3]-t*2.6,q[2],t*2.6],1.5,r.k):''))});
  if(o.after)out.push(o.after(r,U,S)||'');
 });
 rest.forEach(b=>{const q=P(box(b)),L=[];for(let k=-q[3];k<q[2];k+=6)L.push(`M${q[0]+k} ${q[1]+q[3]}l${q[3]} ${-q[3]}`);out.push(rr(q,rad,'#fff')+`<svg x="${q[0]}" y="${q[1]}" width="${q[2]}" height="${q[3]}" viewBox="${q.join(' ')}"><path d="${L.join('')}" stroke="#a8b8af" stroke-width="1.600"/></svg>`)});
 // names
 const free=(q)=>!lab.some(l=>q[0]<l[0]+l[2]&&q[0]+q[2]>l[0]&&q[1]<l[1]+l[3]&&q[1]+q[3]>l[1]);
 const T=[];all.forEach(r=>{const open=r.c[0]=='\u0000';if(r.half&&!big)return;const ink=r.mode=='back'?'#66583f':way=='A'&&!open?'#13241c':open?OPENT:inkOn(r.base),name=open?(o.openWord?o.openWord(r):o.season?'Open':'Open'):r.c;if(!name)return;
  if(o.names){const s=o.names(r,{P,S,ink,tw,txt,fitName,w,h});if(s!=null){T.push(s);return}}
  const max=open?13:o.max||(r.cells.length>1?20:14);
  if(way=='B'||open){let best=null,at=r.K;[r.K,...r.cells.map(c=>P(c.q))].forEach((K,i)=>{const f=K[2]>5&&K[3]>5&&fitName(name,K[2],K[3],i?14:max,min);if(f&&(!best||f.z>best.z+.6)){best=f;at=K}});const short=!best&&o.short&&o.short(r),fs=short&&fitName(short,at[2],at[3],max,min);
   if(best||fs)T.push(putName(at[0]+at[2]/2,at[1]+at[3]/2,best?name:short,best||fs,{f:ink,w:open?600:640}));else if(!open||!o.quietOpen)miss.push({r,name,q:r.U})}
  else r.cells.forEach(c=>{const q=P(c.q),f=fitName(name,q[2],q[3],14,o.min0||10.5);if(f){const u=tw(name,f.z)+8;if(way=='A')T.push(rr(f.v?[q[0]+1,q[1]+q[3]/2-u/2,q[2]-2,u]:[q[0]+q[2]/2-u/2,q[1]+1,u,q[3]-2],3,'#fff'));T.push(putName(q[0]+q[2]/2,q[1]+q[3]/2,name,f,{f:ink}))}else miss.push({r,name,q})})});
 // numbers at the foot of each bed, close in
 if(o.nums)beds.filter(b=>!o.numG||o.numG==b.g).forEach(b=>{const q=P(box(b)),d=o.numOff??9;T.push(b.e?txt(q[0]-d-2,q[1]+q[3]/2,b.n,o.nums,{f:o.numC||'#5f4a2c',w:600}):txt(q[0]+q[2]/2,q[1]+q[3]+d,b.n,o.nums,{f:o.numC||'#5f4a2c',w:600}))});
 // towers and crates
 const tws=BED.filter(b=>b.t=='36 Site'&&seen(b));if(tws.length){const q=uni(tws.map(b=>[b.x-3.7,b.y-3.3,7.4,6.6])),p=P([q[0]-1.6,q[1]-1.6,q[2]+3.2,q[3]+3.2]);out.push(`<g filter="url(#so)">${rr(p,5,SOIL)}</g>`);tws.forEach(b=>{const c=INB(b.id).find(p=>p.a<=JD&&p.e>=JD)||{k:'#b2c98d'},[u,v]=[px(b.x),py(b.y)];out.push(`<circle cx="${u}" cy="${v}" r="${3.35*S}" fill="${o.lit?mix(c.k,'#efe6d3',.72):c.k}" stroke="${mix(c.k,'#13241c',.3)}" stroke-width=".8"/>`)})}
 const cb=BY.crates;if(cb&&seen(cb)&&!o.noCrates){const q=P(box(cb)),C=o.season?[['Lily',36],['Lisianthus',25],['Snapdragon',24],['Sunflower',21],['Gladiolus',15],['Calla',12],['Stock',9]]:Object.entries(PLA.filter(p=>p.b=='crates'&&p.a<=JD&&p.e>=JD).reduce((a,p)=>(a[p.c]=(a[p.c]||0)+p.ft,a),{})),tot=C.reduce((n,c)=>n+c[1],0),kk=n=>PLA.find(p=>p.b=='crates'&&p.c==n).k,cols=39,rows=4,cw=q[2]/cols,ch=q[3]/rows;let i=0;out.push(`<g filter="url(#so)">${rr([q[0]-3,q[1]-3,q[2]+6,q[3]+6],5,SOIL)}</g>`);C.forEach(c=>{for(let n=0;n<c[1];n++,i++){const u=Math.floor(i/rows),v=i%rows,k=kk(c[0]);out.push(rr([q[0]+u*cw+.5,q[1]+v*ch+.5,cw-1,ch-1],1,o.lit?mix(k,'#efe6d3',.72):k))}});for(;i<cols*rows-2;i++)out.push(rr([q[0]+Math.floor(i/rows)*cw+.5,q[1]+(i%rows)*ch+.5,cw-1,ch-1],1,OPENC));o._crates=C.map(c=>[c[0],c[1],kk(c[0])])}
 o.miss=miss;o.all=all;
 if(o.over)T.push(o.over({px,py,P,S,w,h,txt,rr,plate,miss,all,box}));
 const flt=`<filter id="so" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="${Math.min(4,S*1.1)}" stdDeviation="${Math.min(5,S*1.3)}" flood-color="#0e2417" flood-opacity=".38"/></filter><filter id="be" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="${Math.min(1.6,S*.7)}" stdDeviation="${Math.min(1.4,S*.5)}" flood-color="#3a2a12" flood-opacity=".42"/></filter><filter id="pl" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0e2417" flood-opacity=".3"/></filter>`.replace(/id="/g,`id="${id}`);
 const body=(out.join('')+T.join('')).replace(/url\(#/g,`url(#${id}`);
 return`<svg class="farm" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;font-family:IS;${o.css||''}"><defs>${flt}</defs><image href="ground.webp" x="${-X*S}" y="${-Y*S}" width="${1180*S}" height="${700*S}" preserveAspectRatio="none"/>${o.veil?rr([0,0,w,h],0,'#f3ede0',`opacity="${o.veil}"`):''}${body}</svg>`};
// a garden's name: lettering on the ground, no box
const GN=(x,y,t,z=14,a='middle')=>txt(x,y,t,z,{f:'#fff',w:600,a,halo:'rgba(24,48,34,.82)',hw:3.4,ls:'0'});
