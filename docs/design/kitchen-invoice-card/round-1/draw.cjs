// Serves the built chef page with a made-up kitchen, and takes the stills. Nothing leaves this machine.
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2],OUT=process.argv[3],only=process.argv[4];
const DIST=path.join(ROOT,'chef/dist'),KEY='A'.repeat(43);
const sheet=JSON.parse(fs.readFileSync(path.join(ROOT,'chef/fixture/wicked-oyster.json')));
delete sheet.sample;sheet.updated='2026-12-30';sheet.restaurant={id:'harbor-cafe',name:'Harbor Café'};
for(const c of sheet.crops){const weeks=c.weekly.flatMap((n,i)=>n>0?[i]:[]);c.varieties=(c.varieties||[]).map(v=>({...v,weeks}))}
const have=new Set([...fs.readdirSync(path.join(ROOT,'chef/src/originals')).map(f=>f.replace(/\..*/,'')),'nabai']);
const pick=[];
for(const c of sheet.crops){const v=(c.varieties||[]).find(v=>have.has(v.photo)||have.has('v_'+v.id));if(v)pick.push(c.id)}
console.log('photographed crops',pick.join(' '));
let version='1',batch;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');
 if(u.pathname==='/photos/index.json'){r.setHeader('content-type','application/json');return r.end('{"photos":{}}')}
 if(u.pathname.endsWith('/batches')){let b='';q.on('data',d=>b+=d).on('end',()=>{const j=JSON.parse(b);version=String(+version+1);if(j.items)console.log('sent',JSON.stringify(j.items).slice(0,120));r.setHeader('content-type','application/json');
   if(j.items)batch={id:j.id,items:j.items,at:'2026-12-31T15:00:00Z'};r.end(JSON.stringify({saved:true,version,batch,notes:[]}))});return}
 if(u.pathname.startsWith('/api/s/')){r.setHeader('content-type','application/json');return r.end(JSON.stringify({sheet,version,notes:[],choices:null,batch:batch&&undefined}))}
 let f=path.join(DIST,u.pathname);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(DIST,'index.html');
 r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
srv.listen(8899,async()=>{const {chromium}=require('playwright');const b=await chromium.launch();
 const shots=[['f1','form=1'],['f1-edit','form=1&line=emails&typed=pat@dunebooks.example'],['f1-yes','form=1&said=yes'],['f1-changed','form=1&said=changed'],['f2','form=2'],['f2-open','form=2&open=1'],['f3','form=3'],['f3-b','form=3&step=1'],['payer','form=1&payer=1']];
 await Promise.all([['phone',390,844],['laptop',1280,800]].map(async([n,w,h])=>{
  for(const [name,qs] of shots){if(only&&!name.startsWith(only))continue;
   const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:n==='phone',hasTouch:n==='phone'});const p=await c.newPage();
   p.on('pageerror',e=>console.log(n,name,'ERR',e.message));
   await p.addInitScript(pick=>{const orig=Storage.prototype.getItem;Storage.prototype.getItem=function(k){const v=orig.call(this,k);
     if(v===null&&k.startsWith('lrf-chef:'))return JSON.stringify({step:0,status:'done',picks:Object.fromEntries(pick.map(i=>[i,'yes'])),hearts:{},requests:[],batches:[],calendar:{kind:'veg',mode:'Month',month:'2027-7',scope:'My picks',focus:-1}});return v}},pick);
   await p.goto('http://localhost:8899/r/'+KEY+'?'+qs);await p.waitForTimeout(900);
   if(name.startsWith('f3')){const i=p.locator('.dateCell input').first();await i.fill('5',{timeout:3000}).catch(e=>console.log('fill',e.message.slice(0,120)));await i.press('Enter').catch(()=>{});await p.waitForTimeout(300);
     await p.locator('.fieldKeys .btn:not(.main)').first().click({timeout:1500}).catch(()=>{});await p.waitForTimeout(300);
     await p.locator('.unsentBar .btn').click({timeout:3000}).catch(e=>console.log('bar',e.message.slice(0,120)));await p.waitForTimeout(300);
     await p.locator('.delivery .btn.main').click({timeout:3000}).catch(e=>console.log('send',e.message.slice(0,120)));await p.waitForTimeout(700);
     await p.locator('.billAsk').scrollIntoViewIfNeeded({timeout:1500}).catch(()=>console.log('no ask'));await p.waitForTimeout(300)}
   await p.evaluate(()=>document.activeElement?.tagName==='BUTTON'&&document.activeElement.blur());await p.screenshot({path:`${OUT}/${name}-${n}.png`});
   const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(over>0)console.log(n,name,'overflow',over);
   await c.close()}}));
 await b.close();srv.close()});
