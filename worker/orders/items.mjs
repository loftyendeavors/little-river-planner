// One QuickBooks item for each crop and unit, named as a kitchen reads it. The item's SKU is the planner's key (crop|unit, or
// crop|unit|thing), so every sale is known by it whatever its name becomes. Nothing is made, renamed or matched without the grower's press.
import { OrderError } from './book.mjs';
import { access, api, writeItem } from './quickbooks.mjs';
import { KINDS, need, keys, load, store, at } from './connection.mjs';

const file = 'names/v1';
const MOST = 6;   // made in one request, so the page can say how far it is
const PATIENCE = 6000;   // when QuickBooks is slow no further item is started after this, and the page asks again for the rest
const INFLIGHT = 120000;   // an item sent this recently may still arrive in QuickBooks
const isKey = v => typeof v === 'string' && v.length <= 160 && /^[^|:]+\|[^|:]+(\|[^|:]+)?$/.test(v);
const unitOf = sku => sku.split('|')[1];
export const printed = (sku,name) => `${name} (${unitOf(sku)})`;
const low = s => String(s || '').trim().toLowerCase();
// A colon would make a sub-item of it, and QuickBooks takes a name of 100 characters at most.
function clean(sku,raw) {
  const name = typeof raw === 'string' ? raw.replace(/[:\s]+/g,' ').trim() : '';
  need(name && printed(sku,name).length <= 100,'Give this crop a shorter name.',400);
  return name;
}

// The names the grower typed, and `right`: the planner's own name for a crop that the grower said reads right. The farm's own record: it stays when
// QuickBooks is disconnected or another company is signed in.
async function typed(env) {
  const obj = await env.BOOK.get(file);
  return {etag:obj?.etag,data:obj ? await obj.json() : {names:{}}};
}
async function saveName(env,input) {
  need(isKey(input.sku),'Refresh this page.',400);
  const name = clean(input.sku,input.name);
  for (let n = 0; n < 4; n++) {
    const {etag,data} = await typed(env);
    const into = input.action === 'names-right' ? data.right ||= {} : data.names;
    into[input.sku] = name;
    need(Object.keys(into).length <= 1000,'Too many names are kept.');
    if (await env.BOOK.put(file,JSON.stringify(data),{onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})})) return {saved:data.names,right:data.right || {}};
  }
  throw new OrderError('The names changed. Press Save again.',409);
}

async function readItems(ctx,where,send) {
  const all = [];
  for (let start = 1; ; start += 1000) {
    const some = (await api(ctx,where,'query?query='+encodeURIComponent(`select * from Item where Active = true startposition ${start} maxresults 1000`),send)).QueryResponse?.Item || [];
    all.push(...some);
    if (some.length < 1000) return all;
  }
}
// The general item a kind bills under, where it can lend its account and tax to a crop's own item.
const general = (items,data,kind) => items.find(i=>String(i.Id) === data.items?.[kind] && i.IncomeAccountRef?.value);

// The table beside what QuickBooks holds now. An item known by its SKU is taken back in: its answer may have been lost, or the farm
// signed in again. One that is no longer active is let go, and its crop is billed under the general item, because QuickBooks refuses it.
function settle(data,items,names) {
  need(items.length,'QuickBooks did not answer. Try again in a minute.');
  const made = {...data.made}, trying = {...data.trying}, active = new Map(items.map(i=>[String(i.Id),i]));
  for (const [sku,m] of Object.entries(made)) if (!active.has(m.id)) delete made[sku];
  for (const i of items) {
    if (!isKey(i.Sku) || made[i.Sku]) continue;
    // Against the name typed since, so that one made under an older name reads as changed and is not passed over.
    made[i.Sku] = {id:String(i.Id),name:names[i.Sku] ? printed(i.Sku,names[i.Sku]) : trying[i.Sku]?.name || i.Name,kind:trying[i.Sku]?.kind || ''};
    delete trying[i.Sku];
  }
  const moved = JSON.stringify([made,trying]) !== JSON.stringify([data.made || {},data.trying || {}]);
  return {made,trying,moved};
}
const body = (sku,name,from) => ({Name:name,Sku:sku,Type:from.Type === 'Service' ? 'Service' : 'NonInventory',
  IncomeAccountRef:{value:from.IncomeAccountRef.value},
  // Accounts and tax are copied from the general item and never guessed.
  ...Object.fromEntries(['ExpenseAccountRef','Taxable','SalesTaxIncluded','SalesTaxCodeRef','TaxClassificationRef'].filter(f=>from[f] !== undefined && from[f] !== null).map(f=>[f,from[f]]))});

