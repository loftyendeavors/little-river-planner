// The farm's own QuickBooks sign-in: connect on Intuit's page, confirm the company, match kitchens and items.
// Nothing can be billed until the grower has confirmed the company by name. Keys stay in the Worker's secrets.
import { OrderError } from './book.mjs';
import { access, api, invoiceBody, createInvoice, exchange, revoke, tokenFile, readCustomer, writeCustomer } from './quickbooks.mjs';

const file = 'quickbooks/v1';
export const KINDS = ['veg','flower','micro'];
const ADDR_FIELDS = ['Line1','Line2','Line3','Line4','Line5','City','CountrySubDivisionCode','PostalCode','Country'];
const ADDR_LIMITS = { Line1:500,Line2:500,Line3:500,Line4:500,Line5:500,City:255,CountrySubDivisionCode:255,PostalCode:30,Country:255 };
const EMAIL_RE = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$/;
const id = v => typeof v === 'string' && /^[1-9]\d{0,29}$/.test(v);
const hasCtrl = s => [...s].some(c => {
  const n = c.charCodeAt(0);
  return n < 32 || n === 127;
});
const validEmail = e => typeof e === 'string' && e.length <= 100 && !hasCtrl(e) && EMAIL_RE.test(e);
const qboQuote = s => String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
function need(ok,message,status=409) {
  if (!ok) throw new OrderError(message,status);
}

export function splitEmails(raw) {
  const out = [], seen = new Set();
  for (const part of String(raw || '').split(/[,;]+/)) {
    const e = part.trim().toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    out.push(e);
  }
  return out;
}
function cleanAddr(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const f of ADDR_FIELDS) {
    if (typeof raw[f] !== 'string') continue;
    const v = raw[f].trim();
    if (v) out[f] = v;
  }
  return Object.keys(out).length ? out : null;
}
export function formatAddrLines(a) {
  if (!a || typeof a !== 'object') return [];
  const out = [];
  for (const f of ['Line1','Line2','Line3','Line4','Line5']) {
    if (typeof a[f] === 'string' && a[f].trim()) out.push(a[f].trim());
  }
  const tail = [a.CountrySubDivisionCode?.trim(),a.PostalCode?.trim()].filter(Boolean).join(' ');
  const cityLine = [a.City?.trim(),tail].filter(Boolean).join(', ');
  if (cityLine) out.push(cityLine);
  if (typeof a.Country === 'string' && a.Country.trim()) out.push(a.Country.trim());
  return out;
}
const addrKey = a => formatAddrLines(a).map(s => s.toLowerCase().replace(/\s+/g,' ')).join('\n');
const sameAddr = (a,b) => !!a && !!b && addrKey(a) !== '' && addrKey(a) === addrKey(b);
const exactAddr = (a,b) => !!a && !!b && ADDR_FIELDS.every(f => (a[f] || '') === (b[f] || ''));

