/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Invoices: every packed order's invoice in one register, the open one as it reads, and the press that mails it. An invoice is made by
   QuickBooks when an order is packed (worker/orders/); nothing here changes an amount, and only QuickBooks' own balance says that a bill is paid. */
(function(root) {
  'use strict';
  const MOST = 40;
  const RANK = {send:0,again:0,unsure:0,address:0,trouble:0,look:0,making:1,practice:2,sent:2,paid:2};

  /**
   * One row for each packed order. state: 'send' ready to mail; 'address' nobody has checked where it goes; 'again' QuickBooks did not send it;
   * 'unsure' it may have been sent; 'trouble' not made; 'look' made, and to be looked at in QuickBooks; 'making'; 'practice'; 'sent'; 'paid'.
   * paid: what QuickBooks says is left, in cents, for each order that is paid in full or in part.
   * What waits for the grower stands first, then the newest delivery.
   */
  function read({orders,billing,total,practice,paid = {}}) {
    const stateOf = (o,j) => j.state==='check' ? j.id ? 'look' : 'trouble' : j.state!=='created' ? 'making' : paid[o.key]?.left===0 ? 'paid' : j.mail?.state==='sent' ? 'sent' :
      practice ? 'practice' : !billing(o.buyer).checked ? 'address' : j.mail?.state==='check' ? 'unsure' : j.mail ? 'again' : 'send';
    const rows = orders.filter(o=>o.state==='final' && o.invoice).map(o=>({key:o.key,buyer:o.buyer,name:o.name,day:o.day,number:o.invoice.number || '',total:total(o),
      state:stateOf(o,o.invoice),reason:o.invoice.mail?.reason || o.invoice.reason || '',sent:o.invoice.mail?.state==='sent' ? o.invoice.mail : null,left:paid[o.key]?.left || 0,pdf:!!o.invoice.id,order:o}));
    rows.sort((a,b)=>Math.min(1,RANK[a.state])-Math.min(1,RANK[b.state]) || b.day.localeCompare(a.day) || Number(b.number)-Number(a.number) || a.name.localeCompare(b.name));
    const unsent = rows.filter(r=>['send','address','again'].includes(r.state));
    return {rows,count:unsent.length,due:unsent.reduce((n,r)=>n+r.total,0)};
  }
  const toSend = (model,cash) => model.count ? `${model.count} to send, ${cash(model.due)}` : '';

  /** The page. kit: the drawing helpers of js/orders.js. at: { key, opened, all } as the grower left it. */
  function page(model,at,kit) {
    const {esc,cash,units,icon,nkey,button,part,line,billing,farm,connected,off} = kit;
    if (!model.rows.length) return `<section class="np-or-card np-or-none"><p>${off?'Invoices are made in QuickBooks.':'No invoices yet. Each packed order makes one.'}</p>${off && connected?nkey('qb','Connect QuickBooks','go'):''}</section>`;
    const day = d => part(d,{month:'long',day:'numeric'}), sentOn = m => new Date(m.at).toLocaleDateString('en-US',{month:'long',day:'numeric'});
    const mark = r => r.state==='trouble' ? '<b class="late">Not made</b>' : esc(r.number);
    const look = r => r.key===at.key ? 'white' : 'pale';
    const open = (r,words) => nkey('bi',words,look(r),`data-key="${esc(r.key)}" aria-label="${words}: ${esc(r.name)}, ${cash(r.total)}"`);
    const end = r => r.state==='paid' ? '<span>Paid</span>' : r.state==='sent' ? `<span>${r.left?cash(r.left)+' left':'Sent '+sentOn(r.sent)}</span>` : r.state==='making' ? '<span>Being made</span>' : r.state==='practice' ? '<span>Practice</span>' :
      r.state==='trouble' ? off ? '' : nkey('retry','Try again',r.key===at.key?'white':'',`data-key="${esc(r.key)}" aria-label="Try again: ${esc(r.name)}, ${cash(r.total)}"`) :
      r.state==='look' || r.state==='unsure' ? open(r,'Check') : open(r,r.state==='again'?'Send again':'Send');
    const shown = at.all ? model.rows : model.rows.slice(0,MOST);
    const list = `<section class="np-or-card np-bi-list"><header><span>Invoice</span><span>Delivery</span><span>Kitchen</span><span>Amount</span></header>
      ${shown.map(r=>`<div class="np-bi-row" data-bi="${esc(r.key)}" ${r.key===at.key?'data-on':''} ${r.state==='sent' || r.state==='paid'?'data-done':''}>${button('bi',
        `<span class="np-bi-no">${mark(r)}</span><span class="np-bi-day">${day(r.day)}</span><b class="np-bi-who">${esc(r.name)}</b><b class="np-bi-am">${cash(r.total)}</b>`,
        `data-key="${esc(r.key)}" aria-pressed="${r.key===at.key}"`)}<div class="np-bi-end">${end(r)}</div></div>`).join('')}
      ${shown.length<model.rows.length?`<footer>${nkey('bi-all',`All ${model.rows.length} invoices`,'quiet')}</footer>`:''}</section>`;
    const r = model.rows.find(x=>x.key===at.key);
    if (!r) return `<div class="np-bi">${list}</div>`;
    const b = billing(r.buyer), lines = r.order.lines.filter(l=>l.final);
    const paper = `<section class="np-bi-paper" aria-label="${esc(r.name)}’s invoice"><header><b>${esc(farm)}</b><div><b>${r.number?'Invoice '+esc(r.number):'Invoice'}</b><small>${part(r.day,{weekday:'long',month:'long',day:'numeric'})}</small></div></header>
      ${lines.map(l=>`<div class="np-bi-ln"><span>${esc(l.name)}${l.variety?`<small>${esc(l.variety)}</small>`:''}</span><span>${units(l,l.final)}</span><span>${cash(l.cents)}</span><span>${cash(line(l,l.final))}</span></div>`).join('')}
      <footer><b>Total</b><strong>${cash(r.total)}</strong></footer></section>`;
    const to = list => `<p class="np-bi-to">${list.map(e=>`<b>${esc(e)}</b>`).join('')}`;
    const pdf = r.pdf && connected ? nkey('pdf','View PDF','','aria-label="View the invoice PDF"') : '';
    const change = (b.want?'<p>The kitchen asked to change this.</p>':'')+button('bc-show',b.want?'See what it asks':'Change where it goes','class="np-or-link"');
    const words = {
      send:()=>`${to(b.emails)}<small>You checked it ${day(b.checked)}</small></p>${nkey('bill-yes','Send, '+cash(r.total),'go')}${pdf}${change}`,
      again:()=>`${to(b.emails)}</p><p class="late" role="status">${esc(r.reason)}</p>${nkey('bill-yes','Send again, '+cash(r.total),'go')}${pdf}${change}`,
      unsure:()=>`${to(b.emails)}</p><p class="late" role="status">${esc(r.reason)}</p>${pdf}${nkey('bill-yes','Send again, '+cash(r.total))}`,
      address:()=>`<p>Nobody has checked where this kitchen’s invoices go.</p>${nkey('bc-show','Check email and address','go')}${pdf}`,
      trouble:()=>`<p class="late" role="status">${esc(r.reason || 'QuickBooks did not make this invoice.')}</p>${off?'':nkey('retry','Try again','go')}`,
      look:()=>`<p class="late" role="status">${esc(r.reason || 'Check this invoice in QuickBooks.')}</p>${pdf}`,
      making:()=>`<p>${off?'Waits until QuickBooks is connected.':'Being made in QuickBooks.'}</p>${off && connected?nkey('qb','Connect QuickBooks','go'):''}`,
      practice:()=>`<p>Practice company: nothing is sent.</p>${pdf}`,
      sent:()=>`${to(r.sent.to.split(', '))}<small>Sent ${sentOn(r.sent)}</small></p>${r.left?`<p>${cash(r.left)} still to pay</p>`:''}${pdf}`,
      paid:()=>`${r.sent?to(r.sent.to.split(', '))+`<small>Sent ${sentOn(r.sent)}</small></p>`:'<p>QuickBooks says this invoice is paid.</p>'}${pdf}`
    };
    return `<div class="np-bi" ${at.opened?'data-opened':''}>${list}${paper}<section class="np-or-card np-bi-send" data-panel><h3>${r.state==='paid'?'Paid by':r.state==='sent'?'Sent to':'Send to'} <span data-own>${esc(r.name)}</span></h3>
      ${words[r.state]()}${nkey('bi-order','Open the order','quiet',`data-key="${esc(r.key)}"`)}</section></div>`;
  }
  const api = {read,toSend,page};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrderBills = api;
})(typeof window === 'object' ? window : globalThis);
