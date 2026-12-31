const {chromium}=require('playwright');
(async()=>{const port=8811,scale=+(process.argv[2]||1),forms=(process.argv[3]||'1,2,3').split(',').map(Number);
const b=await chromium.launch();
for(const form of forms)for(const [w,h,n] of [[390,844,'p'],[1280,860,'l']]){
 const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:scale,hasTouch:w<700,isMobile:w<700,reducedMotion:'reduce'});
 const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',form,n,e.message));
 await p.clock.setFixedTime(new Date('2027-07-06T09:00:00-04:00'));
 await p.goto(`http://127.0.0.1:${port}/r/${'A'.repeat(43)}?form=${form}`);
 await p.waitForSelector('.wish');
 await p.addStyleTag({content:'.coach,.planFeedback{display:none!important}'});
 for(const t of ['Bush beans','Cucumbers','Tomatoes','Peppers'])await p.click(`.wish:has(b:text-is("${t}")) .wishPick, .wish button:has(b:text-is("${t}"))`,{timeout:3000}).catch(e=>console.log(t,e.message.slice(0,90)));
 await p.click('.unsentBar .btn');await p.waitForTimeout(200);
 await p.screenshot({path:`f${form}-${n}-season0.png`});
 await p.click('.calMode >> text=Month');await p.waitForTimeout(200);
 const type=async(crop,day,v)=>{const i=p.locator(`.monthLine[data-row="${crop}"] input[aria-label*="${day},"]`);await i.click({force:true});await i.fill(v);await p.waitForTimeout(150);if(form===1&&day==='Aug 9'){await p.screenshot({path:`f1-${n}-typing.png`})}await p.click('.fieldKeys button:has-text("Just this week"),.fieldKeys button:has-text("Done")');await p.waitForTimeout(120)};
 await type('cucumbers','Jul 12','50');
 await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(150);
 await p.screenshot({path:`f${form}-${n}-jul.png`});
 await p.click('.seasonStrip button:has-text("Aug")');await p.waitForTimeout(200);
 if(form===1){await type('cucumbers','Aug 2','50');await type('cucumbers','Aug 9','60')}
 if(form===2)await p.click('.monthLine[data-row=cucumbers] .oneBox .amountField');
 if(form===3)for(const k of [0,1])await p.locator('.monthLine[data-row=cucumbers] .tickCell').nth(k).click();
 await p.waitForTimeout(150);await p.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0)});await p.mouse.move(2,2);await p.waitForTimeout(150);
 await p.screenshot({path:`f${form}-${n}-aug.png`});
 await p.click('.calMode >> text=Season');await p.waitForTimeout(200);
 await p.screenshot({path:`f${form}-${n}-season.png`});
 await p.click('.calMode >> text=Week');await p.waitForTimeout(200);
 await p.screenshot({path:`f${form}-${n}-week.png`});
 await c.close()}
await b.close()})()
