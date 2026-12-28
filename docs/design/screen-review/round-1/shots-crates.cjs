const { run } = require('./lib.cjs'); const U='http://localhost:8105', s=+process.argv[2]||1, only=process.argv[3];
const go=(n,o,f)=>(!only||only.split(',').includes(n))&&run(n,{scale:s,url:U,lay:['common.js'],...o},async({p,shot})=>{ await p.evaluate(()=>LRFMapCrates.ready()); await p.waitForTimeout(600); await p.evaluate(()=>{LRFApp.setView('today')}); await p.waitForTimeout(500); await p.evaluate(()=>{LRFMapDraw.photos; LRFApp.setView('map')}); await p.waitForTimeout(3000); await f(p,async(a,b)=>{await p.mouse.move(5,300);await p.waitForTimeout(500);await shot(a,b)}); });
const START = require('fs').readFileSync('/home/user/little-river-planner/tests/mapback_check.py', 'utf8').match(/START = """([\s\S]*?)"""/)[1];
const init = `(${START})(); if(!localStorage.getItem('lrf-next:behind-map'))localStorage.setItem('lrf-next:behind-map',JSON.stringify({look:'terraces'}));`, C={x:880,y:430,width:480,height:300};
(async()=>{ await Promise.all([
 (!only||only.includes('17-now'))&&run('17now',{scale:s,url:'http://localhost:8104'},async({p,shot})=>{ await p.waitForTimeout(3500); await shot('17-n',C); }),
 (!only||only.includes('17-dark'))&&run('17dark',{scale:s,url:U,init},async({p,shot})=>{ await p.evaluate("LRFApp.setPlace({lat:40,lon:-100,name:'Example'})"); await p.waitForTimeout(500); await p.reload(); await p.waitForFunction("document.querySelector('.np-map')?.dataset.land",null,{timeout:30000}); await p.waitForTimeout(4500); await shot('17-dark'); await shot('17-dc',C); }),
 go('17-new',{},async(p,shot)=>{ await p.evaluate(()=>{for(const e of document.querySelectorAll('.np-map-name'))if(/^(House|Cater|Shade)/.test(e.textContent))e.style.marginTop='-6px';}); await shot('17-c',C); if(s>1) await p.evaluate(()=>mark([[1,1096,546],[2,971,470]])); await shot('17-new'); }),
 go('17-crates',{},async(p,shot)=>{ await p.mouse.click(1100,545); await p.waitForTimeout(2500); if(s>1) await p.evaluate(()=>mark([[3,1256,192]])); await shot('17-crates'); }),
 go('17-towers',{},async(p,shot)=>{ await p.mouse.click(935,450); await p.waitForTimeout(2500); if(s>1) await p.evaluate(()=>mark([[4,1586,260]])); await shot('17-towers'); }),
])})();
