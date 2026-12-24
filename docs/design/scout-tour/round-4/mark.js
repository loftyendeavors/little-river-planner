// The marker. One empty box laid over the thing, with a hole where the thing is: shade is painted only outside it, so nothing under it is covered, cut or colored.
// box: {x,y,w,h,r} of the thing with its margin; kind: soft (recommended), dusk, line, and the ones thrown away
const boxOf=(host,el,pad=8,r)=>{const H=host.getBoundingClientRect(),z=H.width/host.offsetWidth,R=el.getBoundingClientRect(),cs=parseFloat(getComputedStyle(el).borderTopLeftRadius)||0;const w=R.width/z+2*pad,h=R.height/z+2*pad;return{x:(R.left-H.left)/z-pad,y:(R.top-H.top)/z-pad,w,h,r:Math.min(r??cs+pad,h/2,w/2)}};
const layer=(b,css,c='mkr')=>`<i class="${c}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-radius:${b.r}px;${css}"></i>`;
// k 0..1 how settled it is; wide 0..1 a breath
const SOFT=(b,k=1,wide=0,soft=0)=>{const a=x=>(x*k).toFixed(3),s=Math.min(1,.55+Math.min(b.w,b.h)/220),q=1+wide*.5;return layer(b,`box-shadow:0 0 0 ${soft>.02?0:2}px rgba(255,255,255,${a(.95)}),0 ${3*s}px ${10*s}px rgba(19,36,28,${a(.30)}),0 ${8*s*q}px ${34*s*q}px ${4*s*q}px rgba(19,36,28,${a(.26)}),0 ${6*s}px ${90*s*q}px ${18*s*q}px rgba(19,36,28,${a(.17)})${soft>.02?`;filter:blur(${(9*soft).toFixed(1)}px)`:''}`)};
const DUSK=(b,k=1)=>layer(b,`box-shadow:0 0 0 3000px rgba(19,36,28,${.12*k});filter:blur(5px)`);
const LINE=(b,k=1)=>`<svg class="mkr" style="left:0;top:0;width:100%;height:100%;overflow:visible"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="none" stroke="#fff" stroke-width="5" pathLength="100" stroke-dasharray="${k*100} 200"/><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="none" stroke="#13241c" stroke-width="2" pathLength="100" stroke-dasharray="${k*100} 200" stroke-linecap="round"/></svg>`;
const DOT=b=>`<i class="mkr" style="left:${b.x-9}px;top:${b.y+b.h/2-9}px;width:18px;height:18px;border-radius:99px;background:#13241c;box-shadow:0 0 0 3px #fff,0 2px 10px #13241c66"></i>`;
const GLOW=b=>layer(b,`box-shadow:0 0 0 1px rgba(148,197,160,.5),0 0 26px 10px rgba(148,197,160,.75)`);
const WASH=b=>layer(b,`background:rgba(255,238,190,.55);mix-blend-mode:multiply`);
const OLD=(b)=>layer(b,`box-shadow:0 0 0 3px #1f6b41,0 0 0 6px #fff,0 8px 26px #13241c40`);
const KINDS={soft:SOFT,dusk:DUSK,line:LINE,dot:DOT,glow:GLOW,wash:WASH,old:OLD};
const lay=(host,html)=>{const d=document.createElement('div');d.className='mkl';d.innerHTML=html;host.append(d);return d};
// The way from one thing to the next. A critically damped spring: slow start, no overshoot, no speed left at the end.
const spring=(u,w=7.5)=>u<=0?0:u>=1?1:(1-(1+w*u)*Math.exp(-w*u))/(1-(1+w)*Math.exp(-w));
const flight=(a,b)=>+Math.min(.95,.6+Math.hypot(a.x+a.w/2-b.x-b.w/2,a.y+a.h/2-b.y-b.h/2)/4500).toFixed(2); // seconds, longer for farther
// u 0..1 of the way. The last thing settles (first third), a small light with no edge crosses, the next thing lifts (second half). No box is ever drawn round anything but the thing itself.
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const between=(a,b,u,first)=>{const p=spring(u,6.5),d=60,cx=a.x+a.w/2+(b.x+b.w/2-a.x-a.w/2)*p,cy=a.y+a.h/2+(b.y+b.h/2-a.y-a.h/2)*p,o=ease(u/.25)*(1-ease((u-.62)/.38));return(first||u>=.36?'':SOFT(a,1-ease(u/.36)))+(o>.01?SOFT({x:cx-d/2,y:cy-d/2,w:d,h:d,r:d/2},.95*o,0,.8):'')+(u>.5?SOFT(b,ease((u-.5)/.5)):'')};
