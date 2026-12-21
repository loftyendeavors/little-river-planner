// Orders live beside the chef's calendar. No access to interview answers,
// planning drafts, credentials or another restaurant's offer.
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';')
const sum = items => items.reduce((n,l) => n+Math.floor(((l.final ?? l.approved ?? l.amount ?? l.requested)*l.cents+500)/1000),0)
const cash = n => '$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const dateLabel = day => new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
const mon = day => {
  const d = new Date(day)
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  return d.toISOString().slice(0,10)
}
const stateLabel = {pending:'Waiting for the farm',reserved:'Approved · awaiting packing',final:'Final quantities',declined:'Declined by the farm'}
const PLURAL = {head:'heads',bunch:'bunches',stem:'stems',pint:'pints',tray:'trays'}
// The calendar passes its own words, so bok choy is a head here too.
let unitWord = (l,n) => n===1 ? l.unit : PLURAL[l.unit] || l.unit
const amountLabel = (l,n) => (n/1000)+' '+unitWord(l,n/1000)
export function orderProgress(o) {
  const adjusted = o.lines.some(l=>(l.approved ?? l.requested)<l.requested)
  const weighed = o.lines.some(l=>l.final!=null && l.final!==(l.approved ?? l.requested))
  if (o.state==='declined') return {label:stateLabel.declined,step:-1}
  const step = o.state==='final' ? o.dispatchedAt ? 3 : 2 : o.state==='reserved' ? 1 : 0
  const label = ['Waiting for the farm','Approved','Ready to go','On the way'][step]
  const note = step===0 ? 'The farm will confirm what it can fill.' :
    step===1 ? (adjusted?'The farm adjusted your order. ':'')+'Your total will update after packing.' :
    (adjusted||weighed) ? 'Quantities changed. Only the packed amounts are billed.' : ''
  return {label,step,note,changed:adjusted||weighed}
}
// Keep a denied item on the receipt as a record of the request only.
export function receiptLines(o) {
  return o.lines.map(l=>o.state==='declined'?{...l,final:0}:l)
}
const detail = lines => lines.map(l => {
  const n = l.final ?? l.approved ?? l.amount ?? l.requested
  const changes = l.requested!=null && n!==l.requested
  const history = changes ? 'Requested '+amountLabel(l,l.requested)+
    (l.approved!=null && l.approved!==l.requested && l.approved!==n?' · Reserved '+amountLabel(l,l.approved):'') : ''
  const reason = !n && (l.declineReason || l.reservationReason)
  return `<div class="co-line"><div><b>${esc(l.name)}</b>
    <small>${l.variety ? esc(l.variety)+' · ' : ''}${n ? esc(amountLabel(l,n))+' × '+cash(l.cents):esc(reason || 'Unavailable')}</small>
    ${history?`<small>${esc(history)}</small>`:''}</div><b>${cash(sum([l]))}</b></div>`
}).join('')
function receiptView(o,received) {
  const status = orderProgress(o)
  return `<section class="co-bag"><div class="co-title"><h3>${dateLabel(o.day)}</h3>
    ${status.step<0?'':`<b>${cash(sum(o.lines))}</b>`}</div>
    <p class="co-status">${received && status.step===0?'Request received · ':''}${status.label}</p>
    ${status.step<0?'':`<div class="co-steps" aria-label="Delivery progress">
      ${['Requested','Approved','Packed','Sent'].map((t,i)=>`<span class="${i<=status.step?'co-reached':''}" ${i===status.step?'aria-current="step"':''}>${t}</span>`).join('')}</div>`}
    ${status.note?`<p class="${status.changed?'co-short':'co-info'}">${status.note}</p>`:''}
    ${detail(receiptLines(o))}
    ${o.note ? `<p>${esc(o.note)}</p>`:''}</section>`
}

// A tab can visit more than one restaurant. Scope recovery to its current
// link without persisting the link itself. The server always checks the menu.
export async function receiptKey(path) {
  const link = path?.match(/^\/r\/([A-Za-z0-9_-]{43})\/?$/)?.[1]
  if (!link || !globalThis.crypto?.subtle) return ''
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(link))
  return 'lrf-pending:'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}

