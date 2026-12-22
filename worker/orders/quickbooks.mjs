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
  const CustomerRef = reference(map.customers,o.buyer);
  if (!CustomerRef) return null;
  const Line = [];
  for (const l of o.lines) {
    if (!l.final) continue;
    // One item for the crop itself where the farm has one, else the general item it bills that kind under.
    const ItemRef = reference(map.items,l.sku) || reference(map.kinds,l.kind);
    if (!ItemRef) return null;
    Line.push({ DetailType:'SalesItemLineDetail', Amount:lineCents(l,l.final)/100,
      Description:[l.name,l.variety,l.unit].filter(Boolean).join(' · '),
      SalesItemLineDetail:{ ItemRef, Qty:l.final/1000, UnitPrice:l.cents/100 } });
  }
  const bill = map.bill && Object.hasOwn(map.bill,o.buyer) ? map.bill[o.buyer] : {};
  return { CustomerRef, TxnDate:o.invoice.date, PrivateNote:'Farm order ' + o.key, Line,
    ...(bill.term ? {SalesTermRef:{value:bill.term}} : {}), ...(bill.email ? {BillEmail:{Address:bill.email}} : {}),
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
  if (!res.ok) return null;
  const token = await keep(env,where,await res.json(),{
    onlyIf:old ? {etagMatches:old.etag} : new Headers({'if-none-match':'*'})
  });
  if (token) return token;
  // Another press renewed it a moment earlier: use what it saved.
  const won = await env.BOOK.get(name), now = won && await won.json();
  return now?.expires > Date.now()+90000 ? now.access : null;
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
const mine = (env,job) => !!job?.id && !!job.target && target(env) === job.target;
export async function invoicePdf(env, job, send = fetch) {
  if (!mine(env,job)) throw new OrderError('This order has no invoice in the connected company.',409);
  const bytes = new Uint8Array(await (await api(env,job.target,'invoice/'+job.id+'/pdf',send,'application/pdf')).arrayBuffer());
  if (bytes.length < 5 || bytes.length > 6000000 || String.fromCharCode(...bytes.subarray(0,4)) !== '%PDF') throw new OrderError('QuickBooks did not return a PDF. Open the invoice there.',409);
  let text = '';
  for (let i=0;i<bytes.length;i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
// QuickBooks mails its own invoice with the farm's own message. One press, one attempt: an unsure answer is never repeated here.
export async function mailInvoice(env, job, to, send = fetch) {
  const token = await access(env,send,job.target);
  if (!token) return { state:'failed',reason:'Sign in to QuickBooks again.' };
  let res;
  try {
    res = await send(books(job.target)+'invoice/'+job.id+'/send?sendTo='+encodeURIComponent(to),{ ...options(),
      headers:{ Accept:'application/json','Content-Type':'application/octet-stream',Authorization:'Bearer '+token } });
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
