// The farm's own QuickBooks sign-in: connect on Intuit's page, confirm the company, match kitchens and items.
// Nothing can be billed until the grower has confirmed the company by name. Keys stay in the Worker's secrets.
import { OrderError } from './book.mjs';
import { access, api, invoiceBody, createInvoice, exchange, revoke, tokenFile, readCustomer, writeCustomer } from './quickbooks.mjs';
import { splitEmails, booksLines, invoiceAddr, customerAddr, loadContacts, keepContacts, contactOf, noteBooks, sameAddr } from './billing.mjs';

const file = 'quickbooks/v1';
export const KINDS = ['veg','flower','micro'];
const ADDR_FIELDS = ['Line1','Line2','Line3','Line4','Line5','City','CountrySubDivisionCode','PostalCode','Country'];
const id = v => typeof v === 'string' && /^[1-9]\d{0,29}$/.test(v);
export function need(ok,message,status=409) {
  if (!ok) throw new OrderError(message,status);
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
function qbAddressesOf(c) {
  const out = [];
  for (const [field,label] of [['BillAddr','Billing address in QuickBooks'],['ShipAddr','Shipping address in QuickBooks']]) {
    const value = cleanAddr(c[field]);
    const lines = booksLines(value);
    if (!lines.length || out.some(x => x.lines.join() === lines.join())) continue;
    out.push({ value,lines,from:label });
  }
  return out;
}

// The production pair wins, so a trial ends by adding the real keys and signing in again.
export function keys(env) {
  if (env.QBO_CLIENT_ID && env.QBO_CLIENT_SECRET) return {mode:'production',QBO_CLIENT_ID:env.QBO_CLIENT_ID,QBO_CLIENT_SECRET:env.QBO_CLIENT_SECRET};
  if (env.QBO_SANDBOX_ID && env.QBO_SANDBOX_SECRET) return {mode:'sandbox',QBO_CLIENT_ID:env.QBO_SANDBOX_ID,QBO_CLIENT_SECRET:env.QBO_SANDBOX_SECRET};
  return null;
}
export async function load(env) {
  const obj = await env.BOOK.get(file);
  return {etag:obj?.etag,data:obj ? await obj.json() : {}};
}
export async function store(env,{etag,data}) {
  const ok = await env.BOOK.put(file,JSON.stringify(data),{onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})});
  need(ok,'QuickBooks settings changed. Open them again.');
}
export const at = (k,data) => k && data.realm && data.mode === k.mode ? k.mode+'/'+data.realm : '';

// What the rest of the service reads. A map set on the Worker itself is used as it stands.
export async function connected(env) {
  const contacts = (await loadContacts(env)).data;
  if (env.QBO_MAP) return {...env,contacts};
  const k = keys(env);
  if (!k) return {...env,contacts};
  const {data} = await load(env), where = at(k,data);
  const base = {...env,...k,QBO_REFRESH_TOKEN:undefined,contacts};
  if (!where || !data.confirmed) return base;
  // On Intuit's practice company every kitchen is billed as one of its made-up customers, with no real email or address.
  const real = k.mode === 'production', matched = Object.entries(data.customers || {}), bill = {};
  for (const [buyer,{term,card,bank}] of matched) {
    const c = contactOf(contacts,buyer);
    bill[buyer] = {term,card,bank,...(real && c?.checked ? {emails:c.emails,address:invoiceAddr(c)} : {})};
  }
  return {...base,LIVE_COMPANY:data.realm,where,made:data.made || {},QBO_MAP:{mode:k.mode,realm:data.realm,
    items:Object.fromEntries(Object.entries(data.made || {}).map(([sku,m])=>[sku,m.id])),kinds:data.items || {},
    customers:Object.fromEntries(matched.map(([buyer,c])=>[buyer,c.id])),bill,...(real ? {} : {standin:data.standin})}};
}