function parseEmails(raw) {
  need(Array.isArray(raw) && raw.length <= 30,'Check the email addresses.',400);
  const out = [], seen = new Set();
  for (const item of raw) {
    need(item && typeof item === 'object' && !Array.isArray(item),'Check the email addresses.',400);
    const email = typeof item.email === 'string' ? item.email.trim().toLowerCase() : '';
    need(validEmail(email),'Check that email address.',400);
    need(!seen.has(email),'Each email address can be listed once.',400);
    seen.add(email);
    need(item.who === undefined || (typeof item.who === 'string' && !hasCtrl(item.who)),'Check who each email belongs to.',400);
    need(typeof item.on === 'boolean','Check which emails are ticked.',400);
    out.push({ email,who:String(item.who || '').trim().slice(0,80),on:item.on });
  }
  return out;
}
function parseInputAddr(raw) {
  if (raw === null || raw === undefined) return null;
  need(typeof raw === 'object' && !Array.isArray(raw),'Check the mailing address.',400);
  const out = {};
  for (const [k,v] of Object.entries(raw)) {
    need(ADDR_FIELDS.includes(k) && typeof v === 'string' && !hasCtrl(v),'Check the mailing address.',400);
    const trimmed = v.trim();
    need(trimmed.length <= ADDR_LIMITS[k],'Check the mailing address.',400);
    if (trimmed) out[k] = trimmed;
  }
  need(Object.keys(out).length > 0,'Check the mailing address.',400);
  return out;
}
function validateNewAddr(a) {
  need(!!a.Line1 && !!a.City && /^[A-Za-z]{2}$/.test(a.CountrySubDivisionCode || '') &&
    /^\d{5}(-\d{4})?$/.test(a.PostalCode || ''),'Fill in the street, town, state and ZIP.',400);
  return { ...a,CountrySubDivisionCode:a.CountrySubDivisionCode.toUpperCase() };
}
function qbAddressesOf(c) {
  const out = [];
  for (const [field,label] of [['BillAddr','Billing address in QuickBooks'],['ShipAddr','Shipping address in QuickBooks']]) {
    const value = cleanAddr(c[field]);
    if (!value || out.some(x => sameAddr(x.value,value))) continue;
    out.push({ value,lines:formatAddrLines(value),from:label });
  }
  return out;
}
// Records saved before emails/address/paper were added read as their one email, ticked, no address, without rewriting R2.
function normalizeCustomer(c) {
  const emails = Array.isArray(c.emails)
    ? c.emails.map(e => ({ email:String(e.email || '').trim().toLowerCase(),who:String(e.who || '').trim(),on:!!e.on })).filter(e => e.email)
    : splitEmails(c.email).map(email => ({ email,who:'',on:true }));
  const ticked = emails.filter(e => e.on).map(e => e.email);
  const address = cleanAddr(c.address);
  const paper = !!(c.paper && address);
  return {
    id:c.id || '',name:c.name || '',email:ticked.join(', '),emails,ticked,address,paper,
    ready:!!(c.id && (ticked.length > 0 || paper)),
    term:c.term || '',card:!!c.card,bank:!!c.bank
  };
}
async function stableReqId(where,rev,buyer,name) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(['new',where,rev,buyer,name].join('\0')));
  const hex = [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2,'0')).join('');
  return 'lrf-'+hex.slice(0,32);
}

// The production pair wins, so a trial ends by adding the real keys and signing in again.
function keys(env) {
  if (env.QBO_CLIENT_ID && env.QBO_CLIENT_SECRET) return {mode:'production',QBO_CLIENT_ID:env.QBO_CLIENT_ID,QBO_CLIENT_SECRET:env.QBO_CLIENT_SECRET};
  if (env.QBO_SANDBOX_ID && env.QBO_SANDBOX_SECRET) return {mode:'sandbox',QBO_CLIENT_ID:env.QBO_SANDBOX_ID,QBO_CLIENT_SECRET:env.QBO_SANDBOX_SECRET};
  return null;
}
async function load(env) {
  const obj = await env.BOOK.get(file);
  return {etag:obj?.etag,data:obj ? await obj.json() : {}};
}
async function store(env,{etag,data}) {
  const ok = await env.BOOK.put(file,JSON.stringify(data),{onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})});
  need(ok,'QuickBooks settings changed. Open them again.');
}
const at = (k,data) => k && data.realm && data.mode === k.mode ? k.mode+'/'+data.realm : '';

// What the rest of the service reads. A map set on the Worker itself is used as it stands.
export async function connected(env) {
  if (env.QBO_MAP) return env;
  const k = keys(env);
  if (!k) return env;
  const {data} = await load(env);
  const base = {...env,...k,QBO_REFRESH_TOKEN:undefined};
  if (!at(k,data) || !data.confirmed) return base;
  const people = Object.entries(data.customers || {}).map(([buyer,c])=>[buyer,normalizeCustomer(c)]);
  return {...base,LIVE_COMPANY:data.realm,QBO_MAP:{mode:k.mode,realm:data.realm,items:{},kinds:data.items || {},
    customers:Object.fromEntries(people.map(([buyer,c])=>[buyer,c.id])),bill:Object.fromEntries(people)}};
}

const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,'').split(/\s+/).filter(w=>w.length>2 && !['the','llc','inc'].includes(w));
// A likely match is offered, never saved by itself.
function likely(name,people) {
  const mine = words(name);
  const hits = mine.length ? people.filter(p=>words(p.name)[0] === mine[0]) : [];
  return hits.length === 1 ? hits[0].id : '';
}
const itemNames = {veg:/^vegetables?$/i,flower:/^flowers?$/i,micro:/^microgreens?$/i};
const matchItem = (items,kind) => items.find(i => itemNames[kind].test(i.name) || itemNames[kind].test(i.shortName))?.id || '';

