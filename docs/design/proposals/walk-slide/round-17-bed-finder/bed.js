//use ../../../chef-and-orders/round-3-harvest/gardens.js
//use plot.js
// Beds, crops and varieties: his plan on Monday, July 5, 2027, as ../round-16-bed-finder/farm-data.js holds it. Finds and guesses are examples.
const B=(s)=>s.trim().split('\n').map(l=>{const[n,c,v,p]=l.split('|');return{n,c,v,p}});
const FN=B(`1|Lettuce|Gatsbi|gatsbi
2|Snap pea|Super Sugar Snap|snap
3|Cucumber|Quirk|quirk
4|Bush bean|Dragon’s Tongue|dragon
5|Onion|Red Long of Tropea|tropea
6|Onion|Red Long of Tropea|tropea
7|Onion|Red Long of Tropea|tropea
8|Shallot|Cuisse de Poulet|shallot
9|Pepper|Aji Dulce|aji
10|Open||
11|Open||
12|Carrots|Sunrise Mix|sunrise
13|Carrots|Honeysnax|honeysnax
14|Carrots|Gold Star|goldstar
15|Carrots|Evening Star|evening`),FS=B(`1|Tomatoes|Contessa|contessa
2|Tomatoes|Contessa|contessa
3|Tomatoes|Contessa|contessa
4|Tomatoes|Mocha|mocha
5|Tomatoes|Mocha|mocha
6|Open||
7|Tomatoes|Darkstar|darkstar
8|Tomatoes|Darkstar|darkstar
9|Lettuce||gatsbi
10|Open||
11|Cherry|Orange Sparky|sparky
12|Cherry|Sunorange|sunorange
13|Grape|Deco Jaune|deco
14|Grape|GrapeBurst|grapeburst
15|Grape|Amai|amai`),HA=[{n:'4',c:'Kardinata',v:'Kardinata',p:'kardinata',s:[['Kardinata','kardinata']]},{n:'3',c:'',s:[['Mocha','mocha'],['Bucanero','bucanero']]},{n:'2',c:'',s:[['Gold Fever','goldfever'],['Marmango','marmango'],['Hot Streak','hotstreak']]},{n:'1',c:'',s:[['Amai','amai'],['Deco','deco'],['HoneyCrisp','honeycrisp'],['Attracta','attracta'],['Sparky','sparky'],['Sunpeach','sunpeach']]}],
BP=B(`1|Fennel|Dragon|fennel
2|Kale|Chameleon|chameleon
3|Fennel|Dragon|fennel
4|Eggplant|Turkish Delight|eggplant
5|Eggplant|Turkish Delight|eggplant`);
// beds picked that day, stronger green; the others grow
const PICK={"1":["2","3","12","13","14","15"],"2":["11","12","13","14","15"],"4":["4","6"],"5":["1","2","3","4"],"6":["1","2","3"],"7":["2"],"10":["12"],"11":["8","9","10"],"12":["2"],"15":["1"]};[[1,FN],[2,FS],[5,HA],[7,BP]].forEach(([g,L])=>L.forEach(b=>b.t=!b.p&&!b.s?'open':PICK[g].includes(b.n)?'pick':'grow'));
const BUG='<ellipse cx="12" cy="13.500" rx="4.500" ry="6"/><path d="M12 8v11.500M9.500 8a2.500 2.500 0 0 1 5 0M7.700 11.500 4.500 9.500M7.500 14.500H4M8 17l-3 2M16.300 11.500l3.200-2M16.500 14.500H20M16 17l3 2"/>';
const grad=(id,lie)=>`<defs>${Object.entries(TONE).map(([a,c])=>`<linearGradient id="${id}${a}" ${lie?'':'x2="0" y2="1"'}><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}<linearGradient id="${id}s" x2=".6" y2="1"><stop stop-color="#dccab1"/><stop offset="1" stop-color="#cbb591"/></linearGradient></defs>`;
const pics=(id,p,cx,cy,r)=>p?`<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><image href="${PARTS}ph/${p}.webp" x="${cx-r}" y="${cy-r-(p=='chameleon'?r*.4:0)}" width="${2*r*(p=='chameleon'?1.25:1)}" height="${2*r*(p=='chameleon'?1.25:1)}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`:'';
const found=(x,y,t)=>`<circle cx="${x}" cy="${y}" r="15" fill="${C.hot}" stroke="#fff" stroke-width="2"/><svg x="${x-10}" y="${y-10}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round">${t=='Mold'?IC.leaf:BUG}</svg><rect x="${x-28}" y="${y+18}" width="56" height="20" rx="10" fill="#fff"/>${tx(x,y+33,t,{a:'middle',c:C.hotx,b:600})}`;
const tickAt=(x,y,r=16)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${C.g4}"/><path d="m${x-6} ${y} 4.500 4.500 8-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
// near: the beds beside him, upright, north at the top. at: the bed in the middle; z: the third of it he pressed (0 north, 1 middle, 2 south); f: {bed: [third, word]}
const ENDS=['North end','Middle','South end'];let U=0;
const near=(L,at,{z=null,f={},big=118,sm=60,g=10,w=390,h=372,ends=ENDS,put}={})=>{const id='n'+U++,T=36,S=h-T,b0=T+12,bh=S-24,i0=L.findIndex(b=>b.n==at),X=i=>i==i0?(w-big)/2:i<i0?(w-big)/2-(i0-i)*(sm+g):(w+big)/2+g+(i-i0-1)*(sm+g);
let s=grad(id)+`<rect y="${T}" width="${w}" height="${S}" fill="url(#${id}s)"/><path d="M0 ${T+1}H${w}M0 ${h-1}H${w}" stroke="#fffefa" stroke-width="2"/>`;
// the crop over its beds, one word a run
let run=[];L.forEach((b,i)=>{const x=X(i),W=i==i0?big:sm;if(x+W<0||x>w)return;const r=run[run.length-1];r&&r.c==b.c?r.b=x+W:run.push({c:b.c,a:x,b:x+W})});
run.forEach(r=>{const a=Math.max(8,r.a),b=Math.min(w-8,r.b),t=b-a>r.c.length*8;if(!t)return;s+=(b-a>sm+20?`<path d="M${a+4} 28H${b-4}" stroke="${r.c=='Open'?'#b9c7bf':C.g3}" stroke-width="2"/>`:'')+tx((a+b)/2,20,r.c,{a:'middle',c:r.c=='Open'?C.mut:C.ink,b:600,z:15})});
L.forEach((b,i)=>{const x=X(i),W=i==i0?big:sm;if(x+W<0||x>w)return;const cx=x+W/2;
if(i!=i0){s+=`<rect x="${x}" y="${b0}" width="${W}" height="${bh}" rx="${W/2}" fill="url(#${id}${b.t})" style="filter:drop-shadow(0 1px 2px #543a1666)"/>${pics(id+'p'+i,b.p,cx,b0+W/2,W/2-4)}${tx(cx,b0+bh-20,b.n,{a:'middle',c:C.ink,b:600,z:20})}`}
else{const t3=(bh-52)/3;s+=`<rect x="${x-3}" y="${b0-3}" width="${W+6}" height="${bh+6}" rx="33" fill="#fff" style="filter:drop-shadow(0 4px 10px #543a1666)"/><rect x="${x}" y="${b0}" width="${W}" height="${bh}" rx="30" fill="url(#${id}hold)"/>`;
ends.forEach((e,j)=>{const y=b0+6+j*t3;s+=`<rect x="${x+6}" y="${y}" width="${W-12}" height="${t3-6}" rx="${j?12:24}" fill="${z==j?'#fff':'#ffffff'}" opacity="${z==j?1:.14}"/>${z==j?(put?found(cx,y+t3/2-18,'').replace(/<rect x="[^>]*><text[^>]*><\/text>/,'')+tx(cx,y+t3/2+22,put,{a:'middle',c:C.hotx,b:600,z:16}):tickAt(cx,y+t3/2-16)+tx(cx,y+t3/2+22,e,{a:'middle',c:C.g4,b:600,z:16})):tx(cx,y+t3/2+3,e,{a:'middle',c:'#fff',b:600,z:16})}`});
s+=tx(cx,b0+bh-16,b.n,{a:'middle',c:'#fff',b:600,z:30})}
if(f[b.n]&&i!=i0)s+=found(Math.min(w-36,Math.max(36,cx)),b0+bh*[.3,.5,.68][f[b.n][0]],f[b.n][1])});
return svg(w,h,s)};
// house: every bed in sight, its varieties named in their places, a door at each end
const house=(L,at,z,f={},{w=390,h=392}={})=>{const id='n'+U++,T=36,S=h-T-34,big=118,sm=(w-32-24-big-36)/3,b0=T+10,bh=S-20;let x=28,s=grad(id)+`<rect x="16" y="${T}" width="${w-32}" height="${S}" rx="4" fill="url(#${id}s)" stroke="#fff" stroke-width="4" style="filter:drop-shadow(0 2px 5px #282e1a33)"/>`;
for(let y=T+14;y<T+S-8;y+=20)s+=`<path d="M10 ${y}H18M${w-18} ${y}H${w-10}" stroke="#b9c7bf" stroke-width="2"/>`;
[['North door',18],['South door',h-10]].forEach(([t,y])=>s+=tx(w/2,y,t,{a:'middle',c:C.ink,b:600,z:16})+`<path d="M${w/2-88} ${y-5}h36M${w/2+52} ${y-5}h36" stroke="${C.g3}" stroke-width="4" stroke-linecap="round"/>`);
L.forEach(b=>{const on=b.n==at,W=on?big:sm,n=b.s.length,H=(bh-(on?48:34))/n,cx=x+W/2;s+=on?`<rect x="${x-3}" y="${b0-3}" width="${W+6}" height="${bh+6}" rx="21" fill="#fff" style="filter:drop-shadow(0 4px 10px #543a1666)"/><rect x="${x}" y="${b0}" width="${W}" height="${bh}" rx="18" fill="url(#${id}hold)"/>`:`<rect x="${x}" y="${b0}" width="${W}" height="${bh}" rx="18" fill="url(#${id}${b.t})" style="filter:drop-shadow(0 1px 2px #543a1666)"/>`;
b.s.forEach(([v,p],j)=>{const y=b0+4+j*H,r=Math.min(on?30:26,H/2-5),sel=on&&z==j;if(on){s+=`<rect x="${x+5}" y="${y}" width="${W-10}" height="${H-4}" rx="14" fill="#fff" opacity="${sel?1:.14}"/>${pics(id+'h'+b.n+j,p,cx,y+H/2-14,r-4)}${sel?tickAt(cx+24,y+H/2+4,12):''}${tx(cx,y+H-13,v,{a:'middle',c:sel?C.g4:'#fff',b:600,z:15})}`}else{if(j)s+=`<path d="M${x+6} ${y-1}H${x+W-6}" stroke="#fff" stroke-width="2"/>`;s+=pics(id+'h'+b.n+j,p,cx,y+H/2-1,r)}});
s+=tx(cx,b0+bh-(on?10:11),b.n,{a:'middle',c:on?'#fff':C.ink,b:600,z:on?30:20});if(f[b.n])s+=found(cx,b0+bh*f[b.n][0],f[b.n][1]);x+=W+12});return svg(w,h,s)};
// lying: beds that run east and west. Every bed in sight, the chosen one as high as a thumb is long
const lying=(L,at,z,f={},{w=390,h=392}={})=>{const id='n'+U++,big=112,g=8,sm=(h-24-big-g*(L.length-1))/(L.length-1);let y=12,s=grad(id,1)+`<rect width="${w}" height="${h}" fill="url(#${id}s)"/><path d="M0 1H${w}M0 ${h-1}H${w}" stroke="#fffefa" stroke-width="2"/>`;
L.forEach(b=>{const on=b.n==at,H=on?big:sm,cy=y+H/2,x=12,W=w-24;if(!on)s+=`<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="${H/2}" fill="url(#${id}${b.t})" style="filter:drop-shadow(0 1px 2px #543a1666)"/>${pics(id+'l'+b.n,b.p,x+H/2,cy,H/2-4)}${tx(x+H+8,cy+6,b.c,{c:C.ink,b:600,z:16})}${tx(x+W-26,cy+7,b.n,{a:'middle',c:C.ink,b:600,z:20})}`;
else{s+=`<rect x="${x-3}" y="${y-3}" width="${W+6}" height="${H+6}" rx="33" fill="#fff" style="filter:drop-shadow(0 4px 10px #543a1666)"/><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="30" fill="url(#${id}hold)"/>`;const t3=(W-54)/3;['West end','Middle','East end'].forEach((e,j)=>{const X=x+6+j*t3,cx=X+t3/2-3;s+=`<rect x="${X}" y="${y+6}" width="${t3-6}" height="${H-12}" rx="${j?12:24}" fill="#fff" opacity="${z==j?1:.14}"/>${z==j?tickAt(cx,cy-14)+tx(cx,cy+26,e,{a:'middle',c:C.g4,b:600,z:16}):tx(cx,cy+6,e,{a:'middle',c:'#fff',b:600,z:16})}`});s+=tx(x+W-26,cy+10,b.n,{a:'middle',c:'#fff',b:600,z:30})}
if(f[b.n])s+=found(x+W*.62,cy-8,f[b.n][1]);y+=H+g});return svg(w,h,s)};
// the whole garden small, the beds in sight framed
const strip=(g,L,at,fr)=>{const on=Object.fromEntries(L.map(b=>[b.n,b.n==at?'hold':b.t])),p=plot(g,{w:350,h:88,on,small:1,ph:0,fat:3});if(!fr)return`<div class="strip">${p}</div>`;const{s,b}=GD[g],k0=(350-10)/(s[2]-9),A=b.find(z=>z[0]==fr[0]),Z=b.find(z=>z[0]==fr[1]),x=5+(A[1]-s[0]-4.5)*k0-5,x2=5+(Z[1]+Z[3]-s[0]-4.5)*k0+5;return`<div class="strip">${p.replace('</svg>',`<rect x="${x}" y="-3" width="${x2-x}" height="94" rx="10" fill="none" stroke="${C.ink}" stroke-width="3"/></svg>`)}</div>`};
const THR=`<img class="ft" src="../../../library/rating-board-2/pictures/thrips.webp" style="width:48px;height:48px">`;
const hd=(g,s='Where are the thrips?')=>phead(g,s,THR,1);
const row2=(d,n)=>`<div class="nbr">${k(n,'w',d)}${k('All gardens','w','map')}</div>`;
const say=(p,a,b,s,key,mic='w')=>`<article class="cd"><div class="said">${['shallot','chameleon'].includes(p)?`<span class="crop"><img src="${PARTS}ph/${p}.webp"></span>`:photo(p,64)}<p><span class="t30">${a}${b?`<span>, ${b}</span>`:''}</span><small>${s}</small></p></div></article><div class="kr"><span class="k ${mic}" style="flex:none;width:64px">${ico('mic',24,mic=='go'?'#fff':C.g4,2)}</span>${k(key,'go')}</div>`;
const ADD=`<article class="cd"><div class="said"><span class="okk">${ico('tick',32,'#fff',3)}</span><p><span class="t30">Added</span><small>Thrips, bed 8, south end</small></p></div></article><div class="kr">${k('Undo','w')}${k('Walk on','go')}</div>`;
const pg=(h,top,mid,nb,s)=>phone('',h,top+`<div class="near">${mid}</div>`+nb+s,{nav:0,time:'9:20'});
const F={5:[0,'Thrips'],9:[2,'Aphids']};
const P1=pg(hd('Front Field North'),strip(1,FN,'7',['5','9']),near(FN,'7',{f:F}),row2('d','Front Field South'),say('tropea','Bed 7?','','Onion, beside the shallot','Yes, bed 7'));
const P2=pg(hd('Front Field North'),strip(1,FN,'8',['6','10']),near(FN,'8',{f:F,z:2}),row2('d','Front Field South'),say('shallot','Bed 8','south end','Shallot, Cuisse de Poulet','Add to bed 8'));
const P3=pg(hd('House A'),'',house(HA,'2',2,{3:[.37,'Mold']},{h:476}),row2('r','House B'),say('hotstreak','Bed 2','south door','Hot Streak tomatoes','Add to bed 2'));
const P4=pg(hd('Berry Patch'),'',lying(BP,'4',0,{2:[0,'Aphids']},{h:476}),row2('r','Berry Patch Small'),say('eggplant','Bed 4','west end','Eggplant, Turkish Delight','Add to bed 4'));
const P6=pg(hd('Front Field South'),strip(2,FS,'4',['2','6']),near(FS,'4',{z:0}),row2('u','Front Field North'),say('mocha','Bed 4','north end','“South field, four, north end”','Yes, add it','on'));
const P7=pg(hd('Front Field North','3 finds here today'),strip(1,FN,'8',['6','10']),near(FN,'8',{f:F,z:2,put:'Thrips'}),row2('d','Front Field South'),ADD);
// all gardens, nearest first
const OPEN={1:['10','11'],2:['6','10'],10:['4','5','6','7','8','9','10','11'],11:['5']},GS=[[1,'Front Field North','you are here'],[2,'Front Field South','next, south'],[11,'Dahlia Garden',''],[7,'Berry Patch',''],[12,'Glass GH Front',''],[4,'Glass GH East',''],[10,'Pool Garden',''],[5,'House A','1 find'],[6,'House B',''],[15,'Cuke Tunnel','']];
const P5=phone('',hd('All gardens'),`<div class="gg" data-runs>${GS.slice(0,8).map(([g,n,s],i)=>{const on=Object.fromEntries(GD[g].b.map(b=>[b[0],(OPEN[g]||[]).includes(b[0])?'open':PICK[g].includes(b[0])?'pick':'grow']));return`<a class="${i?'':'on'}"><div>${plot(g,{w:154,h:84,on,small:1,ph:0,fat:2})}</div><b class="s15">${n}</b><small class="s13 ${s=='1 find'?'ho':'mu'}">${s||GD[g].b.length+' beds'}</small></a>`}).join('')}</div><div class="kr" style="margin-top:auto;margin-bottom:32px"><span class="k w" style="flex:none;width:64px">${ico('mic',24,C.g4,2)}</span>${k('Front Field North','go')}</div>`,{nav:0,time:'9:20'}).replace('Where are the thrips?','Where do you stand?');
const old=(f,w=390)=>`<img src="pics/${f}.webp" style="width:${w}px;height:844px;border-radius:44px;object-fit:cover;object-position:top">`;
const pad='<div style="height:24px;flex:none"></div>';
board('Which bed?','You found thrips. The bed you stand at is large, and you press the end where you saw them.',
sec('',`<div class="pics">${cap('As it opens',stage(P1,[[1,378,128],[2,254,262],[3,318,462]]))}${cap('One press: bed 8',stage(P2,[[4,254,470]]))}${cap('A house',P3)}${cap('Beds that lie level',P4)}${cap('All gardens',P5)}</div>`)+notes(['<b>The whole field, small.</b> The frame is what you see below. Drag it.','<b>North end, middle, south end,</b> written on the bed itself.','<b>What this walk already found,</b> where it was.','<b>One press takes the bed and the end.</b> Then Add.']),
sec('',`<div class="pics">${cap('By voice, the next field',P6)}${cap('Added',P7)}${cap('Last time, round 16',old('r16'))}${cap('Before, round 12',old('r12'))}<div class="ask"><b>For you</b><br>The Berry Patch beds lie east and west. I call their ends west end and east end. Right?</div></div>`),
`<p class="eg">Beds, crops and varieties are your plan on July 5, 2027. The finds and the bed it guesses are examples.</p>`);
