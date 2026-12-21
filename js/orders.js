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
  const label = {pending:'Needs review',reserved:'To pack',final:'Final',declined:'Declined'};
  const units = (l,n) => (n/1000)+' '+esc(l.unit==='head'&&n!==1000?'heads':l.unit);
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
    });
    app.on('plan',sync);
    root.addEventListener('focus',readCounts);
    // Only a count read. Never re-render an open basket, a split or a packing form.
    root.setInterval(readCounts,60000);
    sync();
  }
  async function orderCall(source,input) {
    const {app,F,base} = source;
    const summary = input.action==='summary';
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
  function mount(host,call,source) {
    host.classList.add('fo');
    let data, selected, busy = false, error = '', filter = 'day', confirm = '', timer;
    const active = () => data?.orders.find(o => o.key === selected);
    const $ = s => host.querySelector(s);
    const stock = (o,l) => data.stock.find(s => s.week===o.week && s.row===l.row && s.unit===l.unit);
    let selectedDay = '';
    const packEdits = new Map();
    const denials = ['Unavailable','Below quality standards','Short harvest'];
    const reviews = new Map();
    // A private draft can be resumed on this device. The server always
    // verifies the current book revision, chef offer and harvest on save.
    const reviewKey = o => 'lrf-review:'+o.key;
    const signature = o => JSON.stringify([o.buyer,o.day,o.lines.map(l=>[l.row,l.variant,l.unit,l.requested,l.cents])]);
    function decisionsFor(o) {
      const key=reviewKey(o);
      const stamp=signature(o);
      let draft=reviews.get(key);
      if (!draft && source) {
        try { draft=JSON.parse(localStorage.getItem(key)); } catch {}
      }
      if (draft?.stamp!==stamp || !Array.isArray(draft.rows) || draft.rows.length!==o.lines.length ||
          !draft.rows.every(r=>r && typeof r.value==='string' && r.value.length<=18 &&
            (r.choice===null || r.choice==='approve' || denials.includes(r.choice)))) {
        draft={stamp,rows:o.lines.map(l=>({choice:null,value:String(l.requested/1000)}))};
      }
      reviews.set(key,draft);
      return draft.rows;
    }
    function saveReview(o) {
      if (!source) return;
      const key=reviewKey(o);
      try { localStorage.setItem(key,JSON.stringify(reviews.get(key))); } catch {}
    }
    function dropReviews() {
      for (const o of data.orders) if (o.state!=='pending') {
        reviews.delete(reviewKey(o));
        if (source) try { localStorage.removeItem(reviewKey(o)); } catch {}
      }
    }
    let waiting = null;
    let confirmed = '';
    function dayView() {
      const days = deliveryDays(data);
      const d = days.find(x=>x.day===selectedDay) ||
        days.find(x=>x.sent!==x.orders.length || x.issues) || days[days.length-1];
      if (!d) return '<section class="fo-panel"><h3>No deliveries yet</h3><p>Refresh when a restaurant sends a request.</p></section>';
      selectedDay = d.day;
      const asks = new Set(d.orders.map(o=>o.key));
      const outstanding = pickTotals(data,source).filter(g=>g.need>0 && (g.parts.some(p=>asks.has(p.key))||g.approvedOrders?.some(o=>asks.has(o.key))));
      const ready = d.sent+d.ready;
      const n = d.orders.length;
      const options = days.map(x=>`<option value="${x.day}" ${d.day===x.day?'selected':''}>${date(x.day)} · ${x.orders.length} ${x.orders.length===1?'order':'orders'}</option>`).join('');
      const dates = `<select data-delivery aria-label="Delivery date">${options}</select>`;
      const missing = uncovered(data,source).some(s=>s.orders.some(o=>asks.has(o.key)));
      const actions = outstanding.length || missing ? button('picks','Review harvest','class="fo-main"') :
        d.pending ? button('inspect','Review next order',`data-key="${esc(d.orders.find(o=>o.state==='pending').key)}" class="fo-main"`) :
        d.reserved ? button('packlist','Open pack list','class="fo-main"') :
        d.ready ? button('inspect','Check next crate',`data-key="${esc(d.orders.find(o=>o.state==='final' && !o.dispatchedAt).key)}" class="fo-main"`) :
        button('books','Check invoices');
      const crop = g=>`<div class="fo-item"><div class="fo-row"><b>${esc(g.name)}</b>
        <b class="fo-short">${units(g,g.need)} short</b></div>
        <small>${units(g,g.requested)} pending · ${units(g,g.free)} free${g.held?' · '+units(g,g.held)+' held':''}</small></div>`;
      const overview = `<section class="fo-panel fo-route"><div class="fo-row">${dates}
        <div><b>${cash(d.cents)}</b><small>${d.pending||d.reserved?'Estimated':'Final'} total</small></div></div>
        <div class="fo-meter" aria-hidden="true"><i style="flex:${d.sent}"></i><i style="flex:${d.ready}"></i><i style="flex:${n-ready}"></i></div>
        <div class="fo-counts">${[[d.pending,'Review'],[d.reserved,'To pack'],[d.ready,'Ready'],[d.sent,'Sent']].map(([count,label])=>`<div><b>${count}</b><small>${label}</small></div>`).join('')}</div>
        ${outstanding.map(crop).join('')}
        ${d.issues?`<p class="fo-short">${d.issues} to check in QuickBooks</p>`:''}
        <div class="fo-actions">${actions}</div></section>`;
      const next = o => o.dispatchedAt?'Sent':o.state==='final'?'Ready':o.state==='reserved'?'To pack':'Review';
      const rank = o => ['Review','To pack','Ready','Sent'].indexOf(next(o));
      const row = o=>button('inspect',
        `<span class="fo-row"><b>${esc(o.name)}</b><b>${cash(total(o))}</b></span>
        <span>${o.lines.filter(l=>l.final ?? holdOf(l)).map(l=>esc(l.name)+' '+units(l,l.final ?? holdOf(l))).join(' · ')}</span>
        <span class="fo-row"><small>${o.invoice?summary(o):o.note?'Packing note':'Order details'}</small><b class="fo-covered">${next(o)} ›</b></span>`,
        `class="fo-crate" data-key="${esc(o.key)}"`);
      return `<div class="fo-day">${overview}<section class="fo-batches">${d.orders.sort((a,b)=>rank(a)-rank(b)).map(row).join('')}</section></div>`;
    }
    function deficits() {
      return uncovered(data,source).map(s=>`<section class="fo-deficit"><b>Check ${esc(s.name)} · ${units(s,-s.free)} uncovered</b>
        <small>Week of ${date(s.week)}. Check recorded picks and other use. Holds and invoices have not changed.</small>
        ${s.orders.length?`<details><summary>Review affected orders (${s.orders.length})</summary>
          <div class="fo-pack">${s.orders.map(o=>button('inspect',esc(o.name)+' · '+(o.state==='final'?'Final':'Held'),`data-key="${esc(o.key)}"`)).join('')}</div></details>`:''}</section>`).join('');
    }
    function readyCard(o) {
      const heldUp = uncovered(data).some(s=>s.orders.includes(o));
      const action = o.dispatchedAt?'<b class="fo-covered">Dispatched</b>':heldUp?button('picks','Check uncovered stock'):
        confirm==='dispatch' ? `<p>Confirm ${esc(o.name)} has left the farm. The chef will see “On the way”.</p>
          ${button('yes','Confirm dispatch','class="fo-main"')}${button('back','Go back')}` :
          button('dispatch','Mark dispatched','class="fo-main"');
      const next = data.orders.find(x=>x.state==='reserved' && x.day===o.day);
      return `<div class="fo-actions">${action}
        ${next ? button('inspect','Pack '+esc(next.name)+' next',`data-key="${esc(next.key)}"`):''}
        ${button('day','Back to delivery day')}</div>`;
    }
    // Keep unfinished checks only in this open panel. A server refresh resets the check marks.
    function saveEdits() {
      const o = active();
      if (o?.state!=='reserved' || !$('[data-pack]')) return;
      const fields = [...host.querySelectorAll('[data-pack]')];
      packEdits.set(o.key,fields.map((el,i)=>({
        value:el.value,checked:$(`[data-checked="${i}"]`).checked,loss:$(`[data-loss="${i}"]`).checked
      })));
    }
    function restoreEdits(o) {
      const edits = packEdits.get(o.key);
      if (!edits || edits.length!==o.lines.length) return;
      edits.forEach((entry,i)=>{
        $(`[data-pack="${i}"]`).value=entry.value;
        $(`[data-checked="${i}"]`).checked=entry.checked;
        $(`[data-loss="${i}"]`).checked=entry.loss;
      });
    }

    function editPick(form) {
      const entry = forms[+form.dataset.pick];
      if (!entry) return;
      entry.draft = null;
      form.querySelector('[role="status"]').textContent = '';
      form.querySelector('[type="submit"]').textContent = 'Review basket';
    }
    function capturePick(form) {
      const entry = forms[+form.dataset.pick];
      const select = form.querySelector('select');
      const choice = select.value==='' ? null : entry?.options[+select.value];
      const [n,c] = [...form.querySelectorAll('input')].map(x=>x.valueAsNumber);
      const basis = form.querySelector('[data-basis]').value;
      const status = form.querySelector('[role="status"]');
      const submit = form.querySelector('[type="submit"]');
      const draft = basketDraft(source,entry.g,choice,n,c,basis,entry.id,localDay());
      if (!draft) {
        status.textContent = 'Check the planting and both quantities. Culls cannot exceed the total.';
        return;
      }
      if (!entry.draft || JSON.stringify(entry.draft)!==JSON.stringify(draft)) {
        entry.draft = draft;
        const format = amount=>units(entry.g,Math.round(amount*1000));
        status.textContent = choice.label+' · '+format(draft.marketable)+' good · '+format(c)+' culled.';
        submit.textContent = 'Confirm and save basket';
        return;
      }
      let saved;
      try {
        saved = commitBasket(source,draft,localDay());
      } catch {
        status.textContent = 'Save uncertain. Check the harvest log before retrying this basket.';
        return;
      }
      if (saved.status!=='local') {
        status.textContent = saved.status==='draft'?'Draft only. Check sync and the planting before saving.':
          'Check this basket in the harvest log. Its saved quantities or planting differ.';
        return;
      }
      waiting = draft;
      data = null;
      forms = [];
      error = '';
      confirmed = '';
      paint();
      host.closest('.view-orders')?.scrollTo(0,0);
    }
    async function checkBasket() {
      if (busy || !waiting) return;
      busy = true;
      host.inert = true;
      error = '';
      try {
        const result = await refreshBasket(source,waiting,call);
        if (result.status==='synced') {
          data = result.view;
          reconcileSplits();
          const g = waiting.group;
          const message = result.need>0?'Pick '+units(g,result.need)+' more.':'Weekly quantity covered.';
          confirmed = units(g,Math.round(waiting.marketable*1000))+' marketable saved. '+message;
          waiting = null;
          filter = pickTotals(data).length ? 'picks' : 'day';
        } else if (result.status==='conflict') {
          waiting = null;
          error = 'The harvest record changed. Check the original entry and refresh orders.';
        } else error = 'Sync is still pending. Keep this basket out of the next entry.';
      } catch {
        error = 'Could not refresh orders. Check sync and try again.';
      } finally {
        busy = false;
        host.inert = false;
        paint();
      }
    }

    function list() {
      return data.orders.filter(o => filter==='all' || (filter==='work' && (o.state==='pending' || o.state==='reserved')) ||
        (filter==='books' && o.invoice));
    }
    function summary(o) {
      if (o.state==='pending') {
        const n=decisionsFor(o).filter(r=>r.choice).length;
        if (n) return n+' of '+o.lines.length+' reviewed';
      }
      const i = o.invoice;
      if (!i) return label[o.state];
      if (i.state==='created') return 'Invoice #'+esc(i.number);
      if (i.state==='check') return 'Check QuickBooks';
      return 'Invoice queued';
    }
    function invoice(o) {
      const j = o.invoice;
      if (!j) return '';
      return `<div class="fo-invoice"><b>${summary(o)}</b>
        <small>${j.reason ? esc(j.reason) : j.state==='created'?'Created in QuickBooks · no customer email':'Waiting for QuickBooks confirmation'}</small>
        ${j.state==='check' && !j.id && data.mode!=='off'?button('retry','Retry same invoice'):''}</div>`;
    }

    function offersFor(o) {
      const fields = [...host.querySelectorAll('[data-offer]')];
      if (fields.length!==o.lines.length) return null;
      const rows=decisionsFor(o), cap=new Map();
      const started=rows.some(r=>r.choice);
      let subtotal=0, valid=true, short=false, changed=false, yes=0, no=0;
      const amounts=o.lines.map((l,i)=>{
        const r=rows[i], field=fields[i], denied=denials.includes(r.choice);
        const row=field.closest('[data-product]');
        const accept=row.querySelector('[data-yes]'), deny=row.querySelector('[data-no]');
        accept.setAttribute('aria-pressed',String(r.choice==='approve'));
        deny.setAttribute('aria-pressed',String(denied));
        accept.textContent=r.choice==='approve'?'Approved':'Approve';
        deny.textContent=denied?'Denied':'Deny';
        const reason=row.querySelector('select');
        reason.parentElement.hidden=!denied;
        if (denied) reason.value=r.choice;
        field.disabled=denied;
        const n=denied?0:Math.round(field.valueAsNumber*1000);
        const good=denied || (field.validity.valid && n>0 && line(l,n)>0);
        const key=JSON.stringify([l.row,l.unit]);
        const available=Math.max(0,cap.get(key) ?? stock(o,l)?.free ?? 0);
        const gap=good && n>available;
        cap.set(key,available-(good?n:0));
        const supply=row.querySelector('[data-stock]');
        supply.textContent=!good?'Check quantity':gap?'Harvest '+units(l,n-available):available?'In stock':'None picked';
        supply.classList.toggle('fo-short',gap || !good || !available);
        row.querySelector('[data-free]').textContent=units(l,available)+' available';
        row.querySelector('[data-original]').hidden=denied||n===l.requested;
        field.setAttribute('aria-invalid',String(!good));
        if (!good) valid=false;
        if (gap) short=true;
        if (n!==l.requested) changed=true;
        const value=good?line(l,n):0;
        if (denied) no++;
        if (r.choice==='approve') yes++;
        if (!started || r.choice==='approve') subtotal+=value;
        $(`#fo-value-${i}`).textContent=good?cash(value):'—';
        return n;
      });
      const progress=$('.fo-list [aria-pressed=true] small');
      if (progress) progress.textContent=date(o.day)+' · '+summary(o);
      const left=rows.length-yes-no, empty=no===rows.length;
      const needsPick=short && (!data.lineReview || reviewingSplit);
      $('#fo-total').textContent=valid?cash(subtotal):'—';
      $('[data-subtotal]').textContent=started?'Approved total':'Order total';
      $('[data-go=approve]').hidden=started || changed || short || !valid || !subtotal || data.mode==='off';
      $('[data-go=rest]').hidden=!started || !left;
      $('[data-go=decline]').hidden=started && !empty;
      const hold=$('[data-go=reserve]');
      hold.hidden=empty;
      hold.disabled=!valid || needsPick || !subtotal || (started && left>0);
      hold.textContent=started?'Confirm order':changed?'Approve amounts':rows.length===1?'Approve order':'Approve all';
      const count=started?[yes+' approved',no+' denied',left?left+' left':''].filter(Boolean).join(' · '):'';
      $('#fo-impact').textContent=!valid?'Check quantities or deny unavailable products.':needsPick?'Record harvest or reduce the quantities first.':count;
      return !hold.disabled && !empty ? amounts : null;
    }
    function changeChoice(o,i,value) {
      const rows=decisionsFor(o);
      if (i===null) {
        for (const r of rows) if (!r.choice) r.choice='approve';
      } else {
        const r=rows[i];
        r.choice=value;
        if (denials.includes(value) || (value==='approve' && !Number(r.value))) {
          r.value=String(o.lines[i].requested/1000);
          $(`[data-offer="${i}"]`).value=r.value;
        }
      }
      saveReview(o);
      offersFor(o);
    }
    function suggest(o) {
      const groups=pickTotals(data);
      o.lines.forEach((l,i)=>{
        const g=groups.find(g=>g.week===o.week && g.row===l.row && g.unit===l.unit);
        const part=g.parts.findIndex(x=>x.key===o.key && x.index===i);
        const row=decisionsFor(o)[i];
        if (denials.includes(row.choice)) return;
        const amount=shareAvailable(g.parts,g.free,g.unit)[part];
        row.value=String((amount||l.requested)/1000);
        if (!amount) row.choice='Short harvest';
        $(`[data-offer="${i}"]`).value=row.value;
      });
      saveReview(o);
      offersFor(o);
    }
    function reviewProducts(o,note) {
      const draft=decisionsFor(o);
      const rows=o.lines.map((l,i)=>{
        const name=esc([l.name,l.variety].filter(Boolean).join(' · '));
        const weight=['lb','oz'].includes(l.unit);
        return `<div class="fo-product" data-product="${i}">
          <div class="fo-produce"><span data-photo="${i}" aria-hidden="true"></span>
            <div><b>${name}</b><small>${cash(l.cents)}/${esc(l.unit)}</small></div></div>
          <div class="fo-qty"><small>Requested</small><label>
            <input data-offer="${i}" aria-label="Quantity for ${name} in ${esc(l.unit)}" type="number" required
              inputmode="${weight?'decimal':'numeric'}" min="0" max="${l.requested/1000}" step="${weight?'0.001':'1'}" value="${esc(draft[i].value)}">
            <b>${esc(l.unit)}</b></label><small data-original hidden>Requested ${units(l,l.requested)}</small></div>
          <div><b data-stock></b><small data-free></small></div>
          <div class="fo-choose" role="group" aria-label="Decision for ${name}">
            <button type="button" data-yes aria-label="Approve ${name}">Approve</button>
            <button type="button" data-no aria-label="Deny ${name}">Deny</button>
          </div>
          <b class="fo-cost" id="fo-value-${i}"></b>
          <label class="fo-reason" hidden>Reason for chef
            <select aria-label="Reason for denying ${name}">${denials.map(d=>`<option>${d}</option>`).join('')}</select></label>
        </div>`;
      }).join('');
      const shortage=pickTotals(data).some(g=>g.need && g.parts.some(p=>p.key===o.key));
      return `<section class="fo-panel fo-review">
        <div class="fo-row"><h3>${esc(o.name)}</h3><b class="fo-state">Pending</b></div>
        <small>Delivery · ${date(o.day)} · ${o.lines.length} ${o.lines.length===1?'item':'items'}</small>${note}
        ${reviewingSplit?'<p class="fo-note">Review this kitchen’s split.</p>':''}
        <div class="fo-product fo-head" aria-hidden="true"><span>Product</span><span>Requested</span><span>Availability</span><span>Decision</span><span>Amount</span></div>
        ${rows}
        ${shortage?`<div class="fo-pack">${button('share','Suggest proportional split')}${button('picks','Pick list')}</div>`:''}
        <div class="fo-commit"><p id="fo-impact" role="status"></p>
          <div><div><small data-subtotal></small><b id="fo-total"></b></div>
            ${button('decline','Decline order','class="fo-decline"')}
            ${button('rest','Approve rest','hidden')}
            ${button('reserve','Confirm order','class="fo-main" disabled')}</div>
          ${button('approve','Approve and invoice now','class="fo-quiet" hidden')}
        </div></section>`;
    }
    function review(o) {
      if (!o) return '<div class="fo-panel"><h3>No orders here</h3><p>Refresh to check for new requests.</p></div>';
      const pack = o.state==='reserved';
      const pending = o.state==='pending';
      const requested = l => o.lines.filter(x => x.row===l.row && x.unit===l.unit).reduce((n,x) => n+holdOf(x),0);

      const note = o.note ? `<p class="fo-note">${esc(o.note)}</p>` : '';
      if (pending && !confirm) return reviewProducts(o,note);
      const item = (l,i) => {
        const s = stock(o,l);
        if (pack && !holdOf(l) && !confirm) return `<input type="number" hidden data-pack="${i}" value="0">
          <input type="checkbox" hidden data-checked="${i}" checked disabled><input hidden type="checkbox" data-loss="${i}">`;
        const declined=o.state==='declined'||confirm==='decline';
        const n = declined?0:l.final ?? holdOf(l);
        const reason=l.declineReason||l.reservationReason||(pending && declined && decisionsFor(o)[i].choice);
        const remains = Math.max(0,s ? s.free + (pack ? o.planned?Math.min(requested(l),s.byDay?.[o.day]?.stock??0):requested(l) : 0) : 0);
        return `<div class="fo-item"><div class="fo-row"><div><b>${esc(l.name)}</b>${l.variety?' · '+esc(l.variety):''}
        <small>${pending||pack?'Requested '+units(l,l.requested)+(pack?' · approved '+units(l,holdOf(l)):'')+' · '+cash(l.cents)+'/'+esc(l.unit):
          units(l,n)+' × '+cash(l.cents)+(n!==l.requested?' · requested '+units(l,l.requested):'')}</small>
        ${pack?`<small>Pack up to ${units(l,Math.min(n,remains))} on this line${remains<requested(l)?' · short harvest':''}</small>`:
          denials.includes(reason)?`<small>Denied · ${esc(reason)}</small>`:''}
        </div><b id="fo-value-${i}">${cash(line(l,n))}</b></div>
        ${pack&&!confirm?`<div class="fo-pack"><label>Packed (${esc(l.unit)}) <input data-pack="${i}" type="number" required min="0" max="${n/1000}"
          step="${['lb','oz'].includes(l.unit)?'0.001':'1'}" value="${n/1000}" inputmode="decimal"></label>
        <label><input type="checkbox" data-checked="${i}"> Packed</label>
        <label hidden id="fo-left-${i}"><input type="checkbox" data-loss="${i}"> Record the rest as loss</label>
        <small role="status" id="fo-return-${i}"></small></div>`:''}</div>`;
      };
      const allow = data.mode!=='off';
      const controls =
        pack ? `<p>Check each packed line. Unpacked quantities return to stock unless marked as loss.</p>
          ${button('pack','Finish packing & invoice',`class="fo-main" ${allow?'':'disabled'}`)}` : '';
      const ask = confirm==='decline'?'Decline and release this order?' : 'Create the '+cash(total(o))+' invoice in QuickBooks?';
      const action = o.state==='final' ? readyCard(o) : confirm ? `<p>${ask}</p>${button('yes',confirm==='decline'?'Confirm decline':'Approve & invoice','class="fo-main"')}${button('back','Go back')}` :
        controls + (pending||pack ? button('decline','Decline order','class="fo-quiet"') : '');
      return `<section class="fo-panel"><div class="fo-row"><h3>${esc(o.name)}</h3><b class="fo-state">${o.dispatchedAt?'Sent':label[o.state]}</b></div>
        <small>Delivery requested for ${date(o.day)}</small>${note}

        ${o.lines.map(item).join('')}
        ${pack && !confirm && o.lines.some(l=>!holdOf(l))?`<details><summary>Denied at review</summary>${o.lines.filter(l=>!holdOf(l)).map(l=>`<small>${esc(l.name)} ${esc(l.variety)} · Requested ${units(l,l.requested)} · ${esc(l.reservationReason||'Unavailable')}</small>`).join('')}</details>`:''}
        <div class="fo-row fo-total"><b>${pack?'Packed total':pending?'Proposed total':o.state==='declined'?'Declined total':'Final total'}</b>
        <b id="fo-total">${cash(confirm==='decline'?0:total(o))}</b></div>${invoice(o)}
        <div class="fo-actions">${action}</div></section>`;
    }

    let forms = [];
    // A suggestion never writes an order. Recheck the reviewed order against fresh stock on reserve.
    const drafts = new Map(), splitBases = new Map();
    function reconcileSplits() {
      if (!data || !drafts.size) return;
      const keep = new Set();
      let reset = false;
      for (const g of pickTotals(data)) {
        const basis = splitStamp(g);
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
    let reviewingSplit = false, byCrop = false;
    const draftKey = p => JSON.stringify([p.key,p.index]);
    let groupWeek = '';
    function weekOrders(week) {
      return data.orders.filter(o=>o.week===week && o.state==='pending');
    }
    function allocation(o) {
      return o.lines.map((l,index)=>{
        if (denials.includes(decisionsFor(o)[index].choice)) return 0;
        const value=drafts.get(draftKey({key:o.key,index}));
        return value ?? (stock(o,l)?.free>=l.requested ? l.requested : 0);
      });
    }
    function weeklyReview() {
      const pending=weekOrders(groupWeek);
      const partial=pending.find(o=>decisionsFor(o).some((r,i)=>r.choice || Number(r.value)*1000!==o.lines[i].requested));
      if (partial) return `<section class="fo-panel"><h3>Finish product review</h3>
        <p>Confirm the changes for ${esc(partial.name)} before splitting the other orders.</p>
        <div class="fo-actions">${button('inspect','Review '+esc(partial.name),`class="fo-main" data-key="${esc(partial.key)}"`)}
        ${button('cancel-group','Back')}</div></section>`;
      const ready=pending.every(o=>allocation(o).some(n=>n>0));
      const summaries=pending.map(o=>{
        const values=allocation(o);
        const amount=o.lines.reduce((n,l,i)=>n+line(l,values[i]),0);
        return `<section class="fo-panel">
          <div class="fo-row"><h3>${esc(o.name)}</h3><b>${cash(amount)}</b></div>
          <small>${date(o.day)}${o.note?' · '+esc(o.note):''}</small>
          ${o.lines.map((l,i)=>`<div class="fo-item fo-row"><span>${esc(l.name)}</span><b class="${values[i]<l.requested?'fo-short':''}">${units(l,values[i])}${values[i]<l.requested?' of '+units(l,l.requested):''}</b></div>`).join('')}
          ${amount?'':'<p class="fo-warn">No produce assigned. Adjust the split or decline this order separately.</p>'}
        </section>`;
      }).join('');
      return `<div class="fo-batches"><section class="fo-panel fo-route">
        <h3>Review the split</h3><small>Week of ${date(groupWeek)} · ${pending.length} orders</small>
        <p>Each kitchen will see its reserved quantities. Invoices wait for packing.</p>
        ${button('cancel-group','Edit amounts')}</section>${summaries}
        <section class="fo-panel fo-actions">${button('save-group','Reserve all '+pending.length+' orders together','class="fo-main" '+(ready?'':'disabled'))}</section></div>`;
    }
    function groupActions(groups) {
      if (!data.groupReservations) return '';
      const weeks=[...new Set(groups.map(g=>g.week))];
      return weeks.filter(week=>weekOrders(week).length>1 && weekOrders(week).length<=90).map(week=>{
        const pending=weekOrders(week);
        const kitchens=new Set(pending.map(o=>o.buyer)).size;
        const shortages=groups.filter(g=>g.week===week&&g.need);
        return `<section class="fo-panel fo-route">
          <div class="fo-row"><h3>Week of ${date(week)}</h3><b>${pending.length} orders</b></div>
          <p>${kitchens} ${kitchens===1?'kitchen':'kitchens'} · ${shortages.length ? shortages.map(g=>esc(g.name)+' '+units(g,g.need)+' short').join(' · ') : 'All requested crops covered'}</p>
          <div class="fo-actions">${button('review-group','Review weekly split',`class="fo-main" data-week="${week}"`)}</div>
        </section>`;
      }).join('');
    }
    function drawSplit(g,i) {
      const shares = shareAvailable(g.parts,g.free,g.unit);
      return `<div class="fo-row"><b>Divide ${units(g,g.free)}</b>
        ${button('resetSplit','Proportional',`class="fo-quiet" data-i="${i}"`)}</div>
        ${g.parts.map((p,j)=>`<div class="fo-portion">
          <label for="fo-part-${i}-${j}">${esc(p.name)}
          <small>${date(p.day)} · ${units(g,p.amount)} requested${p.variety?' · '+esc(p.variety):''}</small></label>
          <input id="fo-part-${i}-${j}" type="number" required min="0" max="${p.amount/1000}" step="${['lb','oz'].includes(g.unit)?'0.001':'1'}"
            inputmode="decimal" data-split="${i}" value="${(drafts.get(draftKey(p)) ?? shares[j])/1000}">
          <b>${esc(g.unit)}</b></div>`).join('')}
        <small id="fo-balance-${i}" role="status"></small>
        <div class="fo-pack">${[...new Set(g.parts.map(p=>p.key))].map(key=>{
          const part=g.parts.find(p=>p.key===key);
          return button('reviewSplit','Review '+esc(part.name)+' · '+date(part.day),`data-key="${esc(key)}"`);
        }).join('')}</div>`;
    }
    function checkSplits() {
      const blocked = new Set();
      const blockedWeeks=new Set();
      forms.forEach(({g},i)=>{
        const fields = [...host.querySelectorAll(`[data-split="${i}"]`)];
        if (!fields.length) return;
        const values = fields.map(el=>el.validity.valid ? Math.round(el.valueAsNumber*1000) : NaN);
        const rest = splitBalance(g,values), basis = splitStamp(g);
        const output = $(`#fo-balance-${i}`);
        output.textContent = rest===null?'Check each quantity against the request.':rest<0?
          'Reduce by '+units(g,-rest)+' before review.':rest>0?units(g,rest)+' will stay free.':'All free stock assigned. Review the split to reserve.';
        output.classList.toggle('fo-short',rest===null || rest<0);
        if(rest===null||rest<0)blockedWeeks.add(g.week);
        g.parts.forEach((p,j)=>{
          if (rest===null || rest<0) blocked.add(p.key);
          else { drafts.set(draftKey(p),values[j]); splitBases.set(draftKey(p),basis); }
        });
      });
      for(const b of host.querySelectorAll('[data-go="review-group"]'))b.disabled=blockedWeeks.has(b.dataset.week);
      for (const b of host.querySelectorAll('[data-go="reviewSplit"]')) b.disabled=blocked.has(b.dataset.key);
    }
    function fillSplit(o) {
      o.lines.forEach((l,index)=>{
        const n = drafts.get(draftKey({key:o.key,index}));
        const row=decisionsFor(o)[index];
        if (n!=null && !denials.includes(row.choice)) {
          row.value=String((n||l.requested)/1000);
          row.choice=n?'approve':'Short harvest';
          $(`[data-offer="${index}"]`).value=row.value;
        }
      });
      offersFor(o);
    }
    function taskPick(group) {
      const age = (Date.parse(localDay())-Date.parse(group.week))/86400000;
      if (age<0) return '<small>Record harvest during the delivery week.</small>';
      if (age>=7) return '<small>Check this past week in Recorded harvest.</small>';
      return button('record-task','Record harvest in Tasks','class="fo-quiet"');
    }
    function pickList() {
      if (groupWeek) return weeklyReview();
      const groups = pickTotals(data,source).sort((a,b)=>Number(!!b.need)-Number(!!a.need));
      forms = [];
      return `<div class="fo-batches">${groupActions(groups)}${groups.map((g,i)=>{
          const options = g.need && source ? pickSources(source.app,source.F,g,localDay()) : [];
          forms[i] = {g,options,id:options.length?crypto.randomUUID():null};
          const locked = data.orders.filter(o=>o.week===g.week && o.state==='reserved').map(o=>{
            const n = o.lines.reduce((n,l)=>n+(l.row===g.row && l.unit===g.unit ? holdOf(l) : 0),0);
            return n?`<small>${esc(o.name)} · ${units(g,n)} reserved</small>`:'';
          }).join('');
          return `<section class="fo-panel"><div class="fo-row"><h3>${esc(g.name)}</h3>
            <b class="${g.need?'fo-short':'fo-covered'}">${g.need?'Pick '+units(g,g.need):'Covered'}</b></div>
            <small>Week of ${date(g.week)} · ${units(g,g.requested)} pending · ${units(g,g.free)} free</small>
            <div class="fo-meter" aria-hidden="true"><i style="flex:${g.held}"></i><i style="flex:${Math.max(0,g.free)}"></i><i style="flex:${g.need}"></i></div>
            ${locked}
            ${options.length?`<details><summary>Record today’s harvest</summary>
              <form data-pick="${i}">
                <select aria-label="Harvest planting" style="max-width:100%" required>
                  <option value="">Choose a bed and planting</option>
                  ${options.map((p,j)=>`<option value="${j}">${esc(p.label)}</option>`).join('')}
                </select>
                <label>Quantity entered as<select data-basis><option value="marketable">Marketable only</option>
                  <option value="total">Total including culls</option></select></label>
                <div class="fo-weights">${['Quantity','Culls'].map((label,j)=>`<label>${label} (${esc(g.unit)}) <input type="number" inputmode="decimal" required min="0" max="100000" step="${source.F.counted(g.unit)?1:0.001}" value="${j?'0':''}"></label>`).join('')}</div>
                <small role="status"></small>
                <button type="submit" class="fo-main">Review basket</button>
              </form></details>`:g.need && source ? taskPick(g) : ''}
            <div class="fo-item">${g.free>0 && (g.need || g.parts.some(p=>drafts.has(draftKey(p)))) ? drawSplit(g,i) :
              `<div class="fo-pack">${g.parts.map(p=>button('fromPack',esc(p.name)+' · '+date(p.day)+' · '+units(g,p.amount)+(p.variety?' · '+esc(p.variety):''),`data-key="${esc(p.key)}"`)).join('')}</div>`}
            </div>
          </section>`;
        }).join('')||'<p>No requests waiting for approval.</p>'}
        </div>`;
    }
    function packingList() {
      const groups = new Map();
      const days = deliveryDays(data).filter(d=>d.reserved);
      const current = days.find(d=>d.day===selectedDay) || days[0];
      const crates = current?.orders.filter(o=>o.state==='reserved') || [];
      if (current) selectedDay = current.day;
      const chooseDate = days.length ? `<select data-delivery aria-label="Packing date">${days.map(d=>
        `<option value="${d.day}" ${d===current?'selected':''}>${date(d.day)} · ${d.reserved} to pack</option>`).join('')}</select>` : '';
      const edits = new Map(crates.map(o=>[o.key,crateDraft(o,packEdits.get(o.key))]));
      function card(o) {
        const draft = edits.get(o.key);
        const changed = draft?.changed;
        const amount = changed ? draft.amount===null ? 'Check weight' : 'Draft '+cash(draft.amount) : cash(total(o));
        const amounts = o.lines.map((l,i)=>{
          const n = changed ? draft.amounts[i] : holdOf(l);
          return holdOf(l)?esc(l.name)+' '+(n===null?'—':units(l,n)):'';
        }).filter(Boolean);
        return button('fromPack',`<span class="fo-row"><b>${esc(o.name)}</b><b>${amount}</b></span>
          <small>${date(o.day)} · ${draft?.checked || 0} of ${amounts.length} checked</small>
          <span>${changed?'Draft':'Reserved'} · ${amounts.join(' · ')}</span>
          ${changed?`<small>Reserved · ${o.lines.filter(l=>holdOf(l)).map(l=>units(l,holdOf(l))).join(' · ')} · ${cash(total(o))}</small>`:''}`,
        `class="fo-crate" data-key="${esc(o.key)}"`);
      }
      for (const o of crates) {
        for (const [index,l] of o.lines.entries()) {
          if (!holdOf(l)) continue;
          const key = [o.day,l.row,l.variant,l.unit].join('|');
          if (!groups.has(key)) groups.set(key,{day:o.day,...l,amount:0,parts:[]});
          const g = groups.get(key);
          g.amount += holdOf(l);
          const d = edits.get(o.key);
          g.parts.push({key:o.key,name:o.name,amount:holdOf(l),draft:d ? d.amounts[index] : holdOf(l)});
        }
      }
      const rows = [...groups.values()].sort((a,b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
      if (!crates.length) {
        return `<section class="fo-panel"><h3>No crates waiting to pack</h3>
          <div class="fo-actions">${button('day','Check deliveries','class="fo-main"')}</div></section>`;
      }
      const switcher = `<div class="fo-row"><h3>Pack list</h3>${chooseDate}</div>
        <div class="fo-toggle">${button('kitchens','By kitchen',`aria-pressed="${!byCrop}"`)}${button('crops','By crop',`aria-pressed="${byCrop}"`)}</div>`;
      if (!byCrop) return `<div class="fo-panel">${switcher}
        <div class="fo-actions">${crates.map(card).join('')}</div></div>`;
      function cropDraft(g) {
        if (!g.parts.some(p=>p.draft!==p.amount)) return '';
        return g.parts.some(p=>p.draft===null) ? ' · Check draft amounts' :
          ' · Draft '+units(g,g.parts.reduce((sum,p)=>sum+p.draft,0));
      }
      return `<div class="fo-panel">${switcher}<small>Choose a kitchen to finish packing.</small>
        ${rows.map(g => `<div class="fo-item"><div class="fo-row"><b>${esc(g.name)}${g.variety?' · '+esc(g.variety):''}</b>
          <b>${units(g,g.amount)} reserved</b></div><small>${date(g.day)}${cropDraft(g)}</small><div class="fo-pack">
          ${g.parts.map(p => button('fromPack',esc(p.name)+' · '+units(g,p.amount)+' reserved'+
            (p.draft===p.amount?'':p.draft===null?' · Check draft':' · Draft '+units(g,p.draft)),`data-key="${p.key}"`)).join('')}</div></div>`).join('') ||
            '<p>Nothing is waiting for packing.</p>'}</div>`;
    }
    function supply() {
      const rows = data.stock.filter(s => s.picked || s.held || s.out || s.other).sort((a,b) => b.week.localeCompare(a.week));
      return `<div class="fo-panel"><h3>Marketable harvest</h3><small>Monday through Sunday. Record farm stand sales and other use once. No carryover between weeks.</small>
        ${rows.map(s => {
          const c = otherUseConstraints(s);
          return `<div class="fo-item"><div class="fo-row"><b>${esc(stockName(s,data,source))} · ${date(s.week)}</b><b>${units(s,s.free)} free</b></div>
        <small>${units(s,s.picked)} harvested · ${units(s,s.held)} held · ${units(s,s.out)} final · ${units(s,s.other)} other</small>
        ${Number(c.max)>0?`<details><summary>Record other use</summary><form data-stock="${data.stock.indexOf(s)}">
          <select aria-label="Reason"><option>Farm stand</option><option>Donation</option><option>Spoilage</option><option>Farm use</option></select>
          <input type="number" aria-label="Amount in ${esc(s.unit)}" placeholder="${esc(s.unit)}" inputmode="${c.inputmode}" min="${c.min}" max="${c.max}" step="${c.step}" required>
          <button type="submit">Record</button></form></details>`:''}</div>`;
        }).join('') || '<p>No marketable harvest recorded yet.</p>'}</div>`;
    }
    function paint() {
      const errorBar = error ? `<p class="fo-warn" role="status">${esc(error)}</p>` : '';
      if (waiting) {
        host.innerHTML = `<section class="fo-panel"><h3>Basket saved on this device</h3>
          <p>${esc(waiting.choice.label)}</p>
          <p>${units(waiting.group,Math.round(waiting.marketable*1000))} good · ${units(waiting.group,Math.round(waiting.culls*1000))} culled</p>
          <small>Waiting for Cloud sync. Orders will update when the new harvest is confirmed.</small>
          ${errorBar}<div class="fo-actions">${button('refresh','Check sync and orders','class="fo-main"')}</div></section>`;
        return;
      }
      if (!data) {
        host.innerHTML = errorBar+button('refresh','Refresh orders');
        return;
      }
      const orders = list();
      const o = active();
      const count = state => data.orders.filter(x => x.state===state).length;
      const primary = [['day','Delivery'],['picks','Pick list'],['packlist','Pack list']];
      const more = [['work','Open'],['books','Invoices'],['stock','Harvest'],['all','All orders']];
      const expanded = more.some(([k])=>filter===k);
      const tabButton = ([k,t])=>button(k,t,`aria-pressed="${filter===k}"`);
      const nav = `<div class="fo-tabs">${primary.map(tabButton).join('')}
        ${button('more','More',`aria-expanded="${expanded}" aria-controls="fo-more"`)}</div>
        <div id="fo-more" class="fo-tabs" ${expanded?'':'hidden'}>${more.map(tabButton).join('')}</div>`;
      const rows = orders.map(x => `<button data-go="choose" data-key="${x.key}" aria-pressed="${selected===x.key}">
        <div class="fo-row"><b>${esc(x.name)}</b><b>${x.state==='reserved'?'Held ':''}${cash(total(x))}</b></div><small>${date(x.day)} · ${summary(x)}</small></button>`).join('');
      host.innerHTML = `<div class="fo-row fo-top"><div><h2>Restaurant orders</h2>
        <small>${count('pending')} to review · ${count('reserved')} to pack · ${data.orders.filter(x => x.invoice?.state==='created').length} invoiced</small></div>
        ${button('refresh','Refresh')}</div><p class="fo-result" role="status" data-changes hidden>Orders changed. Refresh before confirming.</p>${nav}${errorBar}
        ${data.mail?'<small class="fo-sandbox">'+(data.mail.ready?'Farm email on':'Farm email waiting for sender')+
          (data.mail.pending?' · '+data.mail.pending+' queued':'')+(data.mail.review?' · '+data.mail.review+' need review':'')+
          (data.mail.accepted?' · '+data.mail.accepted+' accepted':'')+'</small>':''}
        ${data.mode==='off'?'<p>Connect QuickBooks before final approval. Reservations still work.</p>':data.mode==='sandbox'?'<small class="fo-sandbox">QuickBooks sandbox</small>':''}
        ${confirmed?`<p role="status" class="fo-result">${esc(confirmed)}</p>`:''}
        ${deficits()}
        ${filter==='day'?dayView():filter==='picks'?pickList():filter==='stock'?supply():filter==='packlist'?packingList():`<div class="fo-grid"><div class="fo-list">${rows}</div>${review(o)}</div>`}`;
      if (selected) {
        const chosen = host.querySelector('.fo-list [aria-pressed="true"]');
        if (chosen?.parentElement) chosen.parentElement.scrollLeft = chosen.offsetLeft - chosen.parentElement.offsetLeft;
      }
      if (filter==='picks') checkSplits();
      if (o?.state==='pending' && $('[data-offer]')) {
        for (const node of host.querySelectorAll('[data-photo]')) {
          const l=o.lines[Number(node.dataset.photo)];
          if (root.LRFThumbs?.el) node.append(root.LRFThumbs.el({cropId:l.row.split('__')[0],
            varietyId:l.variant||undefined,label:l.name,size:44}));
          else node.textContent=l.name[0];
        }
        offersFor(o);
      }
      if (o?.state==='reserved' && $('[data-pack]') && !confirm) {
        restoreEdits(o);
        updatePack();
      }
    }
    function packed() {
      return [...host.querySelectorAll('[data-pack]')].map((input,i) => ({
        amount:Math.round(input.valueAsNumber*1000),loss:$(`[data-loss="${i}"]`).checked
      }));
    }
    function updatePack() {
      let amount = 0;
      const o = active();
      let valid = true;
      const quantities = packed();
      const free = new Map();
      o.lines.forEach((l,i) => {
        const field = $(`[data-pack="${i}"]`);
        const q = quantities[i];
        if (!holdOf(l)) return;
        $(`#fo-left-${i}`).hidden = !(q.amount < holdOf(l));
        if (q.amount===holdOf(l)) $(`[data-loss="${i}"]`).checked = false;
        const rest = holdOf(l)-q.amount;
        const hint = $(`#fo-return-${i}`);
        field.setAttribute('aria-describedby','fo-return-'+i);
        field.setAttribute('aria-invalid',String(!field.validity.valid));
        hint.classList.toggle('fo-short',!field.validity.valid);
        hint.textContent = !field.validity.valid ? field.validity.rangeOverflow ?
          'Approved limit is '+units(l,holdOf(l))+'. Reduce the packed amount.' :
          ['lb','oz'].includes(l.unit)?'Enter a weight from zero to '+units(l,holdOf(l))+' with up to three decimals.':
          'Enter a whole count from zero to '+holdOf(l)/1000+'.' : rest>0 ?
          units(l,rest)+(q.loss?' counts as packing loss.':' returns to free stock.') : '';
        const n = line(l,q.amount);
        $(`#fo-value-${i}`).textContent = field.validity.valid ? cash(n) : '—';
        amount += n;
        const s = stock(o,l);
        if (!free.has(s)) {
          const own=o.lines.reduce((sum,x)=>sum+(x.row===l.row && x.unit===l.unit?holdOf(x):0),0);
          free.set(s,(s?.free??0)+(o.planned?Math.min(own,s?.byDay?.[o.day]?.stock??0):own));
        }
        free.set(s,free.get(s)-(q.loss?holdOf(l):q.amount));
        if (!field.validity.valid || (q.amount>0 && !n)) valid = false;
      });
      $('#fo-total').textContent = valid ? cash(amount) : '—';
      const finish = $('[data-go="pack"]');
      finish.textContent = 'Finish packing & invoice'+(valid && amount>0?' · '+cash(amount):'');
      finish.disabled = !valid ||
        o.lines.some((l,i)=>holdOf(l)&&!$(`[data-checked="${i}"]`).checked) || amount<=0 || data.mode==='off' || [...free.values()].some(n => n<0);
    }
    async function run(input) {
      if (busy) return;
      saveEdits();
      clearTimeout(timer);
      busy = true;
      host.inert = true;
      error = '';
      confirm = '';
      try {
        confirmed = '';
        data = await call({...input,revision:data?.revision});
        dropReviews();
        reconcileSplits();
        if (input.action==='list' && filter==='books' && ['queued','posting'].includes(active()?.invoice?.state)) {
          timer = setTimeout(()=>{
            if (host.isConnected && !document.hidden && filter==='books' && source?.app.state.view==='orders') run({action:'list'});
          },5000);
        }
        if (input.action==='list') {
          for (const saved of packEdits.values()) {
            for (const line of saved) line.checked = false;
          }
        }
        else packEdits.delete(input.key);
        if (input.action==='reserve-group') {
          filter='packlist';
          selectedDay=data.orders.filter(o=>input.orders.some(x=>x.key===o.key)).map(o=>o.day).sort()[0];
          confirmed=input.orders.length+' orders reserved. Pack each kitchen separately.';
        }
        if (input.action==='dispatch') {
          filter = 'day';
          confirmed = 'Dispatch saved. The chef can see it under My orders.';
        }
        if (input.action==='reserve' && reviewingSplit) {
          filter = data.orders.some(o=>o.state==='pending') ? 'picks' : 'packlist';
        }
        reviewingSplit = false;
        if (['approve','pack','retry'].includes(input.action)) filter = 'books';
        if (input.action==='decline') filter = 'all';
        if (input.action==='reserve' && filter==='work') {
          filter = pickTotals(data).some(g=>g.approvedOrders?.some(o=>o.key===input.key))?'picks':'packlist';
        }
        if (!list().some(x => x.key===selected)) selected = list()[0]?.key;
        if (active()?.invoice && ['queued','posting'].includes(active().invoice.state) && input.action!=='list') {
          timer = setTimeout(() => {
            if (host.isConnected && filter==='books' && active()?.invoice) run({action:'list'});
          },2500);
        }
      } catch (e) {
        error = e.message || 'Refresh to check this order.';
      } finally {
        busy = false;
        host.inert = false;
        paint();
        if (input.action!=='list') host.closest('.view-orders')?.scrollTo(0,0);
      }
    }
    host.onchange = e => {
      if (e.target.closest('.fo-reason')) {
        return changeChoice(active(),Number(e.target.closest('[data-product]').dataset.product),e.target.value);
      }
      if (e.target.matches('[data-delivery]')) {
        selectedDay = e.target.value;
        paint();
      }
      if (e.target.closest('[data-pick]')) editPick(e.target.form);
    };
    host.oninput = e => {
      if (e.target.closest('[data-pick]')) editPick(e.target.form);
      if (e.target.matches('[data-split]')) checkSplits();
      if (e.target.matches('[data-offer]')) {
        const o=active(), row=decisionsFor(o)[Number(e.target.dataset.offer)];
        row.value=e.target.value;
        row.choice=null;
        saveReview(o);
        offersFor(o);
      }
      if (e.target.matches('[data-pack],[data-loss]')) {
        const i = e.target.dataset.pack ?? e.target.dataset.loss;
        $(`[data-checked="${i}"]`).checked = false;
      }
      if (e.target.matches('[data-pack],[data-loss],[data-checked]')) {
        updatePack();
        saveEdits();
      }
    };
    host.onsubmit = e => {
      e.preventDefault();
      const form = e.target;
      if (busy || !data) return;
      if (form.dataset.pick!=null) return capturePick(form);
      const entry = data.stock[+form.dataset.stock];
      const field = form.querySelector('input');
      const amount = otherUseAmount(entry, field.value);
      if (!amount) {
        confirmed = '';
        error = 'Check the amount and selling unit.';
        paint();
        return;
      }
      return run({action:'other',row:entry.row,unit:entry.unit,week:entry.week,amount,reason:form.querySelector('select').value});
    };
    host.onclick = e => {
      const choice=e.target.closest('[data-yes],[data-no]');
      if (choice && !busy) {
        const row=choice.closest('[data-product]');
        changeChoice(active(),Number(row.dataset.product),choice.getAttribute('aria-pressed')==='true'?null:
          choice.hasAttribute('data-yes')?'approve':'Unavailable');
        if (choice.getAttribute('aria-pressed')==='true') row.scrollIntoView({block:'nearest'});
        return;
      }
      const b = e.target.closest('[data-go]');
      if (!b || b.disabled || busy) return;
      const k = b.dataset.go;
      if (k==='more') {
        const group = $('#fo-more');
        group.hidden = !group.hidden;
        b.setAttribute('aria-expanded',String(!group.hidden));
        return;
      }
      if (k==='record-task' && source) {
        source.app.setView('sow');
        document.querySelector('#swWrap .tk-pick')?.click();
        return;
      }
      if (k==='review-group') {
        checkSplits();
        if(b.disabled)return;
        groupWeek=b.dataset.week;
        paint();
        host.closest('.view-orders')?.scrollTo(0,0);
        return;
      }
      if (k==='cancel-group') {
        groupWeek='';
        paint();
        return;
      }
      if (k==='save-group' && groupWeek) {
        const week=groupWeek;
        const orders=weekOrders(week).map(o=>({key:o.key,buyer:o.buyer,year:o.season,amounts:allocation(o)}));
        groupWeek='';
        return run({action:'reserve-group',week,orders});
      }
      groupWeek='';
      if (k==='rest') return changeChoice(active(),null);
      if (k==='share') return suggest(active());
      if (k==='refresh') {
        saveEdits();
        return waiting?checkBasket():run({action:'list'});
      }
      confirmed = '';
      saveEdits();
      if (k==='inspect') {
        selected = b.dataset.key;
        selectedDay = active().day;
        filter = active().state==='final'?'books':'work';
        reviewingSplit = false;
      }
      if (k==='resetSplit') {
        const g = forms[+b.dataset.i].g;
        const shares = shareAvailable(g.parts,g.free,g.unit);
        host.querySelectorAll(`[data-split="${b.dataset.i}"]`).forEach((el,j)=>el.value=shares[j]/1000);
        return checkSplits();
      }
      if (k==='crops' || k==='kitchens') byCrop = k==='crops';
      if (k==='reviewSplit') {
        checkSplits();
        if (b.disabled) return;
        reviewingSplit = true;
        selected = b.dataset.key;
        selectedDay = active().day;
        filter = 'work';
      }
      if (k==='fromPack' || k==='choose' || ['day','work','picks','packlist','books','all','stock'].includes(k)) reviewingSplit = false;
      if (k==='fromPack') filter = 'work';
      if (k==='choose' || k==='fromPack') {
        selected = b.dataset.key;
        selectedDay = active().day;
      }
      if (['day','work','picks','packlist','books','all','stock'].includes(k)) {
        filter = k;
        selected = list()[0]?.key;
      }
      if (k==='yes' || ['reserve','pack','retry'].includes(k)) {
        const o = active();
        const action = k==='yes' ? confirm : k;
        const amounts=action==='reserve'?offersFor(o):undefined;
        if (action==='reserve' && !amounts) return;
        let decisions;
        if (o.state==='pending' && data.lineReview) {
          const rows=decisionsFor(o);
          if (action==='reserve') decisions=rows.map(r=>r.choice||'approve');
          if (action==='decline' && rows.every(r=>denials.includes(r.choice))) decisions=rows.map(r=>r.choice);
        }
        return run({action,amounts,decisions,fixed:action==='reserve' && reviewingSplit,key:o.key,buyer:o.buyer,year:o.season,packed:action==='pack'?packed():undefined});
      }
      confirm = ['approve','decline','dispatch'].includes(k) ? k : '';
      paint();
      if (k==='reviewSplit' && $('[data-offer]')) fillSplit(active());
      if (confirm) $('[data-go=yes]')?.scrollIntoView({block:'nearest'});
      if (['day','work','books','all','stock','reviewSplit','fromPack','picks','packlist','inspect'].includes(k)) host.closest('.view-orders')?.scrollTo(0,0);
    };
    if (source) source.notice = work => {
      const note = $('[data-changes]');
      if (note && data?.summary) {
        note.hidden = !Object.keys(work).some(k=>work[k]!==data.summary[k]);
      }
    };
    if (source) source.resume = () => {
      if (busy || waiting || confirm || groupWeek || $('details[open] [data-pick]')) return;
      if (filter==='work' && active()?.state==='pending' && $('[data-offer]')) return;
      saveEdits();
      return run({action:'list'});
    };
    host.innerHTML = '<p role="status">Checking restaurant orders…</p>';
    return run({action:'list'});
  }
  const api = {init,enabled,visible,open,mount,harvestOf,pickTotals,pickSources,savePick,shareAvailable,splitBalance,
    basketWeights,basketDraft,commitBasket,refreshBasket,deliveryDays,uncovered,crateDraft,splitStamp,
    stockName,otherUseConstraints,otherUseAmount};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrders = api;
})(globalThis);
