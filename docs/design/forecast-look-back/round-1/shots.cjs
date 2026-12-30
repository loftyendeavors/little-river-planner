/* Takes the stills.  node shots.cjs <address of the repository's root> <folder> [name ...] */
const {chromium,devices}=require('playwright');
const [,,at,to,...only]=process.argv,page='docs/design/forecast-look-back/round-1/';
const SHOTS={'a-seven':['look-back.html'],'a-two':['look-back.html?lead=2'],'a-yield':['look-back.html?crop=beets'],'a-over':['look-back.html?crop=dahlias'],'a-good':['look-back.html?crop=v_cornito_rosso'],'a-early':['look-back.html?early'],'b-bars':['rough.html?form=bars'],'c-week':['rough.html?form=week'],
 'p-list':['look-back.html',1],'p-crop':['look-back.html?crop=v_deltastar',1],'p-two':['look-back.html?crop=v_deltastar&lead=2',1],'p-yield':['look-back.html?crop=beets',1],'n-1280':['look-back.html',0,1280,760],'n-wide':['look-back.html',0,2560,1200]};
(async()=>{const b=await chromium.launch();
 for(const [name,[url,small,w=1707,h=842]] of Object.entries(SHOTS)){if(only.length&&!only.includes(name))continue;
  const c=await b.newContext(small?{...devices['iPhone 15'],viewport:{width:393,height:852}}:{viewport:{width:w,height:h},deviceScaleFactor:name[0]==='n'?1:2}),p=await c.newPage();
  p.on('pageerror',e=>console.log(name,'ERROR',e.message));p.on('console',m=>m.type()==='error'&&console.log(name,m.text()));
  await p.goto(`${at}/${page}${url}`);await p.evaluate(()=>document.fonts.ready);await p.waitForLoadState('networkidle');
  const d=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,tall:document.documentElement.scrollHeight-innerHeight}));console.log(name,JSON.stringify(d));
  await p.screenshot({path:`${to}/${name}.png`,fullPage:!!small});await c.close()}
 await b.close()})();
