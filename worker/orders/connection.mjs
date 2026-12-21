// The farm's own QuickBooks sign-in: connect on Intuit's page, confirm the company, match kitchens and items.
// Nothing can be billed until the grower has confirmed the company by name. Keys stay in the Worker's secrets.
import { OrderError } from './book.mjs';
import { access, api, invoiceBody, createInvoice, exchange, revoke, tokenFile } from './quickbooks.mjs';

const file = 'quickbooks/v1';
export const KINDS = ['veg','flower','micro'];
const id = v => typeof v === 'string' && /^[1-9]\d{0,29}$/.test(v);
const need = (ok,message,status=409) => { if (!ok) throw new OrderError(message,status); };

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
  const people = Object.entries(data.customers || {});
  return {...base,LIVE_COMPANY:data.realm,QBO_MAP:{mode:k.mode,realm:data.realm,items:{},kinds:data.items || {},
    customers:Object.fromEntries(people.map(([buyer,c])=>[buyer,c.id])),bill:Object.fromEntries(people)}};
}

const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,'').split(/\s+/).filter(w=>w.length>2 && !['the','llc','inc'].includes(w));
// A likely match is offered, never saved by itself.
function likely(name,people) {
  const mine = words(name);
  const hits = people.filter(p=>{ const w = words(p.name); return mine.length && w.length && mine[0] === w[0]; });
  return hits.length === 1 ? hits[0].id : '';
}
const itemNames = {veg:/^vegetables?$/i,flower:/^flowers?$/i,micro:/^microgreens?$/i};

async function lists(ctx,where,send) {
  const all = async (entity,extra='') => (await api(ctx,where,'query?query='+encodeURIComponent('select * from '+entity+' where Active = true'+extra+' maxresults 1000'),send)).QueryResponse?.[entity] || [];
  const [people,items] = await Promise.all([all('Customer'),all('Item')]);
  return {
    people:people.map(c=>({id:String(c.Id),name:c.DisplayName || '',email:c.PrimaryEmailAddr?.Address || '',term:c.SalesTermRef?.value ? String(c.SalesTermRef.value) : ''})),
    items:items.filter(i=>i.Type !== 'Category').map(i=>({id:String(i.Id),name:i.FullyQualifiedName || i.Name || ''}))
  };
}

// The settings as the grower sees them. No key, token or company number leaves the service.
async function settings(env,kitchens,send) {
  const k = keys(env), {data} = await load(env), where = at(k,data);
  const out = {ready:!!k,mode:k?.mode || '',signedIn:false,company:'',confirmed:false,kitchens:[],items:{},people:[],choices:[]};
  if (!where) return out;
  const ctx = {...env,...k};
  if (!await access(ctx,send,where)) return {...out,company:data.company || '',lapsed:true};
  const {people,items} = await lists(ctx,where,send);
  const saved = data.customers || {};
  return {...out,signedIn:true,company:data.company || '',confirmed:!!data.confirmed,people,choices:items,
    kitchens:kitchens.map(b=>({id:b.id,name:b.name,customer:saved[b.id]?.id || '',likely:likely(b.name,people),email:people.find(p=>p.id===saved[b.id]?.id)?.email || ''})),
    items:Object.fromEntries(KINDS.map(n=>[n,{item:data.items?.[n] || '',likely:items.find(i=>itemNames[n].test(i.name))?.id || ''}]))};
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
    snap.data = {customers:data.customers,items:data.items,mode:data.mode,was:data.realm};
    await store(env,snap);
    await env.BOOK.delete(tokenFile(ctx,where));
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
      delete customers[b.id];
      if (!pick) continue;
      const c = people.find(p=>p.id===pick);
      need(id(pick) && c,'Choose a customer from QuickBooks for '+b.name+'.',400);
      // Bill as the farm bills already: the terms and pay buttons of this customer's last invoice.
      const last = (await api(ctx,where,'query?query='+encodeURIComponent("select * from Invoice where CustomerRef = '"+pick+"' orderby TxnDate desc maxresults 1"),send)).QueryResponse?.Invoice?.[0];
      customers[b.id] = {id:c.id,name:c.name,email:c.email,term:last?.SalesTermRef?.value ? String(last.SalesTermRef.value) : c.term,
        card:last?.AllowOnlineCreditCardPayment === true,bank:last?.AllowOnlineACHPayment === true};
    }
    for (const n of KINDS) {
      const pick = input.items?.[n];
      if (pick === undefined) continue;
      delete chosen[n];
      if (!pick) continue;
      need(id(pick) && items.some(i=>i.id===pick),'Choose an item from QuickBooks.',400);
      chosen[n] = pick;
    }
    Object.assign(data,{customers,items:chosen,confirmed:true});
    await store(env,snap);
    return settings(env,kitchens,send);
  }
  if (input.action === 'qb-test') {
    need(k.mode === 'sandbox','A test invoice is made only in the QuickBooks sandbox.');
    const live = await connected(env), buyer = Object.keys(live.QBO_MAP?.customers || {})[0];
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
  next.data = {...(same ? next.data : {}),mode:k.mode,realm:realmId,company:String(info.CompanyInfo?.CompanyName || 'Unnamed company').slice(0,120),confirmed:same && !!next.data.realm && !!next.data.confirmed};
  delete next.data.was;
  await store(env,next);
  return true;
}
