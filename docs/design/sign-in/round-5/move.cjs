const {chromium}=require('playwright');const S=process.argv[2];(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),errs=[];
const c=await b.newContext({viewport:{width:800,height:520}}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto('file://'+S+'/index.html?hold#morning-back');
for(let i=0;i<4;i++){await p.waitForTimeout(i?1700:500);await p.screenshot({path:`mv${i}.png`})}
await p.waitForTimeout(3500);await p.screenshot({path:'mv4.png'});await p.click('[data-k=night]');await p.waitForTimeout(2500);await p.screenshot({path:'mv5.png'});
await p.click('#o');await p.waitForFunction(()=>document.body.classList.contains('in'));await p.waitForTimeout(500);await p.screenshot({path:'mv6.png'});await p.waitForTimeout(1800);await p.screenshot({path:'mv7.png'});
await p.click('[data-k=helper]');await p.waitForTimeout(700);await p.screenshot({path:'mv8.png'});console.log(errs,await p.evaluate(()=>JSON.stringify(FIELD.info())));
// no picture card at all
const q=await c.newPage();await q.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});q.on('pageerror',e=>errs.push('nogl '+e.message));await q.goto('file://'+S+'/index.html#morning-new');await q.waitForTimeout(400);await q.click('#g');await q.click('#stand .row');console.log('without WebGL:',await q.textContent('h1'),await q.evaluate(()=>document.querySelector('#field').tagName),errs);
await b.close()})()
