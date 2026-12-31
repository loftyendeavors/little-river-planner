
import test from 'node:test';
import assert from 'node:assert/strict';
import ui from '../js/orders.js';
import keeping from '../js/keeping.js';
import orderStock from '../js/orderstock.js';
import forecast from '../js/forecast.js';
Object.assign(globalThis,{LRFKeeping:keeping,LRFOrderStock:orderStock});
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
  const rows=[{key:'tom|lb',cropId:'tom',unit:'lb',plantings:['A','B'].map(id=>({p:{id,cropId:'tom'}}))}];
  const F={useOf:(eng,p)=>({personal:p.id==='B'}),kept:()=>({rows})};
  const app={state:{engine:{planting:id=>rows[0].plantings.find(x=>x.p.id===id)?.p}},harvestEntries:()=>picks};
  return {picks,rows,F,app};
}

test('a row of the book names one product of the plan, or none where two would do',()=>{
  const {rows,F,app}=fixture();
  assert.deepEqual(ui.productOf(app,F,line),{cropId:'tom',unit:'lb',thing:''});
  assert.equal(ui.productOf(app,F,{...line,unit:'head'}),null);
  rows.push({...rows[0]});
  assert.equal(ui.productOf(app,F,line),null);
});

test('a harvest feeds coverage, leaving culls and what is for the farm\'s own table out',()=>{
  const {picks,F,app}=fixture();
  picks.push({plantingId:'A',cropId:'tom',unit:'lb',date:day,marketable:6.25,culls:2},{plantingId:'B',cropId:'tom',unit:'lb',date:day,marketable:3,culls:0});
  assert.deepEqual(ui.harvestOf(app,F).map(x=>x.picked),[6250]);
});

test('a flower picked for sale and no longer grown for sale is still a flower, so its item takes the flowers\' account',()=>{
  const {picks,rows,F,app}=fixture(), crops={tom:{id:'tom',name:'Tomato'},zin:{id:'zin',name:'Zinnia'}};
  Object.assign(app.state.engine,{crop:id=>crops[id],unitOf:c=>c.id==='zin'?'stem':'lb'});
  rows[0].group='produce';
  F.groupOf=forecast.groupOf;
  picks.push({plantingId:'gone',cropId:'zin',unit:'stem',date:day,marketable:20,use:'commercial'});
  assert.deepEqual(ui.soldAs(app,F).map(x=>[x.sku,x.kind]),[['tom|lb','veg'],['zin|stem','flower']]);
});