async function lists(ctx,where,send) {
  const all = async (entity,extra='') => (await api(ctx,where,'query?query='+encodeURIComponent('select * from '+entity+' where Active = true'+extra+' maxresults 1000'),send)).QueryResponse?.[entity] || [];
  const [people,items] = await Promise.all([all('Customer'),all('Item')]);
  return {
    people:people.map(c=>({
      id:String(c.Id),name:c.DisplayName || '',email:c.PrimaryEmailAddr?.Address || '',
      emails:splitEmails(c.PrimaryEmailAddr?.Address),addresses:qbAddressesOf(c),
      term:c.SalesTermRef?.value ? String(c.SalesTermRef.value) : ''
    })),
    items:items.filter(i=>i.Type !== 'Category').map(i=>({id:String(i.Id),name:i.FullyQualifiedName || i.Name || '',shortName:i.Name || '',type:i.Type || ''}))
  };
}
function kitchenView(b,raw,people,taken) {
  const norm = raw ? normalizeCustomer(raw) : null;
  const person = norm ? people.find(p => p.id === norm.id) : null;
  const free = people.filter(p => !taken(p.id));
  const qbEmails = person ? person.emails : [];
  const qbSet = new Set(qbEmails.map(e => e.toLowerCase()));
  const emails = norm ? norm.emails.map(e => ({ email:e.email,who:e.who,on:e.on,inQb:qbSet.has(e.email.toLowerCase()) })) : [];
  if (norm) {
    for (const e of qbEmails) {
      if (!emails.some(x => x.email.toLowerCase() === e.toLowerCase())) {
        emails.push({ email:e,who:'',on:false,inQb:true });
      }
    }
  }
  const addresses = person ? person.addresses.map(a => ({ ...a })) : [];
  let pick = -1;
  if (norm?.address) {
    pick = addresses.findIndex(a => sameAddr(a.value,norm.address));
    if (pick >= 0) {
      addresses[pick] = { ...addresses[pick],value:norm.address };
    } else {
      pick = addresses.length;
      addresses.push({ value:norm.address,lines:formatAddrLines(norm.address),from:'' });
    }
  }
  const address = pick >= 0 ? norm.address : null;
  const paper = !!(norm?.paper && address);
  const ticked = emails.filter(e => e.on).map(e => e.email);
  const ready = !!(norm?.id && (ticked.length > 0 || paper));
  return {
    id:b.id,name:b.name,customer:norm?.id || '',customerName:person?.name || norm?.name || '',
    likely:likely(b.name,free),email:ticked.join(', '),emails,addresses,address,pick,paper,ready
  };
}

// The settings as the grower sees them. No key, token or company number leaves the service.
async function settings(env,kitchens,send) {
  const k = keys(env), {data} = await load(env), where = at(k,data);
  const out = {ready:!!k,mode:k?.mode || '',signedIn:false,company:'',confirmed:false,revision:data.revision || 0,kitchens:[],items:{},people:[],choices:[]};
  if (!where) return out;
  const ctx = {...env,...k};
  if (!await access(ctx,send,where)) return {...out,company:data.company || '',lapsed:true};
  const {people,items} = await lists(ctx,where,send);
  const saved = data.customers || {};
  const takenByOther = (buyer,cid) => Object.entries(saved).some(([other,c]) => other !== buyer && c?.id === cid);
  return {...out,signedIn:true,company:data.company || '',confirmed:!!data.confirmed,people,
    choices:items.map(({id:itemId,name})=>({id:itemId,name})),
    kitchens:kitchens.map(b => kitchenView(b,saved[b.id],people,cid => takenByOther(b.id,cid))),
    items:Object.fromEntries(KINDS.map(n=>[n,{item:data.items?.[n] || '',likely:matchItem(items,n)}]))};
}
function kitchensOf(book,input) {
  const seen = new Map(book.orders.map(o=>[o.buyer,{id:o.buyer,name:o.name}]));
  for (const b of Array.isArray(input.kitchens) ? input.kitchens.slice(0,90) : []) {
    if (typeof b?.id === 'string' && b.id && b.id.length <= 80 && typeof b.name === 'string') seen.set(b.id,{id:b.id,name:b.name.slice(0,120)});
  }
  return [...seen.values()];
}

const example = [['Lettuce','head','veg',275,40000],['Cucumbers','lb','veg',225,5750],['Cherry tomatoes','lb','veg',600,4000],['Basil','lb','veg',1200,1000]];

