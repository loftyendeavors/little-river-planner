
import test from 'node:test';
import assert from 'node:assert/strict';
import ui from '../js/orders.js';
const week='2027-08-09',day='2027-08-12';
const line={row:'tom',name:'Field tomatoes',unit:'lb',requested:12000};
const order={name:'Kitchen A',day,week,state:'pending',key:'a',lines:[line]};
const stock={week,row:line.row,unit:'lb',picked:12000,held:8000,free:4000};

test('one stock balance across kitchens, dates and varieties, independent weeks and units',()=>{
  const other={...order,day:'2027-08-13',key:'b',lines:[{...line,variant:'red',requested:2000}]};
  const more={...order,week:'2027-08-16',day:'2027-08-17'};
  const states=['declined','final','reserved'].map(state=>({...order,state}));
  const g=ui.pickTotals({orders:[more,other,order,...states],stock:[stock]});
  assert.deepEqual(g.map(x=>x.need),[10000,12000]);
  assert.deepEqual(g[0].parts.map(x=>x.key),['a','b']);
  assert.equal(ui.pickTotals({orders:[order],stock:[stock]})[0].need,8000);
  assert.equal(ui.pickTotals({orders:[order],stock:[{...stock,free:12500}]})[0].need,0);
  assert.equal(ui.pickTotals({orders:[order],stock:[{...stock,unit:'head'}]})[0].need,12000);
});

function fixture(){
  const picks=[];
  const rows=[{cropId:'tom',unit:'lb',plantings:['A','B','C'].map(id=>({p:{id,cropId:'tom',bedId:id,date:id==='C'?'2027-08-16':'2027-04-01'}}))}];
  const F={useOf:(eng,p)=>({personal:p.id==='B'}),kept:()=>({rows}),counted:u=>u!=='lb'};
  const app={state:{engine:{bedOf:id=>({id}),planting:id=>rows[0].plantings.find(x=>x.p.id===id)?.p}},
    bedLabel:b=>b.id,cropLabel:()=>line.name,harvestProducts:()=>[{thing:'',unit:'lb'}],
    harvestEntries:()=>picks,recordHarvest:entry=>{
      if(picks.some(x=>x.id===entry.id))return false;
      picks.push({...entry,cropId:'tom'});return true;
    }};
  const g={week,...line};
  const options=ui.pickSources(app,F,g,day);
  return {picks,rows,F,app,g,options};
}

test('only a current commercial planting in this week, rechecked after an edit',()=>{
  const {picks,rows,F,app,g,options}=fixture();
  assert.deepEqual(options.map(o=>o.plantingId),['A']);
  assert.deepEqual(ui.pickSources(app,F,g,'2027-08-16'),[]);
  assert.deepEqual(ui.pickSources(app,F,g,'2027-08-08'),[]);
  rows[0].plantings[0].p.bedId='moved';
  assert.equal(ui.savePick(app,F,g,options[0],8,0,'x',day),false);
  assert.equal(picks.length,0);
  rows.push({...rows[0]});
  assert.deepEqual(ui.pickSources(app,F,g,day),[]);
});

test('one normal planner commit feeds coverage, leaving culls out',()=>{
  const {picks,F,app,g,options}=fixture();
  const save=(n,c)=>ui.savePick(app,F,g,options[0],n,c,'id',day);
  assert.equal(save(0,0),false);
  assert.equal(save(1.0101,0),false);
  assert.equal(save(6.25,2),true);
  assert.equal(save(6.25,2),false);
  assert.equal(picks.length,1);
  assert.equal(picks[0].culls,2);
  assert.equal(ui.harvestOf(app,F)[0].picked,6250);
});

test('split preserves each unit, returns the exact available amount and caps each request',()=>{
  for (const unit of ['head','lb']) {
    const parts=[12000,8000,1000].map(amount=>({amount}));
    for (let free=-2000;free<=32000;free+=251) {
      const shares=ui.shareAvailable(parts,free,unit);
      const step=unit==='head'?1000:1;
      assert.equal(shares.reduce((a,b)=>a+b,0),Math.max(0,Math.min(21000,Math.floor(free/step)*step)));
      assert.ok(shares.every((n,i)=>n%step===0 && n<=parts[i].amount));
    }
  }
  assert.deepEqual(ui.shareAvailable([{amount:12000},{amount:8000}],15000,'lb'),[9000,6000]);
});

test('review accepts a manual split and rejects excess, wrong units and invalid inputs',()=>{
  const g={unit:'lb',parts:[{amount:12000},{amount:8000}],free:15000};
  assert.equal(ui.splitBalance(g,[10000,5000]),0);
  assert.equal(ui.splitBalance(g,[9000,5500]),500);
  assert.equal(ui.splitBalance(g,[10000,6000]),-1000);
  assert.equal(ui.splitBalance({...g,unit:'head'},[9500,5500]),null);
  for(const xs of [[0],[13000,2000],[-1,8000],[NaN,1000],[0.5,2000]]) assert.equal(ui.splitBalance(g,xs),null);
});
