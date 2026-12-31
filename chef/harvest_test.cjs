// Run with node chef/harvest_test.cjs after npm ci in chef.
const assert = require('node:assert/strict')
const path = require('node:path')
const {buildSync} = require('esbuild')
const bundle = buildSync({
  entryPoints: [path.join(__dirname, 'src/app.tsx')],
  platform: 'node', bundle: true, write: false, format: 'cjs', packages: 'external'
})
const mod = {exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(mod,mod.exports,require)
{
  // An unclosed block in the style sheet silently switches off every rule after it.
  const css=require('node:fs').readFileSync(path.join(__dirname,'src/chef.css'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
  let depth=0
  for(const c of css){if(c==='{')depth++;if(c==='}')depth--;assert.ok(depth>=0,'one } too many in chef.css')}
  assert.equal(depth,0,'a block in chef.css is not closed')
}
const {mount, readPublished, mixFor, rowById, fits, reconcile, planFor} = mod.exports

const sheet = {
  v:1, farm:{name:'Test farm'}, restaurant:{id:'a',name:'Kitchen'}, updated:'2027-07-05',
  kinds:['veg'], mondays:['2027-08-02','2027-08-09','2027-08-16','2027-08-23'],
  crops:[{id:'basil',name:'Basil',kind:'veg',price:5,min:0.5,unit:'lb',photo:'',
    weekly:[4,4,4,4],varieties:[
      {id:'green',name:'Green',photo:'',weeks:[0,1,3]},
      {id:'purple',name:'Purple',photo:'',weeks:[0,3]}
    ]}]
}
mount(readPublished({sheet}),[])
{
  // A crop promised two weeks ahead: later weeks are likely, hold no amount and take any ask.
  const {answerLower,lowerWeeks,lowersTo,unsendable,nudge,everyWeek,coverage,deliveryOpen}=mod.exports
  const year=new Date().getFullYear()+1
  const mondays=Array.from({length:6},(_,i)=>new Date(Date.UTC(year,6,5)+i*604800000).toISOString().slice(0,10))
  const cukes=(weekly,likely,varieties=[])=>({id:'cukes',name:'Cucumbers',kind:'veg',price:2,min:1,unit:'lb',photo:'',ahead:2,weekly,likely,varieties})
  const at=(weekly,likely,varieties)=>{const s=readPublished({sheet:{...sheet,mondays,crops:[cukes(weekly,likely,varieties)]}});assert.ok(s);mount(s,[]);return rowById('cukes')}
  const kinds=[{id:'long',name:'Long',photo:'',weeks:[0,5]},{id:'mini',name:'Mini',photo:'',weeks:[4,5]}]
  const q=(id,weeks,amount,variant='')=>({id,row:'cukes',variant,product:'Cucumbers',unit:'lb',weeks,amount,state:'draft'})
  const sent=(...lines)=>({id:'r',at:'2027-07-06',items:lines.map(x=>({kind:'amount',row:'cukes',variant:x.variant,unit:'lb',dates:x.weeks.map(i=>mondays[i]),amount:x.amount}))})
  let r=at([80,60,50,0,0,0],[3,4,5],kinds)
  assert.ok(fits({row:'cukes',variant:'',weeks:[5],amount:90},[]))
  assert.ok(fits({row:'cukes',variant:'mini',weeks:[5],amount:90},[]))
  assert.ok(!fits({row:'cukes',variant:'long',weeks:[4],amount:9},[]),'a variety is likely only in its own weeks')
  assert.ok(!fits({row:'cukes',variant:'',weeks:[0],amount:90},[]),'a week with an amount keeps its cap')
  assert.deepEqual(mixFor(r).weeks,[5])
  assert.deepEqual(everyWeek(r,undefined,5,55,[]),{weeks:[0,1,3,4,5],short:1})
  assert.equal(nudge(r,150,Infinity,1),155)
  assert.equal(deliveryOpen(new Date(year,5,20)),false)
  // The highest amount so far is a peak only once a lower week follows it.
  assert.deepEqual(coverage(r,[]).map(w=>w.high),[true,false,false,false,false,false])
  r=at([40,60,80,0,0,0],[3,4,5])
  assert.ok(coverage(r,[]).every(w=>!w.high))
  // The amount comes in at 77 under an ask of 90. The ask stands, and the kitchen answers.
  r=at([80,60,50,77,0,0],[4,5])
  const asked=[q('a',[2,3],50),q('b',[3],40)],one=[q('a',[2],50),q('b',[3],90)]
  assert.deepEqual(reconcile({requests:one,receipt:sent(...one)}),{requests:one,receipt:sent(...one),changes:[]})
  assert.deepEqual(lowerWeeks(r,one,[0,1,2,3,4,5]),[3])
  const taken=answerLower(r,3,one,false),still=answerLower(r,3,one,true)
  assert.deepEqual(taken.map(x=>[x.weeks,x.amount]),[[[2],50],[[3],77]])
  assert.deepEqual([still[1].amount,still[2].more.desired,still[2].more.weeks],[77,90,[3]])
  assert.deepEqual(lowerWeeks(r,taken,[3]),[])
  // A larger ask the farm already holds is not lowered by asking again.
  const more=desired=>({id:'e',state:'draft',row:null,variant:null,weeks:[],amount:0,unit:'lb',text:'Cukes extra',more:{row:'cukes',variant:'',weeks:[3],desired}})
  assert.deepEqual(answerLower(r,3,[more(120),q('b',[3],100)],true).map(x=>x.more?x.more.desired:x.amount),[77,120])
  // One answer leaves the same amount in the other weeks alone.
  const run=[q('run',[3,4,5],90)]
  assert.deepEqual(answerLower(r,3,run,false).map(x=>[x.weeks,x.amount]),[[[4,5],90],[[3],77]])
  // Two lines share the week. The farm takes what it already holds, and nothing above it.
  assert.deepEqual(lowerWeeks(r,asked,[3]),[3])
  assert.equal(unsendable({requests:asked,receipt:sent(...asked)}).length,0)
  assert.equal(unsendable({requests:asked}).length,1)
  assert.equal(unsendable({requests:asked,receipt:sent(q('b',[3],40))}).length,1)
  // With several lines each can go down by itself, though together they are still too much, and none can go up.
  assert.deepEqual([25,40,41,40.5].map(n=>lowersTo(r,'',3,n,[q('a',[3],40),q('b',[3],60,'long')])),[true,true,false,false])
  assert.equal(lowersTo(r,'',3,40,[q('a',[3],40)]),false,'a week that has enough keeps its own cap')
  // A variety that leaves a likely week takes its ask along, as it does in any other week.
  at([80,60,50,0,0,0],[3,4,5],kinds)
  const gone=reconcile({requests:[q('l',[4,5],90,'long'),q('m',[4],90,'mini'),q('x',[4,5],90,'@mix')]})
  assert.deepEqual(gone.requests.map(x=>[x.variant,x.weeks]),[['long',[5]],['mini',[4]],['@mix',[5]]])
  assert.equal(gone.changes.length,2)
  // A week that is over can't be answered: what the farm holds of it stays, and what was only typed goes.
  {
    const back=mondays.map(d=>new Date(Date.parse(d)-3*365*86400000-86400000*((new Date(Date.parse(d)-3*365*86400000).getUTCDay()+6)%7)).toISOString().slice(0,10))
    const s=readPublished({sheet:{...sheet,mondays:back,crops:[cukes([80,60,50,77,60,60],[])]}})
    assert.ok(s);mount(s,[])
    const held=x=>({id:'r',at:'2024-07-06',items:x.map(y=>({kind:'amount',row:'cukes',variant:'',unit:'lb',dates:[back[3]],amount:y.amount}))})
    const kept=(now,then)=>reconcile({requests:now,receipt:held(then)}).requests.map(x=>x.amount)
    assert.deepEqual(kept([q('b',[3],90)],[q('b',[3],90)]),[90])
    assert.deepEqual(kept([q('b',[3],90)],[q('b',[3],50)]),[])
    assert.deepEqual(kept([q('a',[3],50),q('b',[3],40)],[q('a',[3],50)]),[50])
    assert.deepEqual(kept([q('b',[3],90)],[]),[])
  }
  // The week ends with nothing: the ask stands until it is taken off.
  r=at([80,60,50,0,0,0],[4,5])
  assert.equal(reconcile({requests:one}).requests.length,2)
  assert.deepEqual(answerLower(r,3,one,false),[one[0]])
  // An extra the farm holds for it is part of the same question, and goes with the answer; one never sent has to be asked anew.
  {
    const extra=(desired,weeks)=>({id:'e'+desired,state:'draft',row:null,variant:null,weeks:[],amount:0,unit:'lb',text:'Cukes extra',more:{row:'cukes',variant:'',weeks,desired}})
    const held=n=>({id:'r',at:'2027-07-06',items:[{kind:'more',row:'cukes',variant:'',unit:'lb',dates:[mondays[3]],amount:n}]})
    const after=(n,then)=>reconcile({requests:[extra(n,[3])],receipt:then&&held(then)})
    assert.deepEqual([after(90,90),after(91,90),after(90)].map(x=>[x.requests.length,x.changes.length]),[[1,0],[0,1],[0,1]])
    assert.deepEqual(lowerWeeks(r,[extra(90,[3])],[3]),[3])
    assert.deepEqual(unsendable({requests:[extra(90,[3])],receipt:held(90)}),[])
    // The farm holds each line of such a week by itself: another variety can't stand in for the one it holds.
    const line=(variant,n)=>({...held(n),items:[{...held(n).items[0],kind:'amount',variant}]})
    assert.deepEqual(['mini',''].map(v=>unsendable({requests:[q('v',[3],90,v)],receipt:line('',90)}).length),[1,0])
    assert.equal(unsendable({requests:[extra(90,[3])]}).length,1,'an extra brought back after it was sent without')
    assert.deepEqual(answerLower(r,3,[...one,extra(90,[2,3])],false).map(x=>x.more?x.more.weeks:x.id),[one[0].id,[2]])
  }
  // Without a promise an ask above the amount leaves the plan, as ever.
  mount(readPublished({sheet:{...sheet,mondays,crops:[{...cukes([80,60,50,77,0,0]),ahead:undefined,likely:undefined}]}}),[])
  assert.equal(reconcile({requests:one}).changes.length,1)
  // A sheet that gives a figure for a likely week, or a week that does not exist, is refused.
  for(const [weekly,likely] of [[[80,60,50,7,0,0],[3]],[[80,60,50,0,0,0],[9]],[[80,60,50,0,0,0],[4,3]]])
    assert.equal(readPublished({sheet:{...sheet,mondays,crops:[cukes(weekly,likely)]}}),undefined)
  assert.equal(readPublished({sheet:{...sheet,mondays,crops:[{...cukes([80,0,0,0,0,0],[3]),ahead:0}]}}),undefined)
  console.log('Likely weeks, lower amounts and their answers passed.')
}
mount(readPublished({sheet}),[])
{
  // Plus and minus: small steps for a little, larger for a lot, never past the most or under the least.
  const {nudge,everyWeek}=mod.exports
  const basil={unit:'lb',min:.5}, head={unit:'head',min:2}
  assert.deepEqual([nudge(basil,0,4,1),nudge(basil,.5,4,1),nudge(basil,4,4,1),nudge(basil,.5,4,-1)],[.5,1,4,0])
  assert.deepEqual([nudge(head,0,12,1),nudge(head,2,12,1),nudge(head,12,12,1),nudge(head,3,12,-1),nudge(head,2,12,-1)],[2,3,12,2,0])
  assert.deepEqual([nudge(head,0,132,1),nudge(head,24,132,1),nudge(head,24,132,-1),nudge(head,130,132,1),nudge(head,132,132,-1)],[10,30,20,132,130])
  assert.equal(nudge(head,20,60,1),25)
  // Every week: open weeks are filled, weeks set together follow, one set alone and one already sent are left.
  const year=new Date().getFullYear()+1
  const mondays=Array.from({length:6},(_,i)=>new Date(Date.UTC(year,6,5)+i*604800000).toISOString().slice(0,10))
  mount(readPublished({sheet:{...sheet,mondays,crops:[{...sheet.crops[0],weekly:[4,4,4,1,0,4],varieties:[]}]}}),[])
  const crop=rowById('basil'), q=(id,weeks,amount,state='draft')=>({id,row:'basil',variant:'',product:'Basil',unit:'lb',weeks,amount,state})
  assert.deepEqual(everyWeek(crop,undefined,1,2,[]),{weeks:[0,1,2,5],short:1})
  assert.deepEqual(everyWeek(crop,undefined,1,3,[q('run',[0,1,5],2),q('own',[2],1)]).weeks,[0,1,5])
  assert.deepEqual(everyWeek(crop,undefined,2,3,[q('run',[0,1,5],2),q('own',[2],1)]).weeks,[2])
  assert.ok(!everyWeek(crop,undefined,1,2,[q('gone',[5],1,'sent')]).weeks.includes(5))
  // A week inside a request already sent never carries that request's other weeks along.
  assert.deepEqual(everyWeek(crop,undefined,1,2,[q('sent',[0,1,5],1,'sent')]).weeks,[1,2])
  // Months in words, with a gap said as a gap.
  const four=[{m:4,weeks:[0]},{m:5,weeks:[1,2]},{m:6,weeks:[3]},{m:7,weeks:[4]}]
  const {seasonWords}=mod.exports
  assert.equal(seasonWords([0,0,3,1,1],four),'Jun–Aug')
  assert.equal(seasonWords([2,0,0,0,1],four),'May, Aug')
  assert.equal(seasonWords([0,0,0,0,0],four),'')
  // The finger points at one thing at a time, in the order of the job.
  const {hintFor}=mod.exports, on=(...there)=>q=>there.some(x=>q.includes(x)), none=()=>false
  assert.equal(hintFor(on('.seasonMap'),none),'number')
  assert.equal(hintFor(on('.fieldActions'),none),'every')
  assert.equal(hintFor(q=>q==='.fieldActions'||q.includes('.nudge'),none),'plus')
  assert.equal(hintFor(on('.unsentBar','.backKey'),none),'next')
  assert.equal(hintFor(on('.unsentBar','.seasonMap'),none),'send')
  assert.equal(hintFor(on('.sheet','.seasonMap'),none),'')
  assert.equal(hintFor(on('.planningPage'),none),'crop')
  // Wicked Oyster's pictures: pick one, then the kinds once, and never while a drawer is open.
  const kinds='.pickPage .wish:not(.isOpen) .peek'
  assert.equal(hintFor(on('.pickPage',kinds),none),'crop')
  assert.equal(hintFor(on('.pickPage','.wish.isOn',kinds),none),'kinds')
  assert.equal(hintFor(on('.pickPage','.wish.isOn',kinds,'.kindDrawer'),none),'')
  assert.equal(hintFor(on('.pickPage','.wish.isOn',kinds),id=>id==='kinds'),'')
  assert.equal(hintFor(on('.planningPage','.wish.isOn','.unsentBar'),none),'amount')
  assert.equal(hintFor(on('.planningPage','.wish.isOn','.unsentBar'),id=>id==='amount'),'send')
  // Season shows what the kitchen asked for in most weeks of a month.
  const asked=(...n)=>n.map(planned=>({planned}))
  assert.equal(mod.exports.usualPlan(asked(0,3,3,5),{weeks:[0,1,2,3]}),3)
  assert.equal(mod.exports.usualPlan(asked(0,0),{weeks:[0,1]}),0)
  mount(readPublished({sheet}),[])
}
assert.deepEqual(mixFor(rowById('basil')).weeks,[0,3])
const mix = {id:'q',row:'basil',state:'draft',variant:'@mix',product:'Basil mix',unit:'lb',weeks:[0,3],amount:1}
const named = {...mix,id:'p',variant:'purple',product:'Purple basil'}
assert.ok(fits(mix,[]))
assert.ok(fits({...named,amount:3},[mix]))
assert.ok(!fits({...named,amount:3.5},[mix]))
assert.ok(!fits({...mix,weeks:[1]},[]))

const moved = structuredClone(sheet)
moved.crops[0].varieties[1].weeks = [2,3]
moved.crops[0].varieties.push({id:'red',name:'Red',photo:'',weeks:[1]})
mount(readPublished({sheet:moved},sheet),[])
assert.deepEqual(mixFor(rowById('basil')).weeks,[1,3])
assert.ok(fits({...named,variant:'red',weeks:[1]},[]))
assert.ok(!fits({...named,variant:'red',weeks:[2]},[]))
assert.ok(fits({...named,weeks:[2]},[]))
assert.ok(!fits({...named,weeks:[0]},[]))
const saved = reconcile({requests:[mix,named]})
assert.deepEqual(saved.requests.map(q=>q.weeks),[[3],[3]])
assert.deepEqual(saved.changes,['Basil mix · Aug 2 · 1 lb','Purple basil · Aug 2 · 1 lb'])
assert.equal(planFor(saved.requests).estimate,10)
assert.deepEqual(reconcile(saved),saved)
assert.equal(readPublished({sheet:{...moved,restaurant:{id:'b',name:'Other'}}},sheet),undefined)
moved.crops[0].varieties[0].weeks = [4]
assert.equal(readPublished({sheet:moved},sheet),undefined)
console.log('Harvest dates, mix shares, saved amounts and invalid updates passed.')

mount(sheet,[])
const {sendItems,fromReceipt,sameItems,mergeReceipt,monthTotal,coverage}=mod.exports
const questions=[mix,named,{...named,row:'',more:{row:'basil',variant:'purple',weeks:[0],desired:6}},
  {...mix,row:'',text:'Shiso, please'}, {...named,state:'withdrawn'}]
const items=sendItems(questions)
assert.equal(items.length,4)
assert.deepEqual(items[2],{kind:'more',row:'basil',variant:'purple',unit:'lb',dates:['2027-08-02'],amount:6})
assert.deepEqual(items[3],{kind:'suggest',text:'Shiso, please'})
const receipt={items,id:'a',at:'2026-12-19'}
assert.ok(sameItems(items,sendItems(fromReceipt(receipt))))
assert.equal(monthTotal(coverage(rowById('basil'),questions),{weeks:[0,1,2,3]}),16)
{
  const {seasonFigure,plannedQuantity}=mod.exports
  const basil=rowById('basil')
  const partial=[{n:0.5},{n:0.5},{n:2.5}]
  assert.equal(seasonFigure(basil,monthTotal(partial,{weeks:[0,1]})),'1')
  assert.equal(seasonFigure(basil,monthTotal(partial,{weeks:[0,1,2]})),'3')
  assert.equal(seasonFigure(basil,0.5),'<1')
  assert.equal(plannedQuantity(basil,0.5,false),'8 oz')
  assert.equal(plannedQuantity(basil,2.5,false),'2 lb 8 oz')
  assert.equal(plannedQuantity(basil,2.5,true),'2.5 lb')
}
const one=mergeReceipt({requests:[]},receipt)
assert.equal(one.receipt.id,'a')
const changed={...one,requests:[mix]}
const withdrawal={items:[],id:'b'}
assert.equal(mergeReceipt(changed,withdrawal).conflict.id,'b')
assert.deepEqual(mergeReceipt(one,withdrawal).requests,[])
assert.equal(mergeReceipt(changed,receipt),changed)
console.log('Passed monthly totals, request contents, withdrawal and multi-device edits.')
const unmatched=fromReceipt({id:'outside',items:[
  {...items[0],dates:['2027-07-26','2027-08-02']},
  {...items[2],dates:['2027-09-06']}
]})
const revised=reconcile({requests:unmatched})
assert.deepEqual(revised.requests[0].weeks,[0])
assert.equal(revised.changes.length,2)
assert.match(revised.changes.join(' '),/2027-07-26/)
assert.match(revised.changes.join(' '),/2027-09-06/)
const cropAsk=mod.exports.extraQuote(rowById('basil'),'',0,[named,{...mix,amount:3}],'6')
assert.equal(cropAsk.room,4)
assert.equal(cropAsk.entered,4)
assert.equal(cropAsk.extra,2)
assert.equal(mod.exports.unitOf({id:'c_42',category:'bok_choy',unit:'each'},3),'heads')
const planning={...sheet,crops:[],planning:{mode:'library',catalog:[
  {kind:'veg',name:'Shiso',scheduled:false,varieties:['Green']}
]}}
assert.ok(readPublished({sheet:planning},sheet))
assert.ok(readPublished({sheet},planning))
assert.equal(readPublished({sheet:{...planning,crops:sheet.crops}}),undefined)
assert.equal(readPublished({sheet:{...planning,planning:{...planning.planning,mode:'planned'}}}),undefined)
const proxy=buildSync({entryPoints:[path.join(__dirname,'worker.js')],platform:'node',bundle:true,
  write:false,format:'cjs',loader:{'.txt':'text'}})
const runtime={exports:{}}
new Function('module','exports','require',proxy.outputFiles[0].text)(runtime,runtime.exports,require)
async function checkProxy(){
  const key='a'.repeat(43)
  const origin='https://example.test'
  const path='/f/demo/api/s/'+key+'/batches'
  const payload=JSON.stringify({items})
  let seen=0
  const env={SYNC:{async fetch(req){
    seen++
    assert.equal(req.url,'https://sync/f/demo/chef/s/'+key+'/batches')
    assert.equal(req.method,'POST')
    assert.equal(await req.text(),payload)
    for(const name of ['authorization','cookie','origin','referer'])assert.equal(req.headers.get(name),null)
    return Response.json({ok:true})
  }}}
  const send=(originHeader,method='POST')=>runtime.exports.default.fetch(new Request(origin+path+'?discard=this',{
    method,headers:{origin:originHeader,'content-length':String(payload.length),'content-type':'application/json'},
    body:method==='POST'?payload:undefined}),env)
  assert.equal((await send('https://elsewhere.test')).status,403)
  assert.equal((await send(origin,'GET')).status,405)
  const response=await send(origin)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const post = body => runtime.exports.default.fetch(new Request(origin+path, {
    method:'POST',headers:{origin,'content-type':'application/json'},body
  }),env)
  assert.equal((await post(payload)).status,200)
  assert.equal((await post('x'.repeat(65537))).status,413)
  assert.equal(seen,2)
  console.log('Passed the chef Worker handoff to sync.')
}
checkProxy().catch(err=>{console.error(err);process.exitCode=1})

const sampleRow={id:'bok_choy',name:'Bok choy',photo:'',varieties:[{id:'nabai',name:'Nabai',photo:''}]}
const restored=mod.exports.withPhotos(sampleRow,['v_nabai'])
assert.equal(restored.photo,'v_nabai')
assert.equal(restored.varieties[0].photo,'v_nabai')
assert.equal(mod.exports.withPhotos({...sampleRow,varieties:[]},['v_nabai']).photo,'')
// The clean picture replaces the one with the supplier's name across it as soon as the store holds it.
assert.deepEqual([mod.exports.withPhotos(sampleRow,['v_nabai','bok_choy'])].map(r=>[r.photo,r.varieties[0].photo]),[['bok_choy','bok_choy']])
const revisited=mod.exports.retake({...one,picks:{basil:'yes'},hearts:{basil:['green']},status:'done',step:3})
assert.equal(revisited.step,0)
assert.equal(revisited.retaking,true)
assert.deepEqual(revisited.requests,one.requests)
assert.deepEqual(revisited.receipt,one.receipt)
assert.deepEqual(revisited.picks,{basil:'yes'})
assert.deepEqual(revisited.hearts,{basil:['green']})
console.log('Retake preserves answers, amounts and receipts. Both Nabai photo slots resolve.')

// The photo must ship with the Worker. The supplier need not be reachable
// when a chef opens a card, even if the shared photo store is empty.
async function checkNabai(){
  const photo=require('node:fs').readFileSync(path.join(__dirname,'src/nabai.jpg'))
  const url='https://example.test/nabai.jpg'
  const response=await runtime.exports.default.fetch(new Request(url),{ASSETS:{async fetch(req){
    assert.equal(req.url,url)
    return new Response(photo,{headers:{'Content-Type':'image/jpeg'}})
  }}})
  assert.equal(response.status,200)
  assert.equal(response.headers.get('content-type'),'image/jpeg')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),photo)
  console.log('The Worker serves Nabai directly from page assets.')
}
checkNabai().catch(err=>{console.error(err);process.exitCode=1})

const localPhotos=require('./src/originals.json')
const sample=require('./fixture/wicked-oyster.json')
for(const p of localPhotos){
  const crop=sample.crops.find(row=>row.name===p.crop)
  const row=mod.exports.withPhotos(crop,[p.id])
  assert.equal(row.varieties.find(v=>v.name===p.variety).photo,p.id)
  assert.equal(row.photo,p.id)
  assert.equal(mod.exports.withPhotos({...crop,name:'Unrelated crop'},[p.id]).photo,'')
}
assert.equal(mod.exports.withPhotos({...sampleRow,varieties:[{name:'Nabai',photo:'own'}]},['own','v_nabai']).varieties[0].photo,'own')
console.log('Bundled originals resolve on the matching crop only. Existing photos win.')

// The planner sends supplier labels and a generated photo key even when
// there is no file under that key. Exercise the actual 40-character limit.
const cases = [
  ['Bok choy','Nabai Spring Pak Choi','bok_choy'],
  ['Kale','Chameleon Kale','v_chameleon'],
  ['Basil','Renee Prospera Active DMR','v_prospera_renee'],
  ['Basil','Doron Prospera Active DMR','v_prospera_doron'],
  ['Blackberries','Ouachita Thornless Blackberry','v_ouachita'],
  ['Blackberries','Prime-Ark Freedom Primocane Blackberry','v_prime_ark_freedom'],
  ['Blackberries','Sweet-Ark Ponca Blackberry','v_sweet_ark_ponca'],
  ['Seasoning peppers','Aji Dulce 1 Pepper Seeds','v_aji_dulce'],
  ['Lettuce','Expertise Salanova – Hydroponic Green Sweet Crisp','v_salanova_green_sweet_crisp'],
  ['Snap peas','Super Sugar Snap','v_super_sugar_snap'],
  ['Bush beans','Bean Dawson Seed','v_dawson'],
  ['Cucumbers','Katrina Mini Cucumber Seed | Non-Treated | Paramount','v_katrina'],
  ['Cucumbers','Cucumber Snack Seed','v_snack'],
  ['Cucumbers','Deltastar Mini Cucumber','v_deltastar'],
  ['Cucumbers','Cucumber Sweet Success Seed','v_sweet_success'],
  ['Cherry tomatoes','Orange Sparky XSL','v_orange_sparky']
]
const catalog = require('node:fs').readFileSync(path.join(__dirname,'fixture/photos.txt'),'utf8')
const known = [...localPhotos.map(p=>p.id), ...catalog.split('\n').map(s=>s.split(/\s+/)[0])]
for(const [name,label,expected] of cases){
  const v={id:'variety',name:label.slice(0,40),weeks:[2],photo:'unlisted'}
  const crop={name,photo:'category',varieties:[v]}
  const resolved=mod.exports.withPhotos(crop,known)
  assert.equal(resolved.photo,expected,label)
  assert.equal(resolved.category,'category')
  assert.deepEqual(resolved.varieties,[{...v,photo:expected}])
  assert.equal(mod.exports.withPhotos({...crop,name:'Other crop'},known).photo,'')
  assert.equal(mod.exports.withPhotos({...crop,varieties:[{...v,name:v.name+' II'}]},known).photo,'')
  assert.equal(mod.exports.withPhotos(crop,[]).photo,'')
  assert.equal(mod.exports.withPhotos(crop,[...known,'unlisted']).photo,'unlisted')
  assert.equal(v.photo,'unlisted')
}
console.log('Published supplier labels match the approved photos, including both shortened labels.')

const fullName = 'Expertise Salanova – Hydroponic Green Sweet Crisp'
const clipped = {id:'green',name:fullName.slice(0,40),photo:'v_expertise_salanova_hydroponic_green_swee',weeks:[0]}
const lettuce = {name:'Lettuce',photo:'lettuce',varieties:[clipped]}
const expandedLettuce = mod.exports.withPhotos(lettuce,known)
assert.deepEqual(expandedLettuce.varieties,[{...clipped,name:fullName,photo:'v_salanova_green_sweet_crisp'}])
assert.equal(mod.exports.withPhotos(lettuce,[]).varieties[0].name,fullName)
assert.equal(mod.exports.withPhotos({...lettuce,name:'Other'},known).varieties[0].name,fullName.slice(0,40))
assert.equal(clipped.name,fullName.slice(0,40))

async function checkLiveLibrary(){
  const {useCatalog,shot}=mod.exports
  assert.equal(readPublished({sheet:{...sheet,sample:true}}),undefined)
  assert.equal(readPublished({sheet,sample:true}),undefined)
  const ask=(name,env={})=>runtime.exports.default.fetch(new Request('https://example.test/'+name),env)
  for(const route of ['sample','sample/','sample/snapshot.json']){
    const res=await ask(route,{ASSETS:{fetch(){throw Error('Must not open a preview asset')}}})
    assert.equal(res.status,410)
    assert.equal(res.headers.get('cache-control'),'no-store')
  }
  let revision='first'
  const env={PHOTOS:{async list(){
    return {objects:['v_amalfi','v_nabai','unlisted'].flatMap(id=>[1280,640].map(width=>({
      key:id+'-'+width+'.jpg',etag:revision+width,customMetadata:{width,height:width/2}
    })))}
  }}}
  const current=async()=>await (await ask('photos/index.json',env)).json()
  const library=await current()
  assert.ok(library.bundled.some(p=>p.id==='v_nabai'))
  assert.ok(!library.bundled.some(p=>p.source))
  assert.equal(library.photos.unlisted,undefined)
  useCatalog(library)
  assert.match(shot('v_nabai',1280),/^\/photos\/v_nabai-1280.jpg\?v=/)
  const before=shot('v_amalfi',640)
  revision='next'
  useCatalog(await current())
  assert.notEqual(shot('v_amalfi',640),before)
  const latest=shot('v_amalfi',640)
  useCatalog(null)
  assert.equal(shot('v_amalfi',640),latest)
  useCatalog({photos:{},bundled:library.bundled})
  assert.match(shot('v_nabai',1280),/^\/nabai.jpg\?v=/)
  // One size only: the store's file is used, but never in place of a bundled or a sized photo.
  useCatalog({photos:{v_zavory:{original:[340,262]},v_nabai:{original:[9,9]},v_odd:{original:[0,1]}},versions:{v_zavory:{original:'a1'}},bundled:library.bundled})
  assert.equal(shot('v_zavory',640),'/photos/v_zavory-original?v=a1')
  assert.match(shot('v_nabai',640),/^\/nabai.jpg/)
  assert.equal(shot('v_odd',640),'/photos/v_odd-640.jpg')
  useCatalog({photos:{},bundled:[]})
  assert.doesNotMatch(shot('v_nabai',640),/^\/nabai.jpg/)
  useCatalog({photos:{}})
  console.log('Live-only calendars, approved versions, same-size replacements and removal passed.')
}
checkLiveLibrary().catch(err=>{console.error(err);process.exitCode=1})

// A short name is local to the browser that opted in. Use only the made-up
// service below. No private invitation or calendar is part of the test.
async function checkReturns(){
  const app=runtime.exports.default
  const origin='https://example.test'
  const api='/f/demo/api/return/corner'
  const a='x'.repeat(43)
  const b='y'.repeat(43)
  const seen=[]
  let gone=false
  const env={SYNC:{async fetch(req){
    assert.equal(req.headers.get('cookie'),null)
    assert.equal(req.headers.get('authorization'),null)
    const path=new URL(req.url).pathname
    seen.push(path)
    if(gone)return Response.json(gone,{status:410})
    if(path.endsWith('/batches'))return Response.json({saved:true})
    return Response.json({sheet:{restaurant:{name:'The Corner Café'}}})
  }}}
  const call=(path,method='GET',headers={},body)=>app.fetch(new Request(origin+path,{
    method,headers:{origin,'x-chef-return':'1',...headers},body
  }),env)
  assert.equal((await call(api)).status,404)
  assert.equal(seen.length,0)
  const response=await call(api,'PUT',{authorization:'Bearer '+a})
  assert.equal(response.status,204)
  const saved=response.headers.get('set-cookie')
  for(const attr of ['HttpOnly','Secure','SameSite=Strict','Path='+api,'Max-Age=2592000'])assert.ok(saved.includes(attr))
  assert.equal(response.headers.get('cache-control'),'no-store')
  const headers={cookie:saved.split(';')[0]}
  const {id}=await (await call(api,'GET',headers)).json()
  assert.equal(id,require('node:crypto').createHash('sha256').update(a).digest('hex'))
  assert.equal((await call(api,'PUT',{...headers,authorization:'Bearer '+b})).status,409)
  assert.equal((await call(api+'/'+id,'GET',headers)).status,200)
  assert.equal(seen.at(-1),'/f/demo/chef/s/'+a)
  const action=api+'/'+id+'/batches'
  assert.equal((await call(action,'POST',{...headers,'content-type':'application/json'},'{}')).status,200)
  assert.equal(seen.at(-1),'/f/demo/chef/s/'+a+'/batches')
  const next=await call(api,'PUT',{authorization:'Bearer '+b})
  const changed={cookie:next.headers.get('set-cookie').split(';')[0]}
  assert.equal((await call(api+'/'+id,'GET',changed)).status,404)
  assert.equal((await call(api+'/'+id,'DELETE',changed)).status,404)
  assert.match((await call(api+'/'+id,'DELETE',headers)).headers.get('set-cookie'),/Max-Age=0/)
  // Sync reports both a pause and a withdrawal as withdrawn on a batch write.
  gone={withdrawn:true}
  const rejected=await call(action,'POST',{...headers,'content-type':'application/json'},'{}')
  assert.equal(rejected.status,410)
  assert.equal(rejected.headers.get('set-cookie'),null)
  gone={paused:true}
  const paused=await call(api+'/'+id,'GET',headers)
  assert.equal(paused.status,410)
  assert.equal(paused.headers.get('set-cookie'),null)
  gone=false
  assert.equal((await call(api+'/'+id,'GET',headers)).status,200)
  gone={withdrawn:true}
  const closed=await call(api+'/'+id,'GET',headers)
  assert.equal(closed.status,410)
  assert.match(closed.headers.get('set-cookie'),/Max-Age=0/)
  console.log('Remember, return, submit, forget, withdrawal and separate invitations passed.')
}
checkReturns().catch(err=>{console.error(err);process.exitCode=1})

// The interview reaches the farm as preferences for what is on the sheet, and a new browser starts from them.
{
  const {choicesOf,choicesDue,alreadyTold,answersIn,withChoices}=mod.exports
  mount(readPublished({sheet}),[])
  const chef={status:'done',step:0,picks:{basil:'later',gone:'yes'},hearts:{basil:['purple','gone']},requests:[],batches:[]}
  assert.deepEqual(choicesOf(chef),{picks:{basil:'maybe'},hearts:{basil:['purple']}})
  const saved=[{row:'basil',name:'Basil',answer:'maybe',varieties:[{id:'purple',name:'Purple'}]}]
  // Only an answer changed here is due. An answer changed and changed back is due again.
  assert.ok(choicesDue(chef,''))
  const told=answersIn(chef), changed={...chef,picks:{...chef.picks,basil:'no'}}
  assert.ok(!choicesDue(chef,told))
  assert.ok(choicesDue(changed,told))
  assert.ok(choicesDue(chef,answersIn(changed)))
  assert.ok(!choicesDue({...changed,retaking:true},told))
  // Unpicking the last crop is told to a farm that holds a pick, and to no other. Its favorites go with it.
  const {tapPick}=mod.exports
  const none={status:'done',step:0,picks:{},hearts:{},requests:[],batches:[]}
  const one=tapPick({...none,hearts:{basil:['purple']}},'basil')
  assert.deepEqual([one.picks,one.hearts],[{basil:'yes'},{basil:['purple']}])
  const off=tapPick(one,'basil')
  assert.deepEqual([off.picks,off.hearts],[{},{}])
  assert.ok(choicesDue(off,answersIn(one)))
  assert.ok(!choicesDue(off,answersIn(off)))
  assert.ok(!choicesDue(off,''))
  // A sheet that loses a crop is not a change of answer.
  const other=structuredClone(sheet); other.crops[0].id='kale'
  mount(readPublished({sheet:other}),[])
  assert.ok(!choicesDue(chef,told))
  mount(readPublished({sheet}),[])
  // An older browser never overwrites what the farm already holds, and tells a farm that holds nothing.
  assert.equal(alreadyTold(chef,saved),told)
  assert.equal(alreadyTold(chef,null),'')
  assert.equal(alreadyTold({...chef,status:'picking'},saved),'')
  const empty={status:'new',step:0,picks:{},hearts:{},requests:[],batches:[]}
  const back=withChoices(empty,saved)
  assert.equal(back.status,'done')
  assert.deepEqual([back.picks,back.hearts],[{basil:'maybe'},{basil:['purple']}])
  assert.equal(withChoices(empty,null),empty)
  const own={...empty,status:'picking',picks:{basil:'no'}}
  assert.equal(withChoices(own,saved),own)
}

// After the interview a chef sees the season with their own crops. A calendar never opens on a month that is over.
{
  const {initialCalendar,landing,deliveryOpen}=mod.exports
  const long=structuredClone(sheet)
  long.mondays=Array.from({length:9},(_,i)=>new Date(Date.UTC(2027,6,5)+i*604800000).toISOString().slice(0,10))
  long.crops=[{...long.crops[0],weekly:[4,4,4,4,4,4,4,4,4],varieties:[]},{...long.crops[0],id:'kale',name:'Kale',weekly:[2,2,2,2,2,2,2,2,2],varieties:[]}]
  mount(readPublished({sheet:long}),[])
  const chef={status:'done',step:0,picks:{basil:'maybe',kale:'no'},hearts:{},requests:[],batches:[]}
  assert.deepEqual([landing(chef).calendar.mode,landing(chef).calendar.scope],['Season','My picks'])
  assert.equal(landing({...chef,picks:{basil:'yes'}}).calendar.scope,'All')          // skipped ahead
  assert.equal(landing({...chef,picks:{basil:'no',kale:'no'}}).calendar.scope,'All')  // nothing chosen
  const on=(day,calendar)=>initialCalendar({...chef,calendar},new Date(day+'T12:00:00'))
  assert.deepEqual([on('2026-12-21').mode,on('2026-12-21').mi],['Season',0])
  assert.equal(on('2027-08-18').mi,1)
  assert.equal(on('2027-08-18',{mode:'Month',month:'2027-6',scope:'All'}).mi,1)
  assert.equal(on('2027-07-20',{mode:'Month',month:'2027-7',scope:'All'}).mi,1)       // a month ahead is kept
  assert.equal(on('2027-07-20',{mode:'Month',scope:'My plan'}).scope,'My picks')
  assert.equal(on('2027-08-18',{mode:'Weekly',focus:0}).focus,4)
  assert.equal(on('2027-07-20',{mode:'Weekly',focus:5}).focus,5)
  assert.ok(!deliveryOpen(new Date('2026-12-21T12:00:00')))
  assert.ok(deliveryOpen(new Date('2027-06-22T12:00:00'))&&deliveryOpen(new Date('2027-11-01T12:00:00')))
}

// A chef reads the variety, not the seed packet. Ids and photos stay the farm's.
{
  const {chefName,chefNames,nameVarieties,forChef,usualWeek}=mod.exports
  assert.deepEqual(['Bean Dawson Seed','Katrina Mini Cucumber Seed | Non-Treated','Katrina Mini Cucumber Seed | Non-Treated | Paramount',
    'Expertise Salanova – Hydroponic Green Sw','Renee Prospera Active DMR','Rouge Seeds | Organic'].map(chefName),
    ['Dawson','Katrina','Katrina','Salanova Green Sweet Crisp','Renee Prospera','Rouge'])
  for(const label of ['Red Long of Tropea','Samurai 252','Super Sugar Snap','Rosé','French Breakfast','Seedless Star','Seed','| odd'])assert.equal(chefName(label),label)
  assert.deepEqual(chefNames(['Dawson','Bean Dawson Seed','Affirmed']),['Dawson','Bean Dawson Seed','Affirmed'])
  const list=[{id:'k',name:'Chameleon Kale',photo:'v_chameleon',weeks:[1]}]
  assert.deepEqual(nameVarieties(list),[{...list[0],name:'Chameleon'}])
  assert.equal(list[0].name,'Chameleon Kale')
  const menu=forChef({weeks:[{week:'w',items:[{row:'kale',name:'Kale',varieties:[{id:'k',name:'Chameleon Kale'}]}]}],
    orders:[{id:'o',lines:[{name:'Cucumbers',variety:'Cucumber Snack Seed',amount:1},{variety:'',amount:2}]}]})
  assert.deepEqual(menu.weeks[0].items[0].varieties,[{id:'k',name:'Chameleon'}])
  assert.deepEqual(menu.orders[0].lines.map(l=>l.variety),['Snack',''])
  assert.ok(!('orders' in forChef({weeks:[]})))
  // Two that would both read Katrina keep the farm's label, on the menu and on a receipt alike.
  const twin=['Katrina Mini Cucumber Seed | Non-Treated','Katrina Mini Cucumber Seed | Paramount']
  const both=forChef({weeks:[{week:'w',items:[{row:'cucumber',name:'Cucumbers',varieties:twin.map((name,i)=>({id:'k'+i,name}))}]}],
    orders:[{id:'o',lines:[{name:'Cucumbers',variety:twin[1]},{name:'Kale',variety:'Chameleon Kale'}]}]})
  assert.deepEqual(both.weeks[0].items[0].varieties.map(v=>v.name),twin)
  assert.deepEqual(both.orders[0].lines.map(l=>l.variety),[twin[1],'Chameleon'])
  // Season shows one week a chef could really ask for, not the month added up.
  const week=(...n)=>usualWeek(n.map(n=>({n})),{weeks:n.map((_,i)=>i)})
  assert.deepEqual([week(3,3,3,3,3),week(0,11,32,52),week(2.5,2.5,0),week(12),week(0,0),week(6,21)],[3,32,2.5,12,0,6])
}

// Only what the farm has received counts as sent.
{
  const {unsent,sendItems}=mod.exports
  mount(sheet,[])
  const draft={requests:[mix]}
  assert.ok(!unsent({requests:[]}))
  assert.ok(unsent(draft))
  const receipt={id:'r',at:'2027-01-01',items:sendItems([mix])}
  assert.ok(!unsent({...draft,receipt}))
  assert.ok(unsent({requests:[{...mix,amount:2}],receipt}))
  assert.ok(unsent({requests:[],receipt}))
  assert.ok(!unsent({requests:[],receipt:{...receipt,items:[]}}))
}

// Season planning: the list a chef sends, in the words the farm reads.
{
  const {wishCrop,cropName,listNotes,listWaiting,listWords,readList}=mod.exports
  assert.deepEqual(['Micro -  Purple Basil','Micro · Pea shoots','Strawberry (day-neutral)','Salad mix (baby)','Beets'].map(cropName),['Purple Basil','Pea shoots','Strawberries','Baby salad mix','Beets'])
  const crop=(name,kind,photo,varieties=[])=>wishCrop({name,kind,photo,varieties,scheduled:true})
  const crops=[crop('Lettuce','veg','lettuce',['Gatsbi','Codex Salanova® – Hydroponic Red Sweet Crisp']),crop('Micro · Arugula','micro','m_micro_arugula'),crop('Arugula','veg','arugula')]
  assert.deepEqual(crops.map(c=>c.food),['Lettuce','Arugula microgreens','Arugula'])
  assert.deepEqual(crops.map(c=>c.group),['Leafy greens','Microgreens','Leafy greens'])
  assert.deepEqual(crops[0].varieties,['Gatsbi','Salanova Red Sweet Crisp'])
  // A variety shows its own picture or none, never one of another variety.
  mount(sheet,['v_gatsbi','lettuce'])
  assert.deepEqual(crop('Lettuce','veg','lettuce',['Danstar','Gatsbi']).shots,['','v_gatsbi'])
  const wish={on:true,varieties:['Gatsbi'],amount:'24',unit:'heads',months:[5,6,7,9],note:'small  heads'}
  const list={picks:{[crops[0].key]:wish,[crops[1].key]:{...wish,on:false}},note:'',sent:null}
  assert.ok(!listWaiting(readList(null),crops))
  assert.ok(listWaiting(list,crops))
  assert.deepEqual(listNotes(list,crops),['Season planning · 1 crop\nLettuce · 24 heads a week · Jun – Aug, Oct · Gatsbi · small heads'])
  const sent={...list,sent:listWords(list,crops)}
  assert.ok(!listWaiting(sent,crops))
  assert.ok(listWaiting({...sent,note:'Okra?'},crops))
  assert.match(listNotes({...sent,note:'Okra?'},crops)[0],/replaces my earlier list/)
  assert.deepEqual(listNotes({...sent,picks:{}},crops),['Season planning · Please drop my earlier list.'])
  // A long list goes in as many notes as it needs, none over what the service takes, no crop lost or cut.
  const many=Array.from({length:70},(_,i)=>crop('Crop number '+i,'veg','x'+i,['Gatsbi','Teton']))
  const big={picks:Object.fromEntries(many.map(c=>[c.key,{...wish,note:'n'.repeat(160)}])),note:'z'.repeat(1000),sent:'before'}
  const notes=listNotes(big,many)
  assert.ok(notes.length>1&&notes.every(n=>n.length<=1500))
  assert.ok(many.every(c=>notes.join('\n').split('\n').filter(line=>line.startsWith(c.food+' · ')).length===1))
  assert.deepEqual(readList(JSON.stringify(sent)),{...sent,picks:sent.picks})
  // A second device reads the kitchen's list back from the farm's notes, whole, and a new send replaces it.
  const {listFrom}=mod.exports,as=(...texts)=>texts.map(text=>({side:'chef',planning:true,text})),on=l=>Object.fromEntries(Object.entries(l.picks).filter(([,w])=>w.on))
  const full={picks:{[crops[0].key]:{...wish,amount:'1',varieties:crops[0].varieties,note:'for the bar · small'},[crops[1].key]:{on:true,varieties:[],amount:'2.5',unit:'trays',months:[],note:''},
    [crops[2].key]:{on:true,varieties:[],amount:'',unit:'lb',months:[0],note:''}},note:'Okra?\nMenu changes in June',sent:null}
  assert.match(listNotes(full,crops)[0],/Lettuce · 1 head a week · /)
  const back=listFrom([...as(...listNotes(sent,crops)),...as(...listNotes(full,crops)),{side:'farm',text:'Season planning · 9 crops\nArugula'},...as('Can you do ramps?')],crops)
  assert.deepEqual(on(back),full.picks);assert.equal(back.note,full.note);assert.ok(!listWaiting(back,crops))
  assert.match(listNotes({...back,note:''},crops)[0],/replaces my earlier list/)
  const parts=listFrom(as(...notes),many);assert.deepEqual(parts.picks,big.picks);assert.equal(parts.note,big.note)
  assert.deepEqual(listFrom(as(...listNotes(sent,crops),...notes.slice(0,-1)),[...crops,...many]).sent,sent.sent)
  assert.deepEqual(listFrom(as('Season planning · Please drop my earlier list.'),crops),{picks:{},note:'',sent:''})
  assert.equal(listFrom([],crops),null)
  // Picks made on a laptop that never sent join the list the phone sent. Changes made after sending stand, and replace it.
  const {startList}=mod.exports,held=as(...listNotes(sent,crops)),only={picks:{[crops[2].key]:{...full.picks[crops[2].key]}},note:'',sent:null}
  const joined=startList(only,held,crops)
  assert.deepEqual(Object.keys(on(joined)).sort(),[crops[0].key,crops[2].key].sort())
  assert.match(listNotes(joined,crops)[0],/2 crops · replaces my earlier list/)
  assert.ok(!listWaiting(startList(readList(null),held,crops),crops))
  const edited=startList({...only,sent:'Arugula'},held,crops)
  assert.deepEqual([Object.keys(on(edited)),edited.sent],[[crops[2].key],sent.sent])
  assert.equal(startList(only,[],crops),only)
  assert.ok(!listWaiting(readList(JSON.stringify({...full,sent:listWords(full,crops).replace('1 head ','1 heads ')})),crops))
  assert.deepEqual([readList('{'),readList('[]'),readList('{"picks":3}')].map(l=>l.picks),[{},{},{}])
}
