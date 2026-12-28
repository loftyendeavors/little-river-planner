const { run } = require('./lib.cjs'); const s=+process.argv[2]||1;
const go=(n,u,o,f)=>run(n,{scale:s,url:'http://localhost:'+u,lay:['common.js'],...o},async({p,shot})=>{ await p.evaluate(()=>LRFApp.setView('timeline')); await p.waitForTimeout(1500); await p.evaluate(()=>{const e=[...document.querySelectorAll('button,[role=tab]')].find(e=>/^\s*crates\s*$/i.test(e.textContent)); e&&e.click()}); await p.waitForTimeout(1500); await p.mouse.move(5,300); await f(p,shot); });
(async()=>{ await Promise.all([
 go('22-new',8105,{},async(p,shot)=>{ if(s>1) await p.evaluate(()=>mark([[1,720,236],[2,130,336],[3,872,309],[4,1290,441]])); await shot('22-new'); await p.evaluate(()=>{document.querySelectorAll('.dmark,.mk,[data-mark]').forEach(e=>e.remove()); const b=document.querySelector('.np-tl-row.np-tl-crop:last-of-type'); for(const e of document.querySelectorAll('.np-timeline *')) if(e.scrollHeight>e.clientHeight+100 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop=430;}); await p.waitForTimeout(500); await shot('22-down'); }),
 go('22-now',8104,{},async(p,shot)=>{ await shot('22-now'); }),
 go('22-phone',8105,{w:390,h:844},async(p,shot)=>{ await shot('22-phone'); }),
])})();
