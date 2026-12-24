/* the ways of drawing a bed that were tried, at true size: ways(H) */
const WL={w:42,rows:4,gap:12,inRow:10};
function ways(host){const S=new Sheet(host,D['2027-06-15']),bd=S.page(),k=4.05,xs=[3,15,27,39],put=(x,y,t,h)=>bd.append(el(`<div class="cell" style="left:${x}pt;top:${y}pt"><p class="ct"><b>${t}</b></p>${h}</div>`)),ln=LN();
 const bands=(H,w=7)=>xs.map(x=>`<rect x="${x*k-w/2*k}" y="0" width="${w*k}" height="${H}" fill="${BAND(0)}" stroke="#000" stroke-width=".45"/>`).join('');
 /* 1: every plant in its square of ground, the numbers in the ground */
 let g='';for(let i=0;i<4;i++)xs.forEach(x=>g+=`<circle cx="${x*k}" cy="${190-(5+i*10)*k}" r="${4.2*k}" fill="none" stroke="${ln}" stroke-width=".7"/><circle cx="${x*k}" cy="${190-(5+i*10)*k}" r="2.4"/>`);
 put(0,12,'1 Every plant, its room around it',`<svg style="margin-top:14pt" width="220pt" height="230pt" viewBox="0 0 220 230"><path d="M0 0V190H170V0" fill="none" stroke="#000" stroke-width="1.5"/>${g}<text x="0" y="212" font-size="14" font-weight="700">4 rows, 12 in. Plants 10 in</text></svg>`);
 /* 2: a tape laid over the end of the bed: read off where each row goes */
 let t='';for(let i=0;i<=42;i++)t+=`M${i*k} 0V${i%12===0?13:i%3===0?9:5}`;
 put(269,12,'2 A tape across the bed',`<svg style="margin-top:14pt" width="240pt" height="230pt" viewBox="0 0 240 230"><g>${bands(158)}</g><path d="M0 0V190H170V0" fill="none" stroke="#000" stroke-width="1.5"/><rect x="0" y="158" width="170" height="30" fill="#fff" stroke="#000"/><path transform="translate(0 158)" d="${t}" stroke="#000" stroke-width=".7"/>${xs.map(x=>`<text x="${x*k}" y="183" text-anchor="middle" font-size="13" font-weight="700">${x}</text>`).join('')}</svg>`);
 /* 3: the whole bed, no close up */
 const K=230/20,z=K/12;put(0,290,'3 The whole bed to scale',`<svg style="margin-top:14pt" width="220pt" height="240pt" viewBox="0 0 220 240">${xs.map(x=>`<rect x="${x*z-2.6}" y="2" width="5.2" height="226" rx="2.6" fill="${BAND(0)}" stroke="#000" stroke-width=".4"/>`).join('')}<rect width="${42*z}" height="230" fill="none" stroke="#000" stroke-width="1.4"/><text x="56" y="112" font-size="14" font-weight="700">4 rows, 12 in</text><text x="56" y="130" font-size="14" font-weight="700">Plants 10 in</text></svg>`);
 const e=endOf(WL,k,188/k);put(269,290,'4 The end of the bed, measures outside',`<svg style="margin-top:14pt" width="${e.w}pt" height="${e.h}pt" viewBox="0 0 ${e.w} ${e.h}">${e.s}</svg>`);S.end()}
