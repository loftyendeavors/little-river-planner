// Leaned and lowered, December 26, 2026: "this could be a clearer interface". Which rows are done, and which is next?
// Started from ../../round-6/leaned-and-lowered: the same house, beds, rows, days and hours. Set out as the walk he kept (../../round-6/walk): what he looks at first, then one large answer and one key at the thumb.
// A row not done is white, a row done is the Map's green with a tick, the next one has the green line of the chosen thing. Pressing any other row puts that row in the answer below.
// Dates and hours are examples, seen on June 28, 2027: beds 1 and 2 were last done June 18, beds 3 and 4 June 19. Next is the row that has waited longest, then the lower bed, left before right.
const BED=[1,2,3,4],SIDE=['Left','Right'],WAIT={1:[10,'June 18'],2:[10,'June 18'],3:[9,'June 19'],4:[9,'June 19']};
const DONE={'1Left':'8:10','1Right':'8:35','2Left':'9:05'};
const tk=s=>ico('tick',s,C.g4,2.8);
const cell=(b,s,done,next,big)=>{const t=done[b+s],on=next==b+s;return`<a class="rw1 ${t?'dn':on?'nx':''}"><p><b>${s}</b><i>${t?tk(big?48:30):on?'<em>Next</em>':''}</i></p><span>${t?`Today, ${t}`:`${WAIT[b][0]} days ago`}</span></a>`};
const bed=(b,done,next,big)=>`<div class="bd1">${SIDE.map(s=>cell(b,s,done,next,big)).join('')}</div>`;
const say=(next,key)=>{const b=next[0],s=next.slice(1).toLowerCase();return`<div class="sy1"><span class="mu">Next</span><b class="t48">Bed ${b}, ${s}</b><span class="mu">Last done ${WAIT[b][1]}</span></div>${key}`};
const P=(n,undo)=>{const keys=Object.keys(DONE).slice(0,n),done=Object.fromEntries(keys.map(x=>[x,DONE[x]])),next=n==2?'2Left':'2Right';return phone('',phead('Leaned and lowered','House A',`<p class="ct1"><b>${n} of 8</b> done</p>`,1),`<div class="bds1">${BED.map(b=>`<b>Bed ${b}</b>${bed(b,done,next)}`).join('')}</div>${say(next,`<div class="kr">${undo?k('Undo','w ud1'):''}${k('This row is done','go')}</div>`)}`,{nav:0,time:'9:05'})};
const laptop=()=>lap('Houses & Fields',`<div class="hd">${k('','sq w','l')}<h1 style="margin-left:8px">Leaned and lowered</h1><span class="mu">Production House A</span><span class="g"></span><p class="ct1"><b>3 of 8</b> done</p></div>`,
`<div class="lp1"><div class="hs1">${[4,3,2,1].map(b=>`<div><b>Bed ${b}</b>${bed(b,DONE,'2Right',1)}</div>`).join('')}</div><article class="cd pn1">${say('2Right',k('This row is done','go b'))}</article></div>`,{raw:1});
document.body.innerHTML=`<div style="display:flex;flex-direction:column;gap:40px;padding:40px;color:${C.ink};font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased">${laptop()}${P(2)}${P(3,1)}</div>`;
