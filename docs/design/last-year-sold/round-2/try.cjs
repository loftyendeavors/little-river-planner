/* Presses through the drawing at two sizes.  NODE_PATH=$(npm root -g) node try.cjs */
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--allow-file-access-from-files']});
for(const [n,w,h,m] of [['laptop',1440,900,0],['phone',393,852,1]]){const c=await b.newContext({viewport:{width:w,height:h},isMobile:!!m,hasTouch:!!m}),p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>console.log('ERR',n,e.message));
await p.goto('file://'+__dirname+'/sold.html');const go=s=>m?p.tap(s):p.click(s),t=s=>p.innerText(s),ok=(k,v)=>console.log(n,v?'ok  ':'FAIL',k);
const h0=await t('.list h2');await go('[data-crop=Zinnias]');ok('row opens',(await t('.one h2')).startsWith('Zinnias'));
await go('[data-month="7"]');ok('month moves pin',(await t('.pin')).startsWith('August'));
const pin=await p.evaluate(()=>{const a=document.querySelector('.pin').getBoundingClientRect(),f=document.querySelector('.field').getBoundingClientRect();return a.left>=f.left&&a.right<=f.right});ok('pin inside',pin);
await go('[data-leave]');ok('left out',/aren’t compared/.test(await t('.one h2')));if(m)await go('.back button');const h1=await t('.list h2');ok('headline recounts: '+h1,h1!==h0);
ok('listed as not compared',(await t('.out')).includes('Zinnias'));
await go('[data-crop=Zinnias]');await go('[data-leave]');if(m)await go('.back button');ok('back in',(await t('.list h2'))===h0);
const k=await p.locator('.row').count();await go('[data-all]');ok('show more '+k+'>'+await p.locator('.row').count(),await p.locator('.row').count()>k);
ok('no sideways',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
// every crop opens
const bad=await p.evaluate(()=>{const o=[];for(const r of D.rows){st.at=r.name;st.month=-1;try{draw()}catch(e){o.push(r.name+e.message);continue}const s=O.innerText;if(/undefined|NaN|Infinity/.test(s))o.push(r.name);for(const m of IX){st.month=m;O.innerHTML=one();if(/undefined|NaN/.test(O.innerText))o.push(r.name+m)}}return o});ok('all crops '+bad,!bad.length);
const small=await p.evaluate(()=>[...document.querySelectorAll('main button')].filter(b=>b.offsetParent&&(b.offsetHeight<40)).length);ok('press sizes',!small)}
await b.close()})()
