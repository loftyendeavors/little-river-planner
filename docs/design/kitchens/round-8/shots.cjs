/* The stills. usage: node shots.cjs <the built app> <photos> <out> [name …]. The kitchens and their shares are made up here; the farm is tests/farm. */
const { chromium } = require('playwright'), http=require('http'),fs=require('fs'),path=require('path');
const [app, pics, out, ...only] = process.argv.slice(2);
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
const py=fs.readFileSync(path.join(__dirname,'../../../../tests/kitchens_check.py'),'utf8');
const JOIN=/JOIN = """([\s\S]*?)"""/.exec(py)[1];
const LISTS={guest:['Guest Kitchen',['Lettuce · 120 heads a week · Jul – Aug','Parsley · 20 bunches a week · Jul – Sep','Radishes · 20 bunches a week · Jun – Jul'],'Could we have more lettuce in July and August?'],marsh:['Marsh Table',['Basil · 10 lb a week · Jun – Aug','Cherry tomato · 10 lb a week · Jul – Sep','Carrots · 20 bunches a week · Jul – Aug'],'We open May 20.'],harbor:['Harbor Café',['Zinnia · 100 stems a week · Jul – Sep','Potatoes · 30 lb a week · Jul – Aug'],'']};
const SH={guest:35,marsh:30,harbor:20};
const INBOX={batches:[],choices:[],conversations:Object.entries(LISTS).map(([k,[n,l,w]])=>({restaurant:{id:k,name:n},year:2027,notes:[{id:'n-'+k,side:'chef',planning:true,at:'2027-01-04T10:00:00Z',text:[`Season planning · ${l.length} crops`,...l,...(w?[`“${w}”`]:[])].join('\n')}]}))};
const PAGES=Object.keys(LISTS).map(k=>({account:k,year:'2027',paused:false}));
const serve=http.createServer((q,r)=>fs.readFile(path.join(app,decodeURIComponent(q.url.split('?')[0])),(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(q.url.split('?')[0])]||'application/octet-stream'});r.end(b)}));
const PIC={lettuce_head:'lettuce',parsley:'cilantro',radish:'radish',basil:'basil',tomato_cherry:'cherry',carrot:'carrot',zinnia:'zinnia',potato:'potato'};
async function open(b,w,tall,scale=1,drawn=true){
 const c=await b.newContext({viewport:{width:w,height:tall},deviceScaleFactor:scale,isMobile:w<600,hasTouch:w<600,timezoneId:'America/New_York'}),p=await c.newPage();
 p.on('pageerror',e=>console.log('ERROR',e.message)); await p.clock.install({time:new Date('2027-01-12T15:00:00Z')});
 await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());
 await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFKitchensPage');
 await p.evaluate(`(${JOIN.trim()})(${JSON.stringify([INBOX,PAGES,Object.entries(LISTS).map(([k,v])=>[k,v[0]])])})`);
 await p.evaluate(sh=>{const A=LRFApp;for(const before of A.state.plan.customers)if(!sh[before.id]&&before.share)A.commit('share',[{kind:'customer',before,after:{...before,share:0}}]);for(const [id,share] of Object.entries(sh)){const before=A.state.plan.customers.find(c=>c.id===id);A.commit('share',[{kind:'customer',before,after:{...before,share}}])}},SH);
 await p.evaluate(w=>w<600?LRFSowView.openPage('kitchens'):LRFKitchensPage.open(),w); await p.clock.runFor(2500); await p.waitForTimeout(400);
 const uri=f=>'data:image/jpeg;base64,'+fs.readFileSync(path.join(pics,f+'.jpg')).toString('base64');
 await p.evaluate(m=>{for(const v of LRFApp.state.plan.varieties)if(m[v.cropId])LRFThumbs.put(v.id,m[v.cropId]);LRFKitchensPage.draw()},Object.fromEntries(Object.entries(PIC).map(([id,f])=>[id,uri(f)])));
 await p.addStyleTag({path:path.join(__dirname,'draw.css')}); if(drawn) await p.addScriptTag({path:path.join(__dirname,'draw.js')});
 p.go=async f=>{const r=await p.evaluate(f);await p.clock.runFor(700);await p.waitForTimeout(150);return r};
 return p;}
const CARD='card';
const SHOTS={before:[1280,800,[CARD],false],card:[1280,800,[CARD]],given:[1280,800,["GIVE.given['2027-08-02']=120",CARD]],free:[1280,800,[CARD,"GIVE.open('2027-08-16')"]],squeeze:[1280,800,[CARD,"GIVE.open('2027-08-02')"]],fell:[1280,800,[CARD,"GIVE.falls['2027-08-02']=96;GIVE.given['2027-08-02']=120;GIVE.open('2027-08-02')"]],
 phone:[390,844,["GIVE.open('2027-08-02')"]],'phone-card':[390,844,[CARD]]};
module.exports={open,serve,chromium};
if(require.main===module)serve.listen(0,async()=>{const b=await chromium.launch();fs.mkdirSync(out,{recursive:true});
 for(const [n,[w,t,steps,drawn]] of Object.entries(SHOTS)){if(only.length&&!only.includes(n))continue;const p=await open(b,w,t,+process.env.SCALE||1,drawn!==false);for(const s of steps){if(s===CARD){await p.click('[data-kitchen=guest] [data-ask*=lettuce] [data-hook=kt-face]');await p.clock.runFor(500)}else await p.go(s)}await p.waitForTimeout(500);await p.screenshot({path:path.join(out,n+'.png')});console.log(n);await p.context().close()}
 await b.close();serve.close()});
