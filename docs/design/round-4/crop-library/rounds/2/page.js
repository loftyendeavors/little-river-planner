// A new farm: what do you grow? The whole catalog of crops, ready to plan. Then, later, one crop's varieties. crops.js holds the list and the crop of each photo.
Object.assign(IC,{cam:'<path d="M4 7.500h3.500L9 5h6l1.500 2.500H20A1.500 1.500 0 0 1 21.500 9v9A1.500 1.500 0 0 1 20 19.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500Z"/><circle cx="12" cy="13" r="3.600"/>'});
const MINE=['Head lettuce','Carrots','Kale','Cherry tomatoes','Basil','Peppers','Cucumbers','Bush beans','Radishes','Spinach'],is=n=>MINE.includes(n),WAY=window.WAY;
const N=ALLC.length;console.log(N,'crops,',ALLC.filter(c=>c.has).length,'with figures. NO PHOTO: '+ALLC.filter(c=>!PHOTO[c.n]).map(c=>c.n).join(', '));
const SHORT={'Pickling cucumbers':'Pickling cukes'};
// a photo in its frame, cropped by CROP; .wh: a white ground takes the tint of the frame
const LIGHT={Kale:'brightness(1.45)',Parsley:'contrast(1.2) saturate(1.2)',Chives:'contrast(1.1) brightness(1.12)',Mint:'brightness(1.12) saturate(1.15)'}; // four dull photos, brought to the light of the others
const pic=(n,c='')=>{const[z,x,y]=CROP[n]||[1,50,50];return`<span class="pc ${c} ${PHOTO[n]?.[1]?'wh':''}"><img src="${PHOTO[n]?.[0]||''}" style="width:${z*100}%;height:${z*100}%;left:${-(z-1)*x}%;top:${-(z-1)*y}%;object-position:${x}% ${y}%${LIGHT[n]?`;filter:${LIGHT[n]}`:''}"></span>`};
const tile=c=>`<a class="ti ${is(c.n)?'on':''}">${pic(c.n)}<b class="${c.n.length>14&&c.n!='Pickling cucumbers'?'lg':''}">${SHORT[c.n]||c.n}</b></a>`;
const find=(t,keys='')=>`<span class="fi">${ico('find',20)}<span>${t}</span>${keys}</span>`,ready=['10 crops, ready to plan','Growing figures are filled in. Varieties can come later.'];
const wbar=on=>`<div class="bar"><span class="fm">Hollow Oak Farm</span>${['Farm','Garden','Crops','First plan','First job'].map((s,i)=>`<a class="${i==on?'on':i>on?'mu':''}">${i<on?ico('tick',18,C.g4,2.6):''}${s}</a>`).join('')}<span class="g"></span><a>${ico('undo',20)}Undo</a><a>Go on later</a><a class="sc">${crest(28)}Scout ${ico('mic',20,C.g4)}</a></div>`;
const go=()=>k('Plan these '+MINE.length,'go b');
const pick=()=>`<div class="lap one">${wbar(2)}<div class="hd"><h1>What do you grow?</h1><span class="mu s16">${ready[1]}</span><span class="g"></span>${find(`Find any of ${N} crops`)}${k('Say them','w','mic')}${k('Photograph a list','w','cam')}${go()}</div>
<div class="cat">${GROUPS.map(([g,c])=>`<div><h3>${g}</h3><div class="tl">${c.map(tile).join('')}</div></div>`).join('')}</div></div>`;
const pPick=()=>phone('',phead('What do you grow?','','',1),`${find(`Find any of ${N} crops`,`<a>${ico('mic',22,C.ink)}</a><a>${ico('cam',22,C.ink)}</a>`)}
<div class="cat"><div class="gs">${['Greens','Roots','Beans','Tomatoes','Herbs','Flowers'].map((g,i)=>`<a class="${i?'':'on'}">${g}</a>`).join('')}</div><div class="tl">${GROUPS[0][1].map(tile).join('')}</div></div>
<div class="pb"><p><b>${ready[0]}</b><span>${ready[1]}</span></p>${k('Plan these '+MINE.length,'go b')}</div>`,{nav:0,time:'7:20'});

// ---- later: one crop's varieties. Days are from his own plan's records (successions/round-11/core.json); they and the library's 65 count from setting out (js/engine.js, startRule: transplant) ----
const HAVE={'Head lettuce':'Gatsbi',Carrots:'Gold Star, Honeysnax'},V=[['Attracta',58],['Sunpeach',60],['Sunorange',65]],CR='Cherry tomatoes';
const vp=n=>`<img src="ph/${n.toLowerCase()}.webp">`,days=d=>`First picked after<br><b>${d} days</b>${d==65?'':', not 65'}`;
const mine=()=>`<div class="cd my">${MINE.map(n=>`<a class="${n==CR?'on':''}">${pic(n,'s')}<p><b>${n}</b>${HAVE[n]?`<small>${HAVE[n]}</small>`:''}</p></a>`).join('')}</div>`;
const later=()=>`<div class="lap">${bar('Crops',{farm:'Hollow Oak Farm',n:0})}<div class="hd">${k('Crops','w','l')}<h1 style="margin-left:8px">Which cherry tomatoes do you grow?</h1><span class="g"></span><span class="mu inp">In your plan: started inside for 6 weeks, 24 in apart, first picked 65 days after setting out</span></div><div class="pg vr">${mine()}
<div class="cd vc ${WAY||'D'}"><div class="nf"><span>Type or paste names</span>${k('Say them','q','mic')}${k('Photograph packets or a list','q','cam')}</div>
<h3>3 found in your photo</h3><div class="vs">${V.map(v=>`<div class="v">${vp(v[0])}<p><b>${v[0]}</b><small>${days(v[1])}</small></p>${kx('w')}</div>`).join('')}</div>
<div class="vk">${k('Add these 3','go b')}</div></div></div></div>`;
const pLater=()=>phone('',phead('Which cherry tomatoes?','In your plan, first picked after 65 days','',1),`<div class="nf"><span>Type or paste names</span><a>${ico('mic',22,C.ink)}</a><a>${ico('cam',22,C.ink)}</a></div>
<div class="cd vp"><h3>3 found in your photo</h3>${V.map(v=>`<div class="v">${vp(v[0])}<p><b>${v[0]}</b><small>${days(v[1])}</small></p>${kx()}</div>`).join('')}</div><div class="fill"></div><div class="kr" style="margin-bottom:20px">${k('Add these 3','go')}</div>`,{nav:0,time:'7:20'});
document.body.innerHTML=`<div class="sheet">${pick()}${later()}${pPick()}${pLater()}</div>`;
