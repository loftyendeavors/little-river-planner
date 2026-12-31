/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The grower's Orders tab. Harvest entries use the normal planner save path. No planning request is an order. */
(function(root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';');
  const cash = n => '$'+(n/100).toFixed(2);
  const date = day => new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const line = (l,n) => Math.floor((l.cents*n+500)/1000);
  const holdOf = l => l.approved ?? l.requested;
  const total = o => o.state==='declined'?0:o.lines.reduce((sum,l) => sum+line(l,l.final ?? holdOf(l)),0);
  // An unsaved weighing is never inventory, a confirmed allocation or an invoice.
  function crateDraft(o,edits) {
    if (!edits || edits.length!==o.lines.length) return null;
    const amounts = o.lines.map((l,i)=>{
      const value = edits[i]?.value;
      const q = Number(value)*1000, n = Math.round(q);
      return value!=='' && Number.isSafeInteger(n) && n>=0 && n<=holdOf(l) &&
        Math.abs(q-n)<1e-6 && (['lb','oz'].includes(l.unit) || n%1000===0) && (!n || line(l,n)) ? n : null;
    });
    const amount = amounts.includes(null) ? null : amounts.reduce((v,n,i)=>v+line(o.lines[i],n),0);
    return {amounts,amount,checked:edits.filter((e,i)=>holdOf(o.lines[i]) && e.checked).length,
      changed:amounts.some((n,i)=>n!==holdOf(o.lines[i]))};
  }
  const splitStamp = g => JSON.stringify([g.week,g.row,g.unit,g.free,
    g.parts.map(p=>[p.key,p.index,p.amount]).sort((a,b)=>a[0].localeCompare(b[0]) || a[1]-b[1])]);
  const PLURAL = {head:'heads',bunch:'bunches',stem:'stems',tray:'trays',pint:'pints'};
  const unitName = (unit,n) => esc(n!==1000 && Object.hasOwn(PLURAL,unit) ? PLURAL[unit] : unit);
  const units = (l,n) => (n/1000)+' '+unitName(l.unit,n);
  const button = (key,text,extra='') => `<button type="button" data-go="${key}" ${extra}>${text}</button>`;
  const sku = h => h.cropId+'|'+h.unit+(h.thing?'|'+h.thing:'');
  // Match the stable secondary-unit IDs published by the chef sheet.
  function stockRow(eng,h) {
    if (h.thing) return h.cropId+'_'+h.thing;
    const crop = eng?.crop?.(h.cropId);
    const raw = crop && typeof eng.unitOf==='function' ? eng.unitOf(crop) : eng?.harvestFor?.(h.cropId)?.unit?.value;
    const base = String(raw || '').trim().toLowerCase();
    return base && h.unit!=='tray' && h.unit!==base ? h.cropId+'__'+h.unit : h.cropId;
  }
  /** Every picking that counts for sale: its stock row and unit, the week it counts in, its day, and its amount in thousandths. */
  function picksOf(app,F) {
    const eng = app.state.engine;
    const picks = [];
    const mapped = new Map();
    const rows = F.kept(eng,{use:'commercial'}).rows;
    for (const r of rows) {
      const code = stockRow(eng,r)+'|'+r.unit;
      mapped.set(code,mapped.has(code) && mapped.get(code)!==sku(r) ? null : sku(r));
    }
    for (const h of app.harvestEntries()) {
      const p = eng.planting(h.plantingId);
      // the word on the pick, else what its planting says now: LRFForecast.pickUse, read through the `F` handed in
      const word = h.use === 'personal' || h.use === 'commercial' ? h.use : null;
      if (!(word ? word === 'commercial' : p && !F.useOf(eng,p).personal) || !h.marketable) continue;
      const row = stockRow(eng,h), named = mapped.get(row+'|'+h.unit);
      // a pick marked for sale still counts once nothing of its crop is grown for sale any more (#771)
      if (named !== sku(h) && !(named === undefined && h.use === 'commercial')) continue;
      const d = new Date(h.date);
      d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      picks.push({row,sku:sku(h),unit:h.unit,week:d.toISOString().slice(0,10),date:h.date,amount:Math.floor(h.marketable*1000+1e-7),cropId:h.cropId,plantingId:h.plantingId});
    }
    return picks;
  }
  /** Every crop and unit sold: what the plan grows for sale, and what was picked for sale by another unit than the plan's. */
  function soldAs(app,F) {
    const eng = app.state.engine, seen = new Map(), kindOf = g => g==='produce' ? 'veg' : g;
    const rows = F.kept(eng,{use:'commercial'}).rows;
    // By the crop itself, because a flower picked for sale and no longer grown would else take the vegetables' account and tax.
    const kindBy = crop => kindOf(F.groupOf(crop,eng.unitOf(crop),app.state.plan?.lrfNext?.groups));
    const add = (key,cropId,thing,kind) => {
      const planner = eng.crop(cropId)?.name;
      if (planner && !seen.has(key)) seen.set(key,{sku:key,kind,planner,thing:thing ? eng.thingsOf?.(cropId)?.find(t=>t.id===thing)?.name || thing : ''});
    };
    for (const r of rows) add(sku(r),r.cropId,r.thing,kindOf(r.group));
    for (const h of picksOf(app,F)) if (eng.crop(h.cropId)) add(h.sku,h.cropId,h.sku.split('|')[2],kindBy(eng.crop(h.cropId)));
    return [...seen.values()];
  }
  function harvestOf(app,F) {
    const weekly = new Map();
    for (const {row,sku,unit,week,amount} of picksOf(app,F)) {
      const key = sku+'|'+week;
      if (!weekly.has(key)) weekly.set(key,{row,sku,unit,week,picked:0});
      weekly.get(key).picked += amount;
    }
    return [...weekly.values()];
  }
  const isWeight = unit => unit === 'lb' || unit === 'oz';
  function otherUseConstraints(s) {
    const weight = isWeight(s?.unit);
    const max = weight ? (s?.free ?? 0) / 1000 : Math.floor((s?.free ?? 0) / 1000);
    return {
      weight,
      min: weight ? '0.001' : '1',
      step: weight ? '0.001' : '1',
      max: String(Math.max(0, max)),
      inputmode: weight ? 'decimal' : 'numeric'
    };
  }
  function otherUseAmount(s, value) {
    if (!s || value === '' || value == null) return null;
    const raw = typeof value === 'number' ? value : Number(String(value).trim());
    const q = raw * 1000;
    const n = Math.round(q);
    if (!Number.isFinite(raw) || !Number.isSafeInteger(n) || n <= 0 || n > s.free || Math.abs(q - n) >= 1e-6) return null;
    if (!isWeight(s.unit) && n % 1000 !== 0) return null;
    return n;
  }
  function stockName(s, view, source) {
    if (!s) return '';
    const fromOrder = view?.orders?.flatMap(o => o.lines || [])
      .find(l => l.row === s.row && l.unit === s.unit && l.name)?.name;
    if (fromOrder) return fromOrder;
    const eng = source?.app?.state?.engine;
    const rows = eng && typeof source?.F?.kept === 'function'
      ? source.F.kept(eng, { use: 'commercial' })?.rows || []
      : [];
    const fromForecast = rows.find(r => (s.sku && sku(r) === s.sku) ||
      (r.unit === s.unit && stockRow(eng, r) === s.row))?.name;
    if (fromForecast) return fromForecast;
    if (eng && typeof eng.crop === 'function') {
      let cropId = '';
      let thingId = '';
      if (typeof s.sku === 'string' && s.sku.includes('|')) {
        const parts = s.sku.split('|');
        cropId = parts[0] || '';
        thingId = parts[2] || '';
      } else if (typeof s.row === 'string') {
        const suffix = s.unit ? '__' + s.unit : '';
        const base = suffix && s.row.endsWith(suffix) ? s.row.slice(0, -suffix.length) : s.row;
        if (eng.crop(base)) {
          cropId = base;
        } else {
          for (let i = base.lastIndexOf('_'); i > 0; i = base.lastIndexOf('_', i - 1)) {
            const candidate = base.slice(0, i);
            if (eng.crop(candidate)) {
              cropId = candidate;
              thingId = base.slice(i + 1);
              break;
            }
          }
        }
      }
      const crop = cropId ? eng.crop(cropId) : null;
      if (crop?.name) {
        const baseName = String(crop.name).replace(/^micro\s*[·-]?\s*/i, '').trim() || String(crop.name);
        if (!thingId) return baseName;
        const thing = typeof eng.thingsOf === 'function'
          ? (eng.thingsOf(cropId) || []).find(t => t && t.id === thingId)
          : null;
        return baseName + ' · ' + (thing?.name || thingId.replace(/_/g, ' '));
      }
    }
    const raw = String(s.row || '');
    const suffix = s.unit ? '__' + s.unit : '';
    const base = suffix && raw.endsWith(suffix) ? raw.slice(0, -suffix.length) : raw;
    return base.replace(/_/g, ' ');
  }

  // A pending request is a picking target only. Count free stock once per crop and week.
  function pickTotals(view, source) {
    const groups = new Map();
    for (const o of view.orders) {
      if (o.state !== 'pending') continue;
      for (const l of o.lines) {
        const key = JSON.stringify([o.week,l.row,l.unit]);
        if (!groups.has(key)) {
          const s = view.stock.find(x => x.week===o.week && x.row===l.row && x.unit===l.unit);
          groups.set(key,{week:o.week,row:l.row,name:l.name,unit:l.unit,free:s?.free ?? 0,held:s?.held ?? 0,requested:0,parts:[]});
        }
        const g = groups.get(key);
        g.requested += l.requested;
        g.parts.push({day:o.day,key:o.key,index:o.lines.indexOf(l),name:o.name,variety:l.variety,amount:l.requested});
      }
    }
    // Committed demand has already drawn its available share from free
    // stock. Add just the unpicked balance, outside pending split proposals.
    for (const s of view.stock.filter(s=>s.needed>0)) {
      const key = JSON.stringify([s.week,s.row,s.unit]);
      const orders = view.orders.filter(o=>o.state==='reserved' && o.planned && o.week===s.week &&
        s.byDay[o.day]?.stock<s.byDay[o.day]?.demand &&
        o.lines.some(l=>l.row===s.row && l.unit===s.unit && holdOf(l)));
      const crop = orders[0]?.lines.find(l=>l.row===s.row && l.unit===s.unit);
      if (!groups.has(key)) groups.set(key,{...s,name:crop?.name||stockName(s,view,source),requested:0,parts:[]});
      Object.assign(groups.get(key),{needed:s.needed,approvedOrders:orders});
    }
    // A corrected pick can expose a shortfall even with no open requests.
    for (const s of uncovered(view, source)) {
      const key = JSON.stringify([s.week,s.row,s.unit]);
      if (!groups.has(key)) groups.set(key,{...s,requested:0,parts:[]});
    }
    return [...groups.values()].map(g => ({...g,need:(g.needed||0)+Math.max(0,g.requested-g.free),
      parts:g.parts.sort((a,b)=>a.day.localeCompare(b.day))})).sort((a,b) =>
      (a.parts[0]?.day || a.week).localeCompare(b.parts[0]?.day || b.week) || a.name.localeCompare(b.name));
  }
  function localDay(at = Date.now()) {
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(at);
  }

  // Allocate whole selling increments by largest remainder. The grower must still confirm.
  function shareAvailable(parts,free,unit,exact=false) {
    const byWeight = ['oz','lb'].includes(unit);
    // Prefer quarter pounds when every share can be packed that way.
    const quarters = !exact && unit==='lb' && free%250===0 && parts.every(p=>p.amount%250===0);
    const step = quarters ? 250 : byWeight ? 1 : 1000;
    const units = parts.map(p => p.amount/step);
    const sum = units.reduce((a,b)=>a+b,0);
    if (!sum) return units;
    const have = Math.min(sum,Math.max(0,Math.floor(free/step)));
    const shares = units.map((n,i)=>({i,n:Math.floor(have*n/sum),extra:(have*n)%sum}));
    let left = have-shares.reduce((a,b)=>a+b.n,0);
    const ranked = [...shares].sort((a,b)=>b.extra-a.extra || a.i-b.i);
    for (const share of ranked) {
      if (left<=0) break;
      if (share.n<units[share.i]) { share.n++; left--; }
    }
    if (quarters && have && shares.some(x=>!x.n && parts[x.i].amount)) {
      return shareAvailable(parts,free,unit,true);
    }
    return shares.map(x=>x.n*step);
  }
  function splitBalance(group,amounts) {
    const step = ['lb','oz'].includes(group.unit) ? 1 : 1000;
    if (amounts.length!==group.parts.length || amounts.some((n,i)=>
      !Number.isSafeInteger(n) || n<0 || n%step || n>group.parts[i].amount)) return null;
    return group.free-amounts.reduce((n,x)=>n+x,0);
  }

  function deliveryDays(view) {
    const days = new Map();
    for (const o of view.orders) {
      if (o.state==='declined') continue;
      if (!days.has(o.day)) days.set(o.day,{day:o.day,orders:[],pending:0,reserved:0,ready:0,sent:0,cents:0,issues:0});
      const d = days.get(o.day);
      d.orders.push(o);
      if (o.state==='final') {
        if (o.dispatchedAt) d.sent++;
        else d.ready++;
        if (o.invoice?.state==='check') d.issues++;
      } else if (o.state==='reserved') d.reserved++;
      else d.pending++;
      d.cents += total(o);
    }
    return [...days.values()].sort((a,b)=>a.day.localeCompare(b.day));
  }
  function uncovered(view, source) {
    return view.stock.filter(s=>s.free<0).map(s=>{
      const orders = view.orders.filter(o=>o.week===s.week && o.lines.some(l=>
        l.row===s.row && l.unit===s.unit && (o.state==='reserved' && holdOf(l)>0 ||
          o.state==='final' && (l.final>0 || l.loss>0))));
      return {...s,name:stockName(s,view,source),orders};
    });
  }

  /** The product a row of the book stands for, as a harvest names it: { cropId, unit, thing }, or null where no one crop of the plan gives it. */
  function productOf(app,F,s) {
    const eng = app.state.engine, rows = F.kept(eng,{use:'commercial'}).rows.filter(r=>r.unit===s.unit && stockRow(eng,r)===s.row);
    return rows.length===1 ? {cropId:rows[0].cropId,unit:rows[0].unit,thing:rows[0].thing || ''} : null;
  }
  function visible(app) {
    const service = app.linkService?.();
    return !!service?.key && new URL(service.base).pathname === '/' && !!app.sync()?.chefOrigin?.();
  }
  function enabled(app) {
    return root.self === root.top && app.feature('restaurants') && visible(app) && app.sync()?.ordersEnabled?.() === true;
  }
  // The tab another page asked for, until the orders are on the page to show it.
  let nextTab = '';
  /** tab: 'stock' for Inventory, 'bills' for Invoices; Orders itself without it. */
  function open(app,tab) {
    if (!enabled(app)) return;
    nextTab = tab || '';
    if (document.body.classList.contains('phone')) root.LRFSowView.openPage('orders');
    else app.setView('orders');
  }
  // What the order service last said waits (workSummary in worker/orders/book.mjs), for the bar's word Harvest.
  let work = null;
  /** Is there something to pack for today, or a packed crate not sent yet? */
  const today = () => !!work && (work.ready>0 || !!work.nextPack && work.nextPack<=localDay());
  // One persistent panel per connected farm. Going to another page keeps unfinished weights here.
  function init(app,F) {
    const tab = document.querySelector('[data-view-btn="orders"]');
    const panel = document.getElementById('ordersView');
    let source;
    // The planner's own head stands over the orders, which are drawn again without it.
    const top = document.createElement('div');
    top.className = 'np np-orders-top';
    function head() {
      const P = root.LRFParts, on = source?.where?.() || {tab:'orders'}, names = on.names, stock = on.tab==='stock', bills = on.tab==='bills';
      const record = () => P.key(P.onPhone() ? '' : 'Harvest',()=>source.record(),{icon:'plus',look:'white',label:'Record harvest'});
      const days = () => on.ready ? P.key('Delivery days',()=>source.days(),{look:'white',hook:'orders-days'}) : null;
      if (P.onPhone()) {
        const o = on.order;
        return top.replaceChildren(...(names ? [P.phoneHead('Invoice Names',{back:()=>source.show('bills')})] : o ? [P.phoneHead(root.LRFUI.own(o.name),{note:o.word,back:()=>source.back()})] :
          stock ? [P.phoneHead('Inventory',{back:()=>source.show('orders'),keys:record()})] :
          bills ? [P.phoneHead('Invoices',{note:on.toSend,back:()=>source.show('orders')})] :
          [P.phoneHead('Orders',{keys:source?.show ? [P.key('Inventory',()=>source.show('stock'),{look:'white',hook:'orders-inventory'}),P.key('Invoices',()=>source.show('bills'),{look:'white',hook:'orders-invoices'})] : null})]).filter(Boolean));
      }
      root.LRFDrawer.draw();
      if (names) return top.replaceChildren(root.LRFUI.h('header.np-head.np-cn-head',P.key('',()=>source.show('bills'),{icon:'left',look:'white',label:'Back to Invoices'}),root.LRFUI.h('h1','Invoice Names'),names.key()));
      top.replaceChildren(P.head(new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}),{
        keys:bills ? [on.toSend ? root.LRFUI.h('span.np-or-tosend',on.toSend) : null,on.books ? P.key('QuickBooks',()=>source.show('qb'),{look:'white'}) : null] : [stock ? record() : days()]}));
    }
    app.on('phone',head);
    // Inventory and Invoices are two sides of Orders, and stand around it among the pages of Harvest: what is picked is stored, ordered and billed.
    root.LRFDrawer.own('harvest',({tabs,view})=>{
      const at = tabs.findIndex(([id])=>id==='orders'), on = source?.where?.() || {tab:'orders'};
      if (at<0) return null;
      const aged = on.aged && view==='orders' && on.tab!=='stock' ? ['Inventory ',root.LRFUI.h('b.np-or-aged',on.aged+' getting old')] : 'Inventory';
      return {tabs:[...tabs.slice(0,at),['stock',aged],...tabs.slice(at),['bills','Invoices']],view:view==='orders' ? on.tab : view,
        open:id=>!['stock','bills','orders'].includes(id) ? root.LRFSowView.openPage(id) : app.state.view==='orders' && source?.show ? source.show(id) : root.LRFOrders.open(app,id)};
    });
    let checking = false;
    let lastRead = 0;
    function counters(told) {
      work = told || null;
      const count = (told?.pending || 0)+(told?.bills || 0);
      if (count) tab.dataset.pending = String(count);
      else delete tab.dataset.pending;
      tab.setAttribute('aria-label',count ? 'Orders, '+count+' to review' : 'Orders');
    }
    async function readCounts() {
      if (checking || !enabled(app) || !app.sync().chefBase() || document.hidden ||
          Date.now()-lastRead<30000) return;
      const base = app.linkService().base;
      const start = lastRead = Date.now();
      checking = true;
      try {
        const told = await orderCall({app,F,base},{action:'summary'});
        if (start===lastRead && enabled(app)) {
          counters(told);
          if (source && app.state.view==='orders') source.notice?.(told);
        }
      } catch {
        if (start===lastRead) counters();
      } finally {
        checking = false;
      }
    }
    function sync() {
      const allowed = enabled(app);
      tab.hidden = !allowed;
      if (!allowed || source && source.base!==app.linkService().base) {
        source = null;
        lastRead = 0;
        counters();
        panel.replaceChildren();
      }
      if (!allowed && app.state.view==='orders') {
        app.setView('sow');
        return;
      }
      if (!allowed || app.state.view!=='orders') return;
      head();
      if (!source) {
        const current = source = {app,F,base:app.linkService().base,drawHead:head,start:nextTab};
        nextTab = '';
        const host = document.createElement('div');
        panel.append(top,host);
        mount(host,async input=>{
          const response = await orderCall(current,input);
          if (source===current) {
            lastRead = Date.now();
            counters(response.summary);
          }
          return response;
        },current);
        head();   // on the tab it opened on
      }
    }
    app.on('view',()=>{
      const returning = source && app.state.view==='orders';
      sync();
      if (nextTab && source?.show && app.state.view==='orders') {
        source.show(nextTab);
        nextTab = '';
      }
      if (returning && source) source.resume?.();
    });
    app.on('sync',()=>{
      sync();
      readCounts();
      source?.synced?.();
    });
    app.on('plan',()=>{
      sync();
      source?.photos?.();
    });
    root.addEventListener('focus',readCounts);
    // Only a count read. Never re-render an open window, a split or a packing form.
    root.setInterval(readCounts,60000);
    sync();
  }
  async function orderCall(source,input) {
    const {app,F,base} = source;
    const summary = input.action==='summary';
    // A change made a moment ago goes up now, not when the sync's own wait runs out.
    if (input.action==='list' && enabled(app) && !app.sync().chefBase?.()) await app.sync().run?.('change');
    const stamp = app.sync()?.chefBase?.();
    if (!stamp || !enabled(app) || app.linkService().base !== base) throw Error('Finish Cloud sync, then refresh orders.');
    if (!summary && input.action!=='list' && source.reviewed!==stamp) {
      throw Error('Harvest or plan changed. Refresh and review quantities again.');
    }
    const response = await fetch(base.replace(/\/$/,'')+'/orders',{method:'POST',cache:'no-store',redirect:'error',credentials:'omit',
      headers:{authorization:'Bearer '+app.linkService().key,'x-lrf-base':stamp,'content-type':'application/json'},
      signal:AbortSignal.timeout(20000),body:JSON.stringify({input,harvest:summary ? [] : harvestOf(app,F)})});
    const result = await response.json().catch(()=>null);
    if (!response.ok || !(summary ? Number.isSafeInteger(result?.pending) : result?.orders) || app.sync()?.chefBase?.() !== stamp || app.linkService()?.base !== base) {
      throw Error(result?.error || 'Refresh to confirm this order.');
    }
    source.reviewed = stamp;
    if (!summary) kept = {base,stamp,view:result};
    return result;
  }
  // The book as it was last read, for the page a harvest is recorded on (js/harvestpage.js): it opens on it at once and reads it again.
  let kept = null;
  const lastBook = app => enabled(app) && kept?.base===app.linkService().base ? kept.view : null;
  /** Is there a plan in the cloud the book has not been read for yet? */
  const bookIsOld = app => enabled(app) && !!app.sync().chefBase?.() && (kept?.base!==app.linkService().base || kept.stamp!==app.sync().chefBase());
  const readBook = (app,F) => orderCall({app,F,base:app.linkService().base},{action:'list'});
  const SVG = {
    cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    box:'<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 5h18v4H3zM10 13h4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    back:'<path d="M14 6l-6 6 6 6"/>',
    off:'<path d="M7 7l10 10M17 7L7 17"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/>',
    pin:'<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    right:'<path d="M9 6l6 6-6 6"/>',
    down:'<path d="M6 9l6 6 6-6"/>',
    to:'<path d="M3 12h17M15 7l5 5-5 5"/>',
    truck:'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    refresh:'<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[k]}</svg>`;
  const press = unit => unit==='lb' ? 0.25 : 1;
  const mondayOf = day => {
    const d = new Date(day);
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    return d.toISOString().slice(0,10);
  };
  // What each line of an order can draw on: free stock and the order's own hold, counted once across repeated crops.
  function onHand(view,o,wants) {
    const left = new Map();
    return o.lines.map((l,i)=>{
      const key = JSON.stringify([l.row,l.unit]);
      if (!left.has(key)) {
        const s = view.stock.find(x=>x.week===o.week && x.row===l.row && x.unit===l.unit);
        const own = o.state!=='reserved' ? 0 :
          o.lines.reduce((n,x)=>n+(x.row===l.row && x.unit===l.unit ? holdOf(x) : 0),0);
        left.set(key,Math.max(0,(s?.free ?? 0)+(o.planned ? Math.min(own,s?.byDay?.[o.day]?.stock ?? 0) : own)));
      }
      const have = left.get(key);
      left.set(key,Math.max(0,have-(wants[i] || 0)));
      return have;
    });
  }
  // One delivery day: each approved crop in total, by kitchen, and what is still to pick for that day.
  function harvestSheet(view,day) {
    const orders = view.orders.filter(o=>o.day===day && ['reserved','final'].includes(o.state))
      .sort((a,b)=>a.name.localeCompare(b.name));
    const rows = new Map();
    orders.forEach((o,k)=>{
      for (const l of o.lines) {
        const n = l.final ?? holdOf(l);
        if (!n) continue;
        const key = JSON.stringify([l.row,l.unit]);
        if (!rows.has(key)) rows.set(key,{week:o.week,row:l.row,unit:l.unit,name:l.name,variant:l.variant,total:0,cells:orders.map(()=>({amount:0,names:[]}))});
        const r = rows.get(key);
        r.total += n;
        r.cells[k].amount += n;
        if (l.variety) r.cells[k].names.push(l.variety);
      }
    });
    for (const r of rows.values()) {
      const pool = view.stock.find(s=>s.week===r.week && s.row===r.row && s.unit===r.unit)?.byDay?.[day];
      r.need = pool ? Math.max(0,pool.demand-pool.stock) : 0;
    }
    return {orders,rows:[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name))};
  }

  /**
   * A day's approved crops as the farm's own products, for the page a harvest is recorded on: a Map of the forecast's key to { name, unit, total,
   * need, kitchens: [{ name, amount, note }] }, in the unit each is sold by. A picking made since the book was read counts at once.
   */
  function wanted(view,day,{app,F}) {
    const {orders,rows} = harvestSheet(view,day), eng = app.state.engine, key = new Map(), mine = harvestOf(app,F), out = new Map();
    for (const r of F.kept(eng,{year:+day.slice(0,4)}).rows) key.set(stockRow(eng,r)+'|'+r.unit,r.key);
    for (const r of rows) {
      const same = x => x.week===r.week && x.row===r.row && x.unit===r.unit, told = view.stock.find(same)?.picked ?? 0;
      const since = (mine.find(same)?.picked ?? 0)-told, need = Math.min(r.total,Math.max(0,r.need-since));
      out.set(key.get(r.row+'|'+r.unit) || r.row+'|'+r.unit,{name:r.name,unit:r.unit,total:r.total/1000,need:need/1000,
        kitchens:r.cells.map((c,i)=>({name:orders[i].name,amount:c.amount/1000,note:[...new Set(c.names)].join(', ')})).filter(c=>c.amount)});
    }
    return out;
  }

  function mount(host,call,source) {
    host.classList.add('np-orders');
    let data, selected, busy = false, error = '', confirmed = '', confirm = '', timer;
    // tab: 'orders', 'stock', 'bills', 'names' beside Invoices, or 'share' while a short harvest is shared out, which no key of the row above leads to
    let tab = source?.start || 'orders', query = '', finding = false, earlier = false, shareWeek = '';
    // Where one column fits, the list and the open order take turns.
    let modal = null, stale = false, opened = false;   // stale: a harvest was recorded here, and the book has not been read since
    const check = {open:'',line:'',typed:{},error:null,people:null};
    const $ = s => host.querySelector(s);
    const top = () => host.closest('.view-orders')?.scrollTo(0,0);
    const active = () => data?.orders.find(o => o.key === selected);

    // Private drafts, resumed on this device. The service always verifies the
    // current book revision, chef offer and harvest on save.
    const denials = ['Short harvest','Below quality standards','Unavailable'];
    const reviews = new Map();
    const reviewKey = o => 'lrf-review:'+o.key;
    const signature = o => JSON.stringify([o.buyer,o.day,o.lines.map(l=>[l.row,l.variant,l.unit,l.requested,l.cents])]);
    const sound = (l,value) => {
      const n = Number(value)*1000;
      return n>0 && n<=l.requested && Math.abs(n-Math.round(n))<1e-6 && (isWeight(l.unit) || Math.round(n)%1000===0) && line(l,Math.round(n))>0;
    };
    function decisionsFor(o) {
      const key = reviewKey(o), stamp = signature(o);
      let draft = reviews.get(key);
      if (!draft && source) {
        try { draft = JSON.parse(localStorage.getItem(key)); } catch {}
      }
      if (draft?.stamp!==stamp || !Array.isArray(draft.rows) || draft.rows.length!==o.lines.length ||
          !draft.rows.every((r,i)=>r && typeof r.value==='string' && sound(o.lines[i],r.value) &&
            (r.choice===null || r.choice==='approve' || denials.includes(r.choice)))) {
        draft = {stamp,rows:o.lines.map(l=>({choice:null,value:String(l.requested/1000)}))};
      }
      reviews.set(key,draft);
      return draft.rows;
    }
    function saveReview(o) {
      if (!source) return;
      const key = reviewKey(o);
      const {stamp,rows} = reviews.get(key);
      try { localStorage.setItem(key,JSON.stringify({stamp,rows:rows.map(({choice,value})=>({choice,value}))})); } catch {}
    }
    function dropReviews() {
      for (const o of data.orders) if (o.state!=='pending') {
        reviews.delete(reviewKey(o));
        if (source) try { localStorage.removeItem(reviewKey(o)); } catch {}
      }
    }
    const denied = r => denials.includes(r.choice);
    const offered = r => denied(r) ? 0 : Math.round(Number(r.value)*1000);

    // Unfinished packing, kept while this panel is open.
    // They belong to one approval: an order taken back and approved again, here or on another device, starts afresh.
    const packEdits = new Map();
    const approval = o => JSON.stringify(o.lines.map(holdOf));
    function editsFor(o) {
      if (packEdits.get(o.key)?.approval!==approval(o)) {
        packEdits.set(o.key,Object.assign(o.lines.map(l=>({value:String(holdOf(l)/1000),checked:false})),{approval:approval(o)}));
      }
      return packEdits.get(o.key);
    }
    // A tick stands only while the harvest still covers its line.
    function settleTicks() {
      for (const [key,edits] of packEdits) {
        const o = data.orders.find(x=>x.key===key);
        if (o?.state!=='reserved' || edits.approval!==approval(o)) { packEdits.delete(key); continue; }
        const amounts = crateDraft(o,edits)?.amounts;
        if (!amounts) { packEdits.delete(key); continue; }
        onHand(data,o,amounts).forEach((have,i)=>{ if (amounts[i]===null || amounts[i]>have) edits[i].checked = false; });
      }
    }

    // ---- the parts ----
    const pic = (l,size,label=l.name) => `<span class="fo-pic" style="--pic:${size}px" data-photo="${size}" data-row="${esc(l.row)}" data-variant="${esc(l.variant || '')}" data-label="${esc(label)}" aria-hidden="true"></span>`;
    function cropOf(row) {
      const base = row.split('__')[0], eng = source?.app?.state?.engine;
      if (!eng?.crop || eng.crop(base)) return base;
      for (let i=base.lastIndexOf('_'); i>0; i=base.lastIndexOf('_',i-1)) if (eng.crop(base.slice(0,i))) return base.slice(0,i);
      return base;
    }
    // A key of the page. look: 'go' for the one that moves the order on, 'white', 'quiet', or none for a tinted one on a card.
    const nkey = (k,text,look='',extra='') => button(k,text,`class="np-key" ${look?`data-look="${look}"`:''} ${extra}`);
    const each = l => `${cash(l.cents)} ${isWeight(l.unit) || !/^[aeiou]/.test(l.unit) ? 'a' : 'an'} ${esc(l.unit)}`;
    // One line for a crop in every order: photo, name with its price or what matters now under it, amount, money, one control.
    const row = (l,{under='',price=true,amount='',money='',act='',off=false}) => `<div class="np-or-ln" ${off?'data-off':''}>${pic(l,48)}<div class="np-or-nm"><b>${esc(l.name)}</b><small>${l.variety?`<span>${esc(l.variety)}</span>`:''}${price?`<span>${each(l)}</span>`:''}${under}</small></div>
      <div class="np-or-q">${amount}</div><div class="np-or-am">${money}</div>${act}</div>`;
    const plain = (l,n,more='') => `<b>${n/1000}</b><small>${unitName(l.unit,n)}</small>${more}`;
    const box = (l,attrs,label,value,max,on=true) => `<label class="np-or-box" ${on?'data-on':''} style="--np-chars:${Math.max(1,String(value).length)}"><input ${attrs} type="number" inputmode="${isWeight(l.unit)?'decimal':'numeric'}" min="0" ${max===null?'':`max="${max/1000}"`} step="${isWeight(l.unit)?'0.001':'1'}" aria-label="${label} ${esc(l.name)}, ${esc(l.unit)}" value="${esc(value)}"><small>${unitName(l.unit,2000)}</small></label>`;
    // What is in hand for a line and what is left to pick, said once.
    const supply = (l,have,n,late) => have>=n ? '<span class="good">on hand</span>' :
      `<span ${late?'class="late"':''}>${have?units(l,have)+' on hand, ':''}pick ${units(l,n-have)}</span>`;
    const status = o => o.state==='pending' ? 'To review' : o.state==='reserved' ? changing===o.key ? 'Changing' : 'Approved, not packed' :
      o.state==='declined' ? 'Declined' : o.dispatchedAt ? 'Out for delivery' : 'Packed, not sent';
    const long = day => part(day,{weekday:'long',month:'long',day:'numeric'});
    const clock = (t,half) => { const [h,m] = t.split(':').map(Number); return (h%12 || 12)+(m?':'+String(m).padStart(2,'0'):'')+(half?h<12?' am':' pm':''); };
    const hours = t => t ? clock(t.from,(t.from<'12:00')!==(t.to<'12:00'))+' to '+clock(t.to,true) : '';
    const when = (day,time) => long(day)+(time?', '+hours(time):'');
    const head = (o,side) => `<header>${nkey('list',icon('back'),'quiet','data-bare="true" aria-label="All orders"')}<div><h2 data-own>${esc(o.name)}</h2>
        <p>${status(o)} · #${esc(o.key.slice(0,4).toUpperCase())}</p></div>${side || `<span class="np-or-when">${when(o.day,o.time)}</span>`}</header>
        ${o.note?`<p class="np-or-note">“${esc(o.note)}”</p>`:''}`;
    const sum = (words,figure,was='') => `<div class="np-or-sum"><b>${words}</b><span>${was}<b>${figure}</b></span></div>`;
    // The card beside an order: what moves it on.
    const own = name => `<span data-own>${esc(name)}</span>`;
    const side = (title,body,kitchen='') => `<aside class="np-or-card np-or-side" aria-label="${title}${kitchen && ' '+esc(kitchen)}"><h3>${title}${kitchen && ' '+own(kitchen)}</h3>${body}</aside>`;
    const undoShown = o => confirmed && undoKey===o.key;
    const takeBack = o => data.reopen && ['reserved','declined'].includes(o.state) && !undoShown(o) ? nkey('reopen','Back to review','quiet',`aria-label="Put ${esc(o.name)} back in review"`) : '';

    // ---- Orders ----
    const finished = o => o.day<localDay() && (o.state==='declined' || !!o.dispatchedAt);
    function listed() {
      const rank = {pending:0,reserved:1,final:2,declined:3};
      const q = query.trim().toLowerCase();
      return data.orders.filter(o=>(!q || (o.name+' '+o.lines.map(l=>l.name).join(' ')).toLowerCase().includes(q)))
        .sort((a,b)=>a.day.localeCompare(b.day) || rank[a.state]-rank[b.state] || a.name.localeCompare(b.name));
    }
    // A crop of an approved order that was picked, and not enough of it, a day before it goes out or later.
    function shortOf(o) {
      if (o.state!=='reserved' || !o.planned || Date.parse(o.day)-Date.parse(localDay())>86400000) return '';
      for (const l of o.lines) {
        const s = holdOf(l) && data.stock.find(x=>x.week===o.week && x.row===l.row && x.unit===l.unit), d = s?.byDay?.[o.day];
        if (s?.picked && d?.stock<d?.demand) return `${esc(l.name)} ${units(l,Math.min(holdOf(l),d.demand-d.stock))} short`;
      }
      return '';
    }
    function tag(o) {
      const short = shortOf(o);
      if (changing===o.key) return ['Changing',''];
      if (short) return [short,'late'];
      if (o.state==='pending') return ['To review',''];
      if (o.state==='reserved') return ['To pack',''];
      if (o.state==='declined') return ['Declined',''];
      if (o.invoice?.state==='check') return ['Check invoice','late'];
      return [o.dispatchedAt?'Sent':'Packed',''];
    }
    const part = (day,o) => new Date(day+'T12:00:00').toLocaleDateString('en-US',o);
    const crop = l => `<span title="${esc(l.name)}, ${units(l,l.final ?? (holdOf(l) || l.requested))}">${pic(l,28)}</span>`;
    function orderList() {
      const all = listed();
      const past = query || earlier ? [] : all.filter(finished);
      const rows = all.filter(o=>!past.includes(o));
      const days = [...new Set(rows.map(o=>o.day))];
      return `<div class="np-or-list">
        ${finding?`<input type="search" class="np-or-find" data-find placeholder="Kitchen or crop" aria-label="Search orders" value="${esc(query)}">`:''}
        ${days.map((d,k)=>{
          const own = rows.filter(o=>o.day===d);
          return `<section class="np-or-card np-or-day"><header><b>${long(d)}</b><small>${own.length} ${own.length===1?'order':'orders'}</small>${k?'':nkey('find',icon('search'),'quiet',`data-bare="true" aria-label="Search orders" aria-expanded="${finding}"`)}</header>
          ${own.map(o=>{
            const [word,tone] = tag(o);
            return `<button type="button" class="np-or-order" data-go="choose" data-key="${esc(o.key)}" aria-pressed="${o.key===selected}">
              <b>${esc(o.name)}</b><b>${cash(changing===o.key ? changeOf(o).sum ?? total(o) : total(o))}</b>
              <small ${tone?`class="${tone}"`:''}>${word}</small><span class="np-or-pics">${o.lines.map(crop).join('')}</span></button>`;
          }).join('')}</section>`;
        }).join('') || `<p class="np-or-card np-or-none">No orders match. ${nkey('find','Clear search')}</p>`}
        ${past.length?nkey('earlier','Show '+past.length+' earlier','white'):''}</div>`;
    }
    // Every line starts as the kitchen asked. The grower changes an amount, or takes a crop off; the rest is approved as it stands.
    function review(o) {
      const rows = decisionsFor(o), wants = rows.map(offered);
      const have = onHand(data,o,wants);
      const bad = rows.some(r=>r.bad), none = rows.every(denied);
      const money = o.lines.reduce((n,l,i)=>n+line(l,wants[i]),0);
      const unpicked = [...new Set(o.lines.filter((l,i)=>wants[i]>have[i]).map(l=>l.name))].join(', '), short = !!unpicked;
      const share = !reviewingSplit && shortGroups(o.week).some(g=>g.parts.some(p=>p.key===o.key) && (g.parts.length>1 || g.parts.some(p=>drafts.has(draftKey(p)))));
      return `<section class="np-or-card np-or-det" data-panel>${head(o)}
        ${reviewingSplit?'<p class="np-or-note">These amounts are this kitchen’s share of a short harvest.</p>':''}
        <div class="np-or-lines" data-rows="review">${o.lines.map((l,i)=>{
          const r = rows[i], off = denied(r), n = wants[i];
          return row(l,{off,price:!off,
            under:off?`<select data-why="${i}" aria-label="What the chef will see for ${esc(l.name)}">${denials.map(d=>`<option ${d===r.choice?'selected':''}>${d}</option>`).join('')}</select>`:`<span data-live="av${i}">${r.bad?'':supply(l,have[i],n)}</span>`,
            amount:off?`<s>${units(l,l.requested)}</s>`:`<small data-live="of${i}">${r.bad?`<span class="late">up to ${l.requested/1000}</span>`:n!==l.requested?'of '+l.requested/1000:''}</small>${box(l,`data-offer="${i}"`,'Approve',r.value,l.requested)}`,
            money:`<span data-live="am${i}">${off || r.bad?'—':cash(line(l,n))}</span>`,
            act:button('no',icon(off?'refresh':'off'),`class="np-or-act" data-i="${i}" aria-pressed="${off}" aria-label="${off?'Put back':'Deny'} ${esc(l.name)}" title="${off?'Put back':'Deny'}"`)});
        }).join('')}</div>${sum('Total',`<span data-live="sum" id="orTotal">${cash(money)}</span>`)}</section>
        ${side('Answer',`<div data-live="foot">${share?`<p>There is not enough picked for every kitchen.</p>${nkey('sharing','Share the short harvest')}`:''}
          ${reviewingSplit && short?`<p class="late">A shared order is held from what is picked. Harvest ${esc(unpicked)} first, or deny it.</p>`:''}
          ${nkey(none?'refuse':'reserve',none?'Decline the order':'Approve, '+cash(money),'go',bad || (reviewingSplit && short)?'disabled':'')}
          ${nkey('deny-all',none?'Put all back':'Deny all')}</div>`,o.name)}`;
    }
    // Typing an amount changes the figures round it, never the box itself.
    function freshen(html) {
      const next = root.document.createElement('template');
      next.innerHTML = html;
      for (const node of next.content.querySelectorAll('[data-live]')) $(`[data-live="${node.dataset.live}"]`)?.replaceWith(node);
      return next.content;
    }
    const updateReview = o => freshen(review(o));
    const fitBox = t => t.closest('.np-or-box')?.style.setProperty('--np-chars',String(Math.max(1,t.value.length)));
    function packing(o) {
      const edits = editsFor(o), live = o.lines.filter(holdOf).length;
      const day = data.change ? nkey('change-day',when(o.day,o.time)+icon('down'),'edge','aria-label="Change the day or time"') : '';
      return `<section class="np-or-card np-or-det" data-panel>${head(o,day)}
        <div class="np-or-lines" data-rows="pack">${o.lines.map((l,i)=>holdOf(l) ? row(l,{
            under:`<span data-hand="${i}"></span>`,
            amount:`<small data-of="${i}"></small>`+box(l,`data-pack="${i}"`,'Packed',edits[i].value,holdOf(l)),
            money:`<span id="orValue${i}"></span>`,
            act:button('tick','',`class="np-or-act np-or-tick" data-checked="${i}" data-i="${i}"`)}) :
          row(l,{off:true,price:false,under:l.reservationReason==='Taken off'?'Taken off':'Denied'+(l.reservationReason?', '+esc(l.reservationReason.toLowerCase()):''),amount:`<s>${units(l,l.requested)}</s>`,money:'—',act:'<span></span>'})).join('')}</div>
        ${sum('Total','<span id="orTotal"></span>')}
        ${data.change || takeBack(o)?`<footer>${data.change?nkey('change','Change the order'):'<span></span>'}${takeBack(o)}</footer>`:''}</section>
        ${side('Pack',`<div><p class="late" id="orHint" role="status"></p>
          ${data.mode==='off' && live?`<p>Finish packing opens when QuickBooks is connected.</p>${data.quickbooks?nkey('qb','Connect QuickBooks'):''}`:''}
          ${nkey('pack','<span id="orCount"></span>','go')}${nkey('all','Tick all')}
          ${data.reopen?'':nkey('decline','Decline','quiet')}</div>`,o.name)}`;
    }
    // ---- an approved order, changed before it is packed ----
    // The grower's draft for one order at a time. It belongs to the order as it stood: a change made elsewhere starts it afresh.
    let changing = '', popped = '', undoChange = null, undoCancel = null;
    const changes = new Map();
    const same = (a,b) => (a?.from || '')+(a?.to || '')===(b?.from || '')+(b?.to || '');
    function draftOf(o) {
      const stamp = JSON.stringify([o.day,o.time || null,o.lines.map(l=>[l.row,l.variant,holdOf(l)])]);
      if (changes.get(o.key)?.stamp!==stamp) {
        changes.set(o.key,{stamp,values:o.lines.map(l=>String(holdOf(l)/1000)),add:[],day:o.day,time:o.time || null,words:null,wording:false,telling:false,offers:null});
      }
      return changes.get(o.key);
    }
    // The kitchen is told what is saved: words typed for another amount, day or crop are written again.
    const rewrite = d => Object.assign(d,{words:null,wording:false});
    /** What the draft comes to: every line with what it was and what it will be (null where the amount can't be), the new total, and whether anything changed. */
    function changeOf(o) {
      const d = draftOf(o);
      const read = (l,value) => {
        const q = Number(value)*1000, n = Math.round(q);
        return value!=='' && Number.isSafeInteger(n) && n>=0 && Math.abs(q-n)<1e-6 && (isWeight(l.unit) || n%1000===0) && (!n || line(l,n)>0) ? n : null;
      };
      const lines = [...o.lines.map((l,i)=>({l,was:holdOf(l),value:d.values[i]})),...d.add.map(l=>({l,was:0,value:l.value,added:true}))].map(x=>({...x,n:read(x.l,x.value)}));
      const bad = lines.some(x=>x.n===null), moved = d.day!==o.day || !same(d.time,o.time);
      return {d,lines,bad,moved,changed:moved || lines.some(x=>x.n!==x.was),empty:!bad && !lines.some(x=>x.n),sum:bad?null:lines.reduce((n,x)=>n+line(x.l,x.n),0)};
    }
    // What a smaller amount gives back, and what a larger one asks for. A picked crop is free to sell; one not picked leaves the harvest sheet.
    function freed(o,x,have) {
      if (x.n===null) return `<span class="late">${isWeight(x.l.unit)?'Enter an amount':'Enter a whole number'}</span>`;
      if (x.n===x.was) return '';
      if (x.n>x.was) return have>=x.n ? '<span class="good">on hand</span>' : `<span class="amber">${units(x.l,x.n-Math.min(x.n,Math.max(have,x.was)))} more to pick</span>`;
      const less = x.was-x.n, unpicked = Math.min(less,Math.max(0,x.was-have)), picked = less-unpicked;
      return `<span class="good">${[picked && units(x.l,picked)+' free to sell',unpicked && units(x.l,unpicked)+' off the harvest sheet'].filter(Boolean).join(', ')}</span>`;
    }
    /** The words for the kitchen, from what changed. */
    function wordsFor(o,c) {
      const {d} = c, list = a => a.length<2 ? a.join('') : a.slice(0,-1).join(', ')+' and '+a.at(-1);
      const twice = x => c.lines.filter(y=>y.l.name===x.l.name).length>1 && x.l.variety ? x.l.variety+' ' : '';
      const say = x => { const name = twice(x)+x.l.name.toLowerCase(); return x.n ? `${x.n/1000} ${x.l.unit===''?'':(x.n!==1000 && PLURAL[x.l.unit]) || x.l.unit} of ${name}` : `no ${name}`; };
      const other = c.lines.filter(x=>x.n!==x.was), rest = c.lines.some(x=>x.n && x.n===x.was);
      const weekday = part(d.day,{weekday:'long'});
      return ['Got it.',c.moved?`Your order now comes ${when(d.day,d.time)}.`:'',
        other.length?`${c.moved?'It':weekday} is now ${list(other.map(say))}.`:'',rest?`${other.length?'The rest':'Everything else'} stays as it was.`:'',
        c.sum!==total(o)?`New total ${cash(c.sum)}.`:''].filter(Boolean).join(' ');
    }
    function dayPop(o,d) {
      const from = Date.parse(localDay()), days = Array.from({length:14},(_,i)=>new Date(from+i*86400000).toISOString().slice(0,10));
      const times = [...(data.delivery?.times || [])];
      if (o.time && !times.some(t=>same(t,o.time))) times.unshift(o.time);
      const round = data.delivery?.days;
      return `<div class="np-or-pop np-or-days" role="group" aria-label="Day and time">${days.map(x=>button('to-day',`<small>${part(x,{weekday:'short'})}</small><b>${part(x,{day:'numeric'})}</b>`,
        `data-day="${x}" aria-pressed="${x===d.day}" aria-label="${long(x)}" ${round && !round.includes(new Date(x).getUTCDay() || 7)?'data-off':''}`)).join('')}
        ${times.length?`<div>${times.map((t,i)=>button('to-time',hours(t),`data-i="${i}" aria-pressed="${same(t,d.time)}"`)).join('')}</div>`:''}</div>`;
    }
    // Every crop this kitchen is offered that week and does not have yet, a variety on its own line.
    const addable = (o,d) => (d.offers || []).flatMap(c=>[{...c,variant:'',variety:''},...c.varieties.map(v=>({...c,...v,name:c.name,variant:v.id,variety:v.name}))])
      .filter(c=>![...o.lines,...d.add].some(l=>l.row===c.row && l.unit===c.unit && l.variant===c.variant));
    function cropPop(o,d) {
      const all = addable(o,d);
      return `<div class="np-or-pop np-or-crops" role="group" aria-label="Add a crop">${all.map((c,i)=>button('add-line',`${pic(c,40)}<span><b>${esc(c.name)}</b><small>${c.variety?esc(c.variety)+', ':''}${each(c)}</small></span>`,`data-i="${i}"`)).join('') ||
        '<p>This kitchen is offered nothing more that week.</p>'}</div>`;
    }
    function amend(o) {
      const c = changeOf(o), {d} = c, week = mondayOf(d.day), here = week===o.week;
      const wants = c.lines.map(x=>x.was), have = onHand(data,{...o,lines:c.lines.map(x=>x.l.approved===undefined && x.added ? {...x.l,approved:0,requested:0} : x.l)},wants);
      const arrow = (was,more='') => `<s>${was}</s>${icon('to')}${more}`;
      const words = d.words ?? (c.changed && !c.bad && !c.empty ? wordsFor(o,c) : '');
      const save = c.changed && !c.bad && !c.empty, leave = c.changed ? 'Leave it as it was' : 'Back to packing';
      const tell = confirm==='cancel' ? side('Cancel this order?',`<div><p>${esc(o.name)} gets nothing on ${long(o.day)}, and what is picked is free to sell.</p>
          ${nkey('cancel-yes','Cancel the order','go')}${nkey('back','Keep it')}</div>`) :
        side('Tell',`<div data-live="tell">${c.empty?'<p>Nothing is left on this order. Cancel the whole order to take everything off.</p>':
          !c.changed?'<p>Change an amount, the day, or add a crop.</p>':d.wording?`<textarea data-words rows="5" aria-label="The message">${esc(words)}</textarea>`:
          words?`<p class="np-or-words">${esc(words)}</p>${button('words','Change the words','class="np-or-link"')}`:''}
          ${nkey('save-text','Save and text them','go',save?'':'disabled')}${nkey('save-told','Save, I told them','',save?'':'disabled')}
          ${nkey('untell','Back to the change','quiet')}${nkey('unchange-draft',leave,'quiet')}</div>`,o.name);
      return `<section class="np-or-card np-or-det" data-panel>${head(o,`<div class="np-or-menu">${nkey('pop-day',when(d.day,d.time)+icon('down'),'edge',`aria-haspopup="true" aria-expanded="${popped==='day'}" ${c.moved?'data-on':''}`)}${popped==='day'?dayPop(o,d):''}</div>`)}
        <div class="np-or-lines" data-rows="change">${c.lines.map((x,i)=>{
          const on = x.n!==x.was, under = here || x.n===null ? freed(o,x,have[i]) : '';
          return row(x.l,{off:x.n===0,price:false,under:`<span data-live="un${i}">${under || each(x.l)}</span>`,
            amount:`<span data-live="was${i}">${on && !x.added?arrow(x.was/1000):''}</span>${box(x.l,`data-amend="${i}"`,'New amount of',x.value,null,on)}`,
            money:`<span data-live="am${i}">${x.n===null?'—':cash(line(x.l,x.n))}</span>`});
        }).join('')}</div>
        ${sum('Total',`<span data-live="sum" id="orTotal">${c.sum===null?'—':cash(c.sum)}</span>`,`<span data-live="wasSum">${c.sum!==null && c.sum!==total(o)?arrow(cash(total(o))):''}</span>`)}
        <footer><div class="np-or-menu">${nkey('pop-crop',icon('plus')+'Add a crop','',`aria-haspopup="true" aria-expanded="${popped==='crop'}"`)}${popped==='crop'?cropPop(o,d):''}</div>
          ${nkey('cancel','Cancel the whole order','quiet')}</footer>
        <div class="np-or-next" data-live="next">${nkey('tell','Next: tell them','go',save?'':'disabled')}${nkey('unchange-draft',leave,'quiet')}</div></section>${tell}`;
    }
    function updateChange(o) {
      const next = freshen(amend(o));
      for (const node of next.querySelectorAll('[data-amend]')) {
        const at = $(`[data-amend="${node.dataset.amend}"]`);
        at.setAttribute('aria-invalid',String(changeOf(o).lines[+node.dataset.amend].n===null));
        at.closest('.np-or-box').toggleAttribute('data-on',node.closest('.np-or-box').hasAttribute('data-on'));
        at.closest('.np-or-ln').toggleAttribute('data-off',node.closest('.np-or-ln').hasAttribute('data-off'));
      }
      const mine = $('.np-or-order[aria-pressed="true"] > b:nth-of-type(2)'), sum = changeOf(o).sum;
      if (mine && sum!==null) mine.textContent = cash(sum);
    }
    function startChange(o,pop='') {
      changing = o.key;
      popped = pop;
      confirm = confirmed = '';
      paint();
    }
    function stopChange() {
      changes.delete(changing);
      changing = popped = confirm = '';
    }
    /** Saves the draft. text: the grower's own messages open on the words, for them to send. */
    async function saveChange(o,text) {
      const c = changeOf(o), {d} = c, words = d.words ?? wordsFor(o,c), was = structuredClone(o);
      const amounts = c.lines.filter(x=>!x.added).map(x=>x.n), added = c.lines.filter(x=>x.added && x.n);
      const send = {key:o.key,buyer:o.buyer,year:o.season}, item = (l,amount) => ({row:l.row,variant:l.variant,unit:l.unit,amount,cents:l.cents});
      const link = text ? `<a class="np-key" data-look="white" data-sms href="sms:?&body=${encodeURIComponent(words)}">Open the text</a>` : '';
      let saved = false;
      await run({action:'change',...send,amounts,day:d.day,time:d.time,add:added.map(x=>item(x.l,x.n))},()=>{
        // Undo is the same change the other way: a crop added now goes to nothing, and one that left the order is added again.
        const stays = was.lines.filter((l,i)=>amounts[i] || !l.added), gone = was.lines.filter((l,i)=>!amounts[i] && l.added);
        undoChange = {action:'change',...send,amounts:[...stays.map(holdOf),...added.map(()=>0)],day:was.day,time:was.time || null,add:gone.map(l=>item(l,holdOf(l)))};
        saved = true;
        stopChange();
        return `${esc(o.name)}’s order is changed`;
      },nkey('undo-change','Undo','white')+link);
      if (saved && text) $('[data-sms]')?.click();
    }
    /**
     * The steps that put a canceled order back as it was approved: taken back into review, approved again, and changed to what it
     * held. Approval can only give what was asked, so whatever the grower had raised, added, moved or taken off comes with the change.
     */
    function restoring(was) {
      const at = {key:was.key,buyer:was.buyer,year:was.season}, asked = was.lines.filter(l=>!l.added), added = was.lines.filter(l=>l.added && holdOf(l));
      const denial = l => !holdOf(l) && denials.includes(l.reservationReason) ? l.reservationReason : null;
      const every = asked.every(denial), given = l => denial(l) && !every ? 0 : Math.min(l.requested,holdOf(l) || l.requested);
      return [{action:'reopen',...at},{action:'reserve',...at,decisions:asked.map(l=>given(l) ? 'approve' : denial(l)),amounts:asked.map(given)},
        {action:'change',...at,amounts:asked.map(holdOf),day:was.day,time:was.time || null,
          add:added.map(l=>({row:l.row,variant:l.variant,unit:l.unit,amount:holdOf(l),cents:l.cents}))}];
    }
    const newLine = (c,amount) => ({row:c.row,unit:c.unit,variant:c.variant,variety:c.variety,name:c.name,cents:c.cents,requested:0,value:String(amount/1000)});
    /** Reads what a kitchen is offered in the week of its order. Whether it could be read. */
    async function loadOffers(o) {
      const d = draftOf(o), week = mondayOf(d.day);
      if (d.offersFor===week) return true;
      busy = true;
      host.inert = true;
      error = '';
      try {
        data = await call({action:'offers',key:o.key,buyer:o.buyer,year:o.season,day:d.day});
        Object.assign(d,{offers:data.offers,offersFor:week});
        return true;
      } catch (e) {
        error = e.message || 'Refresh to see what this kitchen is offered.';
        return false;
      } finally {
        busy = false;
        host.inert = false;
      }
    }
    async function openCrops(o) {
      const known = draftOf(o).offersFor===mondayOf(draftOf(o).day);
      if (await loadOffers(o)) popped = 'crop';
      paint();
      if (!known) $('.np-or-crops button')?.focus({preventScroll:true});
    }
    // Typing changes these figures in place, so a press on Finish packing is never lost to a redraw.
    function updatePack() {
      const o = active();
      if (tab!=='orders' || o?.state!=='reserved' || changing===o.key || !$('[data-pack]')) return;
      const edits = editsFor(o), draft = crateDraft(o,edits), amounts = draft.amounts;
      const have = onHand(data,o,amounts);
      let done = 0, live = 0, can = 0, short = false, hint = '';
      o.lines.forEach((l,i)=>{
        if (!holdOf(l)) return;
        live++;
        const n = amounts[i], bad = n!==null && n>have[i], tick = $(`[data-checked="${i}"]`);
        if (n===null) hint = `Enter ${isWeight(l.unit)?'an amount':'a whole number'} up to ${units(l,holdOf(l))}.`;
        if (bad) short = true;
        if (bad || n===null) edits[i].checked = false;
        if (edits[i].checked) done++;
        else if (!bad && n!==null) can++;
        $(`[data-pack="${i}"]`).setAttribute('aria-invalid',String(n===null));
        const hand = $(`[data-hand="${i}"]`);
        hand.innerHTML = n===null ? '' : supply(l,have[i],n,true);
        $(`[data-of="${i}"]`).textContent = n===null || n!==l.requested ? 'of '+(n===null || n!==holdOf(l) ? holdOf(l) : l.requested)/1000 : '';
        $(`#orValue${i}`).textContent = n===null ? '—' : cash(line(l,n));
        tick.dataset.go = bad ? 'harvest' : 'tick';
        tick.dataset.need = bad ? String(n-have[i]) : '';
        tick.dataset.row = l.row;
        tick.dataset.unit = l.unit;
        tick.dataset.week = o.week;
        tick.innerHTML = icon(bad?'plus':'check');
        tick.title = bad ? 'Record harvest' : 'Packed';
        tick.classList.toggle('late',bad);
        tick.setAttribute('aria-pressed',String(edits[i].checked));
        tick.setAttribute('aria-label',(bad?'Record harvest of ':'Packed ')+l.name);
        tick.disabled = n===null;
      });
      const open = done===live && !short && draft.amount && data.mode!=='off';
      $('#orCount').textContent = open ? 'Finish packing, '+cash(draft.amount) : done+' of '+live+' packed';
      $('[data-go="pack"]').style.setProperty('--done',(live?done/live*100:0)+'%');
      $('[data-go="all"]').disabled = !can;
      $('#orHint').innerHTML = hint;
      $('#orTotal').textContent = draft.amount===null ? '—' : cash(draft.amount);
      $('[data-go="pack"]').disabled = !open;
    }
    const billing = buyer => data.billing?.[buyer] || {business:'',emails:[],address:[],place:null,checked:''};
    const line1 = (i,text) => `<span class="ig-line">${icon(i)}<span>${text}</span></span>`;
    // One line for the bill: its number, its PDF, and one press that mails it to every address shown.
    function invoiceRow(o) {
      const j = o.invoice, m = j?.mail, b = billing(o.buyer), to = b.emails;
      const made = j?.state==='created', practice = data.mode==='sandbox';
      const word = !j ? '' : !made ? j.state==='check' ? esc(j.reason || 'Check this invoice in QuickBooks.') : 'Being made in QuickBooks' :
        m?.state==='sent' ? '<span class="good">Emailed</span>' : m ? `<span class="late">${esc(m.reason)}</span>` : practice ? 'Practice company: nothing is sent' : 'Not sent yet';
      const asks = confirm==='bill' && b.checked;
      return `<p>${j?.number?'Invoice '+esc(j.number)+'<br>':'Invoice<br>'}${word}</p>
        ${asks?`<div class="fo"><div class="ig-to"><b>Send this invoice to</b>${line1('mail',to.map(esc).join('<br>'))}
          ${line1('pin',[b.business,...b.address].map(esc).join('<br>'))}</div></div>${nkey('bill-yes','Send','go')}${b.want?'<p>The kitchen asked to change this.</p>':''}${nkey('bc-show',b.want?'See what it asks':'Change where it goes')}${nkey('back','Not yet','quiet')}`:''}
        ${m?.state==='sent'?`<div class="fo"><div class="ig-to">${line1('mail',m.to.split(', ').map(esc).join('<br>'))}</div></div>`:''}
        ${j?.state==='check' && !j.id && data.mode!=='off'?nkey('retry','Retry same invoice'):''}
        ${j?.id && data.quickbooks?nkey('pdf','View PDF','','aria-label="View the invoice PDF"'):''}
        ${made && data.quickbooks && !practice && m?.state!=='sent' && !asks?b.checked?nkey('bill','Send the invoice'+(m?' again':'')):nkey('bc-show','Check email and address'):''}`;
    }
    function ready(o) {
      const off = o.state==='declined';
      const next = !off && data.orders.filter(x=>x.state==='reserved').sort((a,b)=>Number(b.day===o.day)-Number(a.day===o.day) || a.day.localeCompare(b.day))[0];
      const heldUp = !off && uncovered(data,source).some(s=>s.orders.includes(o));
      const leave = o.dispatchedAt ? '' :
        heldUp ? nkey('stock','Check uncovered stock') :
        confirm==='dispatch' ? `<p>Has it left the farm? The chef will see “On the way”.</p>${nkey('dispatch-yes','Yes, on the way','go')}${nkey('back','Not yet')}` :
        confirm==='bill' ? '' : nkey('dispatch',icon('truck')+'Start delivery','go');
      return `<section class="np-or-card np-or-det" data-panel>${head(o)}
        <div class="np-or-lines">${o.lines.map(l=>{
          const n = off ? 0 : l.final, why = off ? l.declineReason || 'Declined' : n ? '' : l.reservationReason || 'Not sent';
          return row(l,{off:!n,price:!why,under:esc(why),amount:n?plain(l,n,n<l.requested?`<small class="late">of ${l.requested/1000}</small>`:''):`<s>${units(l,l.requested)}</s>`,money:cash(line(l,n))});
        }).join('')}</div>${sum(off?'No charge':'Final total',`<span id="orTotal">${cash(total(o))}</span>`)}</section>
        ${off?takeBack(o) && side('Declined',`<div><p>${esc(o.name)} was told this order can’t be filled.</p>${takeBack(o)}</div>`):
          side(o.dispatchedAt?'Out for delivery':'Send '+esc(o.name),`<div>${confirm==='dispatch'?'':invoiceRow(o)}${leave}
            ${next && !confirm?nkey('choose','Next: '+own(next.name),'',`data-key="${esc(next.key)}" aria-label="Pack ${esc(next.name)} next"`):''}</div>`)}`;
    }
    function ordersTab() {
      const o = active();
      if (!data.orders.length) return '<section class="np-or-card np-or-none"><p>No orders yet. A kitchen’s order arrives here when its chef sends one.</p></section>';
      return `<div class="np-or-three" ${opened?'data-opened':''} ${o && changing===o.key?`data-changing ${changeOf(o).d.telling || confirm==='cancel'?'data-telling':''}`:''}>${orderList()}${!o?'':o.state==='pending'?review(o):o.state!=='reserved'?ready(o):changing===o.key?amend(o):packing(o)}</div>`;
    }

    // ---- a short harvest, shared out ----
    // A suggestion never writes an order. The reviewed order is checked against fresh stock on reserve.
    const drafts = new Map(), splitBases = new Map();
    const draftKey = p => JSON.stringify([p.key,p.index]);
    let splits = [], reviewingSplit = false, groupWeek = '';
    const shortGroups = week => pickTotals(data,source).filter(g=>g.week===week && g.free>0 && g.requested>g.free);
    function reconcileSplits(own) {
      if (!data || !drafts.size) return '';
      const keep = new Set(), over = [];
      let reset = false;
      for (const g of pickTotals(data,source)) {
        const basis = splitStamp(g);
        // Approving one kitchen leaves the others' shares as they were set. One that no longer fits is kept and said.
        const set = g.parts.map(p=>drafts.get(draftKey(p)));
        if (own && set.some(n=>n!==undefined)) {
          const left = splitBalance(g,set.map(n=>n??0)), fits = left!==null && left>=0;
          if (fits || g.free>0) for (const p of g.parts) splitBases.set(draftKey(p),basis);
          if (!fits && set.some(n=>n>0)) over.push(g.free>0 ?
            `The shares set for ${g.name} are more than what is left. Open one of them, press Share the short harvest, and reduce them or press Share in proportion.` :
            `Nothing is left of ${g.name} to share, so the other kitchens’ shares were cleared.`);
        }
        for (const p of g.parts) {
          const key = draftKey(p);
          if (splitBases.get(key)===basis) keep.add(key);
          else if (drafts.has(key)) reset = true;
        }
      }
      for (const key of drafts.keys()) if (!keep.has(key)) {
        drafts.delete(key);
        splitBases.delete(key);
      }
      if (reset) error = [error,'Harvest or requests changed. Review the updated split before reserving.'].filter(Boolean).join(' ');
      return over.join(' ');
    }
    const weekOrders = week => data.orders.filter(o=>o.week===week && o.state==='pending');
    const stock = (o,l) => data.stock.find(s=>s.week===o.week && s.row===l.row && s.unit===l.unit);
    const allocation = o => o.lines.map((l,index)=>denied(decisionsFor(o)[index]) ? 0 :
      drafts.get(draftKey({key:o.key,index})) ?? (stock(o,l)?.free>=l.requested ? l.requested : 0));
    function weeklyReview() {
      const pending = weekOrders(groupWeek);
      const partial = pending.find(o=>decisionsFor(o).some((r,i)=>denied(r) || offered(r)!==o.lines[i].requested));
      if (partial) return `<section class="fo-card fo-det"><h3>Finish this review first</h3>
        <p>Confirm the changes for ${esc(partial.name)} before splitting the other orders.</p>
        <div class="fo-foot">${button('cancel-group','Back','class="big"')}${button('choose','Review '+esc(partial.name),`class="big main grow" data-key="${esc(partial.key)}"`)}</div></section>`;
      const complete = pending.every(o=>allocation(o).some(n=>n>0));
      return `<section class="fo-card fo-det"><h3>Review the split</h3><p>Week of ${date(groupWeek)}. Each kitchen will see its amounts. Invoices wait for packing.</p>
        ${pending.map(o=>{
          const values = allocation(o), sum = o.lines.reduce((n,l,i)=>n+line(l,values[i]),0);
          return `<div class="fo-part"><div class="fo-row"><b>${esc(o.name)} · ${date(o.day)}</b><b>${cash(sum)}</b></div>
            ${o.lines.map((l,i)=>`<div class="fo-row"><span>${esc(l.name)}</span><b class="${values[i]<l.requested?'late':''}">${units(l,values[i])}${values[i]<l.requested?' of '+units(l,l.requested):''}</b></div>`).join('')}
            ${sum?'':'<p class="late">No produce assigned. Change the split, or decline this order on its own.</p>'}</div>`;
        }).join('')}
        ${pending.some(o=>allocation(o).some(n=>!n))?'<p class="late">A crop at 0 is not picked yet, or not shared. That kitchen will not get it.</p>':''}
        <div class="fo-foot">${button('cancel-group','Edit amounts','class="big"')}${button('save-group','Approve all '+pending.length+' orders',`class="big main grow" ${complete?'':'disabled'}`)}</div></section>`;
    }
    function sharing(week) {
      splits = shortGroups(week).map(g=>({g}));
      if (!splits.length) return '';
      const many = data.groupReservations && weekOrders(week).length>1 && weekOrders(week).length<=90;
      return `<section class="fo-card fo-det" data-sharing><h3>Share the short harvest</h3><p>Requests still to review, for the week of ${date(week)}.</p>
        ${splits.map(({g},i)=>{
          const shares = shareAvailable(g.parts,g.free,g.unit);
          return `<div class="fo-part"><div class="fo-row"><div class="fo-prod">${pic(g,40)}<span><b>${esc(g.name)}</b><small>${units(g,g.free)} free for ${units(g,g.requested)} requested</small></span></div>
            ${button('resetSplit','Share in proportion',`data-i="${i}"`)}</div>
            ${g.parts.map((p,j)=>`<div class="fo-portion"><label for="fo-part-${i}-${j}"><b>${esc(p.name)}</b><small>${date(p.day)} · ${units(g,p.amount)} requested${p.variety?' · '+esc(p.variety):''}</small></label>
              <input id="fo-part-${i}-${j}" type="number" required min="0" max="${p.amount/1000}" step="${isWeight(g.unit)?'0.001':'1'}" inputmode="decimal" data-split="${i}" value="${(drafts.get(draftKey(p)) ?? shares[j])/1000}"><span>${unitName(g.unit)}</span></div>`).join('')}
            <small id="fo-balance-${i}" role="status"></small>
            <div class="fo-row fo-wrap">${[...new Set(g.parts.map(p=>p.key))].map(key=>button('reviewSplit','Review '+esc(g.parts.find(p=>p.key===key).name),`data-key="${esc(key)}"`)).join('')}</div></div>`;
        }).join('')}
        ${many?`<div class="fo-foot">${button('review-group','Review all together',`class="big main grow" data-week="${week}"`)}</div>`:''}</section>`;
    }
    function checkSplits() {
      const blocked = new Set(), blockedWeeks = new Set();
      splits.forEach(({g},i)=>{
        const fields = [...host.querySelectorAll(`[data-split="${i}"]`)];
        if (!fields.length) return;
        const values = fields.map(el=>el.validity.valid ? Math.round(el.valueAsNumber*1000) : NaN);
        const rest = splitBalance(g,values), basis = splitStamp(g), bad = rest===null || rest<0;
        const output = $(`#fo-balance-${i}`);
        output.innerHTML = rest===null ? 'Check each amount against the request.' : rest<0 ? 'Reduce by '+units(g,-rest)+'.' :
          rest>0 ? units(g,rest)+' will stay free.' : 'All of it is shared.';
        output.classList.toggle('late',bad);
        if (bad) blockedWeeks.add(g.week);
        g.parts.forEach((p,j)=>{
          if (bad) blocked.add(p.key);
          else { drafts.set(draftKey(p),values[j]); splitBases.set(draftKey(p),basis); }
        });
      });
      for (const b of host.querySelectorAll('[data-go="review-group"]')) b.disabled = blockedWeeks.has(b.dataset.week);
      for (const b of host.querySelectorAll('[data-go="reviewSplit"]')) b.disabled = blocked.has(b.dataset.key);
    }
    function fillSplit(o) {
      o.lines.forEach((l,index)=>{
        const n = drafts.get(draftKey({key:o.key,index}));
        const row = decisionsFor(o)[index];
        if (n==null || denied(row)) return;
        row.value = String((n || l.requested)/1000);
        row.choice = n ? null : 'Short harvest';
      });
      saveReview(o);
    }
    function shareTab() {
      return groupWeek ? weeklyReview() : sharing(shareWeek) || '<section class="fo-card fo-none">There is enough for every kitchen now.</section>';
    }

    // ---- Inventory ----
    function deficits() {
      return uncovered(data,source).map(s=>`<section class="fo-deficit"><b>${esc(s.name)} · ${units(s,-s.free)} more promised than picked</b>
        <small>Week of ${date(s.week)}. Check the picks and other use recorded. Orders and invoices have not changed.</small>
        ${s.orders.length?`<div class="fo-row fo-wrap">${s.orders.map(o=>button('choose',esc(o.name),`data-key="${esc(o.key)}"`)).join('')}</div>`:''}</section>`).join('');
    }
    const weekRows = week => data.stock.filter(s=>s.week===week).map(s=>({...s,index:data.stock.indexOf(s),name:stockName(s,data,source)}))
      .sort((a,b)=>a.name.localeCompare(b.name));
    // The picking that is open, the kitchen it is offered to and the words for it.
    let lot = {id:'',opened:false,who:'',words:null,wording:false,all:false};
    const openLot = (id,opened) => { lot = {id,opened,who:'',words:null,wording:false,all:false}; };
    const stockModel = () => {
      const {app,F} = source, eng = app.state.engine;
      return root.LRFOrderStock.read({stock:data.stock.map((s,index)=>({...s,index})),orders:data.orders,picks:picksOf(app,F),keepsOf:id=>id ? root.LRFKeeping.daysOf(eng,id) : root.LRFKeeping.MOST,
        today:localDay(),week:mondayOf(localDay()),
        uses:(data.uses || []).map(u=>({...u,on:u.at ? localDay(u.at) : ''}))});
    };
    const lotOf = (model=stockModel()) => [...model.old,...model.free,...model.done].find(g=>g.id===lot.id);
    // What one costs the kitchen it is offered to. Two kitchens can have two prices, so another kitchen's is never quoted.
    function priceOf(s,buyer) {
      const {app,F} = source, eng = app.state.engine, crop = cropOf(s.row), thing = !s.row.includes('__') && s.row!==crop && s.row.slice(crop.length+1);
      const own = thing ? null : (app.state.plan?.customers || []).find(c=>c.id===buyer)?.prices?.[crop];
      const priceOn = h => h && {unit:h.micro ? 'tray' : h.unit?.value,price:h.price?.value};
      // The varieties grown for sale set the price a kitchen is offered, as on its own page.
      const grown = thing ? [] : (F.kept(eng,{use:'commercial'}).rows.find(r=>r.cropId===crop && r.unit===s.unit && !r.thing)?.varieties || []).filter(v=>v.id && v.total>1e-9);
      const listed = thing ? [eng.thingsOf?.(crop)?.find(t=>t.id===thing)] : grown.length ? grown.map(v=>priceOn(eng.harvestFor?.(crop,v.id))) : [priceOn(eng.harvestFor?.(crop))];
      return root.LRFOrderStock.priceFor({slot:s,buyer,orders:data.orders,own:own && {unit:own.unit,price:own.price},listed});
    }
    function lotDetail(g) {
      const eng = source.app.state.engine, today = localDay(), s = g.slot, crop = cropOf(s.row);
      const ago = d => d===today ? 'today' : part(d,{month:'long',day:'numeric'});
      const all = root.LRFOrderStock.buyers({kitchens:kitchens(),orders:data.orders,rowIsCrop:row=>cropOf(row)===crop,unit:s.unit,today})
        .map(k=>({...k,had:k.last ? `${k.last.day>today?'gets':'bought'} ${units(s,k.last.amount)} ${ago(k.last.day)}` : 'none this season'}));
      const list = lot.all ? all : all.slice(0,6), who = all.find(k=>k.id===lot.who) || all[0];
      const cents = priceOf(s,who?.id), price = cents ? each({cents,unit:s.unit}) : '';
      const picked = root.LRFKeeping.age(g.date || today,today), day = picked===0 ? 'today' : picked<7 ? part(g.date,{weekday:'long'}) : part(g.date || today,{month:'long',day:'numeric'});
      const words = lot.words ?? `Hi, we have ${g.amount/1000} ${s.unit===''?'':(g.amount!==1000 && PLURAL[s.unit]) || s.unit} of ${stockName(s,data,source).toLowerCase()} free, picked ${day}${price?`, ${cash(cents)} ${isWeight(s.unit) || !/^[aeiou]/.test(s.unit) ? 'a' : 'an'} ${s.unit}`:''}. Would you like ${g.amount===1000 ? 'it' : 'them'}${who?.next ? ` with ${part(who.next.day,{weekday:'long'})}’s order` : ''}?`;
      const into = who && g.amount && g.state!=='gone' && data.change && data.orders.filter(o=>o.buyer===who.id && o.state==='reserved' && o.week===s.week && o.day>=today).sort((a,b)=>a.day.localeCompare(b.day))[0]?.key;
      const places = [...new Set(g.plantingIds.map(id=>eng.gardenOf?.(eng.bedOf(eng.planting(id)?.bedId))?.name).filter(Boolean))];
      const uses = (data.uses || []).filter(u=>u.row===s.row && u.unit===s.unit && u.week===s.week);
      return {cents,price,uses,kitchens:list,more:!lot.all && all.length>list.length,who,words,into,places};
    }
    // ---- Invoices ----
    let billsOpen = false, allBills = false;
    const billsModel = () => root.LRFOrderBills.read({orders:data.orders,billing,total,practice:data.mode==='sandbox',paid});
    // What QuickBooks says is paid, asked when Invoices opens and at most every few minutes. Without an answer nothing is called paid.
    let paid = {}, paidAt = 0;
    async function askPaid() {
      if (!data?.quickbooks || data.mode==='off') { paid = {}; return; }
      if (busy || Date.now()-paidAt<300000 || !data.orders.some(o=>o.invoice?.state==='created')) return;
      paidAt = Date.now();
      try {
        paid = (await call({action:'invoice-paid'})).paid || {};
      } catch {
        paid = {};
        paidAt -= 240000;
      }
      if (host.isConnected && tab==='bills' && !busy && !modal) paint();
    }
    // ---- Invoice names (js/invoicenames.js) ----
    let naming = null;
    function names() {
      if (naming || !source || !root.LRFInvoiceNames) return naming;
      const {app,F} = source, engine = () => app.state.engine;
      let rows = null, of = null;
      return naming = root.LRFInvoiceNames.page({
        rows:() => of===engine() ? rows : (of = engine(),rows = soldAs(app,F)),
        example(crops) {
          const known = new Set(crops.map(c=>c.sku)), keyOf = l => { const p = l.sku || productOf(app,F,l); return typeof p==='string' ? p : p ? sku(p) : ''; };
          const o = root.LRFInvoiceNames.example(data.orders,l=>{ const k = keyOf(l); return known.has(k) ? k : ''; });
          if (o) return {name:o.name,day:date(o.day),lines:o.lines.filter(l=>l.final ?? holdOf(l)).map(l=>({...l,sku:keyOf(l),amount:l.final ?? holdOf(l)}))};
          // Before the first order: a few of the plan's own crops, one of each, at the plan's prices.
          const prices = new Map(F.kept(engine(),{use:'commercial'}).rows.map(r=>[sku(r),r.total>0 ? Math.round(r.worth/r.total*100) : 0]));
          const some = [...crops].filter(c=>!c.gone).sort((a,b)=>Number(b.short)-Number(a.short)).slice(0,6);
          return {name:'',lines:some.map(c=>({sku:c.sku,kind:c.kind,name:c.name,variety:'',unit:c.unit,amount:1000,cents:prices.get(c.sku) || 0}))};
        },
        async ask(input,quiet) {
          // A plan that has gone up since the orders were read asks for them again first. Orders may be open by the time they come, so it is drawn from them.
          if (app.sync()?.chefBase?.()!==source.reviewed) {
            if (quiet) throw Error('The orders are read first.');
            data = await call({action:'list'});
            if (tab!=='names' && host.isConnected) paint();
          }
          const next = await call(input);
          // The orders that came with the answer are left out: a press on an order counts on the book that is on the screen.
          data.itemsMade = next.itemsMade;
          return next.names || {};
        },
        can:() => Array.isArray(data?.itemsMade),farm:() => app.state.plan?.settings?.farm || 'Your farm',line,cash,
        books:() => host.onclick({target:{closest:s=>s==='[data-go]'?{dataset:{go:'qb'}}:null}}),head:() => source.drawHead?.()
      });
    }
    // Connecting, or choosing what a kind bills under, changes what Invoice Names can do.
    function shutModal() {
      const was = modal;
      modal = null;
      paint();
      if (tab==='names' && was?.kind==='books') names().look();
    }
    function namesCard() {
      const page = names(), told = page && Array.isArray(data.itemsMade) && page.waiting(data.itemsMade);
      if (data.itemsMade) page?.look(true)?.then(read=>{ if (read && host.isConnected && tab==='bills' && !busy && !modal) paint(); });
      return told ? `<section class="np-or-card np-cn-in"><div><b>${esc(told.title)}</b><small>${esc(told.note)}</small></div>${nkey('names','Check Names')}</section>` : '';
    }
    const namesKey = () => names() && data.quickbooks && !names().waiting(data.itemsMade || []) || !Array.isArray(data.itemsMade) && names() ? nkey('names','Invoice Names','quiet') : '';
    function billsTab() {
      askPaid();
      const model = billsModel();
      if (!model.rows.some(r=>r.key===selected)) selected = model.rows[0]?.key || selected;
      return root.LRFOrderBills.page(model,{key:selected,opened:billsOpen,all:allBills},{esc,cash,units,icon,nkey,button,part,line,billing,connected:!!data.quickbooks,off:data.mode==='off',
        farm:source?.app?.state?.plan?.settings?.farm || ''});
    }
    function stockTab() {
      const model = stockModel(), shown = lotOf(model);
      if (!shown) openLot((model.old[0] || model.free[0])?.id || '',false);
      return root.LRFOrderStock.page(model,lot,{esc,cash,units,unitName,icon,pic,nkey,button,part,name:s=>stockName(s,data,source),detail:lotDetail,today:localDay()});
    }
    /** Puts what is free on a kitchen's approved order, as a change to save: added to its line of the crop, or as a new line. */
    async function addLot(key) {
      const g = lotOf(), o = data.orders.find(x=>x.key===key);
      if (!g || !o) return;
      error = '';
      const {row,unit} = g.slot, mine = o.lines.map((l,i)=>({l,i})).filter(x=>x.l.row===row && x.l.unit===unit), plain = mine.find(x=>!x.l.variant);
      choose(key);
      tab = 'orders';
      opened = true;
      changing = key;
      const d = draftOf(o);
      // Each picking joins what the change says by now, once: Wednesday's go on top of Monday's.
      const more = value => String((Math.round(Number(value)*1000)+g.amount)/1000), added = d.add.find(l=>l.row===row && l.unit===unit && !l.variant);
      if (d.lots?.includes(g.id)) return paint();
      if (plain) d.values[plain.i] = more(d.values[plain.i]);
      else if (added) added.value = more(added.value);
      else if (await loadOffers(o)) {
        const c = addable(o,d).find(x=>x.row===row && x.unit===unit && !x.variant);
        if (c) d.add.push(newLine(c,g.amount));
        else if (mine.length) d.values[mine[0].i] = more(d.values[mine[0].i]);
        else error ||= `${o.name} is not offered ${stockName(g.slot,data,source).toLowerCase()} that week.`;
      }
      if (!error) d.lots = [...new Set([...(d.lots || []),g.id])];
      rewrite(d);
      paint();
      top();
    }

    // ---- other use ----
    const tiles = rows => `<div class="fo-tiles">${rows.map(s=>`<button type="button" data-go="tile" data-row="${esc(s.row)}" data-unit="${esc(s.unit)}" data-index="${s.index}"
      aria-pressed="${s.index===modal.index}">${pic(s,56)}<small>${esc(s.name)}</small></button>`).join('')}</div>`;
    const stepper = (unit,attrs,value) => `<div class="fo-step xl">${button('mless','−','aria-label="Less"')}<label><input type="number" ${attrs} value="${value}"><span>${unitName(unit)}</span></label>${button('mmore','+','aria-label="More"')}</div>`;
    // QuickBooks, one step at a time: sign in on Intuit's page, check the company, match each kitchen once.
    const kinds = [['veg','Vegetables'],['flower','Flowers'],['micro','Microgreens']];
    const kitchens = () => {
      const seen = new Map(data.orders.map(o=>[o.buyer,{id:o.buyer,name:o.name}]));
      for (const c of source?.app?.state?.plan?.customers || []) if (c?.id && c.name && c.active!==false && c.kind!=='retail' && !c.retail) seen.set(c.id,{id:c.id,name:c.name});
      return [...seen.values()].sort((a,b)=>a.name.localeCompare(b.name));
    };

    // ---- Do invoices go here? ----
    // Every kitchen's invoice emails and mailing address stand on Orders to read, and one press says both are right. A wrong line is
    // changed where it stands; what is typed stays with its kitchen until it is saved.
    const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$/;
    const wide = () => !!root.matchMedia?.('(min-width: 900px)').matches;
    const formOf = k => {
      const c = billing(k.id), t = check.typed[k.id] || {};
      return {emails:t.emails || (c.emails.length?c.emails:['']),business:t.business ?? (c.business || k.name),street:t.street ?? c.place?.street ?? '',
        town:t.town ?? c.place?.town ?? '',state:t.state ?? c.place?.state ?? 'MA',zip:t.zip ?? c.place?.zip ?? ''};
    };
    const typedEmails = f => [...new Set(f.emails.map(e=>e.trim().toLowerCase()).filter(Boolean))];
    // What is wrong with a line as it is typed, in one sentence.
    const wrong = {
      emails:f => { const list = typedEmails(f); return !list.length || !list.every(e=>EMAIL.test(e)) ? 'Check that email address.' :
        list.join(', ').length>100 ? 'QuickBooks has room for 100 characters of email. Take one off.' : ''; },
      place:f => f.business.trim() && f.street.trim() && f.town.trim() && /^[A-Za-z]{2}$/.test(f.state.trim()) && /^\d{5}(-\d{4})?$/.test(f.zip.trim()) ? '' :
        'Fill in the street, town, state and ZIP.'
    };
    // A line with nothing on it is already a form.
    const forms = k => { const c = billing(k.id); return {emails:!c.emails.length || check.line===k.id+' emails',place:!c.place || check.line===k.id+' place'}; };
    const editing = k => check.line.startsWith(k.id+' ');
    const waits = k => { const f = formOf(k), open = forms(k); return !!(open.emails && wrong.emails(f) || open.place && wrong.place(f)); };
    // An empty line that is filled in and could be kept before the kitchen is checked.
    const filledIn = k => { const f = formOf(k), open = forms(k), t = check.typed[k.id] || {}; return {emails:open.emails && !!t.emails && !wrong.emails(f),
      place:open.place && ['street','town','zip'].some(n=>t[n]) && !wrong.place(f)}; };
    const canKeep = k => { const x = filledIn(k); return x.emails || x.place; };
    // Open: each kitchen still to check on a wide screen, the first of them on a phone, and the one pressed.
    function openCards(all) {
      const todo = all.filter(k=>!billing(k.id).checked || billing(k.id).books?.state==='ask');
      return new Set((wide() ? [...todo.map(k=>k.id),check.open] : [check.open || todo[0]?.id]).filter(Boolean));
    }
    const billBox = (k,name,label,value,attrs='') => `<input data-bill="${name}" data-id="${esc(k.id)}" aria-label="${label}" autocomplete="off" ${attrs} value="${esc(value)}">`;
    function checkCard(k) {
      const c = billing(k.id), f = formOf(k), open = forms(k), b = c.books, id = `data-id="${esc(k.id)}"`;
      const line = (i,label,name,shown,form) => `<div class="bc-l ${open[name]?'on':''}">${icon(i)}<small>${label}</small>${open[name]?`<div>${form}
        ${check.line===k.id+' '+name?`<div class="bc-two">${button('bc-cancel','Cancel')}<button type="submit" class="main grow">Save</button></div>`:''}</div>`:
        `${button('bc-edit','Change',`${id} data-line="${name}" aria-label="Change ${name==='emails'?'the email':'the address'}"`)}<b>${shown}</b>`}</div>`;
      const books = !b || b.state==='kept' ? '' : `<div class="bc-l"><span></span><small>${b.state==='ask'?'Which customer is this in QuickBooks?':b.state==='later'?'QuickBooks':'QuickBooks has'}</small>
        ${b.state==='differs'?button('bc-replace','Use mine there',id)+`<b>${[...(b.emails || []),...(b.address || [])].map(esc).join('<br>')}</b>`:
          b.state==='later'?button('bc-again','Try again',id)+`<b class="bc-say">${esc(b.reason)}</b>`:
          `<div>${check.people?`<select data-bcust ${id} aria-label="Customer in QuickBooks"><option value="">Choose</option>${check.people.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>`:
            `<div class="bc-two">${b.likely?button('bc-who',esc(b.likely.name),`${id} data-who="${esc(b.likely.id)}" class="main grow"`):''}${button('bc-people',b.likely?'Another':'Choose a customer',id)}</div>`}</div>`}</div>`;
      return `<form class="bc-c" data-check="${esc(k.id)}" novalidate><h3 data-own>${c.checked?button('bc-fold',esc(k.name)+icon('right'),`${id} aria-expanded="true"`):esc(k.name)}</h3>
        ${line('mail',c.emails.length?'Invoices are emailed to':'No email for invoices yet','emails',c.emails.map(esc).join('<br>'),
          f.emails.map((e,i)=>billBox(k,'emails',i?'Another email':'Email',e,`data-i="${i}" type="email" inputmode="email" placeholder="name@restaurant.com"`)).join('')+
          (c.emails.length && f.emails.length<5?button('bc-more','Add another email',`${id} class="txt"`):''))}
        ${line('pin',c.place?'Mailing address on the invoice':'No mailing address on the invoice yet','place',[c.business,...c.address].map(esc).join('<br>'),
          billBox(k,'business','Business name',f.business)+billBox(k,'street','Street or PO box',f.street,'placeholder="Street or PO box"')+
          `<div class="bc-three">${billBox(k,'town','Town',f.town,'placeholder="Town"')}${billBox(k,'state','State',f.state,'maxlength="2"')}${billBox(k,'zip','ZIP',f.zip,'placeholder="ZIP" inputmode="numeric" maxlength="10"')}</div>`)}
        ${books}${check.error?.id===k.id?`<p class="late" role="alert">${esc(check.error.text)}</p>`:''}
        ${editing(k)?'':`<button type="submit" class="main bc-yes" data-yes="${esc(k.id)}" ${waits(k)?'disabled':''}>${icon('check')}${open.emails || open.place?'Save, both are right':'Yes, both are right'}</button>${open.emails || open.place?button('bc-later','Save, not checked yet',`${id} class="txt bc-later" ${canKeep(k)?'':'hidden'}`):''}`}</form>`;
    }
    // What a kitchen asked for on its own page, over what is used until the grower answers. Only what would change is named.
    // A kitchen no longer on the plan can still have asked, and goes by the business name it gave.
    const asking = () => {
      const on = kitchens();
      return Object.entries(data.billing || {}).filter(([,c])=>c.want).map(([id,c])=>on.find(k=>k.id===id) || {id,name:c.want.business});
    };
    const shortDay = t => new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
    function askCard(k) {
      const c = billing(k.id), w = c.want, at = new Date(w.at), id = `data-id="${esc(k.id)}"`;
      const lines = (b,address) => [b,...address].map(esc).join('<br>');
      const mail = String(w.emails)!==String(c.emails), place = lines(w.business,w.address)!==lines(c.business,c.address), all = !mail && !place;
      const pair = (label,fresh,old) => `<div class="bc-l bc-new"><small>${label}</small><b>${fresh}</b></div>${old && !all?`<div class="bc-l"><small>Instead of</small><b class="bc-say">${old}</b></div>`:''}`;
      const when = (at.toDateString()===new Date().toDateString()?'':shortDay(at)+', ')+at.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toLowerCase();
      return `<div class="bc-c bc-ask" data-ask="${esc(k.id)}"><h3 data-own>${esc(k.name)}</h3><p>${w.by==='payer'?'Asked by whoever pays':'Asked on its own page'}, ${when}</p>
        ${mail || all?pair('Send invoices to',w.emails.map(esc).join('<br>'),c.emails.map(esc).join('<br>')):''}
        ${place || all?pair('Mailing address on the invoice',lines(w.business,w.address),c.place?lines(c.business,c.address):''):''}
        ${check.error?.id===k.id?`<p class="late" role="alert">${esc(check.error.text)}</p>`:''}
        <div class="bc-two">${button('bc-no',c.emails.length && c.place?'Keep old':'No, thanks',id)}${button('bc-take',all?'Yes, use these':'Use the new one',`${id} class="main"`)}</div></div>`;
    }
    function checkRow(k) {
      const c = billing(k.id), day = c.checked && shortDay(c.checked+'T12:00:00');
      const said = c.said && `${c.said.by==='payer'?'Whoever pays':'The kitchen'} said yes <span class="day">${shortDay(c.said.on+'T12:00:00')}</span>`;
      const note = {differs:'QuickBooks has something else',later:'QuickBooks has not answered',ask:'Which customer in QuickBooks?'}[c.books?.state];
      return `<button type="button" class="bc-r" data-go="bc-open" data-id="${esc(k.id)}"><span class="${day?'ok':'no'}">${day?icon('check'):''}</span><span class="t"><b>${esc(k.name)}</b>
        <small>${day?`${c.emails.map(esc).join('<br>')}<br>${said || `${esc(c.place.street)}, ${esc(c.place.town)} · <span class="day">checked ${day}</span>`}${note?`<br><span class="late">${note}</span>`:''}`:'Not checked yet'}</small></span>${icon('right')}</button>`;
    }
    function billingCheck() {
      const all = data.billing && data.billingRevision!==undefined ? kitchens() : [], done = all.filter(k=>billing(k.id).checked).length;
      const asked = data.billingRevision!==undefined ? asking() : [];
      if (!all.length && !asked.length) return '';
      const rest = all.filter(k=>!billing(k.id).want), open = openCards(rest);
      return `<section class="bc" aria-label="Where invoices go">${done<all.length?`<div class="bc-h"><h2>Do invoices go here?</h2><small>${done} of ${all.length} checked</small></div>`:''}
        ${asked.map(askCard).join('')}${rest.map(k=>open.has(k.id)?checkCard(k):checkRow(k)).join('')}</section>`;
    }
    // Yes saves both lines and puts the day on them. Save changes one line, which takes the day off until the next Yes.
    // Later keeps the empty lines that are filled in, and leaves the kitchen unchecked.
    async function saveCheck(id,yes,later) {
      const k = kitchens().find(x=>x.id===id);
      if (busy || !k) return;
      const c = billing(id), f = formOf(k), open = forms(k), t = check.typed[id] || {};
      const use = later ? filledIn(k) : {emails:open.emails && (yes || check.line===id+' emails'),place:open.place && (yes || check.line===id+' place')};
      const refuse = text => { check.error = {id,text}; paint(); };
      const bad = use.emails && wrong.emails(f) || use.place && wrong.place(f);
      if (bad) return refuse(bad);
      const emails = use.emails ? typedEmails(f) : c.emails, business = use.place ? f.business.trim() : c.business || k.name;
      const address = use.place ? {street:f.street.trim(),town:f.town.trim(),state:f.state.trim().toUpperCase(),zip:f.zip.trim()} : c.place;
      const same = JSON.stringify([emails,business,address])===JSON.stringify([c.emails,c.business,c.place]);
      const clean = () => {
        const rest = {...t};
        if (use.emails) delete rest.emails;
        if (use.place) for (const n of ['business','street','town','state','zip']) delete rest[n];
        check.typed[id] = rest;
        check.line = '';
        check.error = null;
      };
      if (!yes && same) { clean(); return paint(); }
      return sendCheck(id,{business,emails,address,ok:yes},()=>{
        clean();
        check.open = yes ? '' : id;
      });
    }
    // Try again, Use mine there and the choice of customer are about QuickBooks. They send what is kept as it is kept: a line still
    // being typed waits for its own Save, and only Yes checks a kitchen.
    function tellBooks(id,more={}) {
      const k = kitchens().find(x=>x.id===id);
      if (busy || !k) return;
      const c = billing(id);
      return sendCheck(id,{business:c.business || k.name,emails:c.emails,address:c.place,ok:!!c.checked,...more},()=>{
        check.error = null;
        if (!check.line) check.open = '';
      });
    }
    async function sendCheck(id,body,saved) {
      busy = true;
      host.inert = true;
      try {
        data = await call({action:'bill-contact',kitchens:kitchens(),kitchen:id,revision:data.billingRevision,...body});
        saved();
        check.people = null;
      } catch (e) {
        check.error = {id,text:e.message || 'That was not saved. Try again.'};
        // Someone else may have changed it: show what is kept now, beside what was typed.
        data = await call({action:'list'}).catch(()=>data);
      } finally {
        busy = false;
        host.inert = false;
        paint();
        if (!check.error) $('.bc-yes')?.focus({preventScroll:true});
      }
    }
    // The grower's answer names the ask it was read from, so a later one is never answered unseen.
    function answerAsk(id,take) {
      const {want} = billing(id);
      if (busy || !want) return;
      return sendCheck(id,{action:'bill-answer',at:want.at,take},()=>{
        check.error = null;
        if (take) check.typed[id] = {};
      });
    }
    // From an invoice: that kitchen's card, in view.
    function showCheck(id) {
      Object.assign(check,{open:id,line:'',error:null});
      confirm = '';
      opened = false;
      tab = 'orders';
      paint();
      $(`[data-${billing(id).want?'ask':'check'}="${root.CSS.escape(id)}"]`)?.scrollIntoView?.({block:'start'});
    }

    // ---- QuickBooks: connecting, the company and what crops bill under ----
    // Asked only where the company's items are not found by name.
    function itemAsks() {
      const q = modal.qb, missing = kinds.filter(([k])=>!q.items[k]?.item);
      return missing.length?`<div class="ig-co">${missing.map(([k,name])=>`<label class="ig-pick">${name} bill under<select data-item="${k}"><option value="">Choose an item</option>${q.choices.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>`).join('')}</div>`:'';
    }
    // One dialog: its head, what it shows, and what can be pressed.
    function booksForm() {
      const q = modal.qb;
      const said = modal.error ? `<p class="late full" role="alert">${esc(modal.error)}</p>` : '';
      const close = button('close','Close','class="big"');
      const shape = (title,main,foot) => `<div class="ig-head"><div><h3>${title}</h3></div>${button('close',icon('off'),'class="ig-ico" aria-label="Close"')}</div>
        <div class="ig-main">${main}</div><div class="ig-foot">${foot}</div>`;
      const say = text => `<div class="ig-co"><p>${text}</p></div>`;
      if (!q) return shape('QuickBooks',say('Looking at QuickBooks…'),said+close);
      if (!q.ready) return shape('QuickBooks',`<div class="ig-co"><p>The order service has no QuickBooks keys yet. They come from your Intuit app and are pasted in Cloudflare, never here.</p>${source?.base?`<label class="fo-wideline">Return address for the Intuit app<input readonly value="${esc(new URL(source.base).origin)}/quickbooks/callback"></label>`:''}</div>`,said+close);
      if (!q.signedIn) return shape('QuickBooks',say(q.lapsed?'QuickBooks needs you to sign in again.':'You sign in on Intuit’s own page and pick the farm’s company. The planner never sees your password.'),
        said+close+(modal.away?button('qb-look','I have signed in','class="big main grow"'):button('qb-go','Connect QuickBooks','class="big main grow"')));
      const practice = q.mode==='sandbox';
      const company = `<div class="ig-co"><b>${esc(q.company)}</b>${practice?'<small>Intuit’s practice company. Nothing here is real.</small>':'<small>The farm’s own books</small>'}</div>`;
      if (!q.confirmed) return shape('Is this the farm’s company?',company,
        said+button('qb-off','No, disconnect','class="big"')+button('qb-yes','Yes, it is','class="big main grow"'));
      if (modal.sure) return shape('Disconnect QuickBooks?',say('No invoices go out until you connect again. The emails and addresses are kept.'),
        said+button('ig-keep','Keep it','class="big grow"')+button('qb-off','Disconnect','class="big red"'));
      return shape('QuickBooks',company+itemAsks(),`${said}${q.test?`<p class="good full" role="status">Test invoice ${esc(q.test.number)} made. Look for it in the practice company.</p>`:''}
        ${practice?button('qb-test','Make a test invoice','class="txt"'):''}${button('ig-sure','Disconnect','class="txt"')}`);
    }
    async function books(action,more={}) {
      if (busy) return;
      busy = true;
      host.inert = true;
      modal = {...(modal?.kind==='books'?modal:{kind:'books'}),error:''};
      try {
        const next = await call({action,kitchens:kitchens(),...more});
        data = next;
        if (next.qb && !next.qb.go) {
          Object.assign(modal,{qb:next.qb,away:modal.away && !next.qb.signedIn,sure:false});
        }
        return next.qb;
      } catch (e) {
        modal.error = e.message || 'QuickBooks did not answer. Try again.';
      } finally {
        busy = false;
        host.inert = false;
        paint();
      }
    }
    async function pdf(o) {
      // The window is opened by the press itself: a browser stops one that opens later.
      const page = root.open('','_blank');
      error = '';
      try {
        const next = await call({action:'invoice-pdf',key:o.key});
        const bytes = Uint8Array.from(atob(next.pdf),c=>c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
        if (page) page.location.replace(url);
        else error = 'Allow pop-ups for the planner to see the PDF.';
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      } catch (e) {
        page?.close();
        error = e.message || 'QuickBooks did not answer. Try again.';
      }
      if (error) paint();
    }
    function useForm() {
      const s = data.stock[modal.index], c = otherUseConstraints(s);
      return `${tiles(weekRows(s.week).filter(x=>Number(otherUseConstraints(x).max)>0))}<form data-stock="${modal.index}" novalidate>
        ${stepper(s.unit,`data-amount inputmode="${c.inputmode}" min="${c.min}" max="${c.max}" step="${c.step}" required aria-label="Amount in ${esc(s.unit)}"`,modal.amount ?? '')}
        <div class="fo-halves" role="group" aria-label="Reason">${['Farm stand','Donation','Spoilage','Farm use'].map(r=>button('reason',r,`aria-pressed="${r===modal.reason}"`)).join('')}</div>
        <p class="late" role="status">${esc(modal.error)}</p>
        <div class="fo-foot">${button('close','Cancel','class="big"')}<button type="submit" class="big main grow">Save</button></div></form>`;
    }
    // ---- the page ----
    // One answer, in the page and over no control. It stands until the next press that does something.
    let undoKey = '', sayMore = '';
    function say(text,undo='',more='') {
      confirmed = text;
      undoKey = undo;
      sayMore = typeof more==='function' ? more() : more;
    }
    function answer() {
      if (!confirmed) return '';
      const next = undoKey && listed().find(o=>o.state==='pending' && o.key!==undoKey);
      return `<div class="np-or-say" role="status"><span>${confirmed}</span>${undoKey && data.reopen?button('reopen','Undo',`class="np-key" data-look="white" data-key="${esc(undoKey)}"`):''}
        ${sayMore}${next?button('choose','Next: '+esc(next.name),`class="np-key" data-look="white" data-key="${esc(next.key)}" aria-label="Review ${esc(next.name)} next"`):''}</div>`;
    }
    // The farm's photos can arrive after the orders do.
    function drawPhotos() {
      for (const node of host.querySelectorAll('[data-photo]')) {
        const {row,variant,label,photo} = node.dataset;
        if (root.LRFThumbs?.el) node.replaceChildren(root.LRFThumbs.el({cropId:cropOf(row),varietyId:variant || undefined,label,size:Number(photo)}));
        else node.textContent = label[0];
      }
    }
    function paint() {
      const held = root.document?.activeElement, focus = held && host.contains?.(held) ? held : null;
      const at = focus && (focus.id ? '#'+focus.id : ['go','i','key','row','unit','pack','amend','day','why','set','find','id','bill','line','yes','bcust','item'].filter(k=>focus.dataset?.[k]!==undefined)
        .map(k=>`[data-${k}="${root.CSS.escape(focus.dataset[k])}"]`).join(''));
      const errorBar = error ? `<p class="np-or-warn" role="status">${esc(error)}</p>` : '';
      if (!data) {
        host.innerHTML = errorBar+nkey('refresh','Refresh orders','white');
        return;
      }
      const mail = data.mail ? (data.mail.ready?'Farm email on':'Farm email waiting for sender')+(data.mail.pending?' · '+data.mail.pending+' queued':'')+(data.mail.review?' · '+data.mail.review+' need review':'') : '';
      if (changing && !(active()?.state==='reserved' && changing===selected)) stopChange();
      const old = html => html ? `<div class="fo">${html}</div>` : '';
      host.innerHTML = `<p class="np-or-say" role="status" data-changes hidden><span>Orders changed.</span> ${nkey('refresh','Refresh','white')}</p>
        ${modal?'':errorBar}${answer()}${old(tab==='names'?'':deficits())}
        ${tab==='orders'?ordersTab()+old(billingCheck()):tab==='stock'?stockTab():tab==='bills'?namesCard()+billsTab():tab==='names'?'<div class="np-cn" data-names></div>':old(nkey('orders',icon('back')+'All orders','quiet')+shareTab())}
        ${tab==='names'?'':`<footer class="np-or-end" data-tab="${tab}"><small>${mail}</small>${tab==='orders' && source?.days && root.LRFParts?.onPhone()?nkey('days','Delivery days','quiet','data-hook="orders-days"'):''}${tab==='bills'?namesKey():''}${data.quickbooks?nkey('qb','QuickBooks','quiet'):''}${nkey('refresh',icon('refresh')+'Refresh','quiet')}</footer>`}
        ${old(!modal?'':modal.kind==='books'?`<dialog class="fo-dialog ig" aria-label="QuickBooks">${booksForm()}</dialog>`:
          `<dialog class="fo-dialog" aria-label="Other use"><h3>Other use</h3>${useForm()}</dialog>`)}`;
      source?.drawHead?.();
      drawPhotos();
      updatePack();
      if (tab==='share') checkSplits();
      if (tab==='names') names().show($('[data-names]'));
      const box = $('dialog');
      if (box?.showModal) {
        box.oncancel = e => {
          e.preventDefault();
          shutModal();
        };
        box.showModal();
      }
      const back = at && $(at);
      if (back) {
        back.focus({preventScroll:true});
        if (back.type==='search') back.setSelectionRange(back.value.length,back.value.length);
      }
    }
    async function run(input,done,more='',then=[]) {
      if (busy) return;
      clearTimeout(timer);
      busy = true;
      host.inert = true;
      error = confirm = confirmed = '';
      try {
        const next = await call({...input,revision:data?.revision});
        data = next;
        for (const step of then) {
          try {
            data = await call({...step,revision:data.revision});
          } catch (e) {
            throw new Error('The order is not all the way back. Check it here. '+(e.message || ''),{cause:e});
          }
        }
        modal = null;
        dropReviews();
        settleTicks();
        const unfit = reconcileSplits(input.action==='reserve');
        // Approving one share changes the group behind the others. That is this press, not news; a share that no longer fits is.
        if (input.action.startsWith('reserve')) error = unfit;
        if (done) say(done(),['reserve','decline'].includes(input.action) ? input.key : '',more);
        // One kitchen's share approved: back to the sharing while another kitchen still waits for its own.
        if (input.action==='reserve' && reviewingSplit && sharing(active().week)) {
          shareWeek = active().week;
          tab = 'share';
        }
        reviewingSplit = false;
        if (!active()) selected = (listed().find(o=>o.state==='pending') || listed().find(o=>!finished(o)) || listed()[0])?.key;
        const poll = () => host.isConnected && !root.document?.hidden && tab==='orders' && !modal && !confirm && ['queued','posting'].includes(active()?.invoice?.state);
        if (poll()) {
          timer = setTimeout(()=>{ if (poll()) run({action:'list'}); },input.action==='list'?5000:2500);
          timer.unref?.();
        }
      } catch (e) {
        const text = e.message || 'Refresh to check this order.';
        if (modal?.kind==='use') modal.error = text;
        else error = text;
      } finally {
        busy = false;
        host.inert = false;
        paint();
        if (input.action!=='list' && !input.action.startsWith('other')) top();
      }
    }
    // The window says itself what went wrong, so the page behind it does not.
    function editDays() {
      // The page behind the window goes on reading the orders. Days another device saved meanwhile are shown, never written over.
      const saved = () => JSON.stringify(data.delivery || null);
      let seen = saved();
      const moved = () => {
        seen = saved();
        return {rule:data.delivery,note:'Changed on another device. These are the days saved now.'};
      };
      root.LRFOrderDays.open(data.delivery,async delivery=>{
        if (busy) return 'The orders are being read. Press Save again.';
        if (saved()!==seen) return moved();
        const at = data.revision;
        await run({action:'delivery-save',delivery},()=>delivery.days.length ? 'Delivery days saved' : 'Saved. Chefs can’t order now.');
        const failed = error;
        if (!failed) return '';
        await run({action:'list'});
        error = '';
        paint();
        if (saved()!==seen) return moved();
        return data.revision===at ? failed : 'An order changed just now. Press Save again.';
      });
    }
    function decide(action,more={}) {
      const o = active();
      return run({action,key:o.key,buyer:o.buyer,year:o.season,...more},()=>{
        const now = active(), name = esc(o.name);
        return action==='reserve' ? name+' approved' : action==='decline' ? name+' declined' :
          action==='pack' ? name+' packed. Final total '+cash(total(now))+'.' : action==='dispatch' ? name+' is on the way.' :
          action==='invoice-send' ? now.invoice.mail?.state==='sent' ? 'Invoice '+esc(now.invoice.number)+' sent to '+name : esc(now.invoice.mail?.reason || '') : 'Invoice queued again.';
      });
    }
    // Undo puts the request back in review with the choices that were made on it.
    async function reopen(o) {
      const rows = o.lines.map(l=>{
        const reason = l.declineReason || l.reservationReason;
        return {choice:denials.includes(reason) ? reason : null,value:String((l.approved || l.requested)/1000)};
      });
      selected = o.key;
      tab = 'orders';
      await run({action:'reopen',key:o.key,buyer:o.buyer,year:o.season},()=>{
        reviews.set(reviewKey(o),{stamp:signature(o),rows});
        saveReview(o);
        return esc(o.name)+' is back in review';
      });
    }
    function choose(key) {
      selected = key;
      tab = 'orders';
      opened = true;
      confirmed = '';
      popped = '';
      if (!listed().some(o=>o.key===key)) { query = ''; finding = false; }
      if (finished(active())) earlier = true;
      paint();
      const panel = $('[data-panel]');
      if (root.matchMedia?.('(max-width: 1100px)').matches || panel?.getBoundingClientRect?.().top<0) top();
    }
    function step(field,unit,up) {
      const n = Math.round((Number(field.value || 0)+(up?1:-1)*press(unit))*1000)/1000;
      const max = field.getAttribute('max');
      field.value = String(Math.max(0,max===null?n:Math.min(Number(max),n)));
    }
    host.onchange = e => {
      const t = e.target;
      if (modal?.kind==='books') {
        if (t.dataset.item && t.value) return books('qb-items',{company:modal.qb.company,revision:modal.qb.revision,items:{[t.dataset.item]:t.value}});
        return;
      }
      if (t.matches('[data-bcust]')) return t.value && tellBooks(t.dataset.id,{customer:t.value});
      if (t.matches('[data-offer]')) {
        const r = decisionsFor(active())[+t.dataset.offer];
        if (!r.bad) return;
        delete r.bad;
        t.value = r.value;
        t.removeAttribute('aria-invalid');
        return updateReview(active());
      }
      if (t.matches('[data-why]')) {
        decisionsFor(active())[+t.dataset.why].choice = t.value;
        saveReview(active());
        return paint();
      }
      if (t.matches('[data-set]')) {
        // An open question belongs to the order it was asked of, never to the next one shown.
        confirm = '';
        reviewingSplit = false;
        return paint();
      }
    };
    host.oninput = e => {
      const t = e.target;
      if (t.matches('[data-bill]')) {
        const {id,bill} = t.dataset, k = kitchens().find(x=>x.id===id), held = check.typed[id] ||= {};
        if (bill==='emails') (held.emails ||= [...formOf(k).emails])[+t.dataset.i] = t.value;
        else held[bill] = t.value;
        const yes = t.form.querySelector('.bc-yes'), later = t.form.querySelector('.bc-later');
        if (yes) yes.disabled = waits(k);
        if (later) later.hidden = !canKeep(k);
        return;
      }
      if (t.matches('[data-find]')) {
        query = t.value;
        paint();
        return;
      }
      if (t.matches('[data-split]')) return checkSplits();
      fitBox(t);
      if (t.matches('[data-words]')) {
        draftOf(active()).words = t.value;
        return;
      }
      if (t.matches('[data-iv-words]')) {
        lot.words = t.value;
        $('[data-iv-sms]').href = 'sms:?&body='+encodeURIComponent(t.value);
        return;
      }
      if (t.matches('[data-amend]')) {
        const o = active(), d = draftOf(o), i = +t.dataset.amend;
        if (i<o.lines.length) d.values[i] = t.value;
        else d.add[i-o.lines.length].value = t.value;
        rewrite(d);
        return updateChange(o);
      }
      if (t.matches('[data-offer]')) {
        const o = active(), i = +t.dataset.offer, r = decisionsFor(o)[i];
        r.bad = !sound(o.lines[i],t.value);
        if (!r.bad) r.value = t.value;
        t.setAttribute('aria-invalid',String(r.bad));
        saveReview(o);
        return updateReview(o);
      }
      if (t.matches('[data-pack]')) {
        Object.assign(editsFor(active())[+t.dataset.pack],{value:t.value,checked:false});
        return updatePack();
      }
    };
    host.onsubmit = e => {
      e.preventDefault();
      const form = e.target;
      if (busy || !data) return;
      if (form.dataset.check) return saveCheck(form.dataset.check,!check.line.startsWith(form.dataset.check+' '));
      if (!modal) return;
      const s = data.stock[+form.dataset.stock], field = form.querySelector('input');
      const amount = otherUseAmount(s,field.value);
      modal.amount = field.value;
      if (!amount) {
        modal.error = isWeight(s.unit)?'Enter an amount up to '+s.free/1000+' '+s.unit+'.':'Enter a whole number up to '+Math.floor(s.free/1000)+'.';
        return paint();
      }
      const reason = modal.reason, name = stockName(s,data,source);
      return run({action:'other',row:s.row,unit:s.unit,week:s.week,amount,reason},()=>units(s,amount)+' '+esc(name)+' · '+reason,
        ()=>data.uses?.length?button('use-undo','Undo',`class="np-key" data-look="white" data-id="${esc(data.uses[0].id)}"`):'');
    };
    host.onclick = e => {
      const b = e.target.closest('[data-go]');
      if (popped && !e.target.closest('.np-or-menu')) { popped = ''; if (!b) return paint(); }
      if (!b || b.disabled || busy) return;
      const k = b.dataset.go, i = +b.dataset.i, o = active();
      if (k==='change') return startChange(o);
      if (k==='change-day') return startChange(o,'day');
      if (k==='pop-day') { popped = popped==='day' ? '' : 'day'; return paint(); }
      if (k==='pop-crop') {
        if (popped!=='crop') return openCrops(o);
        popped = '';
        return paint();
      }
      if (k==='to-day' || k==='to-time') {
        const d = draftOf(o), times = [...(data.delivery?.times || [])];
        if (o.time && !times.some(t=>same(t,o.time))) times.unshift(o.time);
        if (k==='to-day') d.day = b.dataset.day;
        else d.time = times[i];
        rewrite(d);
        if (k==='to-time' || !times.length) popped = '';
        return paint();
      }
      if (k==='add-line') {
        const d = draftOf(o), c = addable(o,d)[i];
        d.add.push(newLine(c,c.min));
        rewrite(d);
        popped = '';
        paint();
        return $(`[data-amend="${o.lines.length+d.add.length-1}"]`)?.focus();
      }
      if (k==='words') {
        const d = draftOf(o);
        Object.assign(d,{wording:true,words:d.words ?? wordsFor(o,changeOf(o))});
        paint();
        return $('[data-words]')?.focus();
      }
      if (k==='tell' || k==='untell') { draftOf(o).telling = k==='tell'; paint(); return top(); }
      if (k==='unchange-draft') {
        stopChange();
        return paint();
      }
      if (k==='save-text' || k==='save-told') return saveChange(o,k==='save-text');
      if (k==='undo-change') return run(undoChange,()=>esc(data.orders.find(x=>x.key===undoChange.key).name)+'’s order is back as it was');
      if (k==='cancel') { confirm = 'cancel'; popped = ''; paint(); return top(); }
      if (k==='cancel-yes') {
        undoCancel = structuredClone(o);
        stopChange();
        return run({action:'decline',key:o.key,buyer:o.buyer,year:o.season},()=>esc(o.name)+'’s order is canceled',nkey('undo-cancel','Undo','white'));
      }
      if (k==='undo-cancel') {
        const was = undoCancel, [first,...then] = restoring(was);
        selected = was.key;
        return run(first,()=>esc(was.name)+'’s order is back as it was','',then);
      }
      if (k==='days') return editDays();
      if (k==='refresh') return run({action:'list'});
      if (k==='choose') {
        reviewingSplit = false;
        groupWeek = confirm = '';
        return choose(b.dataset.key);
      }
      if (['orders','stock','bills','names'].includes(k)) {
        if (k==='names') names().look();
        tab = k;
        opened = false;
        lot.opened = billsOpen = false;
        confirmed = '';
        groupWeek = confirm = '';
        reviewingSplit = false;
        paint();
        return top();
      }
      if (k==='find') {
        finding = !finding;
        if (!finding) query = '';
        paint();
        return $('[data-find]')?.focus();
      }
      if (k==='bi') { selected = b.dataset.key; billsOpen = true; confirm = error = ''; paint(); return top(); }
      if (k==='bi-all') { allBills = true; return paint(); }
      if (k==='bi-order') return choose(b.dataset.key);
      if (k==='list' && tab==='bills') { billsOpen = false; paint(); return top(); }
      if (k==='list' && tab==='stock') { lot.opened = false; paint(); return top(); }
      if (k==='list') {
        if (o && changing===o.key && (draftOf(o).telling || confirm==='cancel')) {
          draftOf(o).telling = false;
          confirm = '';
          return paint();
        }
        opened = false;
        confirm = confirmed = '';
        paint();
        return top();
      }
      if (k==='earlier') { earlier = true; return paint(); }

      if (k==='no') {
        const r = decisionsFor(o)[i];
        r.value = String(o.lines[i].requested/1000);
        r.choice = denied(r) ? null : denials[0];
        delete r.bad;
        saveReview(o);
        return paint();
      }
      if (k==='deny-all') {
        const rows = decisionsFor(o), none = rows.every(denied);
        rows.forEach((r,j)=>{
          if (none) r.choice = null;
          else if (!denied(r)) Object.assign(r,{choice:denials[0],value:String(o.lines[j].requested/1000)});
          delete r.bad;
        });
        saveReview(o);
        return paint();
      }
      if (k==='reserve') return decide('reserve',{amounts:decisionsFor(o).map(offered),decisions:decisionsFor(o).map(r=>r.choice || 'approve'),fixed:reviewingSplit});
      if (k==='refuse') return decide('decline',{decisions:decisionsFor(o).map(r=>r.choice)});

      if (k==='tick') {
        editsFor(o)[i].checked = !editsFor(o)[i].checked;
        return updatePack();
      }
      if (k==='all') {
        editsFor(o).forEach(x=>{ x.checked = true; });
        return updatePack();
      }
      if (k==='pack') return decide('pack',{packed:crateDraft(o,editsFor(o)).amounts.map(amount=>({amount,loss:false}))});
      if (k==='retry') { selected = b.dataset.key || selected; return decide('retry'); }
      if (k==='decline') return decide('decline');
      if (k==='reopen') return reopen(b.dataset.key ? data.orders.find(x=>x.key===b.dataset.key) : o);
      if (k==='dispatch-yes') return decide('dispatch');
      if (k==='qb' || k==='qb-look') return books('qb');
      if (k==='bc-show') return showCheck(o.buyer);
      if (k.startsWith('bc-')) {
        const {id,line,who} = b.dataset;
        check.error = null;
        if (k==='bc-later') return saveCheck(id,false,true);
        if (k==='bc-replace') return tellBooks(id,{replace:true});
        if (k==='bc-again') return tellBooks(id);
        if (k==='bc-take' || k==='bc-no') return answerAsk(id,k==='bc-take');
        if (k==='bc-who') return tellBooks(id,{customer:who});
        if (k==='bc-people') return books('qb').then(q=>{ check.people = q?.people || null; check.open = id; if (q) modal = null; paint(); });
        if (k==='bc-more') (check.typed[id] ||= {}).emails = [...formOf(kitchens().find(x=>x.id===id)).emails,''];
        if (k==='bc-edit') Object.assign(check,{open:id,line:id+' '+line});
        if (k==='bc-cancel') { check.typed[check.line.split(' ')[0]] = {}; check.line = ''; }
        if (k==='bc-open' || k==='bc-fold') Object.assign(check,{open:k==='bc-open'?id:'',line:'',people:null});
        paint();
        const at = k==='bc-more' ? [...host.querySelectorAll(`[data-bill="emails"][data-id="${root.CSS.escape(id)}"]`)].at(-1) :
          k==='bc-edit' ? $(`[data-check="${root.CSS.escape(id)}"] .bc-l.on input`) : null;
        return at?.focus();
      }
      if (k==='qb-yes') return books('qb-company',{company:modal.qb.company});
      if (k==='qb-off') return books('qb-disconnect').then(q=>{ if (q) { modal = null; paint(); } });
      if (k==='qb-test') return books('qb-test');
      if (k==='ig-sure' || k==='ig-keep') { modal.sure = k==='ig-sure'; return paint(); }
      if (k==='qb-go') {
        const page = root.open('','_blank');
        return books('qb-connect').then(q=>{
          if (!q?.go) return page?.close();
          modal.away = true;
          if (page) page.location.replace(q.go);
          else root.location.assign(q.go);
          paint();
        });
      }
      if (k==='use-undo') {
        const u = data.uses?.find(x=>x.id===b.dataset.id);
        return u && run({action:'other-undo',use:u.id},()=>`${units(u,u.amount)} ${esc(stockName(u,data,source))} · back in Inventory`);
      }
      if (k==='pdf') return pdf(o);
      if (k==='bill-yes') return decide('invoice-send',{to:billing(o.buyer).emails,...(o.invoice?.mail?.state==='check' && {again:true})});
      if (k==='dispatch' || k==='back' || k==='bill') {
        confirm = k==='back' ? '' : k;
        paint();
        // The list of emails and the address can be tall: bring the press that sends clear of the bar below.
        if (k==='bill') $('.np-or-side')?.scrollIntoView?.({block:'center'});
        return;
      }

      if (k==='sharing') {
        shareWeek = o.week;
        tab = 'share';
        paint();
        return top();
      }
      if (k==='resetSplit') {
        const {g} = splits[i], shares = shareAvailable(g.parts,g.free,g.unit);
        host.querySelectorAll(`[data-split="${i}"]`).forEach((el,j)=>{ el.value = shares[j]/1000; });
        return checkSplits();
      }
      if (k==='reviewSplit') {
        checkSplits();
        if (b.disabled) return;
        reviewingSplit = true;
        fillSplit(data.orders.find(x=>x.key===b.dataset.key));
        return choose(b.dataset.key);
      }
      if (k==='review-group') {
        checkSplits();
        if (b.disabled) return;
        groupWeek = b.dataset.week;
        paint();
        return top();
      }
      if (k==='cancel-group') { groupWeek = ''; return paint(); }
      if (k==='save-group') {
        const week = groupWeek;
        const orders = weekOrders(week).map(x=>({key:x.key,buyer:x.buyer,year:x.season,amounts:allocation(x)}));
        groupWeek = '';
        tab = 'orders';
        return run({action:'reserve-group',week,orders},()=>orders.length+' orders approved. Pack each kitchen on its own.');
      }

      if (k==='harvest') {
        const {app,F} = source, week = b.dataset.week, product = b.dataset.row && productOf(app,F,{row:b.dataset.row,unit:b.dataset.unit}) || undefined;
        // a harvest counts for the orders of the week it is picked in
        if (week && localDay()<week) return void root.LRFUI.toast(`This is for the week of ${part(week,{month:'short',day:'numeric'})}. Its harvest is recorded in that week.`);
        // the amount still asked is written in only where the window is held to the crop it is asked of
        return root.LRFHarvestForm.open({product,week,amount:product && Number(b.dataset.need)/1000 || 0,saved:()=>{
          stale = true;
          app.sync()?.run?.('change');
        }});
      }
      if (k==='iv') {
        openLot(b.dataset.id,true);
        paint();
        return top();
      }
      if (k==='iv-who') { Object.assign(lot,{who:b.dataset.id,words:null,wording:false}); return paint(); }
      if (k==='iv-more') { lot.all = true; return paint(); }
      if (k==='iv-words') {
        Object.assign(lot,{wording:true,words:lotDetail(lotOf()).words});
        paint();
        return $('[data-iv-words]')?.focus();
      }
      if (k==='iv-add') return addLot(b.dataset.key);
      if (k==='use') {
        modal = {kind:'use',index:+b.dataset.index,reason:b.dataset.reason || 'Farm stand',amount:b.dataset.amount ? +b.dataset.amount/1000 : '',error:''};
        return paint();
      }
      if (k==='tile') {
        Object.assign(modal,{index:+b.dataset.index,amount:'',error:''});
        return paint();
      }
      if (k==='reason') {
        modal.reason = b.textContent;
        for (const x of host.querySelectorAll('[data-go="reason"]')) x.setAttribute('aria-pressed',String(x===b));
        return;
      }
      if (k==='mless' || k==='mmore') {
        return step(b.closest('form').querySelector('[data-amount]'),data.stock[modal.index].unit,k==='mmore');
      }
      if (k==='close') {
        shutModal();
        return;
      }
    };
    host.onkeydown = e => {
      if (e.key!=='Escape' || !popped) return;
      const was = popped;
      popped = '';
      paint();
      $(`[data-go="pop-${was}"]`)?.focus();
    };
    if (source) {
      // For the head over the page: which page is on, the order open where one column fits, and what its keys do.
      const act = go => host.onclick({target:{closest:s=>s==='[data-go]'?{dataset:{go}}:null}});
      Object.assign(source,{where:()=>({ready:!!data,tab:tab==='names'?'bills':['stock','bills'].includes(tab)?tab:'orders',names:tab==='names'?names():null,...(data && {aged:stockModel().old.length,toSend:root.LRFOrderBills.toSend(billsModel(),cash),books:!!data.quickbooks}),order:tab==='orders' && opened && active() ? {name:active().name,word:status(active())} :
        tab==='stock' && lot.opened && lotOf() ? {name:stockName(lotOf().slot,data,source),word:'Inventory'} :
        tab==='bills' && billsOpen && active() ? {name:active().name,word:active().invoice?.number ? 'Invoice '+active().invoice.number : 'Invoice'} : null}),
        show:act,back:()=>act('list'),record:()=>act('harvest'),
        days:editDays});
      source.notice = work => {
        const note = $('[data-changes]');
        if (note && data?.summary) note.hidden = !Object.keys(work).some(k=>work[k]!==data.summary[k]);
      };
      source.resume = () => {
        if (modal?.kind==='books' && modal.away) return books('qb');
        if (busy || confirm || changing || groupWeek || modal) return;
        return run({action:'list'});
      };
      // The book is read once the plan is in the cloud: the first time, and again after a harvest was recorded here.
      source.synced = () => {
        const waits = data ? stale && !modal && !confirm && !changing && !groupWeek && source.app.sync()?.chefBase?.()!==source.reviewed : true;
        if (!waits || busy || !source.app.sync()?.chefBase?.()) return;
        stale = false;
        run({action:'list'});
      };
      source.photos = drawPhotos;
    }
    host.innerHTML = '<p role="status">Checking restaurant orders…</p>';
    return run({action:'list'});
  }
  const api = {init,enabled,visible,open,today,lastBook,bookIsOld,readBook,wanted,mount,picksOf,soldAs,harvestOf,pickTotals,productOf,shareAvailable,splitBalance,
    deliveryDays,uncovered,crateDraft,splitStamp,
    stockName,otherUseConstraints,otherUseAmount,onHand,harvestSheet};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrders = api;
})(globalThis);
