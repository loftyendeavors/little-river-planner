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
