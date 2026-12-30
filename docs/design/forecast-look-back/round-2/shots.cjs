/* Takes the stills.  node shots.cjs <address of the repository's root> <folder> [name ...] */
const {chromium}=require('playwright'),[,,at,to,...only]=process.argv;
const SHOTS={'a-seven':[''],'a-two':['?lead=2'],'a-yield':['?crop=beets'],'a-over':['?crop=dahlias'],'a-good':['?crop=v_cornito_rosso'],'p-list':['',1],'p-crop':['?crop=v_deltastar',1],'p-two':['?crop=v_deltastar&lead=2',1],'p-yield':['?crop=beets',1],'n-1280':['',0,1280,760],'n-wide':['',0,2560,1200]};
(async()=>{const b=await chromium.launch();
 await Promise.all(Object.entries(SHOTS).filter(([n])=>!only.length||only.includes(n)).map(async([name,[ask,small,w=1707,h=842]])=>{
  const c=await b.newContext(small?{viewport:{width:393,height:852},deviceScaleFactor:3,hasTouch:true,isMobile:true}:{viewport:{width:w,height:h},deviceScaleFactor:name[0]==='n'?1:2}),p=await c.newPage();
  p.on('pageerror',e=>console.log(name,'ERROR',e.message));
  await p.goto(`${at}/docs/design/forecast-look-back/round-2/bars.html${ask}`);await p.evaluate(()=>document.fonts.ready);await p.waitForLoadState('networkidle');await p.waitForTimeout(350);
  const d=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);console.log(name,'wider by',d[0],'taller by',d[1]);
  await p.screenshot({path:`${to}/${name}.png`,fullPage:!!small});await c.close()}));
 await b.close()})();
