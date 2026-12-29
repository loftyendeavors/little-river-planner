// One book per farm. Quantities are thousandths of the selling unit, prices are cents.
// A kitchen's seasonal batch is never a command to this module.
export class OrderError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function check(condition, message, status) {
  if (!condition) throw new OrderError(message, status);
}
export const newBook = () => ({ revision: 0, orders: [], uses: [] });
export const lineCents = (line, amount) => Math.floor((line.cents * amount + 500) / 1000);
const byWeight = unit => unit === 'lb' || unit === 'oz';
function quantity(n, unit) {
  check(Number.isSafeInteger(n) && n >= 0 && n <= 100000000 && (byWeight(unit) || n % 1000 === 0),
    'Check the amount and selling unit.');
  return n;
}
const dayMs = 86400000;
export function monday(day) {
  const date = new Date(day);
  check(typeof day === 'string' && Number.isFinite(+date) && date.toISOString().slice(0, 10) === day, 'Choose a valid date.');
  return new Date(+date - (date.getUTCDay() + 6) % 7 * dayMs).toISOString().slice(0, 10);
}
const weekday = date => (new Date(date).getUTCDay() + 6) % 7 + 1; // Monday is 1
const newYork = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',hourCycle:'h23',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const ahead = t => Date.parse(newYork.format(t).replace(' ','T')+'Z') - t;
// The instant the New York clock reads this. A repeated hour means the first one; a skipped one, just after the jump.
function instant(date, time) {
  const wall = Date.parse(date+'T'+time+'Z');
  const tries = [-dayMs,dayMs].map(d => wall - ahead(wall + d));
  const exact = tries.filter(t => t + ahead(t) === wall);
  return exact.length ? Math.min(...exact) : Math.max(...tries);
}
// Ordering closes at the cut-off, or sooner when the day's last delivery time has started.
function closes(rule, date) {
  const before = new Date(Date.parse(date) - rule.before * dayMs).toISOString().slice(0,10);
  return Math.min(instant(before,rule.by), instant(date,rule.times[rule.times.length-1].from));
}
const clock = t => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
// The grower's delivery days, times and cut-off. No day on means no deliveries; null goes back to any of the next 14 days.
export function saveDelivery(book, input) {
  check(input.revision === book.revision, 'Orders changed. Refresh before saving delivery times.', 409);
  if (input.delivery === null) {
    delete book.delivery;
    return;
  }
  const { days, times, by, before } = input.delivery || {};
  check(Array.isArray(days) && days.every(d => Number.isInteger(d) && d >= 1 && d <= 7) &&
    new Set(days).size === days.length, 'Choose each delivery day once.');
  check(Array.isArray(times) && (times.length || !days.length) && times.length <= 12 &&
    times.every(t => clock(t?.from) && clock(t.to) && t.from < t.to) &&
    new Set(times.map(t => t.from+t.to)).size === times.length,
    'List 1 to 12 delivery times, each once, each ending after it starts.');
  check(clock(by) && Number.isInteger(before) && before >= 0 && before <= 7,
    'Choose an order-by time, 0 to 7 days before delivery.');
  book.delivery = { days:[...days].sort(), by, before,
    times:times.map(({from,to}) => ({from,to})).sort((a,b) => (a.from+a.to).localeCompare(b.from+b.to)) };
}
const seasonOf = sheet => sheet.mondays[Math.floor(sheet.mondays.length/2)].slice(0,4);
const slot = (line, week) => [line.row, line.unit, week].join('|');
// What an order takes of the kitchen's weekly share: never more than it asked for, in the week it asked for.
// What the grower gives beyond that, or adds, is the grower's own to give. `share` is kept on a line that holds less of the share
// than it gives: its amount was raised after another order had taken the room.
const used = (order, line) => order.state === 'declined' || line.added ? 0 :
  Math.min(line.requested,line.share ?? line.requested,line.final ?? line.approved ?? line.requested);
