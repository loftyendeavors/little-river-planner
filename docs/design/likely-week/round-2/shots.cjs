// takes the stills of a round: node polish.cjs <scale> <port> <prefix>
const {chromium}=require('playwright');
(async()=>{const [scale,port,pre]=[+process.argv[2]||1,process.argv[3]||8812,process.argv[4]||'p'];
const b=await chromium.launch();
for(const [w,h,n] of [[390,844,'p'],[1280,860,'l']]){
 const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:scale,hasTouch:w<700,isMobile:w<700,reducedMotion:'reduce'});
 const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',n,e.message));
 const shot=async k=>{await p.waitForTimeout(200);await p.screenshot({path:`${pre}-${n}-${k}.png`})};
 const hide=()=>p.addStyleTag({content:'.coach,.planFeedback{display:none!important}'});
 const url=`http://127.0.0.1:${port}/r/${'A'.repeat(43)}?form=1`;
 await p.clock.setFixedTime(new Date('2027-07-06T09:00:00-04:00'));
 await p.goto(url);await p.waitForSelector('.wish');await hide();
 for(const t of ['Bush beans','Cucumbers','Tomatoes','Peppers'])await p.click(`.wish:has(b:text-is("${t}")) .wishPick, .wish button:has(b:text-is("${t}"))`,{timeout:3000}).catch(e=>console.log(t,e.message.slice(0,90)));
 await p.click('.unsentBar .btn');await shot('season0');
 await p.click('.calMode >> text=Month');await p.waitForTimeout(200);
 const type=async(crop,day,v,snap)=>{const i=p.locator(`.monthLine[data-row="${crop}"] input[aria-label*="${day},"]`);await i.click({force:true});await i.fill(v);if(snap)await shot(snap);await p.click('.fieldKeys button:has-text("Just this week"),.fieldKeys button:has-text("Done")');await p.waitForTimeout(120)};
 const rest=async()=>{await p.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0)});await p.mouse.move(2,2)};
 await type('cucumbers','Jul 12','50');await rest();await shot('jul');
 await p.click('.seasonStrip button:has-text("Aug")');await p.waitForTimeout(200);
 await type('cucumbers','Aug 2','50');await type('cucumbers','Aug 9','90','typing');await rest();await shot('aug');
 await p.click('.calMode >> text=Season');await shot('season');
 await p.click('.calMode >> text=Week');await shot('week');
 if(pre==='p'){ // three weeks on, the amount for August 9 has come and is lower
  await p.clock.setFixedTime(new Date('2027-07-26T09:00:00-04:00'));await p.waitForTimeout(400);
  await p.goto(url);await p.waitForSelector('.calMode');await hide();await p.click('.calMode >> text=Month');await p.waitForTimeout(200);
  await p.click('.seasonStrip button:has-text("Aug")');await rest();await shot('lower');
  await p.click('.lowerWeek .btn.main').catch(e=>console.log(e.message.slice(0,80)));await rest();await shot('taken');
 }
 await c.close()}
await b.close()})()
