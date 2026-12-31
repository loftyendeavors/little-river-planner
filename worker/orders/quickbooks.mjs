// Only the private Orders Worker knows the company, mappings or OAuth keys.
// Freeze both the destination and the exact body before any invoice POST.
import { lineCents, OrderError } from './book.mjs';

export function target(env) {
  const c = env.QBO_MAP;
  if (!c || !/^[1-9]\d{0,29}$/.test(c.realm) || typeof c.realm !== 'string') return '';
  if (c.mode !== 'sandbox' && !(c.mode === 'production' && env.LIVE_COMPANY === c.realm)) return '';
  return c.mode + '/' + c.realm;
}
function reference(table, key) {
  const id = table && Object.hasOwn(table,key) && table[key];
  if (typeof id !== 'string' || !/^[1-9]\d{0,29}$/.test(id)) return null;
  return { value:id };
}
export function invoiceBody(o, map) {
  const CustomerRef = reference(map.customers,o.buyer) || reference(map,'standin');
  if (!CustomerRef) return null;
  const Line = [];
  for (const l of o.lines) {
    if (!l.final) continue;
    // One item for the crop itself where the farm has one, else the general item it bills that kind under.
    const own = reference(map.items,l.sku), ItemRef = own || reference(map.kinds,l.kind);
    if (!ItemRef) return null;
    // The crop's own item already says the crop and the unit, so only the variety is left to say.
    const Description = own ? l.variety : [l.name,l.variety,l.unit].filter(Boolean).join(' · ');
    Line.push({ DetailType:'SalesItemLineDetail', Amount:lineCents(l,l.final)/100, ...(Description ? {Description} : {}),
      SalesItemLineDetail:{ ItemRef, Qty:l.final/1000, UnitPrice:l.cents/100 } });
  }
  const bill = map.bill && Object.hasOwn(map.bill,o.buyer) ? map.bill[o.buyer] : {};
  return { CustomerRef, TxnDate:o.invoice.date, PrivateNote:'Farm order ' + o.key, Line,
    ...(bill.term ? {SalesTermRef:{value:bill.term}} : {}), ...(bill.emails?.length ? {BillEmail:{Address:bill.emails.join(', ')}} : {}),
    ...(bill.address ? {BillAddr:{...bill.address}} : {}),
    ...(bill.card ? {AllowOnlineCreditCardPayment:true} : {}), ...(bill.bank ? {AllowOnlineACHPayment:true} : {}) };
}
const refreshURL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';
const options = () => ({ method:'POST', redirect:'manual', signal:AbortSignal.timeout(12000) });

export const tokenFile = (env,where) => 'oauth/' + where + '/' + env.QBO_CLIENT_ID;
const basic = env => 'Basic ' + btoa(env.QBO_CLIENT_ID + ':' + env.QBO_CLIENT_SECRET);
const form = (env,fields) => ({ ...options(),
  headers:{ Accept:'application/json', 'Content-Type':'application/x-www-form-urlencoded', Authorization:basic(env) },
  body:new URLSearchParams(fields) });
