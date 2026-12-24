const I=(n,x='')=>`<div class="im"><img src="shots/${n}.png">${x}</div>`,N=(n,x,y)=>`<i class="n" style="left:${x}px;top:${y}px">${n}</i>`;
const R=(k,t,s)=>`<div class="ti"><b>${t}</b><span>${s}</span></div><div class="rw">${[k+1,'p'+k+1,k+0,'p'+k+0].map(n=>I(n)).join('')}</div>`;
document.body.innerHTML=`<div class="sheet"><h1>No signal, and a save that failed</h1><p class="lead">Scout says it in her one line. Silenced, the planner still shows it, without her.</p>
<h2 style="margin-top:36px">Before, and now</h2><div class="two"><div><h3>Before</h3><div class="pr">${I('before-lap')}<img src="shots/before-ph.png" width="230"></div></div><div><h3>Now</h3><div class="pr">${I('lap-list')}<img src="shots/ph1.png" width="230"></div></div></div>
<h2>For hours, at the size of your laptop and phone <small>Laptop and first phone: Scout speaking. Second phone: silenced</small></h2>
<div class="big"><div>${I('lap')}${N(1,1457,2)}${N(2,1240,232)}${N(3,1551,716)}</div><div><img class="ph" src="shots/ph1.png">${N(4,0,186)}${N(5,2,716)}</div><div><img class="ph" src="shots/ph0.png"></div></div>
<div class="nt">${['<b>One small mark</b> in Scout’s place. No offers, no voice.','<b>Old readings go gray,</b> with their time.','<b>Not sent</b> says so, and can be taken back.','<b>The same place on the phone.</b> It never moves.','<b>The last row stays clear.</b> Nothing lies over the list.'].map((t,i)=>`<p><i class="n">${i+1}</i><span>${t}</span></p>`).join('')}</div>
<div class="hd"><h2>Scout speaking</h2><h2>Scout silenced</h2></div>
${R('drop','The signal drops','Her line shows for 8 seconds, then only the mark. Silenced, only the mark.').replace('<div class="ti"','<div class="ti" style="margin-top:12px"')}
${R('list','Pressed','What waits, and take it back.')}
${R('back','The signal is back','For 8 seconds. It names only what has gone.')}
${R('ask','A house setting older than an hour','The one question. Nothing goes to the house until you press.')}
${R('bad','A save that failed','The only orange line, one key. It stays until it is saved.')}
${R('mid','It fails while Scout is on a job','The failed save goes first. Her job waits in the same line, then goes on by itself.')}
<div class="ask"><b>Your word:</b> keep it, or what to change? Silenced, she says nothing, but no signal and a failed save still show. I would keep it so.</div>
<p class="ex">The jobs and beds are from your plan. The signal, the times, the temperatures, what waits and the 20 lb are examples.</p></div>`;