export function mountOrders(host,api,photo,initialDay,preferred,kitchenId) {
  host.classList.add('co')
  let data, day, phase = 'shop', cart = [], note = '', busy = false, error = '', receipt = ''
  let pending = null, focusRow = preferred?.row
  let recoveryKey = ''
  let checked = false
  let problem = null
  let watch = null
  function remember(request) {
    if (!recoveryKey) return
    try {
      if (request) sessionStorage.setItem(recoveryKey,JSON.stringify({expires:Date.now()+86400000,request}))
      else sessionStorage.removeItem(recoveryKey)
    } catch {
      // Private browsing may disable storage. The in-memory request still works.
    }
  }
  async function recover() {
    if (checked) return
    checked = true
    try {
      recoveryKey = /^[0-9a-f]{64}$/.test(kitchenId || '') ? 'lrf-pending:'+kitchenId :
        await receiptKey(globalThis.location?.pathname)
      if (!recoveryKey) return
      const saved = JSON.parse(sessionStorage.getItem(recoveryKey)||'null')
      const order = saved?.request
      if (!order || saved.expires<=Date.now() || order.action!=='submit' ||
          !order.id || !Array.isArray(order.items) || !order.items.length) return remember(null)
      if (!data.orders.some(o=>o.id===order.id)) {
        const catalog = data.weeks.find(w=>w.week===mon(order.day))?.items
        if (!catalog) return remember(null)
        const lines = order.items.map(l=>{
          const row = catalog.find(r=>r.row===l.row && r.unit===l.unit)
          return row && {...l,name:row.name,variety:row.varieties.find(v=>v.id===l.variant)?.name || ''}
        })
        if (lines.some(l=>!l)) return remember(null)
        day = order.day
        note = order.note
        cart = lines
      }
      preferred = null
      focusRow = null
      pending = order
    } catch {
      remember(null)
    }
  }
  const variant = new Map()
  const rows = () => data?.weeks.find(w => w.week === mon(day))?.items || []
  const remaining = row => row.remaining - cart.filter(x => x.row === row.row).reduce((n,x) => n+x.amount,0)
  const current = row => cart.find(x => x.row === row.row && x.variant === (variant.get(row.row)||''))
  const $ = s => host.querySelector(s)
  const step = row => row.unit === 'lb' || row.unit === 'oz' ? 500 : 1000
  const move = () => {
    const dialog = host.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    else window.scrollTo(0,0)
  }
  const button = (key,text,extra='') => `<button type="button" data-do="${key}" ${extra}>${text}</button>`
  function card(row,i) {
    const chosen = variant.get(row.row) || ''
    const pick = row.varieties.find(x => x.id === chosen)
    const src = photo(row,pick?.id)
    const wrong = problem?.row===row.row ? problem : null
    const amount = current(row)?.amount || 0
    const left = remaining(row)
    const inc = amount ? step(row) : Math.ceil(row.min/step(row))*step(row)
    return `<article class="co-card${amount?' co-in':''}" data-i="${i}">
      ${src ? `<img src="${esc(src)}" alt="">` : '<div class="co-blank"></div>'}
      <div class="co-pad"><div class="co-title"><b>${esc(row.name)}</b><span>${cash(row.cents)}/${esc(unitWord(row,1))}</span></div>
      ${row.varieties.length ? `<select aria-label="${esc(row.name)} variety"><option value="">Farm’s choice</option>
        ${row.varieties.map(v => `<option value="${esc(v.id)}" ${chosen===v.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select>`
        : '<small class="co-type">Farm’s choice</small>'}
      <div class="co-step">
        ${button('less','−',`aria-label="Remove ${esc(row.name)}" ${!amount?'disabled':''}`)}
        <label><input aria-label="${esc(row.name)} quantity" type="number" step="${step(row)/1000}" min="0" max="${(amount+left)/1000}" value="${esc(wrong?wrong.value:amount/1000)}" inputmode="${step(row)<1000?'decimal':'numeric'}" ${wrong?`aria-invalid="true" aria-describedby="co-wrong"`:''}> ${esc(unitWord(row,amount/1000||2))}</label>
        ${button('more','+',`aria-label="Add ${esc(row.name)}" ${left<inc?'disabled':''}`)}
      </div>${wrong?`<small id="co-wrong" class="co-wrong" role="alert">${esc(wrong.text)}</small>`:
        `<small>Up to ${esc(amountLabel(row,left))} more this week${!amount && row.min>step(row)?' · min '+row.min/1000:''}</small>`}</div>
    </article>`
  }
  function basket(review) {
    return `<section class="co-bag"><div class="co-title"><h3>${review?'Review your order':'Your basket'}</h3>
      ${review ? button('shop','Edit','class="co-link"') : ''}</div><small>Delivery requested for ${dateLabel(day)}</small>
      ${cart.length ? detail(cart) : '<p class="co-empty">Add produce with + to start your order.</p>'}
      ${review ? `<label>Note for the farm<textarea ${pending?'readonly':''} maxlength="280" rows="2" placeholder="Packing or delivery details">${esc(note)}</textarea></label>` : ''}
      <div class="co-title co-total"><b>Estimated total</b><b>${cash(sum(cart))}</b></div>
      ${button(review?'submit':'review',review?(pending?'Retry same request':'Send order request'):'Review order',`class="co-main" ${!cart.length?'disabled':''}`)}
      <small>The farm confirms availability. The final weight sets the price.</small></section>`
  }
  function paint() {
    const oldFocus = host.ownerDocument.activeElement
    const oldI = oldFocus?.closest('[data-i]')?.dataset.i
    const oldAction = oldFocus?.dataset.do
    let content = ''
    if (data && phase === 'shop') {
      const items = rows()
      content = `<div class="co-top"><div><h2>Order for delivery</h2><small>${esc(data.restaurant)}</small></div>
        ${button('orders',`My orders · ${data.orders.length}`)}</div>
        <div class="co-layout"><div><label class="co-date">Requested delivery
        <select id="co-day" ${cart.length?'disabled':''}>${data.dates.map(d => `<option value="${d}" ${d===day?'selected':''}>${dateLabel(d)}</option>`).join('')}</select></label>
        ${cart.length ? button('clear','Clear basket','class="co-link"') : ''}
        <div class="co-cards">${items.map(card).join('')}</div>
        ${items.length?'':'<p class="co-empty">No offers for this week. Try a different delivery date.</p>'}</div>
        ${basket(false)}</div>
        ${cart.length ? button('review','Review order · '+cash(sum(cart)),'class="co-main co-mobile"') : ''}`
    }
    if (data && phase === 'review') content = `<div class="co-center">${basket(true)}</div>`
    if (data && phase === 'orders') {
      content = `<div class="co-center"><div class="co-top"><h2>My orders</h2>${button('shop','New order')}</div>
        ${data.orders.length?'':'<p>No order requests yet.</p>'}
        ${data.orders.map(o=>receiptView(o,o.id===receipt)).join('')}${button('orders','Refresh status')}</div>`
    }
    host.innerHTML = `<div role="status" class="co-error">${esc(error)} ${error?button('reload','Refresh orders'):''}</div>`+content
    if (oldI != null && oldAction) $(`[data-i="${oldI}"] [data-do="${oldAction}"]`)?.focus({preventScroll:true})
    // The bar at the foot repeats the basket's own button. It leaves once the basket is on screen.
    watch?.disconnect()
    const bar = $('.co-mobile'), bag = $('.co-layout>.co-bag')
    if (bar && bag && globalThis.IntersectionObserver) {
      watch = new IntersectionObserver(([seen])=>{ bar.hidden = seen.isIntersecting },{rootMargin:'0px 0px -72px'})
      watch.observe(bag)
    }
    for (const img of host.querySelectorAll('img')) img.onerror = () => img.replaceWith(Object.assign(document.createElement('div'),{className:'co-blank'}))
  }
  async function run(input,next) {
    if (busy) return
    busy = true
    host.inert = true
    host.setAttribute('aria-busy','true')
    error = ''
    try {
      const result = await api(input)
      if (input.action === 'submit' && !result.orders.some(o => o.id === input.id)) throw Error('Refresh to confirm receipt.')
      data = result
      if (kitchenId && data.orders?.length) {
        try { localStorage.setItem('lrf-ordered:'+kitchenId,'1') } catch { /* The button still follows the season. */ }
      }
      await recover()
      if (pending && data.orders.some(o => o.id === pending.id)) {
        receipt = pending.id
        pending = null
        remember(null)
        cart = []
        note = ''
        next = 'orders'
      }
      if (input.action === 'menu' && pending && !data.orders.some(o => o.id === pending.id)) {
        // A fresh read did not confirm delivery. Keep the same ID for a retry.
        next = 'review'
        error = 'Order not confirmed. Send the same request again or edit the basket.'
      }
      if (cart.length && (!data.dates.includes(day) || cart.some(l => {
        const row = rows().find(r => r.row === l.row && r.unit === l.unit)
        return !row || row.cents !== l.cents || remaining(row) < 0 || (l.variant && !row.varieties.some(v => v.id===l.variant))
      }))) {
        cart = []
        pending = null
        remember(null)
        variant.clear()
        next = 'shop'
        error = 'The offer changed. Check My orders before filling a new basket.'
      }
      if (!data.dates.includes(day)) {
        day = data.dates.includes(initialDay) ? initialDay : data.dates.find(d => data.weeks.some(w => w.week===mon(d) && w.items.length)) || data.dates[0]
      }
      // A calendar tap carries no amount, price or approval. Re-read the fresh menu.
      if (preferred) {
        const match = firstDelivery(data,preferred.week,preferred.row)
        if (match && match.offer.unit===preferred.unit) day = match.day
        else { focusRow = null; error = 'This week’s offer changed. Check dates and quantities before ordering.' }
        preferred = null
      }
      phase = next
      move()
    } catch (e) {
      error = e.message || 'Refresh to check your orders.'
      if (e.rejected) {
        pending = null
        remember(null)
      }
      move()
    } finally {
      busy = false
      host.inert = false
      host.removeAttribute('aria-busy')
      paint()
      if (focusRow && data && phase==='shop') {
        const i = rows().findIndex(l=>l.row===focusRow)
        const field = $(`[data-i="${i}"] input`)
        if (field) {
          field.closest('article').scrollIntoView({block:'center'})
          field.focus({preventScroll:true})
          field.select()
        }
        focusRow = null
      }
    }
  }
  host.oninput = e => {
    if (e.target.tagName === 'TEXTAREA' && !pending) note = e.target.value
  }
  host.onchange = e => {
    if (busy) return
    if (e.target.tagName === 'INPUT') {
      const row = rows()[+e.target.closest('[data-i]').dataset.i]
      const l = current(row)
      const n = e.target.value==='' && !e.target.validity.badInput ? 0 : e.target.valueAsNumber*1000
      if (!e.target.validity.valid || !Number.isInteger(n) || (n && n < row.min)) {
        // Say it on the card in hand, and keep what was typed.
        const most = (l?.amount||0)+remaining(row)
        const text = n > most ? 'Up to '+amountLabel(row,most)+' this week.' :
          n && n < row.min ? 'The smallest amount is '+amountLabel(row,row.min)+'.' :
          step(row)<1000 ? 'Use half or whole amounts.' : 'Use a whole number.'
        problem = {row:row.row,value:e.target.value,text}
      } else {
        problem = null
        if (l) cart = cart.filter(x => x !== l)
        const id = variant.get(row.row)||''
        if (n) cart.push({row:row.row,name:row.name,unit:row.unit,cents:row.cents,variant:id,
          variety:row.varieties.find(v => v.id===id)?.name || '',amount:n})
      }
      paint()
      return
    }
    if (e.target.tagName !== 'SELECT') return
    problem = null
    if (e.target.id === 'co-day') {
      if (cart.length) return
      day = e.target.value
      variant.clear()
    } else {
      const row = rows()[+e.target.closest('[data-i]').dataset.i]
      variant.set(row.row,e.target.value)
    }
    paint()
  }
  host.onclick = e => {
    const b = e.target.closest('[data-do]')
    if (!b || busy || b.disabled) return
    // An amount that was not taken is settled before the order goes on.
    if (problem && b.dataset.do === 'review') {
      const field = $('input[aria-invalid]')
      field?.closest('article').scrollIntoView({block:'center'})
      field?.focus({preventScroll:true})
      return
    }
    problem = null
    const op = b.dataset.do
    if (op === 'orders' || op === 'reload') return run({action:'menu'},op === 'orders'?'orders':'shop')
    if (op === 'submit') {
      if (!cart.length) return
      pending ||= { action:'submit', day, note, id:crypto.randomUUID(),
        items:cart.map(({row,unit,cents,variant,amount})=>({row,unit,cents,variant,amount})) }
      remember(pending)
      return run(pending,'orders')
    }
    if (pending && op==='shop') {
      if (!confirm('The request may already have arrived. Edit this basket as a new order?')) return
      remember(null)
      pending = null
      error = ''
    }
    if (op === 'clear') {
      cart = []
      note = ''
    }
    if (op === 'review' && !cart.length) return
    if (op === 'shop' || op === 'review') {
      phase = op
      move()
    }
    if (op === 'less' || op === 'more') {
      const row = rows()[+b.closest('[data-i]').dataset.i]
      let l = current(row)
      if (!l) {
        const id = variant.get(row.row)||''
        l = {row:row.row,name:row.name,unit:row.unit,cents:row.cents,variant:id,
          variety:row.varieties.find(v => v.id===id)?.name || '',amount:0}
        cart.push(l)
      }
      l.amount += op==='less' ? -step(row) : (l.amount?step(row):Math.ceil(row.min/step(row))*step(row))
      if (l.amount < row.min) cart = cart.filter(x => x !== l)
    }
    paint()
  }
  host.innerHTML = '<p role="status">Checking this week’s harvest…</p>'
  return run({action:'menu'},'shop')
}
// A kitchen with orders always keeps its way to them, even if the first harvest moves.
export function hasOrdered(kitchenId) {
  try { return !!kitchenId && localStorage.getItem('lrf-ordered:'+kitchenId)==='1' } catch { return false }
}
export function firstDelivery(menu,week,row) {
  const day = menu.dates.find(d=>mon(d)===week)
  const offer = menu.weeks.find(w=>w.week===week)?.items.find(l=>l.row===row)
  return day && offer && offer.remaining>=offer.min ? {day,offer} : null
}

// Reuse the resolved calendar endpoint, pinned to this invitation across tabs.
export async function orderMenu(kitchen,input={action:'menu'}) {
  const {endpoint,credentials} = kitchen
  if (!endpoint.startsWith('/api/')) throw Error('Open the restaurant link.')
  const r = await fetch(endpoint+'/orders',{method:'POST',mode:'same-origin',credentials,redirect:'error',
    referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify({input}),
    signal:AbortSignal.timeout(20000)})
  const data = await r.json().catch(()=>null)
  if (!r.ok || !data?.weeks) {
    const problem = Error(data?.error || 'Could not confirm. Refresh to check this order.')
    throw Object.assign(problem,{rejected:[400,412,413,429].includes(r.status)})
  }
  return data
}

export function openOrders(kitchen,restaurant,preferred,onClose,{photo=()=>'',unit,tidy=data=>data}={}) {
  if (!kitchen?.endpoint?.startsWith('/api/')) return
  if (unit) unitWord = unit
  const dialog = document.createElement('dialog')
  dialog.className = 'co-dialog'
  dialog.setAttribute('aria-label',restaurant+' orders')
  dialog.innerHTML = '<form method="dialog"><button class="btn">Back to calendar</button></form><section></section>'
  document.body.append(dialog)
  dialog.onclose = () => { dialog.remove(); onClose?.() }
  dialog.showModal()
  mountOrders(dialog.querySelector('section'),async input=>tidy(await orderMenu(kitchen,input)),
    photo,undefined,preferred,kitchen.id)
}