function claimed(book, buyer, line, week, variant = null) {
  return book.orders.filter(o => o.buyer === buyer && (o.asked || o).week === week)
    .reduce((sum, o) => sum + o.lines.reduce((n, l) => n + (l.row === line.row && l.unit === line.unit && (variant === null || l.variant === variant) ? used(o,l) : 0), 0), 0);
}
export function offers(book, sheet, week) {
  if (sheet.planning) return [];
  const i = sheet.mondays.indexOf(week);
  if (i < 0) return [];
  return [...sheet.crops, ...(sheet.trays?.mixes || [])].flatMap(c => {
    const unit = c.unit || 'tray';
    const cents = Math.round(c.price * 100);
    const cap = Math.floor(c.weekly[i] * 1000);
    if (!cap || !Number.isSafeInteger(cents) || cents <= 0 || cents > 10000000 || Math.abs(cents - c.price * 100) > 1e-6) return [];
    const row = c.id, kind = c.unit ? c.kind || 'veg' : 'micro';
    const remaining = Math.max(0, cap - claimed(book, sheet.restaurant.id, { row, unit }, week));
    const min = Math.ceil((c.min || 1) * 1000);
    const varieties = (c.varieties || []).filter(v => v.weeks.includes(i)).flatMap(v => {
      const hasPrice = v.price != null;
      const vCents = hasPrice ? Math.round(v.price * 100) : cents;
      if (hasPrice && (!Number.isSafeInteger(vCents) || vCents <= 0 || vCents > 10000000 || Math.abs(vCents - v.price * 100) > 1e-6)) return [];
      const hasWeekly = v.weekly != null;
      if (hasWeekly && (!Array.isArray(v.weekly) || v.weekly.length !== sheet.mondays.length || !Number.isFinite(v.weekly[i]) || v.weekly[i] < 0)) return [];
      const vCap = hasWeekly ? Math.min(cap, Math.floor(v.weekly[i] * 1000)) : cap;
      const vRemaining = hasWeekly ? Math.min(remaining, Math.max(0, vCap - claimed(book, sheet.restaurant.id, { row, unit }, week, v.id))) : remaining;
      const vMin = hasWeekly && vCap > 0 ? Math.min(min, vCap) : min;
      return [{ id:v.id, name:v.name, photo:v.photo, min:vMin, cents:vCents, cap:vCap, remaining:vRemaining }];
    });
    return [{ row, name:c.name, photo:c.photo, unit, kind, min, cents, cap, remaining, varieties }];
  });
}
// This is the only projection returned across the restaurant link.
export function kitchen(book, sheet, today, now) {
  const rule = book.delivery;
  const dates = Array.from({length:14}, (_,i) => new Date(Date.parse(today) + dayMs*i).toISOString().slice(0,10))
    .filter(d => !rule || rule.days.includes(weekday(d)) && now < closes(rule,d));
  const weeks = [...new Set(dates.map(monday))].map(week => ({ week, items:offers(book,sheet,week) }));
  const orders = book.orders.filter(o => o.buyer === sheet.restaurant.id && o.season === seasonOf(sheet))
    .map(o => ({ id:o.id, day:o.day, ...(o.time && {time:o.time}), state:o.state, note:o.note, dispatchedAt:o.dispatchedAt,
      lines:o.lines.map(({ name, unit, variety, requested, approved, final, cents, reservationReason, declineReason }) =>
        ({ name, unit, variety, requested, approved, final, cents, reservationReason, declineReason })) }));
  return { restaurant:sheet.restaurant.name, dates, weeks, orders,
    ...(rule && { times:rule.times, cutoffs:Object.fromEntries(dates.map(d => [d,closes(rule,d)])) }) };
}
export function submit(book, sheet, input, today, now) {
  check(!sheet.planning, 'This link is in season planning. Ordering is paused.', 409);
  const { id, day, time, items, note = '' } = input;
  check(typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id), 'Start this order again.');
  check(Array.isArray(items) && items.length && items.every(x => x && typeof x === 'object') && items.length <= 48 && typeof note === 'string' && note.length <= 280, 'Check the order.');
  const buyer = sheet.restaurant.id;
  const previous = book.orders.find(o => o.buyer === buyer && o.id === id);
  // The time joins the comparison only when sent, so orders saved without one compare as before.
  const signature = JSON.stringify([day,note,items.map(x => [x.row,x.variant,x.unit,x.amount,x.cents]),
    ...(time === undefined ? [] : [[time?.from,time?.to]])]);
  if (previous) {
    check(previous.signature === signature, 'Review the earlier order before sending another.', 409);
    return false;
  }
  const week = monday(day);
  check(day >= today && Date.parse(day) < Date.parse(today) + 14 * dayMs, 'Choose one of the next 14 days.');
  const rule = book.delivery;
  let picked;
  if (rule) {
    check(rule.days.includes(weekday(day)), 'The farm does not deliver that day. Refresh and choose another.', 409);
    check(now < closes(rule,day), 'Ordering for that day has closed. Refresh and choose another.', 409);
    if (time !== undefined) {
      picked = rule.times.find(t => t.from === time?.from && t.to === time?.to);
      check(picked, 'That delivery time is not offered. Refresh and choose another.', 409);
      check(now < instant(day,picked.from), 'That delivery time has already started. Choose a later one.', 409);
    }
  } else check(time === undefined, 'Delivery times are not offered now. Refresh and try again.', 409);
  check(book.orders.filter(o => o.buyer === buyer && o.placed === today).length < 30, 'Contact the farm to add another order.', 429);
  const catalog = offers(book,sheet,week);
  const seen = new Set();
  const lines = items.map(item => {
    check(item && typeof item === 'object', 'Check the order line.');
    const row = catalog.find(r => r.row === item.row && r.unit === item.unit);
    check(row, 'The offer changed. Refresh and check the price and unit.', 412);
    const variant = item.variant;
    const v = variant ? row.varieties.find(x => x.id === variant) : null;
    check(variant === '' || v, 'Choose a listed variety.');
    const target = v || row;
    check(target.cents === item.cents, 'The offer changed. Refresh and check the price and unit.', 412);
    const key = JSON.stringify([row.row,variant]);
    check(!seen.has(key), 'Combine duplicate lines.');
    seen.add(key);
    const n = quantity(item.amount,row.unit);
    const limit = v ? Math.min(row.remaining, v.remaining) : row.remaining;
    check(n >= target.min && n <= limit && n % (byWeight(row.unit) ? 500 : 1000) === 0 && lineCents(target,n) > 0,
      'Check the minimum, amount and remaining weekly offer.', 409);
    row.remaining -= n;
    if (v) v.remaining -= n;
    return { row:row.row, unit:row.unit, cents:target.cents, name:row.name, kind:row.kind, requested:n, variant, variety:v?.name || '' };
  });
  book.orders.unshift({ id, key:crypto.randomUUID(), buyer, name:sheet.restaurant.name, placed:today, at:now,
    season:seasonOf(sheet),
    week, day, ...(picked && {time:{...picked}}), lines, state:'pending', note:note.trim(), signature });
  return true;
}