const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,'').split(/\s+/).filter(w=>w.length>2 && !['the','llc','inc'].includes(w));
// A likely match is offered, never saved by itself.
function likely(names,people) {
  for (const name of names) {
    const mine = words(name), hits = mine.length ? people.filter(p=>words(p.name)[0] === mine[0]) : [];
    if (hits.length === 1) return hits[0].id;
  }
  return '';
}
// Certain only when one customer has the kitchen's or the business's whole name. Anything less is asked once.
const whole = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,'').split(/\s+/).filter(w=>w && !['the','llc','inc'].includes(w)).join(' ');
function certain(names,people) {
  const mine = new Set(names.map(whole).filter(Boolean));
  const hits = people.filter(p=>mine.has(whole(p.name)));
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
// One kitchen in the shape the QuickBooks page reads.
function kitchenView(b,match,c,people,free) {
  const person = people.find(p=>p.id===match?.id), theirs = person?.emails || [];
  const addresses = c?.address ? [{value:customerAddr(c),lines:booksLines(customerAddr(c)),from:''}] : [];
  return {id:b.id,name:b.name,customer:match?.id || '',customerName:person?.name || match?.name || '',
    likely:likely([b.name,c?.business],free),email:(c?.emails || []).join(', '),
    emails:(c?.emails || []).map(email=>({email,who:'',on:true,inQb:theirs.includes(email)})),
    addresses,address:addresses[0]?.value || null,pick:addresses.length-1,paper:false,ready:!!c?.checked};
}

// The settings as the grower sees them. No key, token or company number leaves the service.
async function settings(env,kitchens,send) {
  const k = keys(env), {data} = await load(env), where = at(k,data);
  const out = {ready:!!k,mode:k?.mode || '',signedIn:false,company:'',confirmed:false,revision:data.revision || 0,kitchens:[],items:{},people:[],choices:[]};
  if (!where) return out;
  const ctx = {...env,...k};
  if (!await access(ctx,send,where)) return {...out,company:data.company || '',lapsed:true};
  const {people,items} = await lists(ctx,where,send);
  const saved = data.customers || {}, contacts = (await loadContacts(env)).data;
  return {...out,signedIn:true,company:data.company || '',confirmed:!!data.confirmed,people,
    choices:items.map(({id:itemId,name})=>({id:itemId,name})),
    kitchens:kitchens.map(b => kitchenView(b,saved[b.id],contactOf(contacts,b.id),people,freeFor(b.id,saved,people))),
    items:Object.fromEntries(KINDS.map(n=>[n,{item:data.items?.[n] || '',likely:matchItem(items,n)}]))};
}
export function kitchensOf(book,input) {
  const seen = new Map(book.orders.map(o=>[o.buyer,{id:o.buyer,name:o.name}]));
  for (const b of Array.isArray(input.kitchens) ? input.kitchens.slice(0,90) : []) {
    if (typeof b?.id === 'string' && b.id && b.id.length <= 80 && typeof b.name === 'string') seen.set(b.id,{id:b.id,name:b.name.slice(0,120)});
  }
  return [...seen.values()];
}

// Every kitchen's invoice on the practice company goes to the first of Intuit's made-up customers.
const standIn = people => people[0]?.id || '';
// A practice company confirmed before there was one gets it at the first press that needs it.
export async function findStandin(env,send) {
  const k = keys(env);
  if (env.QBO_MAP || k?.mode !== 'sandbox') return;
  const snap = await load(env), {data} = snap, where = at(k,data), ctx = {...env,...k};
  if (!where || !data.confirmed || data.standin || !await access(ctx,send,where)) return;
  data.standin = standIn((await lists(ctx,where,send)).people);
  await store(env,snap);
}

const freeFor = (buyer,saved,people) => people.filter(p=>!Object.entries(saved).some(([other,c])=>other !== buyer && c?.id === p.id));

// On the real books, once the company is confirmed: match each kitchen, and give QuickBooks a checked email or address where it
// has none. Where it holds something else, both are kept side by side and QuickBooks is changed only on the grower's press (replace).
export async function matchBooks(env,kitchens,send,{customer='',replace=false}={}) {
  const k = keys(env);
  if (env.QBO_MAP || k?.mode !== 'production') return;
  const snap = await load(env), {data} = snap, where = at(k,data), ctx = {...env,...k};
  if (!where || !data.confirmed) return;
  const read = (await loadContacts(env)).data, found = {}, todo = [];
  const note = (b,books) => {
    if (contactOf(read,b.id)?.checked) found[b.id] = {where,...books};
  };
  try {
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    const {people} = await lists(ctx,where,send), customers = {...data.customers};
    for (const b of kitchens) {
      const c = contactOf(read,b.id), names = [b.name,c?.business], free = freeFor(b.id,customers,people);
      const pick = customer || (free.some(p=>p.id===customers[b.id]?.id) ? customers[b.id].id : '') || certain(names,free);
      const person = free.find(p=>p.id===pick);
      if (!person) {
        if (!customer) delete customers[b.id];
        const hint = free.find(p=>p.id===likely(names,free));
        note(b,{state:'ask',likely:hint ? {id:hint.id,name:hint.name} : null});
        continue;
      }
      if (customers[b.id]?.id !== pick) {
        // Bill as the farm bills already: the terms and pay buttons of this customer's last invoice.
        const last = (await api(ctx,where,'query?query='+encodeURIComponent("select * from Invoice where CustomerRef = '"+pick+"' orderby TxnDate desc maxresults 1"),send)).QueryResponse?.Invoice?.[0];
        customers[b.id] = {id:pick,name:person.name,term:last?.SalesTermRef?.value ? String(last.SalesTermRef.value) : person.term,
          card:last?.AllowOnlineCreditCardPayment === true,bank:last?.AllowOnlineACHPayment === true};
      }
      if (c?.checked) todo.push([b,c,pick]);
    }
    if (JSON.stringify(customers) !== JSON.stringify(data.customers || {})) {
      Object.assign(data,{customers,revision:(data.revision || 0)+1});
      await store(env,snap);
    }
    for (const [b,c,pick] of todo) {
      const now = await readCustomer(ctx,where,pick,send), name = now.DisplayName || '';
      const emails = splitEmails(now.PrimaryEmailAddr?.Address), address = cleanAddr(now.BillAddr), lines = booksLines(address);
      const mailSame = emails.length === c.emails.length && emails.every(e=>c.emails.includes(e));
      const addrSame = sameAddr(c,address,[b.name,name,now.CompanyName || '']);
      const patch = {
        ...(!mailSame && (replace || !emails.length) ? {PrimaryEmailAddr:{Address:c.emails.join(', ')}} : {}),
        ...(!addrSame && (replace || !lines.length) ? {BillAddr:customerAddr(c)} : {})
      };
      if (Object.keys(patch).length) {
        need(now.SyncToken !== undefined && now.SyncToken !== null,'QuickBooks did not return that customer’s version. Try again.');
        const done = await writeCustomer(ctx,where,{sparse:true,Id:pick,SyncToken:String(now.SyncToken),...patch},send);
        if (done.state !== 'ok') {
          note(b,{state:'later',name,reason:done.reason});
          continue;
        }
      }
      const other = {...(mailSame || patch.PrimaryEmailAddr ? {} : {emails}),...(addrSame || patch.BillAddr ? {} : {address:lines})};
      note(b,{state:Object.keys(other).length ? 'differs' : 'kept',name,...other});
    }
  } catch (err) {
    // The grower's details are saved either way. What QuickBooks did not answer is said beside them, and tried again on the next press.
    const reason = err instanceof OrderError ? err.message : 'QuickBooks did not answer. Try again in a minute.';
    for (const b of kitchens) if (!found[b.id]) note(b,{state:'later',reason});
  }
  await noteBooks(env,found,read);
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
    snap.data = {customers:data.customers,items:data.items,made:data.made,trying:data.trying,mode:data.mode,was:data.realm,revision:(data.revision || 0)+1};
    await store(env,snap);
    await env.BOOK.delete(tokenFile(ctx,where));
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-company') {
    need(input.company === data.company,'Check which company is connected.');
    need(await access(ctx,send,where),'Sign in to QuickBooks again.');
    const {people,items} = await lists(ctx,where,send);
    const chosen = {};
    const fallback = k.mode === 'sandbox' ? items.find(i => i.type === 'Service')?.id || '' : '';
    for (const n of KINDS) {
      const kept = data.items?.[n];
      const pick = (kept && items.some(i => i.id === kept) ? kept : '') || matchItem(items,n) || fallback;
      if (pick) chosen[n] = pick;
    }
    Object.assign(data,{items:chosen,confirmed:true,revision:(data.revision || 0)+1});
    if (k.mode === 'sandbox') data.standin = standIn(people);
    await store(env,snap);
    await matchBooks(env,kitchens,send);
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
  // The page before this one. A planner that has not reloaded still asks for it.
  need(input.action !== 'qb-contact','This page was replaced. Refresh the planner, then check emails and addresses in Orders.');
  if (input.action === 'qb-test') {
    need(k.mode === 'sandbox','A test invoice is made only in the QuickBooks sandbox.');
    need(data.confirmed,'Confirm the company first.');
    await findStandin(env,send);
    const live = await connected(env);
    need(live.QBO_MAP.standin,'The practice company has no customer to bill.');
    const lines = example.map(([name,unit,kind,cents,final])=>({name,unit,kind,cents,final,variety:''}));
    const total = lines.reduce((n,l)=>n+Math.floor((l.cents*l.final+500)/1000),0);
    const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(now));
    const body = invoiceBody({key:'test',buyer:'',lines,invoice:{date}},live.QBO_MAP);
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
  await keepContacts(env);
  const next = await load(env);
  const same = next.data.mode === k.mode && (next.data.realm || next.data.was) === realmId;
  // Another company starts with nothing matched and nothing confirmed.
  next.data = {...(same ? next.data : {}),mode:k.mode,realm:realmId,company:String(info.CompanyInfo?.CompanyName || 'Unnamed company').slice(0,120),
    confirmed:same && !!next.data.realm && !!next.data.confirmed,revision:(next.data.revision || 0)+1};
  delete next.data.was;
  await store(env,next);
  return true;
}
