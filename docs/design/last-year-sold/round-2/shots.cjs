/* Takes the stills of both rounds.  NODE_PATH=$(npm root -g) node shots.cjs <folder> */
const {chromium}=require('playwright'),to=process.argv[2];
const S={'2-laptop':['sold.html'],'2-phone-list':['sold.html',1],'2-phone-crop':['sold.html?crop=Basil',1],'2-new-crop':['sold.html?crop=Mizuna'],'2-not-compared':['sold.html?crop=Tomatoes'],'1-crops':['../round-1/forms.html?form=crops'],'1-months':['../round-1/forms.html?form=months'],'1-kitchens':['../round-1/forms.html?form=kitchens']};
(async()=>{const b=await chromium.launch({args:['--allow-file-access-from-files']});
 await Promise.all(Object.entries(S).map(async([n,[page,small]])=>{const w=small?393:1440,h=small?852:900,c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:small?2:1.5,isMobile:!!small,hasTouch:!!small}),p=await c.newPage();
  p.on('pageerror',e=>console.log(n,'ERROR',e.message));await p.goto('file://'+__dirname+'/'+page);await p.evaluate(()=>document.fonts.ready);await p.waitForLoadState('networkidle');
  const H=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight]);console.log(n,'wider by',H[0]);
  if(small)await p.setViewportSize({width:w,height:Math.max(h,H[1])});await p.screenshot({path:`${to}/${n}.png`,fullPage:true});await c.close()}));
 await b.close()})();
