// Orders live beside the chef's calendar. No access to interview answers,
// planning drafts, credentials or another restaurant's offer.
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';')
const sum = items => items.reduce((n,l) => n+Math.floor(((l.final ?? l.approved ?? l.amount ?? l.requested)*l.cents+500)/1000),0)
const cash = n => '$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const dateLabel = day => new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
const weekLabel = week => new Date(week+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})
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
export function askNote(row,pick,week,most,desired) {
  const crop = (pick ? pick.name+' ' : '') + (row.kind==='micro' ? row.name+' microgreens' : row.name.toLowerCase())
  const what = desired ? amountLabel(row,desired)+' of '+crop : (most>0 ? 'more '+crop : crop)
  const offer = most>0 ? 'The page offers '+amountLabel(row,most)+'.' : 'None left to order this week.'
  return 'Could we get '+what+' for the week of '+weekLabel(week)+'? '+offer
}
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

export function mountOrders(host,api,photo,initialDay,preferred,kitchenId,ask) {
  host.classList.add('co')
  let data, day, phase = 'shop', cart = [], note = '', busy = false, error = '', receipt = ''
  let pending = null, focusRow = preferred?.row
  let recoveryKey = ''
  let checked = false
  let problem = null
  let watch = null
  const asked = new Map()
  const askIds = new Map()
  function remember(request) {
    if (!recoveryKey) return
    try {
      if (request) sessionStorage.setItem(recoveryKey,JSON.stringify({expires:Date.now()+86400000,request}))
      else sessionStorage.removeItem(recoveryKey)
    } catch {
      // Private browsing may disable storage. The in-memory request still works.
    }
  }
  const askStoreKey = () => recoveryKey ? recoveryKey.replace('lrf-pending:','lrf-ask:') : ''
  function readAskIds() {
    const key = askStoreKey()
    if (!key) return {}
    try {
      const saved = JSON.parse(sessionStorage.getItem(key)||'null')
      if (saved && saved.expires>Date.now() && saved.ids && typeof saved.ids==='object') return saved.ids
      sessionStorage.removeItem(key)
    } catch { /* Private browsing may disable storage. */ }
    return {}
  }
  function writeAskIds(ids) {
    const key = askStoreKey()
    if (!key) return
    try {
      if (Object.keys(ids).length) sessionStorage.setItem(key,JSON.stringify({expires:Date.now()+86400000,ids}))
      else sessionStorage.removeItem(key)
    } catch { /* Private browsing may disable storage. */ }
  }
  function askIdFor(aKey,text) {
    const sig = aKey+'|'+text
    let id = askIds.get(sig)
    if (!id) {
      const saved = readAskIds()
      id = typeof saved[sig]==='string' && /^[a-f0-9-]{36}$/i.test(saved[sig]) ? saved[sig] : crypto.randomUUID()
      askIds.set(sig,id)
      saved[sig] = id
      writeAskIds(saved)
    }
    return id
  }
  function clearAskId(aKey,text) {
    const sig = aKey+'|'+text
    const saved = readAskIds()
    if (sig in saved) {
      delete saved[sig]
      writeAskIds(saved)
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
          return row && {...l,name:row.name,variety:(row.varieties||[]).find(v=>v.id===l.variant)?.name || ''}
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
  const rowKey = row => row.row+'|'+row.unit
  const rowsOf = week => data?.weeks.find(w => w.week === week)?.items || []
  const rows = () => day ? rowsOf(mon(day)) : []
  const choice = (row,id = variant.get(rowKey(row))||'') => id ? (row.varieties||[]).find(v => v.id===id) || null : null
  const priceOf = (row,pick) => pick?.cents ?? row.cents
  const minOf = (row,pick) => pick?.min ?? row.min
  const offered = (row,pick) => Math.max(0,Math.min(row.remaining,pick?.remaining ?? row.remaining))
  const cropRemaining = row => row.remaining - cart.filter(x => x.row === row.row && x.unit === row.unit).reduce((n,x) => n+x.amount,0)
  const remaining = (row,id = variant.get(rowKey(row))||'') => {
    const cropLeft = cropRemaining(row)
    if (!id) return cropLeft
    const pick = choice(row,id)
    if (!pick) return 0
    if (pick.remaining == null) return cropLeft
    const used = cart.filter(x => x.row === row.row && x.unit === row.unit && x.variant === id).reduce((n,x) => n+x.amount,0)
    return Math.min(cropLeft,pick.remaining - used)
  }
  const fitsWeek = week => {
    if (!cart.length) return true
    const items = rowsOf(week)
    return cart.every(l => {
      const row = items.find(r => r.row === l.row && r.unit === l.unit)
      const pick = row && l.variant ? choice(row,l.variant) : null
      return Boolean(row) && (!l.variant || Boolean(pick)) && priceOf(row,pick) === l.cents &&
        l.amount >= minOf(row,pick) && cropRemaining(row) >= 0 && (!pick || remaining(row,pick.id) >= 0)
    })
  }
  const pruneVariants = () => {
    const live = rows()
    for (const [k,id] of variant) {
      const row = live.find(r => rowKey(r) === k)
      if (!row || (id && !choice(row,id))) variant.delete(k)
    }
  }
  const current = row => {
    const id = variant.get(rowKey(row))||''
    return cart.find(x => x.row === row.row && x.unit === row.unit && x.variant === id)
  }
  const $ = s => host.querySelector(s)
  const step = row => row.unit === 'lb' || row.unit === 'oz' ? 500 : 1000
  const move = () => {
    const dialog = host.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    else window.scrollTo(0,0)
  }
  const button = (key,text,extra='') => `<button type="button" data-do="${key}" ${extra}>${text}</button>`
  function card(row,i) {
    const key = rowKey(row)
    const chosen = variant.get(key) || ''
    const pick = choice(row,chosen)
    const src = photo(row,pick?.id)
    const wrong = problem?.key===key && problem?.variant===chosen ? problem : null
    const min = minOf(row,pick)
    const cents = priceOf(row,pick)
    const amount = current(row)?.amount || 0
    const left = Math.max(0,remaining(row,chosen))
    const most = amount + left
    const inc = amount ? step(row) : Math.ceil(min/step(row))*step(row)
    const aKey = mon(day)+'|'+key+'|'+chosen
    const noteState = asked.get(aKey)
    const sending = noteState?.status === 'sending'
    const foot = wrong
      ? `<div class="co-foot"><small id="co-wrong-${i}" class="co-wrong" role="alert">${esc(wrong.text)}</small>${ask && wrong.ask
          ? button('ask',sending ? 'Sending…' : 'Ask for '+esc(amountLabel(row,wrong.ask)),`class="co-link co-ask"${sending?' disabled':''}`) : ''}</div>`
      : `<div class="co-foot"><small>${most<=0 ? 'None left to order this week' : `Up to ${esc(amountLabel(row,left))} more this week${!amount && min>step(row)?' · min '+min/1000:''}`}</small>${ask
          ? (noteState?.status==='sent'
              ? '<small class="co-status" role="status">Asked. The farm will answer.</small>'
              : button('ask',sending ? 'Sending…' : 'Ask for more',`class="co-link"${sending?' disabled':''}`))
          : ''}</div>`
    const pendingText = noteState?.status==='error' ? askNote(row,pick,mon(day),offered(row,pick),wrong?.ask||0) : ''
    const askError = noteState?.status==='error' && noteState.text===pendingText ? `<small class="co-wrong" role="alert">${esc(noteState.error)}</small>` : ''
    const varieties = row.varieties || []
    return `<article class="co-card${amount?' co-in':''}" data-i="${i}">
      ${src ? `<img src="${esc(src)}" alt="">` : '<div class="co-blank"></div>'}
      <div class="co-pad"><div class="co-title"><b>${esc(row.name)}</b><span>${cash(cents)}/${esc(unitWord(row,1))}</span></div>
      ${varieties.length ? `<select aria-label="${esc(row.name)} variety"><option value="">Farm’s choice</option>
        ${varieties.map(v => `<option value="${esc(v.id)}" ${chosen===v.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select>`
        : '<small class="co-type">Farm’s choice</small>'}
      <div class="co-step">
        ${button('less','−',`aria-label="Remove ${esc(row.name)}" ${!amount?'disabled':''}`)}
        <label><input aria-label="${esc(row.name)} quantity" type="number" step="${step(row)/1000}" min="0" max="${most/1000}" value="${esc(wrong?wrong.value:amount/1000)}" inputmode="${step(row)<1000?'decimal':'numeric'}" ${wrong?`aria-invalid="true" aria-describedby="co-wrong-${i}"`:''}> ${esc(unitWord(row,amount/1000||2))}</label>
        ${button('more','+',`aria-label="Add ${esc(row.name)}" ${left<inc?'disabled':''}`)}
      </div>${foot}${askError}</div>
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
        <select id="co-day"${pending?' disabled':''}>${data.dates.map(d => `<option value="${esc(d)}"${d===day?' selected':''}${d!==day && !fitsWeek(mon(d))?' disabled':''}>${dateLabel(d)}</option>`).join('')}</select></label>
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
  async function sendAsk(row) {
    const key = rowKey(row)
    const id = variant.get(key) || ''
    const pick = choice(row,id)
    const week = mon(day)
    const aKey = week+'|'+key+'|'+id
    if (asked.get(aKey)?.status === 'sending') return
    if (problem && (problem.key !== key || problem.variant !== id)) problem = null
    const wrong = problem?.key===key && problem?.variant===id && problem.ask ? problem : null
    const text = askNote(row,pick,week,offered(row,pick),wrong?.ask||0)
    const noteId = askIdFor(aKey,text)
    asked.set(aKey,{status:'sending',text})
    if (phase === 'shop') paint()
    try {
      await ask(text,noteId)
      clearAskId(aKey,text)
      asked.set(aKey,{status:'sent',text})
      if (wrong && problem === wrong) problem = null
    } catch (e) {
      asked.set(aKey,{status:'error',text,error:e?.message || 'Could not send note. Try again.'})
    }
    if (phase === 'shop') paint()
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
      if (cart.length && (!data.dates.includes(day) || !fitsWeek(mon(day)))) {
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
      if (day) {
        pruneVariants()
        if (problem) {
          const row = rows().find(r => rowKey(r) === problem.key)
          if (!row || (problem.variant && !choice(row,problem.variant))) problem = null
        }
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
      const key = rowKey(row)
      const id = variant.get(key)||''
      const pick = choice(row,id)
      const min = minOf(row,pick)
      const l = current(row)
      const most = (l?.amount||0)+Math.max(0,remaining(row,id))
      const aKey = mon(day)+'|'+key+'|'+id
      if (asked.get(aKey)?.status === 'error') asked.delete(aKey)
      const raw = e.target.value
      const empty = raw==='' && !e.target.validity?.badInput
      const n = empty ? 0 : e.target.valueAsNumber*1000
      const badStep = !Number.isSafeInteger(n) || n < 0 || n % step(row) !== 0
      if (empty || (!badStep && n === 0)) {
        problem = null
        if (l) cart = cart.filter(x => x !== l)
      } else if (!badStep && n > most) {
        const text = ask
          ? 'That’s '+amountLabel(row,n-most)+' more than we have. You can ask.'
          : most > 0 ? 'Up to '+amountLabel(row,most)+' this week.' : 'None left to order this week.'
        problem = {key,variant:id,value:raw,text,ask:ask?n:0}
      } else if (badStep || !e.target.validity?.valid || n < min) {
        const text = !badStep && n > 0 && n < min
          ? 'The smallest amount is '+amountLabel(row,min)+'.'
          : step(row)<1000 ? 'Use half or whole amounts.' : 'Use a whole number.'
        problem = {key,variant:id,value:raw,text,ask:0}
      } else {
        problem = null
        if (l) cart = cart.filter(x => x !== l)
        cart.push({row:row.row,name:row.name,unit:row.unit,cents:priceOf(row,pick),variant:id,
          variety:pick?.name || '',amount:n})
      }
      paint()
      return
    }
    if (e.target.tagName !== 'SELECT') return
    if (e.target.id === 'co-day') {
      const nextDay = e.target.value
      if (pending || !data?.dates.includes(nextDay) || !fitsWeek(mon(nextDay))) {
        paint()
        return
      }
      problem = null
      day = nextDay
      pruneVariants()
    } else {
      problem = null
      const row = rows()[+e.target.closest('[data-i]').dataset.i]
      variant.set(rowKey(row),e.target.value)
    }
    paint()
  }
  host.onclick = e => {
    const b = e.target.closest('[data-do]')
    if (!b || busy || b.disabled) return
    const op = b.dataset.do
    if (op === 'ask') {
      if (!ask) return
      const row = rows()[+b.closest('[data-i]').dataset.i]
      if (!row) return
      return sendAsk(row)
    }
    // An amount that was not taken is settled before the order goes on.
    if (problem && op === 'review') {
      const field = $('input[aria-invalid]')
      field?.closest('article').scrollIntoView({block:'center'})
      field?.focus({preventScroll:true})
      return
    }
    problem = null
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
      const id = variant.get(rowKey(row))||''
      const pick = choice(row,id)
      const min = minOf(row,pick)
      const left = remaining(row,id)
      let l = current(row)
      const delta = l ? step(row) : Math.ceil(min/step(row))*step(row)
      if (op === 'more') {
        if (left < delta) return
        if (!l) {
          l = {row:row.row,name:row.name,unit:row.unit,cents:priceOf(row,pick),variant:id,
            variety:pick?.name || '',amount:0}
          cart.push(l)
        }
        l.amount += delta
      } else if (l) {
        l.amount -= step(row)
        if (l.amount < min) cart = cart.filter(x => x !== l)
      }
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
  const open = offer && (offer.remaining>=offer.min || (offer.varieties||[]).some(v=>v.remaining>0 && v.remaining>=(v.min ?? offer.min)))
  return day && open ? {day,offer} : null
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

export function openOrders(kitchen,restaurant,preferred,onClose,{photo=()=>'',unit,tidy=data=>data,ask}={}) {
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
    photo,undefined,preferred,kitchen.id,ask)
}
