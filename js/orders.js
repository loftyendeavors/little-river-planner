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
      if (!p || F.useOf(eng,p).personal || !h.marketable) continue;
      const row = stockRow(eng,h);
      if (mapped.get(row+'|'+h.unit) !== sku(h)) continue;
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
  // One persistent panel per connected farm. Switching to Tasks keeps unfinished weights here.
  function init(app,F) {
    const tab = document.querySelector('[data-view-btn="orders"]');
    const nav = document.getElementById('orderSwitch');
    const panel = document.getElementById('ordersView');
    const phone = nav.querySelector('[data-order-view="orders"]');
    const tasks = nav.querySelector('[data-order-view="sow"]');
    let source;
    let checking = false;
    let lastRead = 0;
    function counters(work) {
      const count = work?.pending || 0;
      for (const button of [tab,phone]) {
        if (count) button.dataset.pending = String(count);
        else delete button.dataset.pending;
        button.setAttribute('aria-label',count ? 'Orders, '+count+' to review' : 'Orders');
      }
    }
    async function readCounts() {
      if (checking || !enabled(app) || !app.sync().chefBase() || document.hidden ||
          Date.now()-lastRead<30000) return;
      const base = app.linkService().base;
      const start = lastRead = Date.now();
      checking = true;
      try {
        const work = await orderCall({app,F,base},{action:'summary'});
        if (start===lastRead && enabled(app)) {
          counters(work);
          if (source && app.state.view==='orders') source.notice?.(work);
        }
      } catch {
        if (start===lastRead) counters();
      } finally {
        checking = false;
      }
    }
    function sync() {
      const allowed = enabled(app);
      tab.hidden = nav.hidden = !allowed;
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
      if (!allowed) return;
      const showing = app.state.view==='orders';
      tasks.setAttribute('aria-pressed',String(!showing));
      phone.setAttribute('aria-pressed',String(showing));
      if (!showing) return;
      if (!source) {
        const current = source = {app,F,base:app.linkService().base};
        const host = document.createElement('div');
        panel.append(host);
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
    tasks.onclick = () => app.setView('sow');
    phone.onclick = () => open(app);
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
    return result;
  }
  const SVG = {
    cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    basket:'<path d="M4 10h16l-1.6 9H5.6zM8 10l3-6M16 10l-3-6"/>',
    box:'<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 5h18v4H3zM10 13h4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    print:'<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',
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

  function mount(host,call,source) {
    host.classList.add('fo');
    let data, selected, busy = false, error = '', confirmed = '', confirm = '', timer;
    let tab = 'orders', dateFilter = '', query = '', finding = false, earlier = false, sheetDay = '', stockWeek = '';
    // Where one column fits, the list and the open order take turns.
    let modal = null, waiting = null, opened = false;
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
    const product = l => `<div class="fo-prod">${pic(l,40)}<span><b>${esc(l.name)}</b>${l.variety?`<small>${esc(l.variety)}</small>`:''}<small>${cash(l.cents)}/${esc(l.unit)}</small></span></div>`;
    const status = o => o.state==='pending' ? ['Pending','late'] : o.state==='reserved' ? ['Approved','amber'] :
      o.state==='declined' ? ['Declined','off'] : o.dispatchedAt ? ['Out for delivery','good'] : ['Ready','good'];
    const itemCount = o => o.lines.length+(o.lines.length===1?' item':' items');
    function head(o) {
      const [word,tone] = status(o);
      return `${button('list','‹ All orders','class="fo-back"')}<header><div><h3>${esc(o.name)}</h3><p>${icon('cal')}Delivery · ${date(o.day)}</p></div>
        <div><span class="fo-row">${data.reopen && ['reserved','declined'].includes(o.state)?button('reopen','Undo',`aria-label="Undo: put ${esc(o.name)} back in review"`):''}<span class="fo-dot ${tone}">${word}</span></span><small>${itemCount(o)} · Order ${esc(o.key.slice(0,4).toUpperCase())}</small></div></header>
        ${o.note?`<p class="fo-note">${esc(o.note)}</p>`:''}`;
    }
    const heads = names => names.map(([t,c=''])=>`<div class="fo-th ${c}">${t}</div>`).join('');

    // ---- Orders ----
    const finished = o => o.day<localDay() && (o.state==='declined' || !!o.dispatchedAt);
    function listed() {
      const rank = {pending:0,reserved:1,final:2,declined:3};
      const q = query.trim().toLowerCase();
      return data.orders.filter(o=>(!dateFilter || o.day===dateFilter) &&
        (!q || (o.name+' '+o.lines.map(l=>l.name).join(' ')).toLowerCase().includes(q)))
        .sort((a,b)=>a.day.localeCompare(b.day) || rank[a.state]-rank[b.state] || a.name.localeCompare(b.name));
    }
    function tag(o) {
      if (o.state==='pending') {
        const n = decisionsFor(o).filter(r=>r.choice).length;
        return `<span class="fo-tag late">Review${n?' '+n+'/'+o.lines.length:''}</span>`;
      }
      if (o.state==='reserved') return `<span class="fo-tag">${icon('box')}Pack</span>`;
      if (o.state==='declined') return '<span class="fo-tag off">Declined</span>';
      if (o.invoice?.state==='check') return '<span class="fo-tag late">Check invoice</span>';
      return `<span class="fo-tag good">${icon(o.dispatchedAt?'truck':'check')}${o.dispatchedAt?'Sent':'Ready'}</span>`;
    }
    const part = (day,o) => new Date(day+'T12:00:00').toLocaleDateString('en-US',o);
    function orderList() {
      const all = listed();
      const past = dateFilter || query || earlier ? [] : all.filter(finished);
      const rows = all.filter(o=>!past.includes(o));
      const days = [...new Set(data.orders.map(o=>o.day))].sort();
      return `<section class="fo-card fo-list"><div class="fo-list-top"><div><b>${rows.length} ${rows.length===1?'order':'orders'}</b>
          <small>Est. ${cash(rows.reduce((n,o)=>n+total(o),0))}</small></div>
          <select data-set="date" aria-label="Delivery date"><option value="">All dates</option>${days.map(d=>`<option value="${d}" ${d===dateFilter?'selected':''}>${date(d)}</option>`).join('')}</select>
          ${button('find',icon('search')+'Search',`aria-expanded="${finding}"`)}</div>
        ${finding?`<input type="search" class="fo-find" data-find placeholder="Kitchen or crop" aria-label="Search orders" value="${esc(query)}">`:''}
        ${rows.map(o=>`<button type="button" class="fo-order" data-go="choose" data-key="${esc(o.key)}" aria-pressed="${o.key===selected}">
          <span class="fo-date"><small>${part(o.day,{month:'short'})}</small><b>${part(o.day,{day:'numeric'})}</b><small>${part(o.day,{weekday:'short'})}</small></span>
          <span class="fo-who"><b>${esc(o.name)}</b><span>${o.lines.slice(0,5).map(l=>pic(l,28)).join('')}<small>${itemCount(o)}</small></span></span>
          <span class="fo-sum"><b>${cash(total(o))}</b>${tag(o)}</span></button>`).join('') ||
          `<p class="fo-none">${data.orders.length?'No orders match.':'No orders yet. A kitchen’s order arrives here.'}</p>`}
        ${past.length?button('earlier','Show '+past.length+' earlier','class="fo-more"'):''}</section>`;
    }
    function review(o) {
      const rows = decisionsFor(o), wants = rows.map(offered);
      const have = onHand(data,o,wants);
      const bad = rows.some(r=>r.bad);
      const yes = rows.filter(r=>r.choice==='approve').length, no = rows.filter(denied).length, left = rows.length-yes-no;
      const sum = o.lines.reduce((n,l,i)=>n+(rows[i].choice==='approve'?line(l,wants[i]):0),0);
      const unpicked = [...new Set(o.lines.filter((l,i)=>wants[i]>have[i]).map(l=>l.name))].join(', '), short = !!unpicked;
      const share = !reviewingSplit && shortGroups(o.week).some(g=>g.parts.length>1 && g.parts.some(p=>p.key===o.key));
      return `<section class="fo-card fo-det" data-panel>${head(o)}
        ${reviewingSplit?'<p class="fo-note">These amounts are this kitchen’s share of a short harvest.</p>':''}
        <div class="fo-grid fo-rv">${heads([['Product'],['Requested'],['Availability'],['Decision','c'],['Amount','n']])}
        ${o.lines.map((l,i)=>{
          const r = rows[i], off = denied(r), n = off ? l.requested : wants[i], gap = Math.max(0,n-have[i]);
          return `<div class="fo-ln ${off?'no':''}">${product(l)}
            <div class="fo-rq"><em>Requested </em>${off?units(l,n):`<label class="fo-offer"><input data-offer="${i}" type="number" inputmode="${isWeight(l.unit)?'decimal':'numeric'}" min="${isWeight(l.unit)?'0.001':'1'}" max="${l.requested/1000}" step="${isWeight(l.unit)?'0.001':'1'}" aria-label="Amount of ${esc(l.name)} to approve" value="${esc(r.value)}"><span>${unitName(l.unit,n)}</span></label>
              <small data-live="of${i}">${r.bad?`<span class="late">up to ${units(l,l.requested)}</span>`:n!==l.requested?'of '+units(l,l.requested):''}</small>`}</div>
            <div class="fo-av" data-live="av${i}"><b class="${gap?'late':'good'}">${gap?'Harvest '+units(l,gap):'Covered'}</b><small>${units(l,have[i])} on hand</small></div>
            <div class="fo-dc" role="group" aria-label="Decision for ${esc(l.name)}">
              ${button('yes',r.choice==='approve'?'Approved':'Approve',`class="yes" data-i="${i}" aria-pressed="${r.choice==='approve'}" aria-label="Approve ${esc(l.name)}"`)}
              ${button('no',off?'Denied':'Deny',`class="no" data-i="${i}" aria-pressed="${off}" aria-label="Deny ${esc(l.name)}"`)}</div>
            <div class="fo-am" data-live="am${i}">${off?`<s>${cash(line(l,n))}</s>`:r.bad?'—':cash(line(l,n))}</div>
            ${off?`<label class="fo-why">The chef will see <select data-why="${i}">${denials.map(d=>`<option ${d===r.choice?'selected':''}>${d}</option>`).join('')}</select></label>`:''}</div>`;
        }).join('')}</div>
        <footer data-live="foot"><div class="fo-row"><b>${yes} approved · ${no} denied · ${left} left</b>${share?button('sharing','Share the short harvest'):''}</div>
          ${reviewingSplit && short?`<p class="late">A shared order is held from what is picked. Harvest ${esc(unpicked)} first, or deny it.</p>`:''}
          <div class="fo-foot"><div class="fo-tot"><small>Approved total</small><b id="fo-total">${cash(sum)}</b></div>
          ${left?button('rest','Approve rest','class="big"'):''}
          ${button(no===rows.length?'refuse':'reserve',no===rows.length?'Decline order':'Confirm order',`class="big main grow" ${left || bad || (reviewingSplit && short)?'disabled':''}`)}</div></footer></section>`;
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
        <div class="fo-pr"><div><b id="fo-count"></b><i><u></u></i></div>${button('all','Mark all packed','class="big"')}</div>
        <div class="fo-grid fo-pk">${heads([['Product'],['Requested'],['Packed'],['Amount','n']])}
        ${o.lines.map((l,i)=>{
          if (!holdOf(l)) return `<div class="fo-ln no">${product(l)}<div class="fo-rq"><em>Requested </em>${units(l,l.requested)}</div>
            <div class="fo-av"><b>Denied</b><small>${esc(l.reservationReason || '')}</small></div><div class="fo-am">$0.00</div></div>`;
          const name = esc(l.name);
          return `<div class="fo-ln">${product(l)}<div class="fo-rq"><em>Requested </em>${units(l,holdOf(l))}${holdOf(l)!==l.requested?`<small>of ${units(l,l.requested)}</small>`:''}<small data-hand="${i}"></small></div>
            <div class="fo-pc"><div class="fo-step">${button('less','−',`data-i="${i}" aria-label="Less ${name}"`)}
              <label><input data-pack="${i}" type="number" inputmode="${isWeight(l.unit)?'decimal':'numeric'}" min="0" max="${holdOf(l)/1000}" step="${isWeight(l.unit)?'0.001':'1'}" aria-label="Packed ${name}" value="${esc(edits[i].value)}"><span>${unitName(l.unit)}</span></label>
              ${button('more','+',`data-i="${i}" aria-label="More ${name}"`)}</div>
              ${button('tick','Packed',`class="fo-tick" data-checked="${i}" data-i="${i}" data-name="${name}"`)}</div>
            <div class="fo-am" id="fo-value-${i}"></div></div>`;
        }).join('')}</div>
        <footer><p class="late" id="fo-hint" role="status"></p>
          ${data.mode==='off' && live?'<p class="fo-note">Finish packing opens when QuickBooks is connected.</p>':''}
          <div class="fo-foot"><div class="fo-tot"><small>Packed total</small><b id="fo-total"></b></div>${button('decline','Decline','class="big quiet red"')}${button('pack','Finish packing','class="big main grow"')}</div></footer></section>`;
    }
    // Typing changes these figures in place, so a press on Finish packing is never lost to a redraw.
    function updatePack() {
      const o = active();
      if (tab!=='orders' || o?.state!=='reserved' || !$('[data-pack]')) return;
      const edits = editsFor(o), draft = crateDraft(o,edits), amounts = draft.amounts;
      const have = onHand(data,o,amounts);
      let done = 0, live = 0, short = false, hint = '';
      o.lines.forEach((l,i)=>{
        if (!holdOf(l)) return;
        live++;
        const n = amounts[i], bad = n!==null && n>have[i], tick = $(`[data-checked="${i}"]`);
        if (n===null) hint = `Enter ${isWeight(l.unit)?'an amount':'a whole number'} up to ${units(l,holdOf(l))}.`;
        if (bad) short = true;
        if (bad || n===null) edits[i].checked = false;
        if (edits[i].checked) done++;
        $(`[data-pack="${i}"]`).setAttribute('aria-invalid',String(n===null));
        const hand = $(`[data-hand="${i}"]`);
        hand.innerHTML = units(l,have[i])+' on hand';
        hand.className = bad ? 'late' : 'good';
        $(`#fo-value-${i}`).textContent = n===null ? '—' : cash(line(l,n));
        tick.dataset.go = bad ? 'harvest' : 'tick';
        tick.dataset.need = bad ? String(n-have[i]) : '';
        tick.dataset.row = l.row;
        tick.dataset.unit = l.unit;
        tick.dataset.week = o.week;
        tick.innerHTML = bad ? icon('plus')+'Harvest '+units(l,n-have[i]) : (edits[i].checked?icon('check'):'<i class="fo-sq"></i>')+'Packed';
        tick.classList.toggle('late',bad);
        tick.setAttribute('aria-pressed',String(edits[i].checked));
        tick.setAttribute('aria-label',(bad?'Record harvest of ':'Packed ')+l.name);
        tick.disabled = n===null;
        $(`[data-go="less"][data-i="${i}"]`).disabled = !n;
        $(`[data-go="more"][data-i="${i}"]`).disabled = n!==null && n>=holdOf(l);
      });
      $('#fo-count').textContent = done+' of '+live+' packed';
      $('.fo-pr u').style.width = (live?done/live*100:0)+'%';
      $('[data-go="all"]').disabled = short || !!hint || done===live;
      $('#fo-hint').innerHTML = hint;
      $('#fo-total').textContent = draft.amount===null ? '—' : cash(draft.amount);
      $('[data-go="pack"]').disabled = done<live || short || !draft.amount || data.mode==='off';
    }
    function ready(o) {
      const off = o.state==='declined';
      const next = !off && data.orders.filter(x=>x.state==='reserved').sort((a,b)=>Number(b.day===o.day)-Number(a.day===o.day) || a.day.localeCompare(b.day))[0];
      const heldUp = !off && uncovered(data,source).some(s=>s.orders.includes(o));
      const j = o.invoice;
      const bill = !j ? '' : j.state==='created' ? 'Invoice #'+esc(j.number)+' created in QuickBooks' :
        j.state==='check' ? esc(j.reason || 'Check this invoice in QuickBooks.') : 'Waiting for QuickBooks';
      const leave = o.dispatchedAt ? '<span class="fo-dot good">Left the farm</span>' :
        heldUp ? button('stock','Check uncovered stock','class="big grow"') :
        confirm==='dispatch' ? `<p>Has it left the farm? The chef will see “On the way”.</p>${button('back','Not yet','class="big"')}${button('dispatch-yes','Yes, on the way','class="big main grow"')}` :
        button('dispatch',icon('truck')+'Start delivery','class="big main grow"');
      return `<section class="fo-card fo-det" data-panel>${head(o)}
        <div class="fo-grid fo-rd">${heads([['Product'],['Requested'],[off?'Reason':'Packed'],['Amount','n']])}
        ${o.lines.map(l=>{
          const n = off ? 0 : l.final;
          return `<div class="fo-ln ${n?'':'no'}">${product(l)}<div class="fo-rq"><em>Requested </em>${units(l,l.requested)}</div>
            <div class="fo-rq ${n && n<l.requested?'late':''}">${off?esc(l.declineReason || 'Declined'):n?`<em>Packed </em>${units(l,n)}`:`Not sent${l.reservationReason?`<small>${esc(l.reservationReason)}</small>`:''}`}</div>
            <div class="fo-am">${cash(line(l,n))}</div></div>`;
        }).join('')}</div>
        <div class="fo-final"><b>${off?'No charge':'Final total'}</b><b id="fo-total">${cash(total(o))}</b></div>
        ${off?'':`<div class="fo-inv"><div><b>Invoice</b><small>${bill}</small></div>${j?.state==='check' && !j.id && data.mode!=='off'?button('retry','Retry same invoice'):''}</div>
        <footer><div class="fo-foot">${leave}${next && !confirm?button('choose','Pack '+esc(next.name)+' next',`class="big" data-key="${esc(next.key)}"`):''}</div></footer>`}</section>`;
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
      if (!data || !drafts.size) return;
      const keep = new Set();
      let reset = false;
      for (const g of pickTotals(data,source)) {
        const basis = splitStamp(g);
        // Approving one kitchen's share leaves the others as they were set, where they still fit.
        const left = own ? splitBalance(g,g.parts.map(p=>drafts.get(draftKey(p)))) : null;
        if (left!==null && left>=0) for (const p of g.parts) splitBases.set(draftKey(p),basis);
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
    }
    const weekOrders = week => data.orders.filter(o=>o.week===week && o.state==='pending');
    const stock = (o,l) => data.stock.find(s=>s.week===o.week && s.row===l.row && s.unit===l.unit);
    const allocation = o => o.lines.map((l,index)=>denied(decisionsFor(o)[index]) ? 0 :
      drafts.get(draftKey({key:o.key,index})) ?? (stock(o,l)?.free>=l.requested ? l.requested : 0));
    function weeklyReview() {
      const pending = weekOrders(groupWeek);
      const partial = pending.find(o=>decisionsFor(o).some((r,i)=>r.choice || offered(r)!==o.lines[i].requested));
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
        row.choice = n ? 'approve' : 'Short harvest';
      });
      saveReview(o);
    }
    function chosenDay(days) {
      const d = days.find(x=>x.day===sheetDay) || days.find(x=>x.day>=localDay() && x.sent!==x.orders.length) ||
        days.filter(x=>x.sent!==x.orders.length).pop() || days[days.length-1];
      if (d) sheetDay = d.day;
      return d;
    }
    function sheetTab() {
      if (groupWeek) return weeklyReview();
      const days = deliveryDays(data), d = chosenDay(days);
      splits = [];
      if (!d) return '<section class="fo-card fo-none">No deliveries yet. Approved orders are listed here by day.</section>';
      const {orders,waiting:pending,rows} = harvestSheet(data,d.day);
      return `<div class="fo-bar"><label>Delivery <select data-set="sheet" aria-label="Delivery date">${days.map(x=>`<option value="${x.day}" ${x===d?'selected':''}>${date(x.day)}</option>`).join('')}</select></label>
          ${rows.length?button('print',icon('print')+'Print','class="big"'):''}</div>
        ${pending.length?`<p class="fo-wait"><span class="fo-dot late">${pending.length} ${pending.length===1?'order':'orders'} still to review</span> Not counted here yet. ${button('choose','Review now',`data-key="${esc(pending[0].key)}"`)}</p>`:''}
        ${rows.length?`<div class="fo-card fo-table"><table><thead><tr><th>Crop</th><th class="t">Total</th><th>Still to pick</th>${orders.map(o=>`<th>${esc(o.name)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r=>`<tr><td><span class="fo-prod">${pic(r,40)}<b>${esc(r.name)}</b></span></td><td class="t"><b>${units(r,r.total)}</b></td>
            <td>${r.need?button('harvest',icon('plus')+units(r,r.need),`class="late" data-row="${esc(r.row)}" data-unit="${esc(r.unit)}" data-week="${r.week}" data-need="${r.need}" aria-label="Record harvest of ${esc(r.name)}, ${units(r,r.need)} to pick"`):`<span class="fo-ok">${icon('check')}Picked</span>`}</td>
            ${r.cells.map((c,k)=>`<td class="k" ${c.amount?`data-kitchen="${esc(orders[k].name)}"`:''}>${c.amount?units(r,c.amount)+(c.names.length?`<small>${c.names.map(esc).join(', ')}</small>`:''):'<i>–</i>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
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
          <span class="fo-key"><i class="a"></i>Sent<i class="p"></i>Promised<i class="o"></i>Other use<i class="f"></i>Free<i class="h"></i>Still to pick</span></div>
        <div class="fo-stock">${weekRows(stockWeek).map(s=>{
          const need = s.needed || 0, free = Math.max(0,s.free), all = Math.max(1,s.out+s.held+s.other+free+need);
          const w = n => `style="width:${n/all*100}%"`;
          return `<section class="fo-card fo-iv"><div class="fo-ih">${pic(s,56)}<div><h3>${esc(s.name)}</h3><small>${units(s,s.picked)} picked</small></div>
              <div><b class="${need?'late':''}">${units(s,need || free)}</b><small>${need?'still to pick':'free to sell'}</small></div></div>
            <div class="fo-meter" role="img" aria-label="${units(s,s.out)} sent, ${units(s,s.held)} promised, ${units(s,s.other)} other use, ${units(s,free)} free, ${units(s,need)} to pick"><i class="a" ${w(s.out)}></i><i class="p" ${w(s.held)}></i><i class="o" ${w(s.other)}></i><i class="f" ${w(free)}></i><i class="h" ${w(need)}></i></div>
            <dl><div><dt>Sent</dt><dd>${units(s,s.out)}</dd></div><div><dt>Promised</dt><dd>${units(s,s.held)}</dd></div><div><dt>Other use</dt><dd>${units(s,s.other)}</dd></div><div><dt>Free</dt><dd>${units(s,free)}</dd></div></dl>
            <div class="fo-foot">${button('harvest',icon('plus')+'Harvest',`class="big grow ${need?'main':''}" data-row="${esc(s.row)}" data-unit="${esc(s.unit)}" data-week="${s.week}" data-need="${need}" aria-label="Record harvest of ${esc(s.name)}"`)}
              ${button('use','Other use',`class="big" data-index="${s.index}" aria-label="Other use of ${esc(s.name)}" ${Number(otherUseConstraints(s).max)>0?'':'disabled'}`)}</div></section>`;
        }).join('')}</div>`;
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
        ${next?button('choose','Review '+esc(next.name)+' next',`data-key="${esc(next.key)}"`):''}</div>`;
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
      const at = focus && (focus.id ? '#'+focus.id : ['go','i','key','row','unit','pack','why','set','find'].filter(k=>focus.dataset?.[k]!==undefined)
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
      host.innerHTML = `<div class="fo-top"><h2>${tab==='orders'?'Restaurant orders':tab==='sheet'?'Harvest sheet':'Inventory'}</h2>
          ${button('refresh',icon('refresh')+'<span>Refresh</span>','class="big" aria-label="Refresh orders"')}${button('harvest',icon('plus')+'Harvest','class="big main" aria-label="Record harvest"')}</div>
        <nav class="fo-tabs" aria-label="Orders">${tabs.map(([k,i,t])=>button(k,icon(i)+t+(k==='orders' && pending?`<em>${pending}</em>`:''),`aria-pressed="${tab===k}"`)).join('')}</nav>
        <p class="fo-result" role="status" data-changes hidden>Orders changed. Refresh before confirming.</p>
        ${modal?'':errorBar}${answer()}${deficits()}
        ${tab==='orders'?ordersTab():tab==='sheet'?sheetTab():stockTab()}
        <small class="fo-end">${[mail,data.mode==='sandbox'?'QuickBooks sandbox':data.mode==='off'?'QuickBooks not connected':''].filter(Boolean).join(' · ')}</small>
        ${modal?`<dialog class="fo-dialog" aria-label="${modal.kind==='use'?'Other use':'Record harvest'}"><h3>${modal.kind==='use'?'Other use':'Record harvest'}</h3>${modal.kind==='use'?useForm():pickForm()}</dialog>`:''}`;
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
        reconcileSplits(input.action==='reserve');
        // Approving one share changes the group behind the others. That is this press, not news.
        if (input.action.startsWith('reserve')) error = '';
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
        return action==='reserve' ? name+' approved. It is on the harvest sheet.' : action==='decline' ? name+' declined.' :
          action==='pack' ? name+' packed. Final total '+cash(total(now))+'.' : action==='dispatch' ? name+' is on the way.' : 'Invoice queued again.';
      });
    }
    // Undo puts the request back in review with the choices that were made on it.
    async function reopen(o) {
      const rows = o.lines.map(l=>{
        const reason = l.declineReason || l.reservationReason;
        return {choice:denials.includes(reason) ? reason : l.approved ? 'approve' : null,value:String((l.approved || l.requested)/1000)};
      });
      selected = o.key;
      tab = 'orders';
      await run({action:'reopen',key:o.key,buyer:o.buyer,year:o.season},()=>{
        reviews.set(reviewKey(o),{stamp:signature(o),rows});
        saveReview(o);
        return esc(o.name)+' is back in review.';
      });
    }
    function choose(key) {
      selected = key;
      tab = 'orders';
      opened = true;
      confirmed = '';
      if (!listed().some(o=>o.key===key)) { dateFilter = query = ''; finding = false; }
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
        if (t.dataset.set==='date') {
          dateFilter = t.value;
          const rows = listed();
          if (rows.length && !rows.some(o=>o.key===selected)) selected = rows[0].key;
        }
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
      if (busy || !data || !modal) return;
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
        if (finding) dateFilter = '';
        else query = '';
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

      if (k==='yes' || k==='no') {
        const r = decisionsFor(o)[i], was = k==='yes' ? r.choice==='approve' : denied(r);
        // Letting go of an approval, or a denial, brings the whole request back.
        if (was || k==='no') r.value = String(o.lines[i].requested/1000);
        r.choice = was ? null : k==='yes' ? 'approve' : denials[0];
        delete r.bad;
        saveReview(o);
        return paint();
      }
      if (k==='rest') {
        for (const r of decisionsFor(o)) r.choice ||= 'approve';
        saveReview(o);
        return paint();
      }
      if (k==='reserve') return decide('reserve',{amounts:decisionsFor(o).map(offered),decisions:decisionsFor(o).map(r=>r.choice),fixed:reviewingSplit});
      if (k==='refuse') return decide('decline',{decisions:decisionsFor(o).map(r=>r.choice)});

      if (k==='less' || k==='more') {
        const field = $(`[data-pack="${i}"]`);
        step(field,o.lines[i].unit,k==='more');
        Object.assign(editsFor(o)[i],{value:field.value,checked:false});
        return updatePack();
      }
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
      if (k==='dispatch' || k==='back') {
        confirm = k==='back' ? '' : k;
        return paint();
      }

      if (k==='print') return printSheet();
      if (k==='packday') {
        const day = data.orders.filter(x=>x.day===sheetDay);
        const next = day.find(x=>x.state==='reserved') || day.find(x=>x.state==='final');
        dateFilter = sheetDay;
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
        document.querySelector('#swWrap .tk-pick')?.click();
      }
    };
    if (source) {
      source.notice = work => {
        const note = $('[data-changes]');
        if (note && data?.summary) note.hidden = !Object.keys(work).some(k=>work[k]!==data.summary[k]);
      };
      source.resume = () => {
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
  const api = {init,enabled,visible,open,mount,harvestOf,pickTotals,pickSources,savePick,shareAvailable,splitBalance,
    basketWeights,basketDraft,commitBasket,refreshBasket,deliveryDays,uncovered,crateDraft,splitStamp,
    stockName,otherUseConstraints,otherUseAmount,onHand,harvestSheet};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrders = api;
})(globalThis);
