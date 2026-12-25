// Pests and diseases, the polish round, third pass. One question: what needs doing tonight? Then Monday, then Tuesday. Figures unchanged from round-3/pests.
// Earlier passes: rounds/1, rounds/2. Every look stands once, with the two High ones first.
const PIC='../../water-and-steering/walk-plant-reading/pictures/',img=(f,c='')=>`<img class="${c}" src="${f[0]=='.'?f:PIC+f+'.webp'}">`;
const NT=[['Mon 9',4],['Tue 10',1],['Wed 11',2],['Thu 12',2],['Fri 13',5.5,'w'],['Sat 14',2],['Sun 15',2.5],['Mon 16',0],['Tue 17',9.5,'h'],['Wed 18',8,'h'],['Thu 19',8,'h'],['Fri 20',5,'w'],['Tonight',12,'n',1]];
const word=(t,h)=>`<em class="${h?'ho':''}">${t}</em>`,deg=t=>`<span>${t}°</span>`;
PLACES.splice(1,7,['House A',word('damp',1)+deg(72)],['House B',deg(73)],['Glass house',deg(71)],['Cuke Tunnel',word('water ideal')],['Fields',word('water ideal')],['Equipment',word('all on')],['Pests',word('2 high',1)]);
// the nights: past ones quiet, tonight strong, the line at 8 says the rest
const PAST='#b9c7bf';
const nights=(v,w,h,line)=>{const H=h-48,b=h-28,W=w/v.length,B=W*.72,Y=b-8/12*H;let s='';
v.forEach((x,i)=>{const t=x[3],y=Math.max(3,x[1]/12*H),m=i*W+W/2;s+=`<rect x="${m-B/2}" y="${b-y}" width="${B}" height="${y}" rx="${Math.min(6,y/2)}" fill="${t?C.ink:PAST}"/>${tx(m,b-y-7,x[1],{a:'middle',c:t?C.ink:C.mut,b:t?600:400,z:t?20:15})}${tx(m,h-5,x[0],{a:'middle',c:t?C.ink:C.mut,b:t&&w>400?600:400,z:15})}`});return svg(w,h,s+`<path d="M0 ${Y}H${w}" stroke="${C.ink}" stroke-width="1.5"/><path d="M${w-W/2-B/2} ${Y}h${B}" stroke="#fff" stroke-width="1.5"/>${tx(0,Y-8,line,{c:C.ink,b:600,z:15})}`)};
const ways=`<span class="k gh">Other ways${ico('r',16,'currentColor',2.2)}</span>`;
const HOW='Turn on Dehumidify at the controller';
const job=t=>`<div class="jb"><p class="wh">Tonight, House A</p><b class="${t}">Dry the leaves</b><p class="wh">${HOW}</p><div class="f">${k('Go to House A','w b')}${ways}</div></div>`;
const proof=(t,v,w,h,line)=>`<div class="nt"><b class="${t}">Leaves could stay wet 12 hours</b>${nights(v,w,h,line)}</div>`;
const tonight=`<article class="cd flat tn">${job('t48')}${proof('t30',NT,1171,164,'8 hours is High')}</article>`;
const LOOKS=[['t-graystem','Stems, old flowers','Gray mold','House A',1],['t-mold','Lowest leaves','Leaf mold, Septoria, mildew','',1],['t-speck','Green fruit','Speck and spot',''],['p-thrips','Flowers, new leaves','Thrips and aphids','House B'],['c-dm','Under old leaves','Both mildews','Cuke Tunnel'],['../../photos/basil.webp','Under basil leaves','Downy mildew','Tower Row 2',0,'bas']];
const hi='<em class="ho">High</em>';
const monday=`<article class="cd wk"><div class="f sb"><b class="t20">Look for these on Monday</b>${k('Add all six to the walk')}</div><div class="lk">${LOOKS.map(x=>`<div><span class="pl">${x[3]||'&nbsp;'}</span>${img(x[0],x[5])}<p class="f"><b>${x[1]}</b>${x[4]?hi:''}</p><p class="mu">${x[2]}</p></div>`).join('')}</div></article>`;
const tuesday=`<article class="cd od"><b class="t20">Order by Tuesday</b><div><p><b class="t48">200</b><b class="t20">swirskii sachets</b></p><p class="mu">Half for House B Friday,<br>half for the Cuke Tunnel Saturday</p>${k('Mark ordered')}</div></article>`;
const laptop=lap('Houses & Fields',head('Pests and diseases',{mid:'<span class="mu">Saturday, August 21</span>',keys:seg(['Now','All 52','The season','Releases and sprays'],0)+k('Log a spray or release','w')}),`<div class="p3">${tonight}${monday}${tuesday}</div>`,{place:'Pests',raw:1});
const six=`<div class="sx">${LOOKS.map(x=>img(x[0],x[5])).join('')}</div>`;
const phone1=phone('Houses',phead('Pests and diseases','Saturday, August 21',k('','w sq','plus'),1),`<article class="cd flat">${job('t30')}${proof('t20',NT.slice(-7).map(x=>[x[0].split(' ')[0],...x.slice(1)]),334,160,'8 is High')}</article>
<article class="cd"><div class="f sb"><b class="g">Look on Monday</b>${k('Add all six')}</div>${six}</article>
<article class="cd ln"><p class="g"><b>Order by Tuesday</b><br><span class="mu">200 swirskii sachets</span></p>${k('Mark ordered')}</article>`,{time:'9:05'});
document.body.innerHTML=`<div class="sheet" style="width:2300px"><div style="display:flex;gap:40px">${laptop}${phone1}</div></div>`;
