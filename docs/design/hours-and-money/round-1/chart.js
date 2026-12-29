/* The picture: every step stands on the hours (or the ground) it took, as tall as what they brought in. */
const NS='http://www.w3.org/2000/svg',STILL=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const nice=m=>[5,10,20,25,50,100].find(s=>m/s<=5)||200;
let ran=0;
const measure=(()=>{const c=document.createElement('canvas').getContext('2d');return (t,b)=>{c.font=`${b?600:400} 13px "Instrument Sans Variable","Instrument Sans",sans-serif`;return c.measureText(t).width}})();
function lay(P,o){const L=o.tight?0:44,B=o.tight?0:28,top=o.tight?8:36,W=o.w-L,max=Math.max(...P.list.map(g=>g[P.V]),P.line*1.3),y=v=>top+(o.h-B-top)*(1-v/max);let x=L;
 return {L,B,W,max,y,base:o.h-B,at:P.list.map(g=>{const w=g[P.W]/P.tot*W,r={g,x,w,y:y(g[P.V])};x+=w;return r})}}
function chart(box,P,o){
 const G=lay(P,o),old=box._at||new Map(),from=G.at.map(a=>old.get(a.g.id)||{x:a.x,w:a.w,y:o.move?G.base:a.y}),oldLine=box._line??G.y(P.line);
 let svg=box.querySelector('svg');if(!svg){box.innerHTML='';svg=document.createElementNS(NS,'svg');svg.setAttribute('class','chart');svg.setAttribute('role','group');box.append(svg)}
 svg.setAttribute('viewBox',`0 0 ${o.w} ${o.h}`);svg.style.height=o.h+'px';svg.setAttribute('aria-label','What each brought in, best to worst');
 const draw=(k,done)=>{const mix=(a,b)=>a+(b-a)*k,at=G.at.map((a,i)=>({g:a.g,x:mix(from[i].x,a.x),w:mix(from[i].w,a.w),y:mix(from[i].y,a.y)})),ly=mix(oldLine,G.y(P.line));svg.innerHTML=body(at,ly,G,P,o,done);
  if(done){box._at=new Map(at.map(a=>[a.g.id,a]));box._line=ly;svg.querySelectorAll('.hit').forEach(h=>{h.onclick=()=>o.on&&o.on(h.dataset.id);h.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();o.on(h.dataset.id);svg.querySelector(`[data-id="${h.dataset.id}"]`)?.focus()}}})}};
 const run=++ran;if(!o.move||STILL())return draw(1,true);
 const t0=performance.now(),ease=t=>1-Math.pow(1-t,3);(function f(t){if(run!==ran)return;const k=Math.min(1,Math.max(0,(t-t0)/240));draw(ease(k),k===1);if(k<1)requestAnimationFrame(f)})(t0);
}
/* one step with its outer corner rounded where the ground falls away beside it */
const step=(a,base,next)=>{const r=Math.min(6,a.w/2,Math.max(0,(next??base)-a.y)),l=a.first?Math.min(6,a.w/2):0;return `M${a.x} ${base}V${a.y+l}${l?`q0 ${-l} ${l} ${-l}`:''}H${a.x+a.w-r}q${r} 0 ${r} ${r}V${base}Z`};
function body(at,ly,G,P,o,done){
 const base=G.base,isSoft=a=>!o.tight&&o.hour&&a.g.sure<.66,haze=a=>Math.max(12,Math.min(24,(base-a.y)*.2)),s=[],V=P.V,sorted=[...at].sort((a,b)=>a.x-b.x);sorted.forEach((a,i)=>{a.first=i===0;a.next=sorted[i+1]?.y});
 s.push(`<defs><linearGradient id=gu gradientUnits=userSpaceOnUse x1=0 x2=0 y1="${G.y(G.max)}" y2="${base}"><stop stop-color=#3c8c66 /><stop offset=1 stop-color=#0c3325 /></linearGradient><linearGradient id=su gradientUnits=userSpaceOnUse x1=0 x2=0 y1="${ly}" y2="${base}"><stop stop-color=#6d879b /><stop offset=1 stop-color=#3d566a /></linearGradient><clipPath id=cl>${at.map(a=>`<path d="${step(a,base,a.next)}"/>`).join('')}</clipPath></defs>`);
 const st=nice(G.max),pk=at.find(a=>a.g.id===o.pick);
 if(pk&&!o.tight)s.push(`<rect x="${pk.x}" y="${Math.min(pk.y,ly)-44}" width="${pk.w}" height="${G.base-Math.min(pk.y,ly)+44+G.B}" rx=8 fill="#dbead9"/>`);
 if(!o.tight)for(let v=st;v<G.max;v+=st){const y=G.y(v);s.push(`<path d="M${G.L} ${y}H${o.w}" stroke="#e0e7e0"/>${Math.abs(y-ly)>14?`<text class=m x="${G.L-10}" y="${y+4}" text-anchor=end>$${v}</text>`:''}`)}
 if(!o.tight)s.push(`<text class=b x="${G.L-10}" y="${ly+4}" text-anchor=end>${o.hour?money(P.line):cents(P.line)}</text>`);
 for(const a of sorted){const low=a.g[V]<P.line,soft=isSoft(a),f=low?'su':'gu',i=sorted.indexOf(a);
  if(!soft)s.push(`<path d="${step(a,base,a.next)}" fill="url(#${f})"/>`);
  else{const t=haze(a);s.push(`<linearGradient id="m${i}" gradientUnits=userSpaceOnUse x1=0 x2=0 y1="${a.y-t*.35}" y2="${a.y+t*.75}"><stop stop-color=#fff stop-opacity=0 /><stop offset=1 stop-color=#fff /></linearGradient><mask id="k${i}" maskUnits=userSpaceOnUse x="${a.x-1}" y=0 width="${a.w+2}" height="${o.h}"><rect x="${a.x-1}" y=0 width="${a.w+2}" height="${o.h}" fill="url(#m${i})"/></mask><rect x="${a.x}" y="${a.y-t}" width="${a.w}" height="${base-a.y+t}" fill="url(#${f})" mask="url(#k${i})"/>`)}}
 s.push(`<g clip-path="url(#cl)">`);for(let v=st;v<G.max;v+=st)s.push(`<path d="M${G.L} ${G.y(v)}H${o.w}" stroke=#fff stroke-opacity=.16 />`);s.push('</g>');
 if(!o.tight)for(const a of sorted.slice(1))s.push(`<path d="M${a.x} ${Math.max(a.y,0)+(o.hour&&a.g.sure<.66?18:0)}V${base}" stroke="#f8f9f4" stroke-opacity=.5 />`);
 s.push(`<path d="M${G.L} ${ly}H${o.w}" stroke="#13241c" stroke-width=1.5 /><g clip-path="url(#cl)"><path d="M${G.L} ${ly}H${o.w}" stroke=#fff stroke-width=1.5 stroke-opacity=.75 /></g>`);
 if(!done)return s.join('');
 const soft=isSoft;if(!o.tight){const put=[],words=[];
 const label=(a,snug)=>{const g=a.g,low=g[V]<P.line,on=g.id===o.pick,roof=Math.min(a.y-(soft(a)?haze(a)*.3:0),low?ly:a.y),cut=g.name.lastIndexOf(' '),wide=measure(g.name,1);
  const lines=wide<=a.w+8||cut<0?[g.name]:[g.name.slice(0,cut),g.name.slice(cut+1)],w=Math.max(...lines.map(t=>measure(t,1)));if((w<=a.w+8)!==snug)return;
  const mid=a.x+a.w/2,x=Math.min(o.w-w/2,Math.max(mid,a.x+w/2+3));let yb=roof-8,up=0;
  const hits=()=>{const t=yb-13-16*(lines.length-1);return put.some(p=>(x-w/2-3<p.r&&x+w/2+3>p.x&&t<p.b&&yb+3>p.t))||sorted.some(n=>n!==a&&x-w/2<n.x+n.w-1&&x+w/2>n.x+1&&yb+2>Math.min(n.y,n.g[V]<P.line?ly:n.y))};
  while(hits()&&up<12){yb-=16;up++}
  put.push({x:x-w/2-3,r:x+w/2+3,t:yb-13-16*(lines.length-1),b:yb+3});if(up)s.push(`<path d="M${mid} ${roof-2}V${yb+5}" stroke="#4d5f55" stroke-opacity=.5 />`);
  lines.forEach((t,i)=>words.push(`<text x="${x}" text-anchor=middle y="${yb-16*(lines.length-1-i)}" class="${on?'b':'halo'}">${t}</text>`))};
 for(const a of sorted)label(a,true);for(const a of sorted)label(a,false);s.push(...words);
 for(const a of sorted){const g=a.g,on=g.id===o.pick,soft=isSoft(a),v=(soft&&a.w>70?'about ':'')+(o.hour?money(g[V]):cents(g[V]));
  let ty=a.y+(soft?26:18);if(ly>ty-14&&ly<ty+4)ty=ly+17;if(a.w>measure(v,1)+6&&base-ty>4)s.push(`<text x="${a.x+a.w/2}" y="${ty}" text-anchor=middle class="b w">${v}</text>`);
  const f=o.hour?hrs(g.h):`${Math.max(1,Math.round(g.w10/P.tot*100))}%`;if(a.w>measure(f,1)+4)s.push(`<text x="${a.x+a.w/2}" y="${base+18}" text-anchor=middle class="${on?'b':'m'}">${f}</text>`);
 }}
 for(const a of sorted)s.push(`<rect class=hit role=button tabindex=0 data-id="${a.g.id}" aria-pressed="${a.g.id===o.pick}" aria-label="${a.g.name}, ${o.hour?money(a.g[V])+' an hour, '+hrs(a.g.h):cents(a.g[V])+' from 10 feet in a week'}" x="${a.x}" y="${o.tight?0:Math.min(a.y,ly)-40}" width="${a.w}" height="${G.base+G.B-(o.tight?0:Math.min(a.y,ly)-40)}" rx=8 />`);
 return s.join('')}