// Harvest comes from the synced commercial log. An order occupies one slot only
// once, either as a reservation or as final produce. Sales reads never feed it.
export function availability(book, harvest, except) {
  const slots = new Map(), seen = new Set();
  function ensure(line,week) {
    const id = slot(line,week);
    if (!slots.has(id)) slots.set(id,{ row:line.row, unit:line.unit, week, picked:0, held:0, out:0, other:0 });
    return slots.get(id);
  }
  for (const h of harvest) {
    const s = ensure(h,h.week);
    const parts = typeof h.sku === 'string' ? h.sku.split('|') : [];
    const id = JSON.stringify([h.week,h.sku]);
    const row = [parts[0],parts[2]].filter(Boolean).join('_');
    check(!s.sku && !seen.has(id) && [2,3].includes(parts.length) && parts.every(Boolean) && parts[1] === h.unit &&
      (row === h.row || (parts.length===2 && row+'__'+h.unit===h.row)), 'Check crop and unit mappings.');
    seen.add(id);
    s.sku = h.sku;
    s.picked = quantity(h.picked,h.unit);
  }
  for (const o of book.orders) {
    if (o.key === except) continue;
    for (const l of o.lines) {
      const s = ensure(l,o.week);
      if (o.state === 'reserved' && o.planned) {
        if (l.approved) {
          const pool = ((s.byDay ??= {})[o.day] ??= {demand:0,stock:0});
          pool.demand += l.approved;
        }
      } else if (o.state === 'reserved') s.held += l.approved ?? l.requested;
      if (o.state === 'final') {
        s.out += l.final;
        s.other += l.loss;
      }
    }
  }
  for (const u of book.uses) ensure(u,u.week).other += u.amount;
  for (const s of slots.values()) {
    // Keep existing reservations intact. Reviewed requests draw on the
    // remaining harvest in delivery order, once per crop and week.
    s.free = s.picked - s.held - s.out - s.other;
    if (!s.byDay) continue;
    s.needed = 0;
    for (const day of Object.keys(s.byDay).sort()) {
      const pool = s.byDay[day];
      pool.stock = Math.min(pool.demand,Math.max(0,s.free));
      s.held += pool.stock;
      s.free -= pool.stock;
      s.needed += pool.demand - pool.stock;
    }
  }
  return slots;
}
const useId = u => [u.at,u.row,u.unit,u.week,u.amount].join('|');
export function farmView(book,harvest) {
  const stock = [...availability(book,harvest).values()];
  const orders = book.orders.map(o => ({
    key:o.key, buyer:o.buyer, season:o.season, planned:!!o.planned, day:o.day, ...(o.time && {time:o.time}), week:o.week, name:o.name, state:o.state, note:o.note, lines:o.lines, dispatchedAt:o.dispatchedAt,
    invoice:o.invoice && { state:o.invoice.state, reason:o.invoice.reason, number:o.invoice.number, id:o.invoice.id, mail:o.invoice.mail && {state:o.invoice.mail.state,reason:o.invoice.mail.reason,to:o.invoice.mail.to,at:o.invoice.mail.at} }
  }));
  // The latest other uses, the newest first, each with what names it when the grower takes it back.
  const uses = book.uses.slice(-60).reverse().map(u => ({ id:useId(u), row:u.row, unit:u.unit, week:u.week, amount:u.amount, reason:u.reason, at:u.at }));
  return { revision:book.revision, stock, uses, orders, lineReview:true, reopen:true, change:true, delivery:book.delivery || null };
}
// The service owns the uncommitted snapshot. Any failure discards it in full.
export function reserveWeek(book, input, harvest, today, now, sheets) {
  const rows = input.orders;
  const pending = book.orders.filter(o => o.week === input.week && o.state === 'pending');
  check(Array.isArray(rows) && rows.length >= 2 && rows.length <= 90 && Array.isArray(sheets),
    'Review between 2 and 90 orders together.');
  const byKey = new Map(rows.map(r => [r?.key,r]));
  check(pending.length === rows.length && byKey.size === rows.length &&
    pending.every(o => byKey.has(o.key)), 'Review every pending order for the week.',409);
  for (const order of pending) {
    const row = byKey.get(order.key);
    check(row.buyer === order.buyer && row.year === order.season && Array.isArray(row.amounts),
      'Review this kitchen and its quantities.',409);
    const matches = sheets.filter(s => s.restaurant.id === order.buyer && seasonOf(s) === order.season);
    check(matches.length === 1, 'Refresh this restaurant link.',412);
    decide(book,{action:'reserve',revision:input.revision,key:order.key,amounts:row.amounts},
      harvest,today,now,matches[0]);
  }
}

