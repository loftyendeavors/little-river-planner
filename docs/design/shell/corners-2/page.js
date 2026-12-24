// Today without signal, on the laptop and the phone. sp: Scout speaking (1) or silenced (0). Thursday, July 8, 8:40 am.
const OFFI='<svg class="o" viewBox="0 0 24 24"><path d="M4 4l16 16M8.500 15.800a5 5 0 0 1 7 0M5.200 12.400a9.700 9.700 0 0 1 4.300-2.500M13.500 9.600a9.700 9.700 0 0 1 5.300 2.800M2 9a14.500 14.500 0 0 1 4.600-2.900M10.600 4.900A14.500 14.500 0 0 1 22 9M12 19.300h.01"/></svg>';
const HD=`<span class="hd">${CR}</span>`,dn=ico('d',16,C.mut,2.2),up=ico('u',16,C.mut,2.2);
// her line. Silenced it is the planner's own: no head, no Silence key
const ln=(sp,t,s,keys,o={})=>`<div class="sl w ${sp?'':'nh'} ${o.c||''}"><div class="s1">${sp?head():''}<p>${t}${s?`<small>${s}</small>`:''}</p></div>${keys||(sp&&!o.one)?`<div class="s2">${sp&&!o.one?ky('Silence','q'):''}${keys||''}</div>`:''}${o.wait?`<div class="wt"><i></i><span>${o.wait}</span><em>${o.we||''}</em></div>`:''}</div>`;
const BACKT='Signal’s back. Saturday’s water and the photo are sent.';
const E={
 drop:(sp,d)=>ln(sp,'No signal. Keep working.',`It’s kept on this ${d}.`,'',{c:'inl'}),
 back:sp=>ln(sp,'Signal’s back, 2 sent','Saturday’s water and the photo','',{c:'inl'}),
 ask:(sp,p)=>ln(sp,'Still want House A’s vents at 78°?',p?'Set at 8:05. It’s 81° in there now.':'You set it at 8:05 am. It’s 81° in there now.',ky('Leave it')+ky('Send 78°','g')),
 bad:sp=>ln(sp,'20 lb of cucumbers isn’t saved','Everything before it is saved.',ky('Save it','g'),{c:'bad',one:1}),
 mid:(sp,p)=>ln(sp,'20 lb of cucumbers isn’t saved','Everything before it is saved.',ky('Save it','g'),{c:'bad',one:1,wait:p?'Friday’s cucumbers wait':'Moving cucumbers to Friday waits for this',we:'step 3 of 4'})};
const WL=[['house','House A, vents at 78°','Not sent. Set 8:05 am',1],['drop','Front Field South, 60 min','Not sent. For Saturday',1],['cam','Photo of thrips, House A','Not sent',0]];
IC.cam='<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4Z"/><circle cx="12" cy="13" r="3.500"/>';
const wl=p=>WL.map(x=>`<div class="wi"><span class="ig">${ico(x[0],24,C.g4)}</span><p><b>${p&&x[0]=='drop'?'Water, 60 min':p?x[1].replace('thrips, House A','thrips'):x[1]}</b><small>${p&&x[0]=='drop'?'Saturday. Not sent':x[2]}</small></p>${x[3]?ky('Take back'):''}</div>`).join('');
const kept=d=>`<div class="kp">${tkc(22)}12 changes are kept on this ${d}</div>`;
const list=(sp,p)=>p?`<div class="lk"><div class="hh2">${sp?head(32):''}3 waiting for signal${ky('Close')}</div>${wl(1)}${kept('phone')}</div>`:`<div class="pp"><div class="hh2">${sp?head(36):''}3 waiting for signal${ky('Close')}</div>${wl()}${kept('laptop')}</div>`;
// the right end of the bar: what stands there for hours
const barEnd=(sp,st)=>{const now={off:`No signal <em>3 waiting</em>`,back:`Signal’s back <em>2 sent</em>`,drop:'No signal',ask:'1 waiting',bad:''}[st];
 const slt=`<span class="ac sc0 slt">${HD}Scout, silent</span>`,sc=`<span class="ac sc0">${HD.replace('class="hd"','style="background:none;width:26px"')}Scout<span>${ico('mic',18,G)}</span></span>`;
 if(st=='off'||st=='drop')return sp?`<span class="ac nsb">${HD}${now}${dn}</span>`:`<span class="ac nsb">${OFFI}${now}${st=='off'?dn:''}</span>${slt}`;
 if(st=='back')return sp?`<span class="ac">${`<span class="sv0">${ico('tick',12,'#fff',3.4)}</span>`}Saved${dn}</span>${sc}`:`<span class="ac nsb"><span class="sv0">${ico('tick',12,'#fff',3.4)}</span>${now}</span>${slt}`;
 return st=='bad'?(sp?sc:slt):`<span class="ac nsb">${now}${dn}</span>${sp?sc:slt}`};
const L9=(sp,o={})=>{let h=lap4(842,{sl:()=>o.line||''});h=h.replace(/<span class="ac"><span class="sv0">.*?(?=<\/div><div class="hd1">)/s,barEnd(sp,o.st||'off'));
 if(!o.on)h=h.replace('outside 66°, 72° today','read at 7:50 am').replace('inside now','at 7:50 am').replace('class="wd T " data-id="house"','class="wd T old" data-id="house"').replace(/<b>Saturday, 60 min more<\/b>.*?<\/footer>/s,`<b>Saturday, 60 min more</b><small>Not sent yet</small></p>${ky('Take back')}</footer>`);
 return h.replace(/<\/div>$/,(o.pop?list(sp):'')+'</div>')};
const strip=(sp,n=3)=>`<div class="pst">${sp?head(32):OFFI}<span>No signal ${n?`<em>${n} waiting</em>`:''}</span>${n?dn:''}</div>`;
const P9=(sp,o={})=>{const ls=PLISTS.J().replace('385 seeds, 250 on hand','385 seeds');const crs=o.slot&&sp?'':`<span class="crest ${sp?'':'pale'}" style="width:48px;height:48px"><span style="width:32px;height:32px;display:block">${CR}</span></span>`;
 return PH('Today',`${ph3('Thursday '+ico('d',18),'Jul 8, <em>2 late</em>','<span class="pk">Week</span>'+arr,0).replace(/<\/div>$/,crs+'</div>')}${dts(DAYS1.J.ph,3,5,{td:3})}<div class="pl9">${o.slot||''}</div><div class="clp"><div class="ls3">${ls}</div></div>`).replace('7:05',o.t||'8:40')};
const fix=(end)=>document.querySelectorAll('.fr3').forEach(f=>{const a=f.querySelector('.pl9'),c=f.querySelector('.clp'),l=c.firstElementChild,z=a.offsetTop+a.offsetHeight+(a.offsetHeight?8:0);c.style.top=z+'px';if(end)l.style.transform=`translateY(${Math.min(0,c.clientHeight-l.scrollHeight-4)}px)`});
Object.assign(window,{L9,P9,E,strip,list,fix});
