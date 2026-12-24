// Shared by the three pages: the bar, the season band (from the "fresh" round's almanac), the phone, the board, and his plan's plantings.
const NAV=['Today','Plan','Nursery','Houses & fields','Harvest','Crops'],PNAV=['Today','Map','Houses','Harvest','More'];
const M0=[0,31,59,90,120,151,181,212,243,273,304,334],MO=['January','February','March','April','May','June','July','August','September','October','November','December'];
const mOf=d=>{let m=11;while(M0[m]>d)m--;return m},dt=(d,l)=>(l?MO[mOf(d)]:MO[mOf(d)].slice(0,3))+' '+(d-M0[mOf(d)]+1),nf=n=>Math.round(n).toLocaleString('en-US');
const PLANT=PLA;
const FAMC={leaf:'#6f9a6c',straw:'#e0b84f',clay:'#d9683f',plum:'#8f6d9c',rose:'#e2949f'},FO=['leaf','straw','clay','plum','rose'];
const famOf=c=>{const n=c.n;return c.g=='f'?'rose':c.g=='m'?'leaf':/omato/.test(n)?'clay':/epper|plant|berry/.test(n)?'plum':/otato|arrot|nion|adish|urnip|ennel/.test(n)?'straw':'leaf'};
const smooth=p=>{let d='';for(let i=0;i<p.length-1;i++){const[a,b]=[p[i],p[i+1]],m=(a[0]+b[0])/2;d+=`C${m.toFixed(1)} ${a[1].toFixed(1)} ${m.toFixed(1)} ${b[1].toFixed(1)} ${b.map(v=>v.toFixed(1))}`}return d};
const area=(hi,lo)=>{const r=lo.slice().reverse();return`M${hi[0]}${smooth(hi)}L${r[0]}${smooth(r)}Z`};
const wkOf=d=>(d-101)/7,MS_=[['April',0],['May',2.71],['June',7.14],['July',11.43],['August',15.86],['September',20.29],['October',24.57],['November',29],['December',33.29]];
// the season band: the forecast by family, with the day on it
const band=(w,h,d,ph)=>{const n=38,X=i=>i/(n-1)*w,W=FO.map(f=>Array.from({length:n},(_,i)=>FC.reduce((a,c)=>a+(famOf(c)==f?c.k[i]*c.price:0),0))),tot=W[0].map((_,i)=>W.reduce((a,f)=>a+f[i],0)),mx=Math.max(...tot),k=Math.max(0,wkOf(d)),m=mOf(d),bh=ph?22:28;let b=Array(n).fill(0),g='';W.forEach((f,j)=>{const lo=b.map((v,i)=>[X(i),h-v/mx*h]);b=b.map((v,i)=>v+f[i]);g+=`<path d="${area(b.map((v,i)=>[X(i),h-v/mx*h]),lo)}" fill="${FAMC[FO[j]]}"/>`});const E=[...MS_.slice(1).map(q=>q[1]),37];
 return`<svg class="rb" width="${w}" height="${h+bh}" style="left:0;top:${ph?44:46}px">${g}<rect y="${h}" width="${w}" height="${bh}" fill="#17402b"/>${MS_.map((q,i)=>`${i%2?`<rect x="${X(q[1])}" y="${h}" width="${X(E[i])-X(q[1])}" height="${bh}" fill="#fff" opacity=".1"/>`:''}<text x="${(X(q[1])+X(E[i]))/2}" y="${h+(ph?16:20)}" text-anchor="middle" font-family="BG" font-size="${ph?14:17}" font-weight="${i+3==m?760:400}" fill="#fff">${ph?q[0].slice(0,3):q[0]}</text>`).join('')}<path d="M${Math.max(ph?16:56,X(k))} ${ph?0:-2}V${h+bh}" stroke="#17402b" stroke-width="3"/><path d="M${Math.max(ph?16:56,X(k))-7} ${h+bh}h14l-7 -9z" fill="#e4ebe7"/></svg>`};
const bar=on=>`<div class="hd"><b>Little River</b>${NAV.map(n=>`<span class="${n==on?'on':''}">${n}</span>`).join('')}<span style="flex:1"></span><span>Find</span><span>Loose ends <i style="font-style:normal;font-weight:760" class="hot">3</i></span><span>Undo</span><span>Saved</span><span>Scout</span></div>`;
const phone=(h,on)=>`<div class="ph"><div class="st">7:05</div>${h}<div class="nav">${PNAV.map(n=>`<span class="${n==on?'on':''}">${n}</span>`).join('')}</div></div>`;
const im=(k,s,x="")=>`<span style="width:${s}px;height:${s}px;overflow:hidden;display:block;flex:none;${x}"><img src="${PH[k]}" style="width:100%;height:100%;object-fit:cover;display:block${/shallot|chameleon/.test(k)?";transform:scale(1.35);transform-origin:20% 90%":""}"></span>`;
const mini=(h,z)=>`<div class="mini" style="--z:${z};width:${1707*z}px;height:${842*z}px">${h}</div>`;
const board=(t,l,big,low,ex)=>`<div class="sheet"><h1>${t}</h1><p class="ld">${l}</p>${big}<div class="low">${low}</div><p class="ex">${ex}</p></div>`;
const PAINT=[];const cv=(w,h,f,x='')=>{PAINT.push([w,h,f]);return`<canvas data-p="${PAINT.length-1}" style="width:${w}px;height:${h}px;${x}"></canvas>`};
const paintAll=()=>document.querySelectorAll('canvas[data-p]').forEach(c=>{const[w,h,f]=PAINT[c.dataset.p],s=2.5;c.width=w*s;c.height=h*s;const x=c.getContext('2d');x.scale(s,s);f(x,w,h)});
const rr=(x,a,b,w,h,r)=>{x.beginPath();x.roundRect(a,b,w,h,r)};
const rnd=s=>()=>((s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0)>>>0)/4294967296;