test('a day\'s orders as the farm\'s products count a picking made since the book was read, once',()=>{
  const {picks,F,app}=fixture();
  const crate={...order,state:'reserved',planned:true,lines:[{...line,approved:12000,variety:'Red'}]};
  const book={orders:[crate],stock:[{...stock,row:'tom',picked:4000,byDay:{[day]:{demand:12000,stock:4000}}}]};
  picks.push({plantingId:'A',cropId:'tom',unit:'lb',date:day,marketable:4,culls:0});
  assert.deepEqual([...ui.wanted(book,day,{app,F})],[['tom|lb',{name:line.name,unit:'lb',total:12,need:8,kitchens:[{name:'Kitchen A',amount:12,note:'Red'}]}]]);
  picks.push({plantingId:'A',cropId:'tom',unit:'lb',date:day,marketable:5,culls:0});
  assert.equal(ui.wanted(book,day,{app,F}).get('tom|lb').need,3);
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

test('delivery progress counts each crate once and never adds a declined order',()=>{
  const one=(state,n,extra={})=>({...order,state,lines:[{...line,requested:12000,approved:n,cents:200}],...extra});
  const d=ui.deliveryDays({orders:[one('pending',12000),one('reserved',9000),one('final',6000),
    one('final',8000,{dispatchedAt:7}),one('declined',7000),one('reserved',5000,{day:'2027-08-13'})]});
  assert.equal(d.length,2);
  assert.deepEqual([d[0].pending,d[0].reserved,d[0].ready,d[0].sent,d[0].cents],[1,1,1,1,7000]);
  assert.equal(d[1].cents,1000);
});

test('use quarter pounds when practical, keeping small harvests and exact weights',()=>{
  const parts = [8000,8000,12000].map(amount=>({amount}));
  assert.deepEqual(ui.shareAvailable(parts,18000,'lb'),[5250,5000,7750]);
  assert.deepEqual(ui.shareAvailable(parts,250,'lb'),[72,71,107]);
  assert.equal(ui.shareAvailable(parts,7654,'lb').reduce((a,b)=>a+b),7654);
});

test('a draft weight stays distinct from the reservation across packing views',()=>{
  const crate={...order,state:'reserved',lines:[
    {...line,approved:8000,cents:200},{unit:'head',requested:3000,approved:1000,cents:275}
  ]};
  const edits=[{value:'7.125',checked:true},{value:'1',checked:true}];
  assert.deepEqual(ui.crateDraft(crate,edits),{amounts:[7125,1000],amount:1700,changed:true,checked:2});
  assert.equal(crate.lines[0].approved,8000);
  assert.equal(ui.crateDraft(crate,[{value:'8.25'},edits[1]]).amount,null);
  assert.equal(ui.crateDraft(crate,[edits[0],{value:'0.5'}]).amount,null);
  assert.equal(ui.crateDraft(crate,[{value:''},edits[1]]).amount,null);
  assert.equal(ui.crateDraft(crate,[{value:'8'},edits[1]]).amount,1875);
  assert.equal(ui.crateDraft(crate,null),null);
});
test('only a change to weekly supply or the relevant requests invalidates a manual split',()=>{
  const [g]=ui.pickTotals({orders:[order,{...order,key:'b'}],stock:[stock]});
  const initial=ui.splitStamp(g);
  assert.equal(ui.splitStamp({...g,parts:[...g.parts].reverse()}),initial);
  assert.notEqual(ui.splitStamp({...g,free:5000}),initial);
  assert.notEqual(ui.splitStamp({...g,parts:g.parts.slice(0,1)}),initial);
  assert.notEqual(ui.splitStamp({...g,week:'2027-08-16'}),initial);
});

// The page itself is walked in a real browser by tests/orders_check.py. This host only takes a press and a form.
function harvestHost() {
  const host={inert:false,isConnected:true,innerHTML:'',classList:{ add(){} },closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[]};
  host.press=(go,more={})=>host.onclick({target:{closest:()=>({dataset:{go,...more},disabled:false})}});
  host.submit=(stock,value)=>host.onsubmit({preventDefault(){},target:{dataset:{stock},querySelector:()=>({value})}});
  return host;
}

test('Record other use enforces whole numbers for counted units and keeps Orders intact on HTTP 400 (#925)', async () => {
  const beet={row:'beet',sku:'beet|bunch',unit:'bunch',week,picked:10000,held:0,out:0,other:0,free:10000};
  const tom={row:'tom',sku:'tom|lb',unit:'lb',week,picked:7500,held:0,out:0,other:0,free:7500};
  const view={revision:1,orders:[],stock:[beet,tom],mode:'sandbox'};
  const calls=[];
  let failNext=null;
  const host=harvestHost();
  await ui.mount(host,async input=>{
    calls.push(input);
    if (failNext) { const err=failNext; failNext=null; throw err; }
    return structuredClone(view);
  },{app:{state:{engine:{crop:()=>null,planting:()=>null}},harvestEntries:()=>[]},F:{kept:()=>({rows:[]})}});
  host.press('stock');
  host.press('use',{index:'0'});
  const before=calls.length;
  await host.submit('0','0.5');
  assert.equal(calls.length,before);
  assert.match(host.innerHTML,/Enter a whole number up to 10\./);

  failNext=Error('Check the amount and selling unit.');
  await host.submit('0','2');
  assert.equal(calls.length,before+1);
  assert.equal(calls.at(-1).amount,2000);
  assert.match(host.innerHTML,/np-iv-list/);
  assert.match(host.innerHTML,/Other use/);
  assert.match(host.innerHTML,/Check the amount and selling unit\./);

  assert.deepEqual(ui.otherUseConstraints(beet),{weight:false,min:'1',step:'1',max:'10',inputmode:'numeric'});
  assert.deepEqual(ui.otherUseConstraints(tom),{weight:true,min:'0.001',step:'0.001',max:'7.5',inputmode:'decimal'});
  assert.equal(ui.otherUseAmount(beet,'0.5'),null);
  assert.equal(ui.otherUseAmount(beet,'2'),2000);
  assert.equal(ui.otherUseAmount(beet,'11'),null);
  assert.equal(ui.otherUseAmount(beet,'0'),null);
  assert.equal(ui.otherUseAmount(tom,'0.5'),500);
  assert.equal(ui.otherUseAmount(tom,'0.125'),125);
  assert.equal(ui.otherUseAmount(tom,'0.1234'),null);
  assert.equal(ui.otherUseAmount({unit:'oz',free:2000},'1.5'),1500);
});

test('Marketable harvest and uncovered stock resolve planner crop names instead of raw IDs or UUIDs (#924)', async () => {
  const celeriacId='c_98bd921f-195b-4d3e-8455-7cb7bde87361';
  const crops={
    [celeriacId]:{id:celeriacId,name:'Celeriac'},
    beet:{id:'beet',name:'Beets'},
    tom:{id:'tom',name:'Tomatoes'},
    zinnia:{id:'zinnia',name:'Zinnias'},
    micro:{id:'micro',name:'Micro · Pea shoots',micro:true}
  };
  const eng={
    crop:id=>crops[id] || null,
    unitOf:c=>c.id==='tom'?'each':'bunch',
    thingsOf:id=>id==='zinnia'?[{id:'bouquet',name:'Bouquet'}]:[]
  };
  const forecastRows=[
    {cropId:celeriacId,unit:'each',name:'Celeriac'},
    {cropId:'beet',unit:'bunch',name:'Beets'},
    {cropId:'tom',unit:'lb',name:'Tomatoes'},
    {cropId:'micro',thing:'pea',unit:'tray',name:'Pea shoots'}
  ];
  const source={app:{state:{engine:eng},harvestEntries:()=>[]},F:{kept:()=>({rows:forecastRows})}};
  const celeriacStock={row:celeriacId,sku:celeriacId+'|each',unit:'each',week:'2027-07-12',picked:8000,held:0,out:0,other:0,free:8000};
  const beetStock={row:'beet',sku:'beet|bunch',unit:'bunch',week:'2027-07-12',picked:10000,held:0,out:0,other:0,free:10000};
  const secondUnitStock={row:'tom__lb',sku:'tom|lb',unit:'lb',week:'2027-07-12',picked:5000,held:0,out:0,other:0,free:5000};
  const customSecondUnitNoSku={row:celeriacId+'__lb',unit:'lb',week:'2027-07-12',picked:0,held:0,out:0,other:2000,free:-2000};
  const thingStock={row:'zinnia_bouquet',unit:'bunch',week:'2027-07-12',picked:0,held:0,out:0,other:1000,free:-1000};
  const microStock={row:'micro_pea',sku:'micro|tray|pea',unit:'tray',week:'2027-07-12',picked:3000,held:0,out:0,other:0,free:3000};
  const view={revision:1,orders:[],stock:[celeriacStock,beetStock,secondUnitStock,customSecondUnitNoSku,thingStock,microStock],mode:'sandbox'};

  const host=harvestHost();
  await ui.mount(host,async ()=>structuredClone(view),source);
  host.press('stock');
  for (const name of ['Celeriac','Beets','Tomatoes','Pea shoots']) assert.ok(host.innerHTML.includes('<span class="np-iv-nm"><b>'+name+'</b>'),name);
  assert.doesNotMatch(host.innerHTML,/<b>[^<]*98bd921f/);

  const deficits=ui.uncovered(view,source);
  assert.deepEqual(deficits.map(d=>d.name),['Celeriac','Zinnias · Bouquet']);
  const picks=ui.pickTotals(view,source);
  assert.deepEqual(picks.map(p=>p.name),['Celeriac','Zinnias · Bouquet']);

  assert.equal(ui.stockName(celeriacStock,view,source),'Celeriac');
  assert.equal(ui.stockName(beetStock,view,source),'Beets');
  assert.equal(ui.stockName(secondUnitStock,view,source),'Tomatoes');
  assert.equal(ui.stockName(customSecondUnitNoSku,view,source),'Celeriac');
  assert.equal(ui.stockName(thingStock,view,source),'Zinnias · Bouquet');
  assert.equal(ui.stockName(microStock,view,source),'Pea shoots');
  assert.equal(ui.stockName(secondUnitStock,{...view,orders:[{lines:[{row:'tom__lb',unit:'lb',name:'Field tomatoes'}]}]},source),'Field tomatoes');
});

test('the harvest sheet adds each approved crop once by kitchen and says what is left to pick that day',()=>{
  const crate=(name,state,lines,more={})=>({...order,name,key:name,state,lines,...more});
  const l=(approved,more={})=>({...line,requested:12000,approved,...more});
  const view={orders:[
    crate('B','reserved',[l(5000,{variant:'red',variety:'Red'}),l(2000)],{planned:true}),
    crate('A','final',[l(4000,{final:3500})]),
    crate('C','pending',[line]),
    crate('D','declined',[line]),
    crate('E','reserved',[l(9000)],{day:'2027-08-13',planned:true})
  ],stock:[{...stock,byDay:{[day]:{demand:7000,stock:1000},'2027-08-13':{demand:9000,stock:0}}}]};
  const sheet=ui.harvestSheet(view,day);
  assert.deepEqual(sheet.orders.map(o=>o.name),['A','B']);
  assert.equal(sheet.rows.length,1);
  assert.deepEqual([sheet.rows[0].total,sheet.rows[0].need],[10500,6000]);
  assert.deepEqual(sheet.rows[0].cells.map(c=>c.amount),[3500,7000]);
  assert.deepEqual(sheet.rows[0].cells[1].names,['Red']);
});

test('what is on hand for a crate counts its own hold once across two varieties',()=>{
  const lines=[{...line,approved:5000},{...line,variant:'red',approved:3000}];
  const s={...stock,free:1000,byDay:{[day]:{demand:8000,stock:6000}}};
  const crate={...order,state:'reserved',planned:true,lines};
  assert.deepEqual(ui.onHand({stock:[s]},crate,[5000,3000]),[7000,2000]);
  assert.deepEqual(ui.onHand({stock:[s]},{...crate,planned:false},[5000,3000]),[9000,4000]);
  assert.deepEqual(ui.onHand({stock:[s]},{...order,lines:[line,line]},[800,0]),[1000,200]);
  assert.deepEqual(ui.onHand({stock:[]},order,[1000]),[0]);
});
