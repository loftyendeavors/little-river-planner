/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Shared Water dashboards, garden equipment, refill cards and fertilizer stock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, W = root.LRFWaterFeed, D = root.LRFDosatrons, V = root.LRFDosatronView, LT = root.LRFLabTests;
  const { h, s, num } = UI;
  let lastWateredGarden='', lens = 'This week', period = 'Today', fertilityView = 'Now', fertilityAll = false, gardenId = '', activeDialog, refreshSheet;
  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  // Water and feed is a part of the planner switched for the farm, in the plan (js/features.js, #342): off, its ways in are not
  // drawn, and nothing recorded is touched: the records stay in the plan and its backups, and come back when it is on again.
  const on = () => App.feature('water');
  /** Put the page's ways in (its tab) where the switch stands, and leave the page when it goes off. */
  function show() {
    const yes = on();
    const tab = document.querySelector('[data-view-btn="water"]');
    if (tab) tab.hidden = !yes;
    if (!yes) close();
    if (!yes && root.LRFClocksView) root.LRFClocksView.leave();
    if (!yes && App.state.view === 'water') App.setView(document.body.classList.contains('phone') ? 'sow' : 'map');
    if (!yes) {   // nothing of the part stays drawn while it is off
      for (const id of ['wfWrap', 'waterWeek']) document.getElementById(id)?.replaceChildren();
      root.LRFWaterWeekView?.leave();
    }
  }
  /**
   * The words of the bar that Water stands under: Houses while the farm has one, Field while it has ground outside. It is one page and one
   * week for the whole farm, and the word it was opened from says whose zones come first.
   */
  function wordsNow() {
    const eng = App.state.engine, houses = eng ? root.LRFCore.houseIds(eng) : [];
    const outside = !houses.length || allGardens().some(g => g.active !== false && !houses.includes(g.id));
    return [houses.length ? 'houses' : '', outside ? 'field' : ''].filter(Boolean);
  }
  /** The word it is open under: the one last pressed, or Field where neither was. */
  const wordNow = () => {
    const words = wordsNow();
    return words.includes(App.state.waterWord) ? App.state.waterWord : words.at(-1);
  };
  const allGardens = () => App.state.plan.gardens || [];
  const gardens = () => {
    const shows = App.shows();
    return allGardens().filter(g => g && g.active !== false && shows.garden(g));
  };
  const visibleBed = bed => {
    const eng = App.state.engine;
    const shows = App.shows(eng);
    if (!bed || bed.active === false || eng.isPool(bed) || !shows.bed(bed)) {
      return false;
    }
    const g = eng.gardenOf(bed);
    return !g || (g.active !== false && shows.garden(g));
  };
  const bedShort = bed => {
    if (!bed) {
      return '';
    }
    const eng = App.state.engine;
    if (eng.isSoilBed(bed)) {
      return 'Bed ' + String(bed.bed || bed.id);
    }
    if (eng.isTower(bed)) {
      return 'Tower ' + String(bed.bed || bed.id);
    }
    return String(bed.bed || bed.id);
  };
  const rows = (table, id) => W.values(book()[table]).filter(r => !id || r.gardenId === id);
  const button = (text, act, hook, primary) => h('button.btn' + (primary ? '.primary' : '.small'), { type: 'button', onclick: act, dataset: { hook } }, text);
  const line = (...children) => h('div.wf-line', children.flat(Infinity).map(c => typeof c === 'string' || typeof c === 'number' ? h('span',String(c)) : c));
  const note = text => h('p.wf-note', text);
  const bedNames = ids => ids.map(id => App.state.plan.beds.find(b => b.id === id)?.bed ?? id).join(', ');
  const duration = value => value==null?'Duration unknown':num(value,2)+' min';
  const quantity = (value, unit) => value == null ? 'Unknown' : num(value, 2) + ' ' + unit;
  const gardenName = id => allGardens().find(g => g.id === id)?.name || 'Former garden';
  const opts = list => list.map(r => [r.id, r.name]);
  const now = () => new Date().toISOString();
  const local = (date = new Date()) => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  const when = stamp => {
    const ok = typeof stamp === 'string' ? W.hasTime(stamp) : (stamp instanceof Date || typeof stamp === 'number') && Number.isFinite(+new Date(stamp));
    return ok ? new Date(stamp).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No time';
  };
  const whenInZone = (stamp, timeZone) => {
    try {
      return new Date(stamp).toLocaleString(undefined, {
        timeZone: timeZone || E.DEFAULT_TIME_ZONE,
        timeZoneName: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch {
      return when(stamp);
    }
  };
  const whenRecorded = raw => {
    const date = new Date(raw);
    if (!Number.isFinite(+date) || +date > Date.now() + 60000) throw Error('Enter the time the work actually happened, up to now.');
    return date.toISOString();
  };
  function save(next, label, undoBook) {
    const ok = App.saveWaterFeed(next, label, undoBook);
    if (ok) UI.toast(label, { label: 'Undo', run: App.undo });
    return ok;
  }
  function storeRow(table, row, label) { return save(W.put(book(), table, row), label); }
  function report(row, label) {
    const next = W.put(book(), 'reports', row);
    const undo = { ...next, voids: { ...next.voids, [row.id]: true } };
    if (!W.groups(book(),row.kind).some(g=>g.id===row.job)) undo.cancelled={...next.cancelled,[row.job]:true};
    return save(next, label, undo);
  }
  function close() { refreshSheet=null; root.LRFMeterView?.close?.(); if (activeDialog) { activeDialog.close(); activeDialog.remove(); activeDialog = null; } }
  function sheet(title, fields, action, submit, layout = '', dismiss=close, back=null) {
    close();
    const error = h('p.wf-error', { role: 'alert', hidden: true });
    const form = h('form.wf-form', { onsubmit: e => {
      e.preventDefault();
      try { const done = !submit || submit() !== false; if (done && activeDialog?.contains(form)) close(); }
      catch (ex) { error.textContent = ex.message; error.hidden = false; }
    } }, h('h2', title), fields, error, h('div.dialog-actions', back, submit ? button('Cancel', dismiss, 'wf-cancel') : null,
      h('button.btn.primary', { type: 'submit', dataset: { hook: 'wf-submit' } }, action)));
    form.addEventListener('input',()=>{error.hidden=true;});
    activeDialog = h('dialog.dialog.wf-sheet' + (layout ? '.' + layout : ''), { 'aria-label': title, oncancel: e => { e.preventDefault(); dismiss(); } }, form);
    document.body.append(activeDialog); activeDialog.showModal();
  }
  function field(label, value, type, options) {
    const control = options ? h('select.field', { 'aria-label': label }, options.map(([id, text]) => h('option', { value: id }, text))) :
      h('input.field', { type: type || 'text', step: type === 'number' ? 'any' : null, min: type === 'number' ? 0 : null, 'aria-label': label });
    control.value = value ?? '';
    return { control, el: h('label.wf-field', h('span', label), control), get: () => control.value };
  }
  function productForm(old = {}, afterSave) {
    const title = field('Product name', old.name), bag = field('Bag weight (lb)', old.bag, 'number');
    const analysis = ['N','P₂O₅','K₂O'].map((n,i) => field(n + ' on label (%)', old[['n','p','k'][i]], 'number'));
    sheet('Fertilizer product', [title.el, bag.el, line(analysis.map(f => f.el))], 'Save product', () => {
      const ok=storeRow('products', W.product(old.id || App.uid(), { name: title.get(), bag: bag.get(), n: analysis[0].get(), p: analysis[1].get(), k: analysis[2].get() }), 'Product saved'); if(ok && afterSave) afterSave(); return ok; });
  }
  function zoneForm(id, old = {}) {
    const title = field('Zone name', old.name);
    const flowPerHundred = field('Tape rating (gal/min per 100 ft)',old.tapeRate,'number'), lines=field('Tape lines per served bed',old.lines,'number');
    const rate = field('Rated flow (gal/min, optional)', old.tapeRate ? '' : old.rate, 'number');
    const controller=field('Hydrawise controller name',old.controller), station=field('Hunter station number',old.station,'number');
    const beds = App.state.plan.beds.filter(b => b.gardenId === id && b.active !== false);
    const scope = beds.map(b => [b.id, h('input', { type: 'checkbox', checked: (old.beds || []).includes(b.id) })]);
    sheet('Irrigation zone · ' + gardenName(id), [title.el, rate.el, h('details',{open:old.tapeRate!=null},h('summary','Calculate flow from bed tape'),line(flowPerHundred.el,lines.el)),
      h('details',{open:!!old.controller},h('summary','Hunter controller and station'),line(controller.el,station.el)),
      h('details', h('summary','Served beds'), note('Leave clear if the served beds are unknown.'), scope.map(([bid,c],i) => h('label.wf-choice', c, String(beds[i].bed || bid))))], 'Save equipment', () => {
      const common = { id: old.id || App.uid(), gardenId: id, name: W.name(title.get(), 'an equipment name'), beds: scope.filter(([,c])=>c.checked).map(([bid])=>bid) };
      const fromTape = flowPerHundred.get() !== '' || lines.get() !== '';
      if (fromTape && rate.get() !== '') throw Error('Choose one source for the zone flow: the total or the tape rating.');
      if (fromTape) W.tapeFlow(beds.filter(b=>common.beds.includes(b.id)),lines.get(),flowPerHundred.get());
      const flow = rate.get()==='' ? null : W.number(rate.get(),'rated flow',0.000001);
      const mapping=E.station(controller.get(),station.get());
      if(mapping.controller && rows('zones').some(z=>z.id!==common.id && z.controller?.toLowerCase()===mapping.controller.toLowerCase() && z.station===mapping.station)) throw Error('This controller and station already belong to another planner zone.');
      const limits = {};
      if (old.maxMinutes !== undefined) {
        limits.maxMinutes = old.maxMinutes;
      }
      if (old.maxRuns !== undefined) {
        limits.maxRuns = old.maxRuns;
      }
      return storeRow('zones',{...common,...mapping,...limits,rate:flow,tapeRate:fromTape?Number(flowPerHundred.get()):null,lines:fromTape?Number(lines.get()):null},'Zone saved');
    });
  }
  function readRatio(value) {
    return W.number(String(value).trim().replace(/^1\s*:\s*/,''),'the ratio on the Dosatron’s scale (for example 1:200)',1);
  }
  function library() {
    const products = rows('products');
    sheet('Fertilizers', [products.length ? h('div.wf-table-scroll',h('table.wf-grid-table',
        h('thead',h('tr',['Product','Bag',...nutrients.map(([,name])=>name),''].map(label=>h('th',{scope:'col'},label)))),
        h('tbody',products.map(p=>h('tr',h('th',{scope:'row'},p.name),h('td',p.bag?num(p.bag,2)+' lb':'—'),
          nutrients.map(([k])=>h('td',p[k]==null?'—':num(p[k],2)+'%')),h('td',button('Edit product',()=>productForm(p),'wf-edit-product'))))))):note('No fertilizers recorded.'),
      button('Add product',()=>productForm(),'wf-add-product')], 'Done', null, 'wf-wide');
  }
  function stockForm(p,kind) {
    const delivery=kind==='delivery', bags=field('Full bags','','number'), loose=field(p.bag?'Loose pounds':'Total pounds','','number');
    const opened=new Date(), shownTime=local(opened);
    const time=field('Received at',shownTime,'datetime-local'), ref=field('Delivery or invoice line reference (optional)','');
    const result=note('');
    function input() {
      return {bags:bags.get(),loose:loose.get(),at:delivery?(time.get()===shownTime?opened.toISOString():whenRecorded(time.get())):now(),entered:now(),reference:delivery?ref.get():''};
    }
    function refresh() {
      try {const row=W.stockEntry(p,kind,input());result.textContent=(delivery?'Receiving ':'Shelf count ')+num(row.items[p.id].lb,3)+' lb';}
      catch {result.textContent='';}
    }
    for(const f of [bags,loose,time]) f.control.addEventListener('input',refresh);
    sheet((delivery?'Receive delivery':'Count shelf')+' · '+p.name,[
      note(p.bag?'Full bags weigh '+num(p.bag,3)+' lb each.':'Enter total pounds, or add a bag weight in Fertilizers.'),line(p.bag?bags.el:null,loose.el),result,
      delivery?[time.el,ref.el,note('Use a unique invoice and line reference. Two reports with the same reference can be reviewed together.')]:
        note('Count what is on the shelf now. This becomes the starting balance for later work.')],delivery?'Record delivery':'Save shelf count',()=>{
      const current=book();
      if(current.products?.[p.id]?.bag!==p.bag) throw Error('The bag weight changed. Reopen this form for the current weight.');
      const row=W.stockEntry(p,kind,{...input(),id:App.uid()});
      row.job=W.nextJob(current,row.job);
      const existing=W.groups(current,kind).find(g=>g.id===row.job);
      if(existing?.reports.some(r=>r.items[p.id].lb===row.items[p.id].lb && (!delivery || r.at.slice(0,16)===row.at.slice(0,16)))) throw Error('This entry is already in stock history.');
      if (!report(row,delivery?'Delivery recorded':'Shelf count saved')) return false;
      stockHistory(p);
    });
  }
  function balanceText(s) {
    if (s.balance==null) return 'Shelf count needed';
    if (s.balance<0) return num(s.balance,2)+' lb calculated · recount needed';
    return num(s.balance,2)+' lb '+(s.uncertain||s.review?'provisional':'on hand');
  }
  const movementName={count:'Shelf count',delivery:'Delivery',legacy:'Stock added',refill:'Tank refill',spread:'Field application'};
  function stockHistory(p) {
    const inventory=W.stock(book(),p.id);
    sheet('Stock history · '+p.name,[h('strong',balanceText(inventory)),
      inventory.timing?note('A movement overlaps the shelf count. Review its recorded time or count the shelf again.'):
        inventory.review?note('Reports disagree. Open the movement to review the figures.'):null,
      inventory.uncertain?note('A fresh quantity is unknown. A new shelf count can establish the current balance.'):null,
      line(button('Receive delivery',()=>stockForm(p,'delivery'),'wf-delivery'),button('Count shelf',()=>stockForm(p,'count'),'wf-count')),
      inventory.rows.length ? inventory.rows.slice().reverse().map(r=>{
        const debit=r.kind==='spread'||r.kind==='refill', chosen=r.group?.chosen;
        const change=r.lb==null?'Fresh weight unknown':(r.kind==='count'?'Counted ':debit?'−':'+')+num(r.lb,3)+' lb';
        return h('details.wf-history',h('summary',h('b',movementName[r.kind]),' · '+when(r.at)+' · '+change),
          chosen?.gardenId?note(gardenName(chosen.gardenId)+' · '+chosen.label):null,
          chosen?.bagLb!=null?note(num(chosen.bags)+' × '+num(chosen.bagLb,3)+' lb bags + '+num(chosen.loose,3)+' lb loose'):null,
          chosen?.reference?note(chosen.reference):null,
          note('Balance after entry · '+balanceText({balance:r.balance,review:r.provisional})),
          r.group?line(r.group.reports.length>1?button('Review reports',()=>reconcile(r.group,r.kind),'wf-review'):null,
            button('Take back entry',()=>sheet('Take back '+movementName[r.kind].toLowerCase()+'?',[note('Its effect on stock will be reversed.')],'Take back',()=>takeBack(r.group)),'wf-take-back')):null);
      }) : note('No stock movements yet.')], 'Done');
  }
  function orderSheet() {
    const products=rows('products'), b=book();
    const batches=D.batches(b).map(x=>({...x, count:field(x.tank.name+' (fills to come)',x.empty?1:0,'number')}));
    const fieldPounds=products.map(p=>field(p.name+' (field lb)',0,'number'));
    const spare=field('Spare product (%)',10,'number'), output=h('div',{role:'status'});
    const capturedInputs=()=>JSON.stringify([book().products,book().dosatrons,book().waters]);
    const snapshot=capturedInputs();
    function figures() {
      if(snapshot!==capturedInputs()) throw Error('The Dosatrons or products changed. Reopen the worksheet.');
      const need=Object.fromEntries(products.map((p,i)=>[p.id,W.number(fieldPounds[i].get()||0,'planned field pounds')]));
      for(const {items,count} of batches) {
        const n=W.number(count.get()||0,'fills to come');
        if(!Number.isSafeInteger(n)) throw Error('Enter whole fills.');
        if(!n) continue;
        for(const [id,item] of Object.entries(items)) need[id]=(need[id]||0)+n*item.lb;
      }
      const accepted=W.stockGroups(book());
      return products.map(p=>{
        const shelf=W.stock(book(),p.id,accepted);
        return {product:p,shelf,need:need[p.id],...W.purchase(p,shelf,need[p.id],spare.get())};
      }).filter(row=>row.need>0);
    }
    function resultText(row) {
      return row.bags==null?(row.short==null?'Check shelf balance':num(row.short,3)+' lb to buy · bag weight unknown'):row.bags===0?'Covered by stock':row.bags+(row.bags===1?' bag':' bags')+' × '+num(row.product.bag,3)+' lb';
    }
    function refresh() {
      try {
        const orders=figures();
        output.replaceChildren(...(orders.length?orders.map(row=>h('section.wf-task',h('strong',row.product.name+' · '+resultText(row)),
          note(num(row.need,3)+' lb planned · '+num(row.gross,3)+' lb including spare · '+balanceText(row.shelf)))):
          [note('Enter fills to come or field pounds to calculate an order.')]));
      } catch(ex){output.textContent=ex.message;}
    }
    function download() {
      try {
        const orders=figures();
        if(!orders.length) throw Error('Enter remaining work before downloading.');
        const title='Fertilizer order worksheet · '+App.planYear(), prepared=new Date().toLocaleDateString();
        const batchesPlanned=batches.filter(row=>Number(row.count.get())>0).map(({tank,items,count})=>
          tank.name+' · '+count.get()+' × '+num(tank.gallons,3)+' gal · '+amounts(items)+' each');
        const fieldPlanned=products.flatMap((p,i)=>Number(fieldPounds[i].get())>0?[p.name+' · '+num(Number(fieldPounds[i].get()),3)+' lb']:[]);
        const lines=[title,'Prepared '+prepared+' · '+spare.get()+'% spare','', 'Tank fills to come',...(batchesPlanned.length?batchesPlanned:['None']),
          '', 'Remaining field applications',...(fieldPlanned.length?fieldPlanned:['None']),'','Shopping list',...orders.map(row=>row.product.name+' · '+resultText(row)+' · '+num(row.need,3)+' lb planned · '+num(row.gross,3)+' lb with spare · '+balanceText(row.shelf))];
        const url=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}));
        const link=h('a',{href:url,download:'fertilizer-order-'+App.planYear()+'.txt'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      } catch(ex){output.textContent=ex.message;}
    }
    for(const f of [spare,...fieldPounds,...batches.map(row=>row.count)]) f.control.addEventListener('input',refresh);
    refresh();
    sheet('Plan fertilizer order · '+App.planYear(),[note('Estimate the work still ahead. One fill is put in for each tank marked empty. Download the list to keep these figures.'),
      batches.length?h('details',{open:true},h('summary','Tank fills to come'),batches.map(row=>row.count.el)):null,
      h('details',{open:!batches.length},h('summary','Remaining field applications'),fieldPounds.map(f=>f.el)),spare.el,output,
      button('Download order list',download,'wf-download-order')], 'Done');
    refreshSheet=refresh;
  }
  function supplies() {
    if (!on()) return null;
    const products=rows('products'), b=book(), accepted=W.stockGroups(b);
    const due={};
    for(const x of D.batches(b)) {
      if(!x.empty) continue;
      for(const [id,item] of Object.entries(x.items)) due[id]=(due[id] || 0)+item.lb;
    }
    return h('section.wf-block',h('h3',{id:'wfSuppliesHeading',tabIndex:-1},'Fertilizer supplies'),products.map(p=>{
      const s=W.stock(b,p.id,accepted), dueBags=due[p.id]?W.purchase(p,s,due[p.id],0).bags:null;
      return line(h('strong',p.name),balanceText(s),num(s.used,2)+' lb recorded use',due[p.id]?num(due[p.id],3)+' lb for empty tanks'+(dueBags==null?'':dueBags?' · buy '+dueBags+(dueBags===1?' bag':' bags'):' · covered'):null,button('Stock history',()=>stockHistory(p),'wf-stock-history'));
    }),line(products.length?button('Plan fertilizer order',orderSheet,'wf-order'):null,button('Fertilizers',library,'wf-products')));
  }
  function openSupplies() {
    if (document.body.classList.contains('phone') && root.LRFSowView?.leavePhone) {
      root.LRFSowView.leavePhone();
    }
    App.setView('trays');
    root.LRFTraysView.setTab('supplies');
    requestAnimationFrame(()=>{
      const heading=document.getElementById('wfSuppliesHeading');
      if (heading) {heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});}
    });
  }
  const amounts = items => Object.values(items).map(p => (p.lb == null ? 'Unknown lb' : num(p.lb,3) + ' lb')+' '+p.name).join(' + ');
  /** On Tasks: the tanks to see to, and on a phone the ways to the rest of the farm's water. */
  function tasks() {
    const phone=document.body.classList.contains('phone');
    if (!on()) return null;
    const due=V.tasks(), any=D.all(book()).length>0;
    const meterTodo=root.LRFMeterView?.todoCard?.('', { dueOnly: true });
    if (!due && !meterTodo && !phone) return null;
    return h('section.wf-block',{dataset:{hook:'wf-tasks'}},h('h3','Water and feed'),due || (any && !meterTodo ? note('No tank to refill') : null), meterTodo,
      phone?line(button('Walk', () => root.LRFWalkView.open(), 'wf-phone-walk'),
        any?button('Feed',()=>openDosatrons('feed'),'wf-phone-tanks'):null,
        gardens().length?button('Record watering',()=>runForm(null,''),'wf-phone-run'):null,
        button('This week’s water',()=>{lens='This week';root.LRFSowView.openWater();},'wf-phone-week'),
        h('button.btn.small', {
          type: 'button',
          onclick: () => {
            lens = 'Clocks';
            root.LRFSowView.openWater();
          },
          dataset: { hook: 'wf-phone-clocks' }
        }, 'Clocks')):null);
  }
  // The farm model owns the verdict and supplies the points
  // behind it. The map and the list open the same card for that report.
  const farmToday = () => E.farmDayOf(Date.now(), E.farmTimeZone(App.state.plan));
  const leakVerdict = item => item.open ? 'Leak found' : item.verdict + ' leak';
  const leakAction = item => item.open ? 'Mend it: on To do' : item.action;
  const leakPlace = item => [bedShort(App.state.engine.bedOf(item.bedId)), item.spot].filter(Boolean).join(', ');
  const leakName = item => [item.name, leakPlace(item)].filter(Boolean).join(' · ');
  const leakDrop = verdict => s('svg', { viewBox: '0 0 12 14', 'aria-hidden': 'true' },
    s('path', { d: 'M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z', fill: verdict === 'Possible' ? '#d92d20' : '#fff' }));
  const leakMark = verdict => h('span.lk-mark.' + verdict.toLowerCase(), leakDrop(verdict));

  function checkLeak(item) {
    root.dispatchEvent(new CustomEvent('lrf:leak-walk', { detail: item, cancelable: true }));
  }

  const leakSign = (item, kind) => (item.signs || []).find(x => x.kind === kind) || null;
  const leakDraw = item => leakSign(item, 'draw');
  const leakMeter = item => leakSign(item, 'rise') || leakSign(item, 'weak') || (item.signs || []).find(x => x.points) || null;

  function leakFigure(item) {
    if (item.open) return ['Not counted', 'Inches while the leak is open'];
    const d = leakDraw(item);
    if (d?.measured) return [num(d.actual, 2) + ' gal', 'Measured · ' + num(d.expected, 2) + ' gal allowed by its minutes'];
    if (d) return [num(d.percent, 1) + '%', 'of what its minutes allow · estimated'];
    const meter = leakMeter(item);
    if (!meter) return ['Check on walk', 'Bed meter reading'];
    if (meter.kind === 'weak') return [(meter.gain > 0 ? '+' : '') + num(meter.gain, 1) + ' points', 'after ' + num(meter.minutes, 1) + ' min at the bed meter'];
    return [(meter.gain > 0 ? '+' : '') + num(meter.gain, 1) + ' points', 'of usable water at the bed meter'];
  }

  function leakReason(item) {
    if (item.open) return 'Found on the walk · ' + whenInZone(item.open.foundAt, E.farmTimeZone(App.state.plan));
    const d = leakDraw(item);
    const rise = leakSign(item, 'rise');
    const weak = leakSign(item, 'weak');
    const line = d?.measured ? 'Flow meter' : d?.tank;
    return [
      line,
      d && 'Line ' + num(d.upper, 1) + '%',
      rise && 'Meter up ' + num(rise.gain, 1) + ' points with no run or rain',
      weak && 'Two runs with less than a third of the usual rise'
    ].filter(Boolean).join(' · ');
  }

  // Keep labels outside the SVG so that an axis stays legible on the phone.
  function leakChart(d, signal, activeDraw = false) {
    const meter = !!signal;
    const measured = !meter && d.measured;
    const rows = meter ? signal.points : d.history.slice(-12);
    const caption = meter ? leakPlace(signal) + ' meter · % of usable water' : measured
      ? 'Measured gallons per run · dark line shows what the minutes allow'
      : 'Stock drawn at each fill · amber line at ' + num(d.upper, 1) + '% of what the minutes allow';
    const values = rows.map(r => meter ? r.value : measured ? r.actual : r.percent);
    const target = rows.map(r => measured ? r.expected : d?.upper);
    const scale = meter ? values : [...values, ...target];
    const ceiling = Math.max(...scale, measured ? 1 : meter ? 100 : 160);
    const floor = Math.min(...scale, measured ? 0 : meter ? 40 : 60);
    const step = Math.max(measured ? 1 : 20, Math.ceil((ceiling - floor) / 50) * 10);
    const low = Math.floor(floor / step) * step;
    const high = Math.ceil(ceiling / step) * step;
    const unit = measured ? ' gal' : '%';
    const timeZone = E.farmTimeZone(App.state.plan);
    const date = r => new Date(r.at).toLocaleString('en-US', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      .replace(':00 ', ' ').replace('AM', 'am').replace('PM', 'pm');
    const x = i => (i + 0.5) * 300 / rows.length;
    const y = v => 124 - 116 * (v - low) / (high - low);
    const path = data => data.map((v, i) => x(i) + ',' + y(v)).join(' ');
    const plot = s('svg', { viewBox: '0 0 300 132', role: 'img', 'aria-label': caption + ', latest ' + num(values.at(-1), 2) + unit });
    const labels = [];
    for (let v = high; v >= low; v -= step) {
      labels.push(h('span', num(v) + unit));
      plot.append(s('line', { x1: 0, x2: 300, y1: y(v), y2: y(v), stroke: '#d9e2dc' }));
    }
    if (!meter && !measured) plot.append(s('line', { x1: 0, x2: 300, y1: y(d.upper), y2: y(d.upper), stroke: '#a8650f', 'stroke-width': 2 }));
    if (meter) plot.append(s('polyline', { points: path(values), stroke: '#1f5a99', 'stroke-width': 3, fill: 'none' }));
    for (const [i, v] of values.entries()) {
      const title = s('title', date(rows[i]) + ' · ' + num(v, 2) + unit);
      const hot = i === values.length - 1 && (meter || (activeDraw && d.high));
      const fill = hot ? '#d92d20' : '#3f7fc0';
      const width = 175 / rows.length;
      plot.append(measured
        ? s('rect', { x: x(i) - width / 2, y: y(v), width, height: y(0) - y(v), rx: 2, fill }, title)
        : s('circle', { cx: x(i), cy: y(v), r: hot ? 5 : 3, fill }, title));
    }
    if (measured) plot.append(s('polyline', { points: '0,' + y(target[0]) + ' ' + path(target) + ' 300,' + y(target.at(-1)), stroke: '#13241c', 'stroke-width': 2, fill: 'none' }));
    return h('figure.lk-chart', h('div.lk-axis', labels), plot,
      h('div.lk-dates', h('span', date(rows[0])), rows.length > 1 ? h('span', date(rows.at(-1))) : null),
      h('figcaption', caption));
  }

  function leakReasons(item, tasks = []) {
    const d = item.draw;
    const activeDraw = leakDraw(item);
    const rise = leakSign(item, 'rise');
    const weak = leakSign(item, 'weak');
    const blockage = Boolean(d?.low && tasks.some(t => t.kind === 'blockage' && (item.zoneIds || []).includes(t.zoneId)));
    const drawSaid = activeDraw
      ? (activeDraw.measured
        ? num(activeDraw.actual, 2) + ' gal measured · ' + num(activeDraw.percent, 1) + '% of what its minutes allow'
        : num(activeDraw.percent, 1) + '% of what its minutes allow')
      : 'No sign recorded';
    const lowSaid = blockage ? num(d.percent, 1) + '% of what its minutes allow' : 'No sign recorded';
    const row = (title, hit, said, limit) => h('li', { className: hit ? 'lk-hit' : '' },
      h('strong', title), h('p', said), note(limit));
    const upper = d ? 'Line ' + num(d.upper, 1) + '% · ' : '';
    const lower = d ? 'Line ' + num(d.lower, 1) + '% · ' : '';
    return h('div.lk-pair.lk-reasons', { hidden: true, dataset: { hook: 'wf-leak-signs' } },
      h('ul',
        row('More than its minutes allow', Boolean(activeDraw), drawSaid, upper + (d?.measured
          ? 'Learned from metered runs' : '150% until six fills, then 125% or wider if the fills vary more')),
        row('Rise with no run', Boolean(rise), rise ? leakPlace(rise) + ' · +' + num(rise.gain, 1) + ' points' : 'No sign recorded',
          '8 points in 6 hours, no run in the 2 hours before and no rain'),
        row('Run with no rise', Boolean(weak), weak ? leakPlace(weak) + ' · ' + num(weak.gain, 1) + ' points after ' + num(weak.minutes, 1) + ' min' : 'No sign recorded',
          'Less than a third of its usual rise twice running, after runs of at least 10 min'),
        row('Less than its minutes allow', blockage, lowSaid, lower + 'Check for a blockage, closed valve or stalled Dosatron')),
      h('div', item.signs.filter(x => x.points).map(signal => leakChart(null, signal)),
        !rise && !weak ? note('No bed meter sign for this leak.') : null, note('High current is a wire or solenoid check.')));
  }

  function leakCard(item, tasks = []) {
    const [figure, unit] = leakFigure(item);
    const activeDraw = leakDraw(item);
    const activeMeter = leakMeter(item);
    const chart = activeDraw ? leakChart(activeDraw, null, true) : activeMeter ? leakChart(null, activeMeter) : null;
    const why = leakReasons(item, tasks);
    const toggle = h('button.btn', { type: 'button', 'aria-expanded': 'false', dataset: { hook: 'wf-leak-why' }, onclick: () => {
      why.hidden = !why.hidden;
      toggle.setAttribute('aria-expanded', String(!why.hidden));
    } }, 'Why');
    const dismiss = () => save(root.LRFAdviceLog.notALeak(book(), item, farmToday(), now()), 'Marked as not a leak');
    const marks = ['Possible', 'Likely', 'Found'].map(v => h('span', { className: v === item.verdict ? 'lk-current' : '' }, leakMark(v), v));
    return h('section.lk-box', { tabIndex: -1, dataset: { hook: 'wf-leak-card' } }, h('div.lk-pair',
      h('div', h('b.lk-place', leakName(item)), h('h3.lk-verdict', leakMark(item.verdict), leakVerdict(item)),
        h('div.lk-marks', marks), h('div.lk-figure', h('strong', figure), h('span', unit)), h('p', leakReason(item)),
        h('div.lk-actions', h('button.btn.primary', { type: 'button', onclick: () => checkLeak(item), dataset: { hook: 'wf-leak-walk' } }, leakAction(item)),
          !item.open && h('button.btn', { type: 'button', onclick: dismiss, dataset: { hook: 'wf-leak-dismiss' } }, 'Not a leak'), toggle),
        note(item.open ? 'These inches leave the balance. The zone runs as approved.' : 'Until it’s checked the zone runs as approved.')),
      chart), why);
  }

  // The main Map can still be waiting for its first visit on a phone.
  // Use the bed's saved centre and turn even if its drawing is still pending.
  function waterShape(bed) {
    const drawn = root.LRFMap.shapeOf(bed.id);
    const px = bed.px;
    if (!px || !Number.isFinite(+px.x) || !Number.isFinite(+px.y)) return drawn;
    const { plan, engine } = App.state;
    const k = (engine.gardenOf(bed)?.mapScale || 1) / (+plan.map?.ftPerPx || engine.lib.blankFeetPerPx);
    return { id: bed.id, x: +px.x, y: +px.y, rot: +px.rot || 0, round: drawn?.round,
      W: drawn?.W || (+bed.w || 1) * k, L: drawn?.L || (+bed.l || 1) * k };
  }

  function waterMap(items, select) {
    const { plan, mapImageUrl } = App.state;
    const geo = root.LRFMapGeo;
    const shapes = plan.beds.filter(visibleBed).map(waterShape).filter(Boolean);
    if (!shapes.length) return null;
    const view = geo.boxAll(shapes, 0);
    const width = Math.max(view.u1 - view.u0, (view.v1 - view.v0) * 1.7) * 1.14;
    const height = width / 1.7;
    const x0 = view.u - width / 2;
    const y0 = view.v - height / 2;
    const beds = item => item.zoneIds.flatMap(id => book().zones[id]?.beds || []);
    const attention = new Set(items.flatMap(item => [item.bedId, ...beds(item)]));
    const image = s('svg.lk-photo', { viewBox: [x0, y0, width, height].join(' '), 'aria-hidden': 'true' },
      mapImageUrl && s('image', { href: mapImageUrl, width: plan.map?.imgW || 2000, height: plan.map?.imgH || 1200, opacity: 0.65 }));
    for (const shape of shapes) {
      const { x, y, rot, W, L, round, id } = shape;
      const attrs = round ? { r: W / 2 } : { x: -W / 2, y: -L / 2, width: W, height: L, rx: W / 12 };
      image.append(s(round ? 'circle' : 'rect', { ...attrs, transform: 'translate(' + x + ' ' + y + ') rotate(' + rot + ')',
        fill: attention.has(id) ? '#ee913c' : '#f6f9f6', stroke: '#66756d', 'vector-effect': 'non-scaling-stroke', 'stroke-width': 0.6 }));
    }
    const corner = h('aside.lk-corner', { hidden: true, dataset: { hook: 'wf-leak-corner' } });
    const map = h('div.lk-map', { onkeydown: e => {
      if (e.key === 'Escape') corner.hidden = true;
    } }, image, corner);
    for (const item of items) {
      const where = item.bedId ? [item.bedId] : beds(item);
      const own = shapes.filter(p => where.includes(p.id));
      if (!own.length) continue;
      const box = geo.boxAll(own, 0);
      const offset = item.spot === 'door' ? 1 / 3 : item.spot === 'back' ? -1 / 3 : 0;
      const [dx, dy] = geo.outOf(own[0].rot, 0, own[0].L * offset);
      const left = (box.u + dx - x0) * 100 / width;
      const top = (box.v + dy - y0) * 100 / height;
      const showCard = () => {
        select(item);
        const [figure, unit] = leakFigure(item);
        corner.replaceChildren(h('button.lk-close', { type: 'button', 'aria-label': 'Close leak card', onclick: () => {
          corner.hidden = true;
          marker.focus({ preventScroll: true });
        } }, '×'), h('b.lk-place', leakName(item)), h('strong', leakVerdict(item)),
          h('p', figure + ' ' + unit), h('p', leakReason(item)),
          h('button.lk-more', { type: 'button', onclick: () => checkLeak(item) }, leakAction(item) + ' ›'));
        corner.classList.toggle('lk-left', left > 50);
        corner.hidden = false;
      };
      const marker = h('button.lkm.' + item.verdict.toLowerCase(), { type: 'button', 'aria-label': leakVerdict(item) + ', ' + leakName(item),
        dataset: { hook: 'wf-leak-marker', bed: item.bedId || '' }, style: { left: left + '%', top: top + '%' },
        onmouseenter: showCard, onclick: showCard }, leakDrop(item.verdict));
      map.append(marker);
    }
    if (!map.querySelector('button')) return null;
    return h('figure.lk-box.lk-farm', map, h('figcaption', leakMark('Likely'), 'Leak', h('span', 'Point at a drop or press it for its card.')));
  }

  function waterAlerts() {
    const alerts = Array.isArray(hw.status?.alerts) ? hw.status.alerts.filter(Boolean) : [];
    for (const { station, zone } of H.stations(hw.status, rows('zones'))) {
      if (!zone || !Array.isArray(station.alerts)) continue;
      for (const alert of station.alerts) alerts.push({ ...alert, zoneId: zone.id });
    }
    return root.LRFCore.leakReport(App.state.engine, farmToday(), { alerts });
  }

  /** The Water page, at its Feed screen or a Dosatron's set-up. */
  function openDosatrons(which,id) {
    close();
    lens='Feed';
    V.open(which,id);
    if(document.body.classList.contains('phone')) root.LRFSowView.openWater(); else App.setView('water');
    render();
  }
  const E = root.LRFEquipment;
  const nativeLink = () => h('a.link.wf-ext',{href:'https://app.hydrawise.com/',target:'_blank',rel:'noopener noreferrer'},'Open Hydrawise ↗');
  const stationText = z => z?.controller ? z.controller+' · station '+z.station : '';
  const activeSoil = (table='soil') => rows(table).filter(r=>!book().voids?.[r.id]);
  const stale = at => Date.now()-Date.parse(at)>15*60000;
  const soilLabel = r => E.metrics[r.kind]+' '+num(r.value,r.kind==='ec'?3:1)+' '+r.unit;
  function attachMeter(group) {
    const r = group.chosen;
    const clock=field('Controller on Hunter report',r.controller || book().zones?.[r.zoneId]?.controller);
    const slot=field('Station on report',r.station || book().zones?.[r.zoneId]?.station,'number');
    const volume=field('Measured run volume','','number'), unit=field('Volume unit','US gal',null,[['US gal','US gallons'],['L','Litres']]);
    const confirm=h('input',{type:'checkbox'});
    sheet('Attach Hunter meter reading',[h('strong',gardenName(r.gardenId)+' · '+r.label),note(when(r.at)+' · '+duration(group.elapsed ?? r.elapsed)+' · '+r.status),
      nativeLink(),line(clock.el,slot.el),line(volume.el,unit.el),
      h('label.wf-choice',confirm,'I matched this zone and start time to a single run volume in Hydrawise.'),
      note('A daily meter total can cover several runs. A flow rate in gal/min is a different measurement.')],'Attach reading',()=>{
      const live=W.groups(book(),'run').find(g=>g.id===group.id);
      if (!live || live.workConflict || live.chosen.id!==r.id || live.chosen.status==='Skipped') throw Error('This run changed. Reopen it and review its evidence first.');
      const mapping=E.station(clock.get(),slot.get()), meter=E.measured(volume.get(),unit.get());
      if (!mapping.controller || !confirm.checked) throw Error('Confirm the controller, station and matching run before attaching the reading.');
      if (!r.controller && rows('zones').some(z=>z.id!==r.zoneId && z.controller?.toLowerCase()===mapping.controller.toLowerCase() && z.station===mapping.station)) throw Error('This station belongs to a different planner zone. Verify the recorded run and the station assignments.');
      if (r.controller && (r.controller.toLowerCase()!==mapping.controller.toLowerCase() || r.station!==mapping.station)) throw Error('The report must match the controller and station recorded on this run.');
      if (live.reports.some(x=>x.source==='Hunter flow report' && x.controller?.toLowerCase()===mapping.controller.toLowerCase() && x.station===mapping.station && Math.abs(x.meter-meter)<1e-8)) throw Error('This Hunter reading is already attached.');
      const evidence={...r,...mapping,id:App.uid(),job:group.id,entered:now(),meter,source:'Hunter flow report',reference:volume.get()+' '+unit.get()};
      delete evidence.feed;
      return report(evidence,'Hunter reading attached');
    });
  }
  const soilDayLine = (kind, v, timeZone) => E.metrics[kind] + ' · ' + num(v[0], 3) + '–' + num(v[1], 3) + ' ' + ({ soilmoisture: '%', ec: 'mS/cm', temperature: '°F' })[kind] + ' · ' + v[4] + ' readings · latest ' + num(v[2], 3) + ' at ' + whenInZone(v[3] * 1000, timeZone || 'UTC');
  const probeName = r => r.gateway + ' · ' + (r.channel.startsWith('soil_moisture_ec_') ? 'WH52' : 'Moisture probe') + ' · channel ' + r.channel.split('ch').at(-1);
  function soilDays(id) {
    const data = activeSoil('soilDays');
    const own = data
      .filter(r => r.gardenId === id)
      .sort((a, b) => b.date.localeCompare(a.date) || Number(E.isLegacyUtcDay(a)) - Number(E.isLegacyUtcDay(b)));
    if (!own.length) return null;
    return h('details.wf-section', h('summary', 'Daily soil summaries · ' + own.length), own.map(r => {
      const legacy = E.isLegacyUtcDay(r);
      const tz = legacy ? 'UTC' : r.timeZone;
      const conflict = data.some(other => other.id !== r.id && other.channel === r.channel && other.date === r.date && (E.isLegacyUtcDay(other) ? 'UTC' : other.timeZone) === tz && other.gateway.toLowerCase() === r.gateway.toLowerCase());
      return h('details.wf-history',
        h('summary', E.dayLabel(r) + ' · ' + probeName(r)),
        conflict ? note('Conflicting day summaries. Review the source archive and remove the incorrect entry.') : null,
        legacy ? note('Legacy UTC summary saved before farm-day bucketing. Keep as-is or re-import raw samples for a farm-day summary.') : null,
        Object.entries(r.summary).map(([kind, v]) => note(soilDayLine(kind, v, tz))),
        button('Remove summary', () => sheet('Remove daily summary?', [note(probeName(r) + ' · ' + E.dayLabel(r))], 'Remove summary', () => {
          const b = book();
          return save({ ...b, voids: { ...b.voids, [r.id]: true } }, 'Daily summary removed');
        }), 'wf-soil-day-remove')
      );
    }));
  }
  function soilImport(id) {
    const upload=h('input.field',{type:'file',accept:'.json,application/json','aria-label':'Ecowitt snapshot JSON'});
    const gateway=field('Gateway name',''), choice=field('Probe channel','',null,[]);
    const preview=h('div',{'aria-live':'polite'}), status=note('Choose an Ecowitt V3 real-time snapshot or a daily archive from the local reader.');
    let probes=[], payload=null, sequence=0;
    const submitLabel=()=>{const el=preview.closest('form')?.querySelector('button[type=submit]');if(el) el.textContent=payload?.format==='ecowitt-soil-day-v1'?'Save daily summary':'Save channel to garden';};
    function draw() {
      const p=probes.find(item=>item.key===choice.get());
      const farmTz = E.farmTimeZone(App.state.plan);
      const dayClosedRef = p?.day ? (E.isLegacyUtcDay(p.day) ? new Date().toISOString().slice(0, 10) : E.farmDayOf(Date.now(), p.day.timeZone)) : '';
      const stillOpen = p?.day ? p.day.date >= dayClosedRef : false;
      let dayNote = p?.day ? 'Only this one daily summary is saved for the farm day (' + p.day.timeZone + '). The full samples stay in the archive.' : '';
      if (p?.day && E.isLegacyUtcDay(p.day)) {
        dayNote = stillOpen
          ? 'Collection is still in progress in UTC. Legacy UTC archives stay labeled UTC (legacy) so no hours are cut off.'
          : 'Legacy archive without a farm timezone. Saved as UTC (legacy) so no hours across midnight are dropped.';
      } else if (p?.day && stillOpen) {
        dayNote = 'Collection is still in progress. Review today and save the summary after the farm day closes (' + p.day.timeZone + ').';
      } else if (p?.day && p.day.timeZone !== farmTz) {
        dayNote = 'Archived in ' + p.day.timeZone + ' (farm setting is ' + farmTz + '). Kept with its ' + p.day.timeZone + ' day boundary so no hours are cut off.';
      }
      preview.replaceChildren(...(!p?[]:[
        ...(p.day ? [
          note('Daily range · ' + E.dayLabel(p.day)),
          ...Object.entries(p.day.summary).map(([k, v]) => note(soilDayLine(k, v, p.day.timeZone))),
          note(dayNote)
        ] : []),
        ...(p.day ? [] : [
          note(E.formatBattery(p.battery).label),
          ...p.readings.map(r => note(soilLabel(r) + ' · ' + when(r.at) + (stale(r.at) ? ' · Over 15 minutes old' : '')))
        ]),
        ...(p.missing.length?[note('Unavailable or invalid · '+p.missing.join(', '))]:[])]));
    }
    async function read(get) {
      const seq=++sequence;
      probes=[]; payload=null; choice.control.replaceChildren(); draw(); gateway.control.value='';
      submitLabel(); status.textContent='Reading snapshot…';
      try {
        const imported=await get();
        if (seq!==sequence || !preview.isConnected) return;
        const parsed = E.readFile(imported, Date.now());
        probes=parsed; payload=imported; gateway.control.value=imported.gateway ? E.gatewayName(imported.gateway) : '';
        choice.control.replaceChildren(h('option',{value:''},'Choose the installed channel'),...parsed.map(p=>h('option',{value:p.key},p.label)));
        status.textContent='Match a channel to its installed location in '+gardenName(id)+'.'; submitLabel(); draw();
      } catch (ex) { if (seq===sequence) {probes=[];payload=null;status.textContent=ex.message;} }
    }
    upload.onchange=()=>read(async()=>{
      const f=upload.files[0];
      if (!f || f.size>4*1024*1024) throw Error('Choose a real-time snapshot or daily soil archive under 4 MB.');
      try { return JSON.parse(await f.text()); } catch { throw Error('The selected file is not readable JSON.'); }
    });
    const localReader=location.origin==='http://127.0.0.1:8741';
    const refresh=()=>read(async()=>{
      const res=await fetch('/equipment-api/soil',{method:'POST',headers:{'content-type':'application/json','x-lrf-reader':'1'},body:'{}',signal:AbortSignal.timeout(16000)});
      const body=await res.json();
      if (!res.ok) throw Error(body.error || 'The local reader could not reach Ecowitt.');
      return body;
    });
    function download() {
      if (!payload || !probes.length) throw Error('Read a snapshot first.');
      const name=E.gatewayName(gateway.get()), data={};
      if (payload.format==='ecowitt-soil-day-v1') throw Error('This daily archive is already a portable file.');
      for (const p of probes) {
        data[p.key]={};
        for (const r of p.readings) data[p.key][r.kind]={value:r.value,unit:r.unit,time:Date.parse(r.at)/1000};
      }
      const url=URL.createObjectURL(new Blob([JSON.stringify({code:0,gateway:name,data})],{type:'application/json'}));
      const link=h('a',{href:url,download:'Ecowitt-soil-'+local().replace(/:/g,'-')+'.json'}); link.click(); setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    choice.control.onchange=draw;
    sheet('Ecowitt soil readings · '+gardenName(id),[localReader?button('Read gateway now',refresh,'wf-probe-read',true):null,
      h('label.wf-field','Import soil snapshot',upload),status,gateway.el,choice.el,preview,
      localReader?button('Download soil snapshot',()=>{try {download();} catch(ex) {status.textContent=ex.message;}},'wf-soil-export'):null],
      'Save channel to garden',()=>{
        const p=probes.find(item=>item.key===choice.get());
        if (!p?.readings.length) throw Error('Choose a channel with at least one timestamped reading.');
        const b=book();
        if (p.day) {
          const dayClosedRef = E.isLegacyUtcDay(p.day) ? new Date().toISOString().slice(0, 10) : E.farmDayOf(Date.now(), p.day.timeZone);
          if (p.day.date >= dayClosedRef) {
            const scope = E.isLegacyUtcDay(p.day) ? 'UTC day' : 'farm day (' + p.day.timeZone + ')';
            throw Error('Save the daily summary after this ' + scope + ' closes.');
          }
          const row=E.dayRecord(activeSoil('soilDays'),gateway.get(),p,id);
          if (b.voids?.[row.id]) throw Error('This summary was previously removed.');
          const next=W.put(b,'soilDays',row);
          return save(next,'Daily soil summary saved',{...next,voids:{...b.voids,[row.id]:true}});
        }
        const add=E.candidates(activeSoil(),gateway.get(),p,id).filter(row=>!b.voids?.[row.id]);
        if (!add.length) throw Error('These readings were already saved or removed for this garden.');
        const soil={...b.soil};
        for (const row of add) soil[row.id]=row;
        const undone={...b,soil,voids:{...b.voids,...Object.fromEntries(add.map(r=>[r.id,true]))}};
        return save({...b,soil},'Soil readings saved',undone);
      });
  }
  function bedChoices(gid) {
    return App.state.plan.beds
      .filter(b => b.gardenId === gid && b.active !== false)
      .map(b => [b.id, String(b.bed || b.id)]);
  }
  function zoneChoicesFor(gid, bid) {
    if (!bid) return { options: [['', 'No zone / unknown']], defaultZoneId: '' };
    const { serving, unspecified } = E.zonesForBed(book().zones, gid, bid);
    const options = [['', 'No zone / unknown']];
    for (const z of serving) options.push([z.id, z.name]);
    for (const z of unspecified) options.push([z.id, z.name + ' (beds not listed)']);
    const defaultZoneId = serving.length === 1 ? serving[0].id : '';
    return { options, defaultZoneId };
  }
  function fillSelect(control, options, selected) {
    control.replaceChildren(...options.map(([value, text]) => h('option', { value }, text)));
    control.value = selected ?? '';
  }
  function confirmRemovePlacement(p, desc) {
    const summary = probeName(p) + ' · ' + desc.bedDisplay + ' · ' + when(p.startAt);
    sheet('Remove probe placement?', [note(summary)], 'Remove placement', () => {
      const b = book();
      const next = { ...b, voids: { ...b.voids, [p.id]: true } };
      return save(next, 'Probe placement removed', b);
    });
  }
  function placementForm(id) {
    const beds = bedChoices(id);
    const gateway = field('Gateway name', '');
    const channel = field('Probe channel', E.CHANNEL_OPTIONS[0][0], null, E.CHANNEL_OPTIONS);
    const bed = field('Bed', '', null, [['', beds.length ? 'Choose a bed' : 'No active beds in this garden'], ...beds]);
    const zone = field('Irrigation zone', '', null, [['', 'No zone / unknown']]);
    const depth = field('Depth (in, optional)', '', 'number');
    const distance = field('Distance from drip tape (in, optional)', '', 'number');
    const startAt = field('Placed at', local(), 'datetime-local');
    const probeId = field('Hardware probe ID (optional)', '');
    const noteInput = field('Placement note (optional)', '');
    function syncZones() {
      const { options, defaultZoneId } = zoneChoicesFor(id, bed.get());
      fillSelect(zone.control, options, defaultZoneId);
    }
    bed.control.onchange = syncZones;
    syncZones();
    sheet('Place soil probe · ' + gardenName(id), [
      gateway.el,
      channel.el,
      bed.el,
      zone.el,
      line(depth.el, distance.el),
      startAt.el,
      h('details.wf-section', h('summary', 'Hardware ID and note (optional)'), probeId.el, noteInput.el)
    ], 'Save placement', () => {
      const startIso = whenRecorded(startAt.get());
      const res = E.placeProbe(book(), {
        gateway: gateway.get(),
        channel: channel.get(),
        probeId: probeId.get(),
        gardenId: id,
        bedId: bed.get(),
        zoneId: zone.get(),
        depthIn: depth.get(),
        distanceTapeIn: distance.get(),
        startAt: startIso,
        note: noteInput.get()
      }, { plan: App.state.plan, book: book(), uid: App.uid, now: Date.now() });
      return save(res.book, 'Probe placed', res.undoBook);
    });
  }
  function movePlacementForm(prior) {
    const desc = E.describePlacement(prior, App.state.plan, book());
    const garden = field('Destination garden', prior.gardenId, null, opts(gardens()));
    const bed = field('Destination bed', '', null, []);
    const zone = field('Irrigation zone', '', null, []);
    const depth = field('Depth (in, optional)', '', 'number');
    const distance = field('Distance from drip tape (in, optional)', '', 'number');
    const movedAt = field('Moved at', local(), 'datetime-local');
    const noteInput = field('Move note (optional)', '');
    function syncZones() {
      const { options, defaultZoneId } = zoneChoicesFor(garden.get(), bed.get());
      fillSelect(zone.control, options, defaultZoneId);
    }
    function syncBeds() {
      const beds = bedChoices(garden.get());
      fillSelect(bed.control, [['', beds.length ? 'Choose a bed' : 'No active beds in this garden'], ...beds], '');
      syncZones();
    }
    garden.control.onchange = syncBeds;
    bed.control.onchange = syncZones;
    syncBeds();
    sheet('Move soil probe', [
      note('Moving ' + probeName(prior) + ' from ' + desc.bedDisplay + ' (keeps readings before the move time on that bed).'),
      garden.el,
      bed.el,
      zone.el,
      line(depth.el, distance.el),
      movedAt.el,
      noteInput.el
    ], 'Save move', () => {
      const moveIso = whenRecorded(movedAt.get());
      const res = E.moveProbe(book(), prior.id, {
        gardenId: garden.get(),
        bedId: bed.get(),
        zoneId: zone.get(),
        depthIn: depth.get(),
        distanceTapeIn: distance.get(),
        startAt: moveIso,
        note: noteInput.get()
      }, { plan: App.state.plan, book: book(), uid: App.uid, now: Date.now() });
      return save(res.book, 'Probe moved', res.undoBook);
    });
  }
  function endPlacementForm(prior) {
    const desc = E.describePlacement(prior, App.state.plan, book());
    const endedAt = field('Ended at', local(), 'datetime-local');
    sheet('End probe placement', [
      note(probeName(prior) + ' · ' + desc.bedDisplay + ' · started ' + when(prior.startAt)),
      endedAt.el
    ], 'End placement', () => {
      const endIso = whenRecorded(endedAt.get());
      const res = E.endPlacement(book(), prior.id, endIso, { now: Date.now() });
      return save(res.book, 'Probe placement ended', res.undoBook);
    });
  }
  function relinkPlacementForm(prior) {
    const desc = E.describePlacement(prior, App.state.plan, book());
    const confirm = h('input', { type: 'checkbox' });
    const garden = field('Garden', prior.gardenId, null, opts(gardens()));
    const bed = field('Bed', '', null, []);
    const zone = field('Irrigation zone', '', null, []);
    const depth = field('Depth (in, optional)', '', 'number');
    const distance = field('Distance from drip tape (in, optional)', '', 'number');
    const startAt = field('Relinked start time', local(), 'datetime-local');
    const probeId = field('Hardware probe ID (optional)', '');
    const noteInput = field('Placement note (optional)', '');
    function syncZones() {
      const { options, defaultZoneId } = zoneChoicesFor(garden.get(), bed.get());
      fillSelect(zone.control, options, defaultZoneId);
    }
    function syncBeds() {
      const beds = bedChoices(garden.get());
      fillSelect(bed.control, [['', beds.length ? 'Choose a bed' : 'No active beds in this garden'], ...beds], '');
      syncZones();
    }
    garden.control.onchange = syncBeds;
    bed.control.onchange = syncZones;
    syncBeds();
    sheet('Relink probe channel', [
      note('Start a fresh history on ' + probeName(prior) + (prior.endAt == null ? ' and end its current placement on ' + desc.bedDisplay + ' at the new start time.' : '.')),
      h('label.wf-choice', confirm, 'Confirm reusing this channel for another probe without merging histories'),
      garden.el,
      bed.el,
      zone.el,
      line(depth.el, distance.el),
      startAt.el,
      h('details.wf-section', h('summary', 'Hardware ID and note (optional)'), probeId.el, noteInput.el)
    ], 'Save relinked placement', () => {
      if (!confirm.checked) throw Error('Confirm relinking this channel before saving.');
      const startIso = whenRecorded(startAt.get());
      const res = E.relinkChannel(book(), {
        gateway: prior.gateway,
        gatewayId: prior.gatewayId,
        channel: prior.channel,
        probeId: probeId.get(),
        gardenId: garden.get(),
        bedId: bed.get(),
        zoneId: zone.get(),
        depthIn: depth.get(),
        distanceTapeIn: distance.get(),
        startAt: startIso,
        note: noteInput.get()
      }, {
        plan: App.state.plan,
        book: book(),
        uid: App.uid,
        now: Date.now(),
        confirmed: confirm.checked,
        replaceActive: prior.endAt == null
      });
      return save(res.book, 'Channel relinked', res.undoBook);
    });
  }
  function probePlacementsSection(id) {
    const b = book();
    const allActive = E.activePlacements(b);
    const own = allActive
      .filter(p => p.gardenId === id)
      .sort((a, c) => (a.endAt == null ? 0 : 1) - (c.endAt == null ? 0 : 1) || c.startAt.localeCompare(a.startAt) || a.id.localeCompare(c.id));
    if (!own.length) return null;
    const soilRows = activeSoil();
    const seenSources = new Set(soilRows.map(r => E.safeSourceKey(r)).filter(Boolean));
    const conflictingIds = new Set();
    for (const conflict of E.placementConflicts(allActive)) {
      conflictingIds.add(conflict.a.id);
      conflictingIds.add(conflict.b.id);
    }
    const hasConflict = own.some(p => conflictingIds.has(p.id));
    return h('details.wf-section', { open: true },
      h('summary', 'Probe placements · ' + own.length),
      hasConflict ? h('p.wf-error', { role: 'alert' }, 'Overlapping probe placements exist on the same channel. Affected readings stay unresolved until one entry is removed.') : null,
      own.map(p => {
        const desc = E.describePlacement(p, App.state.plan, b);
        const key = E.safeSourceKey(p);
        const hasOpenOnSource = Boolean(key && allActive.some(other => other.endAt == null && E.safeSourceKey(other) === key));
        const noReadingsYet = Boolean(p.endAt == null && key && !seenSources.has(key));
        const reasonText = p.reason === 'moved' ? 'Moved' : p.reason === 'relinked' ? 'Channel relinked' : 'Placed';
        const meta = [desc.zoneDisplay, desc.geometry, reasonText + ' ' + when(p.startAt), p.probeId ? 'Probe ' + p.probeId : null].filter(Boolean).join(' · ');
        return h('section.wf-task',
          line(h('strong', probeName(p)), desc.bedDisplay, p.endAt == null ? 'Current' : 'Ended ' + when(p.endAt)),
          note(meta),
          noReadingsYet ? h('p.wf-note', { dataset: { hook: 'wf-probe-health' } }, 'Health: Unknown · Last observed Unknown · Battery Unknown · Not used for suggestions') : null,
          p.note ? note(p.note) : null,
          conflictingIds.has(p.id) ? h('p.wf-error', { role: 'alert' }, 'Placement overlap — readings in this window stay unresolved.') : null,
          line(
            root.LRFMeterView ? h('button.btn.small', { type: 'button', onclick: () => root.LRFMeterView.openCard(p.id), dataset: { hook: 'wf-meter-open' } }, 'Meter card') : null,
            p.endAt == null ? button('Move probe', () => movePlacementForm(p), 'wf-probe-move') : null,
            p.endAt == null ? button('End placement', () => endPlacementForm(p), 'wf-probe-end') : null,
            (p.endAt == null || !hasOpenOnSource) ? button('Relink channel', () => relinkPlacementForm(p), 'wf-probe-relink') : null,
            button('Remove placement', () => confirmRemovePlacement(p, desc), 'wf-probe-remove')
          )
        );
      })
    );
  }
  function soilHistory(id) {
    const data=activeSoil(), all=data.filter(r=>r.gardenId===id).sort((a,b)=>b.at.localeCompare(a.at));
    if (!all.length) return null;
    const placements = E.activePlacements(book());
    const runGroups = W.groups(book(), 'run');
    const byKey=new Map(), latest=new Map(), bySource=new Map();
    for (const r of data) {
      const key=E.identity(r.gateway,r.channel,r);
      byKey.set(key,(byKey.get(key)||0)+1);
    }
    function attribution(r) {
      const res = E.resolvePlacement(placements, r, r.at);
      if (res.status === 'conflict') return h('b', 'Placement conflict — unresolved');
      if (res.status !== 'matched') return 'Garden-level reading';
      const desc = E.describePlacement(res.placement, App.state.plan, book());
      const bits = [desc.bedDisplay];
      if (res.placement.zoneId) bits.push(desc.zoneDisplay);
      if (desc.geometry) bits.push(desc.geometry);
      return bits.join(' · ');
    }
    function observation(r) {
      const key=E.identity(r.gateway,r.channel,r);
      const conflict=byKey.get(key)>1;
      return line(h('b',conflict?'Conflicting probe reports':soilLabel(r)), conflict?soilLabel(r):null,attribution(r),when(r.at),stale(r.at)?'Over 15 minutes old':null);
    }
    for (const r of all) {
      const key=JSON.stringify([r.gateway.toLowerCase(),r.channel,r.kind]);
      if (!latest.has(key)) latest.set(key,r);
      const sKey = E.safeSourceKey(r) || (r.gateway.toLowerCase() + '|' + r.channel);
      if (!bySource.has(sKey)) bySource.set(sKey, r);
    }
    const nowMs = Date.now();
    const healthRows = [...bySource.values()].map(sampleRow => {
      const health = E.probeHealth({
        source: sampleRow,
        readings: all,
        placements,
        waterings: runGroups,
        plan: App.state.plan,
        gardenId: id,
        now: nowMs
      });
      return h('div.wf-line',
        { dataset: { hook: 'wf-probe-health' } },
        probeName(sampleRow),
        h('strong', health.label),
        health.anomaly.detail || (health.freshness.status === 'stale' ? health.freshness.label : null),
        'Last observed ' + (health.lastObservedAt ? when(health.lastObservedAt) : 'Unknown'),
        health.battery.label,
        !health.eligibleForSuggestions ? 'Not used for suggestions' : null
      );
    });
    return h('details.wf-section',h('summary','Soil readings · '+all.length),
      healthRows,
      [...latest.values()].map(r=>line(probeName(r),observation(r),root.LRFMeterView?button('Meter card',()=>root.LRFMeterView.openForSource(id,r),'wf-meter-open'):null)),
      button('Reading history',()=>sheet('Probe history · '+gardenName(id),all.map(r=>h('section.wf-task',
        h('strong',probeName(r)),observation(r),button('Remove reading',()=>sheet('Remove this reading?',[note(probeName(r)+' · '+soilLabel(r)+' · '+when(r.at))],'Remove reading',()=>{
          const b=book();return save({...b,voids:{...b.voids,[r.id]:true}},'Probe reading removed');
        }),'wf-soil-remove'))),'Done'),'wf-soil-history'));
  }
  function runForm(initialZone, initialGarden=initialZone?.gardenId || gardenId) {
    const last=lastWateredGarden || W.groups(book(),'run').at(-1)?.chosen.gardenId;
    const start=initialGarden || gardens().find(g=>g.id===last)?.id || (gardens().length===1?gardens()[0].id:'');
    const garden=field('Garden watered',start,null,[['','Choose a garden'],...opts(gardens())]);
    const zone=field('Irrigation zone','',null,[]), injector=field('Dosatron used','',null,[]);
    const portion=field('When was the Dosatron on?','whole',null,[['whole','Entire watering'],['part','Part of the watering']]);
    const ratio=field('Ratio used',''), treated=field('Gallons with fertilizer','','number');
    const openedMs=Math.floor(Date.now()/60000)*60000;
    const openedIso=new Date(openedMs).toISOString();
    const openedAt=local(new Date(openedMs));
    let endedNowEndMs = null;
    let endedNowIso = '';
    let endedNowAt = '';
    let endedNowPrevAt = '';
    const at=field('Run started at',openedAt,'datetime-local'), elapsed=field('Actual minutes','','number'), meter=field('Metered gallons','','number');
    const planned=field('Planned minutes (optional)','','number');
    const status=field('Run status','Completed',null,['Completed','Interrupted','Skipped'].map(x=>[x,x]));
    const source=field('Evidence','Grower observation',null,['Grower observation','Controller record'].map(x=>[x,x]));
    const useRate=h('input',{type:'checkbox'}), rateText=h('span'), rateChoice=h('label.wf-choice',{dataset:{hook:'wf-run-rate'}},useRate,rateText), flowNote=h('p.wf-note',{dataset:{hook:'wf-run-flow'},hidden:true});
    const preview=h('p.wf-result',{role:'status',dataset:{hook:'wf-run-preview'}}), mixInfo=note('');
    let waterArea=null;
    const sameJob=h('input',{type:'checkbox'}), sameTime=note('');
    const collision=h('div.wf-stack',{hidden:true},sameTime,h('label.wf-choice',sameJob,'Add another report to this same watering'));
    let collisionJob='';
    const partial=h('div.wf-stack',treated.el,note('Leave the fertilized gallons blank if unknown.'));
    const feedFields=h('div.wf-stack',mixInfo,line(ratio.el,portion.el),partial);
    const feedSummary=h('strong'), editFeed=h('details.wf-section',h('summary','Change feed for this watering'));
    const timeMethod=h('details.wf-section',h('summary','Use actual minutes'),elapsed.el,rateChoice,flowNote);
    let shown=null, stock=null, suggested='', shownZone=null, automatic=false, forThisRun=false;
    function startIso() {
      const raw=at.get();
      if(endedNowIso && raw===endedNowAt) {
        if(Date.parse(endedNowIso)>Date.now()+60000) throw Error('Enter the time the work actually happened, up to now.');
        return endedNowIso;
      }
      if(raw===openedAt) {
        if(Date.parse(openedIso)>Date.now()+60000) throw Error('Enter the time the work actually happened, up to now.');
        return openedIso;
      }
      return whenRecorded(raw);
    }
    function isCurrentStart() {
      const raw=at.get();
      return raw===openedAt || (Boolean(endedNowAt) && raw===endedNowAt);
    }
    function onStartChanged() {
      const was = rateChoice.hidden;
      if (rateLabel() != null && was) {
        useRate.checked = true;
      }
      if (!forThisRun) {
        useDefault();
      } else {
        selectDosatron(ratio.get() === suggested ? null : ratio.get());
      }
    }
    function clearEndedNow() {
      endedNowEndMs = null;
      endedNowIso = '';
      endedNowAt = '';
      endedNowPrevAt = '';
    }
    function applyEndedNow() {
      if (!W.canEndNow(status.get(), elapsed.get())) {
        return;
      }
      const endMs = Math.floor(Date.now() / 60000) * 60000;
      const iso = W.runStartFromEnd(endMs, elapsed.get());
      if (!iso) {
        return;
      }
      if (endedNowEndMs == null) {
        endedNowPrevAt = at.get();
      }
      endedNowEndMs = endMs;
      endedNowIso = iso;
      endedNowAt = local(new Date(iso));
      at.control.value = endedNowAt;
      onStartChanged();
    }
    function syncEndedNow() {
      if (endedNowEndMs == null) {
        refresh();
        return;
      }
      const raw = at.get();
      const bound = raw === endedNowAt || (!endedNowAt && raw === endedNowPrevAt);
      if (!bound) {
        clearEndedNow();
        refresh();
        return;
      }
      if (!W.canEndNow(status.get(), '1')) {
        const prev = endedNowPrevAt;
        clearEndedNow();
        if (prev && at.get() !== prev) {
          at.control.value = prev;
          onStartChanged();
          return;
        }
        refresh();
        return;
      }
      if (!W.canEndNow(status.get(), elapsed.get())) {
        endedNowIso = '';
        endedNowAt = '';
        if (endedNowPrevAt && at.get() !== endedNowPrevAt) {
          at.control.value = endedNowPrevAt;
          onStartChanged();
          return;
        }
        refresh();
        return;
      }
      const iso = W.runStartFromEnd(endedNowEndMs, elapsed.get());
      if (!iso) {
        endedNowIso = '';
        endedNowAt = '';
        if (endedNowPrevAt && at.get() !== endedNowPrevAt) {
          at.control.value = endedNowPrevAt;
          onStartChanged();
          return;
        }
        refresh();
        return;
      }
      endedNowIso = iso;
      endedNowAt = local(new Date(iso));
      at.control.value = endedNowAt;
      onStartChanged();
    }
    const endedNowBtn = h('button.btn.small', { type: 'button', onclick: applyEndedNow, dataset: { hook: 'wf-ended-now' }, hidden: true }, 'Ended now');
    const startRow = line(at.el, endedNowBtn);
    editFeed.append(injector.el,feedFields);
    const feedSection=h('div.wf-stack',feedSummary,editFeed);
    // the day the run started: where the garden has a tape, its flow is the plantings in the ground that day
    function runDay() { try { return dayOfStamp(startIso()); } catch { return root.LRFEngine.s2d(local().slice(0,10)); } }
    /** Where the garden has a tape: the flow on the run's own day, from the plantings in the zone's beds then (H0). */
    function tapeFlowOn() {
      const tape=shownZone && shownZone.beds?.length && gardenFlow(garden.get());
      return tape?W.zoneFlowOn(App.state.engine,{beds:shownZone.beds},tape.gpm,runDay()):null;
    }
    /** The rate offered for an unmetered run, said on its tick; none, and the reason said, where nothing can be worked out. */
    function rateLabel() {
      const on=tapeFlowOn(), rate=!shownZone?null:on?on.gpm:W.zoneRate(shownZone,App.state.plan.beds);
      rateChoice.hidden=rate==null; if(rate==null) useRate.checked=false;
      rateText.textContent=rate==null?'':'Use '+num(rate,3)+' gal/min'+(on?' from the beds planted on that day':'')+' to estimate unmetered water for this run';
      flowNote.textContent=on && on.gpm==null?on.why+': gallons unknown unless metered.':''; flowNote.hidden=!flowNote.textContent;
      return rate;
    }
    /** When the watering started, for what stood in the tanks then. */
    function startedAt() { try { return startIso(); } catch { return now(); } }
    /** What feeds the beds being watered, by the set-up of today: a watering typed in for an earlier day is asked about, not assumed. */
    function usual() {
      if(!shownZone || !isCurrentStart() || at.get().slice(0,10)!==local().slice(0,10)) return null;
      const all=App.state.plan.beds.filter(b=>b.gardenId===garden.get() && visibleBed(b)), own=all.filter(b=>shownZone.beds?.includes(b.id));
      return D.sourceOfAll(book(),own.length?own:all);
    }
    /** The feed to offer: a Dosatron's id, 'plain' for water only (a Dosatron whose tanks have run out gives that too), or '' where it is not known. */
    function offered() {
      const source=usual(), d=source?.dosatron;
      if(!source) return '';
      if(source.plain || D.ranDry(book(),d,startedAt())) return 'plain';
      try {D.fed(book(),d,'whole',d.ratio,null,startedAt());return d.id;} catch {return '';}
    }
    function useDefault() {
      const id=offered();
      automatic=!!id;forThisRun=false;
      injector.control.value=id;
      portion.control.value='whole';treated.control.value='';
      editFeed.open=false;
      selectDosatron();
    }
    function options(f,entries,selected) {
      f.control.replaceChildren(...entries.map(([value,label])=>h('option',{value},label)));
      f.control.value=selected;
    }
    function loadChoices(zoneId) {
      waterArea=garden.get()?acreBasis(seasonFigures(garden.get())):null;
      const zones=garden.get()?rows('zones',garden.get()):[];
      const general={id:JSON.stringify(['garden watering',garden.get()]),name:'Garden watering',gardenId:garden.get(),beds:[]};
      const own=zones.filter(z=>z.id!==general.id);
      options(zone,[['','Choose a zone'],...opts(own),[general.id,'Garden watering · no specific zone']],
        zones.some(z=>z.id===zoneId) || zoneId===general.id?zoneId:(own.length===1?own[0].id:own.length?'':general.id));
      options(injector,[['','Not said'],['plain','Water only'],...opts(D.all(book()))],'');
      zone.el.hidden=!garden.get() || (!own.length && !initialZone);
      feedSection.hidden=!garden.get();
      function selectZone(keepOverride=false) {
        shownZone=zones.find(z=>z.id===zone.get()) || (zone.get()===general.id?general:null);
        useRate.checked=rateLabel()!=null;
        if(keepOverride && forThisRun) refresh();else useDefault();
      }
      zone.control.onchange=()=>selectZone(true);
      selectZone();
    }
    /** What stood in the tanks at the start of the watering, and the scale it was mixed for. A scale typed in stands when only the time is changed. */
    function selectDosatron(typed=null) {
      shown=D.one(book(),injector.get());
      const dial=shown?D.scaleThen(book(),shown,startedAt()):null;
      ratio.control.value=typed ?? (dial?'1:'+dial:'');
      suggested=dial?'1:'+dial:'';
      feedFields.hidden=!shown;
      stock=null;
      if(shown) {
        try {stock={feed:D.fed(book(),shown,'whole',dial,null,startedAt())};mixInfo.textContent='Stock per gallon: '+amounts(stock.feed.stock);}
        catch(error) {mixInfo.textContent=error.message;}
      }
      refresh();
    }
    function record() {
      if(!garden.get() || !gardens().some(g=>g.id===garden.get())) throw Error('Choose the garden you watered.');
      if(!shownZone) throw Error('Choose a zone or select garden watering.');
      // a run keeps its zone's typed rate; where the garden has a tape it also stores its flow on its own day, never worked again
      const typed=W.zoneRate(shownZone,App.state.plan.beds), on=tapeFlowOn();
      const recordedBeds=on?(shownZone.beds || []).filter(bid=>App.state.engine.bedOf(bid)):shownZone.beds;
      // a metered run stores its flow too, only to share its gallons among its beds
      const flow=on && (on.gpm==null || useRate.checked || meter.get()!=='')?W.storedFlow(on,W.flowBasis(gardenFlow(garden.get()).kit)):null;
      const r=W.run({...shownZone,beds:recordedBeds,rate:on?(flow?typed:null):useRate.checked?typed:null},{id:'',at:startIso(),elapsed:elapsed.get(),meter:meter.get(),planned:planned.get(),status:status.get(),source:source.get()});
      if(flow) r.flow=flow;
      if(automatic && status.get()!=='Skipped' && offered()!==injector.get()) throw Error('What feeds these beds changed. Open the feed options and choose what ran.');
      if(status.get()!=='Skipped' && injector.get()) {
        if(shown && JSON.stringify(D.one(book(),shown.id))!==JSON.stringify(shown)) throw Error('The Dosatron changed. Choose it again to confirm it.');
        r.feed=shown?D.fed(book(),shown,portion.get(),readRatio(ratio.get()),treated.get(),r.at):W.injectedFeed(null,null,'plain');
        const volume=W.water({chosen:r,reports:[r]});
        if(r.feed.mode==='part' && volume.gallons!=null && r.feed.treated>volume.gallons) throw Error('Gallons with fertilizer exceed the total water applied.');
      }
      return r;
    }
    function refresh() {
      endedNowBtn.hidden=!W.canEndNow(status.get(),elapsed.get());
      partial.hidden=portion.get()!=='part';
      let setting=shown?shown.name:'';
      if(stock && ratio.get()) {
        try {
          const dial=readRatio(ratio.get()), n=W.stockConcentration(stock.feed.stock,dial).n;
          setting+=' · 1:'+num(dial,2)+(n==null?'':' · '+num(n,1)+' ppm N');
        } catch {}
      }
      feedSummary.textContent=shown?setting+(portion.get()==='part'?' · partial':''):injector.get()==='plain'?'Water only':'';
      feedSummary.hidden=!feedSummary.textContent;
      editFeed.querySelector('summary').textContent=automatic || forThisRun?'Change feed for this watering':(!isCurrentStart() || at.get().slice(0,10)!==local().slice(0,10)) && D.all(book()).length?'Feed · choose what ran':'Feed (optional)';
      feedSection.hidden=!garden.get() || status.get()==='Skipped';
      collision.hidden=true;
      try {
        const row=record(), group={chosen:row,reports:[row]}, volume=W.water(group);
        const job=W.nextJob(book(),row.job);
        if(job!==collisionJob) {sameJob.checked=false;collisionJob=job;}
        collision.hidden=!rows('reports',garden.get()).some(r=>r.kind==='run' && r.job===job && !book().voids?.[r.id]);
        if(!collision.hidden) sameTime.textContent='A watering here already starts at '+when(row.at)+'. For a separate watering, change the start time above.';
        const delivery=W.feedDelivery(group);
        const estimate=delivery?.totals?.n;
        const span=row.status!=='Skipped' && row.elapsed>0?W.runWindow(row.at,row.elapsed):'';
        preview.textContent=[span,volume.gallons==null?'Gallons unknown':num(volume.gallons,2)+' gal · '+volume.basis,
          estimate!=null?num(estimate,4)+' lb N estimated'+(waterArea?.area>0?' · '+num(estimate*43560/waterArea.area,2)+' lb N/acre over '+waterArea.label:''):deliveryLine(delivery)].filter(Boolean).join(' · ');
      } catch(error) {preview.textContent=meter.get() || elapsed.get()?error.message:'Enter metered gallons, actual minutes, or both.';}
    }
    function show() {
      sheet('Record watering',[garden.el,zone.el,h('fieldset.wf-group',h('legend','Water applied'),meter.el,timeMethod,startRow),feedSection,collision,
        h('details.wf-section',h('summary','Time, status and controller details'),line(status.el,planned.el),source.el),preview],'Save watering',()=>{
        const row=record(), b=book(), z=b.zones?.[shownZone.id];
        if(shownZone.id!==JSON.stringify(['garden watering',garden.get()]) && JSON.stringify(z)!==JSON.stringify(shownZone)) throw Error('The zone changed. Choose the zone again before saving.');
        row.id=App.uid();row.entered=now();row.job=W.nextJob(b,row.job);
        Object.assign(row,E.station(shownZone.controller,shownZone.station));
        const related=rows('reports',row.gardenId).filter(r=>!b.voids?.[r.id] && r.kind==='run' && r.job===row.job);
        if(related.some(r=>W.sameRunEvidence(r,row))) throw Error('This watering is already recorded. For a separate watering, change the start time.');
        if(related.length && (!sameJob.checked || collisionJob!==row.job)) {
          refresh();
          const details=at.el.closest('details');
          if(details) details.open=true;
          throw Error('Change the start time or confirm that both reports describe the same watering.');
        }
        const proposed=W.put(b,'reports',row), group=W.groups(proposed,'run').find(g=>g.id===row.job);
        const water=group && W.water(group), dose=group && W.feedDelivery(group);
        const receipt=group?.unsettled.length?['Watering saved for review']:[
          'Watering recorded',water?.gallons!=null?num(water.gallons,2)+' gal'+(water.basis==='Estimated'?' estimated':''):null,
          dose?.plain?'Water only':dose?.totals?.n!=null?num(dose.totals.n,4)+' lb N estimated':null];
        const ok=report(row,[...receipt,gardenName(row.gardenId)].filter(Boolean).join(' · '));
        if(ok) lastWateredGarden=row.gardenId;
        if(ok && App.state.view==='water' && lens!=='This week') {
          gardenId=row.gardenId; lens='Irrigation';
          const date=new Date(row.at);
          period=local(date).slice(0,10)===local().slice(0,10)?'Today':'Last 7 days';
          if(!insidePeriod(row)) period='Season';
          render();
          if(!insidePeriod(row)) {
            const saved=W.groups(book(),'run').find(g=>g.id===row.job);
            if(saved) sheet('Watering recorded',[note(gardenName(row.gardenId)),history(saved,'run')],'Done');
          }
        }
        return ok;
      },'wf-work-sheet');
      refresh();
      (garden.get()?meter.control:garden.control).focus({preventScroll:true});
    }
    garden.control.addEventListener('change',()=>loadChoices());
    function override() {automatic=false;forThisRun=true;}
    injector.control.addEventListener('change',()=>{override();portion.control.value='whole';treated.control.value='';selectDosatron();});
    for(const f of [portion,ratio,treated]) f.control.addEventListener('input',()=>{override();refresh();});
    at.control.addEventListener('input', () => {
      clearEndedNow();
      onStartChanged();
    });
    elapsed.control.addEventListener('input', syncEndedNow);
    status.control.addEventListener('input', syncEndedNow);
    status.control.addEventListener('change', syncEndedNow);
    for (const f of [meter, planned, source]) {
      f.control.addEventListener('input', refresh);
    }
    useRate.addEventListener('change',refresh);
    loadChoices(initialZone?.id); show();
  }
  function deliveryLine(result) {
    if(!result) return '';
    if(result.held) return 'Fertilizer estimate awaiting review';
    if(result.plain) return 'Water only';
    const {feed,totals}=result;
    const concentration=W.stockConcentration(feed.stock,feed.ratio).n;
    const products=Object.values(feed.stock).map(p=>p.name).join(' + ');
    return feed.tankName+' · '+products+' · 1:'+num(feed.ratio,2)+(concentration==null?'':' · '+num(concentration,1)+' ppm N')+' · '+(totals?
      num(result.gallons,2)+' gal with fertilizer · '+(totals.n==null?'N unknown':num(totals.n,4)+' lb N estimated'):'fertilized volume unknown');
  }
  function reconcile(group, kind) {
    const isRun=kind==='run', supply=kind==='count'||kind==='delivery';
    if (group.overlap) {
      const matches=W.groups(book(),'run').filter(g=>group.overlap.includes(g.id));
      sheet('Check duplicate station runs',[note('The same Hunter station and start time occur on multiple runs. Their minutes and gallons are held until the extra entry is taken back.'),matches.map(g=>line(
        h('b',gardenName(g.chosen.gardenId)+' · '+g.chosen.label),when(g.chosen.at),duration(g.elapsed ?? g.chosen.elapsed),quantity(g.chosen.meter,'gal'),
        button('Take back this run',()=>sheet('Take back '+g.chosen.label+'?',[note(gardenName(g.chosen.gardenId)+' · '+when(g.chosen.at))],'Take back',()=>takeBack(g)),'wf-overlap-remove')))],'Done');
      return;
    }
    const describe=r=>supply ? amounts(r.items)+(r.bagLb?' · '+num(r.bags)+' bags × '+num(r.bagLb,3)+' lb + '+num(r.loose,3)+' lb loose':'')+(r.reference?' · '+r.reference:'') : isRun ? [r.status, quantity(r.elapsed,'min')+' elapsed', (r.planned==null?'Planned time unknown':quantity(r.planned,'min')+' planned'),
      (r.meter==null?'Meter reading unknown':quantity(r.meter,'gal')+' metered'),
      r.rate==null?'No rated flow':num(r.rate,3)+' gal/min rated',
      r.flow?(r.flow.gpm==null?'Tape flow unknown: '+(r.flow.why||'not worked out'):num(r.flow.gpm,3)+' gal/min from the beds planted that day'):group.reports.some(x=>x.flow)?'No tape flow':null,r.beds?.length?'Beds '+bedNames(r.beds):'Served beds unknown',r.source,stationText(r),r.reference,r.feed?deliveryLine(W.feedDelivery({chosen:r,reports:[r]})):'Feed not said'].filter(Boolean).join(' · ') :
      kind==='spread' ? amounts(r.items)+' · '+(r.beds.length?r.beds.length+' treated beds':'whole garden') : amounts(r.items)+' · '+num(r.gallons,2)+' gal final · '+(r.remainder==null?'remainder unknown':num(r.remainder,2)+' gal carried');
    function decide(r,choice) {
      const live=W.groups(book(),kind).find(g=>g.id===group.id);
      if(!live){close();return;}
      if(live.reports.map(x=>x.id).join('/')!==group.reports.map(x=>x.id).join('/')){reconcile(live,kind);return;}
      const b=book(), review={...b.review}, accepted={...b.accepted};
      if(choice==='separate') review[r.id]='separate';
      else { accepted[group.id]=r.id; for(const seen of group.reports) if(review[seen.id]!=='separate') review[seen.id]='same'; }
      if(save({...b,review,accepted},'History decision saved')) close();
    }
    sheet('Review '+(isRun?'run evidence':supply?'stock reports':'application reports'),group.reports.map(r=>h('section.wf-task', h('strong',when(r.at)),note('Entered '+when(r.entered)),note(describe(r)),
      line(button('Use these figures for the same job',()=>decide(r,'same'),'wf-use-report'),(kind==='refill'||kind==='delivery') && r.id!==group.chosen.id ? button(kind==='refill'?'Count as a separate refill':'Count as a separate delivery',()=>decide(r,'separate'),'wf-separate') : null))),'Done');
  }
  function takeBack(group) {
    const current = book();
    const voids = { ...current.voids };
    for (const r of group.reports) voids[r.id] = true;
    const ok = save({ ...current, voids, cancelled: { ...current.cancelled, [group.id]: true } }, 'Entry taken back');
    if (ok) close();
    return ok;
  }
  function history(group, kind) {
    const r=group.chosen, run=kind==='run', w=run && W.water(group);
    return h('details.wf-history',h('summary',h('b',r.label),' · '+when(r.at)+' · '+(run ? group.workConflict?'Run details disputed':r.status+' · '+duration(group.elapsed ?? r.elapsed) : amounts(r.items)),group.unsettled.length?' · Review reports':''),
      note(run ? (group.planned==null?'Planned time unconfirmed':num(group.planned,2)+' min planned')+' · '+(w.gallons==null?(w.basis==='Unknown'?'Gallons unknown':w.basis):num(w.gallons,2)+' gal · '+w.basis)+' · '+[...new Set(group.reports.map(x=>x.source))].join(' + ') :
      kind==='spread' ? 'Applied to '+(r.beds.length?'beds '+bedNames(r.beds):'the whole garden') : r.recipe+' · '+(r.gallons==null?'Final stock volume unknown':num(r.gallons,2)+' gal final stock')+' · '+(r.remainder==null?'Remainder unknown':num(r.remainder,2)+' gal carried')+' · Delivery unknown'),
      run && W.feedDelivery(group)?note(deliveryLine(W.feedDelivery(group))):null,
      run || kind==='refill' ? note(r.beds?.length?'Served beds '+bedNames(r.beds):'Served beds unknown') : null,
      run && !group.workConflict && r.status!=='Skipped'?button('Attach Hunter meter reading',()=>attachMeter(group),'wf-hunter-meter'):null,
      line(group.reports.length>1 || group.overlap?button('Review reports',()=>reconcile(group,kind),'wf-review'):null,button('Take back entry',()=>sheet('Take back '+r.label+'?',[note('Remove this physical job from totals. Its reports stay in the plan.')],'Take back',()=>takeBack(group)),'wf-take-back')));
  }
  // ── H0: drip tape, regulators and injectors; a garden's tape; flow from the plantings in the ground ──
  const KINDS = [['tapes','Drip tape','tape'],['regulators','Pressure regulators','regulator'],['injectors','Injectors','injector']];
  const dayOfStamp = stamp => root.LRFEngine.s2d(local(new Date(stamp)).slice(0,10));
  const gardenFlow = gardenId => W.gardenFlow(book(),gardenId);
  const zoneRateOn = (zone, date) => (zone ? W.zoneRateOn(book(),App.state.engine,zone,date).gpm : null);
  /** The runs as they were recorded: a run's flow is stored when it is recorded (or worked again on the grower's word), never on reading. */
  const runGroups = (b=book()) => W.groups(b,'run');
  /** The flow a garden's tape gives a run, worked from the plantings in its own served beds on its own day: what is stored on it. */
  function flowFor(setup, gardenId) {
    const kit=W.gardenKit({...book(),setups:{...book().setups,[gardenId]:setup}},gardenId);
    if(!kit.tape) return ()=>null;
    const per=W.zoneFactor(kit.tape,setup).gpm, en=App.state.engine, basis=W.flowBasis(kit);
    return r => (W.hasTime(r.at) ? W.runFlowOn(en, r, per, dayOfStamp(r.at), basis) : undefined);
  }
  /** Each zone's past runs before and after, as reflowRuns worked them: said before anything is kept. Then the runs it leaves as they
   *  were recorded, and why: the plan holds nothing in the ground in their beds on their day, or a recorded bed was removed (#142). */
  function reflowLines(zones) {
    const gal=(v,unknown)=>num(v,2)+' gal'+(unknown?' + '+unknown+' unknown':'');
    const changed=zones.filter(z=>z.runs).map(z=>h('p.wf-note',{dataset:{hook:'wf-reflow'}},(z.label||'Zone')+' · '+countOf(z.runs,'past run')+' · '+gal(z.before,z.unknownBefore)+' → '+gal(z.after,z.unknownAfter)));
    const left=[
      ...zones.filter(z=>z.left).map(z=>h('p.wf-note',{dataset:{hook:'wf-reflow-left'}},(z.label||'Zone')+' · '+countOf(z.left,'past run')+' left as recorded · '+W.NOTHING)),
      ...zones.filter(z=>z.leftRemoved).map(z=>h('p.wf-note',{dataset:{hook:'wf-reflow-left'}},(z.label||'Zone')+' · '+countOf(z.leftRemoved,'past run')+' left as recorded · '+W.REMOVED)),
    ];
    return [...(changed.length?changed:[h('p.wf-note',{dataset:{hook:'wf-reflow'}},'No past run changes.')]),...left];
  }
  function equipmentForm(kind, afterSave) {
    const tape=kind==='tapes', reg=kind==='regulators';
    const fields=tape?[['name','Name'],['spacing','Emitter spacing (in)'],['gpm','Rated flow (gpm per 100 ft)'],['psi','Rated at (psi)'],['exponent','Emitter exponent'],['minPsi','Lowest pressure (psi)'],['maxPsi','Highest pressure (psi)']]:
      reg?[['name','Name'],['psi','Pressure (psi)'],['minGpm','Lowest flow (gpm)'],['maxGpm','Highest flow (gpm)']]:[['name','Name'],['maxGpm','Highest flow (gpm)'],['minRatio','Strongest ratio (1:…)'],['maxRatio','Weakest ratio (1:…)']];
    const boxes=fields.map(([key,label])=>[key,field(label,'',key==='name'?'text':'number')]);
    sheet('Other '+KINDS.find(k=>k[0]===kind)[2],[note('From the maker’s sheet.'),boxes.map(([,f])=>f.el)],'Save',()=>{
      const row=W.equipmentItem(kind,App.uid(),Object.fromEntries(boxes.map(([key,f])=>[key,f.get()])));
      const ok=storeRow(kind,row,row.name+' saved'); if(ok && afterSave) afterSave(row); return ok;
    },'',afterSave?()=>afterSave(null):close);
  }
  const kitText = (kind, x) => kind==='tapes'?num(x.gpm,2)+' gpm/100 ft at '+num(x.psi)+' psi · exponent '+num(x.exponent,2)+' · '+num(x.minPsi)+'–'+num(x.maxPsi)+' psi':
    kind==='regulators'?num(x.psi)+' psi · '+num(x.minGpm,2)+'–'+num(x.maxGpm,2)+' gpm':'up to '+num(x.maxGpm,2)+' gpm · 1:'+num(x.maxRatio)+' to 1:'+num(x.minRatio);
  /** The three lists, the makers' rows, the grower's own, and the farm's standard of each. */
  function equipmentLists() {
    const b=book();
    sheet('Tape, regulators and injectors',[note('The farm’s standard of each is offered when a garden’s tape is chosen. A garden may differ.'),
      KINDS.map(([kind,title])=>{
        const list=W.equipment(b,kind), chosen=W.standard(b,kind);
        const pick=field('Farm standard',chosen.id,null,opts(list));
        pick.control.dataset.hook='wf-standard';
        pick.control.onchange=()=>{const now=book();save({...now,standard:{...now.standard,[kind]:pick.get()}},'Farm standard · '+W.piece(now,kind,pick.get()).name);equipmentLists();};
        return board(title,list.length,list.map(x=>h('div.wf-entry',{dataset:{hook:'wf-kit-row'}},h('strong',x.name),note(kitText(kind,x)))),pick.el,
          button('Other…',()=>equipmentForm(kind,()=>equipmentLists()),'wf-kit-other'));
      })],'Done',null,'wf-wide');
  }
  /**
   * A garden's tape. Choosing or changing it works the garden's past unmetered runs again once, in the same step, from the
   * plantings in the ground on each run's day; the sheet first shows each zone's flow in use now and with this tape today, and
   * its past runs' gallons before and after. preset: what is chosen in the boxes as the sheet opens (a piece just typed in).
   */
  function tapeSetup(id, preset={}) {
    const b=book(), own=b.setups?.[id], kit0=W.gardenKit(b,id), g=gardens().find(x=>x.id===id), kinds={tapes:'tape',regulators:'regulator',injectors:'injector'};
    const fields={};
    const pick=(kind,value)=>{const word=kinds[kind], f=field(word[0].toUpperCase()+word.slice(1),value,null,[...opts(W.equipment(book(),kind)),['other','Other…']]);
      f.control.onchange=()=>{if(f.get()==='other') equipmentForm(kind,row=>tapeSetup(id,{...current(),...(row?{[kind]:row.id}:{})}));else refresh();};return f;};
    for(const kind of Object.keys(kinds)) {
      const chosenId=preset[kind] || own?.[kinds[kind]];
      fields[kind]=pick(kind,W.piece(b,kind,chosenId)?chosenId:W.standard(b,kind).id);
    }
    const {tapes:tape,regulators:regulator,injectors:injector}=fields;
    tape.control.dataset.hook='wf-kit-tape'; regulator.control.dataset.hook='wf-kit-regulator'; injector.control.dataset.hook='wf-kit-injector';
    const psi=field('Pressure at the tape (psi, optional)',preset.psi ?? own?.psi ?? '','number'), catchMl=field('Catch test: one emitter, 5 minutes (mL, optional)',preset.catchMl ?? own?.catchMl ?? '','number');
    const current=()=>({tapes:tape.get()==='other'?'':tape.get(),regulators:regulator.get()==='other'?'':regulator.get(),injectors:injector.get()==='other'?'':injector.get(),psi:psi.get(),catchMl:catchMl.get()});
    const result=h('div.wf-stack',{role:'status',dataset:{hook:'wf-setup-preview'}});
    const today=root.LRFEngine.s2d(local().slice(0,10));
    function draft() {
      const read=(f,label)=>f.get()===''?null:W.number(f.get(),label,0.000001);
      return {gardenId:id,tape:tape.get(),regulator:regulator.get(),injector:injector.get(),psi:read(psi,'the pressure at the tape'),catchMl:read(catchMl,'the millilitres caught')};
    }
    /** The book as it would stand: the setup, and the past runs worked again with it. */
    function proposed() {
      const d=draft(), now=book();
      if(!W.piece(now,'tapes',d.tape)) throw Error('Choose a tape.');
      const re=W.reflowRuns(now,id,flowFor(d,id));
      return {d,next:{...re.book,setups:{...now.setups,[id]:d}},zones:re.zones};
    }
    function refresh() {
      try {
        const {d,next,zones:past}=proposed(), kit=W.gardenKit(next,id), flow=W.zoneFactor(kit.tape,d);
        const zones=rows('zones',id), flows=zones.map(z=>({name:z.name,old:zoneRateOn(z,today),gpm:W.zoneFlowOn(App.state.engine,z,flow.gpm,today)}));
        // replaceChildren writes a null as the word "null": only what is there goes in
        result.replaceChildren(...[note(num(flow.gpm,3)+' gpm per 100 ft · '+flow.basis+(d.catchMl?' (rated catch '+num(W.ratedCatch(kit.tape),1)+' mL)':'')),
          ...flows.map(x=>line(h('b',x.name),'Now '+(x.old==null?'flow unknown':num(x.old,3)+' gpm'),'With this tape today '+(x.gpm.gpm==null?x.gpm.why:num(x.gpm.gpm,3)+' gpm'))),
          zones.length?null:note('No zones yet. Add one to work out its flow.'),
          note(PAST_RUNS),...reflowLines(past),
          ...W.kitWarnings(kit,flows.map(x=>({name:x.name,gpm:x.gpm.gpm}))).map(text=>h('p.wf-note',{dataset:{hook:'wf-setup-warning'}},text))].filter(Boolean));
      } catch(ex) {result.replaceChildren(note(ex.message));}
    }
    for(const f of [psi,catchMl]) f.control.addEventListener('input',refresh);
    refresh();
    const clearing=W.reflowRuns(b,id,()=>null);
    const canClear=Boolean(own || clearing.zones.some(z=>z.runs));
    sheet('Drip tape · '+g.name,[
      kit0.missingTape?h('p.wf-note',{dataset:{hook:'wf-missing-tape'}},'Saved tape is no longer on the list. Pick one below, or use the typed flow again.'):null,
      note('Lines are set on each planting. Until a tape is chosen here, this garden’s zones keep their typed flow.'),tape.el,line(regulator.el,injector.el),
      h('details.wf-section',{open:!!(own?.psi || own?.catchMl || preset.psi || preset.catchMl)},h('summary','Pressure at the tape or a catch test'),line(psi.el,catchMl.el)),result,
      canClear?h('details.wf-section',h('summary','Use the typed flow again'),note('Past runs go back to their typed flow:'),...reflowLines(clearing.zones),
        button('Use the typed flow again',()=>{
          let next=clearing.book;
          if(own) {
            const setups={...clearing.book.setups};
            delete setups[id];
            next={...clearing.book,setups};
          }
          if(save(next,own?'Drip tape cleared · '+g.name:'Use the typed flow again · '+g.name)) gardenCard(id);
        },'wf-setup-clear')):null],
      own && !kit0.missingTape?'Save':'Use this tape',()=>{
        const {d,next}=proposed();
        if(!save(next,'Drip tape · '+g.name+' · '+W.piece(next,'tapes',d.tape).name)) return false;
        gardenCard(id);
      },'',()=>gardenCard(id));
  }
  /** "Work past waterings again": after a line count or a date is corrected, the garden's past unmetered runs worked again from the
   *  plantings as they now stand, shown before and after; nothing changes until it is confirmed. No other edit changes a stored run. */
  function reflowSheet(id) {
    const g=gardens().find(x=>x.id===id), own=book().setups?.[id];
    if(!own || !gardenFlow(id)) return;
    const re=W.reflowRuns(book(),id,flowFor(own,id));
    sheet('Work past waterings again · '+g.name,[note(PAST_RUNS),...reflowLines(re.zones)],
      'Work them again',()=>{ if(re.zones.some(z=>z.runs) && !save(re.book,'Past waterings worked again · '+g.name)) return false; gardenCard(id); },'',()=>gardenCard(id));
  }
  /** Clear stored tape flows (and any dangling missing-tape setup) so past runs return to their typed flow, shown before and after (#142). */
  function clearFlowsSheet(id) {
    const g=gardens().find(x=>x.id===id);
    if(!g) return;
    const b=book();
    const re=W.reflowRuns(b,id,()=>null);
    const hasSetup=Boolean(b.setups?.[id]);
    sheet('Use the typed flow again · '+g.name,[note('Past runs go back to their typed flow:'),...reflowLines(re.zones)],
      'Use the typed flow again',()=>{
        if(!re.zones.some(z=>z.runs) && !hasSetup) {
          gardenCard(id);
          return;
        }
        let next=re.book;
        if(hasSetup) {
          const setups={...next.setups};
          delete setups[id];
          next={...next,setups};
        }
        if(!save(next,'Use the typed flow again · '+g.name)) return false;
        gardenCard(id);
      },'',()=>gardenCard(id));
  }
  /** What a garden's past runs were worked with, against its tape now: said, never changed (only Work past waterings again changes them). */
  const PAST_RUNS='Past runs, worked again from the plantings in the ground on the day each ran. A metered run keeps its metered gallons and only gains its shares by bed:';
  function flowSaid(status, hook='wf-flow-status', mode='tape') {
    if(mode==='missing') {
      const runsPart=status.other?' · '+countOf(status.other,'past run')+' in all years still on a tape flow':'';
      return h('p.wf-note',{dataset:{hook}},'Saved tape missing from the list'+runsPart+'. Choose a tape, or use the typed flow again.');
    }
    if(mode==='none') {
      return status.other?h('p.wf-note',{dataset:{hook}},'In all years: '+countOf(status.other,'past run')+' still on an earlier tape. Use the typed flow again to clear it.'):null;
    }
    const parts=[status.other?countOf(status.other,'past run')+' worked with a tape or pressure that is not this garden’s now':'',
      status.none?countOf(status.none,'past run')+' with no flow by bed':''].filter(Boolean);
    return parts.length?h('p.wf-note',{dataset:{hook}},'In all years: '+parts.join(' · ')+'. Work past waterings again to work them with this tape.'):null;
  }
  /** The ledger by bed and week, from logged waterings, beside the garden's own figures. Each run is shared among the beds it recorded (r.beds) by the flow stored on it; a run with no stored flow has no share by bed. */
  function bedLedger(id) {
    const g=gardens().find(x=>x.id===id);
    if(!g) return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week'),note('Choose this garden’s drip tape to see water and feed by bed.'));
    const b=book(), kit=W.gardenKit(b,id);
    if(!kit.tape && !kit.missingTape) {
      const noTapeStatus=W.flowStatus(b,id,null);
      return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week'),note('Choose this garden’s drip tape to see water and feed by bed.'),
        flowSaid(noTapeStatus,'wf-flow-status','none'));
    }
    const year=App.planYear(), basis=W.bedBasis(App.state.engine,g), runs=[];
    const status=kit.tape?W.flowStatus(book(),id,W.flowBasis(W.gardenKit(book(),id)),flowFor(book().setups[id],id)):W.flowStatus(b,id,null);
    for(const group of runGroups()) {
      const r=group.chosen;
      if(r.gardenId!==id || new Date(r.at).getFullYear()!==year || r.status==='Skipped') continue;
      const shares=W.runBeds(group);
      if(!shares) continue;
      const day=dayOfStamp(r.at), volume=W.water(group), dose=W.feedDelivery(group);
      const monday=new Date(day); monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
      runs.push({week:local(monday).slice(0,10),gallons:volume.gallons,totals:!dose || dose.plain?null:dose.totals || {n:null,p:null,k:null},
        beds:shares});
    }
    const L=W.ledger(runs,basis.areaOf,basis.area,bid=>!App.state.engine.bedOf(bid)), cell=v=>h('td',v==null?'Unknown':num(v,2));
    const name=bid=>bedNames([bid]);
    const rowLabel=x=>x.removed?(x.removedCount>1?'Beds since removed':'A bed since removed'):'Bed '+name(x.bed);
    const row=(label,x)=>h('tr',{dataset:{hook:'wf-ledger-row'}},h('th',{scope:'row'},label),
      x.removed?h('td',x.gallons==null?'Unknown':num(x.gallons,2)+' gal'):cell(x.inches),
      ...(x.removed?nutrients.map(([k])=>h('td',x.unknown[k]?'Unknown':num(x.pounds[k],3)+' lb')):[cell(x.n),cell(x.p),cell(x.k)]));
    const head=()=>h('thead',h('tr',['Bed','in',...nutrients.map(([,n])=>n+' lb/acre')].map(t=>h('th',{scope:'col'},t))));
    return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week · '+year),
      L.garden?[h('table.wf-nutrients',h('caption','Logged waterings · over '+basis.label),head(),h('tbody',L.season.map(x=>row(rowLabel(x),x)),row('Garden · runs of known gallons',L.garden))),
        L.garden.notCounted?h('p.wf-note',{dataset:{hook:'wf-ledger-uncounted'}},countOf(L.garden.notCounted,'run')+' of unknown gallons not counted in the garden’s row.'):null,
        L.garden.unplantedGallons?h('p.wf-note',{dataset:{hook:'wf-ledger-unplanted'}},num(L.garden.unplantedGallons,2)+' gal went on with nothing planted ('+countOf(L.garden.unplantedRuns,'run')+', counted in the garden’s row only).'):null,
        L.garden.feedUnknown?h('p.wf-note',{dataset:{hook:'wf-ledger-feed-unknown'}},countOf(L.garden.feedUnknown,'run')+' with feed not known: the garden’s nutrients are unknown where those runs’ are.'):null,
        L.weeks.length?h('details.wf-more',h('summary','By week'),h('table.wf-nutrients',head(),h('tbody',L.weeks.map(x=>row('Week of '+x.week+' · '+rowLabel(x),x))))):null]:note('No watering with planted beds logged this season.'),
      flowSaid(status,'wf-flow-status',kit.missingTape?'missing':'tape'));
  }
  const nutrients = [['n','N'],['p','P₂O₅'],['k','K₂O']];
  function seasonFigures(id) {
    const garden=gardens().find(g=>g.id===id), year=App.planYear(), key=JSON.stringify([id,year]);
    const target=book().targets?.[key], beds=App.state.plan.beds.filter(b=>b.gardenId===id && b.active!==false && App.state.engine.isSoilBed(b));
    const areaBeds=beds.reduce((sum,b)=>sum+b.w*b.l,0), floor=(garden.measuredSize?.widthFt||0)*(garden.measuredSize?.lengthFt||0);
    function recorded(kind) {
      const jobs=W.groups(book(),kind).filter(g=>g.chosen.gardenId===id && new Date(g.chosen.at).getFullYear()===year);
      if (!jobs.length) return null;
      const totals=W.nutrientTotals(jobs.flatMap(g=>Object.values(g.chosen.items)));
      return {totals, disputed:jobs.some(g=>g.unsettled.length)};
    }
    const byWeek=new Map(), deliveries=[];
    for(const group of runGroups()) {
      const date=new Date(group.chosen.at);
      if(group.chosen.gardenId!==id || date.getFullYear()!==year) continue;
      const delivery=W.feedDelivery(group);
      if(!delivery || delivery.plain) continue;
      delivery.at=group.chosen.at;
      date.setDate(date.getDate()-(date.getDay()+6)%7);
      const week=local(date).slice(0,10);
      if(!byWeek.has(week)) byWeek.set(week,[]);
      byWeek.get(week).push(delivery);deliveries.push(delivery);
    }
    const injected=deliveries.length?deliveredTotals(deliveries):null;
    const knownN=deliveries.filter(d=>d.totals?.n!=null);
    const partialN=knownN.length && knownN.length<deliveries.length?
      num(knownN.reduce((sum,d)=>sum+d.totals.n,0),4)+' lb N estimated from '+countOf(knownN.length,'watering')+' · '+(deliveries.length-knownN.length)+' awaiting a complete estimate':null;
    // The tank is the meter: a mix counts as fed when it is recorded. Logged waterings estimate the same fertilizer and stand
    // in the mixes' place only where they account for more, Dosatron by Dosatron (W.gardenFeed). A pH tank feeds nothing.
    // A mix whose reports disagree is not counted until the grower has said which stands: which report came first is no
    // reason to show its pounds as the nitrogen applied. It is counted among the mixes, and said.
    const mixes=W.groups(book(),'refill').filter(g=>D.feedOf(g.chosen.tankId) && g.chosen.gardenId===id && new Date(g.chosen.at).getFullYear()===year)
      .map(g=>({...(g.unsettled.length?{n:null,p:null,k:null}:W.nutrientTotals(Object.values(g.chosen.items))),at:g.chosen.at,tank:D.feedOf(g.chosen.tankId),review:g.unsettled.length>0}));
    const feed=W.gardenFeed(mixes,deliveries.map(d=>({n:d.totals?.n ?? null,p:d.totals?.p ?? null,k:d.totals?.k ?? null,at:d.at,tank:d.feed.tankId})));
    feed.review=mixes.filter(row=>row.review).length;
    return {garden, year, key, target, beds, areaBeds, floor, byWeek, injected, partialN, feed, applied:recorded('spread'), mixed:recorded('refill')};
  }
  function deliveredTotals(deliveries) {
    return Object.fromEntries(nutrients.map(([k])=>[k,deliveries.every(d=>d.totals?.[k]!=null)?
      deliveries.reduce((sum,d)=>sum+d.totals[k],0):null]));
  }
  function acreBasis(f) {
    const floor=f.target?f.target.basis==='floor':f.floor>0;
    return {area:floor?f.floor:f.areaBeds,label:floor?'garden floor':'active bed tops'};
  }
  function wateringRates(f) {
    if(!f.injected) return null;
    const {area,label:basis}=acreBasis(f);
    const row=(label,totals)=>h('tr',h('th',{scope:'row'},label),nutrients.map(([k])=>
      h('td', totals[k]==null?'Unknown':num(totals[k]*43560/area,2))));
    return h('details.wf-section',h('summary','Logged waterings by week and season'),
      area>0?h('table.wf-nutrients',h('caption','Estimated lb/acre over '+num(area,2)+' sq ft of '+basis),
        h('thead',h('tr',['Period',...nutrients.map(([,name])=>name)].map(name=>h('th',{scope:'col'},name)))),
        h('tbody',row('Season '+f.year,f.injected),Array.from(f.byWeek,([week,deliveries])=>row('Week of '+week,deliveredTotals(deliveries))))):
        note('Set a measured garden floor or bed-top area to see lb/acre. Choose the area basis in Season targets.'));
  }
  function nutrientTable(figures, targetLb) {
    const cell=(tag,value)=>h(tag,value==null?'Unknown':num(value,3)+' lb');
    const row=(label,amounts)=>h('tr', h('th',{scope:'row'},label), nutrients.map(([k])=>cell('td',amounts?.[k])));
    return h('table.wf-nutrients', h('caption','Season fertility · '+figures.year,figures.partialN?note(figures.partialN):null),
      h('thead',h('tr',h('th',{scope:'col'},'Nutrient amounts'),nutrients.map(([,label])=>h('th',{scope:'col'},label)))),
      h('tbody',targetLb?row('Target · '+(figures.target.basis==='floor'?num(figures.floor,2)+' sq ft floor':num(figures.areaBeds,2)+' sq ft bed tops'),targetLb):null,figures.applied?row('Field applied'+(figures.applied.disputed?' (under review)':''),figures.applied.totals):null,
        figures.mixed?row('Mixed into tanks'+(figures.mixed.disputed?' (under review)':''),figures.mixed.totals):null,
        figures.injected?row('Logged waterings (estimate)',figures.injected):null,
        figures.mixed && figures.injected?row('Counted as fed',figures.feed.counted):null));
  }
  /** One line on which count of the injector's feed stands, where a garden has both. */
  function feedNote(f) {
    if(!f.mixed || !f.injected) return f.mixed?note('A tank mix counts as fed when it is recorded.'):null;
    return note('For each Dosatron the larger of its tank mixes and its logged waterings is counted. They are two counts of the same fertilizer and are never added.');
  }
  function seasonSheet(id) {
    const f=seasonFigures(id), {garden:g,year,key,beds,areaBeds,floor}=f, target=f.target || {};
    const options=[...(floor>0?[['floor','Measured garden floor · '+num(floor,2)+' sq ft']]:[]),...(areaBeds>0?[['beds','Active bed tops · '+num(areaBeds,2)+' sq ft']]:[])];
    const basis=field('Rate basis',options.some(x=>x[0]===target.basis)?target.basis:options[0]?.[0],null,options);
    const labels=['N','P₂O₅','K₂O'], keys=['n','p','k'];
    const fs=keys.map((k,i)=>field(labels[i]+' target (lb/acre)',target[k],'number'));
    const totals=h('p.frame-figs',{role:'status'}), byBed=h('div');
    const read=()=>Object.fromEntries(keys.map((k,i)=>[k,fs[i].get()===''?null:W.number(fs[i].get(),'a nonnegative rate')]));
    const summary=(amounts)=>keys.map((k,i)=>labels[i]+' '+(amounts[k]==null?'unknown':num(amounts[k],3)+' lb')).join(' · ');
    function refresh() {
      const area=basis.get()==='floor'?floor:areaBeds;
      if(!area){totals.textContent='Add measured garden dimensions or a soil bed with an area.';return;}
      try {
        totals.textContent='Season target · '+summary(W.targetPounds(area,read()));
        byBed.replaceChildren(...(basis.get()==='beds'?beds.filter(b=>b.w*b.l>0).map(b=>note('Bed '+b.bed+' · '+summary(W.targetPounds(b.w*b.l,read())))):[]));
      } catch(ex){totals.textContent=ex.message;}
    }
    for(const f of [...fs,basis]) f.control.addEventListener('input',refresh); refresh();
    const perBed=h('details',h('summary','Per-bed targets'),byBed);
    const showBasis=()=>{perBed.hidden=basis.get()!=='beds';}; basis.control.addEventListener('input',showBasis);showBasis();
    sheet('Season fertility · '+g.name+' · '+year,[basis.el,line(fs.map(f=>f.el)),totals,perBed,
      f.applied||f.injected||f.mixed?nutrientTable(f):note('No applications recorded for '+year+'.'),feedNote(f)],
      'Save targets',()=>{if(!basis.get())throw Error('The garden needs a measured floor or bed area.');return storeRow('targets',{id:key,gardenId:id,year,basis:basis.get(),...read()},'Season targets saved');});
  }
  function spreadForm(id) {
    const products=rows('products'); if(!products.length){productForm({},()=>spreadForm(id));return;}
    const pick=field('Product',products[0].id,null,opts(products)), weight=field('Fresh product applied (lb)','','number'), at=field('Applied at',local(),'datetime-local');
    const beds=App.state.plan.beds.filter(b=>b.gardenId===id && b.active!==false && App.state.engine.isSoilBed(b)).map(b=>[b,h('input',{type:'checkbox'})]);
    sheet('Record field application · '+gardenName(id),[pick.el,weight.el,at.el,h('details',h('summary','Treated beds'),note('Leave clear for the whole garden.'),beds.map(([b,c])=>h('label.wf-choice',c,String(b.bed||b.id))))],'Record application',()=>{
      const p=book().products[pick.get()], time=whenRecorded(at.get()), lb=W.number(weight.get(),'the weight applied',0.000001);
      const selected=beds.filter(([,c])=>c.checked).map(([b])=>b.id).sort();
      const job=JSON.stringify(['spread',id,time,p.id,selected]);
      if(W.groups(book(),'spread').some(g=>g.id===job))throw Error('An application for this product, time and area is already in history.');
      return report({id:App.uid(),job:W.nextJob(book(),job),kind:'spread',gardenId:id,at:time,entered:now(),label:p.name,beds:selected,items:{[p.id]:{name:p.name,lb,n:p.n,p:p.p,k:p.k}}},'Field application recorded');
    });
  }
  /** A garden's floor, typed once: the area its lb/acre is worked out over. Empty, the rates use its bed tops. */
  function floorForm(id, back = gardenCard) {
    const g=gardens().find(v=>v.id===id), size=g.measuredSize;
    const width=field('Floor width (ft)',size?.widthFt,'number'), length=field('Floor length (ft)',size?.lengthFt,'number');
    const result=h('p.wf-result',{role:'status'});
    const read=()=>width.get()==='' && length.get()===''?[null,null]:[W.number(width.get(),'the floor’s width in feet',0.000001),W.number(length.get(),'the floor’s length in feet',0.000001)];
    function refresh() {
      try { const [w,l]=read(); result.textContent=w==null?'No floor · rates use the bed tops':num(w*l,2)+' sq ft floor · rates in lb/acre are worked out over it'; }
      catch { result.textContent=''; }
    }
    for(const f of [width,length]) f.control.addEventListener('input',refresh); refresh();
    sheet('Floor · '+g.name,[note('The whole floor under cover, or the whole plot outdoors: beds and paths together. Leave both empty to use the bed tops.'),line(width.el,length.el),result],'Save floor',()=>{
      const [w,l]=read(), before=JSON.stringify(g.measuredSize || null);
      if(JSON.stringify(gardens().find(v=>v.id===id)?.measuredSize || null)!==before) throw Error('The floor changed. Reopen it to see its current size.');
      if(JSON.stringify(w==null?null:{v:1,widthFt:w,lengthFt:l})!==before) {
        if(!App.setGardenFloor(id,w,l)) return false;
        UI.toast(w==null?'Floor size removed · '+g.name:'Floor saved · '+g.name,{label:'Undo',run:App.undo});
      }
      back(id);
    },'',()=>back(id));
  }
  /** A garden's soil tests and its floor: opened from its settings on the Map (js/gardencard.js). */
  function gardenSoil(id) {
    const g=gardens().find(v=>v.id===id), size=g && g.measuredSize; if(!g) return;
    sheet('Soil test and floor · '+g.name,[labHistory(id),
      line(h('button.btn.small',{type:'button',dataset:{hook:'wf-lab'},onclick:()=>labTestSheet(null,id)},'Add lab test')),
      line(h('b','Floor'),size?.widthFt && size?.lengthFt?num(size.widthFt)+' × '+num(size.lengthFt)+' ft':'Not set · rates use the bed tops',
        button(size?'Edit floor size':'Set floor size',()=>floorForm(id,gardenSoil),'wf-floor'))],'Done',null,'wf-garden-sheet');
  }
  function gardenCard(id) {
    const g=gardens().find(v=>v.id===id); if(!g) return;
    const b=book(), zones=rows('zones',id), mixes=W.groups(b,'refill').filter(x=>x.chosen.gardenId===id).reverse(), runs=runGroups(b).filter(x=>x.chosen.gardenId===id).reverse(), labs=LT.forGarden(b, id);
    const measured=g.measuredSize, legacy=g.liquidFeedProfile;
    const details=(title,body,open=false)=>h('details.wf-section',{open},h('summary',title),body);
    const f=seasonFigures(id);
    const gf=gardenFlow(id);
    const kit=W.gardenKit(b,id);
    const noTapeStatus=gf?null:W.flowStatus(b,id,null);
    const weeksRuns=runs.filter(group=>{const date=new Date(group.chosen.at);const first=new Date();first.setHours(0,0,0,0);first.setDate(first.getDate()-6);return date>=first && date<=new Date();});
    sheet(g.name,[measured?.widthFt && measured?.lengthFt ? note(num(measured.widthFt)+' × '+num(measured.lengthFt)+' ft · '+num(measured.widthFt*measured.lengthFt)+' sq ft floor') : null,
      nitrogen(f),seasonHistory(f),
      details('This week',[note(runLine(W.runSummary(weeksRuns))),
        runs.length?details('Irrigation history · '+runs.length,runs.map(x=>history(x,'run'))):null]),
      details('Season plan · '+f.year,[bedLedger(id),line(button('View full season',()=>fullSeason(id),'wf-full-season'),button('Season targets',()=>seasonSheet(id),'wf-targets'),button('Record field application',()=>spreadForm(id),'wf-spread')),
        W.groups(b,'spread').filter(x=>x.chosen.gardenId===id).reverse().map(x=>history(x,'spread')),mixes.map(x=>history(x,'refill'))]),
      details('Lab tests · ' + labs.length, [labHistory(id), h('button.btn.small', { type: 'button', dataset: { hook: 'wf-lab' }, onclick: () => labTestSheet(null, id) }, 'Add lab test')]),
      details('Setup · '+countOf(zones.length,'zone'),[
        legacy?.enabled ? note('Saved feed profile · '+legacy.productName+' · '+num(legacy.ppmN)+' ppm N') : null,
        line(h('b','Floor'),measured?.widthFt && measured?.lengthFt?num(measured.widthFt)+' × '+num(measured.lengthFt)+' ft':'Not set · rates use the bed tops',
          button(measured?'Edit floor size':'Set floor size',()=>floorForm(id),'wf-floor')),
        fedLine(id),
        line(h('b','Drip tape'),gf?gf.kit.tape.name+' · '+num(gf.gpm,3)+' gpm/100 ft · '+gf.basis:kit.missingTape?'Saved tape missing from the list · zones use their typed flow':'Not chosen · zones use their typed flow',
          button(gf?'Change tape':'Choose tape',()=>tapeSetup(id),'wf-setup-tape'),
          gf?button('Work past waterings again',()=>reflowSheet(id),'wf-reflow-open'):(kit.missingTape || noTapeStatus.other)?h('button.btn.small',{type:'button',onclick:()=>clearFlowsSheet(id),dataset:{hook:'wf-clear-flows'}},'Use the typed flow again'):null),
        gf?flowSaid(W.flowStatus(b,id,W.flowBasis(gf.kit),flowFor(b.setups[id],id)),'wf-setup-flow-status'):flowSaid(noTapeStatus,'wf-setup-flow-status',kit.missingTape?'missing':'none'),
        zones.map(z=>{
          const rate=zoneRateOn(z,root.LRFEngine.s2d(local().slice(0,10)));
          return line(h('b',z.name),rate==null?'Flow unknown':num(rate,2)+(gardenFlow(id)?' gal/min today, from the planted beds':' gal/min rated'),button('Edit zone',()=>zoneForm(id,z),'wf-edit-zone'),button('Record run',()=>runForm(z),'wf-run'));
        }),
        gardenFlow(id)?W.kitWarnings(gardenFlow(id).kit,zones.map(z=>({name:z.name,gpm:zoneRateOn(z,root.LRFEngine.s2d(local().slice(0,10)))}))).map(text=>h('p.wf-note',{dataset:{hook:'wf-setup-warning'}},text)):null,
        line(button('Add zone',()=>zoneForm(id),'wf-add-zone'))])], 'Done',null,'wf-garden-sheet');
  }
  function insidePeriod(r) {
    if (!W.hasTime(r.at)) {
      return false;
    }
    const whenLocal=local(new Date(r.at)).slice(0,10);
    if(period==='Season') return Number(whenLocal.slice(0,4))===App.planYear();
    const start=new Date(); start.setDate(start.getDate()-6);
    return whenLocal>=local(start).slice(0,10) && whenLocal<=local().slice(0,10);
  }
  function volumeLine(total) {
    const parts=[];
    if (total.metered != null) parts.push(num(total.metered,2)+' gal metered');
    if (total.estimated != null) parts.push(num(total.estimated,2)+' gal estimated');
    if (total.unknown) parts.push(total.unknown+' with gallons unknown');
    if (parts.length) return parts.join(' · ');
    return total.skipped ? '0 gal' : 'No run records';
  }
  function runLine(total) {
    return [total.started+' started', total.interrupted ? total.interrupted+' interrupted' : null,
      total.skipped ? total.skipped+' skipped' : null, total.disputed ? total.disputed+' disputed' : null,
      total.unknownMinutes===total.started && total.unknownMinutes?'Duration unknown':num(total.minutes,2)+(total.disputed || total.unknownMinutes?' confirmed min':' min'),total.unknownMinutes && total.unknownMinutes<total.started?total.unknownMinutes+' with duration unknown':null].filter(Boolean).join(' · ');
  }
  function weekChart(runs) {
    const days = Array.from({length:7},(_,index)=>{
      const date = new Date();
      date.setDate(date.getDate()-6+index);
      const records = runs.filter(g=>local(new Date(g.chosen.at)).slice(0,10)===local(date).slice(0,10));
      return {date, count:records.length, total:W.runSummary(records)};
    });
    const peak=Math.max(1,...days.map(day=>day.total.minutes));
    return h('figure.wf-chart',{ 'aria-label':'Irrigation minutes by day' },h('figcaption','Confirmed minutes · last 7 days'),
      h('div.wf-bars',days.map(({date,count,total})=>h('div', {title:date.toLocaleDateString()+' · '+(count?runLine(total):'No run logged')},
        h('b',total.started && total.unknownMinutes!==total.started?num(total.minutes,1):total.skipped&&!total.disputed?'0':'—'),
        h('div.wf-track',h('i',{style:{height:(total.minutes/peak*100)+'%'}})),
        h('small',date.toLocaleDateString(undefined,{weekday:'short'})),
        total.skipped?h('small',total.skipped+' skipped'):null,total.disputed?h('small',total.disputed+' disputed'):null))));
  }
  function evidenceList(groups) {
    if (groups.length===1) { reconcile(groups[0],'run'); return; }
    sheet('Run evidence to review',groups.slice().reverse().map(group=>line(h('b',group.chosen.label),
      gardenName(group.chosen.gardenId),when(group.chosen.at),button('Review reports',()=>reconcile(group,'run'),'wf-review'))),'Done');
  }
  function irrigationGarden(g, zones, records, states) {
    const total=W.runSummary(records);
    return h('section.wf-board.wf-garden',line(tile(g),h('h3',g.name),button('Garden details',()=>gardenCard(g.id),'wf-garden')),
      records.length?note(volumeLine(total)+' · '+runLine(total)):note(zones.length?'No runs recorded in this period.':'No irrigation zones set up.'),
      zones.map(z=>{
        const latest=records.filter(group=>group.chosen.zoneId===z.id).at(-1), r=latest?.chosen;
        const last=r ? latest.workConflict?'Run details disputed':r.status+' · '+(latest.elapsed==null?'Duration unknown':num(latest.elapsed,2)+(latest.planned==null?'':' of '+num(latest.planned,2))+' min') : '';
        const leak = states[z.id]?.open ? h('strong', 'Leak open · Not counted · runs as approved') : null;
        return line(h('strong',z.name),leak,stationText(z)||null,r?last+' · '+when(r.at):'No run in this period',hwZone(z),button('Record run',()=>runForm(z),'wf-run'));
      }),probePlacementsSection(g.id),soilHistory(g.id),soilDays(g.id),line(button('Add zone',()=>zoneForm(g.id),'wf-add-zone'),button('Place probe',()=>placementForm(g.id),'wf-probe-place'),button('Read soil probes',()=>soilImport(g.id),'wf-soil-import')),
      records.length ? h('details.wf-section',h('summary','Irrigation history · '+records.length),records.slice().reverse().map(x=>history(x,'run'))) : null);
  }
  /** What feeds a garden, and the way to change it. */
  function fedLine(id) {
    const b=book(), sources=App.state.plan.beds.filter(x=>x.gardenId===id && visibleBed(x)).map(x=>D.sourceOf(b,x));
    const names=[...new Set(sources.map(x=>!x?'Not said':x.dosatron?.name || 'Plain water'))];
    return line(h('b','Feed'),names.join(', ') || 'Not said',button('Dosatron set-up',()=>openDosatrons('setup',sources.find(x=>x?.dosatron)?.dosatron.id),'wf-dosatron-setup'));
  }
  function fertilityGarden(g, mixes) {
    const latest=mixes.at(-1), f=seasonFigures(g.id);
    const area=f.target?.basis==='floor'?f.floor:f.areaBeds;
    const target=f.target && area>0?W.targetPounds(area,f.target):null;
    return h('section.wf-board.wf-garden',line(tile(g),h('h3',g.name),button('Garden details',()=>gardenCard(g.id),'wf-garden')),
      nitrogen(f),
      latest?note('Last refill '+when(latest.chosen.at)):null,
      fedLine(g.id),
      target||f.applied||f.injected||f.mixed?nutrientTable(f,target):null,wateringRates(f),
      feedNote(f),
      houseBaselineLine(g),
      line(button('Record field application',()=>spreadForm(g.id),'wf-spread'),button('Season targets',()=>seasonSheet(g.id),'wf-targets')));
  }
  const countOf = (n, word) => n+' '+word+(n===1?'':'s');
  function board(title, meta, ...parts) {
    return h('section.wf-board', h('header.wf-board-head',h('h3',title),meta != null ? h('span',String(meta)) : null),parts);
  }
  function switcher(label,items,value,change) {
    return h('div.seg',{role:'group','aria-label':label},items.map(item=>h('button',{type:'button','aria-pressed':String(item===value),
      onclick:()=>{change(item);render();}},item)));
  }
  function selectGarden(id) { gardenId=id; render(); }
  function gardenInitials(name) {
    const words = String(name || 'G').trim().split(/[\s\-_/]+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return String(name || 'G').trim().slice(0, 2).toUpperCase();
  }
  function tile(g) {
    const env = g.growingEnvironment?.kind;
    let kind = g.kind || g.type || 'field';
    if (g.liveTrayPool) kind = 'bench';
    else if (kind === 'tunnel' || env === 'unheated') kind = 'unheated_tunnel';
    else if (kind === 'greenhouse' || env === 'heated') kind = 'heated_greenhouse';
    return h('span.wf-tile.wf-mono-tile', { 'aria-hidden': 'true', dataset: { kind } }, gardenInitials(g.name));
  }
  function gardenLink(g,detail) {
    return h('button.wf-place',{type:'button',onclick:()=>gardenCard(g.id),'aria-label':'Garden details · '+g.name},
      tile(g),h('span',h('strong',g.name),detail?h('small',detail):null));
  }
  function gardenTools(g) {
    sheet('Set up '+g.name,[button('Dosatrons',()=>openDosatrons('setup'),'wf-dosatron-setup'),
      button('Add irrigation zone',()=>zoneForm(g.id),'wf-add-zone'),
      button('Set season targets',()=>seasonSheet(g.id),'wf-targets'),
      h('button.btn.small', { type: 'button', dataset: { hook: 'wf-lab' }, onclick: () => labTestSheet(null, g.id) }, 'Add lab test')],'Done',null,'wf-work-sheet');
  }
  function setupRows(list,isWater) {
    if(!list.length) return null;
    const item=g=>h('div.wf-quiet-row',gardenLink(g),note('Not set up'),button('Set up',()=>gardenTools(g),'wf-select-garden'));
    return [note(isWater?'Choose a garden to add its first irrigation zone.':'Choose a garden to record a field application or set its targets.'),
      list.slice(0,6).map(item),list.length>6?h('details.wf-more',h('summary','Show '+(list.length-6)+' more gardens'),list.slice(6).map(item)):null];
  }
  function nitrogenFigures(f) {
    const counted=f.feed.counted;
    const area=f.target || counted?acreBasis(f).area:null;
    const goal=f.target?.n;
    // What is known is added up; a mix under review or of unknown weight is left out and said beside the figure (feedSource).
    // With nothing known at all there is no figure.
    const sure=!f.applied || (f.applied.totals.n!=null && !f.applied.disputed);
    const measured=sure && (f.applied?!!f.applied:counted?.n!=null);
    const applied=measured?(f.applied?.totals.n || 0)+(counted?.n || 0):null;
    const perAcre=measured && area>0?applied*43560/area:null;
    return {goal,applied,measured,perAcre};
  }
  /** What stands behind the nitrogen figure, said beside it: the mixes or the waterings it counts, and any it could not. */
  function feedSource(f) {
    const feed=f.feed, plural=(n,one,many)=>n+' '+(n===1?one:many);
    if(!feed.counted) return '';
    const review=feed.review;
    return [''].concat(feed.mixes?plural(feed.mixes,'tank mix','tank mixes'):[],feed.waterings?plural(feed.waterings,'logged watering','logged waterings')+' (estimate)':[],
      review?review+' under review':[],feed.unknownMixes-review>0?plural(feed.unknownMixes-review,'mix','mixes')+' with weight unknown':[],
      feed.unknownWaterings?feed.unknownWaterings+' without an estimate':[]).join(' · ');
  }
  function nitrogen(f) {
    const {goal,applied,measured,perAcre}=nitrogenFigures(f);
    const show=perAcre!=null && goal!=null && goal>0, counted=f.feed.counted;
    const unsure=f.applied && (f.applied.disputed || f.applied.totals.n==null);
    const amount=perAcre!=null?num(perAcre,1)+' lb/acre':measured?num(applied,3)+' lb':unsure?'Unconfirmed':counted?(f.feed.review?'Under review':'Weight unknown'):'Nothing recorded';
    return h('div.wf-nitrogen',{dataset:{hook:'wf-nitrogen'}},h('small','Nitrogen applied'+feedSource(f)),h('strong',show?num(perAcre,1)+' of '+num(goal,1)+' lb N/acre':amount),
      show?h('progress',{max:goal,value:Math.min(perAcre,goal),'aria-label':'Recorded nitrogen against season target'}):null,
      goal!=null?h('small',(show?'':'Target '+num(goal,1)+' lb/acre · ')+(f.target.basis==='floor'?'Garden floor':'Bed tops')):counted && perAcre!=null?h('small','Over '+acreBasis(f).label):null);
  }
  function seasonHistory(f) {
    const groups=W.groups(book(),'spread').filter(g=>g.chosen.gardenId===f.garden.id && new Date(g.chosen.at).getFullYear()===f.year);
    const first=new Date(f.year,0,1), monday=new Date(first);
    monday.setDate(first.getDate()-(first.getDay()+6)%7);
    const weeks=[];
    for(let date=new Date(monday);date.getFullYear()<=f.year;date.setDate(date.getDate()+7)) weeks.push({date:new Date(date),lb:0,known:true,count:0});
    // field applications, and the injector's feed as it is counted: the tank mixes, or the logged waterings in their place
    const entries=[...groups.map(group=>({at:group.chosen.at,n:group.unsettled.length?null:W.nutrientTotals(group.chosen.items).n})),
      ...f.feed.rows.map(row=>({at:row.at,n:row.n}))];
    for(const entry of entries) {
      const day=local(new Date(entry.at)).slice(0,10);
      const week=weeks.findLast(w=>local(w.date).slice(0,10)<=day);
      if(!week) continue;
      week.count++;
      if(entry.n==null) week.known=false; else week.lb+=entry.n;
    }
    const peak=Math.max(0,...weeks.filter(w=>w.known).map(w=>w.lb));
    return h('figure.wf-season-chart',h('figcaption','Nitrogen applied by week · '+f.year),
      h('div.wf-columns',{'aria-hidden':'true'},weeks.map(w=>h('i',{className:w.count&&!w.known?'unknown':'',
        style:{height:w.count&&!w.known?'4px':(peak>0?100*w.lb/peak:0)+'%'}}))),
      h('div.wf-year-axis',h('span','Jan'),h('span','Apr'),h('span','Jul'),h('span','Oct'),h('span','Dec')),
      weeks.some(w=>!w.known)?note('Hatched marker · amount unconfirmed'):null,
      entries.length?h('details.wf-more',h('summary','Weekly amounts'),weeks.filter(w=>w.count).map(w=>note('Week of '+UI.day(w.date)+' · '+(w.known?num(w.lb,2)+' lb N':'Unconfirmed')))):note('No fertilizer recorded this season.'));
  }
  function labHistory(id, customTests = null) {
    const tests = customTests || (id ? LT.forGarden(book(), id) : LT.all(book()));
    if (!tests.length) {
      return note('No lab tests recorded.');
    }
    const testTable = h('div.wf-table-scroll', { dataset: { hook: 'wf-lab-history' } }, h('table.wf-grid-table',
      h('caption', 'Recorded lab tests'),
      h('thead', h('tr', ['Sample', 'Kind', 'Date', 'Readings', ''].map(label => h('th', { scope: 'col' }, label)))),
      h('tbody', tests.map(t => {
        const title = testTitle(t);
        const meta = testMeta(t, !id);
        const due = LT.dueOn(t);
        const dueText = due ? 'House baseline · due again ' + plainFullDate(due) : '';
        const disagree = labDisagreeNote(t);
        return h('tr', { dataset: { hook: 'wf-lab-test-row', testId: t.id } },
          h('th', { scope: 'row' },
            title,
            meta ? note(meta) : null,
            dueText ? note(dueText) : null,
            t.note ? note(t.note) : null,
            disagree),
          h('td', LT.KINDS[t.kind] || t.kind),
          h('td', plainFullDate(t.date)),
          h('td', formatLabFigures(t)),
          h('td', h('button.btn.small', {
            type: 'button',
            'aria-label': 'Edit ' + title,
            dataset: { hook: 'wf-lab-test-edit', testId: t.id },
            onclick: () => labTestSheet(t),
          }, 'Edit')));
      }))));
    const seriesList = LT.series(tests);
    const pointDetail = pt => {
      const source = [pt.lab, pt.reportId ? '#' + pt.reportId : ''].filter(Boolean).join(' ');
      const scope = pt.gardenId
        ? (pt.bedIds?.length ? 'Beds ' + bedNames(pt.bedIds) : (!id ? gardenName(pt.gardenId) : 'Whole house'))
        : 'Whole farm';
      const bits = [plainFullDate(pt.date), source, pt.sampleName, scope].filter(Boolean);
      return note(bits.join(' · '));
    };
    const comparableSection = seriesList.length ? h('details.wf-section', { open: true, dataset: { hook: 'wf-lab-series' } },
      h('summary', 'Comparable readings · ' + seriesList.length),
      h('div.wf-table-scroll', h('table.wf-grid-table',
        h('caption', 'Readings grouped by sample kind, unit and method'),
        h('thead', h('tr', ['What was tested', 'As reported', 'Sample and history'].map(label => h('th', { scope: 'col' }, label)))),
        h('tbody', seriesList.map(seriesRow => {
          const latest = seriesRow.points.at(-1);
          const older = seriesRow.points.slice(0, -1).reverse();
          const kindMethod = [LT.KINDS[seriesRow.kind] || seriesRow.kind, seriesRow.method || 'Method not noted'].join(' · ');
          const latestVal = [latest.value, latest.unit].filter(Boolean).join(' ');
          return h('tr', { dataset: { hook: 'wf-lab-series-row' } },
            h('th', { scope: 'row' }, seriesRow.analyte, note(kindMethod)),
            h('td', h('b', latestVal)),
            h('td', pointDetail(latest), older.length ? h('details.wf-more',
              h('summary', 'Earlier readings (' + older.length + ')'),
              older.map(v => h('div', h('b', [v.value, v.unit].filter(Boolean).join(' ')), pointDetail(v)))) : null));
        }))))) : null;
    return h('div.wf-stack', testTable, comparableSection);
  }
  function gardenTests(g) {
    const tests = LT.forGarden(book(), g.id);
    return board(g.name, countOf(tests.length, 'lab test'), labHistory(g.id),
      h('div.wf-line', h('button.btn.small', { type: 'button', dataset: { hook: 'wf-lab' }, onclick: () => labTestSheet(null, g.id) }, 'Add lab test')));
  }
  function seasonBoard(g) {
    const f=seasonFigures(g.id), area=f.target?.basis==='floor'?f.floor:f.areaBeds;
    return board(g.name,f.year,nitrogen(f),seasonHistory(f),f.target || f.applied || f.injected || f.mixed ? nutrientTable(f,f.target&&area>0?W.targetPounds(area,f.target):null):null,wateringRates(f),bedLedger(g.id),
      f.mixed?[feedNote(f),h('details.wf-section',h('summary','Recent mixes'),
        W.groups(book(),'refill').filter(x=>x.chosen.gardenId===g.id && new Date(x.chosen.at).getFullYear()===f.year).reverse().map(x=>history(x,'refill')))]:null,
      line(button('Edit season targets',()=>seasonSheet(g.id),'wf-targets'),button('Record field application',()=>spreadForm(g.id),'wf-spread'),button('Fertilizer to buy',openSupplies,'wf-open-supplies')));
  }
  function fullSeason(id) {
    sheet('Season plan · '+gardenName(id),[seasonBoard(gardens().find(g=>g.id===id)),button('Back to garden',()=>gardenCard(id),'wf-return-garden')],'Done',null,'wf-wide');
  }
  function fertilityOverview(list, configured) {
    const ready=list.filter(g=>configured.has(g.id)), waiting=list.filter(g=>!configured.has(g.id));
    const b=book(), mixes=W.groups(b,'refill'), spreads=W.groups(b,'spread');
    const runs=W.groups(b,'run').filter(g=>g.reports.some(r=>r.feed && r.feed.mode!=='plain'));
    const reviews=[...mixes,...spreads,...runs].filter(x=>x.unsettled.length || x.overlap);
    const reviewFor=g=>reviews.filter(x=>x.chosen.gardenId===g.id);
    const reviewButtons=list=>h('div.wf-jobs',list.map(x=>button('Review '+x.chosen.label,()=>reconcile(x,x.chosen.kind),'wf-review')));
    const shared=reviews.filter(x=>!x.chosen.gardenId);   // a Dosatron two gardens share counts its refills to neither
    const figures=new Map(ready.map(g=>[g.id,seasonFigures(g.id)]));
    const attention=ready.filter(g=>reviewFor(g).length);
    const quiet=ready.filter(g=>!attention.includes(g));
    const work=g=>h('article.wf-summary-row',gardenLink(g,'Application records need review'),nitrogen(figures.get(g.id)),reviewButtons(reviewFor(g)));
    function settled(g) {
      const last=mixes.filter(r=>r.chosen.gardenId===g.id).at(-1);
      return h('div.wf-quiet-row',gardenLink(g,last?'Last refill '+when(last.chosen.at):null),nitrogen(figures.get(g.id)),button('View garden',()=>selectGarden(g.id),'wf-select-garden'));
    }
    const recorded=quiet.filter(g=>figures.get(g.id).injected || [...mixes,...spreads].some(r=>r.chosen.gardenId===g.id));
    const unrecorded=quiet.filter(g=>!recorded.includes(g));
    return [reviews.length?board('Needs attention',reviews.length+' to review',attention.map(work),shared.length?h('article.wf-summary-row',h('strong','Shared by several gardens'),reviewButtons(shared)):null):null,
      recorded.length?board('Fed this season',countOf(recorded.length,'garden'),recorded.map(settled)):null,
      unrecorded.length||waiting.length?board('Your gardens',unrecorded.length+' awaiting records · '+waiting.length+' not set up',
        unrecorded.map(g=>h('div.wf-quiet-row',gardenLink(g),note('No applications or refills recorded'),button('View garden',()=>selectGarden(g.id),'wf-select-garden'))),setupRows(waiting,false)):null];
  }
  function timeLabel(date) { return date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}); }
  function todayRuns(all,groups,zones) {
    const nowDate=new Date(), start=new Date(nowDate), end=new Date(nowDate);
    start.setHours(0,0,0,0); end.setHours(24,0,0,0);
    const from=new Date(start), to=new Date(start);from.setHours(5);to.setHours(19);
    const events=groups.map(group=>{
      const r=group.chosen, at=new Date(r.at), finish=new Date(+at+(group.workConflict?0:group.elapsed || 0)*60000);
      return {group,r,at,finish};
    }).filter(e=>e.at<end && (e.finish>start || e.at>=start));
    const lo=Math.min(+from,...events.map(e=>Math.max(+start,+e.at)));
    const hi=Math.max(+to,...events.map(e=>Math.min(+end,+e.finish)));
    const pos=t=>Math.max(0,Math.min(100,(t-lo)/(hi-lo)*100));
    const printed=(e)=>e.r.label+' · '+(e.at<start?UI.day(e.at)+' ':'')+timeLabel(e.at)+' · '+(e.group.workConflict?'Under review':e.r.status+' · '+duration(e.group.elapsed ?? e.r.elapsed));
    const axis=h('div.wf-time-axis',Array.from({length:5},(_,i)=>h('span',timeLabel(new Date(lo+(hi-lo)*i/4)))));
    const list=all.filter(g=>zones.some(z=>z.gardenId===g.id)||events.some(e=>e.r.gardenId===g.id));
    function openRun(e) {
      const details=history(e.group,'run');
      details.open=true;
      sheet(gardenName(e.r.gardenId)+' · '+e.r.label,[details],'Done');
    }
    function lane(g) {
      const own=events.filter(e=>e.r.gardenId===g.id).sort((a,b)=>a.at-b.at);
      const tracks=[];
      for(const event of own) {
        let track=tracks.find(t=>+t.at(-1).finish+120000<+event.at);
        if(!track) {track=[]; tracks.push(track);}
        track.push(event);
      }
      if(!tracks.length) tracks.push([]);
      return h('div.wf-lane',h('button.wf-lane-name',{type:'button',onclick:()=>selectGarden(g.id)},g.name),
        h('div.wf-lane-plot',tracks.map(track=>h('div.wf-time-track',track.map(e=>h('button.wf-run-block',{type:'button',dataset:{status:e.group.workConflict?'review':e.r.status},
          style:{left:'min(calc(100% - 8px), '+pos(+e.at)+'%)',width:(pos(+e.finish)-pos(+e.at))+'%'},title:printed(e),'aria-label':printed(e),
          onclick:()=>openRun(e)})))),
          +nowDate>=lo&&+nowDate<=hi?h('i.wf-now',{title:'Now · '+timeLabel(nowDate),'aria-hidden':'true',style:{left:pos(+nowDate)+'%'}}):null));
    }
    const completed=events.filter(e=>!e.group.workConflict&&e.r.status==='Completed').length;
    return board('Today',UI.dayLong(nowDate),h('div.wf-day-lead',h('strong',events.length?completed+' completed':'No runs recorded today'),
      events.length?note(events.length+' recorded · select a run for its details'):note('Runs appear here when you record them.')),
      h('div.wf-schedule',h('div.wf-axis-wrap',h('span','Garden'),axis),list.map(lane)),
      events.length?h('div.wf-legend',Array.from(new Set(events.map(e=>e.group.workConflict?'Under review':e.r.status))).map(status=>h('span',h('i',{dataset:{status},'aria-hidden':'true'}),status))):null,
      events.length?h('details.wf-more',h('summary','Run list · '+events.length),events.map(e=>button(gardenName(e.r.gardenId)+' · '+printed(e),()=>openRun(e),'wf-open-run'))):null);
  }

  // ── irrigation controllers (Hunter Hydrawise), through the plan sync service: js/hydrawise.js has the rules ──
  // Shown on a device that is on Cloud sync, once the service has a Hydrawise key. The page never holds the key and never asks
  // Hydrawise itself. A station is started only from a sheet that says which station and for how long.
  const H = root.LRFHydrawise;
  const hw = { status: null, runs: [], error: '', at: 0, busy: false, sending: false, timer: null, off: false, serviceKey: '', year: 0, gen: 0 };
  const hwService = root.LRFService.service, hwServiceKey = root.LRFService.signIn;
  function hwResetIfChanged() {
    const key = hwServiceKey();
    const year = App.planYear();
    if (key === hw.serviceKey && year === hw.year) return false;
    clearTimeout(hw.timer);
    hw.timer = null;
    hw.gen += 1;
    hw.busy = false;
    hw.status = null;
    hw.runs = [];
    hw.error = '';
    hw.at = 0;
    hw.off = false;
    hw.serviceKey = key;
    hw.year = year;
    return true;
  }
  const hwAsk = (path, body) => root.LRFService.ask(path, { body });
  const hwShown = () => App.state.ready && App.state.view === 'water' && (lens === 'This week' || lens === 'Irrigation');
  /** Read the controllers and their runs, at most twice a minute; again each minute while This week or Irrigation is on screen. */
  async function hwLoad(force) {
    clearTimeout(hw.timer);
    hw.timer = null;
    const changed = hwResetIfChanged();
    if (!hwService() || hw.off) {
      hw.status = null;
      return;
    }
    if (!force && !hwShown()) return;
    const again = () => {
      if (hwShown() && !hw.off) hw.timer = setTimeout(() => hwLoad(), 60000);
    };
    if (!hw.busy && (force || changed || !hw.at || Date.now() - hw.at > 30000)) {
      const gen = hw.gen;
      hw.busy = true;
      try {
        const status = await hwAsk('/hw/status');
        const runs = status.configured ? (await hwAsk('/hw/runs?since=' + encodeURIComponent(new Date(App.planYear(), 0, 1).toISOString()))).runs : [];
        if (hw.gen !== gen) return;
        Object.assign(hw, { status, runs: Array.isArray(runs) ? runs : [], error: '' });
      } catch (ex) {
        if (hw.gen !== gen) return;
        if (ex.status === 404) hw.off = true;   // a sync service from before the controllers: it is not asked again in this visit
        else hw.error = ex.message;
      } finally {
        if (hw.gen === gen) {
          hw.busy = false;
          hw.at = Date.now();
        }
      }
      if (hw.gen !== gen) return;
      again();
      if (hwShown()) render();
    } else if (!hw.busy) {
      again();
    }
  }
  /** Send a command from a sheet: its answer is said in the sheet, and the sheet closes only when the controller took it. */
  function hwSend(body, said, status, extraBtns = []) {
    if (hw.sending) return false;
    hw.sending = true;
    const myDlg = activeDialog;
    const btns = [...(myDlg ? myDlg.querySelectorAll('button[type="submit"]') : []), ...extraBtns];
    for (const b of btns) b.disabled = true;
    status.textContent = 'Sending…';
    status.hidden = false;
    hwAsk('/hw/command', body).then(() => {
      if (activeDialog === myDlg) close();
      UI.toast(said);
      setTimeout(() => hwLoad(true), 4000);
    }, ex => {
      status.textContent = ex.message;
      status.hidden = false;
    }).finally(() => {
      hw.sending = false;
      for (const b of btns) b.disabled = false;
    });
    return false;
  }
  const hwName = row => 'Station ' + row.station.relay + (row.station.name ? ' · ' + row.station.name : '');
  const hwMinutes = seconds => num(Math.max(1, Math.round(seconds / 60))) + ' min';
  function hwState(station) {
    const now = H.state(station);
    return now.word === 'Running' ? h('strong', { dataset: { hook: 'wf-hw-running' } }, 'Running · ' + hwMinutes(now.seconds) + ' left') :
      now.word === 'Next' ? 'Next ' + when(now.at) + ' · ' + hwMinutes(now.seconds) : 'No run scheduled';
  }
  function hwStart(row) {
    const last = row.zone && W.groups(book(), 'run').filter(g => g.chosen.zoneId === row.zone.id).at(-1)?.chosen;
    const minutes = field('Minutes to run', last?.planned || last?.elapsed || 10, 'number'), result = h('p.wf-result', { role: 'status' }), status = h('p.wf-error', { role: 'alert', hidden: true });
    const refresh = () => { try { const body = H.command('run', row.controller, row.station, minutes.get()); result.textContent = 'Waters until ' + timeLabel(new Date(Date.now() + body.seconds * 1000)) + ', then stops by itself.'; } catch (ex) { result.textContent = ex.message; } };
    minutes.control.addEventListener('input', refresh); refresh();
    sheet('Start watering · ' + (row.zone ? row.zone.name : hwName(row)), [note(row.controller.name + ' · ' + hwName(row) + (row.zone ? ' · ' + gardenName(row.zone.gardenId) : '')),
      note('This opens the valve now. The watering is offered for your records when it ends.'), minutes.el, result, status], 'Start watering',
      () => hwSend(H.command('run', row.controller, row.station, minutes.get()), 'Watering started · ' + (row.zone ? row.zone.name : hwName(row)), status), 'wf-work-sheet');
  }
  function hwStop(row, all) {
    hwAsk('/hw/command', H.command(all ? 'stopall' : 'stop', row.controller, all ? null : row.station)).then(() => { UI.toast(all ? 'All stations stopped · ' + row.controller.name : 'Watering stopped · ' + (row.zone ? row.zone.name : hwName(row))); setTimeout(() => hwLoad(true), 4000); }, ex => UI.toast(ex.message));
  }
  /** A station's own sheet: the planner zone it is, and its schedule held back for some days or let go again. */
  function hwStation(row) {
    const zones = rows('zones'), pick = field('Planner zone', row.zone?.id || '', null, [['', 'Not a planner zone'], ...zones.map(z => [z.id, gardenName(z.gardenId) + ' · ' + z.name])]);
    const days = field('Days to suspend', '', 'number'), status = h('p.wf-error', { role: 'alert', hidden: true });
    let suspendBtn;
    let resumeBtn;
    const act = (action, said) => {
      try {
        hwSend(H.command(action, row.controller, row.station, days.get()), said, status, [suspendBtn, resumeBtn]);
      } catch (ex) {
        status.textContent = ex.message;
        status.hidden = false;
      }
    };
    suspendBtn = button('Suspend', () => act('suspend', 'Schedule suspended · ' + hwName(row)), 'wf-hw-suspend');
    resumeBtn = button('Resume schedule', () => act('resume', 'Schedule resumed · ' + hwName(row)), 'wf-hw-resume');
    sheet(row.controller.name + ' · ' + hwName(row), [row.clash ? h('p.wf-error', { dataset: { hook: 'wf-hw-clash-note' } }, 'Two zones name this station: ' + row.clash.map(z => z.name).join(' and ') + '. Choose the one it waters and save.') : null, note('Linked to a zone, this station’s runs are offered for that zone’s records, and the zone can be started from its garden.'), pick.el,
      h('details.wf-section', h('summary', 'Suspend its schedule'), note('The controller skips this station’s scheduled runs until the days are up. Resume lets them go again now.'), days.el,
        line(suspendBtn, resumeBtn)), status],
      'Save', () => {
        const b = book(), chosen = b.zones?.[pick.get()] || null, was = row.zone && b.zones?.[row.zone.id];
        if (!row.clash && (chosen?.id || '') === (was?.id || '')) return true;
        return save({ ...b, zones: H.link(b.zones, row.controller.name, row.station.relay, chosen?.id || '') }, chosen ? 'Station linked · ' + chosen.name : 'Station unlinked');
      }, 'wf-work-sheet');
  }
  /** A zone as a run of it is recorded: its rated flow worked out, and its flow from the beds planted that day where its garden has a tape. */
  function hwPrep(zone, at) {
    const tape = zone.beds?.length ? gardenFlow(zone.gardenId) : null;
    const liveBeds = tape ? zone.beds.filter(bid => App.state.engine.bedOf(bid)) : zone.beds;
    const on = tape ? W.zoneFlowOn(App.state.engine, { beds: liveBeds }, tape.gpm, dayOfStamp(at)) : null;
    return { zone: { ...zone, beds: liveBeds, rate: W.zoneRate(zone, App.state.plan.beds) }, flow: on ? W.storedFlow(on, W.flowBasis(tape.kit)) : null };
  }
  const hwRunLine = x => line(h('b', x.zone ? gardenName(x.zone.gardenId) + ' · ' + x.zone.name : x.run.cn + ' · station ' + x.run.relay), when(x.run.start), num(H.minutes(x.run.seconds), 1) + ' min',
    x.run.by === 'planner' ? 'Started from the planner' : x.run.by === 'schedule' ? 'Scheduled run' : 'Started at the controller');
  function hwRuns(found) {
    sheet('Controller runs', [note('Runs the controllers made that are not in your records. Each is added as a watering of its zone, with the controller as its source. One within five minutes of a watering you recorded joins it as a second report.'),
      found.ready.map(hwRunLine),
      found.unlinked.length ? h('details.wf-section', h('summary', countOf(found.unlinked.length, 'run') + ' on stations that are no planner zone'), note('Link the station to a zone, then add them.'), found.unlinked.map(hwRunLine)) : null,
      found.unseen.length ? h('details.wf-section', h('summary', countOf(found.unseen.length, 'start') + ' never seen running'), note('Started from the planner, but the controller did not show them running. They are not offered as water applied.'), found.unseen.map(hwRunLine)) : null],
      found.ready.length ? 'Add ' + countOf(found.ready.length, 'watering') : 'Done', found.ready.length ? () => {
        const b = book(), fresh = H.pending(b, rows('zones'), found.ready.map(x => x.run)).ready;
        if (!fresh.length) return true;
        const { book: next, added, undo } = H.add(b, fresh, hwPrep);
        return save(next, countOf(added.length, 'controller run') + ' added', undo);
      } : null, 'wf-wide');
  }
  /** The controllers as last read: each station, the zone it is, what it is doing, and the two things to do with it. */
  /** A button that works a controller, its hook written out where it is made (tests/hooks_test.cjs reads them): 44 high on a phone, where it is pressed with a thumb (css: .wf-hw-btn). */
  const hwButton = (text, act, { hook }, primary) => { const b = button(text, act, hook, primary); b.classList.add('wf-hw-btn'); return b; };
  function hwBoard(garden) {
    if (!hwService() || hw.off) return null;
    if (!hw.status) return hw.error ? board('Controllers', 'Hydrawise', note(hw.error), button('Read again', () => hwLoad(true), 'wf-hw-refresh')) : null;
    if (!hw.status.configured) return null;
    const zones = rows('zones'), mine = x => !garden || x.zone?.gardenId === garden.id || (x.clash || []).some(z => z.gardenId === garden.id);
    const all = H.stations(hw.status, zones).filter(mine), found = H.pending(book(), zones, hw.runs);
    for (const key of Object.keys(found)) found[key] = found[key].filter(x => !garden || x.zone?.gardenId === garden.id);
    if (garden && !all.length) return null;
    const waiting = found.ready.length + found.unlinked.length;
    return h('section.wf-board', { dataset: { hook: 'wf-hw' } }, h('header.wf-board-head', h('h3', 'Controllers'), h('span', 'Hydrawise · read ' + timeLabel(new Date(hw.at)))),
      hw.error || hw.status.note ? note(hw.error || hw.status.note) : null,
      waiting ? line(h('strong', { dataset: { hook: 'wf-hw-waiting' } }, countOf(waiting, 'controller run') + ' not in your records'), hwButton('Review and add', () => hwRuns(found), { hook: 'wf-hw-runs' }, true)) : null,
      (hw.status.controllers || []).filter(c => all.some(x => x.controller.id === c.id)).map(c => {
        const own = all.filter(x => x.controller.id === c.id);
        return h('div.wf-entry', line(h('strong', c.name), countOf(own.length, 'station'), own.some(x => x.station.running) ? hwButton('Stop all', () => hwStop(own[0], true), { hook: 'wf-hw-stopall' }) : null),
          own.map(x => h('div.wf-line', { dataset: { hook: 'wf-hw-station' } }, h('b', hwName(x)), x.clash ? h('strong', { dataset: { hook: 'wf-hw-clash' } }, 'Two zones name it · choose one in Station…') : h('span', x.zone ? gardenName(x.zone.gardenId) + ' · ' + x.zone.name : 'Not a planner zone'), h('span', hwState(x.station)),
            x.station.running ? hwButton('Stop', () => hwStop(x), { hook: 'wf-hw-stop' }) : hwButton('Start…', () => hwStart(x), { hook: 'wf-hw-start' }), hwButton('Station…', () => hwStation(x), { hook: 'wf-hw-station-open' }))));
      }), line(hwButton('Read again', () => hwLoad(true), { hook: 'wf-hw-refresh' })));
  }
  /** On a zone's own row in its garden: what its station is doing, and Start or Stop. */
  function hwZone(zone) {
    const at = hw.status?.configured ? H.stationOf(hw.status, zone, rows('zones')) : null;
    if (!at) return [];
    const row = { ...at, zone };
    return [h('span', hwState(at.station)), at.station.running ? hwButton('Stop', () => hwStop(row), { hook: 'wf-hw-stop' }) : hwButton('Start…', () => hwStart(row), { hook: 'wf-hw-start' })];
  }


  const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function plainFullDate(iso) {
    const clean = LT.validDate(iso);
    if (!clean) {
      return typeof iso === 'string' && iso.trim() ? iso.trim() : 'No date';
    }
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(5, 7));
    const d = Number(clean.slice(8, 10));
    return FULL_MONTHS[m - 1] + ' ' + d + ', ' + y;
  }
  function formatReading(item) {
    const analyte = String(item?.analyte || '').trim();
    const val = String(item?.value == null ? '' : item.value).trim();
    const unit = String(item?.unit || '').trim();
    const method = String(item?.method || '').trim();
    const amount = [val, unit].filter(Boolean).join(' ');
    const base = /^ph$/i.test(analyte) && !unit ? 'pH ' + val : analyte + ' ' + amount;
    return method ? base + ' (' + method + ')' : base;
  }
  function formatLabFigures(r) {
    if (Array.isArray(r?.readings) && r.readings.length) {
      return r.readings.map(formatReading).join(' · ');
    }
    const parts = [];
    if (r?.solubleSalts != null) {
      parts.push(num(r.solubleSalts, 2) + ' mmhos/cm salts');
    }
    if (r?.nitrate != null) {
      parts.push(num(r.nitrate, 0) + ' ppm nitrate-N');
    }
    if (r?.ammonium != null) {
      parts.push(num(r.ammonium, 0) + ' ppm ammonium-N');
    }
    if (r?.ph != null) {
      parts.push('pH ' + num(r.ph, 2));
    }
    if (r?.organicMatter != null) {
      parts.push(num(r.organicMatter, 1) + '% OM');
    }
    return parts.join(' · ') || 'No readings entered';
  }
  function testTitle(t) {
    if (typeof t?.sampleName === 'string' && t.sampleName.trim()) {
      return t.sampleName.trim();
    }
    const kindWord = LT.KINDS[t?.kind] || t?.kind || 'Lab';
    const source = [t?.lab, t?.reportId ? '#' + t.reportId : ''].filter(Boolean).join(' ');
    if (source) {
      return kindWord + ' · ' + source;
    }
    if (t?.gardenId) {
      return gardenName(t.gardenId) + ' · ' + kindWord;
    }
    return kindWord + ' test';
  }
  function testMeta(t, includeGarden = false) {
    const source = [t?.lab, t?.reportId ? '#' + t.reportId : ''].filter(Boolean).join(' ');
    let scope = 'Whole farm';
    if (t?.gardenId) {
      const area = t.bedIds?.length ? 'Beds ' + bedNames(t.bedIds) : 'Whole house';
      scope = includeGarden ? gardenName(t.gardenId) + ' · ' + area : area;
    }
    return [source, scope].filter(Boolean).join(' · ');
  }
  function labDisagreeNote(t) {
    if (!Array.isArray(t?.disagrees) || !t.disagrees.length) {
      return null;
    }
    const list = t.disagrees.map(d => {
      const unitPart = d.unit ? ' ' + d.unit : '';
      return d.analyte + ' (' + d.here + ' vs ' + d.there + unitPart + ')';
    }).join('; ');
    return h('p.wf-note.wf-lab-disagree', { dataset: { hook: 'wf-lab-disagree' } },
      'Two records disagree on ' + list + '. Open and save the figure that stands.');
  }
  function houseBaselineLine(g) {
    const b = book();
    const summary = W.houseLabSummary(b, g.id, App.state.plan, { asOf: local().slice(0, 10) });
    if (!summary.reports.length) {
      return null;
    }
    const latestDate = plainFullDate(summary.latest.date);
    const baseDate = summary.baseline ? plainFullDate(summary.baseline.date) : 'No date';
    const baseText = summary.baseline && summary.latest && summary.latest.id !== summary.baseline.id
      ? 'Latest (' + latestDate + '): ' + formatLabFigures(summary.latest) + ' · Baseline (' + baseDate + '): ' + formatLabFigures(summary.baseline)
      : summary.baseline
        ? 'Baseline (' + baseDate + '): ' + formatLabFigures(summary.baseline)
        : 'Latest (' + latestDate + '): ' + formatLabFigures(summary.latest);
    const statusText = summary.checkDue ? 'Check due' : (summary.status || 'Recorded');
    const duePart = summary.dueOn ? ' · due again ' + plainFullDate(summary.dueOn) : '';
    return h('div.wf-line', { dataset: { hook: 'wf-house-baseline', gardenId: g.id } },
      h('strong', statusText),
      h('span.wf-note', baseText + duePart),
      h('button.btn.small', {
        type: 'button',
        dataset: { hook: 'wf-open-soil-tests' },
        onclick: () => {
          fertilityView = 'Lab tests';
          selectGarden(g.id);
        },
      }, 'Lab tests'));
  }
  const LAB_ANALYTE_HINTS = ['pH', 'Soluble salts', 'Nitrate-N', 'Ammonium-N', 'Organic matter', 'Potassium', 'Phosphorus', 'Calcium', 'Magnesium', 'Boron', 'Iron', 'Sodium', 'Chloride', 'Bicarbonate', 'Alkalinity'];
  const LAB_UNIT_HINTS = ['mmhos/cm', 'mS/cm', 'dS/m', 'ppm', '%', 'meq/L', 'mg/L', 'lb/acre'];
  const LAB_METHOD_HINTS = ['SME', '1:2', 'Modified Morgan', 'Mehlich 3', 'Bray P1', 'Olsen', 'New leaf', 'Old leaf', 'Petiole'];
  function labTestSheet(old = null, defaultGardenId = '') {
    const b = book();
    const plan = App.state.plan;
    const today = local().slice(0, 10);
    const initialKind = old ? (LT.kindKey(old.kind) || 'soil') : 'soil';
    const initialGarden = old && typeof old.gardenId === 'string' ? old.gardenId : defaultGardenId || '';
    const kindRadios = Object.entries(LT.KINDS).map(([key, label]) => {
      const radio = h('input', {
        type: 'radio',
        name: 'wf-lab-kind',
        value: key,
        checked: key === initialKind,
        dataset: { hook: 'wf-lab-kind', kind: key },
      });
      return { key, radio, el: h('label.wf-choice', radio, label) };
    });
    const selectedKind = () => kindRadios.find(item => item.radio.checked)?.key || 'soil';
    const dateInput = h('input.field', {
      type: 'date',
      value: old && typeof old.date === 'string' ? old.date : today,
      'aria-required': 'true',
      dataset: { hook: 'wf-lab-date' },
    });
    const labInput = h('input.field', {
      type: 'text',
      value: old && typeof old.lab === 'string' ? old.lab : '',
      placeholder: 'UMass Soil Lab',
      dataset: { hook: 'wf-lab-lab' },
    });
    const reportIdInput = h('input.field', {
      type: 'text',
      value: old && typeof old.reportId === 'string' ? old.reportId : '',
      placeholder: 'L-408',
      dataset: { hook: 'wf-lab-number' },
    });
    const sampleInput = h('input.field', {
      type: 'text',
      value: old && typeof old.sampleName === 'string' ? old.sampleName : '',
      placeholder: 'House A spring',
      dataset: { hook: 'wf-lab-sample-name' },
    });
    const activeGardens = gardens();
    const gardenChoices = opts(activeGardens);
    if (initialGarden && !activeGardens.some(g => g.id === initialGarden)) {
      gardenChoices.push([initialGarden, gardenName(initialGarden)]);
    }
    const emptyGardenOpt = h('option', { value: '' }, initialKind === 'water' ? 'Whole farm (water source)' : 'Choose a house or area');
    const gardenSelect = h('select.field', {
      'aria-required': initialKind === 'water' ? null : 'true',
      dataset: { hook: 'wf-lab-garden' },
    }, emptyGardenOpt, gardenChoices.map(([gid, gname]) => h('option', { value: gid, selected: gid === initialGarden }, gname)));
    gardenSelect.value = initialGarden;
    const matchedHint = h('p.wf-note', { role: 'status', dataset: { hook: 'wf-lab-matched-area' }, hidden: true });
    const bedsHost = h('div.wf-stack');
    let bedBoxes = [];
    let areaTouched = false;
    let autoMatched = false;
    const renderBeds = checkedIds => {
      const gid = gardenSelect.value;
      const picked = new Set(Array.isArray(checkedIds) ? checkedIds : []);
      const list = (plan.beds || []).filter(bed => bed.gardenId === gid && (bed.active !== false || picked.has(bed.id)));
      bedBoxes = list.map(bed => {
        const box = h('input', { type: 'checkbox', checked: picked.has(bed.id), dataset: { hook: 'wf-lab-bed', bedId: bed.id } });
        box.onchange = () => {
          areaTouched = true;
          autoMatched = false;
          matchedHint.hidden = true;
        };
        const label = String(bed.bed || bed.id) + (bed.active === false ? ' (inactive)' : '');
        return { bed, box, el: h('label.wf-choice', box, label) };
      });
      if (!gid) {
        const msg = selectedKind() === 'water'
          ? 'Whole farm water source (optional: choose a house or area if this sample is for one house).'
          : 'Choose a house or type a previously used sample name to match it automatically.';
        bedsHost.replaceChildren(note(msg));
      } else if (!bedBoxes.length) {
        bedsHost.replaceChildren(note('Whole house (no active beds in this area).'));
      } else {
        bedsHost.replaceChildren(h('details.wf-section', { open: picked.size > 0 },
          h('summary', 'Beds sampled (leave unticked for the whole house)'),
          bedBoxes.map(item => item.el)));
      }
    };
    renderBeds(old ? old.bedIds : []);
    const applyRememberedArea = () => {
      if (old || areaTouched || selectedKind() === 'water') {
        return;
      }
      const match = LT.rememberedArea(b, sampleInput.value);
      if (match && activeGardens.some(g => g.id === match.gardenId)) {
        gardenSelect.value = match.gardenId;
        gardenSelect.removeAttribute('aria-invalid');
        renderBeds(match.bedIds);
        const bedsNote = match.bedIds.length ? ' (beds ' + bedNames(match.bedIds) + ')' : '';
        matchedHint.textContent = 'Matched to ' + gardenName(match.gardenId) + bedsNote + ' (remembered from earlier test).';
        matchedHint.hidden = false;
        autoMatched = true;
      } else if (autoMatched) {
        gardenSelect.value = initialGarden;
        renderBeds([]);
        autoMatched = false;
        matchedHint.hidden = true;
      } else {
        matchedHint.hidden = true;
      }
    };
    const syncKind = () => {
      const isWater = selectedKind() === 'water';
      emptyGardenOpt.textContent = isWater ? 'Whole farm (water source)' : 'Choose a house or area';
      if (isWater) {
        gardenSelect.removeAttribute('aria-required');
        gardenSelect.removeAttribute('aria-invalid');
      } else {
        gardenSelect.setAttribute('aria-required', 'true');
      }
      if (!gardenSelect.value) {
        renderBeds([]);
      }
    };
    for (const item of kindRadios) {
      item.radio.onchange = syncKind;
    }
    sampleInput.addEventListener('input', () => {
      sampleInput.removeAttribute('aria-invalid');
      applyRememberedArea();
    });
    sampleInput.addEventListener('change', applyRememberedArea);
    dateInput.addEventListener('input', () => dateInput.removeAttribute('aria-invalid'));
    gardenSelect.onchange = () => {
      areaTouched = true;
      autoMatched = false;
      gardenSelect.removeAttribute('aria-invalid');
      matchedHint.hidden = true;
      renderBeds([]);
    };
    const baseBox = h('input', { type: 'checkbox', checked: Boolean(old?.baseline), dataset: { hook: 'wf-lab-baseline' } });
    const noteInput = h('input.field', {
      type: 'text',
      value: old && typeof old.note === 'string' ? old.note : '',
      dataset: { hook: 'wf-lab-note' },
    });
    const analytesList = h('datalist', { id: 'wfLabAnalytes' }, LAB_ANALYTE_HINTS.map(v => h('option', { value: v })));
    const unitsList = h('datalist', { id: 'wfLabUnits' }, LAB_UNIT_HINTS.map(v => h('option', { value: v })));
    const methodsList = h('datalist', { id: 'wfLabMethods' }, LAB_METHOD_HINTS.map(v => h('option', { value: v })));
    const readingsHost = h('div.wf-lab-readings', { dataset: { hook: 'wf-lab-readings' } });
    const readingRows = [];
    const clearRowInvalid = row => {
      row.analyteInput.removeAttribute('aria-invalid');
      row.valueInput.removeAttribute('aria-invalid');
      row.unitInput.removeAttribute('aria-invalid');
      row.methodInput.removeAttribute('aria-invalid');
    };
    const rowEmpty = row => {
      return !row.analyteInput.value.trim()
        && !row.valueInput.value.trim()
        && !row.unitInput.value.trim()
        && !row.methodInput.value.trim();
    };
    function addReadingRow(init = {}, focus = false) {
      const analyteInput = h('input.field', {
        type: 'text',
        list: 'wfLabAnalytes',
        value: init.analyte != null ? String(init.analyte) : '',
        placeholder: 'pH, Soluble salts, Potassium',
        dataset: { hook: 'wf-lab-analyte' },
      });
      const valueInput = h('input.field', {
        type: 'text',
        value: init.value != null ? String(init.value) : '',
        placeholder: '7.2 or < 0.1',
        dataset: { hook: 'wf-lab-value' },
      });
      const unitInput = h('input.field', {
        type: 'text',
        list: 'wfLabUnits',
        value: init.unit != null ? String(init.unit) : '',
        placeholder: 'mmhos/cm, ppm, %',
        dataset: { hook: 'wf-lab-unit' },
      });
      const methodInput = h('input.field', {
        type: 'text',
        list: 'wfLabMethods',
        value: init.method != null ? String(init.method) : '',
        placeholder: 'SME, 1:2, New leaf',
        dataset: { hook: 'wf-lab-method' },
      });
      const row = { analyteInput, valueInput, unitInput, methodInput, el: null };
      for (const input of [analyteInput, valueInput, unitInput, methodInput]) {
        input.addEventListener('input', () => clearRowInvalid(row));
      }
      const removeRowBtn = h('button.btn.small', {
        type: 'button',
        'aria-label': 'Remove reading',
        dataset: { hook: 'wf-lab-row-remove' },
        onclick: () => {
          if (readingRows.length <= 1) {
            analyteInput.value = '';
            valueInput.value = '';
            unitInput.value = '';
            methodInput.value = '';
            clearRowInvalid(row);
            analyteInput.focus();
            return;
          }
          const idx = readingRows.indexOf(row);
          if (idx >= 0) {
            readingRows.splice(idx, 1);
          }
          row.el.remove();
        },
      }, 'Remove');
      row.el = h('div.wf-lab-row', { dataset: { hook: 'wf-lab-reading-row' } },
        h('label.wf-field', h('span', 'What was tested'), analyteInput),
        h('label.wf-field', h('span', 'Value'), valueInput),
        h('label.wf-field', h('span', 'Unit'), unitInput),
        h('label.wf-field', h('span', 'Method or leaf stage'), methodInput),
        h('div.wf-lab-row-act', removeRowBtn));
      readingRows.push(row);
      readingsHost.append(row.el);
      if (focus) {
        analyteInput.focus();
      }
      return row;
    }
    const seedReadings = Array.isArray(old?.readings) && old.readings.length ? old.readings : [{}];
    for (const item of seedReadings) {
      addReadingRow(item, false);
    }
    const addRowBtn = h('button.btn.small', {
      type: 'button',
      dataset: { hook: 'wf-lab-add-row' },
      onclick: () => addReadingRow({}, true),
    }, 'Add reading');
    const pasteInput = h('textarea.field', {
      rows: 4,
      'aria-label': 'Readings from spreadsheet',
      placeholder: 'pH\t7.2\nSoluble salts\t1.4\tmmhos/cm\tSME\nPotassium\t210\tppm\tModified Morgan',
      dataset: { hook: 'wf-lab-paste' },
    });
    const pasteErr = h('p.wf-error', { role: 'alert', hidden: true });
    const pasteStatus = h('p.wf-note', { role: 'status', dataset: { hook: 'wf-lab-paste-status' }, hidden: true });
    pasteInput.addEventListener('input', () => {
      pasteInput.removeAttribute('aria-invalid');
      pasteErr.hidden = true;
    });
    const addPastedBtn = h('button.btn.small', {
      type: 'button',
      dataset: { hook: 'wf-lab-paste-add' },
      onclick: () => {
        pasteErr.hidden = true;
        pasteInput.removeAttribute('aria-invalid');
        try {
          const parsed = LT.parsePastedReadings(pasteInput.value);
          if (!parsed.length) {
            throw Error('Paste at least one tab-separated row first.');
          }
          for (let i = readingRows.length - 1; i >= 0; i--) {
            if (rowEmpty(readingRows[i])) {
              readingRows[i].el.remove();
              readingRows.splice(i, 1);
            }
          }
          for (const item of parsed) {
            addReadingRow(item, false);
          }
          pasteInput.value = '';
          pasteStatus.textContent = 'Added ' + countOf(parsed.length, 'reading') + '. Check or edit them above before saving.';
          pasteStatus.hidden = false;
        } catch (ex) {
          pasteInput.setAttribute('aria-invalid', 'true');
          pasteErr.textContent = ex.message;
          pasteErr.hidden = false;
          pasteInput.focus();
        }
      },
    }, 'Add pasted readings');
    const pasteSection = h('details.wf-section',
      h('summary', 'Paste readings from a spreadsheet'),
      note('Paste two to four tab-separated columns: what was tested, value, unit (optional), method or leaf stage (optional). Omit the heading.'),
      pasteInput,
      pasteErr,
      pasteStatus,
      h('div.wf-line', addPastedBtn));
    const removeBtn = old ? h('button.btn.small', {
      type: 'button',
      dataset: { hook: 'wf-lab-remove' },
      onclick: () => {
        if (save(LT.remove(book(), old.id), 'Lab test removed · ' + testTitle(old))) {
          close();
        }
      },
    }, 'Remove test') : null;
    const removeLine = removeBtn ? h('div.wf-line', removeBtn) : null;
    sheet(old ? 'Edit lab test' : 'Add lab test', [
      old ? labDisagreeNote(old) : null,
      h('fieldset.wf-group.wf-lab-kinds', h('legend', 'Kind'), h('div.wf-line', kindRadios.map(item => item.el))),
      line(
        h('label.wf-field', h('span', 'Sample date'), dateInput),
        h('label.wf-field', h('span', 'Lab'), labInput),
        h('label.wf-field', h('span', 'Report number'), reportIdInput)),
      line(
        h('label.wf-field', h('span', 'Sample name'), sampleInput),
        h('label.wf-field', h('span', 'House or area'), gardenSelect)),
      matchedHint,
      bedsHost,
      h('label.wf-choice', baseBox, 'The house’s baseline, due again after 12 months'),
      h('label.wf-field', h('span', 'Note (optional)'), noteInput),
      h('fieldset.wf-group.wf-lab-readings-group',
        h('legend', 'Readings'),
        note('Enter each value, unit and method as the lab printed them. Different methods are never compared or averaged.'),
        analytesList,
        unitsList,
        methodsList,
        readingsHost,
        h('div.wf-line', addRowBtn),
        pasteSection),
      removeLine,
    ], 'Save lab test', () => {
      dateInput.removeAttribute('aria-invalid');
      gardenSelect.removeAttribute('aria-invalid');
      pasteInput.removeAttribute('aria-invalid');
      for (const row of readingRows) {
        clearRowInvalid(row);
      }
      const kind = selectedKind();
      const bedIds = bedBoxes.filter(item => item.box.checked).map(item => item.bed.id);
      try {
        if (!gardenSelect.value && kind !== 'water') {
          throw Error('Choose the house or growing area for this sample.');
        }
        const collected = [];
        for (const row of readingRows) {
          if (rowEmpty(row)) {
            continue;
          }
          if (!row.analyteInput.value.trim()) {
            row.analyteInput.setAttribute('aria-invalid', 'true');
            row.analyteInput.focus();
            throw Error('Enter what was tested.');
          }
          if (!row.valueInput.value.trim()) {
            row.valueInput.setAttribute('aria-invalid', 'true');
            row.valueInput.focus();
            throw Error('Enter a reading value.');
          }
          collected.push({
            analyte: row.analyteInput.value,
            value: row.valueInput.value,
            unit: row.unitInput.value,
            method: row.methodInput.value,
          });
        }
        if (pasteInput.value.trim()) {
          try {
            const pasted = LT.parsePastedReadings(pasteInput.value);
            collected.push(...pasted);
          } catch (pasteEx) {
            pasteInput.setAttribute('aria-invalid', 'true');
            pasteInput.focus();
            throw pasteEx;
          }
        }
        if (!collected.length && readingRows.length) {
          readingRows[0].analyteInput.setAttribute('aria-invalid', 'true');
          readingRows[0].analyteInput.focus();
        }
        const next = LT.save(book(), old ? old.id : App.uid(), {
          kind,
          date: dateInput.value,
          lab: labInput.value,
          reportId: reportIdInput.value,
          sampleName: sampleInput.value,
          gardenId: gardenSelect.value,
          bedIds,
          baseline: baseBox.checked,
          note: noteInput.value,
          readings: collected,
        }, plan);
        const label = sampleInput.value.trim() || (gardenSelect.value ? gardenName(gardenSelect.value) : LT.KINDS[kind]);
        return save(next, (old ? 'Lab test updated · ' : 'Lab test saved · ') + label);
      } catch (ex) {
        if (/date/i.test(ex.message)) {
          dateInput.setAttribute('aria-invalid', 'true');
          dateInput.focus();
        } else if (/house|area|beds/i.test(ex.message)) {
          gardenSelect.setAttribute('aria-invalid', 'true');
          gardenSelect.focus();
        }
        throw ex;
      }
    }, 'wf-wide.wf-lab-sheet');
  }
  function labBaselinesBoard(garden) {
    const b = book();
    const plan = App.state.plan;
    const asOf = local().slice(0, 10);
    const addBtn = h('button.btn.small', {
      type: 'button',
      dataset: { hook: 'wf-lab-report-add' },
      onclick: () => labTestSheet(null, garden ? garden.id : ''),
    }, 'Add lab test');
    if (garden) {
      const summary = W.houseLabSummary(b, garden.id, plan, { asOf });
      const baseNote = summary.baseline
        ? 'Baseline · ' + plainFullDate(summary.baseline.date) + ' · ' + formatLabFigures(summary.baseline)
        : 'No house baseline marked yet for ' + garden.name + '.';
      const dueNote = summary.dueOn
        ? note(summary.checkDue ? 'Check due · was due again ' + plainFullDate(summary.dueOn) : 'Due again ' + plainFullDate(summary.dueOn))
        : null;
      const table = summary.reports.length ? h('div.wf-table-scroll', h('table.wf-grid-table',
        h('thead', h('tr', ['Sample', 'Date', 'Readings', 'Probe EC', 'Status', ''].map(label => h('th', { scope: 'col' }, label)))),
        h('tbody', summary.reports.map(r => {
          const pair = E.pairLabWithProbe(b, r);
          const sampleText = testTitle(r);
          const metaText = testMeta(r, false);
          const dueLine = r.dueOn ? 'Due again ' + plainFullDate(r.dueOn) : '';
          const pairText = pair ? num(pair.ec, 2) + ' mS/cm · ' + when(pair.at) : 'No paired probe reading';
          return h('tr', { dataset: { hook: 'wf-lab-report-row', reportId: r.id } },
            h('th', { scope: 'row' },
              sampleText,
              metaText ? note(metaText) : null,
              dueLine ? note(dueLine) : null,
              labDisagreeNote(r)),
            h('td', plainFullDate(r.date)),
            h('td', formatLabFigures(r)),
            h('td', { dataset: { hook: 'wf-lab-probe-pair', reportId: r.id } }, pairText),
            h('td', { dataset: { hook: 'wf-lab-report-status', reportId: r.id } }, r.status),
            h('td', h('button.btn.small', {
              type: 'button',
              'aria-label': 'Edit ' + sampleText,
              dataset: { hook: 'wf-lab-report-edit', reportId: r.id },
              onclick: () => labTestSheet(r),
            }, 'Edit')));
        })))) : null;
      return h('section.wf-board', { dataset: { hook: 'wf-lab-baselines' } },
        h('header.wf-board-head', h('h3', 'Soil lab baselines'), h('span', summary.status || 'No soil tests')),
        h('p.wf-note', { dataset: { hook: 'wf-lab-baseline-line' } }, baseNote),
        dueNote,
        table,
        h('div.wf-line', addBtn));
    }
    const allSoil = LT.all(b).filter(LT.isSoil);
    const byGarden = gardens().map(g => ({ g, summary: W.houseLabSummary(b, g.id, plan, { asOf }) })).filter(item => item.summary.reports.length > 0);
    const houseRows = byGarden.map(({ g, summary }) => {
      const latestDate = plainFullDate(summary.latest.date);
      const baseDate = summary.baseline ? plainFullDate(summary.baseline.date) : 'No date';
      const lead = summary.baseline && summary.latest && summary.latest.id !== summary.baseline.id
        ? 'Latest ' + latestDate + ': ' + formatLabFigures(summary.latest) + ' · Baseline ' + baseDate + ': ' + formatLabFigures(summary.baseline)
        : summary.baseline
          ? 'Baseline ' + baseDate + ': ' + formatLabFigures(summary.baseline)
          : formatLabFigures(summary.latest);
      return h('div.wf-line', { dataset: { hook: 'wf-lab-house-row', gardenId: g.id } },
        h('strong', g.name),
        h('span', { dataset: { hook: 'wf-lab-house-status', gardenId: g.id } }, summary.status || 'Recorded'),
        h('span.wf-note', lead + (summary.dueOn ? ' · due again ' + plainFullDate(summary.dueOn) : '')),
        h('button.btn.small', { type: 'button', onclick: () => selectGarden(g.id) }, 'View tests'));
    });
    return h('section.wf-board', { dataset: { hook: 'wf-lab-baselines' } },
      h('header.wf-board-head', h('h3', 'Soil lab baselines'), h('span', countOf(allSoil.length, 'soil test'))),
      houseRows.length ? houseRows : note('Record a soil, tissue, plant sap or water test. Tick baseline on a yearly soil test to track when each house is due again.'),
      h('div.wf-line', addBtn));
  }

  /**
   * The season's record of advice (#317, js/advicelog.js): week by week, what was advised, what was run and what the probe
   * showed after, with any of the four links that tripped. Read only; drawn under Irrigation, Season, while Water and feed is on.
   */
  function adviceBoard(garden) {
    if (!on()) return null;
    const A = root.LRFAdviceLog;
    const opts = { gardenId: garden ? garden.id : '', year: App.planYear() };
    const list = A.weeks(book(), opts);
    const sums = A.tally(book(), opts);
    const verdictWord = { right: 'right', short: 'short', over: 'over', unread: 'no reading' };
    const dayLine = d => {
      const parts = [];
      if (d.advised) parts.push('Advised ' + num(d.advised.minutes, 0) + ' min' + (d.advised.light ? ' on a ' + d.advised.light + ' day' : ''));
      if (d.ran) parts.push(num(d.ran.minutes, 0) + ' run');
      if (d.after) parts.push((verdictWord[d.after.verdict] || d.after.verdict || 'no reading') + (d.after.note ? ': ' + d.after.note : ''));
      return parts.join(' · ');
    };
    const rows = list.map(w => {
      const days = w.days.filter(d => d.advised || d.ran || d.after);
      const tripped = w.tripped.map(A.linkName);
      return h('div.wf-line', { dataset: { hook: 'wf-advice-week', week: w.week, gardenId: w.gardenId } },
        h('strong', 'Week ' + Number(w.week.split('-W')[1]) + ' · ' + gardenName(w.gardenId)),
        days.map(d => h('span', { dataset: { hook: 'wf-advice-day' } }, UI.day(new Date(d.day + 'T12:00:00')) + ' · ' + dayLine(d))),
        tripped.length ? h('span.wf-note', { dataset: { hook: 'wf-advice-links' } }, 'Links that tripped: ' + tripped.join(', ')) : (!days.length ? h('span.wf-note', 'Links checked, none tripped') : null));
    });
    const meta = sums.weeks ? countOf(sums.weeks, 'week') + (sums.advised ? ' · right ' + sums.right + ' of ' + sums.advised + ' advised' : '') : null;
    return h('section.wf-board', { dataset: { hook: 'wf-advice-record' } },
      h('header.wf-board-head', h('h3', 'Advice kept'), meta ? h('span', meta) : null),
      rows.length ? rows : note('Nothing kept yet. Each week the watering advice, the minutes run and what the probes showed after are kept here for the season.'));
  }

  const safeText = x => (typeof x === 'string' ? x : '');
  const FERTILITY_STATUS_CLS = {
    'In range': 'good',
    'Above target': 'bad',
    'Below target': 'warn',
    'Check due': 'due',
    'No target': 'none',
    'Baseline': 'base'
  };
  function fertilityStatusBadge(status, plantingId) {
    const cls = FERTILITY_STATUS_CLS[status] || 'none';
    return h('span.wf-fertility-status.' + cls, { dataset: { hook: 'wf-planting-status', plantingId, status } }, status);
  }
  function fertilityChart(res, planting) {
    const target = res.target;
    const checks = res.checks || [];
    const series = (res.probe && res.probe.series) || [];
    const ecVals = [];
    if (target) {
      ecVals.push(target.rootMin, target.rootMax);
    }
    for (const c of checks) {
      if (Number.isFinite(c.ec)) {
        ecVals.push(c.ec);
      }
    }
    for (const pt of series) {
      if (Number.isFinite(pt.ec)) {
        ecVals.push(pt.ec);
      }
    }
    const W_BOX = 220;
    const H_BOX = 48;
    const PAD_X = 10;
    const PAD_Y = 6;
    const rawMin = ecVals.length ? Math.min(...ecVals) : 0;
    const rawMax = ecVals.length ? Math.max(...ecVals) : 4.5;
    const yMin = Math.max(0, Math.floor((rawMin - 0.4) * 2) / 2);
    const yMax = Math.max(yMin + 1.0, Math.ceil((rawMax + 0.4) * 2) / 2);
    const yOf = val => PAD_Y + ((yMax - val) / (yMax - yMin)) * (H_BOX - PAD_Y * 2);
    const stamps = [];
    for (const c of checks) {
      const ms = Date.parse(safeText(c.date) + 'T12:00:00Z');
      if (Number.isFinite(ms)) {
        stamps.push(ms);
      }
    }
    for (const pt of series) {
      if (Number.isFinite(pt.ms)) {
        stamps.push(pt.ms);
      }
    }
    const minMs = stamps.length ? Math.min(...stamps) : 0;
    const maxMs = stamps.length ? Math.max(...stamps) : 1;
    const spanMs = maxMs - minMs;
    const xOf = (ms, idx, count) => {
      if (!Number.isFinite(ms) || spanMs <= 0) {
        return count <= 1 ? W_BOX / 2 : PAD_X + (idx / Math.max(1, count - 1)) * (W_BOX - PAD_X * 2);
      }
      return PAD_X + ((ms - minMs) / spanMs) * (W_BOX - PAD_X * 2);
    };
    const nodes = [];
    const chartTitle = App.cropLabel(planting) + ' EC ' + res.status;
    nodes.push(s('title', chartTitle));
    nodes.push(s('line.wf-chart-axis', { x1: PAD_X, y1: H_BOX - PAD_Y, x2: W_BOX - PAD_X, y2: H_BOX - PAD_Y }));
    if (target) {
      const yTop = yOf(target.rootMax);
      const yBot = yOf(target.rootMin);
      nodes.push(s('rect.wf-target-band', {
        x: PAD_X,
        y: yTop,
        width: W_BOX - PAD_X * 2,
        height: Math.max(2, yBot - yTop),
        dataset: { hook: 'wf-target-band', plantingId: planting.id }
      }));
    }
    if (series.length) {
      const pts = series.map((pt, i) => [xOf(pt.ms, i, series.length), yOf(pt.ec)]);
      let d = '';
      if (pts.length === 1) {
        d = 'M ' + (pts[0][0] - 8).toFixed(1) + ' ' + pts[0][1].toFixed(1) + ' L ' + (pts[0][0] + 8).toFixed(1) + ' ' + pts[0][1].toFixed(1);
      } else {
        d = pts.map(([x, y], idx) => (idx === 0 ? 'M ' : 'L ') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
      }
      const probeCls = res.probe && res.probe.faint ? 'faint' : 'solid';
      nodes.push(s('path.wf-probe-line.' + probeCls, {
        d,
        dataset: {
          hook: 'wf-probe-line',
          plantingId: planting.id,
          state: probeCls,
          matched: String(res.probe ? res.probe.matchedCount : 0)
        }
      }));
    }
    for (let i = 0; i < checks.length; i++) {
      const c = checks[i];
      if (!Number.isFinite(c.ec)) {
        continue;
      }
      const ms = Date.parse(safeText(c.date) + 'T12:00:00Z');
      const cx = xOf(ms, i, checks.length);
      const cy = yOf(c.ec);
      const isJudge = Boolean(target && c.method === target.judgedBy);
      const cls = isJudge ? 'judge' : 'other';
      nodes.push(s('circle.wf-check-dot.' + cls, {
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        r: isJudge ? '4' : '3',
        dataset: { hook: 'wf-check-dot', plantingId: planting.id, checkId: safeText(c.id), method: safeText(c.method) }
      }, s('title', safeText(c.date) + ' · ' + (W.FERTILITY_METHOD_LABELS[c.method] || safeText(c.method)) + ' · ' + num(c.ec, 2) + ' mS/cm')));
    }
    const svgEl = s('svg.wf-fertility-svg', {
      viewBox: '0 0 ' + W_BOX + ' ' + H_BOX,
      role: 'img',
      'aria-label': chartTitle,
      dataset: { hook: 'wf-fertility-chart', plantingId: planting.id }
    }, nodes);
    const captionParts = [];
    if (res.latestCheck) {
      captionParts.push(num(res.latestCheck.ec, 2) + ' mS/cm · ' + (W.FERTILITY_METHOD_LABELS[res.latestCheck.method] || safeText(res.latestCheck.method)) + ' · ' + safeText(res.latestCheck.date));
    } else if (checks.length) {
      captionParts.push(countOf(checks.length, 'check') + ' (other method)');
    } else {
      captionParts.push('No grower checks yet');
    }
    if (series.length) {
      const probe = res.probe || {};
      if (probe.calibrated) {
        captionParts.push('Probe solid (' + probe.matchedCount + ' checks matched)');
      } else {
        captionParts.push('Probe faint (' + (probe.matchedCount || 0) + '/3 matched · no probe verdict)');
      }
    }
    return h('figure.wf-fertility-fig', svgEl, h('figcaption.wf-note', captionParts.join(' · ')));
  }
  function fertilityCheckSheet(planting, old = null) {
    const plan = App.state.plan;
    const b = book();
    const target = W.cropTargetFor(b, planting, plan);
    const today = local().slice(0, 10);
    const bed = (plan.beds || []).find(x => x.id === planting.bedId);
    const dateInput = h('input.field', { type: 'date', value: old && typeof old.date === 'string' ? old.date : today, 'aria-required': 'true', dataset: { hook: 'wf-check-date' } });
    const defaultMethod = old && typeof old.method === 'string' ? old.method : (target ? target.judgedBy : 'drain');
    const methodSelect = h('select.field', { 'aria-label': 'Check method', dataset: { hook: 'wf-check-method' } },
      W.FERTILITY_METHODS.map(m => h('option', { value: m, selected: m === defaultMethod }, W.FERTILITY_METHOD_LABELS[m])));
    methodSelect.value = defaultMethod;
    const ecInput = h('input.field', { type: 'number', step: 'any', min: 0, max: 20, value: old && old.ec != null ? String(old.ec) : '', 'aria-required': 'true', dataset: { hook: 'wf-check-ec' } });
    const baseBox = h('input', { type: 'checkbox', checked: Boolean(old && old.baseline), dataset: { hook: 'wf-check-baseline' } });
    const noteInput = h('input.field', { type: 'text', value: old && typeof old.note === 'string' ? old.note : '', dataset: { hook: 'wf-check-note' } });
    const subtitle = App.cropLabel(planting) + (bed ? ' · ' + gardenName(bed.gardenId) + ' · ' + bedShort(bed) : '');
    const title = (old ? 'Edit check · ' : 'Record check · ') + App.cropLabel(planting);
    sheet(title, [
      note(subtitle),
      target ? note('Target root zone: ' + num(target.rootMin, 1) + ' to ' + num(target.rootMax, 1) + ' mS/cm · Judged by ' + W.FERTILITY_METHOD_LABELS[target.judgedBy]) : note('No EC target set for this crop yet.'),
      line(h('label.wf-field', h('span', 'Date'), dateInput), h('label.wf-field', h('span', 'Check kind'), methodSelect)),
      h('label.wf-field', h('span', 'Root zone EC (mS/cm)'), ecInput),
      h('label.wf-choice', baseBox, 'Mark as pre-season baseline'),
      h('label.wf-field', h('span', 'Note (optional)'), noteInput)
    ], old ? 'Save check' : 'Save check', () => {
      const next = W.saveFertilityCheck(book(), {
        id: old && old.id ? old.id : 'fc-' + App.uid(),
        plantingId: planting.id,
        cropId: planting.cropId || '',
        bedId: planting.bedId || '',
        gardenId: bed ? bed.gardenId : '',
        date: dateInput.value,
        method: methodSelect.value,
        ec: ecInput.value,
        baseline: baseBox.checked,
        note: noteInput.value
      }, App.state.plan);
      return save(next, old ? 'Fertility check updated' : 'Fertility check recorded');
    });
  }
  function plantingChecksSheet(planting) {
    const b = book();
    const res = W.plantingFertility(b, planting, App.state.plan, { asOf: local().slice(0, 10) });
    const list = res.checks || [];
    const listRows = list.length ? list.map(c => {
      const badge = c.fromLab ? 'Lab test' : (c.baseline ? 'Baseline' : 'Hand check');
      const details = safeText(c.date) + ' · ' + (W.FERTILITY_METHOD_LABELS[c.method] || safeText(c.method)) + ' · ' + num(c.ec, 2) + ' mS/cm · ' + badge + (c.note ? ' · ' + safeText(c.note) : '');
      const actions = c.fromLab
        ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-open-soil-tests' }, onclick: () => { close(); fertilityView = 'Lab tests'; selectGarden(safeText(c.gardenId)); } }, 'Lab tests')
        : line(
          h('button.btn.small', { type: 'button', dataset: { hook: 'wf-edit-check', checkId: safeText(c.id) }, onclick: () => fertilityCheckSheet(planting, c) }, 'Edit'),
          h('button.btn.small', { type: 'button', dataset: { hook: 'wf-remove-check', checkId: safeText(c.id) }, onclick: () => {
            const ok = save(W.removeFertilityCheck(book(), c.id), 'Fertility check removed');
            if (ok) {
              plantingChecksSheet(planting);
            }
          } }, 'Remove')
        );
      return h('div.wf-line', h('span', details), actions);
    }) : [note('No checks recorded for this planting yet.')];
    sheet('Checks · ' + App.cropLabel(planting), [
      ...listRows,
      h('div.wf-line', button('Add check', () => fertilityCheckSheet(planting, null), 'wf-add-check-in-sheet', true))
    ], 'Done');
  }
  function cropTargetSheet(targetKey, prefillCropId = '', clearNone = false) {
    const plan = App.state.plan;
    const b = book();
    const map = W.cropTargetsMap(b);
    const old = targetKey ? map[targetKey] : null;
    const cropMap = new Map();
    for (const c of (root.LRFLibrary && root.LRFLibrary.crops) || []) {
      if (c && c.id) {
        cropMap.set(c.id, c.name || c.id);
      }
    }
    for (const c of plan.crops || []) {
      if (c && c.id) {
        cropMap.set(c.id, c.name || c.id);
      }
    }
    const cropOpts = [...cropMap.entries()].sort((a, c) => String(a[1]).localeCompare(String(c[1])));
    const initialCrop = prefillCropId || (old && typeof old.cropId === 'string' ? old.cropId : (!targetKey && cropOpts.length ? String(cropOpts[0][0]) : ''));
    const existingFor = cid => (!targetKey && cid ? map['crop:' + cid] || null : null);
    const seedTarget = old || existingFor(initialCrop);
    const cropSelect = !targetKey ? h('select.field', { 'aria-label': 'Crop', dataset: { hook: 'wf-target-crop' } },
      cropOpts.map(([cid, cname]) => h('option', { value: cid, selected: cid === initialCrop }, String(cname)))) : null;
    if (cropSelect && initialCrop) {
      cropSelect.value = initialCrop;
    }
    const initLabel = seedTarget && typeof seedTarget.label === 'string' ? seedTarget.label : (initialCrop ? String(cropMap.get(initialCrop) || initialCrop) : '');
    const labelInput = h('input.field', { type: 'text', value: initLabel, 'aria-required': 'true', dataset: { hook: 'wf-target-label' } });
    const initialJudged = seedTarget && typeof seedTarget.judgedBy === 'string' && W.FERTILITY_METHODS.includes(seedTarget.judgedBy) ? seedTarget.judgedBy : 'drain';
    const judgedSelect = h('select.field', { 'aria-label': 'Judged by', dataset: { hook: 'wf-target-judged-by' } },
      W.FERTILITY_METHODS.map(m => h('option', { value: m, selected: m === initialJudged }, W.FERTILITY_METHOD_LABELS[m])));
    judgedSelect.value = initialJudged;
    const feedMinInput = h('input.field', { type: 'number', step: 'any', min: 0, max: 20, value: seedTarget && seedTarget.feedMin != null ? String(seedTarget.feedMin) : '', dataset: { hook: 'wf-target-feed-min' } });
    const feedMaxInput = h('input.field', { type: 'number', step: 'any', min: 0, max: 20, value: seedTarget && seedTarget.feedMax != null ? String(seedTarget.feedMax) : '', dataset: { hook: 'wf-target-feed-max' } });
    const rootMinInput = h('input.field', { type: 'number', step: 'any', min: 0, max: 20, value: seedTarget && seedTarget.rootMin != null ? String(seedTarget.rootMin) : '', dataset: { hook: 'wf-target-root-min' } });
    const rootMaxInput = h('input.field', { type: 'number', step: 'any', min: 0, max: 20, value: seedTarget && seedTarget.rootMax != null ? String(seedTarget.rootMax) : '', dataset: { hook: 'wf-target-root-max' } });
    const noneBox = h('input', { type: 'checkbox', checked: Boolean(seedTarget && seedTarget.none && !clearNone), dataset: { hook: 'wf-target-none' } });
    const existNote = h('p.wf-note', { hidden: !existingFor(initialCrop), dataset: { hook: 'wf-target-exists' } }, 'This crop already has a custom target — its current figures are loaded below, and saving updates it.');
    if (cropSelect) {
      cropSelect.onchange = () => {
        const cid = cropSelect.value;
        const found = existingFor(cid);
        existNote.hidden = !found;
        if (found) {
          labelInput.value = safeText(found.label) || String(cropMap.get(cid) || cid);
          judgedSelect.value = W.FERTILITY_METHODS.includes(found.judgedBy) ? found.judgedBy : 'drain';
          feedMinInput.value = found.feedMin != null ? String(found.feedMin) : '';
          feedMaxInput.value = found.feedMax != null ? String(found.feedMax) : '';
          rootMinInput.value = found.rootMin != null ? String(found.rootMin) : '';
          rootMaxInput.value = found.rootMax != null ? String(found.rootMax) : '';
          noneBox.checked = Boolean(found.none && !clearNone);
        } else {
          const picked = cropMap.get(cid);
          if (picked) {
            labelInput.value = String(picked);
          }
          judgedSelect.value = 'drain';
          feedMinInput.value = '';
          feedMaxInput.value = '';
          rootMinInput.value = '';
          rootMaxInput.value = '';
          noneBox.checked = false;
        }
      };
    }
    const resetBtn = old && old.customized ? button(old.isDefault ? 'Restore default' : 'Remove custom target', () => {
      const ok = save(W.resetCropTarget(book(), old.id), 'Crop target restored');
      if (ok) {
        close();
      }
    }, 'wf-target-reset') : null;
    sheet(old ? 'Edit target · ' + safeText(old.label) : 'Add crop target', [
      note('Enter EC ranges in mS/cm. Leave feed blank for crops fed only by base soil or when feed range is not set.'),
      cropSelect ? h('label.wf-field', h('span', 'Crop'), cropSelect) : null,
      cropSelect ? existNote : null,
      h('label.wf-field', h('span', 'Target label'), labelInput),
      h('label.wf-field', h('span', 'Judged by'), judgedSelect),
      line(h('label.wf-field', h('span', 'Feed min (mS/cm, optional)'), feedMinInput), h('label.wf-field', h('span', 'Feed max (mS/cm, optional)'), feedMaxInput)),
      line(h('label.wf-field', h('span', 'Root zone min (mS/cm)'), rootMinInput), h('label.wf-field', h('span', 'Root zone max (mS/cm)'), rootMaxInput)),
      h('label.wf-choice', noneBox, 'Clear target (No target)'),
      resetBtn ? h('div.wf-line', resetBtn) : null
    ], 'Save target', () => {
      const chosenCrop = cropSelect ? cropSelect.value : (old && typeof old.cropId === 'string' ? old.cropId : '');
      if (!targetKey && !chosenCrop) {
        throw Error('Choose a crop for this target.');
      }
      const saveKey = targetKey || ('crop:' + chosenCrop);
      const base = old || existingFor(chosenCrop) || {};
      const next = W.saveCropTarget(book(), saveKey, {
        ...base,
        id: saveKey,
        label: labelInput.value,
        cropId: chosenCrop,
        judgedBy: judgedSelect.value,
        feedMin: feedMinInput.value,
        feedMax: feedMaxInput.value,
        rootMin: rootMinInput.value,
        rootMax: rootMaxInput.value,
        none: noneBox.checked
      });
      return save(next, 'Crop target saved');
    });
  }
  function plantingFertilityBoard(garden) {
    const plan = App.state.plan;
    const eng = App.state.engine;
    const b = book();
    const asOf = local().slice(0, 10);
    const bedsById = new Map((plan.beds || []).map(x => [x.id, x]));
    const gardensById = new Map((plan.gardens || []).map(x => [x.id, x]));
    const candidates = [];
    for (const p of plan.plantings || []) {
      if (!p || !p.bedId || p.failed || p.workflow?.outcome === 'failed') {
        continue;
      }
      const bed = bedsById.get(p.bedId);
      if (!visibleBed(bed)) {
        continue;
      }
      if (garden && bed.gardenId !== garden.id) {
        continue;
      }
      candidates.push({ p, bed, g: gardensById.get(bed.gardenId) });
    }
    const evaluated = [];
    let hiddenUntargeted = 0;
    for (const item of candidates) {
      const { p, bed, g } = item;
      const covered = Boolean(g && (g.type === 'greenhouse' || g.type === 'tunnel'));
      const container = bed.type === 'CT';
      const tower = eng.isTower(bed);
      const res = W.plantingFertility(b, p, plan, { asOf });
      const hasData = Boolean(res.target || res.checks.length > 0);
      if (garden) {
        evaluated.push({ p, bed, res });
        continue;
      }
      const focused = hasData || (covered && !tower && !container);
      if (focused || fertilityAll) {
        if (focused || covered || container) {
          evaluated.push({ p, bed, res });
        }
      } else if (covered || container) {
        hiddenUntargeted++;
      }
    }
    evaluated.sort((a, c) => {
      const ga = a.bed ? gardenName(a.bed.gardenId) : '';
      const gb = c.bed ? gardenName(c.bed.gardenId) : '';
      return ga.localeCompare(gb) || String(a.bed?.bed || '').localeCompare(String(c.bed?.bed || ''), undefined, { numeric: true }) || String(a.p.date || '').localeCompare(String(c.p.date || '')) || App.cropLabel(a.p).localeCompare(App.cropLabel(c.p));
    });
    const scopeToggle = !garden && (hiddenUntargeted > 0 || fertilityAll)
      ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-fertility-scope' }, onclick: () => { fertilityAll = !fertilityAll; render(); } }, fertilityAll ? 'Focused view' : 'Show all (+' + hiddenUntargeted + ')')
      : null;
    if (!evaluated.length) {
      return h('section.wf-board', { dataset: { hook: 'wf-planting-fertility' } },
        h('header.wf-board-head', h('h3', 'Planting fertility'), h('span', '0 plantings'), scopeToggle),
        note('No plantings found in this area. Choose a garden or add plantings on the Map.'));
    }
    const heads = garden
      ? ['Crop and bed', 'Target (mS/cm)', 'Trend and checks', 'Status', 'Checks']
      : ['Garden', 'Crop and bed', 'Target (mS/cm)', 'Trend and checks', 'Status', 'Checks'];
    const bodyRows = evaluated.map(({ p, bed, res }) => {
      const targetText = res.target
        ? num(res.target.rootMin, 1) + ' to ' + num(res.target.rootMax, 1) + ' · ' + (W.FERTILITY_METHOD_LABELS[res.target.judgedBy] || safeText(res.target.judgedBy))
        : 'No target';
      const source = D.sourceOf(b, bed);
      const feedLine = !source ? '' : source.dosatron ? source.dosatron.name + (source.dosatron.ec != null ? ' · ' + num(source.dosatron.ec, 2) + ' mS/cm' : '') : 'Plain water';
      const targetSub = res.target && res.target.feedMin != null && res.target.feedMax != null
        ? 'Feed ' + num(res.target.feedMin, 1) + ' to ' + num(res.target.feedMax, 1) + ' mS/cm'
        : '';
      const targetCell = h('td', h('div', targetText), targetSub ? h('small.wf-note', targetSub) : null, feedLine ? h('small.wf-note', feedLine) : null);
      const cropCell = h('th', { scope: 'row' },
        h('div', App.cropLabel(p)),
        h('small.wf-note', (bed ? bedShort(bed) : '') + (p.date ? ' · ' + UI.plainDays(p.date) : '')));
      const existingKey = !res.target ? W.cropTargetKey(b, p, plan) : '';
      const actionCell = h('td', h('div.wf-fertility-actions',
        h('button.btn.small', { type: 'button', dataset: { hook: 'wf-add-check', plantingId: p.id }, onclick: () => fertilityCheckSheet(p, null) }, 'Add check'),
        res.checks.length ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-list-checks', plantingId: p.id }, onclick: () => plantingChecksSheet(p) }, 'Checks (' + res.checks.length + ')') : null,
        !res.target ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-set-crop-target', plantingId: p.id, cropId: safeText(p.cropId) }, onclick: () => cropTargetSheet(existingKey, safeText(p.cropId), true) }, 'Set target') : null));
      const hasPlot = Boolean(res.target || res.checks.length || (res.probe && res.probe.series && res.probe.series.length));
      return h('tr', { dataset: { hook: 'wf-fertility-row', plantingId: p.id, cropId: safeText(p.cropId) } },
        garden ? null : h('td', bed ? gardenName(bed.gardenId) : '—'),
        cropCell,
        targetCell,
        h('td', hasPlot ? fertilityChart(res, p) : h('span.wf-note', '—')),
        h('td', fertilityStatusBadge(res.status, p.id)),
        actionCell);
    });
    const dueCount = evaluated.filter(x => x.res.status === 'Check due').length;
    const summaryText = countOf(evaluated.length, 'planting') + (dueCount ? ' · ' + countOf(dueCount, 'check') + ' due' : '');
    return h('section.wf-board', { dataset: { hook: 'wf-planting-fertility' } },
      h('header.wf-board-head', h('h3', 'Planting fertility'), h('div.wf-line', h('span', summaryText), scopeToggle)),
      h('div.wf-table-scroll', h('table.wf-grid-table',
        h('thead', h('tr', heads.map(label => h('th', { scope: 'col' }, label)))),
        h('tbody', bodyRows))));
  }
  function cropTargetsBoard() {
    const b = book();
    const list = W.cropTargetsList(b);
    const heads = ['Crop and method', 'Feed (mS/cm)', 'Root zone (mS/cm)', 'Judged by', 'Source', 'Edit'];
    const bodyRows = list.map(t => {
      const feedText = t.none ? '—' : (t.feedMin != null && t.feedMax != null ? num(t.feedMin, 1) + ' to ' + num(t.feedMax, 1) : 'none');
      const rootText = t.none || t.rootMin == null || t.rootMax == null ? 'No target' : num(t.rootMin, 1) + ' to ' + num(t.rootMax, 1);
      const judgeText = t.none ? '—' : (W.FERTILITY_METHOD_LABELS[t.judgedBy] || safeText(t.judgedBy));
      const editBtn = h('button.btn.small', { type: 'button', dataset: { hook: 'wf-edit-target', targetId: safeText(t.id) }, onclick: () => cropTargetSheet(t.id) }, 'Edit');
      const resetBtn = t.customized ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-reset-target', targetId: safeText(t.id) }, onclick: () => save(W.resetCropTarget(book(), t.id), 'Crop target restored') }, 'Reset') : null;
      return h('tr', { dataset: { hook: 'wf-target-row', targetId: safeText(t.id) } },
        h('th', { scope: 'row' }, safeText(t.label) || safeText(t.id)),
        h('td', feedText),
        h('td', rootText),
        h('td', judgeText),
        h('td', safeText(t.source) || (t.customized ? 'Custom' : '—')),
        h('td', h('div.wf-fertility-actions', editBtn, resetBtn)));
    });
    return h('section.wf-board', { dataset: { hook: 'wf-crop-targets' } },
      h('header.wf-board-head', h('h3', 'Crop fertility targets'), h('span', countOf(list.length, 'target') + ' · mS/cm')),
      h('div.wf-table-scroll', h('table.wf-grid-table',
        h('thead', h('tr', heads.map(label => h('th', { scope: 'col' }, label)))),
        h('tbody', bodyRows))),
      h('div.wf-line', button('Add crop target', () => cropTargetSheet('', ''), 'wf-add-crop-target')));
  }

  function waterSwitcher() {
    const records = ['Irrigation', 'Fertility'];
    return switcher('Water page', ['This week', 'Feed', 'Clocks', ...(records.includes(lens) ? records : [])], lens, x => {
      lens = x;
    });
  }
  /** The page's name, what its parts are, and the switch between them. */
  function pageTitle() {
    const help = UI.help('Water and feed. Records stay in this plan and its backups.', null, [
      ['This week', 'What needs a yes, and every zone’s minutes from now to Sunday. Irrigation and Fertility, the records, open from its foot.'],
      ['Feed', 'Dosatron cards, fills, ppm chart, what goes in the tanks and the recipe record.'],
      ['Fertility', 'What each garden was fed, field applications, targets and lab tests.'],
      ['Irrigation', 'Watering runs, zone flow rates and soil moisture by day, week or season.'],
      ['Clocks', 'Hunter irrigation clocks, stations, hard maximums and manual controls.'],
      ['Turning off', 'Turn off Water and feed on the farm’s page (press the farm’s name). Nothing recorded is deleted.']
    ], { label: 'What the Water page holds' });
    return h('div.wf-title', h('h2', 'Water'), help, waterSwitcher());
  }
  function backToTasks() {
    return document.body.classList.contains('phone')?h('button.btn.small',{type:'button',onclick:()=>App.setView('sow'),dataset:{hook:'wf-return-tasks'}},'Back to Tasks'):null;
  }
  function dosatronsPage() {
    const phone = document.body.classList.contains('phone');
    const today = root.LRFFeedView?.todayFull ? root.LRFFeedView.todayFull() : UI.dayLong(new Date());
    const head = phone
      ? h('div', h('div.wf-title', h('h2', 'Water'), h('span.fd-phone-date', today)), waterSwitcher())
      : h('div', pageTitle());
    return [h('header.wf-dashboard-head', head, phone ? backToTasks() : V.pages()),
      V.page(),
      phone ? null : line(button('Fertilizers', library, 'wf-products'), button('Fertilizer supplies', openSupplies, 'wf-open-supplies'))].filter(Boolean);
  }
  /** What This week shows beside the week itself: the clocks as last read, the leaks and their cards, and where its keys lead. */
  function weekContext() {
    const go = page => {
      lens = page;
      if (page === 'Irrigation' || page === 'Fertility') gardenId = '';
      render();
      document.getElementById('waterView').scrollTop = 0;
    };
    return { status: hw.status, alerts: waterAlerts(), waiting: !!root.LRFClimateView?.reading(), save, redraw: render, open: go,
      record: id => runForm(rows('zones').find(z => z.id === id)), leakCard, leakMap: waterMap, checkLeak,
      leakWords: item => ({ verdict: leakVerdict(item), place: leakPlace(item), act: leakAction(item) }) };
  }
  /** The farm's water for its card on Today, whose keys open This week from there. Null with Water off. */
  function forToday() {
    return !on() ? null : root.LRFWaterWeekView.forToday({ ...weekContext(), open: page => {
      lens = page;
      if (document.body.classList.contains('phone')) root.LRFSowView.openWater(); else App.setView('water');
      render();
    } });
  }
  function render() {
    show();
    if (!App.state.ready || App.state.view!=='water') {
      root.LRFWaterWeekView.leave();
      return;
    }
    const host=document.getElementById('wfWrap'), b=book(), all=gardens(), garden=all.find(g=>g.id===gardenId), week=document.getElementById('waterWeek');
    if(!garden) gardenId='';
    const arrived = week.hidden;
    week.hidden = lens !== 'This week';
    host.hidden = !week.hidden;
    if (lens === 'This week') {
      root.LRFClocksView?.leave();
      if (arrived || !week.firstChild) root.LRFClimateView?.lend({ open: () => App.state.view === 'water' && lens === 'This week' && on(), read: render });
      root.LRFWaterWeekView.render(week, weekContext());
      if (!hw.timer && !hw.busy) hwLoad();
      return;
    }
    root.LRFWaterWeekView.leave();
    week.replaceChildren();
    if (lens === 'Clocks' && root.LRFClocksView) {
      root.LRFClocksView.render(host, { head: pageTitle(), back: backToTasks() });
      return;
    }
    if (root.LRFClocksView) {
      root.LRFClocksView.leave();
    }
    if(lens==='Feed') {
      const held=V.focused(host);
      host.replaceChildren(...dosatronsPage());
      held();
      return;
    }
    const isWater=lens==='Irrigation', zones=rows('zones',gardenId);
    const groups=(isWater?runGroups(b):W.groups(b,'refill')).filter(r=>!gardenId||r.chosen.gardenId===gardenId);
    const records=isWater?groups.filter(g=>insidePeriod(g.chosen)):groups, total=isWater?W.runSummary(records):null;
    const configured=new Set(isWater?zones.map(row=>row.gardenId):all.filter(g=>App.state.plan.beds.some(x=>x.gardenId===g.id && D.sourceOf(b,x))).map(g=>g.id));
    if(isWater) for(const r of [...activeSoil(),...activeSoil('soilDays'),...E.activePlacements(b)]) configured.add(r.gardenId);
    for (const group of groups) configured.add(group.chosen.gardenId);
    if(!isWater) {
      for (const row of rows('targets')) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const row of LT.all(b)) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const row of W.fertilityChecks(b)) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const group of W.groups(b,'spread')) {
        configured.add(group.chosen.gardenId);
      }
    }
    const selected=garden?[garden]:all.filter(g=>configured.has(g.id));
    const filter=field('Garden',gardenId,null,[['','All gardens'],...opts(all)]);
    filter.control.onchange=()=>selectGarden(filter.get());
    const timeLens=isWater?switcher('Irrigation period',['Today','Last 7 days','Season'],period,x=>{period=x;}):
      switcher('Fertility view',['Now','Season','Lab tests'],fertilityView,x=>{fertilityView=x;});
    const title=h('header.wf-dashboard-head',h('div',pageTitle(),
      h('p.frame-figs',UI.dayLong(new Date())+' · '+lens+(isWater?' · Recorded irrigation':''))),timeLens);
    const tools = line(backToTasks(), filter.el, all.length ? button('Record watering', () => runForm(null, gardenId), 'wf-log-watering', true) : null, isWater
      ? [h('button.btn.small', { type: 'button', onclick: () => root.LRFWalkView.open(gardenId), dataset: { hook: 'wf-walk' } }, 'Walk'), nativeLink(), button('Tape, regulators and injectors', equipmentLists, 'wf-kit')]
      : [button('Fertilizers', library, 'wf-products'), button('Tape, regulators and injectors', equipmentLists, 'wf-kit'), button('Fertilizer supplies', openSupplies, 'wf-open-supplies')]);
    tools.classList.add('wf-tools');
    const content = [title, tools];
    if(!all.length) content.push(board('Growing areas',null,note('Add a garden on the Map to get started.'),button('Open Map',()=>{
      if(document.body.classList.contains('phone')) root.LRFSowView.leavePhone();
      App.setView('map');
    },'wf-open-map')));
    else if(isWater) {
      const alerts = waterAlerts();
      if(period==='Today') content.push(todayRuns(garden?[garden]:all,groups,zones));
      content.push(root.LRFMeterView?.todoCard?.(garden ? garden.id : ''));
      content.push(hwBoard(garden));
      const allRuns = W.runSummary(groups);
      const reviews = allRuns.reviews;
      if(reviews.length || !garden) content.push(board('Needs attention',reviews.length+' to review',reviews.length ?
        [...new Set(reviews.map(r=>r.chosen.gardenId))].map(id=>{
          const own=reviews.filter(r=>r.chosen.gardenId===id), g=all.find(item=>item.id===id);
          return h('div.wf-quiet-row',g?gardenLink(g):gardenName(id),note(own.length+' run records need review'),button('Review run evidence ('+own.length+')',()=>evidenceList(own),'wf-review'));
        }):note('No run evidence awaiting review.')));
      const span=period==='Season'?'Season · '+App.planYear():'Last 7 days';
      const summary=h('div.wf-stats',h('div',h('small','Water applied'),h('strong',volumeLine(total))),h('div',h('small','Recorded runs'),h('strong',runLine(total))));
      const untimedNote = allRuns.noTime ? h('p.wf-note', { dataset: { hook: 'wf-untimed-runs' } }, countOf(allRuns.noTime, 'watering') + ' with no time') : null;
      const summaryBoard=board(span,null,summary,untimedNote,period==='Last 7 days' && records.length?weekChart(records):null,
        period==='Today'?button('Season totals',()=>{period='Season';render();},'wf-season-totals'):null);
      if(period!=='Today') content.push(summaryBoard);
      if(period==='Season') content.push(adviceBoard(garden));
      if(garden) content.push(irrigationGarden(garden,zones,records,alerts.states));
      else {
        const quiet=selected.filter(g=>!reviews.some(r=>r.chosen.gardenId===g.id));
        const waiting=all.filter(g=>!configured.has(g.id));
        const samples=activeSoil().filter(r=>r.kind==='soilmoisture').sort((a,b)=>b.at.localeCompare(a.at));
        const tracked=quiet.filter(g=>records.some(r=>r.chosen.gardenId===g.id));
        const awaiting=quiet.filter(g=>!tracked.includes(g));
        if(tracked.length) content.push(board('Recorded','No reports to review',tracked.map(g=>{
          const own=records.filter(r=>r.chosen.gardenId===g.id), last=samples.find(r=>r.gardenId===g.id);
          const conflicting=last && samples.some(r=>r!==last && E.identity(r.gateway,r.channel,r)===E.identity(last.gateway,last.channel,last));
          const moisture=last?(conflicting?'Moisture reading disputed':soilLabel(last))+' · '+when(last.at):'No soil moisture reading';
          return h('div.wf-quiet-row',gardenLink(g),h('div',h('strong',volumeLine(W.runSummary(own))),note(moisture)),button('View irrigation',()=>selectGarden(g.id),'wf-select-garden'));
        })));
        if(awaiting.length||waiting.length) content.push(board('Your gardens',awaiting.length+' awaiting runs · '+waiting.length+' not set up',
          awaiting.map(g=>h('div.wf-quiet-row',gardenLink(g),note('No runs recorded in this period'),button('View irrigation',()=>selectGarden(g.id),'wf-select-garden'))),setupRows(waiting,true)));
      }
      if(period==='Today') content.push(summaryBoard);
    } else if(fertilityView==='Now') {
      if(garden) content.push(fertilityGarden(garden,records));
      else content.push(...fertilityOverview(all,configured));
      content.push(plantingFertilityBoard(garden), cropTargetsBoard());
    } else if(fertilityView==='Season') {
      content.push(...selected.map(seasonBoard));
      if(!garden) {
        const waiting=all.filter(g=>!configured.has(g.id));
        if(waiting.length) content.push(board('Gardens to set up',waiting.length,setupRows(waiting,false)));
      }
    } else if(garden) {
      content.push(labBaselinesBoard(garden), gardenTests(garden));
    } else {
      const allTests = LT.all(b);
      const activeIds = new Set(all.map(g => g.id));
      const farmWide = allTests.filter(t => !t.gardenId);
      const formerTests = allTests.filter(t => t.gardenId && !activeIds.has(t.gardenId));
      const withTests = all.filter(g => allTests.some(t => t.gardenId === g.id));
      const byGardenRows = withTests.map(g => {
        const ownCount = allTests.filter(t => t.gardenId === g.id).length;
        return h('div.wf-summary-row', gardenLink(g, countOf(ownCount, 'lab test')),
          h('button.btn.small', { type: 'button', dataset: { hook: 'wf-select-garden' }, onclick: () => selectGarden(g.id) }, 'View tests'));
      });
      const farmWideBlock = farmWide.length
        ? h('details.wf-section', { open: true }, h('summary', 'Whole-farm tests · ' + farmWide.length), labHistory('', farmWide))
        : null;
      const formerBlock = formerTests.length
        ? h('details.wf-section', { open: true }, h('summary', 'Former gardens · ' + formerTests.length), labHistory('', formerTests))
        : null;
      const hasAny = byGardenRows.length || farmWideBlock || formerBlock;
      content.push(
        labBaselinesBoard(null),
        board('Lab tests', countOf(allTests.length, 'test'),
          hasAny ? [byGardenRows, farmWideBlock, formerBlock] : note('No lab tests recorded yet. Add a soil, tissue, plant sap or water test to begin.'),
          h('div.wf-line', h('button.btn.small', { type: 'button', dataset: { hook: 'wf-lab' }, onclick: () => labTestSheet(null, '') }, 'Add lab test'))));
    }
    host.replaceChildren(...content.filter(Boolean));
    if(isWater && !hw.timer && !hw.busy) hwLoad();
  }
  function init() {
    App.on('view', () => {
      close();
      if (App.state.view !== 'water' && root.LRFClocksView) {
        root.LRFClocksView.leave();
      }
      if (!hwShown()) {
        clearTimeout(hw.timer);
        hw.timer = null;
      }
      render();
    });
    App.on('phone', render);
    App.on('plan', () => {
      const changed = hwResetIfChanged();
      render();
      if (changed && hwShown()) hwLoad(true);
      if (activeDialog?.open && refreshSheet) refreshSheet();
    });
    App.on('sync', () => {
      show();
      if (App.state.view === 'water' && lens === 'Clocks') {
        render();
      }
      if (hwResetIfChanged() && hwShown()) {
        render();
        hwLoad(true);
      }
    });
  }
  root.LRFWaterView={init,render,tasks,forToday,supplies,library,gardenCard,gardenSoil,openDosatrons,on,wordsNow,wordNow};
})(window);
