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
// The same kitchen a season ahead, with a list of crops to pick from instead of a calendar.
const season={...sheet,crops:[],trays:{...sheet.trays,mixes:[]},planning:{mode:'library',catalog:sheet.crops.filter(c=>pick.includes(c.id)).map(c=>({kind:c.kind||'veg',name:c.name,scheduled:false,varieties:(c.varieties||[]).slice(0,3).map(v=>v.name||v.label||String(v.id))}))}};
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');
 if(u.pathname==='/photos/index.json'){r.setHeader('content-type','application/json');return r.end('{"photos":{}}')}
 if(u.pathname.endsWith('/batches')){let b='';q.on('data',d=>b+=d).on('end',()=>{const j=JSON.parse(b);version=String(+version+1);if(j.items)console.log('sent',JSON.stringify(j.items).slice(0,120));r.setHeader('content-type','application/json');
   if(j.items)batch={id:j.id,items:j.items,at:'2026-12-31T15:00:00Z'};r.end(JSON.stringify({saved:true,version,batch,notes:[]}))});return}
 if(u.pathname.startsWith('/api/s/')){r.setHeader('content-type','application/json');return r.end(JSON.stringify({sheet:q.headers['x-season']?season:sheet,version,notes:[],choices:null,batch:batch&&undefined}))}
 let f=path.join(DIST,u.pathname);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(DIST,'index.html');
 r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
srv.listen(8899,async()=>{const {chromium}=require('playwright');const b=await chromium.launch();
 const shots=[['f1','form=1'],['f1-edit','form=1&line=emails&typed=pat@dunebooks.example'],['f1-yes','form=1&said=yes'],['f1-changed','form=1&said=changed'],['f2','form=2'],['f2-open','form=2&open=1'],['f3','form=3'],['f3-b','form=3&step=1'],['payer','form=1&payer=1'],
  ['p-ask','form=4'],['p-saved','form=4&saved=1'],['p-yes','form=4&at=yes'],['p-edit','form=4&at=edit&typed=pat@dunebooks.example'],['p-sent','form=4&at=sent&typed=pat@dunebooks.example'],['p-none','form=4&none=1'],['p-two','form=4&two=1'],['p-share','form=4&at=edit&ask=1'],['p-waits','form=4&at=waits'],['p-no','form=4&at=no'],['p-payer','form=4&payer=1'],['p-season','form=4&season=1']];
 await Promise.all([['phone',390,844],['laptop',1280,800]].map(async([n,w,h])=>{
  for(const [name,qs] of shots){if(only&&!name.startsWith(only))continue;
   const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:n==='phone',hasTouch:n==='phone',...(/season=1/.test(qs)?{extraHTTPHeaders:{'x-season':'1'}}:{})});const p=await c.newPage();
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
   if(n==='phone'&&name.startsWith('p-')){const el=p.locator(name==='p-share'?'.sheet':'.wCard,.wRow').first();const r=await el.boundingBox();const m=name==='p-share'?0:14;await p.screenshot({path:`${OUT}/${name}-card.png`,clip:{x:0,y:r.y-m,width:w,height:r.height+m*2}})}
   const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(over>0)console.log(n,name,'overflow',over);
   await c.close()}}));
 if(only==='p-'){const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();
  await p.addInitScript(pick=>{localStorage.length||0;const o=Storage.prototype.getItem;Storage.prototype.getItem=function(k){const v=o.call(this,k);return v===null&&k.startsWith('lrf-chef:')?JSON.stringify({step:0,status:'done',picks:Object.fromEntries(pick.map(i=>[i,'yes'])),hearts:{},requests:[],batches:[]}):v}},pick);
  const at=q=>p.goto('http://localhost:8899/r/'+KEY+'?form=4'+q),key=n=>p.locator('.wCard, .sheet').getByRole('button',{name:n,exact:true}).click({timeout:3000}),say=async w=>console.log(w,'|',(await p.locator('.wCard,.wRow').innerText()).replace(/\n+/g,' / '));
  await at('');await say('open');console.log('height',(await p.locator('.wCard').boundingBox()).height);await key('Yes');await say('pressed');await p.locator('.wRow').waitFor();await say('folded');
  await p.locator('.wRow').click();await p.locator('.wCard input').first().fill('pat@dunebooks.example');await key('Send to the farm');await say('sent');
  await at('&none=1');await p.locator('.wCard input').fill('pat@dunebooks.example');await key('Next');await say('second');await p.screenshot({path:OUT+'/p-none2-phone.png'});await p.locator('.wf-street input').fill('PO Box 12');await key('Send to the farm');await say('sent new');
  await at('&at=edit');await key('Someone else pays');await key('Send the link');await say('waits');
  await at('');console.log('small keys',await p.evaluate(()=>[...document.querySelectorAll('.wCard button')].filter(b=>b.getBoundingClientRect().height<44).length));
  const s=await b.newContext({viewport:{width:320,height:640}});const n=await s.newPage();await n.goto('http://localhost:8899/r/'+KEY+'?form=4&payer=1&two=1');await n.waitForTimeout(600);console.log('320 over',await n.evaluate(()=>document.documentElement.scrollWidth-innerWidth))}
 await b.close();srv.close()});
