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
  function harvestOf(app,F) {
    const eng = app.state.engine;
    const weekly = new Map();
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
      const week = d.toISOString().slice(0,10);
      const key = sku(h)+'|'+week;
      if (!weekly.has(key)) weekly.set(key,{row,sku:sku(h),unit:h.unit,week,picked:0});
      weekly.get(key).picked += Math.floor(h.marketable*1000+1e-7);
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
  function localDay() {
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date());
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

  function pickSources(app,F,g,today) {
    const age = (Date.parse(today)-Date.parse(g.week))/86400000;
    if (!(age >= 0 && age < 7)) return [];
    const eng = app.state.engine;
    const rows = F.kept(eng,{use:'commercial'}).rows.filter(r =>
      r.unit===g.unit && stockRow(eng,r)===g.row);
    if (rows.length!==1) return [];
    const r = rows[0], sources = new Map();
    for (const {p} of r.plantings) {
      if (p.date>today || F.useOf(eng,p).personal || !eng.bedOf(p.bedId)) continue;
      if (!app.harvestProducts(p).some(h=>h.unit===g.unit && h.thing===(r.thing||''))) continue;
      sources.set(p.id,{plantingId:p.id,thing:r.thing||'',unit:r.unit,
        label:app.bedLabel(eng.bedOf(p.bedId))+' · '+app.cropLabel(p)+' · '+p.date});
    }
    return [...sources.values()];
  }
  function savePick(app,F,g,choice,marketable,culls,id,today) {
    // Use the normal planner commit for undo, sync, planting locks and count validation.
    const found = pickSources(app,F,g,today).find(p=>p.plantingId===choice.plantingId &&
      p.thing===choice.thing && p.unit===choice.unit && p.label===choice.label);
    if (!found || ![marketable,culls].every(n=>Number.isFinite(n)&&n>=0&&n<=100000&&
      (F.counted(g.unit)?Number.isInteger(n):Math.abs(n*1000-Math.round(n*1000))<1e-7)) ||
      !(marketable+culls)) return false;
    const {plantingId,thing,unit} = found;
    return app.recordHarvest({id,plantingId,thing,unit,date:today,marketable,culls});
  }
  function visible(app) {
    const service = app.linkService?.();
    return !!service?.key && new URL(service.base).pathname === '/' && !!app.sync()?.chefOrigin?.();
  }
  // Phone and field capture share this confirmation. A draft never changes availability.
  function basketWeights(unit,amount,culls,basis) {
    if (!['total','marketable'].includes(basis)) return null;
    const scale = ['lb','oz'].includes(unit) ? 1000 : 1;
    const valid = n => Number.isFinite(n) && n>=0 && n<=100000 &&
      Math.abs(Math.round(n*scale)-n*scale)<1e-7;
    if (!valid(amount) || !valid(culls)) return null;
    const good = Math.round(amount*scale) - (basis==='total' ? Math.round(culls*scale) : 0);
    if (good<0 || (!good && !culls)) return null;
    return {marketable:good/scale,culls:Math.round(culls*scale)/scale};
  }
  function planStamp(source) {
    const app = source.app;
    return visible(app) && app.linkService().base===source.base && app.sync()?.chefBase?.() || null;
  }
  function basketDraft(source,g,choice,amount,culls,basis,id,today=localDay()) {
    const weights = basketWeights(g.unit,amount,culls,basis);
    if (!weights || !choice || !id || choice.unit!==g.unit) return null;
    const {week,row,unit} = g;
    return {id,base:source.base,stamp:planStamp(source),day:today,choice:{...choice},group:{week,row,unit},...weights};
  }
  function basketState(app,d) {
    const found = app.harvestEntries().filter(x=>x.id===d.id);
    if (!found.length) return 'draft';
    const h = found[0];
    const same = found.length===1 && h.plantingId===d.choice.plantingId && h.date===d.day &&
      stockRow(app.state?.engine,h)===d.group.row && (h.thing||'')===d.choice.thing &&
      h.unit===d.group.unit && h.marketable===d.marketable && h.culls===d.culls;
    return same ? 'local' : 'conflict';
  }
  function commitBasket(source,d,today=localDay()) {
    const {app,F} = source;
    const result = status => ({id:d.id,status});
    if (!d.id || !source.base || source.base!==d.base || app.linkService()?.base!==d.base) return result('conflict');
    const before = basketState(app,d);
    if (before!=='draft') return result(before);
    if (d.day!==today || !d.stamp || planStamp(source)!==d.stamp) return result('draft');
    try {
      savePick(app,F,d.group,d.choice,d.marketable,d.culls,d.id,today);
    } catch (error) {
      // An interrupted save can still have reached the local plan. Read back by ID.
      if (basketState(app,d)==='draft') throw error;
    }
    return result(basketState(app,d));
  }
  async function refreshBasket(source,d,read=input=>orderCall(source,input)) {
    const {app} = source;
    const pending = {id:d.id,status:'local'};
    if (source.base!==d.base || app.linkService()?.base!==d.base || basketState(app,d)!=='local') {
      return {id:d.id,status:'conflict'};
    }
    const stamp = planStamp(source);
    if (!stamp || stamp===d.stamp) return pending;
    const view = await read({action:'list'});
    if (planStamp(source)!==stamp || basketState(app,d)!=='local') return pending;
    const same = x => x.week===d.group.week && x.unit===d.group.unit && x.row===d.group.row;
    const entry = view.stock.find(same);
    const expected = harvestOf(app,source.F).find(same);
    if (!Number.isSafeInteger(view.revision) || !entry || entry.picked!==(expected?.picked ?? 0) ||
        (d.marketable>0 && !expected) || !Number.isSafeInteger(entry.free)) return pending;
    const g = pickTotals(view,source).find(same);
    return {id:d.id,status:'synced',stamp,revision:view.revision,view,
      free:entry.free,requested:g?.requested ?? 0,need:g?.need ?? Math.max(0,-entry.free)};
  }

  function enabled(app) {
    return root.self === root.top && visible(app) && app.sync()?.ordersEnabled?.() === true;
  }
  function open(app) {
    if (!enabled(app)) return;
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
    // On a phone the planner's own head stands over the orders, which are drawn again without it.
    const top = document.createElement('div');
    top.className = 'np np-orders-top';
    const head = () => top.replaceChildren(...(root.LRFParts.onPhone() ? [root.LRFParts.phoneHead('Orders'),root.LRFParts.phoneSides('orders')].filter(Boolean) : []));
    app.on('phone',head);
    let checking = false;
    let lastRead = 0;
    function counters(told) {
      work = told || null;
      const count = told?.pending || 0;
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
        const current = source = {app,F,base:app.linkService().base};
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
      }
    }
    app.on('view',()=>{
      const returning = source && app.state.view==='orders';
      sync();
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
    // Only a count read. Never re-render an open basket, a split or a packing form.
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
    basket:'<path d="M4 10h16l-1.6 9H5.6zM8 10l3-6M16 10l-3-6"/>',
    box:'<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 5h18v4H3zM10 13h4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    back:'<path d="M14 6l-6 6 6 6"/>',
    off:'<path d="M7 7l10 10M17 7L7 17"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    print:'<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/>',
    pin:'<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    right:'<path d="M9 6l6 6-6 6"/>',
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
    return {orders,waiting:view.orders.filter(o=>o.day===day && o.state==='pending'),
      rows:[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name))};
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
    host.classList.add('fo');
    let data, selected, busy = false, error = '', confirmed = '', confirm = '', timer;
    let tab = 'orders', query = '', finding = false, earlier = false, sheetDay = '', stockWeek = '';
    // Where one column fits, the list and the open order take turns.
    let modal = null, waiting = null, opened = false;
    const check = {open:'',line:'',typed:{},error:null,people:null};
    const $ = s => host.querySelector(s);
    // To the top of the orders: past the billing check, where it stands over them.
    const top = () => {
      const page = host.closest('.view-orders'), over = $('.bc');
      if (page) page.scrollTo(0,over?.offsetHeight ? page.scrollTop+over.getBoundingClientRect().bottom-page.getBoundingClientRect().top-parseFloat(root.getComputedStyle(page).paddingTop) : 0);
    };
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
    // One line for a crop everywhere on this page: photo, name with what matters now under it, amount, money, one control.
    const row = (l,{under='',amount='',money='',act='',cls=''}) => `<div class="fo-ln ${cls}">${pic(l,40)}<div class="fo-nm"><b>${esc(l.name)}</b><small>${l.variety?esc(l.variety)+' · ':''}${cash(l.cents)}/${esc(l.unit)}</small>${under}</div>
      <div class="fo-q">${amount}</div><div class="fo-am">${money}</div>${act}</div>`;
    const box = (l,attrs,label,value,max) => `<input ${attrs} type="number" inputmode="${isWeight(l.unit)?'decimal':'numeric'}" min="0" max="${max/1000}" step="${isWeight(l.unit)?'0.001':'1'}" aria-label="${label} ${esc(l.name)}, ${esc(l.unit)}" value="${esc(value)}">`;
    // What is in hand for a line and what is left to pick, said once.
    const supply = (l,have,n,late) => have>=n ? '<span class="good">on hand</span>' :
      `<span ${late?'class="late"':''}>${have?units(l,have)+' on hand, ':''}pick ${units(l,n-have)}</span>`;
    const status = o => o.state==='pending' ? ['To review','late'] : o.state==='reserved' ? ['Approved','amber'] :
      o.state==='declined' ? ['Declined','off'] : o.dispatchedAt ? ['Out for delivery','good'] : ['Ready','good'];
    function head(o) {
      const [word,tone] = status(o);
      return `<header>${button('list',icon('back'),'class="fo-back" aria-label="All orders"')}<div><h3>${esc(o.name)}</h3>
          <p><span class="fo-dot ${tone}">${word}</span> <span>${date(o.day)}</span> <span>#${esc(o.key.slice(0,4).toUpperCase())}</span></p></div>
        ${data.reopen && ['reserved','declined'].includes(o.state) && !(confirmed && undoKey===o.key)?button('reopen','Undo',`aria-label="Undo: put ${esc(o.name)} back in review"`):''}</header>
        ${o.note?`<p class="fo-note">“${esc(o.note)}”</p>`:''}`;
    }

    // ---- Orders ----
    const finished = o => o.day<localDay() && (o.state==='declined' || !!o.dispatchedAt);
    function listed() {
      const rank = {pending:0,reserved:1,final:2,declined:3};
      const q = query.trim().toLowerCase();
      return data.orders.filter(o=>(!q || (o.name+' '+o.lines.map(l=>l.name).join(' ')).toLowerCase().includes(q)))
        .sort((a,b)=>a.day.localeCompare(b.day) || rank[a.state]-rank[b.state] || a.name.localeCompare(b.name));
    }
    function tag(o) {
      if (o.state==='pending') return ['Review','late'];
      if (o.state==='reserved') return ['Pack','amber'];
      if (o.state==='declined') return ['Declined','off'];
      if (o.invoice?.state==='check') return ['Check invoice','late'];
      return [o.dispatchedAt?'Sent':'Ready','good'];
    }
    const part = (day,o) => new Date(day+'T12:00:00').toLocaleDateString('en-US',o);
    // A photo with its amount says a crop; the unit is written only where it is a weight.
    const crop = l => `<span class="fo-crop" title="${esc(l.name)}">${pic(l,24)}${(l.final ?? (holdOf(l) || l.requested))/1000}${isWeight(l.unit)?' '+esc(l.unit):''}</span>`;
    function orderList() {
      const all = listed();
      const past = query || earlier ? [] : all.filter(finished);
      const rows = all.filter(o=>!past.includes(o));
      const days = [...new Set(rows.map(o=>o.day))];
      return `<section class="fo-card fo-list">
        ${finding?`<input type="search" class="fo-find" data-find placeholder="Kitchen or crop" aria-label="Search orders" value="${esc(query)}">`:''}
        ${days.map((d,k)=>{
          const own = rows.filter(o=>o.day===d);
          return `<div class="fo-day"><b>${date(d)}</b><small>${own.length} ${own.length===1?'order':'orders'} · ${cash(own.reduce((n,o)=>n+total(o),0))}</small>${k?'':button('find',icon('search'),`aria-label="Search orders" aria-expanded="${finding}"`)}</div>
          ${own.map(o=>{
            const [word,tone] = tag(o);
            return `<button type="button" class="fo-order" data-go="choose" data-key="${esc(o.key)}" aria-pressed="${o.key===selected}">
              <b>${esc(o.name)}</b><b>${cash(total(o))}</b>
              <span class="fo-crops">${o.lines.map(crop).join('')}</span><span class="fo-dot ${tone}">${word}</span></button>`;
          }).join('')}`;
        }).join('') || `<p class="fo-none">No orders match. ${button('find','Clear search')}</p>`}
        ${past.length?button('earlier','Show '+past.length+' earlier','class="fo-more"'):''}</section>`;
    }
    // Every line starts as the kitchen asked. The grower changes an amount, or takes a crop off; the rest is approved as it stands.
    function review(o) {
      const rows = decisionsFor(o), wants = rows.map(offered);
      const have = onHand(data,o,wants);
      const bad = rows.some(r=>r.bad), none = rows.every(denied);
      const sum = o.lines.reduce((n,l,i)=>n+line(l,wants[i]),0);
      const unpicked = [...new Set(o.lines.filter((l,i)=>wants[i]>have[i]).map(l=>l.name))].join(', '), short = !!unpicked;
      const share = !reviewingSplit && shortGroups(o.week).some(g=>g.parts.length>1 && g.parts.some(p=>p.key===o.key));
      return `<section class="fo-card fo-det" data-panel>${head(o)}
        ${reviewingSplit?'<p class="fo-note">These amounts are this kitchen’s share of a short harvest.</p>':''}
        <div class="fo-grid fo-rv">${o.lines.map((l,i)=>{
          const r = rows[i], off = denied(r), n = wants[i];
          return row(l,{cls:off?'no':'',
            under:off?`<select data-why="${i}" aria-label="What the chef will see for ${esc(l.name)}">${denials.map(d=>`<option ${d===r.choice?'selected':''}>${d}</option>`).join('')}</select>`:`<small data-live="av${i}">${r.bad?'':supply(l,have[i],n)}</small>`,
            amount:off?`<s>${l.requested/1000}</s><small></small>`:`${box(l,`data-offer="${i}"`,'Approve',r.value,l.requested)}<small data-live="of${i}">${r.bad?`<span class="late">up to ${l.requested/1000}</span>`:n!==l.requested?'of '+l.requested/1000:''}</small>`,
            money:`<span data-live="am${i}">${off?'—':r.bad?'—':cash(line(l,n))}</span>`,
            act:button('no',icon(off?'refresh':'off'),`class="fo-act" data-i="${i}" aria-pressed="${off}" aria-label="${off?'Put back':'Deny'} ${esc(l.name)}" title="${off?'Put back':'Deny'}"`)});
        }).join('')}</div>
        <footer data-live="foot">${share?`<p>There is not enough picked for every kitchen. ${button('sharing','Share the short harvest')}</p>`:''}
          ${reviewingSplit && short?`<p class="late">A shared order is held from what is picked. Harvest ${esc(unpicked)} first, or deny it.</p>`:''}
          <div class="fo-foot">${button('deny-all',none?'Put all back':'Deny all','class="big quiet"')}
          ${button(none?'refuse':'reserve',none?'Decline order':'<span>Approve · <span id="fo-total">'+cash(sum)+'</span></span>',`class="big main grow" ${bad || (reviewingSplit && short)?'disabled':''}`)}</div></footer></section>`;
    }
    // Typing an amount changes the figures round it, never the box itself.
    function updateReview(o) {
      const next = root.document.createElement('template');
      next.innerHTML = review(o);
      for (const node of next.content.querySelectorAll('[data-live]')) $(`[data-live="${node.dataset.live}"]`)?.replaceWith(node);
    }
    function packing(o) {
      const edits = editsFor(o), live = o.lines.filter(holdOf).length;
      return `<section class="fo-card fo-det" data-panel>${head(o)}
        <div class="fo-grid fo-pk">${o.lines.map((l,i)=>holdOf(l) ? row(l,{
            under:`<small data-hand="${i}"></small>`,
            amount:box(l,`data-pack="${i}"`,'Packed',edits[i].value,holdOf(l))+`<small data-of="${i}"></small>`,
            money:`<span id="fo-value-${i}"></span>`,
            act:button('tick','',`class="fo-act fo-tick" data-checked="${i}" data-i="${i}"`)}) :
          row(l,{cls:'no',under:`<small>Denied${l.reservationReason?' · '+esc(l.reservationReason):''}</small>`,amount:`<s>${l.requested/1000}</s><small></small>`,money:'—',act:'<span></span>'})).join('')}</div>
        <footer><p class="late" id="fo-hint" role="status"></p>
          ${data.mode==='off' && live?`<p class="fo-note">Finish packing opens when QuickBooks is connected. ${data.quickbooks?button('qb','Connect'):''}</p>`:''}
          <div class="fo-foot">${data.reopen?'':button('decline','Decline','class="big quiet red"')}${button('all','Tick all','class="big"')}
          ${button('pack','<span><span id="fo-count"></span> · <span id="fo-total"></span></span>','class="big main grow fo-fill"')}</div></footer></section>`;
    }
    // Typing changes these figures in place, so a press on Finish packing is never lost to a redraw.
    function updatePack() {
      const o = active();
      if (tab!=='orders' || o?.state!=='reserved' || !$('[data-pack]')) return;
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
        $(`#fo-value-${i}`).textContent = n===null ? '—' : cash(line(l,n));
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
      $('#fo-count').textContent = open ? 'Finish packing' : done+' of '+live+' packed';
      $('[data-go="pack"]').style.setProperty('--done',(live?done/live*100:0)+'%');
      $('[data-go="all"]').disabled = !can;
      $('#fo-hint').innerHTML = hint;
      $('#fo-total').textContent = draft.amount===null ? '—' : cash(draft.amount);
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
      return `<div class="fo-inv"><div><b>Invoice${j?.number?' '+esc(j.number):''}</b><small>${word}</small></div>
        ${j?.state==='check' && !j.id && data.mode!=='off'?button('retry','Retry same invoice'):''}
        ${j?.id && data.quickbooks?button('pdf','<span><span class="fo-wide">View </span>PDF</span>','aria-label="View the invoice PDF"'):''}
        ${made && data.quickbooks && !practice && m?.state!=='sent' && !asks?b.checked?button('bill','Send'+(m?' again':'')):button('bc-show','Check email and address'):''}
        ${m?.state==='sent'?`<div class="ig-to">${line1('mail',m.to.split(', ').map(esc).join('<br>'))}</div>`:''}
        ${asks?`<div class="fo-ask"><div class="ig-to"><b>Send this invoice to</b>${line1('mail',to.map(esc).join('<br>'))}
          ${line1('pin',[b.business,...b.address].map(esc).join('<br>'))}
          <span>${button('bc-show','Change','class="txt"')}</span></div>${button('back','Not yet','class="big"')}${button('bill-yes','Send','class="big main grow"')}</div>`:''}</div>`;
    }
    function ready(o) {
      const off = o.state==='declined';
      const next = !off && data.orders.filter(x=>x.state==='reserved').sort((a,b)=>Number(b.day===o.day)-Number(a.day===o.day) || a.day.localeCompare(b.day))[0];
      const heldUp = !off && uncovered(data,source).some(s=>s.orders.includes(o));
      const j = o.invoice;
      const leave = o.dispatchedAt ? '<span class="fo-dot good">Left the farm</span>' :
        heldUp ? button('stock','Check uncovered stock','class="big grow"') :
        confirm==='dispatch' ? `<p>Has it left the farm? The chef will see “On the way”.</p>${button('back','Not yet','class="big"')}${button('dispatch-yes','Yes, on the way','class="big main grow"')}` :
        button('dispatch',icon('truck')+'Start delivery','class="big main grow"');
      return `<section class="fo-card fo-det" data-panel>${head(o)}
        <div class="fo-grid">${o.lines.map(l=>{
          const n = off ? 0 : l.final, why = off ? l.declineReason || 'Declined' : n ? '' : l.reservationReason || 'Not sent';
          return row(l,{cls:n?'':'no',under:why?`<small>${esc(why)}</small>`:'',amount:n?`<b>${n/1000}</b><small class="late">${n<l.requested?'of '+l.requested/1000:''}</small>`:`<s>${l.requested/1000}</s><small></small>`,money:cash(line(l,n)),act:'<span></span>'});
        }).join('')}</div>
        <div class="fo-final"><b>${off?'No charge':'Final total'}</b><b id="fo-total">${cash(total(o))}</b></div>
        ${off?'':`${invoiceRow(o)}
        <footer><div class="fo-foot">${leave}${next && !confirm?button('choose',`<span>Next<span class="fo-wide">: ${esc(next.name)}</span></span>`,`class="big" data-key="${esc(next.key)}" aria-label="Pack ${esc(next.name)} next"`):''}</div></footer>`}</section>`;
    }
    function ordersTab() {
      const o = active();
      if (!data.orders.length) return '<section class="fo-card fo-none"><h3>No orders yet</h3><p>A kitchen’s order arrives here when its chef sends one.</p></section>';
      return `<div class="fo-two" ${opened?'data-opened':''}>${orderList()}${!o?'':o.state==='pending'?review(o):o.state==='reserved'?packing(o):ready(o)}</div>`;
    }

    // ---- Harvest sheet ----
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
            `The shares set for ${g.name} are more than what is left. On the harvest sheet, reduce them or press Share in proportion.` :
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
    function chosenDay(days) {
      const d = days.find(x=>x.day===sheetDay) || days.find(x=>x.day>=localDay() && x.sent!==x.orders.length) ||
        days.filter(x=>x.sent!==x.orders.length).pop() || days[days.length-1];
      if (d) sheetDay = d.day;
      return d;
    }
    /** Delivery days gone by that were never all sent: the sheet does not open on them, so they are named. */
    function unsent(days,shown) {
      const old = days.filter(x=>x!==shown && x.day<localDay() && x.sent!==x.orders.length).map(x=>date(x.day));
      if (!old.length) return '';
      const more = old.length>3 ? ` and ${old.length-3} earlier` : '';
      return `<p class="fo-note">Not marked as sent: ${old.slice(-3).join('; ')}${more}.</p>`;
    }
    function sheetTab() {
      if (groupWeek) return weeklyReview();
      const days = deliveryDays(data), d = chosenDay(days);
      splits = [];
      if (!d) return '<section class="fo-card fo-none">No deliveries yet. Approved orders are listed here by day.</section>';
      const {orders,waiting:pending,rows} = harvestSheet(data,d.day);
      return `<div class="fo-bar"><select data-set="sheet" aria-label="Delivery date">${days.map(x=>`<option value="${x.day}" ${x===d?'selected':''}>${date(x.day)}</option>`).join('')}</select>
          ${pending.length?button('choose',`<span class="fo-dot late">${pending.length} still to review</span>`,`class="quiet fo-wait" data-key="${esc(pending[0].key)}"`):''}
          ${rows.length?button('print',icon('print')+'<span>Print</span>','aria-label="Print"'):''}</div>
        ${unsent(days,d)}${rows.length?`<div class="fo-card fo-table"><table><thead><tr><th>Crop</th><th class="t">To pick</th>${orders.map(o=>`<th class="k">${esc(o.name)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r=>`<tr><td><span class="fo-prod">${pic(r,40)}<span><b>${esc(r.name)}</b><small class="fo-for">${r.cells.map((c,k)=>c.amount?`<span>${esc(orders[k].name)} <b>${c.amount/1000}</b></span>`:'').filter(Boolean).join(' ')}</small></span></span></td>
            <td class="t"><span class="fo-need"><span><b class="${r.need?'late':'good'}">${units(r,r.need || r.total)}</b>${r.need && r.need<r.total?`<small>of ${r.total/1000}</small>`:''}</span>
              ${r.need?button('harvest',icon('plus'),`class="fo-act late" data-row="${esc(r.row)}" data-unit="${esc(r.unit)}" data-week="${r.week}" data-need="${r.need}" title="Record harvest" aria-label="Record harvest of ${esc(r.name)}, ${units(r,r.need)} to pick"`):`<span class="fo-ok" role="img" aria-label="Picked">${icon('check')}</span>`}</span></td>
            ${r.cells.map(c=>`<td class="k">${c.amount?units(r,c.amount)+(c.names.length?`<small>${c.names.map(esc).join(', ')}</small>`:''):'<i>–</i>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <div class="fo-mid">${button('packday','Open approved orders','class="big"')}</div>`:'<section class="fo-card fo-none">Nothing approved for this day yet.</section>'}
        ${sharing(d.week ?? mondayOf(d.day))}`;
    }
    function printSheet() {
      const {orders,rows} = harvestSheet(data,sheetDay);
      let sheet = document.getElementById('printSheet');
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'printSheet';
        document.body.append(sheet);
      }
      sheet.innerHTML = `<div class="fo-paper"><h1>Harvest sheet · ${date(sheetDay)}</h1><table><thead><tr><th>Crop</th><th>Total</th><th>Still to pick</th>${orders.map(o=>`<th>${esc(o.name)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td><b>${units(r,r.total)}</b></td><td>${r.need?units(r,r.need):'Picked'}</td>${r.cells.map(c=>`<td>${c.amount?units(r,c.amount)+(c.names.length?'<br><small>'+c.names.map(esc).join(', ')+'</small>':''):'–'}</td>`).join('')}</tr>`).join('')}</tbody></table>
        ${orders.filter(o=>o.note).map(o=>`<p><b>${esc(o.name)}:</b> ${esc(o.note)}</p>`).join('')}</div>`;
      document.body.classList.add('printing');
      const done = () => { document.body.classList.remove('printing'); root.removeEventListener('afterprint',done); };
      root.addEventListener('afterprint',done);
      try { root.print(); } catch { error = 'Printing is not available in this view.'; paint(); }
      setTimeout(done,1500);
    }

    // ---- Inventory ----
    function deficits() {
      return uncovered(data,source).map(s=>`<section class="fo-deficit"><b>${esc(s.name)} · ${units(s,-s.free)} more promised than picked</b>
        <small>Week of ${date(s.week)}. Check the picks and other use recorded. Orders and invoices have not changed.</small>
        ${s.orders.length?`<div class="fo-row fo-wrap">${s.orders.map(o=>button('choose',esc(o.name),`data-key="${esc(o.key)}"`)).join('')}</div>`:''}</section>`).join('');
    }
    const weekRows = week => data.stock.filter(s=>s.week===week).map(s=>({...s,index:data.stock.indexOf(s),name:stockName(s,data,source)}))
      .sort((a,b)=>a.name.localeCompare(b.name));
    function stockTab() {
      const weeks = [...new Set(data.stock.map(s=>s.week))].sort(), now = mondayOf(localDay());
      if (!weeks.includes(stockWeek)) stockWeek = weeks.find(w=>w>=now) || weeks[weeks.length-1] || '';
      if (!stockWeek) return '<section class="fo-card fo-none">Nothing picked or ordered yet.</section>';
      const label = 'Week of '+part(stockWeek,{month:'short',day:'numeric'});
      return `<div class="fo-bar">${weeks.length>1?`<select data-set="week" aria-label="Week">${weeks.map(w=>`<option value="${w}" ${w===stockWeek?'selected':''}>Week of ${part(w,{month:'short',day:'numeric'})}</option>`).join('')}</select>`:`<b>${label}</b>`}
        </div><section class="fo-card fo-stock">${weekRows(stockWeek).map(s=>{
          const need = s.needed || 0, free = Math.max(0,s.free), all = Math.max(1,s.out+s.held+s.other+free+need);
          const parts = [['a',s.out,'sent'],['p',s.held,'promised'],['o',s.other,'other use'],['f',free,'free'],['h',need,'to pick']].filter(x=>x[1]);
          return `<div class="fo-iv" data-stock-row="${esc(s.row)}">${pic(s,40)}<div class="fo-nm"><b>${esc(s.name)}</b> <small>${units(s,s.picked)} picked</small></div>
            <div class="fo-mt"><div class="fo-meter" aria-hidden="true">${parts.map(([c,n])=>`<i class="${c}" style="width:${n/all*100}%"></i>`).join('')}</div>
            <div class="fo-key">${parts.map(([c,n,t])=>`<span data-part="${c}" ${c==='h'?'class="late"':''}><i class="${c}"></i><b>${n/1000}</b> ${t}</span>`).join('')}</div></div>
            ${Number(otherUseConstraints(s).max)>0?button('use','Use',`data-index="${s.index}" title="Farm stand, donation, spoilage or farm use" aria-label="Other use of ${esc(s.name)}"`):'<span></span>'}
            ${button('harvest',icon('plus'),`class="fo-act ${need?'late':''}" data-row="${esc(s.row)}" data-unit="${esc(s.unit)}" data-week="${s.week}" data-need="${need}" title="Record harvest" aria-label="Record harvest of ${esc(s.name)}"`)}</div>`;
        }).join('')}</section>`;
    }

    // ---- the two forms: a harvest by bed, and other use ----
    function openPick(week,row,unit,need) {
      const rows = weekRows(week);
      const s = rows.find(x=>x.row===row && x.unit===unit) || rows[0];
      modal = {kind:'pick',week,error:''};
      if (!s) return;
      const g = {week,row:s.row,unit:s.unit,name:s.name};
      Object.assign(modal,{g,need,options:source?.F ? pickSources(source.app,source.F,g,localDay()) : [],id:crypto.randomUUID(),draft:null});
    }
    const tiles = rows => `<div class="fo-tiles">${rows.map(s=>`<button type="button" data-go="tile" data-row="${esc(s.row)}" data-unit="${esc(s.unit)}" data-index="${s.index}" data-need="${s.needed || 0}"
      aria-pressed="${modal.kind==='use'?s.index===modal.index:s.row===modal.g?.row && s.unit===modal.g?.unit}">${pic(s,56)}<small>${esc(s.name)}</small></button>`).join('')}</div>`;
    const stepper = (unit,attrs,value) => `<div class="fo-step xl">${button('mless','−','aria-label="Less"')}<label><input type="number" ${attrs} value="${value}"><span>${unitName(unit)}</span></label>${button('mmore','+','aria-label="More"')}</div>`;
    function pickForm() {
      const {g,options} = modal;
      const age = (Date.parse(localDay())-Date.parse(modal.week))/86400000;
      const cancel = button('close','Cancel','class="big"');
      if (!g || !options.length) return `${g?tiles(weekRows(modal.week)):''}<p>${age<0?'Record this harvest during its delivery week.':age>=7?'This week is past. Check its harvest log in Tasks.':
        g?'No bed on the plan has '+esc(g.name)+' to pick this week.':'No crop has been ordered or picked this week.'}</p>
        <div class="fo-foot">${cancel}${age>=0?button('record-task','Record harvest in Tasks','class="big grow"'):''}</div>`;
      const step = source.F.counted(g.unit) ? 1 : 0.001;
      return `${tiles(weekRows(modal.week))}<form data-pick="0" novalidate>
        <label>Bed and planting<select data-bed required><option value="">Choose a bed</option>${options.map((p,j)=>`<option value="${j}" ${options.length===1?'selected':''}>${esc(p.label)}</option>`).join('')}</select></label>
        ${stepper(g.unit,`data-amount inputmode="decimal" required min="0" max="100000" step="${step}" aria-label="Amount picked"`,modal.need?modal.need/1000:'')}
        <div class="fo-halves"><label>Amount entered is<select data-basis><option value="marketable">Marketable only</option><option value="total">Total, culls included</option></select></label>
          <label>Culls (${esc(g.unit)})<input type="number" inputmode="decimal" required min="0" max="100000" step="${step}" value="0"></label></div>
        <p role="status"></p>
        <div class="fo-foot">${cancel}<button type="submit" class="big main grow">Review basket</button></div></form>`;
    }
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
      return `<form class="bc-c" data-check="${esc(k.id)}" novalidate><h3>${c.checked?button('bc-fold',esc(k.name)+icon('right'),`${id} aria-expanded="true"`):esc(k.name)}</h3>
        ${line('mail',c.emails.length?'Invoices are emailed to':'No email for invoices yet','emails',c.emails.map(esc).join('<br>'),
          f.emails.map((e,i)=>billBox(k,'emails',i?'Another email':'Email',e,`data-i="${i}" type="email" inputmode="email" placeholder="name@restaurant.com"`)).join('')+
          (c.emails.length && f.emails.length<5?button('bc-more','Add another email',`${id} class="txt"`):''))}
        ${line('pin',c.place?'Mailing address on the invoice':'No mailing address on the invoice yet','place',[c.business,...c.address].map(esc).join('<br>'),
          billBox(k,'business','Business name',f.business)+billBox(k,'street','Street or PO box',f.street,'placeholder="Street or PO box"')+
          `<div class="bc-three">${billBox(k,'town','Town',f.town,'placeholder="Town"')}${billBox(k,'state','State',f.state,'maxlength="2"')}${billBox(k,'zip','ZIP',f.zip,'placeholder="ZIP" inputmode="numeric" maxlength="10"')}</div>`)}
        ${books}${check.error?.id===k.id?`<p class="late" role="alert">${esc(check.error.text)}</p>`:''}
        ${editing(k)?'':`<button type="submit" class="main bc-yes" data-yes="${esc(k.id)}" ${waits(k)?'disabled':''}>${icon('check')}${open.emails || open.place?'Save, both are right':'Yes, both are right'}</button>${open.emails || open.place?button('bc-later','Save, not checked yet',`${id} class="txt bc-later" ${canKeep(k)?'':'hidden'}`):''}`}</form>`;
    }
    function checkRow(k) {
      const c = billing(k.id), day = c.checked && new Date(c.checked+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
      const note = {differs:'QuickBooks has something else',later:'QuickBooks has not answered',ask:'Which customer in QuickBooks?'}[c.books?.state];
      return `<button type="button" class="bc-r" data-go="bc-open" data-id="${esc(k.id)}"><span class="${day?'ok':'no'}">${day?icon('check'):''}</span><span class="t"><b>${esc(k.name)}</b>
        <small>${day?`${c.emails.map(esc).join('<br>')}<br>${esc(c.place.street)}, ${esc(c.place.town)} · <span class="day">checked ${day}</span>${note?`<br><span class="late">${note}</span>`:''}`:'Not checked yet'}</small></span>${icon('right')}</button>`;
    }
    function billingCheck() {
      const all = data.billing && data.billingRevision!==undefined ? kitchens() : [], done = all.filter(k=>billing(k.id).checked).length;
      if (!all.length) return '';
      const open = openCards(all);
      return `<section class="bc" aria-label="Where invoices go">${done<all.length?`<div class="bc-h"><h2>Do invoices go here?</h2><small>${done} of ${all.length} checked</small></div>`:''}
        ${all.map(k=>open.has(k.id)?checkCard(k):checkRow(k)).join('')}</section>`;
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
    // From an invoice: that kitchen's card, in view.
    function showCheck(id) {
      Object.assign(check,{open:id,line:'',error:null});
      confirm = '';
      opened = false;
      tab = 'orders';
      paint();
      $(`[data-check="${root.CSS.escape(id)}"]`)?.scrollIntoView?.({block:'start'});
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
    function editPick(form) {
      if (!modal?.draft) return;
      modal.draft = null;
      form.querySelector('[role="status"]').textContent = '';
      form.querySelector('[type="submit"]').textContent = 'Review basket';
    }
    function capturePick(form) {
      const select = form.querySelector('[data-bed]');
      const choice = select.value==='' ? null : modal.options[+select.value];
      const [n,c] = [...form.querySelectorAll('input')].map(x=>x.valueAsNumber);
      const note = form.querySelector('[role="status"]');
      const draft = basketDraft(source,modal.g,choice,n,c,form.querySelector('[data-basis]').value,modal.id,localDay());
      if (!draft) {
        note.textContent = choice?'Check both amounts. Culls cannot exceed the total.':'Choose the bed it came from.';
        return;
      }
      if (!modal.draft || JSON.stringify(modal.draft)!==JSON.stringify(draft)) {
        modal.draft = draft;
        const amount = x=>units(modal.g,Math.round(x*1000));
        note.innerHTML = esc(choice.label)+' · '+amount(draft.marketable)+' good · '+amount(draft.culls)+' culled.';
        form.querySelector('[type="submit"]').textContent = 'Save basket';
        return;
      }
      let saved;
      try {
        saved = commitBasket(source,draft,localDay());
      } catch {
        note.textContent = 'Save uncertain. Check the harvest log before entering this basket again.';
        return;
      }
      if (saved.status!=='local') {
        note.textContent = saved.status==='draft'?'Not saved. Check sync and the planting first.':
          'Check this basket in the harvest log. Its saved amounts or planting differ.';
        return;
      }
      waiting = draft;
      modal = null;
      error = confirmed = '';
      paint();
      top();
      source.app.sync()?.run?.('change');
    }
    async function checkBasket(quiet) {
      if (busy || !waiting) return;
      busy = true;
      host.inert = true;
      if (!quiet) error = '';
      try {
        const result = await refreshBasket(source,waiting,call);
        if (result.status==='synced') {
          data = result.view;
          error = '';
          dropReviews();
          settleTicks();
          reconcileSplits();
          const g = waiting.group;
          const short = data.stock.find(s=>s.week===g.week && s.row===g.row && s.unit===g.unit)?.needed || 0;
          say(units(g,Math.round(waiting.marketable*1000))+' saved. '+(short?units(g,short)+' still to pick for approved orders.':
            result.need>0?'Approved orders are covered.':'The week is covered.'));
          waiting = null;
        } else if (result.status==='conflict') {
          waiting = null;
          error = 'The harvest record changed. Check the original entry and refresh orders.';
        } else if (!quiet) error = 'Sync is still pending. Do not enter this basket again.';
      } catch {
        if (!quiet) error = 'Could not refresh orders. Check sync and try again.';
      } finally {
        busy = false;
        host.inert = false;
        paint();
      }
    }

    // ---- the page ----
    // One answer, in the page and over no control. It stands until the next press that does something.
    let undoKey = '';
    function say(text,undo='') {
      confirmed = text;
      undoKey = undo;
    }
    function answer() {
      if (!confirmed) return '';
      const next = undoKey && listed().find(o=>o.state==='pending' && o.key!==undoKey);
      return `<div class="fo-say" role="status"><span>${confirmed}</span>${undoKey && data.reopen?button('reopen','Undo',`data-key="${esc(undoKey)}"`):''}
        ${next?button('choose',`<span>Next<span class="fo-wide">: ${esc(next.name)}</span></span>`,`data-key="${esc(next.key)}" aria-label="Review ${esc(next.name)} next"`):''}</div>`;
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
      const at = focus && (focus.id ? '#'+focus.id : ['go','i','key','row','unit','pack','why','set','find','id','bill','line','yes','bcust','item'].filter(k=>focus.dataset?.[k]!==undefined)
        .map(k=>`[data-${k}="${root.CSS.escape(focus.dataset[k])}"]`).join(''));
      const errorBar = error ? `<p class="fo-warn" role="status">${esc(error)}</p>` : '';
      if (waiting) {
        host.innerHTML = `<section class="fo-card fo-det"><h3>Basket saved on this device</h3>
          <p>${esc(waiting.choice.label)}</p>
          <p>${units(waiting.group,Math.round(waiting.marketable*1000))} good · ${units(waiting.group,Math.round(waiting.culls*1000))} culled</p>
          <small>Waiting for Cloud sync. Orders open again as soon as it is confirmed.</small>
          ${errorBar}<div class="fo-foot">${button('refresh','Check now','class="big main grow"')}</div></section>`;
        return;
      }
      if (!data) {
        host.innerHTML = errorBar+button('refresh','Refresh orders');
        return;
      }
      const pending = data.orders.filter(o=>o.state==='pending').length;
      const tabs = [['orders','cal','Orders'],['sheet','basket','Harvest sheet'],['stock','box','Inventory']];
      const mail = data.mail ? (data.mail.ready?'Farm email on':'Farm email waiting for sender')+(data.mail.pending?' · '+data.mail.pending+' queued':'')+(data.mail.review?' · '+data.mail.review+' need review':'') : '';
      host.innerHTML = `<h2 class="fo-sr">Restaurant orders</h2>
        <div class="fo-top"><nav class="fo-tabs" aria-label="Orders">${tabs.map(([k,i,t])=>button(k,icon(i)+t+(k==='orders' && pending?`<em>${pending}</em>`:''),`aria-pressed="${tab===k}"`)).join('')}</nav>
          ${button('harvest',icon('plus')+'Harvest','class="main" aria-label="Record harvest"')}</div>
        <p class="fo-result" role="status" data-changes hidden>Orders changed. ${button('refresh','Refresh')}</p>
        ${tab==='orders'?billingCheck():''}${modal?'':errorBar}${answer()}${deficits()}
        ${tab==='orders'?ordersTab():tab==='sheet'?sheetTab():stockTab()}
        <div class="fo-end"><small>${mail}</small>${data.quickbooks?button('qb','QuickBooks','class="quiet"'):''}${button('refresh',icon('refresh')+'Refresh','class="quiet"')}</div>
        ${!modal?'':modal.kind==='books'?`<dialog class="fo-dialog ig" aria-label="QuickBooks">${booksForm()}</dialog>`:
          `<dialog class="fo-dialog" aria-label="${modal.kind==='use'?'Other use':'Record harvest'}"><h3>${modal.kind==='use'?'Other use':'Record harvest'}</h3>${modal.kind==='use'?useForm():pickForm()}</dialog>`}`;
      drawPhotos();
      updatePack();
      if (tab==='sheet') checkSplits();
      const box = $('dialog');
      if (box?.showModal) {
        box.oncancel = e => { e.preventDefault(); modal = null; paint(); };
        box.showModal();
      }
      const back = at && $(at);
      if (back) {
        back.focus({preventScroll:true});
        if (back.type==='search') back.setSelectionRange(back.value.length,back.value.length);
      }
    }
    async function run(input,done) {
      if (busy) return;
      clearTimeout(timer);
      busy = true;
      host.inert = true;
      error = confirm = confirmed = '';
      try {
        const next = await call({...input,revision:data?.revision});
        data = next;
        modal = null;
        dropReviews();
        settleTicks();
        const unfit = reconcileSplits(input.action==='reserve');
        // Approving one share changes the group behind the others. That is this press, not news; a share that no longer fits is.
        if (input.action.startsWith('reserve')) error = unfit;
        if (done) say(done(),['reserve','decline'].includes(input.action) ? input.key : '');
        if (input.action==='reserve' && reviewingSplit && weekOrders(active().week).length) tab = 'sheet';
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
        if (input.action!=='list' && input.action!=='other') top();
      }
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
        if (t.dataset.set==='sheet') sheetDay = t.value;
        if (t.dataset.set==='week') stockWeek = t.value;
        // An open question belongs to the order it was asked of, never to the next one shown.
        confirm = '';
        reviewingSplit = false;
        return paint();
      }
      if (t.closest('[data-pick]')) editPick(t.form);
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
      if (t.closest('[data-pick]')) editPick(t.form);
    };
    host.onsubmit = e => {
      e.preventDefault();
      const form = e.target;
      if (busy || !data) return;
      if (form.dataset.check) return saveCheck(form.dataset.check,!check.line.startsWith(form.dataset.check+' '));
      if (!modal) return;
      if (modal.kind==='pick') return capturePick(form);
      const s = data.stock[+form.dataset.stock], field = form.querySelector('input');
      const amount = otherUseAmount(s,field.value);
      modal.amount = field.value;
      if (!amount) {
        modal.error = isWeight(s.unit)?'Enter an amount up to '+s.free/1000+' '+s.unit+'.':'Enter a whole number up to '+Math.floor(s.free/1000)+'.';
        return paint();
      }
      const reason = modal.reason, name = stockName(s,data,source);
      return run({action:'other',row:s.row,unit:s.unit,week:s.week,amount,reason},()=>units(s,amount)+' '+esc(name)+' · '+reason);
    };
    host.onclick = e => {
      const b = e.target.closest('[data-go]');
      if (!b || b.disabled || busy) return;
      const k = b.dataset.go, i = +b.dataset.i, o = active();
      if (k==='refresh') return waiting ? checkBasket() : run({action:'list'});
      if (k==='choose') {
        reviewingSplit = false;
        groupWeek = confirm = '';
        return choose(b.dataset.key);
      }
      if (['orders','sheet','stock'].includes(k)) {
        tab = k;
        opened = false;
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
      if (k==='list') {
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
      if (k==='retry') return decide('retry');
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
      if (k==='pdf') return pdf(o);
      if (k==='bill-yes') return decide('invoice-send',{to:billing(o.buyer).emails});
      if (k==='dispatch' || k==='back' || k==='bill') {
        confirm = k==='back' ? '' : k;
        paint();
        // The list of emails and the address can be tall: bring the press that sends clear of the bar below.
        if (k==='bill') $('.fo-ask')?.scrollIntoView?.({block:'center'});
        return;
      }

      if (k==='print') return printSheet();
      if (k==='packday') {
        const day = data.orders.filter(x=>x.day===sheetDay);
        const next = day.find(x=>x.state==='reserved') || day.find(x=>x.state==='final');
        return choose(next.key);
      }
      if (k==='sharing') {
        sheetDay = o.day;
        tab = 'sheet';
        paint();
        return $('[data-sharing]')?.scrollIntoView({block:'start'});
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
        return run({action:'reserve-group',week,orders},()=>orders.length+' orders approved. Pack each kitchen on its own.');
      }

      if (k==='harvest') {
        openPick(b.dataset.week || mondayOf(localDay()),b.dataset.row,b.dataset.unit,Number(b.dataset.need) || 0);
        return paint();
      }
      if (k==='use') {
        modal = {kind:'use',index:+b.dataset.index,reason:'Farm stand',error:''};
        return paint();
      }
      if (k==='tile') {
        if (modal.kind==='use') Object.assign(modal,{index:+b.dataset.index,amount:'',error:''});
        else openPick(modal.week,b.dataset.row,b.dataset.unit,Number(b.dataset.need));
        return paint();
      }
      if (k==='reason') {
        modal.reason = b.textContent;
        for (const x of host.querySelectorAll('[data-go="reason"]')) x.setAttribute('aria-pressed',String(x===b));
        return;
      }
      if (k==='mless' || k==='mmore') {
        const form = b.closest('form');
        step(form.querySelector('[data-amount]'),modal.kind==='use'?data.stock[modal.index].unit:modal.g.unit,k==='mmore');
        return editPick(form);
      }
      if (k==='close') { modal = null; return paint(); }
      if (k==='record-task' && source) {
        modal = null;
        paint();
        source.app.setView('sow');
        document.querySelector('#swWrap [data-act="harvest"]')?.click();
      }
    };
    if (source) {
      source.notice = work => {
        const note = $('[data-changes]');
        if (note && data?.summary) note.hidden = !Object.keys(work).some(k=>work[k]!==data.summary[k]);
      };
      source.resume = () => {
        if (modal?.kind==='books' && modal.away) return books('qb');
        if (busy || confirm || groupWeek || modal) return;
        return waiting ? checkBasket(true) : run({action:'list'});
      };
      // A basket waits for the plan to reach the cloud. Look again as soon as sync reports.
      // So does a page that could not load for the same reason.
      source.synced = () => {
        if (waiting) checkBasket(true);
        else if (!data && !busy && source.app.sync()?.chefBase?.()) run({action:'list'});
      };
      source.photos = drawPhotos;
    }
    host.innerHTML = '<p role="status">Checking restaurant orders…</p>';
    return run({action:'list'});
  }
  const api = {init,enabled,visible,open,today,lastBook,bookIsOld,readBook,wanted,mount,harvestOf,pickTotals,pickSources,savePick,shareAvailable,splitBalance,
    basketWeights,basketDraft,commitBasket,refreshBasket,deliveryDays,uncovered,crateDraft,splitStamp,
    stockName,otherUseConstraints,otherUseAmount,onHand,harvestSheet};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrders = api;
})(globalThis);
