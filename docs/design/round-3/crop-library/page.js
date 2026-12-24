// A new farm: what do you grow? The whole catalog of crops, ready to plan. Then, later, one crop's varieties. crops.js holds the list.
Object.assign(IC,{cam:'<path d="M4 7.500h3.500L9 5h6l1.500 2.500H20A1.500 1.500 0 0 1 21.500 9v9A1.500 1.500 0 0 1 20 19.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500Z"/><circle cx="12" cy="13" r="3.600"/>',list:'<rect x="5" y="4" width="14" height="17" rx="2.500"/><path d="M9 9.500h6M9 13h6M9 16.500h3.500"/>'});
const MINE=['Head lettuce','Carrots','Kale','Cherry tomatoes','Basil','Peppers','Cucumbers','Bush beans','Radishes','Spinach'],is=n=>MINE.includes(n),WAY=window.WAYB?'band':'';
const N=ALLC.length;console.log(N,'crops,',ALLC.filter(c=>c.has).length,'with figures. NO PHOTO: '+ALLC.filter(c=>!PHOTO[c.n]).map(c=>c.n).join(', '));
const SHORT={'Pickling cucumbers':'Pickling cukes'},tk=()=>`<i class="tk">${ico('tick',16,'#fff',3.2)}</i>`,ZOOM={Endive:1.7,Tatsoi:1.4,Tomatoes:1.3,'Bush beans':1.35,'Cherry tomatoes':1.25,Radishes:1.2,Dill:1.2,Arugula:1.5,Microgreens:1.4},src=n=>PHOTO[n]?`<img src="${PHOTO[n][0]}"${ZOOM[n]?` style="transform:scale(${ZOOM[n]})"`:''}>`:'',tile=c=>`<a class="ti ${is(c.n)?'on':''}"><span class="${PHOTO[c.n]?.[1]?'wh':''}">${src(c.n)}${is(c.n)?tk():''}</span><b${['Seasoning peppers','Dandelion greens'].includes(c.n)?' class="lg"':''}>${SHORT[c.n]||c.n}</b></a>`;
const find=t=>`<span class="fi">${ico('find',20)}${t}</span>`,ready=[MINE.length+' crops, ready to plan','Growing figures are filled in. Varieties can come later.'];
const wbar=on=>`<div class="bar"><span class="fm">Hollow Oak Farm</span>${['Farm','Garden','Crops','First plan','First job'].map((s,i)=>`<a class="${i==on?'on':i>on?'mu':''}">${i<on?ico('tick',18,C.g4,2.6):''}${s}</a>`).join('')}<span class="g"></span><a>${ico('undo',20)}Undo</a><a>Go on later</a><a class="sc">${crest(28)}Scout ${ico('mic',20,C.g4)}</a></div>`;
const pick=()=>`<div class="lap">${wbar(2)}${head('What do you grow?',{keys:find(`Find any of ${N} crops`)+k('Say them','w','mic')+k('Photograph a list','w','cam')})}
<div class="cat ${WAY}">${GROUPS.map(([g,c])=>`<div><h3>${g}</h3><div class="tl">${c.map(tile).join('')}</div></div>`).join('')}</div>
<div class="ft0"><p><b>${ready[0]}</b><span>${ready[1]}</span></p>${k('Plan these '+MINE.length,'go b')}</div></div>`;
const G0=GROUPS[0][1],pPick=()=>phone('',phead('What do you grow?','',k('','sq w','mic')+k('','sq w','cam'),1),`${find(`Find any of ${N} crops`)}<div class="gs">${['Greens','Roots','Beans, corn','Tomatoes','Herbs','Flowers'].map((g,i)=>`<a class="${i?'':'on'}">${g}</a>`).join('')}</div>
<div class="cat"><div class="tl">${G0.map(tile).join('')}</div></div>
<div class="pb"><p><b>${ready[0]}</b><span>${ready[1]}</span></p>${k('Plan these '+MINE.length,'go b')}</div>`,{nav:0,time:'7:20'});

// ---- later: one crop's varieties. Days are from his own plan's records (successions/round-11/core.json); they and the library's 65 count from setting out (js/engine.js, startRule: transplant) ----
const HAVE={'Head lettuce':'Gatsbi',Carrots:'Gold Star, Honeysnax'},PH='../../parts/ph/',LB='../../library/rating-board-3/pictures/',V=[['Attracta',LB+'attracta.webp',58],['Sunpeach',LB+'sunpeach.webp',60],['Sunorange',PH+'sunorange.webp',65]],CR='Cherry tomatoes';
const im=(p,s)=>`<img class="ft" src="${p}" style="width:${s}px;height:${s}px">`,cim=(n,s)=>im(PHOTO[n]?.[0]||'',s);
const mine=()=>`<div class="cd my">${MINE.map(n=>`<a class="${n==CR?'on':''}">${cim(n,44)}<p><b>${n}</b>${HAVE[n]?`<small>${HAVE[n]}</small>`:''}</p></a>`).join('')}</div>`;
const found=ph=>`<h3>3 found in your photo</h3>${V.map(v=>`<div class="v">${im(v[1],56)}<p><b>${v[0]}</b>${v[2]==65?'':`<small>${ph?'Picked':'First picked'} after ${v[2]} days, not 65</small>`}</p>${kx()}</div>`).join('')}`;
const later=()=>`<div class="lap">${bar('Crops',{farm:'Hollow Oak Farm',n:0})}<div class="hd">${k('Crops','w','l')}<h1 style="margin-left:8px">Which cherry tomatoes do you grow?</h1></div><div class="pg vr">${mine()}
<div class="cd vc"><div class="v c">${cim(CR,56)}<p><b>Already in your plan</b><small>Started inside for 6 weeks. 24 in apart. First picked 65 days after setting out.</small></p></div><div class="wy"><span class="fi">Type a name</span>${k('Say them','','mic')}${k('Photograph packets or a list','','cam')}${k('Paste a list','','list')}</div><div>${found()}</div>
<div class="cf"><p></p>${k('Another photo')}${k('Add these 3','go b')}</div></div></div></div>`;
const pLater=()=>phone('',phead('Cherry tomatoes','Which do you grow?','',1),`<div class="cd vp"><div class="v">${cim(CR,56)}<p><b>Already in your plan</b><small>First picked 65 days after setting out</small></p></div></div>
<div class="wyp"><span class="fi">Type a name</span>${k('','sq w','mic')}</div><div class="wyp two">${k('Photo of packets','w','cam')}${k('Paste a list','w','list')}</div>
<div class="cd vp">${found(1)}</div><div class="fill"></div><div class="kr" style="margin-bottom:20px">${k('Another photo','w')}${k('Add these 3','go')}</div>`,{nav:0,time:'7:20'});
document.body.innerHTML=`<div class="sheet">${pick()}${later()}${pPick()}${pLater()}</div>`;
