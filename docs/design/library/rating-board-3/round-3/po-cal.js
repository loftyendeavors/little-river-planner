// uses cal
/*board*/
const L=(o,j=1)=>`<div class="lp cal9">${bar(o)}${j?jobs():''}</div>`;
const NW=(o,j=1)=>{const t=document.createElement('div');t.innerHTML=L(o,j);const K=t.querySelector('.hd1>.f'),ks=[...K.children],wk=ks[0],td=ks.find(e=>e.textContent=='Today'),ar=ks.slice(-2);wk.innerHTML=`<svg class="ico" viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor"><rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 2.800v4M16 2.800v4"/></svg>`+'Whole week';const g=document.createElement('span');g.className='grp';g.append(ar[0]);if(td)g.append(td);g.append(ar[1]);K.append(g);const b=t.querySelector('.bl');if(b.children.length==1)b.classList.add('one1');return t.innerHTML};
const old=bf=>bf,st4=[['One kind of work',{s:5}],['A free day',{s:2}],['The whole week',{s:null}],['Today, partly done',{s:3,td:3,dn:{0:14,1:3,3:3},part:{0:1,1:2},late:2}]];
document.body.innerHTML=`<div class="sheet"><h1>The calendar bar on the laptop</h1><p class="lead">You kept the idea. This only finishes it. Your real week; what is ticked or late is made up.</p>
${part('Side by side','',`<div class="two"><div><span class="tag">Before</span>${stage(L({s:5},0),'z','--z:.4915')}</div><div><span class="tag a">After</span>${stage(NW({s:5},0),'z','--z:.4915')}</div></div>`)}
${part('After, at the size you would see','',stage(NW({s:0})))}
${part('Other days','',`<div class="two" style="row-gap:20px">${st4.map(x=>`<div>${stage(NW(x[1],0),'z','--z:.4915')}<p class="cap" style="margin-top:8px">${x[0]}</p></div>`).join('')}</div>`)}
${notes(['<b>“Whole week” with a small calendar</b> can no longer be read as “Today”.','<b>Today sits between its two arrows,</b> as one key for moving.','<b>One kind of work takes only the room it needs.</b> No long empty white row.','<b>One gap of 10 everywhere,</b> and one corner. The page is as wide as Forecast and Timeline.'])}
${ask('<b>Your word:</b> keep it?')}</div>`;
{const s=document.querySelectorAll('.stage')[2],k=s.querySelector('.hd1>.f');k.children[0].dataset.m=1;k.children[0].dataset.mp='-136,4';k.querySelector('.grp').dataset.m=2;k.querySelector('.grp').dataset.mp='0,-4';const d=s.querySelector('.dd').children[6];d.dataset.m=4;d.dataset.mp='0,74';const o=document.querySelectorAll('.stage')[1].querySelector('.bk');o.dataset.m=3;o.dataset.mp='18,14'}
