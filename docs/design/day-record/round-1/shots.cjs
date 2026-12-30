/* Takes the stills.  node shots.cjs <address of the repository's root> <folder> [photos.js] [name ...] */
const {chromium}=require('playwright'),[,,at,to,photos,...only]=process.argv,page='docs/design/day-record/round-1/';
const SHOTS={'a-today':['record.html'],'a-done':['record.html?done'],'a-open':['record.html?done&open=1'],'a-job':['record.html?done&open=9'],'a-monday':['record.html?day=2027-06-21'],'a-empty':['record.html?day=2027-06-23'],
 'p-today':['record.html',1],'p-done':['record.html?done',1],'p-open':['record.html?done&open=1',1],'p-monday':['record.html?day=2027-06-21',1],'n-1280':['record.html?done',0,1280,760],'n-wide':['record.html?done',0,2560,1200],'n-320':['record.html?done',1,320,640],'b-list':['rough.html?form=list'],'c-farm':['rough.html?form=farm']};
(async()=>{const b=await chromium.launch();await Promise.all(Object.entries(SHOTS).filter(([n])=>!only.length||only.includes(n)).map(async([name,[url,small,w,h]])=>{
 const c=await b.newContext(small?{viewport:{width:w||402,height:h||874},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:w||1707,height:h||842},deviceScaleFactor:name[0]==='n'?1:2}),p=await c.newPage();
 if(photos&&photos!=='-')await p.addInitScript({path:photos});p.on('pageerror',e=>console.log(name,'ERROR',e.message));
 await p.goto(`${at}/${page}${url}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);
 console.log(name,JSON.stringify(await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,cut:[...document.querySelectorAll('.np-rec *')].filter(e=>!e.children.length&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow==='hidden').map(e=>e.textContent)}))));
 await p.screenshot({path:`${to}/${name}.png`,fullPage:!!small&&!/open/.test(url)});await c.close()}));await b.close()})();
