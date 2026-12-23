const nf=n=>Math.floor(n).toLocaleString('en-US'),ic=d=>`<svg class=i viewBox="0 0 24 24"><path d="${d}"/></svg>`,X=ic('m6 6 12 12M18 6 6 18'),SR=ic('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.500 15.500 20 20'),TK=`<svg width=24 height=24 viewBox="0 0 24 24"><circle cx=12 cy=12 r=11 fill="#2b7a4b"/><path d="m7 12.400 3.400 3.400L17 9" fill=none stroke=#fff stroke-width=2.400 stroke-linecap=round stroke-linejoin=round /></svg>`;
// a seed packet, seen from the front, with how much is left in it
const pk=(f,h=44,on)=>{const y=17+(77-17)*(1-f),w=h*.76;return`<svg width="${w}" height="${h}" viewBox="0 0 64 84"><path d="M5 16 11 4h42l6 12v58a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6Z" fill="#fffdf7" stroke="${on?'#fff':'#6f8478'}" stroke-width="3" stroke-linejoin="round"/>${f?`<path d="M8 ${y+3}h48V74a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4Z" fill="${on?'#7fb893':'#6ea583'}"/>`:''}<path d="M5 16h54" stroke="${on?'#fff':'#6f8478'}" stroke-width="3"/></svg>`};
const LV=[1,.75,.5,.25,0];
const lev=(size,on,u='',h=40,skip)=>`<div class=v ${skip?'style="grid-template-columns:repeat(4,1fr)"':''}>${LV.map((f,i)=>i==0&&skip?'':`<span class="${i===on?'on':''}">${pk(f,h,i===on)}${f?nf(size*f)+u:'None'}</span>`).join('')}</div>`;
const im=i=>`<img src="photos/p${String(i).padStart(3,'0')}.webp">`;
const years=(on=-1)=>`<div class="v y">${['2027','2026','2025','Older','Can’t tell'].map((x,i)=>`<span class="${i==on?'on':''}">${x}</span>`).join('')}</div>`;
// a counted row: folded, with the packet as he left it
const done=(p,n,s,f,q)=>`<div class="r d"><div class=t>${im(p)}<div class=n><b>${n}</b><span>${s}</span></div><div class=q><b>${q}</b>${pk(f,34)}</div></div></div>`;
const row=(p,n,s,body,bx='Seeds',f)=>`<div class=r><div class=t>${im(p)}<div class=n><b>${n}</b><span>${s}</span></div>${bx===null?'':`<span class="bx ${f?'f':''}">${bx}</span>`}</div>${body}</div>`;
const crop=(n,s='')=>`<div class=cr>${n}<span>${s}</span></div>`,w=h=>`<div class=w>${h}</div>`;
const head=(t,s,e='')=>`<div class=h><div class=x>${X}</div><div><b>${t}</b><span>${s}</span></div>${e}</div>`;
const top_=(n,on=0)=>head('Count seed',`${n} of 159 counted`)+`<div class=pg><i style="width:${n/1.59}%"></i></div><div class=ch>${['All 159','To sow 101','Nothing entered 38','No year 65'].map((x,i)=>`<span class="${i==on?'on':''}">${x}</span>`).join('')}</div>`;
const foot=`<div class=ft><div class=fi>${SR}Find a packet</div><div class="k d">Add one</div></div>`;
const ph=(i,c,s,h)=>`<div><p class=cap><i>${i}</i>${c}</p><p class=sub>${s}</p><div class=p>${h}</div></div>`;
