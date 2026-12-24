//use ../round-4/mark.js
// Scout's tour on the shared parts. The marker is round 4's own mark.js, unchanged. The pages under it are read from the newest round that draws them, so they can't drift.
const get=f=>{const x=new XMLHttpRequest();x.open('GET',f,false);x.send();return x.responseText};
// a page of another round, whole: its figures, its functions, its placing. out: what to hand back
const from=(dir,file,cls,out)=>{const src=get(dir+file+'.js'),use=[...src.matchAll(/^\/\/use (\S+)/gm)].map(m=>get(dir+m[1])).join('\n');document.head.insertAdjacentHTML('beforeend',`<style>@scope (.${cls}){${get(dir+file+'.css')}}</style>`);return eval(`(()=>{const board=()=>{},console={log(){}};${use}\n${src.replace(/(['"`(])pics\//g,'$1'+dir+'pics/')}\nreturn ${out}})()`)};
const TD=from('../../today-widgets/round-5/','today','td','{day,p1,p2}'),HV=from('../../chef-and-orders/round-5-harvest/','harvest','hv','{lap:main}');
// her line. o: p on the phone, q silenced
const keys=q=>[q?'Speak':'Silence','Stop','Next'].map(t=>k(t)).join('');
const line=(t,o={})=>o.p?`<div class="tl p"><div class="f f12"><span class="${o.q?'hush':''}">${crest(44)}</span><p class="t20">${t}</p></div><div class="kr">${keys(o.q)}</div></div>`:`<div class="tl ${o.free?'free':''}"><span class="${o.q?'hush':''}">${crest(44)}</span><p class="t20">${t}</p>${keys(o.q)}</div>`;
const w=(a,b)=>`${a} <span class="nx0">${b}</span>`;
const copy=h=>h.replace('<a class="sc">','<span class="fd pc">Practice copy</span><a class="sc">').replace(/<div class="sco">[\s\S]*?<\/div>/,'');
const page=(id,h,c='td')=>`<div id="${id}" class="${c}">${h}</div>`,L=(id,ln='')=>page(id,copy(TD.day()).replace(/<\/div>$/,(ln?'<div class="tv"></div>':'')+ln+'</div>'));
const PH1=(id,ln)=>page(id,copy(TD.p1()).replace('8 jobs, <b class="ho">2 late</b>','Practice copy').replace(/<div style="height:80px;flex:none"><\/div>/,m=>`<div class="tv"></div>${ln}${m}`));
const PH2=(id,ln)=>page(id,copy(TD.p2()).replace('4 more to decide','Practice copy').replace(/<div style="height:80px;flex:none"><\/div>/,m=>`<div class="tv"></div>${ln}${m}`));
const cut=(id,x,y,h)=>`<div class="ct"><div style="left:${-x}px;top:${-y}px">${h}</div></div>`;
const five=s=>`<div class="five ${s}">${cut('',0,276,L('ring'+s))+cut('',1262,192,L('panel'+s))+cut('',20,420,page('row'+s,HV.lap,'hv'))+cut('',995,14,L('key'+s))+`<div class="ct pho"><img src="../round-4/shots/${s?'blind':'soft'}-photo.png"></div>`}</div>`;
const TICK='Tick a job when it’s done.',CANT=w('Can’t get to one today? Press it,','then Tomorrow.'),HOUSE='Press a house for its air, water and crop.';
const say=a=>`<div class="nts say">${a.map(x=>`<p><span>${x}</span></p>`).join('')}</div>`;
board('Scout’s tour: showing you which one she means','The thing she names lifts off the page. No box, no green line, nothing hidden.',
sec('',across(L('lead',line(HOUSE)),PH1('phring',line(TICK,{p:1})))+say(['<b>It lifts</b> on a soft shadow. The page keeps its color.','<b>Dark words are said,</b> pale ones are coming.','<b>Three keys.</b> None is green: the lit thing is what to press.','<b>Practice copy</b> stands beside Scout in the bar.'])),
sec('On the hard places',`<div class="five hd5">${['One round key','A whole panel','One row of twelve','A white key on sage','A photo'].map(t=>`<b class="t20">${t}</b>`).join('')}</div>${five('')}<p class="bl0"><b class="t20">To a red-green color-blind eye</b> It is light and shade, so nothing is lost.</p>${five('b')}`,'true size'),
sec('From one thing to the next',`<div class="fl"><div><div class="ct w"><div style="left:0;top:0">${L('fly',line(w('Wrong one? Undo','puts it back.')))}</div></div><div class="rl" id="rl"></div></div><div class="tm">${[['First 0.3 s','It leaves','The last thing settles back.'],['0.6 to 0.95 s','All of it','A small soft light crosses, slow to start and slow to stop. Longer for farther.'],['Last 0.4 s','It arrives','The next thing lifts, as she says its name.'],['As long as it takes','She waits','It stays lifted and still. After 10 seconds, one slow breath.'],['0.15 s','Movement off','No crossing. The next thing just lifts.']].map(x=>`<div><b class="t20">${x[0]}</b><p><b class="t20">${x[1]}</b>${x[2]}</p></div>`).join('')}</div></div>`,'one crossing in one picture. The film shows it moving'),
sec('Her line',`<div class="lns2"><div>${line(TICK,{free:1})}<p><b class="t20">She talks.</b> Next does it for you and goes on.</p></div><div>${line(TICK,{free:1,q:1})}<p><b class="t20">Silenced, one press.</b> The voice stops mid-word. The words and the light go on.</p></div></div>`),
sec('',across(cap('One row',PH1('phrow',line(CANT,{p:1}))),cap('A panel, Scout silenced',PH2('phpan',line(HOUSE,{p:1,q:1}))),`<div class="rt">${cap('One row, on the laptop',`<div class="sc6">${L('lrow',line(CANT))}</div>`)}${cap('Where the others went',`<div class="sy">${[['Pause','She always waits for you.'],['Your turn','Just press the page.'],['Back','Press her head, or say “Back”.'],['Slower','Say “Slower”.']].map(x=>`<p><b class="t20">${x[0]}</b>${x[1]}</p>`).join('')}</div>`)}</div>`)),
sec('The page you kept',`<div class="f" style="gap:32px;align-items:flex-start"><img src="pics/kept-laptop.webp" style="width:854px;border-radius:12px"><img src="pics/kept-phone.webp" style="width:198px"></div>`),
`<p class="eg">The jobs and beds are from your plan. The temperatures, water, what is picked and the orders are examples. The film has no sound yet.</p>`);
// red-green color-blind, Viénot 1999, in linear light, as round 4's shots.py works it out
document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0" style="position:absolute"><filter id="dv" color-interpolation-filters="linearRGB"><feColorMatrix values=".29275 .70725 0 0 0 .29275 .70725 0 0 0 -.02234 .02234 1 0 0 0 0 0 1 0"/></filter></svg>');
// ---- the marker, laid on the pages once the letters are in ----
Promise.all(['400 15px IS','600 15px IS'].map(f=>document.fonts.load(f))).then(()=>{
const q=(id,s)=>[...document.querySelectorAll(`#${id} ${s}`)],host=id=>q(id,':is(.lap,.ph)')[0],has=(a,t)=>a.find(e=>e.textContent.includes(t));
const lift=(id,el,pad,r,fx)=>{const h=host(id),b=boxOf(h,el,pad,r);if(fx)fx(b);lay(h,SOFT(b));return b},inrow=b=>{b.x-=12;b.w+=24};
['','b'].forEach(s=>{lift('ring'+s,q('ring'+s,'.jobs .rg')[1],9,99);lift('panel'+s,has(q('panel'+s,'.cd'),'cucumbers behind'),0,18);lift('row'+s,has(q('row'+s,'.lr'),'Parsley'),0,14,b=>{b.x-=52;b.w+=56});lift('key'+s,has(q('key'+s,'.hd .k'),'Record harvest'),0)});
// the page moved up so that all of the panel stands clear of her line, as in the film
{const h=host('lead');h.classList.add('up');lift('lead',has(q('lead','.cd'),'House B will'),0,18)}
lift('lrow',q('lrow','.jobs .rw')[1],0,14,inrow);lift('phring',q('phring','.rw .rg')[1],9,99);lift('phrow',q('phrow','.rw')[3],0,14,b=>{b.x-=8;b.w+=16});lift('phpan',q('phpan','.cd')[0],0,18);
{const h=host('fly'),a=boxOf(h,q('fly','.jobs .rg')[1],9,99),u=boxOf(h,has(q('fly','.bar a'),'Undo'),2,13),D=flight(a,u),mid=b=>[b.x+b.w/2,b.y+b.h/2],[ax,ay]=mid(a),[ux,uy]=mid(u);let s=SOFT(a,.6)+SOFT(u);const o=[[ax,'leaves']];for(const f of[.22,.34,.44,.56]){const p=spring(f,6.5),x=ax+(ux-ax)*p,y=ay+(uy-ay)*p;s+=SOFT({x:x-30,y:y-30,w:60,h:60,r:30},1,0,.8);o.push([x,(f*D).toFixed(1)+' s'])}o.push([ux,`lifts, ${D.toFixed(1)} s`]);lay(h,s);document.getElementById('rl').innerHTML=o.map(([x,t])=>`<i style="left:${x/17.07}%"></i><span style="left:${x/17.07}%">${t}</span>`).join('')}
});
