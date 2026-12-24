// Plain white packets with a printed label, drawn to scale: 4 units to a millimeter, 330 x 457 is 3.25 x 4.5 inches. The small print is 1.3 mm high.
// photo, variety, crop, supplier, size, unit on the label, year, lot, germination, what is left, to sow, first sowing. Lots, germination and most years are made up.
const K={
turkish:['eggplant','Turkish Delight','Asian Eggplant','Johnny’s',250,'seeds',2026,'58714',92,.5,195,'Mar 23'],
sparky:['sparky','Orange Sparky XSL F1','Cherry tomato','A.P. Whaley',100,'seeds',2026,'20931',95,1,45,'Feb 1'],
cornito:['cornito','Cornito Rosso','Pepper','Johnny’s',100,'seeds',2026,'61148',90,.75,45,'Feb 4'],
renee:['renee','Renee Prospera','Basil','Johnny’s',5000,'seeds',2025,'57302',88,.25,1904,'Apr 13'],
amai:['amai','Amai','Grape tomato','Johnny’s',50,'seeds',2026,'60427',93,1,56,'Feb 1'],
pink:['pinkbutton','Pink Button','Bachelor’s Button','Johnny’s',5600,'1 oz',2025,'55190',85,.25,12,'May 3'],
cannes:['cannes','Cannes Mix II-III','Snapdragon','',1000,'seeds',2026,'33806',84,.5,384,'Jan 18'],
doron:['doron','Doron Prospera','Basil','Johnny’s',200,'seeds',2026,'59266',91,.5,240,'Mar 22'],
chameleon:['chameleon','Chameleon','Kale','',15000,'2 oz',2025,'41075',90,.25,396,'Jul 6'],
kardinata:['kardinata','Kardinata','Tomato','Johnny’s',50,'seeds',2025,'54883',90,.5,80,'Feb 4'],
deltastar:['deltastar','Deltastar F1 Mini','Cucumber','',100,'seeds',2026,'20417',96,1,0,''],
shishito:['','Shishito','Pepper','',100,'seeds',2025,'38952',89,.5,0,'']};
const esc=s=>s.replace(/&/g,'&amp;');
const pkArt=(k,o={})=>{const[p,v,c,s,n,u,y,l,g,lv]=K[k],vs=Math.min(40,290/(v.length*.53)),sm='font:500 7.6px IS;letter-spacing:.2px;fill:#2a2f2c',sz=u=='seeds'?nf(n)+' SEEDS':u.toUpperCase()+', ABOUT '+nf(n)+' SEEDS';
const lot=o.blur?`<text x="24" y="392" style="${sm}">LOT 5</text><g style="filter:blur(.85px)"><text x="45.200" y="392" style="${sm}">8</text></g><text x="50.400" y="392" style="${sm}">714</text>`:`<text x="24" y="392" style="${sm}">LOT ${l}</text>`;
return`<g><rect x="0" y="0" width="330" height="457" rx="3" fill="#fdfdfb"/><rect x="0" y="0" width="330" height="457" rx="3" fill="url(#pp)"/>${lv<1?`<path d="M0 0h330v34L0 37Z" fill="#e9e8e2"/><path d="M0 37 330 34" stroke="#c9c7bf" stroke-width="1.500"/>`:`<path d="M0 26h330" stroke="#dddcd5" stroke-width="1.200"/>`}
${s?`<text x="24" y="78" style="font:600 17px IS;fill:#59615c">${esc(s)}</text>`:''}<text x="24" y="150" style="font:680 ${vs.toFixed(1)}px IS;letter-spacing:-.02em;fill:#1c211e">${esc(v)}</text><text x="24" y="180" style="font:450 21px IS;fill:#3b423e">${esc(c)}</text><path d="M24 204h282" stroke="#1c211e" stroke-width="1.500"/><text x="24" y="232" style="font:640 ${u=='seeds'?18:14}px IS;fill:#1c211e">${sz}</text>
${lot}<text x="24" y="406" style="${sm}">PACKED FOR ${y}</text><text x="24" y="420" style="${sm}">GERMINATION ${g}%</text>
<g fill="#2a2f2c">${[...(k+l+v)].slice(0,26).map((ch,i)=>`<rect x="${(218+i*3.4).toFixed(1)}" y="384" width="${(.9+(ch.charCodeAt(0)*7+i)%5*.45).toFixed(2)}" height="38"/>`).join('')}</g></g>`};
const DEFS=`<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="pp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#8a8a80" stop-opacity=".16"/></linearGradient><linearGradient id="tb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9b3a7"/><stop offset="1" stop-color="#a39c8f"/></linearGradient><filter id="sh" x="-10%" y="-10%" width="125%" height="125%"><feDropShadow dx="4" dy="6" stdDeviation="5" flood-color="#2c271d" flood-opacity=".38"/></filter></defs></svg>`;
const TILT=[-.7,.6,.5,-.8,.9,-.4,.3,-1,.7,-.5,1,-.6];
// the picture the camera takes: 3 by 4. Four packets fill it, 181 x 242 mm. o.on: outlined; o.ring: outline color of all; o.lv: what is left, shown on each
const shot=(ks,w,o={})=>{const c=o.c||2,r=Math.ceil(ks.length/c),W=o.W||724,Hh=W*4/3,gx=(W-c*330)/(c+1),gy=(Hh-r*457)/(r+1);
const at=i=>[gx+(i%c)*(330+gx),gy+Math.floor(i/c)*(457+gy)],S=W/w;
return`<svg viewBox="0 0 ${W} ${Hh}" width="${w}" height="${w*4/3}" style="display:block;border-radius:${o.r??0}px;flex:none"><rect width="${W}" height="${Hh}" fill="url(#tb)"/>${ks.map((k,i)=>{const[x,y]=at(i);return k?`<g transform="translate(${x} ${y}) rotate(${TILT[i%12]} 165 228)"><g filter="url(#sh)">${pkArt(k)}</g></g>`:''}).join('')}${ks.map((k,i)=>{const[x,y]=at(i);let h='';if(!k)return'';if(o.ring)h+=`<rect x="${x-2*S}" y="${y-2*S}" width="${330+4*S}" height="${457+4*S}" rx="${7*S}" fill="none" stroke="${o.ring}" stroke-width="${3.5*S}"/>`;if(o.on!=null&&o.on!==i)h+=`<rect x="${x-4}" y="${y-4}" width="338" height="465" rx="8" fill="#e4ebe7" opacity=".5"/>`;if(o.on===i)h+=`<rect x="${x-3*S}" y="${y-3*S}" width="${330+6*S}" height="${457+6*S}" rx="${9*S}" fill="none" stroke="#1f6b41" stroke-width="${5*S}"/>`;return h}).join('')}${(o.lv||[]).map((f,i)=>{if(f==null)return'';const[x,y]=at(i),n=nf(Math.floor(K[ks[i]][4]*f)),bw=(62+n.length*10)*S,bh=48*S;return`<g transform="translate(${x+165-bw/2} ${y+270})"><rect width="${bw}" height="${bh}" rx="${14*S}" fill="#fff" filter="url(#sh)"/><g transform="translate(${12*S} ${7*S}) scale(${S})">${pkt(f,34)}</g><text x="${46*S}" y="${31*S}" style="font:640 ${18*S}px IS;fill:#13241c">${n}</text></g>`}).join('')}</svg>`};
// a piece cut out of the photo: x, y, width in packet units
const cut=(k,w,h,x,y,uw,o={})=>`<svg viewBox="${x} ${y} ${uw} ${uw*h/w}" width="${w}" height="${h}" style="display:block;border-radius:${o.r??12}px;background:#f4f3ef;flex:none">${`<rect x="-400" y="-400" width="1200" height="1300" fill="url(#tb)"/>`}<g transform="rotate(${o.t??-.7} 165 228)"><g filter="url(#sh)">${pkArt(k,o)}</g></g>${o.ring?`<ellipse cx="${o.ring[0]}" cy="${o.ring[1]}" rx="${o.ring[2]}" ry="${o.ring[3]}" fill="none" stroke="#c8400c" stroke-width="${uw/w*3.5}"/>`:''}</svg>`;
const thumb=(k,h=54)=>cut(k,h*.76,h,-8,-8,346,{r:6});
const four=['turkish','sparky','cornito','renee'],L4=[.5,1,.75,.25];
