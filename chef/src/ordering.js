// Orders live beside the chef's calendar. No access to interview answers,
// planning drafts, credentials or another restaurant's offer.
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';')
const sum = items => items.reduce((n,l) => n+Math.floor(((l.final ?? l.approved ?? l.amount ?? l.requested)*l.cents+500)/1000),0)
const cash = n => '$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const words = (day,options) => new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{...options,timeZone:'UTC'})
const dateLabel = day => words(day,{weekday:'long',month:'long',day:'numeric'})
const shortDay = day => words(day,{month:'long',day:'numeric'})
const mon = day => {
  const d = new Date(day)
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  return d.toISOString().slice(0,10)
}
const sunday = week => new Date(Date.parse(week)+6*86400000).toISOString().slice(0,10)
// August 2 to 8, or July 26 to August 1.
const weekRange = week => shortDay(week)+' to '+(week.slice(5,7)===sunday(week).slice(5,7) ? +sunday(week).slice(8) : shortDay(sunday(week)))
const newYork = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',hourCycle:'h23',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const clock = time => {
  const [h,m] = time.split(':').map(Number)
  return {text:(h%12||12)+(m ? ':'+String(m).padStart(2,'0') : ''),half:h<12 ? 'am' : 'pm'}
}
// 8 to 10 am, or 11 am to 1 pm.
export function timeLabel({from,to}) {
  const a = clock(from), b = clock(to)
  return a.text+(a.half===b.half ? '' : ' '+a.half)+' to '+b.text+' '+b.half
}
const COUNT = ['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine']
const crops = n => n+(n===1 ? ' crop' : ' crops')
const PLURAL = {head:'heads',bunch:'bunches',stem:'stems',pint:'pints',tray:'trays'}
// The calendar passes its own words, so bok choy is a head here too.
let unitWord = (l,n) => n===1 ? l.unit : PLURAL[l.unit] || l.unit
const amountLabel = (l,n) => (n/1000)+' '+unitWord(l,n/1000)
export function askNote(row,pick,week,most,desired) {
  const crop = (pick ? pick.name+' ' : '') + (row.kind==='micro' ? row.name+' microgreens' : row.name.toLowerCase())
  const what = desired ? amountLabel(row,desired)+' of '+crop : (most>0 ? 'more '+crop : crop)
  const offer = most>0 ? 'The page offers '+amountLabel(row,most)+'.' : 'None left to order this week.'
  return 'Could we get '+what+' for the week of '+shortDay(week)+'? '+offer
}
const given = l => l.final ?? l.approved ?? l.requested
export function orderProgress(o) {
  if (o.state==='declined') return {label:'Declined by the farm',step:-1,changed:0}
  const changed = o.lines.filter(l=>given(l)!==l.requested).length
  const step = o.state==='final' ? o.dispatchedAt ? 3 : 2 : o.state==='reserved' ? 1 : 0
  return {label:['Waiting for the farm','Approved','Packed','On the way'][step],step,changed}
}
const ICON = {
  left:'<path d="m15 5-7 7 7 7"/>', right:'<path d="m9 5 7 7-7 7"/>', down:'<path d="m5 9 7 7 7-7"/>',
  truck:'<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="6.500" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>',
  talk:'<path d="M4 4h16v12H10l-5 4v-4H4z"/>'
}
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`
const per = (row,cents) => cash(cents)+(row.unit==='each' ? ' each' : (row.unit==='oz' ? ' an ' : ' a ')+esc(unitWord(row,1)))
const named = l => esc(l.variety ? l.variety+' '+l.name.toLowerCase() : l.name)

// A tab can visit more than one restaurant. Scope recovery to its current
// link without persisting the link itself. The server always checks the menu.
export async function receiptKey(path) {
  const link = path?.match(/^\/r\/([A-Za-z0-9_-]{43})\/?$/)?.[1]
  if (!link || !globalThis.crypto?.subtle) return ''
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(link))
  return 'lrf-pending:'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}

export function mountOrders(host,api,photo,initialDay,preferred,kitchenId,ask,{picked,phone,farm='',now=Date.now}={}) {
  host.classList.add('co')
  let data, day, time = null, phase = 'shop', cart = [], note = '', busy = false, error = '', receipt = ''
  let pending = null, focusRow = preferred?.row
  let recoveryKey = ''
  let checked = false
  let problem = null
  // What the page changed on its own, such as a crop that is short this week.
  let told = []
  let choosing = false, openRow = '', restOpen = false
  // Crops shown first. Fixed while the chef shops, so a pressed line never jumps.
  let first = new Set()
  const everyKind = new Set(), openReceipts = new Set()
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
        time = order.time || null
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
  const sameCrop = row => l => l.row === row.row && l.unit === row.unit
  const inBasket = () => new Set(cart.map(l => l.row+'|'+l.unit)).size
  const total = lines => lines.reduce((n,l) => n+l.amount,0)
  const cropRemaining = (row,basket=cart) => row.remaining - total(basket.filter(sameCrop(row)))
  const remaining = (row,id = variant.get(rowKey(row))||'',basket=cart) => {
    const cropLeft = cropRemaining(row,basket)
    if (!id) return cropLeft
    const pick = choice(row,id)
    if (!pick) return 0
    if (pick.remaining == null) return cropLeft
    return Math.min(cropLeft,pick.remaining - total(basket.filter(x => sameCrop(row)(x) && x.variant === id)))
  }
  // Why the basket can't go out in a week, said in the chef's words. Empty when it can.
  function whyNot(week) {
    const items = rowsOf(week), said = new Map()
    for (const l of cart) {
      const row = items.find(r => sameCrop(r)(l))
      const pick = row && l.variant ? choice(row,l.variant) : null
      const mine = cart.filter(x => x.row === l.row && x.unit === l.unit), some = mine.filter(x => x.variant === l.variant)
      const short = (label,most,have) => said.set(label,[most>0 ? `${label}: ${esc(amountLabel(l,most))} that week.` : `${label}: none that week.`,
        `You have ${have/1000} in your basket.`])
      if (!row || (l.variant && !pick)) short(named(l),0,l.amount)
      else if (cropRemaining(row) < 0) short(esc(l.name),row.remaining,total(mine))
      else if (pick && remaining(row,pick.id) < 0) short(named(l),pick.remaining,total(some))
      else if (priceOf(row,pick) !== l.cents) said.set(named(l),[`${named(l)}: ${per(row,priceOf(row,pick))} that week.`,`It is ${per(row,l.cents)} in your basket.`])
      else if (l.amount < minOf(row,pick)) said.set(named(l),[`${named(l)}: ${esc(amountLabel(l,minOf(row,pick)))} or more that week.`,`You have ${l.amount/1000} in your basket.`])
    }
    return [...said.values()]
  }
  const fitsWeek = week => !whyNot(week).length
  // Puts asked-for lines into a basket as far as this week goes, at this week's prices, and says what is short.
  function fill(lines,basket=[]) {
    const items = rows(), add = [], said = []
    for (const l of lines) {
      const found = items.filter(r => r.unit === l.unit && (l.row ? r.row === l.row : r.name === l.name))
      const row = found.length === 1 ? found[0] : null
      const pick = row && l.variety ? (row.varieties||[]).find(v => l.variant ? v.id === l.variant : v.name === l.variety) : null
      const min = row ? Math.ceil(minOf(row,pick)/step(row))*step(row) : 0
      const left = row && (!l.variety || pick) ? remaining(row,pick?.id||'',[...basket,...add]) : 0
      const n = row ? Math.floor(Math.min(Math.max(l.amount,min),left)/step(row))*step(row) : 0
      if (!n || n < min) {
        said.push(named(l)+': none this week.')
        continue
      }
      if (n !== l.amount) said.push(`${named(l)}: ${esc(amountLabel(l,n))} this week, not ${l.amount/1000}.`)
      if (l.cents && l.cents !== priceOf(row,pick)) said.push(`${named(l)}: now ${per(row,priceOf(row,pick))}.`)
      add.push({row:row.row,name:row.name,unit:row.unit,cents:priceOf(row,pick),variant:pick?.id||'',variety:pick?.name||'',amount:n})
    }
    return {add,said}
  }
  // The kitchen's newest order. A receipt names its crops and leaves their keys out, so names join them to this week's offer.
  function lastTime() {
    const order = data.orders.find(o => o.state !== 'declined' && o.lines.some(l => l.requested > 0))
    if (!order || pending) return null
    const lines = order.lines.filter(l => l.requested > 0 && !cart.some(x => x.name === l.name && x.unit === l.unit && x.variety === (l.variety||'')))
    const {add,said} = fill(lines.map(l => ({name:l.name,unit:l.unit,variety:l.variety||'',amount:l.requested})),cart)
    return add.length ? {order,add,said,all:lines.length === order.lines.filter(l => l.requested > 0).length} : null
  }
  const wall = () => newYork.format(now()).split(' ')
  const today = () => wall()[0]
  const slotsOn = d => (data.times||[]).filter(t => d !== today() || t.from > wall()[1])
  // A page left open outlives the hour orders close.
  const openDays = () => data.dates.filter(d => !(data.cutoffs?.[d] <= now()) && (!data.times || slotsOn(d).length))
  const sameTime = (a,b) => !!a && !!b && a.from === b.from && a.to === b.to
  function goTo(d) {
    day = d
    const slots = d ? slotsOn(d) : []
    const usual = data.orders.find(o => o.time)?.time
    time = slots.find(t => sameTime(t,time)) || slots.find(t => sameTime(t,usual)) || slots[0] || null
    pruneVariants()
    setFirst()
  }
  function setFirst() {
    const items = rows(), mine = items.filter(r => picked?.(r.row))
    first = new Set((mine.length ? items.filter(r => mine.includes(r) || cart.some(sameCrop(r))) : items).map(rowKey))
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
  const picture = (row,id) => {
    const src = photo(row,id)
    return src ? `<img src="${esc(src)}" alt="">` : '<i class="co-blank"></i>'
  }
  // A receipt line carries no photo key. The crop on this week's list, when it is there, lends its picture.
  const linePicture = l => {
    const row = data.weeks.flatMap(w => w.items).find(r => r.unit === l.unit && (l.row ? r.row === l.row : r.name === l.name))
    return picture(row || l,l.variant || row?.varieties?.find(v => v.name === l.variety)?.id)
  }
  function line(row,i) {
    const key = rowKey(row)
    const chosen = variant.get(key) || ''
    const pick = choice(row,chosen)
    const mine = cart.filter(sameCrop(row))
    const have = total(mine)
    const head = `${picture(row,pick?.id)}<span><b>${esc(row.name)}</b><small>${per(row,priceOf(row,pick))}</small></span>`
    if (openRow !== key) return `<article class="co-row" data-i="${i}">
      ${button('open',head,`class="co-name" aria-expanded="false"`)}
      ${have ? button('open',esc(amountLabel(row,have)),`class="co-amount" aria-label="Change ${esc(row.name)}, ${esc(amountLabel(row,have))}"`)
        : button('add','+',`class="co-add" aria-label="Add ${esc(row.name)}"`)}</article>`
    const wrong = problem?.key===key && problem?.variant===chosen ? problem : null
    const min = minOf(row,pick)
    const amount = current(row)?.amount || 0
    const left = Math.max(0,remaining(row,chosen))
    const most = amount + left
    const inc = amount ? step(row) : Math.ceil(min/step(row))*step(row)
    const state = asked.get(mon(day)+'|'+key+'|'+chosen)
    const sending = state?.status === 'sending'
    const askKey = !ask ? '' : state?.status==='sent' && !wrong?.ask ? '<small class="co-yes" role="status">Asked. The farm will answer.</small>'
      : wrong && !wrong.ask ? '' : button('ask',sending ? 'Sending…' : wrong ? 'Ask for '+esc(amountLabel(row,wrong.ask)) : 'Ask for more',`class="co-ask"${sending?' disabled':''}`)
    const limit = most<=0 ? 'None left to order this week' : `Up to ${esc(amountLabel(row,most))} this week${!amount && min>step(row)?' · at least '+min/1000:''}`
    const failed = state?.status==='error' && state.text===askNote(row,pick,mon(day),offered(row,pick),wrong?.ask||0)
    // One variety stands open. The chosen one, and any already in the basket, are never behind the last key.
    const kinds = row.varieties || []
    const shown = everyKind.has(key) || kinds.length < 4 ? kinds : kinds.filter((v,k) => !k || v.id===chosen || mine.some(l => l.variant===v.id))
    const kind = (id,name) => button('kind',esc(name),`data-v="${esc(id)}" aria-pressed="${id===chosen}"`)
    return `<article class="co-row co-open" data-i="${i}">
      ${button('open',head,`class="co-name" aria-expanded="true"`)}<b class="co-sum">${have ? cash(sum(mine)) : ''}</b>
      <div class="co-body"><div class="co-step">
        ${button('less','−',`aria-label="Less ${esc(row.name)}" ${!amount?'disabled':''}`)}
        <label><input aria-label="${esc(row.name)} quantity" type="number" step="${step(row)/1000}" min="0" max="${most/1000}" value="${esc(wrong?wrong.value:amount/1000)}" inputmode="${step(row)<1000?'decimal':'numeric'}" ${wrong?`aria-invalid="true" aria-describedby="co-wrong-${i}"`:''}><small>${esc(unitWord(row,amount/1000||2))}</small></label>
        ${button('more','+',`aria-label="More ${esc(row.name)}" ${left<inc?'disabled':''}`)}</div>
      ${kinds.length ? `<div class="co-kinds" role="group" aria-label="${esc(row.name)} variety">${kind('','Farm’s choice')}${shown.map(v => kind(v.id,v.name)).join('')}${
        shown.length<kinds.length ? button('kinds',kinds.length-shown.length+' more') : ''}</div>` : ''}
      <div class="co-limit">${wrong ? `<small id="co-wrong-${i}" class="co-wrong" role="alert">${esc(wrong.text)}</small>` : `<small>${limit}</small>`}${askKey}</div>
      ${failed ? `<small class="co-wrong" role="alert">${esc(state.error)}</small>` : ''}</div></article>`
  }
  function dayKey(say) {
    const text = `${icon('truck')}<span><b>${dateLabel(day)}</b><small>${[time && timeLabel(time),say].filter(Boolean).join(' · ')}</small></span>`
    return pending ? `<div class="co-day">${text}</div>` : button('days',text+'<em>Change</em>','class="co-day" aria-haspopup="dialog"')
  }
  const title = text => `<h2>${text}<small><i class="mark"></i>${farm ? esc(farm)+' for ' : ''}${esc(data.restaurant)}</small></h2>`
  const notice = () => told.length ? `<div class="co-told" role="status">${told.map(t => `<p>${t}</p>`).join('')}</div>` : ''
  const textFarm = (body,extra='') => phone ? `<a class="co-key co-line-key" ${extra} href="sms:${phone.length===10?'+1':''}${esc(phone)}?&body=${encodeURIComponent(body)}">${icon('talk')}Text the farm</a>` : ''
  function shop() {
    const items = rows(), last = lastTime()
    const top = items.map((row,i) => ({row,i})).filter(x => first.has(rowKey(x.row)))
    const rest = items.map((row,i) => ({row,i})).filter(x => !first.has(rowKey(x.row)))
    const list = part => `<div class="co-list">${part.map(x => line(x.row,x.i)).join('')}</div>`
    if (!day) return `${title('Order for delivery')}<div class="co-empty"><b>No delivery day is open now</b>${textFarm('A question about a delivery: ')}</div>`
    const card = last && `<section class="co-card co-last"><div class="co-title"><b>Same as last time</b><small>${shortDay(last.order.day)}</small></div>
      <div class="co-pics">${last.add.slice(0,4).map(l => `<span>${linePicture(l)}<b>${esc(amountLabel(l,l.amount))}</b></span>`).join('')}</div>
      ${last.add.length>4 ? `<small>and ${crops(last.add.length-4)} more</small>` : ''}
      ${last.said.map(t => `<small class="co-changed">${t}</small>`).join('')}
      ${button('last',`Add ${last.add.length===1 ? last.add[0].name : (last.all && !last.said.length ? 'all ' : '')+last.add.length}, ${cash(sum(last.add))}`,'class="co-key co-go"')}</section>`
    return `${title('Order for delivery')}${dayKey(cart.length ? (time ? inBasket() : crops(inBasket()))+' in your basket' : (time ? 'up to ' : 'Up to ')+shortDay(openDays().at(-1) || day))}${notice()}${card || ''}
      ${top.length ? (rest.length ? '<h3>What you picked</h3>' : '')+list(top) : ''}
      ${rest.length ? `<div class="co-list co-rest">${button('rest',`<span><b>Everything else this week</b><small>${crops(rest.length)}</small></span>${icon('down')}`,`aria-expanded="${restOpen}"`)}
        ${restOpen ? rest.map(x => line(x.row,x.i)).join('') : ''}</div>` : ''}
      ${items.length ? '' : '<div class="co-empty"><b>Nothing to order that week</b><p>Choose another day.</p></div>'}
      ${cart.length ? `<div class="co-foot"><span><b>${crops(inBasket())}</b><small>${cash(sum(cart))}</small></span>${button('review','Review order','class="co-key co-go"')}</div>` : ''}`
  }
  // One line of an order. A shorter amount is said in orange beside what was asked.
  function receiptLine(l,declined) {
    const n = declined ? 0 : l.amount ?? given(l), was = l.amount ?? l.requested
    const text = n===was ? esc(amountLabel(l,n)) : n ? `${esc(amountLabel(l,n))}, you asked for ${was/1000}`
      : `${esc(l.declineReason || l.reservationReason || 'Unavailable')}, you asked for ${esc(amountLabel(l,was))}`
    return `<div class="co-line">${linePicture(l)}<span><b>${esc(l.name)}</b><small${n===was?'':' class="co-changed"'}>${l.variety ? esc(l.variety)+' · ' : ''}${text}</small></span><b>${cash(sum([{...l,final:n}]))}</b></div>`
  }
  function review() {
    return `${title('Review your order')}${dayKey('')}${notice()}
      <div class="co-card">${cart.map(l => receiptLine(l)).join('')}<div class="co-line co-total"><b>Estimated total</b><b>${cash(sum(cart))}</b></div></div>
      <textarea aria-label="A note for the farm" ${pending?'readonly':''} maxlength="280" rows="2" placeholder="A note for the farm">${esc(note)}</textarea>
      ${pending ? '' : button('clear','Clear basket','class="co-quiet"')}
      <div class="co-foot co-send">${button('submit',pending?'Retry same request':'Send order',`class="co-key co-go" ${!cart.length?'disabled':''}`)}
        <small>The farm confirms. The final weight sets the price.</small></div>`
  }
  function receiptView(o) {
    const {label,step,changed} = orderProgress(o)
    const say = changed ? ` ${COUNT[changed] || changed} ${changed===1 ? 'amount' : 'amounts'} changed.` : step===0 ? ' We will confirm.' : ''
    return `<section class="co-card" ${o.id===receipt?'aria-current="true"':''}><div class="co-title"><b>${dateLabel(o.day)}</b>${step<0 ? '' : `<b>${cash(sum(o.lines))}</b>`}</div>
      ${o.time ? `<small>${timeLabel(o.time)}</small>` : ''}
      <p class="${step<0 ? 'co-changed' : 'co-yes'}">${step===0 && o.id===receipt ? 'Sent to the farm' : step===3 && o.day < today() ? 'Delivered' : label}.${say}</p>
      ${step<0 ? '' : `<div class="co-steps" aria-label="Delivery progress">${['Sent','Approved','Packed','On the way'].map((t,i) =>
        `<span class="${i<=step?'co-reached':''}" ${i===step?'aria-current="step"':''}>${t}</span>`).join('')}</div>`}
      ${o.lines.map(l => receiptLine(l,step<0)).join('')}
      ${o.note ? `<p class="co-note">${esc(o.note)}</p>` : ''}
      ${textFarm(`About our order for ${dateLabel(o.day)}: `)}</section>`
  }
  function history() {
    const past = o => o.day < today() && (o.state === 'declined' || !!o.dispatchedAt)
    const old = data.orders.filter(past)
    return `${title('My orders')}${data.orders.length ? '' : '<div class="co-empty"><b>No orders yet</b></div>'}
      ${data.orders.filter(o => !past(o)).map(receiptView).join('')}
      ${old.map((o,i) => {
        const open = k => old[k] && !openReceipts.has(old[k].id)
        if (!open(i)) return receiptView(o)
        const text = `<span><b>${dateLabel(o.day)}</b><small>${crops(o.lines.length)}, ${o.state === 'declined' ? 'declined' : 'delivered'}</small></span>`
        const key = button('receipt',`${text}<b>${o.state === 'declined' ? '' : cash(sum(o.lines))}</b>${icon('right')}`,`class="co-old" data-v="${esc(o.id)}"`)
        return (open(i-1) ? '' : '<div class="co-list">')+key+(open(i+1) ? '' : '</div>')
      }).join('')}`
  }
  function daySheet() {
    const open = openDays(), weeks = [...new Set(open.map(mon))], thisWeek = mon(today())
    const group = week => {
      const why = whyNot(week), offers = rowsOf(week).length
      const say = !offers ? 'nothing to order' : !cart.length ? '' : why.length ? 'your basket does not fit' : 'your basket fits every day'
      return `<h4>${week === thisWeek ? 'This week' : weekRange(week)}<small>${say}</small></h4>
        ${offers && why.length ? `<p class="co-why"><b>${why[0][0]}</b><br>${why[0][1]}${why.length>1 ? ` And ${why.length-1} more.` : ''}</p>` : ''}
        <div class="co-days">${open.filter(d => mon(d) === week).map(d => button('day',`<small>${words(d,{weekday:'short'})}</small>${
          d.endsWith('-01') ? words(d,{month:'short'})+' ' : ''}${+d.slice(8)}`,`data-v="${d}" aria-label="${dateLabel(d)}" aria-pressed="${d===day}" ${!offers || why.length ? 'disabled' : ''}`)).join('')}</div>
        ${mon(day) === week && slotsOn(day).length>1 ? `<h4>What time?</h4><div class="co-times">${slotsOn(day).map(t =>
          button('time',timeLabel(t),`data-v="${t.from+t.to}" aria-pressed="${sameTime(t,time)}"`)).join('')}</div>` : ''}`
    }
    return `<div class="co-veil" data-do="shut"></div><section class="co-sheet" role="dialog" aria-modal="true" aria-label="Which day?">
      <div class="co-title"><div><h3>Which day?</h3><small>${cart.length ? `${crops(inBasket())}, ${cash(sum(cart))} in your basket` : ''}</small></div>${button('shut','Close','class="co-key co-line-key"')}</div>
      ${error ? `<p class="co-why">${esc(error)}</p>` : ''}
      ${weeks.includes(thisWeek) ? '' : '<h4>This week<small>no delivery day left</small></h4>'}${weeks.map(group).join('')}</section>`
  }
  // The pressed key keeps its place on the screen and its focus, whatever opens or closes above it.
  function paint() {
    const held = host.ownerDocument.activeElement?.closest?.('[data-do]')
    const holder = held?.closest('[data-i]')
    const at = holder?.getBoundingClientRect().top
    const spot = held && (holder ? `[data-i="${holder.dataset.i}"] ` : '')+`[data-do="${held.dataset.do}"]`+(held.dataset.v != null ? `[data-v="${held.dataset.v}"]` : '')
    const inSheet = choosing && phase !== 'orders' && !!data && !!day
    const page = !data ? '' : phase === 'shop' ? shop() : phase === 'review' ? review() : history()
    host.dataset && (host.dataset.phase = phase)
    host.innerHTML = `<div class="co-page" ${inSheet ? 'inert' : ''}><div class="co-top">${phase === 'review' ? button('shop',icon('left')+'Edit','class="co-key"') : '<span></span>'}
      ${!data || phase === 'review' ? '' : phase === 'shop' ? button('orders','My orders','class="co-key"') : button('shop','New order','class="co-key"')}</div>
      <div role="status" class="co-error">${error && !inSheet ? `<p>${esc(error)}</p>${data ? '' : button('reload','Try again','class="co-key"')}` : ''}</div>${page}</div>${inSheet ? daySheet() : ''}`
    if (spot) {
      const next = $(spot) || (holder && $(`[data-i="${holder.dataset.i}"] [data-do]`))
      next?.focus({preventScroll:true})
      const row = holder && $(`[data-i="${holder.dataset.i}"]`)
      if (row) (host.closest('dialog') || window).scrollBy(0,row.getBoundingClientRect().top - at)
    }
    if (inSheet && !$('.co-sheet :focus')) ($('.co-days [aria-pressed=true]') || $('.co-sheet button'))?.focus({preventScroll:true})
    for (const img of host.querySelectorAll('img')) img.onerror = () => img.replaceWith(Object.assign(document.createElement('i'),{className:'co-blank'}))
  }
  // My orders looks again by itself, as the calendar does.
  async function look() {
    if (busy || pending || phase !== 'orders' || document.hidden) return
    try {
      const fresh = await api({action:'menu'})
      if (busy || pending || phase !== 'orders' || JSON.stringify(fresh) === JSON.stringify(data)) return
      data = fresh
      settle()
      paint()
    } catch { /* The next look tries again. What is on the page stays. */ }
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
  // After a fresh read the basket is never thrown away. A day that has closed asks for another,
  // and a line the farm can no longer fill goes to what there is.
  function settle() {
    // A request with no reply yet is sent again exactly as it was, so its own day and time stay in view.
    if (pending) return
    const open = openDays(), closed = !!day && !open.includes(day)
    if (closed || !day) {
      const was = day
      const next = open.filter(d => rowsOf(mon(d)).length)
      goTo(next.find(d => cart.length && fitsWeek(mon(d))) || next.find(d => d===initialDay) || next[0] || open[0])
      if (was && cart.length) {
        error = 'Ordering for '+dateLabel(was)+' has closed. Your basket is kept.'
        choosing = true
      }
      // With no delivery day left there is nothing to review: the order page says so.
      if (!day && phase === 'review') phase = 'shop'
    } else goTo(day)
    if (!cart.length || !day || fitsWeek(mon(day))) return
    const {add,said} = fill(cart)
    cart = add
    told = said
    setFirst()
  }
  async function run(input,next) {
    if (busy) return
    busy = true
    host.inert = true
    host.setAttribute('aria-busy','true')
    error = ''
    told = []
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
      settle()
      // A calendar tap carries no amount, price or approval. Re-read the fresh menu.
      if (preferred) {
        const match = firstDelivery(data,preferred.week,preferred.row)
        if (match && match.offer.unit===preferred.unit) goTo(match.day)
        else { focusRow = null; error = 'This week’s offer changed. Check dates and quantities before ordering.' }
        preferred = null
      }
      if (day) {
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
        // The farm said no to this one, so read what it offers now and keep the basket.
        if (input.action === 'submit') {
          const said = error
          try {
            data = await api({action:'menu'})
            settle()
            if (!choosing) error = said
            if (!cart.length) phase = 'shop'
          } catch { error = said }
        }
      }
      move()
    } finally {
      busy = false
      host.inert = false
      host.removeAttribute('aria-busy')
      paint()
      if (focusRow && data && phase==='shop') {
        const i = rows().findIndex(l=>l.row===focusRow)
        if (i>=0) {
          openRow = rowKey(rows()[i])
          if (!first.has(openRow)) restOpen = true
          paint()
        }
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
    if (op === 'shut') {
      choosing = false
      error = ''
      return paint()
    }
    // An amount that was not taken is settled before the order goes on.
    if (problem && op === 'review') {
      const field = $('input[aria-invalid]')
      field?.closest('article').scrollIntoView({block:'center'})
      field?.focus({preventScroll:true})
      return
    }
    problem = null
    const id = b.dataset.v
    const holder = b.closest('[data-i]')
    const row = holder?.dataset?.i != null ? rows()[+holder.dataset.i] : null
    if (op === 'days') choosing = !pending
    if ((op === 'day' || op === 'time') && pending) return
    if (op === 'day') {
      if (!openDays().includes(id) || !fitsWeek(mon(id))) return paint()
      goTo(id)
      told = []
      error = ''
      choosing = slotsOn(id).length > 1
    }
    if (op === 'time') {
      time = slotsOn(day).find(t => t.from+t.to === id) || time
      choosing = false
      error = ''
    }
    if (op === 'last') {
      const last = lastTime()
      if (!last) return
      cart.push(...last.add)
      told = last.said
      setFirst()
    }
    if (op === 'rest') restOpen = !restOpen
    if (op === 'receipt') openReceipts.add(id)
    if (op === 'open') {
      const key = rowKey(row)
      openRow = openRow === key ? '' : key
      // The line opens on what is in the basket, never on a nought beside it.
      const mine = cart.filter(sameCrop(row))
      if (openRow && mine.length && !current(row)) variant.set(key,mine[0].variant)
    }
    if (op === 'add') openRow = rowKey(row)
    if (op === 'kind') variant.set(rowKey(row),id)
    if (op === 'kinds') everyKind.add(rowKey(row))
    if (op === 'orders' || op === 'reload') return run({action:'menu'},op === 'orders'?'orders':'shop')
    if (op === 'submit') {
      if (!cart.length) return
      pending ||= { action:'submit', day, ...(time && {time}), note, id:crypto.randomUUID(),
        items:cart.map(({row,unit,cents,variant,amount})=>({row,unit,cents,variant,amount})) }
      remember(pending)
      return run(pending,'orders')
    }
    if (pending && op==='shop') {
      if (!confirm('The request may already have arrived. Edit this basket as a new order?')) return
      remember(null)
      pending = null
      error = ''
      settle()
    }
    if (op === 'clear') {
      cart = []
      note = ''
      told = []
      phase = 'shop'
      setFirst()
      move()
    }
    if (op === 'review' && !cart.length) return
    if (op === 'shop' || op === 'review') {
      phase = op
      if (op === 'shop') setFirst()
      move()
    }
    if (op === 'less' || op === 'more' || op === 'add') {
      const chosen = variant.get(rowKey(row))||''
      const pick = choice(row,chosen)
      const min = minOf(row,pick)
      const left = remaining(row,chosen)
      let l = current(row)
      const delta = l ? step(row) : Math.ceil(min/step(row))*step(row)
      if (op !== 'less') {
        // With none left the line still opens, so its varieties and Ask for more are in reach.
        if (left < delta) return paint()
        if (!l) {
          l = {row:row.row,name:row.name,unit:row.unit,cents:priceOf(row,pick),variant:chosen,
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
  host.innerHTML = '<div class="co-page"><div class="co-top"></div><p role="status">Checking this week’s harvest…</p></div>'
  if (globalThis.document) {
    const timer = setInterval(() => host.isConnected ? look() : stop(),30000)
    const stop = () => { clearInterval(timer); document.removeEventListener('visibilitychange',look) }
    document.addEventListener('visibilitychange',look)
  }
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
    throw Object.assign(problem,{rejected:[400,412,413,429].includes(r.status) || (r.status===409 && !!data?.error)})
  }
  return data
}

export function openOrders(kitchen,restaurant,preferred,onClose,{photo=()=>'',unit,tidy=data=>data,ask,picked,phone,farm}={}) {
  if (!kitchen?.endpoint?.startsWith('/api/')) return
  if (unit) unitWord = unit
  const dialog = document.createElement('dialog')
  dialog.className = 'co-dialog'
  dialog.setAttribute('aria-label',restaurant+' orders')
  dialog.innerHTML = `<form method="dialog"><button class="co-key">${icon('left')}Calendar</button></form><section></section>`
  document.body.append(dialog)
  // Escape closes the day list first, then the page.
  dialog.oncancel = e => {
    const shut = dialog.querySelector('.co-sheet [data-do=shut]')
    if (shut) { e.preventDefault(); shut.click() }
  }
  dialog.onclose = () => { dialog.remove(); onClose?.() }
  dialog.showModal()
  mountOrders(dialog.querySelector('section'),async input=>tidy(await orderMenu(kitchen,input)),
    photo,undefined,preferred,kitchen.id,ask,{picked,phone,farm})
}