async function keep(env,where,data,only) {
  if (!data.access_token || !data.refresh_token || !(data.expires_in > 0)) return null;
  const put = await env.BOOK.put(tokenFile(env,where), JSON.stringify({ refresh:data.refresh_token, access:data.access_token,
    expires:Date.now()+1000*data.expires_in }), only);
  return put ? data.access_token : null;
}
export async function access(env, send, where = target(env)) {
  const name = tokenFile(env,where);
  const old = await env.BOOK.get(name);
  const saved = old && await old.json();
  if (saved?.expires > Date.now()+90000) return saved.access;
  const refresh = saved?.refresh || env.QBO_REFRESH_TOKEN;
  if (!refresh || !env.QBO_CLIENT_ID || !env.QBO_CLIENT_SECRET) return null;
  const res = await send(refreshURL, form(env,{ grant_type:'refresh_token',refresh_token:refresh }));
  const token = res.ok && await keep(env,where,await res.json(),{
    onlyIf:old ? {etagMatches:old.etag} : new Headers({'if-none-match':'*'})
  });
  if (token) return token;
  // Another request renewed it a moment earlier, and QuickBooks may refuse the second: use what the first saved, once it has saved it.
  for (const wait of [0,1000]) {
    if (wait) await new Promise(done => setTimeout(done,wait));
    const won = await env.BOOK.get(name), now = won && await won.json();
    if (now?.expires > Date.now()+90000) return now.access;
  }
  return null;
}
export async function exchange(env, where, code, uri, send) {
  const res = await send(refreshURL, form(env,{ grant_type:'authorization_code',code,redirect_uri:uri }));
  return res.ok ? keep(env,where,await res.json()) : null;
}
export async function revoke(env, where, send) {
  const saved = await env.BOOK.get(tokenFile(env,where));
  if (!saved) return;
  const { refresh } = await saved.json();
  try {
    await send('https://developer.api.intuit.com/v2/oauth2/tokens/revoke',{ ...options(),
      headers:{ Accept:'application/json','Content-Type':'application/json',Authorization:basic(env) },body:JSON.stringify({token:refresh}) });
  } catch { /* the saved copy is deleted either way */ }
}
const books = where => 'https://' + (where.startsWith('sandbox/') ? 'sandbox-' : '') + 'quickbooks.api.intuit.com/v3/company/' + where.split('/')[1] + '/';
// A read. Every write below has its own rules for an unsure answer.
export async function api(env, where, path, send, accept = 'application/json') {
  const token = await access(env,send,where);
  const res = token && await send(books(where)+path,{ redirect:'manual',signal:AbortSignal.timeout(12000),headers:{ Accept:accept,Authorization:'Bearer '+token } });
  if (!res?.ok) throw new OrderError(res && res.status !== 401 ? 'QuickBooks did not answer. Try again in a minute.' : 'Sign in to QuickBooks again.',409);
  return accept === 'application/json' ? res.json() : res;
}
export async function readCustomer(env, where, customerId, send = fetch) {
  const token = await access(env,send,where);
  if (!token) throw new OrderError('Sign in to QuickBooks again.',409);
  let res;
  try {
    res = await send(books(where)+'customer/'+customerId,{ redirect:'manual',signal:AbortSignal.timeout(12000),
      headers:{ Accept:'application/json',Authorization:'Bearer '+token } });
  } catch { res = null; }
  if (res?.status === 401) throw new OrderError('Sign in to QuickBooks again.',409);
  if (res && res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
    throw new OrderError('That customer is no longer in QuickBooks. Choose another.',409);
  }
  if (!res?.ok) throw new OrderError('QuickBooks did not answer. Try again in a minute.',409);
  const body = await res.json().catch(()=>null);
  if (!body?.Customer?.Id || String(body.Customer.Id) !== customerId) {
    throw new OrderError('QuickBooks did not return that customer. Try again in a minute.',409);
  }
  return body.Customer;
}
export async function writeCustomer(env, where, body, send = fetch, requestId = '') {
  const token = await access(env,send,where);
  if (!token) return { state:'auth',reason:'Sign in to QuickBooks again.' };
  const url = books(where)+'customer'+(requestId ? '?requestid='+encodeURIComponent(requestId) : '');
  let res;
  try {
    res = await send(url,{ ...options(),
      headers:{ Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token },
      body:JSON.stringify(body) });
  } catch { res = null; }
  if (res?.status === 401) return { state:'auth',reason:'Sign in to QuickBooks again.' };
  if (!res || res.status === 408 || res.status === 429 || res.status >= 500) {
    return { state:'unsure',reason:'QuickBooks did not confirm saving this customer. Press Save again.' };
  }
  if (!res.ok) {
    return { state:'refused',reason:requestId ? 'QuickBooks did not add this customer. Check whether the name is already used there.' :
      'QuickBooks refused the customer update. Check the email and address.' };
  }
  const reply = await res.json().catch(()=>null);
  const customer = reply?.Customer;
  if (!customer?.Id || (body.Id && String(customer.Id) !== body.Id)) {
    return { state:'unsure',reason:'QuickBooks did not confirm saving this customer. Press Save again.' };
  }
  return { state:'ok',customer };
}
// Make an item, or save one read a moment ago with its name put back. An unsure answer is never read as made: the next press looks for the item first.
export async function writeItem(env, where, body, send = fetch, requestId = '') {
  const token = await access(env,send,where);
  if (!token) return { state:'auth',reason:'Sign in to QuickBooks again.' };
  let res;
  try {
    res = await send(books(where)+'item'+(requestId ? '?requestid='+encodeURIComponent(requestId) : ''),{ ...options(),
      headers:{ Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token },body:JSON.stringify(body) });
  } catch { res = null; }
  if (res?.status === 401) return { state:'auth',reason:'Sign in to QuickBooks again.' };
  if (!res || res.status === 408 || res.status === 429 || res.status >= 500) return { state:'unsure',reason:'QuickBooks stopped answering.' };
  const reply = await res.json().catch(()=>null);
  if (!res.ok) {
    const taken = reply?.Fault?.Error?.some(e=>String(e.code) === '6240');
    return { state:'refused',taken,reason:taken ? 'QuickBooks already uses this name.' : 'QuickBooks refused this item.' };
  }
  const item = reply?.Item;
  if (!item?.Id || (body.Id && String(item.Id) !== String(body.Id))) return { state:'unsure',reason:'QuickBooks stopped answering.' };
  return { state:'ok',item };
}
const mine = (env,job) => !!job?.id && !!job.target && target(env) === job.target;
export async function invoicePdf(env, job, send = fetch) {
  if (!mine(env,job)) throw new OrderError('This order has no invoice in the connected company.',409);
  const bytes = new Uint8Array(await (await api(env,job.target,'invoice/'+job.id+'/pdf',send,'application/pdf')).arrayBuffer());
  if (bytes.length < 5 || bytes.length > 6000000 || String.fromCharCode(...bytes.subarray(0,4)) !== '%PDF') throw new OrderError('QuickBooks did not return a PDF. Open the invoice there.',409);
  let text = '';
  for (let i=0;i<bytes.length;i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
// What is still owed on the farm's own invoices, in cents, for each that is paid in full or in part. Read only, and never kept: a
// payment is QuickBooks' own record and can be taken back there. A voided invoice reads 0 owed of 0, which is not paid.
export async function invoicesPaid(env, orders, send = fetch) {
  const made = orders.filter(o => o.invoice?.state === 'created' && mine(env,o.invoice) && /^[1-9]\d{0,29}$/.test(o.invoice.id)).slice(0,300);
  const paid = {};
  for (let i = 0; i < made.length; i += 100) {
    const some = made.slice(i,i+100);
    const query = 'select * from Invoice where Id in ('+some.map(o => "'"+o.invoice.id+"'").join(', ')+') maxresults 1000';
    const found = (await api(env,target(env),'query?query='+encodeURIComponent(query),send)).QueryResponse?.Invoice || [];
    for (const o of some) {
      const inv = found.find(x => String(x.Id) === o.invoice.id);
      const total = Math.round(inv?.TotalAmt*100), left = Math.round(inv?.Balance*100);
      if (total > 0 && left >= 0 && left < total) paid[o.key] = { left };
    }
  }
  return paid;
}
// One place for how QuickBooks receives several email addresses on Send; adjust here after the practice-company test.
function sendInvoiceMail(where, id, recipients, token, send) {
  return send(books(where)+'invoice/'+id+'/send?sendTo='+encodeURIComponent(recipients.join(',')),{ ...options(),
    headers:{ Accept:'application/json','Content-Type':'application/octet-stream',Authorization:'Bearer '+token } });
}
// QuickBooks mails its own invoice with the farm's own message. One press, one attempt: an unsure answer is never repeated here.
export async function mailInvoice(env, job, to, send = fetch) {
  const token = await access(env,send,job.target);
  if (!token) return { state:'failed',reason:'Sign in to QuickBooks again.' };
  const list = Array.isArray(to) ? to : [to];
  if (!list.length) return { state:'failed',reason:'Add an email address for this kitchen first.' };
  let res;
  try {
    res = await sendInvoiceMail(job.target,job.id,list,token,send);
  } catch { res = null; }
  if (res?.ok) return { state:'sent',reason:'' };
  return res && res.status < 500 && res.status !== 408 ? { state:'failed',reason:'QuickBooks did not send it. Check the address there.' } :
    { state:'check',reason:'Check in QuickBooks whether it was sent before sending again.' };
}

export async function createInvoice(env, job, send = fetch) {
  const hold = reason => ({ state:'check',reason });
  if (!job.target || target(env) !== job.target || !job.body) return hold('Check the QuickBooks company and mappings.');
  const token = await access(env,send);
  if (!token) return hold('Check the QuickBooks connection.');
  const url = books(job.target) + 'invoice?requestid=' + job.requestId;
  const res = await send(url,{ ...options(), headers:{ Accept:'application/json','Content-Type':'application/json',
    Authorization:'Bearer ' + token }, body:JSON.stringify(job.body) });
  if (res.status === 429 || res.status >= 500 || res.status === 408) throw new Error('Retry later');
  if (!res.ok) return hold('QuickBooks needs attention. Check the connection and item references.');
  const inv = (await res.json()).Invoice;
  if (!inv?.Id) throw new Error('Unconfirmed');
  const receipt = { id:String(inv.Id), number:String(inv.DocNumber || inv.Id) };
  if ((inv.CurrencyRef && inv.CurrencyRef.value !== 'USD') || String(inv.CustomerRef?.value) !== job.body.CustomerRef.value || Math.round(inv.TotalAmt*100) !== job.total) {
    return { ...receipt,...hold('Invoice exists. Review the customer, taxes and total in QuickBooks.') };
  }
  return { ...receipt,state:'created',reason:'' };
}
