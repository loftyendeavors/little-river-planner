const fs=require('fs'),{run}=require('./lib.cjs'),U='http://localhost:8105',s=+process.argv[2]||1,only=process.argv[3];
const START=fs.readFileSync('/home/user/little-river-planner/tests/mapback_check.py','utf8').match(/START = """([\s\S]*?)"""/)[1];
const init=`(${START})(); if(!localStorage.getItem('lrf-next:behind-map'))localStorage.setItem('lrf-next:behind-map',JSON.stringify({look:'terraces'}));`;
const up=()=>{for(const e of document.querySelectorAll('.np-map-name'))if(/^(House|Cater|Shade|Tunnel)/.test(e.textContent))e.style.marginTop='-6px';for(const e of document.querySelectorAll('.np-map-name'))if(/^Cater/.test(e.textContent)&&/…|\.\.\./.test(getComputedStyle(e).textOverflow+e.textContent)||e.scrollWidth>e.clientWidth+1&&/^Cater/.test(e.textContent)){e.innerHTML='<b style="font-weight:600">Caterpillar</b>';e.style.maxWidth=e.style.width='none';e.style.overflow='visible';e.style.marginLeft='-19px';}};
const nar={init:null,narrow:1};
const go=(n,o,f)=>(!only||only.split(',').includes(n))&&run(n,{scale:s,url:U,lay:['common.js'],...o},f), dark=async p=>{await p.evaluate("LRFApp.setPlace({lat:40,lon:-100,name:'Example'})");await p.waitForTimeout(500);await p.reload();await p.waitForFunction("document.querySelector('.np-map')?.dataset.land",null,{timeout:30000});await p.waitForTimeout(3500);};
const C={x:30,y:446,width:880,height:295};
(async()=>{await Promise.all([
 go('light',{},async({p,shot})=>{await p.waitForTimeout(3500);await p.evaluate(up);await shot('16b-c',C);await shot('16b-sh',{x:1190,y:470,width:180,height:235});await p.evaluate(()=>mark([[1,203,690],[2,903,700],[3,1351,676]]));await shot('16b-new');}),
 go('dark',{init},async({p,shot})=>{await dark(p);await p.evaluate(up);await shot('16b-dark');await shot('16b-dc',C);}),
 go('open',{},async({p,shot})=>{await p.waitForTimeout(3000);await p.mouse.click(82,480);await p.waitForTimeout(2500);await shot('16b-open');}),
 go('narrow',{plan:'narrow.json'},async({p,shot})=>{await p.waitForTimeout(2500);await p.waitForTimeout(3000);await p.evaluate(up);await p.mouse.move(5,300);await shot('16b-narrow');await shot('16b-nc',C);}),
 go('narrowdark',{init,plan:'narrow.json'},async({p,shot})=>{await dark(p);await p.waitForTimeout(3000);await p.evaluate(up);await p.mouse.move(5,300);await shot('16b-ndc',C);}),
])})();
