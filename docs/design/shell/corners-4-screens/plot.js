// Copied word for word from ../../chef-and-orders/round-5-harvest/harvest.js: only `plot`, his garden with every bed where it lies (December 24, 2026), its board taken off, so that every screen here is truly that page.
GD[1].b.find(b=>b[0]=='8')[1]=605.5; // bed 8 stands even with its neighbors
const HOUSE=[5,6,15];
const plot=(g,{w=900,h=240,on={},done=[],say={},under=0,over=[],small=0,fat=1.75,HEAD={},word='Last day',ph=1}={})=>{const{s,b}=GD[g],T=over.length?28:0,U=under?28:0,pad=small?5:10,hs=HOUSE.includes(g);let sy=(h-T-U-2*pad)/(s[3]-9),sx=(w-2*pad)/(s[2]-9);if(sx>sy*fat)sx=sy*fat;if(sy>sx*fat)sy=sx*fat;
const X=v=>pad+(v-s[0]-4.5)*sx,Y=v=>T+pad+(v-s[1]-4.5)*sy,W=(s[2]-9)*sx+2*pad,H=(s[3]-9)*sy+2*pad,id='g'+(plot.n=(plot.n||0)+1),lie=b[0][3]>b[0][4],R=small?6:12;
let o=`<defs>${Object.entries(TONE).map(([a,c])=>`<linearGradient id="${id}${a}" ${lie?'':'x2="0" y2="1"'}><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}<linearGradient id="${id}s" x2=".6" y2="1"><stop stop-color="#dccab1"/><stop offset="1" stop-color="#cbb591"/></linearGradient></defs><rect x="1" y="${T+1}" width="${W-2}" height="${H-2}" rx="${hs?4:R}" fill="url(#${id}s)" stroke="${hs?'#fff':'#fffefa'}" stroke-width="${hs?4:2}" style="filter:drop-shadow(0 2px 5px #282e1a33)"/>`;
if(hs)for(let y=T+14;y<T+H-8;y+=small?12:20)o+=`<path d="M-3 ${y}H4M${W-4} ${y}H${W+3}" stroke="#b9c7bf" stroke-width="2"/>`; // the bows of a house
b.forEach(([n,bx,by,bw,bh])=>{const x=X(bx),y=Y(by),a=bw*sx,c=bh*sy,t=done.includes(n)?'grow':on[n]||'quiet',q=t!='quiet',r=Math.min(a,c)/2,hd=HEAD[g+'.'+n],d=Math.min(2*r-6,64);o+=`<rect x="${x}" y="${y}" width="${a}" height="${c}" rx="${Math.min(r,24)}" fill="url(#${id}${t})" ${q?'style="filter:drop-shadow(0 1px 2px #543a1666)"':''}/>`;
const cx=lie?x+r:x+a/2,cy=lie?y+c/2:y+3+d/2,big=!small&&2*r>=17;
if(ph&&hd&&q&&d>=12){o+=`<clipPath id="${id}c${n}"><circle cx="${cx}" cy="${cy}" r="${d/2}"/></clipPath><image href="${PARTS}ph/${hd[0]}.webp" x="${cx-d/2-(hd[0]=='chameleon'?d*.02:0)}" y="${cy-d/2-(hd[0]=='chameleon'?d*.22:0)}" width="${d*(hd[0]=='chameleon'?1.25:1)}" height="${d*(hd[0]=='chameleon'?1.25:1)}" clip-path="url(#${id}c${n})" preserveAspectRatio="xMidYMid slice"/>`}
if(big)o+=tx(lie?x+a-Math.max(r,14):x+a/2,lie?y+c/2+(q?7:5):y+c-Math.min(r,16)+2,n,{a:'middle',c:t=='hold'?'#fff':q?C.ink:'#8b7c60',b:q?600:400,z:q&&2*r>=30?20:15});
if(done.includes(n)&&!small){const tx0=lie?x+a-56:x+a/2,ty=lie?y+c/2:y+c/2+8;o+=`<circle cx="${tx0}" cy="${ty}" r="12" fill="${C.g4}"/><path d="m${tx0-5} ${ty} 4 4 7-8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`}
if(say[n])o+=tx(x+2*r+10,y+c/2+6,say[n],{c:t=='hold'?'#fff':C.ink,b:600,z:16});
if(under&&hd&&q)o+=tx(x+a/2,T+H+20,hd[1],{a:'middle',z:15,c:hd[1]=='today'?C.hotx:C.mut,b:hd[1]=='today'?600:400})});
if(under)o+=tx(4,T+H+20,word,{z:15});
over.forEach(([p,q,t])=>{const A=b.find(z=>z[0]==p),B=b.find(z=>z[0]==q),x1=X(A[1]),x2=X(B[1]+B[3]);o+=(p==q?'':`<path d="M${x1+8} 22H${x2-8}" stroke="${C.g3}" stroke-width="2"/>`)+tx((x1+x2)/2,15,t,{a:'middle',c:C.ink,b:600,z:15})});
return svg(Math.round(W),Math.round(H+T+U),o)};