// Counts for the grower's navigation and home screen. No order, customer or invoice detail.
export function workSummary(book) {
  const work = {pending:0,packing:0,ready:0,attention:0,nextPack:null};
  for (const order of book.orders) {
    if (order.state === 'pending') work.pending++;
    if (order.state === 'reserved') {
      work.packing++;
      if (!work.nextPack || order.day < work.nextPack) work.nextPack = order.day;
    }
    if (order.state === 'final' && !order.dispatchedAt) work.ready++;
    if (order.invoice?.state === 'check') work.attention++;
  }
  return work;
}

// The grower changes an approved order before it is packed: amounts either way, crops taken off or added, another day or time.
// What the kitchen asked for stays beside what it gets. The kitchen's weekly share binds the kitchen, not the grower.
function change(book, o, input, harvest, today, sheet) {
  check(o.state === 'reserved', 'Only an approved order that is not packed yet can be changed.',409);
  const { amounts, day = o.day, time = o.time, add = [] } = input;
  check(Array.isArray(amounts) && amounts.length === o.lines.length && Array.isArray(add) && o.lines.length + add.length <= 48,
    'Check every line.');
  check(!sheet || sheet.restaurant.id === o.buyer && seasonOf(sheet) === o.season, 'Refresh the restaurant link before changing this order.',412);
  const week = monday(day);
  if (day !== o.day) check(day >= today && Date.parse(day) < Date.parse(today) + 14 * dayMs, 'Choose one of the next 14 days.');
  const same = t => t.from === time?.from && t.to === time?.to;
  check(!time || (o.time && same(o.time)) || book.delivery?.times.some(same), 'That delivery time is not offered. Choose another.',409);
  const before = availability(book,harvest);
  const took = new Map(), raised = new Set();
  const lines = o.lines.map((l,i) => {
    const n = quantity(amounts[i],l.unit);
    check(!n || lineCents(l,n) > 0, 'Check the amount.');
    const { reservationReason, ...rest } = l;
    const line = {...rest,approved:n,...(n ? {} : {reservationReason:reservationReason || 'Taken off'})};
    took.set(line,used(o,l));
    if (!l.added && Math.min(l.requested,n) > Math.min(l.requested,l.approved ?? l.requested)) raised.add(line);
    return line;
  }).filter(l => l.approved || !l.added);
  // Raised without the live link (a planning link offers nothing), an amount would take no share, and the kitchen would be offered that share again.
  check(!raised.size || sheet && !sheet.planning, 'The restaurant link is not up to date. Raise this amount once it is.',412);
  if (add.length) {
    check(sheet, 'Refresh the restaurant link before adding a crop.',412);
    const catalog = offers(book,sheet,week);
    for (const item of add) {
      const row = catalog.find(r => r.row === item?.row && r.unit === item.unit);
      const v = item?.variant ? row?.varieties.find(x => x.id === item.variant) : null;
      check(row && (item.variant === '' || v) && (v || row).cents === item.cents, 'The offer changed. Refresh and check the crop and its price.',412);
      check(!lines.some(l => l.row === row.row && l.unit === row.unit && l.variant === item.variant), 'That crop is already on the order. Change its amount.');
      const n = quantity(item.amount,row.unit), cents = (v || row).cents;
      check(n && lineCents({cents},n) > 0, 'Check the amount.');
      const sku = before.get(slot(row,week))?.sku;
      lines.push({ row:row.row, unit:row.unit, cents, name:row.name, kind:row.kind, requested:n, variant:item.variant, variety:v?.name || '',
        approved:n, ...(sku && {sku}), added:true });
    }
  }
  check(lines.some(l => l.approved), 'Cancel the order to take everything off.');
  const holds = (list,at) => {
    const sum = new Map();
    for (const l of list) sum.set(slot(l,at),(sum.get(slot(l,at)) || 0) + (l.approved ?? l.requested));
    return sum;
  };
  const had = holds(o.lines,o.week);
  // The day and time the kitchen asked for, kept from the first move for when the order goes back to review.
  const asked = o.asked || {day:o.day,week:o.week,...(o.time && {time:o.time})};
  Object.assign(o,{lines,day,week});
  if (time) o.time = {from:time.from,to:time.to};
  else delete o.time;
  if (day === asked.day && same(asked.time || {})) delete o.asked;
  else o.asked = asked;
  // A lowered amount gives its share back to the kitchen. A raised one takes only what is left of it by then. A crop or variety
  // no longer offered shows nothing left, so it takes all it had asked for, unless another order counts on that crop.
  const wants = l => Math.min(l.requested,l.approved);
  for (const l of lines) if (!l.added) l.share = Math.min(wants(l),took.get(l));
  for (const l of raised) {
    const row = offers(book,sheet,asked.week).find(r => r.row === l.row && r.unit === l.unit);
    const offer = l.variant ? row?.varieties.find(v => v.id === l.variant) : row;
    check(offer || !claimed({orders:book.orders.filter(x => x !== o)},o.buyer,l,asked.week),
      'This crop is no longer offered to the kitchen, and another of its orders counts on it. Offer it again before raising this amount.',412);
    l.share = Math.min(wants(l),l.share + (offer ? offer.remaining : Infinity));
  }
  for (const l of lines) if (l.share === wants(l)) delete l.share;
  if (o.planned) return;
  // A share of a short harvest is held from what is picked, so it can only grow by what was free, never by what another order counts on.
  for (const [id,n] of holds(lines,week)) {
    check(n - (had.get(id) || 0) <= Math.max(0,before.get(id)?.free ?? 0), 'There is not enough picked and free for that amount.',409);
  }
}
export function decide(book, input, harvest, today, now, sheet) {
  check(input.revision === book.revision, 'Orders changed. Refresh before deciding.', 409);
  const { action, key, decisions } = input;
  const reviewed = decisions !== undefined;
  if (reviewed) check(action==='reserve' || action==='decline', 'Review products before packing.');
  if (action === 'other') {
    const s = availability(book,harvest).get(slot(input,input.week));
    check(s && input.amount > 0 && quantity(input.amount,s.unit) <= s.free &&
      ['Farm stand','Donation','Spoilage','Farm use'].includes(input.reason), 'Check what is free to use.');
    book.uses.push({ row:s.row, unit:s.unit, week:s.week, amount:input.amount, reason:input.reason, at:now });
    return;
  }
  // A write-off or other use pressed by mistake: the entry goes, and what it took is free again.
  if (action === 'other-undo') {
    const i = book.uses.findLastIndex(u => useId(u) === input.use);
    check(i >= 0, 'This is already taken back.', 409);
    book.uses.splice(i,1);
    return;
  }
  const o = book.orders.find(x => x.key === key);
  check(o, 'Refresh to see this order.', 404);
  // Leaving the farm is independent of invoice delivery. Never enqueue a second job.
  if (action === 'dispatch') {
    check(o.state === 'final' && !o.dispatchedAt, 'Check this crate before dispatch.',409);
    const stock = availability(book,harvest);
    for (const l of o.lines) {
      if (l.final || l.loss) {
        check(stock.get(slot(l,o.week))?.free >= 0, 'Reconcile the harvest before dispatch.',409);
      }
    }
    o.dispatchedAt = now;
    return;
  }
  if (action === 'change') return change(book,o,input,harvest,today,sheet);
  // Take back an approval or a decline. The request returns as the chef sent it,
  // and must fit the kitchen's weekly share again: another order may have used the room.
  if (action === 'reopen') {
    check(o.state !== 'final', 'This order is packed. It can no longer be taken back.',409);
    check(['reserved','declined'].includes(o.state), 'This order is already back in review.',409);
    check(sheet && sheet.restaurant.id === o.buyer && seasonOf(sheet) === o.season, 'Refresh the restaurant link before taking this back.',412);
    o.lines = o.lines.filter(l => !l.added);
    if (o.asked) {
      const { day, week, time } = o.asked;
      Object.assign(o,{day,week});
      if (time) o.time = time;
      else delete o.time;
      delete o.asked;
    }
    const catalog = offers(book,sheet,o.week);
    for (const l of o.lines) {
      const c = catalog.find(x => x.row === l.row && x.unit === l.unit);
      const same = o.lines.filter(x => x.row === l.row && x.unit === l.unit);
      const cap = c?.cap ?? 0;
      const others = claimed(book,o.buyer,l,o.week) - same.reduce((n,x) => n + used(o,x),0);
      check(others + same.reduce((n,x) => n + x.requested,0) <= cap,
        `This kitchen’s weekly share no longer covers ${l.name}. The order stays as it is.`,409);
      if (l.variant) {
        const vCap = c?.varieties.find(x => x.id === l.variant)?.cap ?? 0;
        const sameV = same.filter(x => x.variant === l.variant);
        const othersV = claimed(book,o.buyer,l,o.week,l.variant) - sameV.reduce((n,x) => n + used(o,x),0);
        check(othersV + sameV.reduce((n,x) => n + x.requested,0) <= vCap,
          `This kitchen’s weekly share no longer covers ${l.variety || l.name}. The order stays as it is.`,409);
      }
    }
    o.lines = o.lines.map(({ approved, share, sku, reservationReason, declineReason, ...asked }) => asked);
    o.state = 'pending';
    delete o.planned;
    delete o.approvedAt;
    delete o.declinedAt;
    return;
  }
  // A decision is an approval or one of the fixed reasons for denial.
  // Keep zeroes in the original positions for the chef and for packing.
  const removed = new Map(), removedV = new Map();
  if (reviewed) {
    check(o.state==='pending' && Array.isArray(decisions) && decisions.length===o.lines.length &&
      decisions.every(d=>['approve','Unavailable','Below quality standards','Short harvest'].includes(d)) &&
      decisions.includes('approve')===(action==='reserve'), 'Review every product or decline the empty order.');
    if (action==='reserve') check(Array.isArray(input.amounts) && input.amounts.length===o.lines.length,
      'Confirm the amounts for all products.');
    o.lines.forEach((l,i)=>{
      if (action==='reserve') check((decisions[i]==='approve') === (input.amounts[i]>0), 'Check the approved products.');
      if (decisions[i]==='approve') return;
      const id=slot(l,o.week);
      removed.set(id,(removed.get(id)||0)+l.requested);
      if (l.variant) removedV.set(id+'|'+l.variant,(removedV.get(id+'|'+l.variant)||0)+l.requested);
    });
  }
  if (action === 'decline') {
    if (reviewed) o.lines=o.lines.map((l,i)=>({...l,declineReason:decisions[i]}));
    check(['pending','reserved'].includes(o.state), 'Already decided.', 409);
    o.state = 'declined';
    o.declinedAt = now;
    return;
  }
  const packing = action === 'pack';
  check(packing ? o.state === 'reserved' : ['reserve','approve'].includes(action) && o.state === 'pending', 'Already decided.',409);
  if (!packing) {
    check(sheet && sheet.restaurant.id === o.buyer && seasonOf(sheet) === o.season, 'Refresh the restaurant link before approving.', 412);
    const catalog = offers(book,sheet,o.week);
    for (const [i,l] of o.lines.entries()) {
      if (reviewed && decisions[i]!=='approve') continue;
      const c = catalog.find(x => x.row === l.row && x.unit === l.unit);
      const v = l.variant ? c?.varieties.find(x => x.id === l.variant) : null;
      check(c && c.name === l.name && (!l.variant || v) && (v ? v.cents : c.cents) === l.cents &&
        claimed(book,o.buyer,l,o.week) - (removed.get(slot(l,o.week))||0) <= c.cap &&
        (!v || claimed(book,o.buyer,l,o.week,l.variant) - (removedV.get(slot(l,o.week)+'|'+l.variant)||0) <= v.cap),
        'The offer changed. Check the order with the chef.', 412);
    }
  }
  const stock = availability(book,harvest);
  if (packing) {
    // Count this crate's contribution once, including repeated varieties.
    // Never take an earlier delivery's allocation or another fixed hold.
    const own = new Map();
    for (const l of o.lines) {
      const s = stock.get(slot(l,o.week));
      own.set(s,(own.get(s)||0) + (l.approved ?? l.requested));
    }
    for (const [s,n] of own) s.free += o.planned ? Math.min(n,s.byDay?.[o.day]?.stock??0) : n;
  }
  if (packing) check(Array.isArray(input.packed) && input.packed.length === o.lines.length, 'Check every line.');
  const amounts = input.amounts;
  if (amounts !== undefined) {
    check(action === 'reserve' && Array.isArray(amounts) && amounts.length === o.lines.length,
      'Review the amount for each line before reserving.');
  }
  let total = 0;
  const lines = o.lines.map((l,i) => {
    // Original requests stay visible. A reduction is a hold until the grower packs it.
    const ceiling = packing ? l.approved ?? l.requested : l.requested;
    const q = quantity(packing ? input.packed[i]?.amount : amounts === undefined ? ceiling : amounts[i],l.unit);
    check(q <= ceiling && (!q || lineCents(l,q) > 0), 'Check the packed amount.');
    const loss = packing && input.packed[i].loss === true ? ceiling - q : 0;
    const s = stock.get(slot(l,o.week));
    if (reviewed && !q) return {...l,approved:0,reservationReason:decisions[i]};
    if (reviewed && !input.fixed) {
      total += lineCents(l,q);
      // Approval can precede picking. Require actual marketable units and
      // a verified SKU at pack time, even when nothing has been picked yet.
      return {...l,approved:q,sku:s?.sku};
    }
    check((!q && !loss) || (s?.sku && s.free >= q + loss && (!l.sku || l.sku === s.sku)),
      'Not enough marketable harvest this week. Check the harvest log and reservations.', 409);
    if (s) s.free -= q + loss;
    total += lineCents(l,q);
    return action === 'reserve' ? {...l,approved:q,sku:s?.sku} : {...l,sku:l.sku || s?.sku,approved:ceiling,final:q,loss};
  });
  check(total > 0, 'Decline an empty order.');
  o.lines = lines;
  if (!packing) o.approvedAt = now;
  if (action === 'reserve') {
    if (reviewed && !input.fixed) o.planned=true;
    o.state = 'reserved';
    return;
  }
  o.state = 'final';
  o.finalAt = now;
  o.invoice = { state:'queued', requestId:crypto.randomUUID(), date:today, total, attempts:0 };
}
