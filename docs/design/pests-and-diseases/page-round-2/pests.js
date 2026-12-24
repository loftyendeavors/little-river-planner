/* Pests and diseases, round 2: what the three boards share. A drawing, not app code.
   Facts: ../page/threats.js, ../page/data.json and docs/data/pests-and-diseases/. August 21, 2027 on 2026's weather. */
const CREST='<svg class="crest" viewBox="0 0 100 100"><path fill="#10231c" d="M19 87Q42 60 25 41L62 24Q69 31 72 39Q80 40 87 48Q80 47 74 51C81 63 72 68 68 58Q65 69 81 87Q51 108 19 87Z"/><path fill="#fff" stroke="#10231c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><circle cx="64.5" cy="45.5" r="3.2" fill="#fff"/></svg>';
const TOP=['Home','Map','Timeline','Successions','Forecast','Tasks','Nursery','Water','Climate','Pests','Seeds','Crop data'],top_=`<div class="top"><b>Little River</b>${TOP.map(t=>`<span class="${t=='Pests'?'on':''}">${t}</span>`).join('')}<i></i><b style="font-size:15px;letter-spacing:0;margin:0">Sat, August 21</b><span style="margin-left:8px">Scout</span></div>`;
const NAV=[['Today','<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M8.500 13.500l2.500 2.500 4.500-5"/>'],['Map','<path d="M9 4 3.500 6.200v13.600L9 17.600l6 2.400 5.500-2.200V4.200L15 6.400 9 4ZM9 4v13.600M15 6.400V20"/>'],['Houses','<path d="M3.500 20v-9a8.500 7 0 0 1 17 0v9ZM12 4v16M3.500 12h17"/>'],['Harvest','<path d="M4 10h16l-1.600 9a1.500 1.500 0 0 1-1.500 1.200H7.100a1.500 1.500 0 0 1-1.500-1.200L4 10ZM7.500 10a4.500 5.500 0 0 1 9 0M9.500 13.500v3.500M14.500 13.500v3.500"/>'],['More','<path stroke-width="3.400" d="M5.500 12h.01M12 12h.01M18.500 12h.01"/>']];
const sv=(d,s=24)=>`<svg class="ico" viewBox="0 0 24 24" style="width:${s}px;height:${s}px;stroke:currentColor">${d}</svg>`;
const bw=`<div class="bw">${NAV.map(n=>`<span class="${n[0]=='More'?'on':''}"><i>${sv(n[1])}</i>${n[0]}</span>`).join('')}</div>`;
const SIG='<svg width="68" height="14" viewBox="0 0 68 14" fill="#13241c"><rect x="0" y="9" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="7" rx="1"/><rect x="10" y="3" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="13" rx="1"/><path d="M34 13l-3-3a4.300 4.300 0 0 1 6 0zM26 5.500a11.500 11.500 0 0 1 16 0l-1.800 1.900a9 9 0 0 0-12.400 0z"/><rect x="47.700" y="1.200" width="17" height="11" rx="3" fill="none" stroke="#13241c" stroke-width="1.400"/><rect x="49.500" y="3" width="11" height="7.400" rx="1.600"/></svg>';
/* a whole phone screen; up: how far the page is scrolled */
const scr=(h,to='')=>`<div class="p scr"${to?` data-to="${to}"`:''}><div class="stt"><span>9:05</span>${SIG}</div><div class="bd">${h}</div>${bw}</div>`;
const hx=(t,s)=>`<div class="hx"><span><b class="t">${t}</b><small>${s}</small></span>${CREST}</div>`,back=(t,k='')=>`<div class="hx"><span class="bk">${ico('l',22,'currentColor',2.4)}${t}</span>${k||CREST}</div>`;
const L=(h,c='',fold)=>`<div class="lp ${c}">${top_}${h}${fold?'<div class="fold"><span>your screen ends here</span></div>':''}</div>`;
/* his thirteen: id, name, crop, place, word, kind of word, why, picture, short crop for the phone */
const T13=[
['gray','Gray mold','Tomatoes','House A','High','h','12 wet hours if tonight stays damp','pics/t-graystem'],
['leaf','Leaf mold','Tomatoes','House A','High','h','10.2 damp hours a day, High from 10','pics/t-mold'],
['sept','Septoria','Tomatoes','House A, fields','Medium','m','9 points this week, High over 11','pics/t-sept'],
['pm','Powdery mildew','Tomatoes','House A','Look Monday','n','No weather line for it','pics/t-pm'],
['thrips','Thrips','Peppers','House B, 5 more','Look Monday','n','New sachets by Friday, August 27','pics/p-thrips'],
['aphids','Aphids','Peppers','House B, 5 more','Look Monday','n','Can come any week','pics/p-aphids'],
['cpm','Powdery mildew','Cucumbers','Cuke Tunnel, 2 more','Look Monday','n','A new round takes 3 to 7 days','pics/c-pm'],
['speck','Bacterial speck','Tomatoes','House A, 2 more','No rule yet','n','Look at green fruit','pics/t-speck'],
['spot','Bacterial spot','Tomatoes','House A, 3 more','No rule yet','n','Look at green fruit','pics/t-spot'],
['cdm','Downy mildew','Cucumbers','Cuke Tunnel, fields','No reading','n','Nothing measures the damp there','pics/c-dm'],
['bdm','Downy mildew','Basil','Towers, Pool Garden','No reading','n','Nothing measures the damp there','ph/renee'],
['beetle','Cucumber beetles','Cucumbers','Pool Garden','Past its peak','n','Second brood was August 1 to 15','ph/quirk'],
['flea','Flea beetles','Radish','Fields, crates','Its usual weeks','n','Cover radish the day you sow','ph/donato']];
const lv=x=>`<span class="lv ${x[5]}">${x[4]}</span>`,pc=(s,z)=>`<img class="pc" src="${s}.webp"${z?` style="width:${z}px;height:${z}px"`:''}>`;
const row=(x,on,m='')=>`<div class="r ${on?'on':''}"${m}>${pc(x[7])}<span class="t"><b>${x[1]}</b><small>${x[2]}, ${x[3]}</small></span><span class="v">${lv(x)}<small>${x[6]}</small></span></div>`;
const rowP=x=>`<div class="r">${pc(x[7])}<span class="t"><b>${x[1]}</b><small>${x[0]=='beetle'?'':x[2].toLowerCase().replace('cucumbers','cukes')}</small></span><span class="v">${lv(x)}</span></div>`;
/* wet-leaf hours, House A, each night; the last is tonight, not read yet */
const NT=[['8',6.5],['9',4],['10',1],['11',2],['12',2],['13',5.5],['14',2],['15',2.5],['16',0],['17',9.5],['18',8],['19',8],['20',5],['21',12]];
const nights=(W,H,{n=13,fs=15,ph}={})=>{const N=NT.slice(-n),r=n<10?0:0,x0=0,top=fs+9,bot=H-fs-10,rw=(W-x0-r)/N.length,w=Math.min(46,rw*.7),y=v=>bot-v/12.6*(bot-top),Y8=y(8);
 return`<svg class="ch" viewBox="0 0 ${W} ${H}" style="height:${H}px"><path d="M0 ${bot+.5}H${W}" stroke="#b9c6be"/>${N.map(([d,v],i)=>{const x=x0+rw*(i+.5),t=i==N.length-1,c=v>=8?'#c8400c':v>=5?'#dd9a33':'#a9bbb1',h=Math.max(2,bot-y(v));return`${t?`<rect x="${x-w/2+1}" y="${y(v)}" width="${w-2}" height="${h}" rx="6" fill="#fbe3d8" stroke="#c8400c" stroke-width="2" stroke-dasharray="5 4"/>`:`<rect x="${x-w/2}" y="${bot-h}" width="${w}" height="${h}" rx="${Math.min(6,h/2)}" fill="${c}"/>`}<text class="b" x="${x}" y="${bot-h-6}" text-anchor="middle" style="font-size:${fs}px">${v}</text><text x="${Math.min(x,W-26)}" y="${H-3}" text-anchor="middle" style="font-size:${Math.max(13,fs-1)}px${t?';font-weight:660;fill:#13241c':''}">${t?'Tonight':(i==0&&!ph?'Aug ':'')+d}</text>`}).join('')}<path d="M0 ${Y8}H${W-rw}" stroke="#13241c" stroke-width="1.500"/><text class="b" x="0" y="${Y8-6}" style="font-size:${fs-1}px">8 hours is High</text></svg>`};
