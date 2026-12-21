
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

function field() {
  const f=fixture();
  let stamp='one';
  const base='https://example.test/';
  f.app.sync=()=>({chefOrigin:()=>base,chefBase:()=>stamp});
  f.app.linkService=()=>({base,key:'test'});
  const source={app:f.app,F:f.F,base};
  const draft=(id='basket',basis='total',amount=6)=>ui.basketDraft(source,f.g,f.options[0],amount,1,basis,id,day);
  return {...f,source,draft,set:t=>{stamp=t;}};
}
test('the spoken basis determines whether six pounds includes culls',()=>{
  assert.deepEqual(ui.basketWeights('lb',6,1,'total'),{marketable:5,culls:1});
  assert.deepEqual(ui.basketWeights('lb',6,1,'marketable'),{marketable:6,culls:1});
  assert.deepEqual(ui.basketWeights('lb',1.2,.1,'total'),{marketable:1.1,culls:.1});
  for (const input of [['lb',5,1,''],['lb',1,2,'total'],['head',2.1,1,'total'],['lb',-1,1,'total']]) {
    assert.equal(ui.basketWeights(...input),null);
  }
});
test('a lost reply reuses the same verified entry, a distinct equal basket needs a new ID',()=>{
  const {app,picks,draft,source,set}=field();
  const a=draft();
  const record=app.recordHarvest;
  app.recordHarvest=e=>{
    record(e);
    throw Error('Reply lost');
  };
  assert.equal(ui.commitBasket(source,a,day).status,'local');
  set(null);
  assert.deepEqual(ui.commitBasket(source,a,day),{id:'basket',status:'local'});
  assert.equal(ui.commitBasket(source,{...a,marketable:6},day).status,'conflict');
  assert.equal(picks.length,1);
  set('two');
  assert.equal(ui.commitBasket(source,draft('another'),day).status,'local');
  assert.equal(picks.length,2);
  assert.equal(ui.harvestOf(app,source.F)[0].picked,10000);
});
test('offline, changed plan, changed planting, wrong farm or date leaves the draft unsaved',()=>{
  const {source,draft,picks,set,rows}=field();
  const a=draft();
  set(null);
  assert.equal(ui.commitBasket(source,a,day).status,'draft');
  const offline=draft();
  set('two');
  for(const d of [a,offline]) assert.equal(ui.commitBasket(source,d,day).status,'draft');
  const next=draft();
  assert.equal(ui.commitBasket(source,next,'2027-08-13').status,'draft');
  assert.equal(ui.commitBasket({...source,base:'https://other.test/'},next,day).status,'conflict');
  rows[0].plantings[0].p.bedId='changed';
  assert.equal(ui.commitBasket(source,next,day).status,'draft');
  assert.equal(picks.length,0);
});
test('four and three ordered, five good after culls, speak only after a fresh matching view',async()=>{
  const {source,draft,set,picks}=field();
  const d=draft();
  const a={...order,lines:[{...line,requested:4000}]};
  const b={...order,key:'b',lines:[{...line,requested:3000}]};
  const view={orders:[a,b],revision:8,stock:[{...stock,picked:5000,held:0,free:5000}]};
  const read=async()=>view;
  ui.commitBasket(source,d,day);
  for(const stale of ['one',null]){
    set(stale);
    assert.equal((await ui.refreshBasket(source,d,()=>assert.fail())).status,'local');
  }
  set('two');
  const report=await ui.refreshBasket(source,d,read);
  assert.deepEqual([report.stamp,report.revision,report.need,report.free],['two',8,2000,5000]);
  a.state='reserved';
  Object.assign(view.stock[0],{free:1000,held:4000});
  assert.equal((await ui.refreshBasket(source,d,read)).need,2000);
  assert.equal((await ui.refreshBasket(source,d,async()=>{set('three');return view;})).status,'local');
  view.stock[0].picked=4000;
  assert.equal((await ui.refreshBasket(source,d,read)).status,'local');
  picks.length=0;
  assert.equal((await ui.refreshBasket(source,d,read)).status,'conflict');
  Object.assign(view.stock[0],{picked:0,free:-4000});
  assert.equal(ui.pickTotals(view)[0].need,7000);
  b.state='declined';
  assert.equal(ui.pickTotals(view)[0].need,4000);
  assert.deepEqual(ui.uncovered(view)[0].orders.map(o=>o.key),['a']);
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

function harvestHost() {
  let html='', buttons=new Map(), forms=[];
  const makeEl=(tag,attrs={})=>{
    const el={
      tag,attrs:{...attrs},dataset:{},textContent:'',hidden:'hidden' in attrs,disabled:'disabled' in attrs,
      value:attrs.value ?? '',
      get valueAsNumber(){ return this.value==='' ? NaN : Number(this.value); },
      setAttribute:(k,v)=>{ el.attrs[k]=String(v); },
      getAttribute:k=>el.attrs[k] ?? null,
      hasAttribute:k=>k in el.attrs,
      closest:sel=>{
        const m=sel.match(/^\[data-([a-z-]+)\]$/);
        if (m && Object.hasOwn(el.dataset,m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase()))) return el;
        return null;
      }
    };
    for (const [k,v] of Object.entries(attrs)) {
      if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;
    }
    return el;
  };
  const parse=markup=>{
    buttons=new Map();
    forms=[];
    for (const m of markup.matchAll(/<button\b([^>]*)>/g)) {
      const attrs={};
      for (const a of m[1].matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) attrs[a[1]]=a[2] ?? '';
      const el=makeEl('button',attrs);
      if (attrs['data-go']) buttons.set(`[data-go="${attrs['data-go']}"]`,el);
    }
    for (const m of markup.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)) {
      const fAttrs={};
      for (const a of m[1].matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) fAttrs[a[1]]=a[2] ?? '';
      const form=makeEl('form',fAttrs);
      const inputMatch=m[2].match(/<input\b([^>]*)>/);
      const inputAttrs={};
      if (inputMatch) for (const a of inputMatch[1].matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) inputAttrs[a[1]]=a[2] ?? '';
      const inputEl=makeEl('input',inputAttrs);
      const selectEl=makeEl('select',{value:'Farm stand'});
      selectEl.value='Farm stand';
      form.querySelector=sel=>sel==='input'?inputEl:sel==='select'?selectEl:null;
      forms.push(form);
    }
  };
  return {
    inert:false,isConnected:true,classList:{ add(){} },
    closest:()=>null,
    get innerHTML(){ return html; },
    set innerHTML(v){ html=String(v); parse(html); },
    querySelector:sel=>buttons.get(sel) || forms.find(f=>sel===`[data-stock="${f.dataset.stock}"]`) || null,
    querySelectorAll:sel=>sel==='form[data-stock]' ? forms : []
  };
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
  });
  host.onclick({target:host.querySelector('[data-go="stock"]')});
  const beetForm=host.querySelector('[data-stock="0"]');
  const tomForm=host.querySelector('[data-stock="1"]');
  assert.equal(beetForm.querySelector('input').getAttribute('min'),'1');
  assert.equal(beetForm.querySelector('input').getAttribute('step'),'1');
  assert.equal(beetForm.querySelector('input').getAttribute('inputmode'),'numeric');
  assert.equal(tomForm.querySelector('input').getAttribute('min'),'0.001');
  assert.equal(tomForm.querySelector('input').getAttribute('step'),'0.001');
  assert.equal(tomForm.querySelector('input').getAttribute('inputmode'),'decimal');

  const beforeSubmit=calls.length;
  beetForm.querySelector('input').value='0.5';
  await host.onsubmit({preventDefault(){},target:beetForm});
  assert.equal(calls.length,beforeSubmit);
  assert.match(host.innerHTML,/Restaurant orders/);
  assert.match(host.innerHTML,/Marketable harvest/);
  assert.match(host.innerHTML,/Check the amount and selling unit\./);

  const freshBeetForm=host.querySelector('[data-stock="0"]');
  freshBeetForm.querySelector('input').value='2';
  failNext=Error('Check the amount and selling unit.');
  await host.onsubmit({preventDefault(){},target:freshBeetForm});
  assert.equal(calls.length,beforeSubmit+1);
  assert.match(host.innerHTML,/Restaurant orders/);
  assert.match(host.innerHTML,/fo-tabs/);
  assert.match(host.innerHTML,/Marketable harvest/);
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
  const source={app:{state:{engine:eng}},F:{kept:()=>({rows:forecastRows})}};
  const celeriacStock={row:celeriacId,sku:celeriacId+'|each',unit:'each',week:'2027-07-12',picked:8000,held:0,out:0,other:0,free:8000};
  const beetStock={row:'beet',sku:'beet|bunch',unit:'bunch',week:'2027-07-12',picked:10000,held:0,out:0,other:0,free:10000};
  const secondUnitStock={row:'tom__lb',sku:'tom|lb',unit:'lb',week:'2027-07-12',picked:5000,held:0,out:0,other:0,free:5000};
  const customSecondUnitNoSku={row:celeriacId+'__lb',unit:'lb',week:'2027-07-12',picked:0,held:0,out:0,other:2000,free:-2000};
  const thingStock={row:'zinnia_bouquet',unit:'bunch',week:'2027-07-12',picked:0,held:0,out:0,other:1000,free:-1000};
  const microStock={row:'micro_pea',sku:'micro|tray|pea',unit:'tray',week:'2027-07-12',picked:3000,held:0,out:0,other:0,free:3000};
  const view={revision:1,orders:[],stock:[celeriacStock,beetStock,secondUnitStock,customSecondUnitNoSku,thingStock,microStock],mode:'sandbox'};

  const host=harvestHost();
  await ui.mount(host,async ()=>structuredClone(view),source);
  host.onclick({target:host.querySelector('[data-go="stock"]')});
  assert.match(host.innerHTML,/Celeriac · /);
  assert.match(host.innerHTML,/Beets · /);
  assert.match(host.innerHTML,/Tomatoes · /);
  assert.match(host.innerHTML,/Pea shoots · /);
  assert.doesNotMatch(host.innerHTML,/98bd921f-195b-4d3e-8455-7cb7bde87361/);
  assert.doesNotMatch(host.innerHTML,/>beet · /);
  assert.doesNotMatch(host.innerHTML,/tom  lb/);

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

