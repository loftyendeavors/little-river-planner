// House A and the glass house: one chart for both boards, so the two pages are one family. Used by air.js and autopilot.js.
// Real: House A's air, July 6 to 8, 2026, hour by hour [degrees, humidity] (from ../round-1/real.js).
const AIRA=[[70.0,77.4],[69.1,80.8],[67.6,84.8],[66.0,87.3],[64.5,88.9],[64.6,89.8],[66.4,89.5],[67.7,88.6],[69.7,86.4],[70.9,83.9],[72.0,81.0],[72.8,79.5],[75.0,76.4],[72.4,78.0],[71.9,80.5],[70.0,81.7],[67.7,84.6],[66.7,86.4],[66.2,87.4],[65.5,89.2],[65.1,90.7],[65.2,91.4],[66.0,92.0],[66.1,92.9],[66.0,93.0],[66.0,93.9],[66.6,94.6],[67.4,95.0],[68.0,95.1],[68.2,95.8],[68.0,96.0],[68.9,96.0],[69.1,96.0],[70.0,95.1],[68.8,95.0],[70.3,94.0],[73.0,91.5],[72.4,90.8],[71.8,91.1],[70.4,92.2],[70.0,93.0],[68.7,94.1],[67.7,95.0],[66.0,96.3],[65.1,97.3],[65.4,98.5],[66.0,99.0],[66.0,98.1],[65.2,99.0],[65.0,99.0],[64.7,99.0],[64.6,99.0],[64.4,99.0],[64.8,98.4],[66.0,93.7],[71.0,81.0],[75.9,57.4],[77.3,47.5],[78.4,44.9],[79.0,48.5],[80.2,46.1],[82.2,46.3],[80.9,49.5],[76.9,56.5],[76.6,61.5],[79.2,57.6],[74.3,61.1],[68.3,75.3],[67.5,80.1],[67.1,84.1],[67.5,86.9],[67.4,88.7]];
const at0=h=>{const x=48+h,k=Math.min(70,Math.floor(x));return AIRA[k][0]+(AIRA[k+1][0]-AIRA[k][0])*(x-k)}; // h: hours from Thursday midnight, -6 is Wednesday 6 pm
// with the vents opening later the house is warmer: up to 2 degrees more wherever the old vents would have stood open, reached slowly, lost again within the hour (as in ../round-3/air.js)
const WARM=(()=>{const o=[];let e=0;for(let i=0;i<=23*12;i++){const h=i/12,t=at0(h);e=t>=78&&h>=6&&h<18?Math.min(2,e+.12):Math.max(0,e-.18);o.push(t+e)}return o})(),at80=h=>h<0?at0(h):WARM[Math.min(WARM.length-1,Math.round(h*12))];
const spans=(f,v)=>{const o=[];let a=null;for(let i=72;i<216;i++){const h=i/12,on=f(h)>=v;if(on&&a==null)a=h;if(!on&&a!=null){o.push([a,h]);a=null}}if(a!=null)o.push([a,18]);return o};
const total=o=>o.reduce((s,x)=>s+x[1]-x[0],0),hm=x=>{const q=Math.round(x*4)/4,h=Math.floor(q),m=(q-h)*60;return`${h} h${m?` ${m} min`:''}`};
const S78=spans(at0,78),S80=spans(at80,80),MAX78=Math.max(...Array.from({length:145},(_,i)=>at0(6+i/12))),MAX80=Math.max(...WARM.slice(72,217)),mean=f=>{let s=0;for(let i=72;i<216;i++)s+=f(i/12);return s/144};
// the glass house has no record here: an example day
const GD=[70,68.5,68,67.5,67,66.5,66,65,64,63.5,63,63,64.5,69,75,78,80.5,83,85,86.5,87,85.5,83,80,76],atG=h=>{const x=Math.max(0,Math.min(23.999,h+6)),k=Math.floor(x);return GD[k]+(GD[k+1]-GD[k])*(x-k)};
const BLUES=[...C.cool.slice(1),C.blu];
const OPENS=['20%','40%','60%','80%','Roof vent fully open'];
const pill=(x,y,t,{c=C.ink,f='#fff',z=15,w}={})=>{const W=w||t.length*z*.545+24;return`<rect x="${(x-W/2).toFixed(1)}" y="${y-15}" width="${W.toFixed(1)}" height="30" rx="15" fill="${f}"/>`+tx(x,y+5,t,{a:'middle',c,b:600,z})};
// THE CHART. Night first, then the day, so that its right edge is the day and every figure beside it stands on the edge it moves.
// Blue: vents cool it, stronger with each step. Orange: the heater runs.
// o: w h, lo hi, t0 t1, v vn (vents by day, by night), ht hn (heat), st step, al [too cold, too hot], f line, f2 the line without the change, was, now, zones for the glass house
const air=o=>{const G=o.g??44,B=o.b??28,W=o.w-G,H=o.h-B,t0=o.t0??-6,t1=o.t1??18,X=h=>G+(h-t0)*W/(t1-t0),Y=v=>(o.hi-v)*H/(o.hi-o.lo),id='air'+(air.n=(air.n||0)+1),st=o.st||4,z=o.z||15,f=o.f||at80;let s='';
 const box=(a,b,v0,v1,c)=>{const lo=Math.max(o.lo,v0),hi=Math.min(o.hi,v1);return hi>lo?`<rect x="${X(a).toFixed(1)}" y="${Y(hi).toFixed(1)}" width="${(X(b)-X(a)+.4).toFixed(1)}" height="${(Y(lo)-Y(hi)+.4).toFixed(1)}" fill="${c}"/>`:''};
 const per=[[t0,Math.min(6,t1),o.vn,o.hn],[Math.max(6,t0),Math.min(18,t1),o.v,o.ht],[18,t1,o.vn,o.hn]].filter(p=>p[1]>p[0]);
 let q=box(t0,t1,o.lo,o.hi,'#f0f4f1');
 per.forEach(([a,b,v,ht])=>{q+=box(a,b,o.lo,ht,C.heat);if(o.bk)q+=box(a,b,o.lo,o.bk,C.heat2);if(o.zones)o.zones.forEach(k=>q+=box(a,b,k[0],k[1],k[2]));else BLUES.forEach((c,i)=>q+=box(a,b,v+i*st,i==4?o.hi:v+(i+1)*st,c))});
 s+=`<clipPath id="${id}"><rect x="${G}" width="${W}" height="${H}" rx="12"/></clipPath><g clip-path="url(#${id})">${q}`;
 for(let v=Math.ceil(o.lo/10)*10;v<=o.hi;v+=10)s+=`<path d="M${G} ${Y(v)}H${o.w}" stroke="${C.ink}" stroke-opacity=".07"/>`;
 (o.al||[]).forEach(v=>s+=`<path d="M${G} ${Y(v)}H${o.w}" stroke="${C.hot}" stroke-width="2"/>`);
 if(o.was)s+=`<path d="M${X(Math.max(6,t0))} ${Y(o.was)}H${X(Math.min(18,t1))}" stroke="${C.blu}" stroke-width="2"/>`;
 // the sun side of the line above the vents' figure: the hours they stand open
 const pt=(g,a,b)=>{const p=[];for(let h=a;h<=b+.001;h+=1/12)p.push([X(h),Y(g(h))]);return p},pa=(p,c,w)=>`<path d="M${p.map(i=>i.map(n=>n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const now=o.now??8;
 (o.open||[]).forEach(([a,b])=>{const p=pt(f,a,b);s+=`<path d="M${p.map(i=>i.map(n=>n.toFixed(1)).join(' ')).join('L')}V${Y(o.v)}H${X(a)}Z" fill="${C.blux}" fill-opacity=".34"/>`});
 if(o.under)s+=o.under(X,Y);
 if(o.f2)s+=pa(pt(o.f2,now,t1),'#fff',6)+pa(pt(o.f2,now,t1),'#87988f',3);
 if(o.line!==0){s+=pa(pt(f,now,t1),C.mut,o.lw||4);(o.open||[]).forEach(([a,b])=>s+=pa(pt(f,a,b),C.blux,(o.lw||4)+1.5));s+=`<path d="M${X(now)} 0V${H}" stroke="${C.ink}" stroke-width="1.5"/>`+pa(pt(f,t0,now),C.ink,(o.lw||4)+1)}
 s+='</g>';
 if(o.line!==0)s+=`<circle cx="${X(now)}" cy="${Y(f(now))}" r="${o.r||9}" fill="${C.ink}" stroke="#fff" stroke-width="3"/>`;
 for(let v=Math.ceil(o.lo/10)*10;v<=o.hi;v+=10)s+=tx(G-8,Y(v)+5,v+'°',{a:'end',z});
 (o.xt||[]).forEach(v=>s+=tx(X(v[0]),o.h-6,v[1],{a:v[2]||'middle',z,c:v[3]?C.ink:C.mut,b:v[3]?600:400}));
 if(o.extra)s+=o.extra(X,Y,H);
 return svg(o.w,o.h,s)};
const XT=[[-6,'Wed 6 pm','start'],[-3,'9'],[0,'12 am'],[3,'3'],[6,'6 am'],[9,'9'],[12,'noon'],[15,'3'],[18,'6 pm','end']];
// the names of the bands, on the bands, at their right end beside the figures
const names=(o,L=OPENS,z=15)=>(X,Y)=>L.map((n,i)=>tx(o.w-12,(Y(i==4?98:o.v+i*(o.st||4))+Y(i==4?o.hi:o.v+(i+1)*(o.st||4)))/2+5,n,{a:'end',c:C.ink,z})).join('');
// the hours the vents stand open, before and after, under the chart and on its hours
const bars=(w,{g=44,t0=-6,h=12,gap=20}={})=>{const X=x=>g+(x-t0)*(w-g)/(18-t0),row=(y,S,c)=>`<rect x="${g}" y="${y}" width="${w-g}" height="${h}" rx="${h/2}" fill="${C.trk}"/>`+S.map(a=>`<rect x="${X(a[0]).toFixed(1)}" y="${y}" width="${(X(a[1])-X(a[0])).toFixed(1)}" height="${h}" rx="${h/2}" fill="${c}"/>`).join('');return svg(w,gap+h,row(0,S78,'#b9c7bf')+row(gap,S80,C.blux))};
const arrow=(w=24)=>`<svg viewBox="0 0 24 14" width="${w}" height="14" style="flex:none"><path d="M2 7h19M15.500 1.500 21 7l-5.500 5.500" fill="none" stroke="${C.mut}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// the drawing this one beats: the laptop page cut out of the old board (its scale z, the page's corner x y there)
const old=(src,W,x,y,z,k=.62)=>`<div style="width:${1707*k}px;height:${842*k}px;overflow:hidden;border-radius:18px;position:relative"><img src="${src}" style="position:absolute;width:${W/z*k}px;left:${-x*k}px;top:${-y*k}px"></div>`;
// minus and plus as symbols of 20 px: in the part they are small letters
const stepA=(v,c='')=>`<span class="st ${c}">${k('','sq','minus')}<b>${v}</b>${k('','sq','plus')}</span>`;
// two symbols the set does not have yet: the feed tank and no contact, in the same hand
const eqx=(e,s=40)=>e=='tank'||e=='lost'?`<svg viewBox="0 0 40 40" class="eq" style="width:${s}px;height:${s}px;display:block;flex:none" fill="none" stroke="#2b5b42" stroke-width="${s>=36?1.9:2.2}" stroke-linecap="round" stroke-linejoin="round">${e=='tank'?'<path d="M9 11h22v21a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z" fill="#f3f8f0"/><path d="M6.500 11h27M15 11V6h10v5M9 21c4-2.500 7 2.500 11 0s7 2.500 11 0"/>':'<path d="M6 16.500a20 20 0 0 1 28 0M11.500 22.500a12 12 0 0 1 17 0M20 30.500h.01M7 34 33 6"/>'}</svg>`:eq(e,s);
