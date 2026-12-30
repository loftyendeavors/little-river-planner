/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Inventory: what is picked and still free, the oldest first, and who to offer it to. The amounts are the order service's own
   (js/orders.js reads them); this file only says which picking is left (js/keeping.js) and draws it. */
(function(root) {
  'use strict';
  const K = typeof module === 'object' && module.exports ? require('./keeping.js') : root.LRFKeeping;
  // A picking past its days is shown for a week, so that it can be written off, and then no more: much is given away or thrown out unrecorded.
  const LINGER = 7;
  const same = (a,b) => a.row===b.row && a.unit===b.unit;
  const slotOf = s => [s.row,s.unit,s.week].join('|');
  const amountOf = l => l.final ?? l.approved ?? l.requested;
  const live = o => o.state==='reserved' || o.state==='final';

  /**
   * The page's three groups. old: past half its days, or past them all ('gone'). free: the rest of what can be sold. done: this
   * week's crops with nothing free, and older ones used otherwise in the last week, whose entry can still be taken back (uses:
   * each with `on`, the day it was entered). Each row: the stock row, its amount, the oldest day in it, and what each kitchen is promised.
   */
  function read({stock,orders,picks,keepsOf,today,week,uses=[]}) {
    const promised = s => orders.filter(o=>live(o) && !o.dispatchedAt && o.week===s.week)
      .map(o=>({key:o.key,name:o.name,amount:o.lines.filter(l=>same(l,s)).reduce((n,l)=>n+amountOf(l),0)})).filter(p=>p.amount);
    const groups = new Map(), rows = [];
    for (const lot of K.lots(stock,picks,keepsOf,today)) {
      if (lot.days>lot.keeps+LINGER) continue;
      const id = slotOf(lot)+'|'+lot.state;
      if (!groups.has(id)) {
        groups.set(id,{id,state:lot.state,slot:stock.find(s=>slotOf(s)===slotOf(lot)),amount:0,date:lot.date,days:lot.days,cropId:lot.cropId,plantingIds:[],promised:[]});
        rows.push(groups.get(id));
      }
      const g = groups.get(id);
      g.amount += lot.amount;
      g.plantingIds = [...new Set([...g.plantingIds,...lot.plantingIds])];
    }
    for (const g of rows) {
      if (g.state==='fresh') g.promised = promised(g.slot);
      // What is used otherwise comes off the oldest picking too, so only that one can be written off.
      g.first = !rows.some(x=>slotOf(x.slot)===slotOf(g.slot) && x.date<g.date);
    }
    const used = s => uses.some(u=>slotOf(u)===slotOf(s) && u.on && K.age(u.on,today)<=LINGER);
    const done = stock.filter(s=>!(s.free>0) && (s.week===week ? s.picked || s.held || s.needed || s.out : used(s)))
      .map(s=>({id:slotOf(s)+'|done',state:'done',slot:s,amount:0,plantingIds:[],promised:promised(s)}));
    return {old:rows.filter(g=>g.state!=='fresh').sort((a,b)=>a.date.localeCompare(b.date)),free:rows.filter(g=>g.state==='fresh'),done};
  }

  /** Every kitchen with what it last had of a crop in this unit, the last buyer first; `next` is its next delivery still to go. */
  function buyers({kitchens,orders,rowIsCrop,unit,today}) {
    return kitchens.map(k=>{
      const mine = orders.filter(o=>o.buyer===k.id && live(o)).sort((a,b)=>b.day.localeCompare(a.day));
      const got = o => o.lines.filter(l=>l.unit===unit && rowIsCrop(l.row)).reduce((n,l)=>n+amountOf(l),0);
      const last = mine.find(got);
      const next = orders.filter(o=>o.buyer===k.id && o.day>=today && !o.dispatchedAt && ['pending','reserved'].includes(o.state)).sort((a,b)=>a.day.localeCompare(b.day))[0];
      return {...k,last:last && {day:last.day,amount:got(last)},next};
    }).sort((a,b)=>(b.last?.day || '').localeCompare(a.last?.day || '') || a.name.localeCompare(b.name));
  }

  /**
   * What one costs a kitchen, in cents, or 0: the price set for it, else the farm's own, else what it last paid. own: { unit, price } in
   * dollars; listed: one of those for each variety grown. Varieties at different prices give no one price for the crop, and none is
   * said. A price in another unit, on a declined order or for one variety says nothing about the crop.
   */
  function priceFor({slot,buyer,orders,own,listed}) {
    const unit = u => String(u || '').trim().toLowerCase();
    const cents = p => p && unit(p.unit)===unit(slot.unit) ? Math.max(0,Math.round(Number(p.price)*100)) || 0 : 0;
    if (cents(own)) return cents(own);
    const each = new Set((listed || []).map(cents));
    if (each.size>1) return 0;
    if ([...each][0]) return [...each][0];
    const paid = orders.filter(o=>o.buyer===buyer && live(o)).sort((a,b)=>b.day.localeCompare(a.day)).flatMap(o=>o.lines).find(l=>same(l,slot) && !l.variant);
    return paid?.cents || 0;
  }

  /** The page. kit: the drawing helpers of js/orders.js. at: { id, kitchen, words, wording } as the grower left it. */
  function page(model,at,kit) {
    const {esc,cash,units,unitName,icon,pic,nkey,button,part,name,detail} = kit;
    const amount = (s,n) => `<b class="np-iv-n">${n/1000}</b><small>${unitName(s.unit,n)}</small>`;
    const line = (g,{under,bar='',act=''}) => `<div class="np-iv-row" data-lot="${esc(g.id)}" ${g.id===at.id?'data-on':''}>
      ${button('iv',`<span class="np-iv-pic">${pic({...g.slot,name:name(g.slot)},48)}</span><span class="np-iv-nm"><b>${esc(name(g.slot))}</b><small ${g.state==='fresh'?'':'class="late"'}>${under}</small></span>
        <span class="np-iv-q">${amount(g.slot,g.amount)}</span>${bar || '<span class="np-iv-bar"></span>'}${icon('right')}`,`data-id="${esc(g.id)}" aria-pressed="${g.id===at.id}"`)}${act}</div>`;
    const bar = g => {
      const all = g.promised.reduce((n,p)=>n+p.amount,0)+g.amount;
      return `<span class="np-iv-bar"><span class="np-iv-meter" aria-hidden="true">${g.promised.map(p=>`<i style="flex-grow:${p.amount/all}"></i>`).join('')}<i data-free style="flex-grow:${g.amount/all}"></i></span>
        <small>${g.promised.map(p=>`${esc(p.name)} ${p.amount/1000}`).join(', ') || 'None yet'}</small></span>`;
    };
    const day = g => K.age(g.date,kit.today)===0 ? 'Today' : K.age(g.date,kit.today)<7 ? part(g.date,{weekday:'long'}) : part(g.date,{month:'long',day:'numeric'});
    const old = g => `${day(g)}, ${g.days} ${g.days===1?'day':'days'}`;
    const offer = (g,look) => nkey('iv','Offer',look,`data-id="${esc(g.id)}" aria-label="Offer ${esc(name(g.slot))}"`);
    const off = g => nkey('use','Write off','',`data-index="${g.slot.index}" data-reason="Spoilage" ${g.state==='gone'?`data-amount="${g.amount}"`:''} aria-label="Write off ${esc(name(g.slot))}"`);
    const none = !model.old.length && !model.free.length;
    const promised = model.done.every(g=>g.promised.length || g.slot.out || g.slot.needed);
    const list = `<section class="np-or-card np-iv-list">
      ${model.old.length?`<div class="np-iv-group"><header><h3>Getting old</h3><small>Free</small></header>${model.old.map(g=>line(g,{under:old(g),act:g.state==='gone'?off(g):offer(g,g.id===at.id?'white':'')})).join('')}</div>`:''}
      ${model.free.length?`<div class="np-iv-group"><header><h3>Free to sell</h3>${model.old.length?'':'<small>Free</small>'}<small class="np-iv-to">Promised</small></header>${model.free.map(g=>line(g,{under:day(g),bar:bar(g),act:offer(g,g.id===at.id?'white':'')})).join('')}</div>`:''}
      ${none?`<div class="np-iv-group"><p class="np-iv-none">${model.done.length?(promised?'Everything picked is promised.':'Nothing picked is free.'):'Nothing picked yet.'}</p></div>`:''}
      ${model.done.length?`<div class="np-iv-group"><header class="np-iv-done"><h3>${promised?'All promised':'Nothing free'}</h3><div>${model.done.map(g=>button('iv',pic({...g.slot,name:name(g.slot)},40),
        `data-id="${esc(g.id)}" aria-pressed="${g.id===at.id}" title="${esc(name(g.slot))}" aria-label="${esc(name(g.slot))}"`)).join('')}</div></header></div>`:''}</section>`;
    const g = [...model.old,...model.free,...model.done].find(x=>x.id===at.id);
    if (!g) return `<div class="np-iv">${list}</div>`;
    const d = detail(g), s = g.slot;
    const facts = [['picked',s.picked],['sent',s.out],['promised',s.held],['other use',s.other],['free',Math.max(0,s.free)],['to pick',s.needed || 0]].filter(x=>x[1]);
    return `<div class="np-iv" ${at.opened?'data-opened':''}>${list}<section class="np-or-card np-iv-one" data-panel aria-label="${esc(name(s))}">
      <header>${pic({...s,name:name(s)},72)}<div><h2 data-own>${g.amount?`${esc(units(s,g.amount))} of ${esc(name(s).toLowerCase())}`:esc(name(s))}</h2><p>${[g.date && 'Picked '+(day(g)==='Today'?'today':day(g)),...d.places.map(esc)].filter(Boolean).join(', ')}</p></div>
        ${g.amount && d.cents?`<p class="np-iv-worth"><b>${cash(Math.round(g.amount*d.cents/1000))}</b><small>at ${d.price}</small></p>`:''}</header>
      <p class="np-iv-facts">${facts.map(([word,n])=>`<span data-part="${word}" ${word==='to pick'?'class="late"':''}><b>${n/1000}</b> ${word}</span>`).join('')}</p>
      ${g.promised.length?`<p class="np-iv-for" ${g.state==='done'?'data-done':''}>Promised to ${g.promised.map(p=>`${esc(p.name)} ${p.amount/1000}`).join(', ')}</p>`:''}
      ${d.uses.map(u=>`<p class="np-iv-used"><span>${esc(units(s,u.amount))}, ${u.reason==='Spoilage'?'written off':esc(u.reason.toLowerCase())}</span>${button('use-undo','Undo',`class="np-or-link" data-id="${esc(u.id)}" aria-label="Undo: ${esc(units(s,u.amount))} of ${esc(name(s))}"`)}</p>`).join('')}
      ${!g.amount || g.state==='gone' || !d.kitchens.length?'':`<h3>Offer them to</h3><div class="np-iv-to-who">${d.kitchens.map(k=>button('iv-who',`<b>${esc(k.name)}</b><small>${k.had}</small>`,`data-id="${esc(k.id)}" aria-pressed="${k.id===d.who.id}"`)).join('')}</div>
        ${d.more?nkey('iv-more','More kitchens','quiet'):''}
        ${at.wording?`<textarea data-iv-words rows="4" aria-label="The message">${esc(d.words)}</textarea>`:`<p class="np-or-words">${esc(d.words)}</p>${button('iv-words','Change the words','class="np-or-link"')}`}
        <a class="np-key" data-look="go" data-iv-sms href="sms:?&body=${encodeURIComponent(d.words)}">Text ${esc(d.who.name)}</a>`}
      <div class="np-iv-keys">${d.into?nkey('iv-add','Add to an order','',`data-key="${esc(d.into)}"`):''}${g.amount && g.first?off(g):''}
        ${s.needed?nkey('harvest',icon('plus')+'Harvest','',`data-row="${esc(s.row)}" data-unit="${esc(s.unit)}" data-week="${s.week}" data-need="${s.needed}" aria-label="Record harvest of ${esc(name(s))}"`):''}</div></section></div>`;
  }
  const api = {read,buyers,priceFor,page};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrderStock = api;
})(typeof window === 'object' ? window : globalThis);