function view(data,items,names,more={}) {
  const active = new Map(items.map(i=>[String(i.Id),i])), mine = new Set(Object.values(data.made || {}).map(m=>m.id));
  return {state:'ready',company:data.company || '',mode:data.mode,saved:names,
    general:Object.fromEntries(KINDS.map(k=>[k,general(items,data,k)?.Name || ''])),
    made:Object.fromEntries(Object.entries(data.made || {}).map(([sku,m])=>{
      const now = active.get(m.id)?.Name;
      return [sku,{name:m.name,kind:m.kind || '',...(now !== undefined && now !== m.name ? {now} : {})}];
    })),
    // Every other active item, so that a name already used there is seen before anything is made.
    taken:items.filter(i=>!mine.has(String(i.Id))).map(i=>({id:String(i.Id),name:i.Name || '',type:i.Type || ''})),...more};
}

/** Before an order's lines are frozen for its invoice: an item put away in QuickBooks since the last look is let go, because an invoice
 *  naming it is refused. No answer changes nothing. */
export async function freshItems(env,send=fetch) {
  const k = keys(env), snap = await load(env), {data} = snap, where = at(k,data), ctx = {...env,...k};
  if (env.QBO_MAP || !where || !data.confirmed || !Object.keys(data.made || {}).length || !await access(ctx,send,where)) return;
  // A shorter wait than elsewhere, because the grower's press on the order waits for it.
  const brief = (url,options) => send(url,{...options,signal:AbortSignal.timeout(5000)});
  const found = settle(data,await readItems(ctx,where,brief),(await typed(env)).data.names);
  if (!found.moved) return;
  Object.assign(data,{made:found.made,trying:found.trying});
  await store(env,snap);
}

export async function itemNames(env,input,send=fetch) {
  need(!env.QBO_MAP,'QuickBooks is set on the service itself.');
  // A name is kept whether or not QuickBooks answers.
  if (['names-save','names-right'].includes(input.action)) return saveName(env,input);
  const {names,right = {}} = (await typed(env)).data;
  return {right,...await inBooks(env,names,input,send)};
}
async function inBooks(env,names,input,send) {
  const k = keys(env), snap = await load(env), {data} = snap, where = at(k,data), ctx = {...env,...k};
  const off = state => ({state,saved:names,made:Object.fromEntries(Object.entries(where && data.made || {}).map(([sku,m])=>[sku,{name:m.name,kind:m.kind || ''}])),general:{},taken:[]});
  const looking = input.action === 'names';
  let open = '';
  try {
    open = k && where && data.confirmed && await access(ctx,send,where);
  } catch (err) {
    // The sign-in server did not answer: the names can still be read and typed.
    if (looking) return off('quiet');
    throw err;
  }
  const state = !k || !where ? 'off' : !data.confirmed ? 'confirm' : !open ? 'signin' : '';
  if (state) {
    need(looking,state === 'confirm' ? 'Confirm the company first.' : state === 'off' ? 'Connect QuickBooks first.' : 'Sign in to QuickBooks again.');
    return off(state);
  }
  let items, found;
  try {
    items = await readItems(ctx,where,send);
    found = settle(data,items,names);
  } catch (err) {
    if (looking) return off('quiet');
    throw err;
  }
  Object.assign(data,{made:found.made,trying:found.trying});
  if (looking) {
    // What only a look put right may lose to a save elsewhere: the next look finds the same.
    if (found.moved) await store(env,snap).catch(()=>{});
    return view(data,items,names);
  }
  need(input.company === data.company,'Check which company is connected.');
  if (input.action === 'names-make') return make(env,ctx,where,snap,items,names,input,send);

  need(isKey(input.sku),'Refresh this page.',400);
  const made = data.made[input.sku];
  if (input.action === 'names-use') {
    const item = items.find(i=>String(i.Id) === input.id);
    need(!made,'This crop already has its item.');
    need(item && !['Category','Group'].includes(item.Type) && !KINDS.some(n=>data.items?.[n] === input.id) && !Object.values(data.made).some(m=>m.id === input.id),'Choose another item for this crop.');
    data.made[input.sku] = {id:input.id,name:item.Name,kind:KINDS.includes(input.kind) ? input.kind : ''};
    await store(env,snap);
    return view(data,items,names);
  }
  need(made,'This crop has no item in QuickBooks any more. Refresh this page.');
  const item = items.find(i=>String(i.Id) === made.id);
  need(input.now === item.Name,'The name changed again in QuickBooks. Look once more.');
  if (input.action === 'names-keep') {
    made.name = item.Name;
    await store(env,snap);
    return view(data,items,names);
  }
  need(input.action === 'names-back','Refresh this page.',400);
  // What a changed name does to invoices already made is known only once it is tried, so the real books are left alone.
  need(data.mode === 'sandbox','Names are put back only in the practice company for now. Change it in QuickBooks, or keep it.');
  // QuickBooks empties what a full save leaves out, so the whole item goes back as it was read, with its name alone changed.
  const done = await writeItem(ctx,where,{...item,Name:made.name},send);
  need(done.state === 'ok',done.state === 'unsure' ? 'QuickBooks did not confirm the name. Look once more.' : done.reason);
  Object.assign(item,done.item);
  if (found.moved) await store(env,snap).catch(()=>{});
  return view(data,items,names);
}