export async function setup(env,input,book,origin,now,send=fetch) {
  need(!env.QBO_MAP,'QuickBooks is set on the service itself.');
  const kitchens = kitchensOf(book,input), k = keys(env);
  if (input.action === 'qb') return settings(env,kitchens,send);
  need(k,'Add the QuickBooks keys to the order service first.');
  const snap = await load(env), {data} = snap, where = at(k,data), ctx = {...env,...k};
  if (input.action === 'qb-connect') {
    need(/^https:\/\/[a-z0-9.-]+$/.test(origin || ''),'Open this from the live planner.');
    const state = [...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
    data.pending = {state,mode:k.mode,until:now+600000,uri:origin+'/quickbooks/callback'};
    await store(env,snap);
    return {go:'https://appcenter.intuit.com/connect/oauth2?'+new URLSearchParams({client_id:k.QBO_CLIENT_ID,response_type:'code',
      scope:'com.intuit.quickbooks.accounting',redirect_uri:data.pending.uri,state})};
  }
  need(where,'Connect QuickBooks first.');
  if (input.action === 'qb-disconnect') {
    await revoke(ctx,where,send);
    snap.data = {customers:data.customers,items:data.items,mode:data.mode,was:data.realm,revision:(data.revision || 0)+1};
    await store(env,snap);
    await env.BOOK.delete(tokenFile(ctx,where));
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-company') {
    need(input.company === data.company,'Check which company is connected.');
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    const {items} = await lists(ctx,where,send);
    const chosen = {};
    const fallback = k.mode === 'sandbox' ? items.find(i => i.type === 'Service')?.id || '' : '';
    for (const n of KINDS) {
      const kept = data.items?.[n];
      const pick = (kept && items.some(i => i.id === kept) ? kept : '') || matchItem(items,n) || fallback;
      if (pick) chosen[n] = pick;
    }
    Object.assign(data,{items:chosen,confirmed:true,revision:(data.revision || 0)+1});
    await store(env,snap);
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-items') {
    need(data.confirmed,'Confirm the company first.');
    need(input.company === data.company,'Check which company is connected.');
    const rev = data.revision || 0;
    need(Number.isSafeInteger(input.revision) && input.revision === rev,'QuickBooks settings changed. Open them again.');
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    const {items} = await lists(ctx,where,send);
    const chosen = {...data.items};
    for (const n of KINDS) {
      const pick = input.items?.[n];
      if (pick === undefined) continue;
      delete chosen[n];
      if (!pick) continue;
      need(id(pick) && items.some(i=>i.id===pick),'Choose an item from QuickBooks.',400);
      chosen[n] = pick;
    }
    Object.assign(data,{items:chosen,revision:rev+1});
    await store(env,snap);
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-contact') {
    need(data.confirmed,'Confirm the company first.');
    need(input.company === data.company,'Check which company is connected.');
    const rev = data.revision || 0;
    need(Number.isSafeInteger(input.revision) && input.revision === rev,'QuickBooks settings changed. Open them again.');
    const buyer = typeof input.kitchen === 'string' && input.kitchen.length <= 80 ? input.kitchen : '';
    const known = kitchens.find(b => b.id === buyer);
    const kitchenName = (known?.name || (typeof input.name === 'string' ? input.name : '')).trim().slice(0,120);
    need(buyer && kitchenName,'Choose a kitchen.',400);
    const isNew = input.customer === 'new';
    need(isNew || id(input.customer),'Choose a customer from QuickBooks.',400);
    if (!isNew) {
      const taken = Object.entries(data.customers || {}).some(([other,c]) => other !== buyer && c?.id === input.customer);
      need(!taken,'That QuickBooks customer is already matched to another kitchen.',409);
    } else {
      need(kitchenName.length <= 100 && !kitchenName.includes(':') && !hasCtrl(kitchenName),'Check the customer name.',400);
    }
    const emails = parseEmails(input.emails);
    const ticked = emails.filter(e => e.on).map(e => e.email);
    const primaryEmail = ticked.join(', ');
    need(primaryEmail.length <= 100,'QuickBooks has room for 100 characters of email. Untick one.',400);
    need(input.paper === undefined || typeof input.paper === 'boolean','Check the paper copy setting.',400);
    const paper = input.paper === true;
    const parsedAddr = parseInputAddr(input.address);
    need(!paper || !!parsedAddr,'Choose a mailing address for a paper copy.',400);
    let finalAddr = isNew && parsedAddr ? validateNewAddr(parsedAddr) : parsedAddr;
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    let custId, custName, term = '', card = false, bank = false;
    const markerKey = 'quickbooks/create/'+where+'/'+buyer;
    if (isNew) {
      const markerObj = await env.BOOK.get(markerKey);
      const marker = markerObj ? await markerObj.json() : null;
      const replaying = !!(marker && marker.name === kitchenName && marker.revision === rev);
      if (!replaying) {
        const existing = (await api(ctx,where,'query?query='+encodeURIComponent("select * from Customer where Active IN (true, false) and DisplayName = '"+qboQuote(kitchenName)+"'"),send)).QueryResponse?.Customer || [];
        need(!existing.some(c => String(c.DisplayName || '').trim().toLowerCase() === kitchenName.toLowerCase()),
          'A customer with that name is already in QuickBooks. Choose it instead.',409);
      }
      const reqId = replaying ? marker.requestId : await stableReqId(where,rev,buyer,kitchenName);
      const createBody = {
        DisplayName:kitchenName,
        ...(primaryEmail ? {PrimaryEmailAddr:{Address:primaryEmail}} : {}),
        ...(finalAddr ? {BillAddr:finalAddr} : {})
      };
      const created = await writeCustomer(ctx,where,createBody,send,reqId);
      if (created.state === 'unsure') {
        await env.BOOK.put(markerKey,JSON.stringify({requestId:reqId,name:kitchenName,revision:rev}));
        throw new OrderError(created.reason,503);
      }
      if (created.state !== 'ok') {
        if (replaying && created.state === 'refused') await env.BOOK.delete(markerKey);
        throw new OrderError(created.reason,409);
      }
      custId = String(created.customer.Id);
      custName = String(created.customer.DisplayName || '').trim();
      need(custName.toLowerCase() === kitchenName.toLowerCase(),
        'QuickBooks returned a different customer. Open settings again and choose it.',409);
      const duplicate = Object.entries(data.customers || {}).some(([other,c]) => other !== buyer && c?.id === custId);
      need(!duplicate,'That QuickBooks customer is already matched to another kitchen.',409);
      if (replaying) await env.BOOK.delete(markerKey);
    } else {
      const fresh = await readCustomer(ctx,where,input.customer,send);
      need(fresh.Active !== false,'That customer is inactive in QuickBooks. Choose an active customer.',409);
      need(fresh.SyncToken !== undefined && fresh.SyncToken !== null,'QuickBooks did not return that customer’s version. Try again.',409);
      const prev = data.customers?.[buyer]?.id === input.customer ? normalizeCustomer(data.customers[buyer]).address : null;
      if (parsedAddr) {
        const fromQb = [cleanAddr(fresh.BillAddr),cleanAddr(fresh.ShipAddr),prev].some(a => exactAddr(a,parsedAddr));
        finalAddr = fromQb ? parsedAddr : validateNewAddr(parsedAddr);
      }
      const last = (await api(ctx,where,'query?query='+encodeURIComponent("select * from Invoice where CustomerRef = '"+input.customer+"' orderby TxnDate desc maxresults 1"),send)).QueryResponse?.Invoice?.[0];
      term = last?.SalesTermRef?.value ? String(last.SalesTermRef.value) : fresh.SalesTermRef?.value ? String(fresh.SalesTermRef.value) : '';
      card = last?.AllowOnlineCreditCardPayment === true;
      bank = last?.AllowOnlineACHPayment === true;
      const patch = {
        sparse:true,Id:String(fresh.Id),SyncToken:String(fresh.SyncToken),
        ...(primaryEmail || fresh.PrimaryEmailAddr?.Address ? {PrimaryEmailAddr:{Address:primaryEmail}} : {}),
        ...(finalAddr ? {BillAddr:finalAddr} : {})
      };
      if ('PrimaryEmailAddr' in patch || 'BillAddr' in patch) {
        const updated = await writeCustomer(ctx,where,patch,send);
        if (updated.state === 'unsure') throw new OrderError(updated.reason,503);
        if (updated.state !== 'ok') throw new OrderError(updated.reason,409);
        custName = updated.customer.DisplayName || fresh.DisplayName || '';
      } else {
        custName = fresh.DisplayName || '';
      }
      custId = String(fresh.Id);
    }
    data.customers = {
      ...(data.customers || {}),
      [buyer]:{
        id:custId,name:custName,email:primaryEmail,term,card,bank,
        emails,address:finalAddr,paper
      }
    };
    data.revision = rev + 1;
    await store(env,snap);
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-save') {
    need(input.company === data.company,'Check which company is connected.');
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    const {people,items} = await lists(ctx,where,send);
    // A kitchen left out of this save keeps its match; one saved empty loses it.
    const customers = {...data.customers}, chosen = {...data.items};
    for (const b of kitchens) {
      const pick = input.customers?.[b.id];
      if (pick === undefined) continue;
      const before = customers[b.id];
      delete customers[b.id];
      if (!pick) continue;
      const c = people.find(p=>p.id===pick);
      need(id(pick) && c,'Choose a customer from QuickBooks for '+b.name+'.',400);
      // Bill as the farm bills already: the terms and pay buttons of this customer's last invoice.
      const last = (await api(ctx,where,'query?query='+encodeURIComponent("select * from Invoice where CustomerRef = '"+pick+"' orderby TxnDate desc maxresults 1"),send)).QueryResponse?.Invoice?.[0];
      const kept = before?.id === c.id && Array.isArray(before.emails) ? {emails:before.emails,address:before.address || null,paper:!!before.paper} : {};
      customers[b.id] = {id:c.id,name:c.name,email:kept.emails ? kept.emails.filter(e=>e.on).map(e=>e.email).join(', ') : c.email,
        term:last?.SalesTermRef?.value ? String(last.SalesTermRef.value) : c.term,
        card:last?.AllowOnlineCreditCardPayment === true,bank:last?.AllowOnlineACHPayment === true,...kept};
    }
    for (const n of KINDS) {
      const pick = input.items?.[n];
      if (pick === undefined) continue;
      delete chosen[n];
      if (!pick) continue;
      need(id(pick) && items.some(i=>i.id===pick),'Choose an item from QuickBooks.',400);
      chosen[n] = pick;
    }
    Object.assign(data,{customers,items:chosen,confirmed:true,revision:(data.revision || 0)+1});
    await store(env,snap);
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-test') {
    need(k.mode === 'sandbox','A test invoice is made only in the QuickBooks sandbox.');
    const live = await connected(env);
    const buyer = Object.entries(live.QBO_MAP?.bill || {}).find(([,c])=>c.ready)?.[0] || Object.keys(live.QBO_MAP?.customers || {})[0];
    need(buyer,'Match one kitchen first.');
    const lines = example.map(([name,unit,kind,cents,final])=>({name,unit,kind,cents,final,variety:''}));
    const total = lines.reduce((n,l)=>n+Math.floor((l.cents*l.final+500)/1000),0);
    const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(now));
    const body = invoiceBody({key:'test',buyer,lines,invoice:{date}},live.QBO_MAP);
    need(body,'Choose the item for vegetables first.');
    const made = await createInvoice(live,{target:where,requestId:crypto.randomUUID(),body,total},send);
    need(made.state === 'created',made.reason || 'QuickBooks did not confirm the test invoice.');
    return {...await settings(env,kitchens,send),test:{number:made.number,total}};
  }
  throw new OrderError('Refresh the order book.');
}

// Intuit sends the browser back here. The state is used once, and only within ten minutes of the press.
export async function callback(env,{code,state,realmId},now,send=fetch) {
  const k = keys(env), snap = await load(env), {data} = snap, ask = data.pending;
  if (!k || !ask || typeof state !== 'string' || ask.state !== state || ask.mode !== k.mode || ask.until < now ||
    typeof code !== 'string' || !code || code.length > 1000 || !id(realmId)) return false;
  delete data.pending;
  await store(env,snap);
  const ctx = {...env,...k}, where = k.mode+'/'+realmId;
  if (!await exchange(ctx,where,code,ask.uri,send)) return false;
  const info = await api(ctx,where,'companyinfo/'+realmId,send);
  const next = await load(env);
  const same = next.data.mode === k.mode && (next.data.realm || next.data.was) === realmId;
  // Another company starts with nothing matched and nothing confirmed.
  next.data = {...(same ? next.data : {}),mode:k.mode,realm:realmId,company:String(info.CompanyInfo?.CompanyName || 'Unnamed company').slice(0,120),
    confirmed:same && !!next.data.realm && !!next.data.confirmed,revision:(next.data.revision || 0)+1};
  delete next.data.was;
  await store(env,next);
  return true;
}
