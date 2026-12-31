// Private service binding only. Never publish a route or a workers.dev endpoint.
import { newBook, kitchen, offers, monday, submit, decide, reserveWeek, workSummary, farmView, saveDelivery, OrderError } from './book.mjs';
import { invoiceBody, createInvoice, target, invoicePdf, invoicesPaid, mailInvoice } from './quickbooks.mjs';
import { connected, setup, callback, kitchensOf, matchBooks, findStandin } from './connection.mjs';
import { itemNames, freshItems } from './items.mjs';
import { saveContact, contactOf, contactView, kitchenBills, answerKitchen, wantsWaiting } from './billing.mjs';

import { queueNotice, queueDecision, noticeStatus, flushNotices, mailRelay } from './notifications.mjs';
const key = 'orders/v1';
const trial = env => !target(env).startsWith('production/');
export const sendPending = env => flushNotices(env,()=>read(env),s=>write(env,s,false));
const day = now => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(now));
async function read(env) {
  const obj = await env.BOOK.get(key);
  return { etag:obj?.etag, book:obj ? await obj.json() : newBook() };
}
async function save(env, snapshot, change=true) {
  const { etag,book } = snapshot;
  if (change) book.revision++;
  const saved = await env.BOOK.put(key,JSON.stringify(book),{
    onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})
  });
  return !!saved;
}
async function write(env, snapshot, change=true) {
  if (!await save(env,snapshot,change)) throw new OrderError('Orders changed. Refresh and try again.',409);
}
// Local 24-hour limit, including retries after an outage. Older attempts with
// no recorded start are ambiguous and must be reconciled manually.
function expired(job,now) {
  return job.attempts > 0 && (!Number.isFinite(job.started) || now-job.started >= 86400000);
}
// A single durable lease also serializes OAuth rotation. A lost reply can
// only retry the same invoice, same request ID and same company.
export async function drain(env, send, now = Date.now()) {
  env = await connected(env);
  let claimed, lease;
  for (let n = 0; n < 4; n++) {
    const snapshot = await read(env);
    const list = snapshot.book.orders.map(o => o.invoice).filter(Boolean);
    if (list.some(j => j.state === 'posting' && j.until > now)) return;
    const job = list.reverse().find(j => (j.state === 'queued' || j.state === 'posting') && j.until <= now);
    if (!job) return;
    if (expired(job,now)) {
      job.state = 'check';
      job.reason = 'Check the original invoice in QuickBooks. The retry window has closed.';
      queueNotice(snapshot.book,snapshot.book.orders.find(o=>o.invoice===job),'check',trial(env));
      if (await save(env,snapshot,false)) return;
      continue;
    }
    job.started ??= now;
    job.state = 'posting';
    job.until = now+120000;
    job.attempts++;
    lease = job.lease = crypto.randomUUID();
    if (await save(env,snapshot,false)) {
      claimed = job;
      break;
    }
  }
  if (!claimed) return;
  let outcome;
  try {
    outcome = await createInvoice(env,claimed,send);
  } catch {
    outcome = claimed.attempts < 6
      ? { state:'queued', reason:'Awaiting confirmation. Retrying automatically.', until:now+60000*2**claimed.attempts }
      : { state:'check', reason:'Check QuickBooks before retrying this invoice.' };
  }
  for (let n=0;n<4;n++) {
    const current = await read(env);
    const item = current.book.orders.find(o => o.invoice?.lease === lease)?.invoice;
    if (!item || item.state !== 'posting') return;
    Object.assign(item,outcome);
    delete item.lease;
    queueNotice(current.book,current.book.orders.find(o=>o.invoice===item),outcome.state,trial(env));
    if (await save(env,current,false)) return;
  }
}
function prepare(env,o) {
  const job = o.invoice;
  if (!job.target || job.target !== target(env)) {
    job.state = 'check';
    job.reason = 'QuickBooks was not connected to this company. Reconcile manually.';
    return;
  }
  job.body ||= invoiceBody(o,env.QBO_MAP);
  job.state = job.body ? 'queued' : 'check';
  job.reason = job.body ? '' : 'Match this customer and each crop and unit in QuickBooks.';
  job.until = 0;
}
function sameRecipients(asked,current) {
  if (Array.isArray(asked)) {
    return asked.length === current.length && asked.every((e,i)=>typeof e === 'string' && e.trim().toLowerCase() === current[i]);
  }
  return typeof asked === 'string' && asked === current.join(', ');
}
// Mailing an invoice is written down before it is tried, so a second press or a lost answer cannot mail it twice.
async function sendInvoice(env, input, now, send) {
  let snap = await read(env), order = snap.book.orders.find(o=>o.key===input.key), job = order?.invoice;
  const contact = order && contactOf(env.contacts,order.buyer), emails = contact?.emails || [], to = emails.join(', ');
  if (input.revision !== snap.book.revision) throw new OrderError('Orders changed. Refresh and try again.',409);
  if (target(env).startsWith('sandbox/')) throw new OrderError('This is Intuit’s practice company. Nothing is sent to a restaurant from it.',409);
  if (job?.state !== 'created' || !job.id || job.target !== target(env)) throw new OrderError('This order has no finished invoice to send.',409);
  if (!contact?.checked) throw new OrderError(order.name+'’s email and mailing address are not checked yet. Check them in Orders, then send.',409);
  if (!sameRecipients(input.to,emails)) throw new OrderError('The email address changed. Check it and press Send again.',409);
  if (job.mail && !(job.mail.state === 'failed' || input.again === true && job.mail.at < now-60000)) throw new OrderError('This invoice was already sent.',409);
  const lease = crypto.randomUUID();
  job.mail = { state:'check',reason:'Check in QuickBooks whether it was sent before sending again.',to,at:now,lease };
  await write(env,snap);
  const outcome = await mailInvoice(env,job,emails,send);
  for (let n=0;n<4;n++) {
    snap = await read(env);
    job = snap.book.orders.find(o=>o.key===input.key)?.invoice;
    if (job?.mail?.lease !== lease) return;
    job.mail = { ...outcome,to,at:now };
    if (await save(env,snap,false)) return;
  }
}
export async function handle(env, path, payload, now = Date.now(), send = fetch) {
  const { input, sheet, harvest } = payload;
  const today = day(now);
  const raw = env;
  // Where a kitchen's invoices go, on its own page or on that of whoever pays. It needs neither the orders nor QuickBooks.
  if (path === '/payer' || path === '/kitchen' && /^bills/.test(input.action)) return kitchenBills(env,payload,today,now);
  // If Intuit does not answer, the order goes on and its invoice is held; Retry looks again.
  if (path === '/farm' && ['approve','pack','retry'].includes(input.action)) {
    await findStandin(raw,send).catch(()=>{});
    const o = (await read(raw)).book.orders.find(x=>x.key === input.key);
    if (o && !o.invoice?.body) await freshItems(raw,send).catch(()=>{});
  }
  env = await connected(env);
  const view = (book,more={}) => {
    const ids = new Set([...kitchensOf(book,input).map(b=>b.id),...Object.keys(env.contacts.kitchens)]);
    const bills = [...ids].map(buyer=>[buyer,contactView(contactOf(env.contacts,buyer),env.where)]);
    return { ...farmView(book,harvest), mail:noticeStatus(env,book), groupReservations:true, summary:{...workSummary(book),bills:wantsWaiting(env.contacts)},
      mode:target(env).split('/')[0] || 'off', quickbooks:true,
      billTo:Object.fromEntries(bills.map(([buyer,b])=>[buyer,b.emails.join(', ')])),
      billing:Object.fromEntries(bills), ...(raw.QBO_MAP ? {} : {itemsMade:Object.keys(env.made || {})}), billingRevision:env.contacts.revision, ...more };
  };
  if (path === '/farm' && Array.isArray(harvest) && /^names(-|$)/.test(input.action)) {
    const names = await itemNames(raw,input,send), {book} = await read(env);
    env = await connected(raw);
    return view(book,{names});
  }
  if (path === '/farm' && Array.isArray(harvest) && /^(qb|invoice-|bill-)/.test(input.action)) {
    const { book } = await read(env);
    if (input.action === 'invoice-pdf') return view(book,{pdf:await invoicePdf(env,book.orders.find(o=>o.key===input.key)?.invoice,send)});
    if (input.action === 'invoice-paid') return view(book,{paid:await invoicesPaid(env,book.orders,send)});
    if (input.action === 'invoice-send') {
      await sendInvoice(env,input,now,send);
      return view((await read(env)).book);
    }
    if (input.action === 'bill-answer') {
      const kitchen = await answerKitchen(raw,input,kitchensOf(book,input),today);
      if (kitchen) await matchBooks(raw,[kitchen],send);
      env = await connected(raw);
      return view(book);
    }
    if (input.action === 'bill-contact') {
      const {customer,replace} = input;
      if (customer !== undefined && !/^[1-9]\d{0,29}$/.test(customer)) throw new OrderError('Choose a customer from QuickBooks.',400);
      const kitchen = await saveContact(raw,input,kitchensOf(book,input),today);
      if (input.ok) await matchBooks(raw,[kitchen],send,{customer,replace:replace === true});
      env = await connected(raw);
      return view(book);
    }
    const qb = await setup(raw,input,book,payload.origin,now,send);
    env = await connected(raw);
    return view(book,{qb});
  }
  let snap = await read(env);
  for (let n = 0; n < 4; n++) {
    const { book } = snap;
    const base = book.revision;
    if (path === '/kitchen') {
      if (input.action === 'submit') {
        if (submit(book,sheet,input,today,now)) {
          queueNotice(book,book.orders[0],'submit',trial(env));
          if (!await save(env,snap)) {
            if (n < 3) {
              snap = await read(env);
              if (snap.book.revision === base) continue;
            }
            throw new OrderError('Orders changed. Refresh and try again.',409);
          }
        }
      } else if (input.action !== 'menu') throw new OrderError('Choose an order.');
      return kitchen(book,sheet,today,now);
    }
    if (path !== '/farm' || !Array.isArray(harvest)) throw new OrderError('Refresh the order book.');
    if (input.action === 'summary') return {...workSummary(book),bills:wantsWaiting(env.contacts)};
    const current = () => book.orders.find(o => o.key === input.key);
    let dirty = false;
    if (input.action === 'reserve-group') {
      reserveWeek(book,input,harvest,today,now,payload.sheets);
      queueDecision(book,input,trial(env));
      dirty = true;
    } else if (input.action === 'delivery-save') {
      saveDelivery(book,input);
      dirty = true;
    } else if (input.action === 'retry') {
      const job = current()?.invoice;
      if (input.revision !== book.revision || job?.state !== 'check' || job.id || !job.target) {
        throw new OrderError('Check this order in QuickBooks.',409);
      }
      if (expired(job,now)) throw new OrderError('Reconcile this invoice in QuickBooks before continuing.',409);
      prepare(env,current());
      dirty = true;
    } else if (input.action === 'practice-remove') {
      // Only an order billed to Intuit's practice company, named by its key, once its invoice is settled. Real invoices keep their order.
      const o = current();
      if (input.revision !== book.revision) throw new OrderError('Orders changed. Refresh and try again.',409);
      if (!o?.invoice?.target?.startsWith('sandbox/') || !['created','check'].includes(o.invoice.state)) {
        throw new OrderError('Only a finished practice order can be taken out.',409);
      }
      book.orders = book.orders.filter(x => x !== o);
      if (book.outbox) book.outbox = book.outbox.filter(j => j.state !== 'pending' || !j.id.startsWith(o.key+'-'));
      dirty = true;
    } else if (input.action === 'offers') {
      // What this kitchen can be given on a day, at its own prices, for a crop the grower adds to its order.
      if (!sheet || sheet.restaurant.id !== current()?.buyer) throw new OrderError('Refresh this restaurant link.',412);
      return view(book,{offers:offers(book,sheet,monday(input.day))});
    } else if (input.action !== 'list') {
      if (['approve','pack'].includes(input.action) && !target(env)) {
        throw new OrderError('Connect the correct QuickBooks company first.',409);
      }
      decide(book,input,harvest,today,now,sheet);
      queueDecision(book,input,trial(env));
      if (['approve','pack'].includes(input.action)) {
        current().invoice.target = target(env);
        prepare(env,current());
        if (current().invoice.state==='check') queueNotice(book,current(),'check',trial(env));
      }
      dirty = true;
    }
    if (dirty && !await save(env,snap)) {
      if (n < 3) {
        snap = await read(env);
        if (snap.book.revision === base) continue;
      }
      throw new OrderError('Orders changed. Refresh and try again.',409);
    }
    return view(book);
  }
  throw new OrderError('Orders changed. Refresh and try again.',409);
}
export default {
  async fetch(req,env,ctx) {
    try {
      if (req.method !== 'POST' || new URL(req.url).hostname !== 'orders') return new Response(null,{status:404});
      const path = new URL(req.url).pathname;
      if (path==='/mail') return await mailRelay(req,env,()=>read(env),s=>write(env,s,false));
      const payload = await req.json();
      if (path==='/connect') return Response.json({ok:await callback(env,payload,Date.now()).catch(()=>false)});
      const result = await handle(env,path,payload);
      if (path === '/farm' && ['approve','pack','retry'].includes(payload.input.action)) {
        ctx.waitUntil(drain(env).finally(()=>sendPending(env)).catch(() => {}));
      } else if (path==='/farm' || payload.input.action==='submit') {
        ctx.waitUntil(sendPending(env).catch(()=>{}));
      }
      return Response.json(result);
    } catch (err) {
      return err instanceof OrderError ? Response.json({error:err.message},{status:err.status}) :
        Response.json({error:'Could not confirm. Refresh orders before trying again.'},{status:503});
    }
  },
  async scheduled(event,env) {
    try { await drain(env); } finally { await sendPending(env); }
  }
};