async function make(env,ctx,where,snap,items,names,input,send) {
  const {data} = snap, asked = input.items, began = Date.now();
  need(Array.isArray(asked) && asked.length && asked.length <= MOST && new Set(asked.map(a=>a?.sku)).size === asked.length && asked.every(a=>isKey(a?.sku) && KINDS.includes(a.kind)),'Refresh this page.',400);
  const refused = {}, todo = [], used = new Map(items.map(i=>[low(i.Name),String(i.Id)]));
  for (const {sku,kind,name} of asked) {
    if (data.made[sku]) continue;
    const base = clean(sku,name), full = printed(sku,base);
    // The name on the grower's page and the name kept have to be the same one.
    need(!names[sku] || names[sku] === base,'A name changed on another device. Look at it and press again.');
    const from = general(items,data,kind);
    need(from,'Choose what this crop is billed under in QuickBooks first.');
    if (used.has(low(full))) {
      refused[sku] = 'QuickBooks already uses this name.';
      continue;
    }
    used.set(low(full),sku);
    // The same press again after a lost answer carries the same request, so QuickBooks answers with the item it made and makes no second.
    const last = data.trying[sku], same = last?.name === full;
    if (last && !same && began-last.at < INFLIGHT) {
      refused[sku] = `QuickBooks may still be making this as ${last.name}. Try again in two minutes.`;
      continue;
    }
    const req = same ? last.req : crypto.randomUUID();
    data.trying[sku] = {name:full,kind,req,at:began};
    todo.push({sku,kind,full,req,from,last});
  }
  await store(env,snap);
  const made = {}, sent = new Set(), unsure = new Set();
  let stopped = '';
  for (const t of todo) {
    if (Date.now()-began > PATIENCE) break;
    sent.add(t.sku);
    const done = await writeItem(ctx,where,body(t.sku,t.full,t.from),send,t.req);
    if (done.state === 'ok') {
      made[t.sku] = {id:String(done.item.Id),name:t.full,kind:t.kind};
      items.push({...done.item,Name:done.item.Name || t.full});
    } else if (done.state === 'refused') {
      refused[t.sku] = done.reason;
    } else {
      if (done.state === 'unsure') unsure.add(t.sku);
      stopped = done.reason;
      break;
    }
  }
  // Written over what is there by now. Lost all the same, the items are found by their SKU at the next look.
  for (let n = 0; n < 4; n++) {
    const next = await load(env);
    if (at(keys(env),next.data) !== where) break;
    next.data.made = {...next.data.made,...made};
    const trying = {...next.data.trying};
    for (const t of todo) {
      if (unsure.has(t.sku)) continue;
      // One that was not reached this time may still be on its way from the press before, so that press is remembered.
      if (!sent.has(t.sku) && t.last && !next.data.made[t.sku]) trying[t.sku] = t.last;
      else delete trying[t.sku];
    }
    next.data.trying = trying;
    Object.assign(data,next.data);
    if (await store(env,next).then(()=>true,()=>false)) break;
  }
  return view(data,items,names,{refused,stopped});
}
