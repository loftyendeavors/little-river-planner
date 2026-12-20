// Only the private Orders Worker knows the company, mappings or OAuth keys.
// Freeze both the destination and the exact body before any invoice POST.
import { lineCents } from './book.mjs';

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
    const ItemRef = reference(map.items,l.sku);
    if (!ItemRef) return null;
    Line.push({ DetailType:'SalesItemLineDetail', Amount:lineCents(l,l.final)/100,
      Description:[l.name,l.variety,l.unit].filter(Boolean).join(' · '),
      SalesItemLineDetail:{ ItemRef, Qty:l.final/1000, UnitPrice:l.cents/100 } });
  }
  return { CustomerRef, TxnDate:o.invoice.date, PrivateNote:'Farm order ' + o.key, Line };
}
const refreshURL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';
const options = () => ({ method:'POST', redirect:'manual', signal:AbortSignal.timeout(12000) });

async function access(env, send) {
  const name = 'oauth/' + target(env) + '/' + env.QBO_CLIENT_ID;
  const old = await env.BOOK.get(name);
  const saved = old && await old.json();
  if (saved?.expires > Date.now()+90000) return saved.access;
  const refresh = saved?.refresh || env.QBO_REFRESH_TOKEN;
  if (!refresh || !env.QBO_CLIENT_ID || !env.QBO_CLIENT_SECRET) return null;
  const res = await send(refreshURL, { ...options(),
    headers:{ Accept:'application/json', 'Content-Type':'application/x-www-form-urlencoded',
      Authorization:'Basic ' + btoa(env.QBO_CLIENT_ID + ':' + env.QBO_CLIENT_SECRET) },
    body:new URLSearchParams({ grant_type:'refresh_token',refresh_token:refresh }) });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data.access_token || !data.refresh_token || !(data.expires_in > 0)) return null;
  const changed = await env.BOOK.put(name, JSON.stringify({ refresh:data.refresh_token, access:data.access_token,
    expires:Date.now()+1000*data.expires_in }), {
    onlyIf:old ? {etagMatches:old.etag} : new Headers({'if-none-match':'*'})
  });
  return changed ? data.access_token : null;
}

export async function createInvoice(env, job, send = fetch) {
  const hold = reason => ({ state:'check',reason });
  if (!job.target || target(env) !== job.target || !job.body) return hold('Check the QuickBooks company and mappings.');
  const token = await access(env,send);
  if (!token) return hold('Check the QuickBooks connection.');
  const host = job.target.startsWith('sandbox/') ? 'sandbox-quickbooks.api.intuit.com' : 'quickbooks.api.intuit.com';
  const url = 'https://' + host + '/v3/company/' + env.QBO_MAP.realm + '/invoice?requestid=' + job.requestId;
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
