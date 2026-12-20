// Private service binding only. Never publish a route or a workers.dev endpoint.
import { newBook, kitchen, submit, decide, reserveWeek, workSummary, farmView, OrderError } from './book.mjs';
import { invoiceBody, createInvoice, target } from './quickbooks.mjs';

const key = 'orders/v1';
const day = now => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(now));
async function read(env) {
  const obj = await env.BOOK.get(key);
  return { etag:obj?.etag, book:obj ? await obj.json() : newBook() };
}
async function write(env, snapshot) {
  const { etag,book } = snapshot;
  book.revision++;
  const saved = await env.BOOK.put(key,JSON.stringify(book),{
    onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})
  });
  if (!saved) throw new OrderError('Orders changed. Refresh and try again.',409);
}
// Local 24-hour limit, including retries after an outage. Older attempts with
// no recorded start are ambiguous and must be reconciled manually.
function expired(job,now) {
  return job.attempts > 0 && (!Number.isFinite(job.started) || now-job.started >= 86400000);
}
// A single durable lease also serializes OAuth rotation. A lost reply can
// only retry the same invoice, same request ID and same company.
export async function drain(env, send, now = Date.now()) {
  const snapshot = await read(env);
  const list = snapshot.book.orders.map(o => o.invoice).filter(Boolean);
  if (list.some(j => j.state === 'posting' && j.until > now)) return;
  const job = list.reverse().find(j => (j.state === 'queued' || j.state === 'posting') && j.until <= now);
  if (!job) return;
  if (expired(job,now)) {
    job.state = 'check';
    job.reason = 'Check the original invoice in QuickBooks. The retry window has closed.';
    await write(env,snapshot);
    return;
  }
  job.started ??= now;
  job.state = 'posting';
  job.until = now+120000;
  job.attempts++;
  const lease = job.lease = crypto.randomUUID();
  await write(env,snapshot);
  let outcome;
  try {
    outcome = await createInvoice(env,job,send);
  } catch {
    outcome = job.attempts < 6
      ? { state:'queued', reason:'Awaiting confirmation. Retrying automatically.', until:now+60000*2**job.attempts }
      : { state:'check', reason:'Check QuickBooks before retrying this invoice.' };
  }
  for (let n=0;n<4;n++) {
    const current = await read(env);
    const item = current.book.orders.find(o => o.invoice?.lease === lease)?.invoice;
    if (!item || item.state !== 'posting') return;
    Object.assign(item,outcome);
    delete item.lease;
    try {
      await write(env,current);
      return;
    } catch (err) {
      if (err.status !== 409) throw err;
    }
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
export async function handle(env, path, payload, now = Date.now()) {
  const snap = await read(env);
  const { book } = snap;
  const { input, sheet, harvest } = payload;
  const today = day(now);
  if (path === '/kitchen') {
    if (input.action === 'submit') {
      if (submit(book,sheet,input,today,now)) await write(env,snap);
    } else if (input.action !== 'menu') throw new OrderError('Choose an order.');
    return kitchen(book,sheet,today);
  }
  if (path !== '/farm' || !Array.isArray(harvest)) throw new OrderError('Refresh the order book.');
  if (input.action === 'summary') return workSummary(book);
  const current = () => book.orders.find(o => o.key === input.key);
  if (input.action === 'reserve-group') {
    reserveWeek(book,input,harvest,today,now,payload.sheets);
    await write(env,snap);
  } else if (input.action === 'retry') {
    const job = current()?.invoice;
    if (input.revision !== book.revision || job?.state !== 'check' || job.id || !job.target) {
      throw new OrderError('Check this order in QuickBooks.',409);
    }
    if (expired(job,now)) throw new OrderError('Reconcile this invoice in QuickBooks before continuing.',409);
    prepare(env,current());
    await write(env,snap);
  } else if (input.action !== 'list') {
    if (['approve','pack'].includes(input.action) && !target(env)) {
      throw new OrderError('Connect the correct QuickBooks company first.',409);
    }
    decide(book,input,harvest,today,now,sheet);
    if (['approve','pack'].includes(input.action)) {
      current().invoice.target = target(env);
      prepare(env,current());
    }
    await write(env,snap);
  }
  return { ...farmView(book,harvest), groupReservations:true, summary:workSummary(book), mode:target(env).split('/')[0] || 'off' };
}
export default {
  async fetch(req,env,ctx) {
    try {
      if (req.method !== 'POST' || new URL(req.url).hostname !== 'orders') return new Response(null,{status:404});
      const payload = await req.json();
      const path = new URL(req.url).pathname;
      const result = await handle(env,path,payload);
      if (path === '/farm' && ['approve','pack','retry'].includes(payload.input.action)) {
        ctx.waitUntil(drain(env).catch(() => {}));
      }
      return Response.json(result);
    } catch (err) {
      return err instanceof OrderError ? Response.json({error:err.message},{status:err.status}) :
        Response.json({error:'Could not confirm. Refresh orders before trying again.'},{status:503});
    }
  },
  async scheduled(event,env) {
    await drain(env);
  }
};
