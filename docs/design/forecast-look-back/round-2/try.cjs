/* Presses what can be pressed and says what came of it.  node try.cjs <address of the repository's root> */
const {chromium}=require('playwright'),at=process.argv[2]+'/docs/design/forecast-look-back/round-2/bars.html';
(async()=>{const b=await chromium.launch(),bad=[];
 await Promise.all([[1707,842],[1280,760],[393,852],[360,740]].map(async([w,h])=>{
  const ok=(n,x,d)=>{console.log(x?'ok  ':'FAIL',w,n,x?'':d??'');if(!x)bad.push(n)},p=await b.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'}),errs=[],small=w<760;p.on('pageerror',e=>errs.push(e.message));
  const open=async q=>{await p.goto(at+q);await p.evaluate(()=>document.fonts.ready)},highs=s=>p.evaluate(s=>[...document.querySelectorAll(s)].map(e=>Math.round(e.getBoundingClientRect().height)),s),pin=()=>p.locator('.pin').innerText();
  await open('');if(small)await p.click('[data-crop=v_deltastar]');
  const said=await highs('.said'),came=await highs('.came');await p.click('[data-lead="2"]');
  ok('the forecast moves to two weeks before',String(await highs('.said'))!==String(said));ok('what was picked stays',String(await highs('.came'))===String(came));
  await p.focus('.slide');const was=await pin();await p.keyboard.press('ArrowLeft');ok('the arrow keys go week by week',await pin()!==was);
  const r=await p.locator('[data-week="4"]').boundingBox();await p.mouse.click(r.x+r.width/2,r.y+90);ok('a press opens the bar under the finger',/^Jun 21/.test(await pin()),await pin());
  await p.click('[data-do=yes]');ok('the promise is kept and named',/Promised two weeks ahead/.test(await p.locator('.keys2').innerText()));await p.click('[data-do=undo]');ok('Undo brings the question back',await p.locator('[data-do=yes]').count()===1);
  for(let i=0;i<5;i++){await p.click('[data-do=yes]');if(i<4)await p.click('[data-do=next]')}ok('all five are settled',await p.locator('[data-do=next]').count()===0);
  if(small){await p.click('.keys2 [data-do=back]');ok('back to the list, each with its answer',await p.locator('.crop svg').count()===5)}
  for(const id of ['v_deltastar','v_prospera_renee','v_sunpeach','dahlias','beets','little_gem_lettuce'])for(const k of [7,4,1]){await open(`?crop=${id}&lead=${k}`);
   const cut=await p.evaluate(()=>{const f=document.querySelector('.pin').getBoundingClientRect(),tops=[...document.querySelectorAll('.said,.came')].filter(e=>{const q=e.getBoundingClientRect();return q.height>3&&q.right>f.left&&q.left<f.right&&q.top<f.bottom}).length;
    return [...[...document.querySelectorAll('button,h2,p,.plot em,.scale span,.sums li,.month>b')].filter(e=>e.offsetWidth&&(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'||e.getBoundingClientRect().right>innerWidth||e.getBoundingClientRect().left<0)).map(e=>e.className+':'+e.textContent.slice(0,30)),...(tops?[tops+' bars under the pressed week’s figures']:[])]});
   if(cut.length)ok(`${id} ${k} nothing cut or covered`,false,cut.join())}
  ok('no errors',!errs.length,errs.join());await p.close()}));
 console.log(bad.length?bad.length+' failed':'all passed');await b.close()})();