/* sprays: name, for, REI hours, PHI days (null: none found for food crops) */
const SP=[['OSO','Leaf mold, gray mold, powdery mildew',4,0],['Cease','Gray mold, powdery mildew, speck, spot',4,0],['MilStop','Powdery mildew, gray mold, Septoria',4,0],['AgriPhage Tomato','Speck, spot',4,0],['Kocide 3000','Speck, spot',48,0],['BotaniGard 22WP','Thrips, aphids, whitefly',4,0],['Radiant','Thrips, caterpillars',4,1],['Conserve','Thrips, on flowers',4,null],['PyGanic 5.0','Most insects, on contact',12,0],['Endeavor','Aphids, whitefly, on flowers',12,null],['DiPel','Caterpillars',4,0]];
const S_=n=>SP.find(s=>s[0]==n),dy=d=>d==null?'none found':`${d} day${d==1?'':'s'}`;
const rei=n=>{const s=S_(n);return`<div class="rei"><div class="${s[2]>4?'hot2':''}"><small>Keep out, REI</small><b>${s[2]} hours</b></div><div class="${s[3]!==0?'hot2':''}"><small>Before harvest, PHI</small><b>${dy(s[3])}</b></div></div>`};
const rp=n=>{const s=S_(n);return`<span class="rp"><i class="${s[2]>4?'hot2':''}">REI <b>${s[2]} h</b></i><i class="${s[3]!==0?'hot2':''}">PHI <b>${dy(s[3])}</b></i></span>`};
const look=(p,b,s)=>`<div class="lk"><img src="${p}.webp"><span><b>${b}</b><small>${s}</small></span></div>`;
const LOOKS=[['House A',[['pics/t-mold','Lowest leaves, both sides','Leaf mold, Septoria, powdery mildew'],['pics/t-graystem','Cut stems and old flowers','Gray mold'],['pics/t-speck','Green fruit','Speck and spot']]],['House B',[['pics/p-thrips','Pepper flowers and new leaves','Thrips, aphids']]],['Cuke Tunnel',[['pics/c-dm','Under the older leaves, early','Downy mildew, powdery mildew']]],['Tower Row 2',[['ph/renee','Under the basil leaves','Downy mildew']]]];
const walk=(k,m='')=>`<div class="w wk"${m}><div class="wh"><h4>Monday’s walk</h4><small class="mut">6 looks for 11 of your 13</small></div>${LOOKS.map(([p,a])=>`<p class="pl">${p}</p>${a.map(x=>look(...x)).join('')}`).join('')}<span class="k g fw" style="margin-top:10px">Add all six to the walk</span></div>`;
const sw=(on=1)=>`<span class="sw ${on?'on':''}"></span>`;
const five=`<div class="five">${[['Crop','Standing to December 31'],['Weather','Damp since 11 pm'],['Is it about?','Always'],['Defenses','Fresh cuts let it in'],['What next','Shows in 3 to 5 days']].map(a=>`<div><small>${a[0]}</small><b>${a[1]}</b></div>`).join('')}</div>`;
/* scrolled screens: the part named in data-to stands at the top */
const scroll_=()=>document.querySelectorAll('.scr[data-to]').forEach(s=>{const b=s.querySelector('.bd'),e=b.querySelector(s.dataset.to),end=844-80-b.offsetHeight;b.style.top=Math.max(end,47+8-e.offsetTop)+'px'});
