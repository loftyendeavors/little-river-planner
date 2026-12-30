/* Presses what can be pressed and says what came of it.  node try.cjs <address of the repository's root> */
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch(),bad=[],ok=(n,x,d)=>{console.log(x?'ok  ':'FAIL',n,x?'':d??'');if(!x)bad.push(n)};
 for(const [w,h] of [[1707,842],[1280,760],[393,852],[360,740]]){const p=await b.newPage({viewport:{width:w,height:h}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
  const small=w<760,T=s=>p.locator(s).innerText();
  await p.goto(process.argv[2]+'/docs/design/forecast-look-back/round-1/look-back.html');await p.evaluate(()=>document.fonts.ready);
  if(small)await p.click('[data-crop=v_deltastar]');
  const d=()=>p.locator('.said-in').getAttribute('d'),pick=()=>p.locator('.hills g path[fill]').first().getAttribute('d'),a=await d(),hill=await pick();
  await p.click('[data-lead="2"]');ok(w+' the line moves to two weeks before',await d()!==a);ok(w+' what was picked stays where it is',await pick()===hill);
  await p.focus('.slide');const was=await p.locator('.np-land-pin').innerText();await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowLeft');ok(w+' the arrow keys go week by week and keep the keyboard',await p.locator('.np-land-pin').innerText()!==was&&await p.evaluate(()=>document.activeElement.className)==='slide');
  const box=await p.locator('.np-land-view').boundingBox();await p.mouse.click(box.x+box.width*.3,box.y+box.height*.8);const pin=await p.locator('.np-land-pin').innerText(),day=await p.locator('.np-land-pin span').innerText();
  const said=await p.locator('.slide').getAttribute('aria-valuetext');ok(w+' a press on the hills opens that week',said.includes(day),said+' | '+pin);
  await p.click('[data-do=yes]');ok(w+' the promise is kept and named',/Promised two weeks ahead/.test(await T('.keys2')));
  await p.click('[data-do=undo]');ok(w+' Undo brings the question back',await p.locator('[data-do=yes]').count()===1);
  for(let i=0;i<5;i++){await p.click('[data-do=yes]');if(i<4)await p.click('[data-do=next]')}ok(w+' all five are settled',await p.locator('[data-do=next]').count()===0);
  if(small){await p.click('.keys2 [data-do=back]');ok(w+' back to the list, each with its answer',await p.locator('.crop svg').count()===5)}
  for(const id of ['v_prospera_renee','v_sunpeach','dahlias','beets','little_gem_lettuce'])for(const k of [7,4,1]){await p.goto(`${process.argv[2]}/docs/design/forecast-look-back/round-1/look-back.html?crop=${id}&lead=${k}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(80);
   const over=await p.evaluate(()=>[...document.querySelectorAll('button,h2,p,.lab *,.cells *,.np-land-pin,[role=rowheader]')].filter(e=>e.offsetWidth&&(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'||e.getBoundingClientRect().right>innerWidth)).map(e=>e.className+':'+e.textContent.slice(0,30)));
   const out=await p.locator('.np-land-pin[data-out]').count();if(over.length||out)ok(`${w} ${id} ${k} nothing cut`,false,JSON.stringify(over)+' pins left out '+out)}
  ok(w+' no errors',!errs.length,errs.join());await p.close()}
 console.log(bad.length?bad.length+' failed':'all passed');await b.close()})();
