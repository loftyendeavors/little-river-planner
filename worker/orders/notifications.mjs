// The recipient and sender are deployment settings. No request field is a mail header.
// Queue the plain-text snapshot in the same conditional write as the order decision.
const events = {
  submit:'Order requested', reserve:'Reservation confirmed', approve:'Final order approved',
  decline:'Order declined', pack:'Packing confirmed', dispatch:'Order dispatched',
  created:'Invoice confirmed', check:'Invoice needs review', reopen:'Order back in review', change:'Order changed'
};
const mailbox = s => typeof s === 'string' && /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);
const plain = s => String(s || '').replace(/[\r\n\t]+/g,' ').slice(0,120);
// The greenhouse service's relay writes only to the farm's own mailbox, so no address is given or needed.
const farmRelay = env => typeof env.FARM_MAIL?.send === 'function';
// Freeze warnings use the same relay and Gmail's daily allowance. Orders leave most of it alone; the rest wait for the next day.
const RELAY_A_DAY = 40;
const relayDay = now => new Date(now).toISOString().slice(0,10);
const relaySpent = (env,book,now) => farmRelay(env) && book.relay?.day === relayDay(now) && book.relay.sent >= RELAY_A_DAY;
function provider(env) {
  if (pullEnabled(env)) return false;
  if (farmRelay(env)) return true;
  if (!mailbox(env.ORDER_NOTIFY_TO) || !mailbox(env.ORDER_FROM)) return false;
  return !!env.EMAIL?.send || !!(env.CF_MAIL_TOKEN && /^[a-f0-9]{32}$/.test(env.CF_MAIL_ACCOUNT));
}
export function noticeStatus(env,book,now=Date.now()) {
  const queue = book.outbox || [];
  const review = queue.filter(j=>j.state==='check' || (j.state==='sending' && j.until<=now)).length;
  const poll = pullEnabled(env);
  const online = poll && book.lastMailPoll>now-900000;
  return {ready:online || provider(env),poll,configured:farmRelay(env) || mailbox(env.ORDER_NOTIFY_TO),pending:queue.length-review,
    review,accepted:book.mailAccepted || 0};
}
// A decision taken back can be made again, and an order changed more than once: each has its own notice.
const noticeId = (order,kind) => order.key+'-'+kind+(order.reopened ? '-'+order.reopened : '')+(kind==='change' ? '-c'+order.changed : '');
export function queueNotice(book,order,kind,trial=false) {
  if (!order || !Object.hasOwn(events,kind)) return;
  const id = noticeId(order,kind);
  if ((order.notices || []).includes(kind)) return;
  const prefix = trial ? '[Ordering test] ' : '';
  const title = prefix+events[kind]+' · '+plain(order.name);
  const rows = [];
  let total = 0;
  for (const l of order.lines) {
    const amount = l.final ?? l.approved ?? l.requested;
    const cents = Math.floor((l.cents*amount+500)/1000);
    total += cents;
    const item = [plain(l.name),plain(l.variety)].filter(Boolean).join(' ');
    const adjusted = amount!==l.requested ? ' (requested '+l.requested/1000+' '+plain(l.unit)+')' : '';
    rows.push(item+' · '+amount/1000+' '+plain(l.unit)+adjusted+' · $'+(cents/100).toFixed(2));
  }
  const due = order.state==='declined' ? 'No charge' :
    (order.state==='final'?'Total':'Estimated total')+' · $'+(total/100).toFixed(2);
  const invoice = kind==='created' ? 'Invoice #'+plain(order.invoice.number) :
    kind==='check' ? 'Review the accounting status before taking further action.' :
    kind==='reopen' ? 'The earlier answer no longer stands.' : '';
  const at = order.time ? ', '+order.time.from+' to '+order.time.to : '';
  const text = [title,'Delivery requested for '+order.day+at,'Reference '+order.key.slice(0,8),
    '',...rows,'',due,invoice,trial?'Sandbox exercise only. No payment or delivery is due.':''].join('\n').trim();
  (order.notices ??= []).push(kind);
  (book.outbox ??= []).push({id,subject:title,text,state:'pending',attempts:0,until:0});
}
// A notice of the undone decision that has not left is withdrawn. One that may
// have left, or needs review, gets a short correction instead.
function queueReopened(book,order,trial) {
  if (!order) return;
  const answers = (order.notices || []).filter(k=>['reserve','decline','change'].includes(k));
  let told = false;
  for (const kind of answers) {
    const queue = book.outbox || [];
    const waiting = queue.find(j=>j.id===noticeId(order,kind) && j.state==='pending');
    if (waiting) book.outbox = queue.filter(j=>j!==waiting);
    else told = true;
  }
  order.notices = (order.notices || []).filter(k=>!['reserve','decline','change','reopen'].includes(k));
  order.reopened = (order.reopened || 0)+1;
  if (told) queueNotice(book,order,'reopen',trial);
}
// A notice still waiting is written again with the new amounts. One that may have left is followed by another.
function queueChanged(book,order,trial) {
  const waiting = ['change','reserve'].find(kind=>(book.outbox || []).some(j=>j.id===noticeId(order,kind) && j.state==='pending'));
  if (waiting) book.outbox = book.outbox.filter(j=>j.id!==noticeId(order,waiting));
  else order.changed = (order.changed || 0)+1;
  const kind = waiting || 'change';
  order.notices = (order.notices || []).filter(k=>k!==kind);
  queueNotice(book,order,kind,trial);
}
export function queueDecision(book,input,trial=false) {
  const kind = input.action;
  if (kind==='reserve-group') {
    for (const item of input.orders) queueDecision(book,{action:'reserve',key:item.key},trial);
  } else if (kind==='reopen') {
    queueReopened(book,book.orders.find(o=>o.key===input.key),trial);
  } else if (kind==='change') {
    queueChanged(book,book.orders.find(o=>o.key===input.key),trial);
  } else if (['reserve','approve','decline','pack','dispatch'].includes(kind)) {
    queueNotice(book,book.orders.find(o=>o.key===input.key),kind,trial);
  }
}
async function sendNotice(env,job,send) {
  if (!provider(env)) return 'check';
  if (farmRelay(env)) {
    const sent = await env.FARM_MAIL.send({subject:job.subject,text:job.text});
    return sent?.ok === true ? 'accepted' : 'check';
  }
  const to = env.ORDER_NOTIFY_TO;
  const message = {from:env.ORDER_FROM,to,subject:job.subject,text:job.text};
  if (env.EMAIL?.send) {
    const result = await env.EMAIL.send(message);
    return result?.messageId ? 'accepted' : 'check';
  }
  const url = 'https://api.cloudflare.com/client/v4/accounts/'+env.CF_MAIL_ACCOUNT+'/email/sending/send';
  const res = await send(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),
    headers:{authorization:'Bearer '+env.CF_MAIL_TOKEN,'content-type':'application/json'},
    body:JSON.stringify({...message,to:[to]})});
  if (res.status===429 && job.attempts<5) return 'pending';
  if (!res.ok) return 'check';
  const reply = await res.json();
  const r = reply.result;
  return reply.success && r?.message_id && (r.delivered?.includes(to) || r.queued?.includes(to)) ? 'accepted' : 'check';
}
// Claim before sending. Never blindly repeat an ambiguous mail submission.
// The book's write conflicts with stale saves, including other delivery attempts.
export async function flushNotices(env,load,save,send=fetch,now=Date.now()) {
  if (!provider(env)) return;
  for (let n=0;n<8;n++) {
    const snap = await load();
    const queue = snap.book.outbox || [];
    if (queue.some(j=>j.state==='sending' && j.until>now)) return;
    const job = queue.find(j=>j.state==='pending');
    if (!job || job.until>now || relaySpent(env,snap.book,now)) return;
    if (farmRelay(env)) {
      const today = relayDay(now), sent = snap.book.relay?.day === today ? snap.book.relay.sent : 0;
      snap.book.relay = {day:today,sent:sent+1};
    }
    job.state = 'sending';
    job.until = now+90000;
    job.attempts++;
    await save(snap);
    const outcome = await sendNotice(env,job,send).catch(()=>'check');
    for (let i=0;i<5;i++) {
      const fresh = await load();
      const book = fresh.book;
      const item = book.outbox?.find(x=>x.id===job.id && x.state==='sending');
      if (!item) return;
      if (outcome==='accepted') {
        book.outbox = book.outbox.filter(x=>x.id!==job.id);
        book.mailAccepted = (book.mailAccepted || 0)+1;
      } else {
        item.state = outcome;
        item.until = now+60000*2**item.attempts;
      }
      try {
        await save(fresh);
        break;
      } catch (e) {
        if (e.status!==409 || i===4) throw e;
      }
    }
    if (outcome==='pending') return;
  }
}

// Pull delivery is isolated from browser sessions. The farm script keeps its
// own credential. Store only a digest in this deployment, unique per origin.
function pullEnabled(env) {
  return mailbox(env.ORDER_NOTIFY_TO) && /^[0-9a-f]{64}$/.test(env.MAIL_SENDER_SHA256 || '');
}
export async function mailRelay(req,env,load,save,now=Date.now()) {
  const reply = (status,data={}) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  const key = req.headers.get('x-order-mail') || '';
  if (!pullEnabled(env) || req.method!=='POST' || !/^[\w-]{43}$/.test(key) ||
      req.headers.get('x-order-inbox')!==env.ORDER_NOTIFY_TO) return reply(403);
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if (hex!==env.MAIL_SENDER_SHA256) return reply(403);
  const action = req.headers.get('x-order-action');
  const claim = req.headers.get('x-order-receipt');
  for (let i=0;i<4;i++) {
    const snap = await load();
    const book = snap.book;
    const queue = book.outbox || [];
    let data = {ok:true};
    if (action==='claim' || action==='verify') {
      const busy = queue.some(j=>j.state==='sending' && j.until>now);
      const job = action==='claim' && !busy && queue.find(j=>j.state==='pending' && j.until<=now);
      if (job) {
        job.receipt = crypto.randomUUID();
        job.state = 'sending';
        job.until = now+180000;
        job.attempts++;
        data = {...data,receipt:job.receipt,subject:job.subject,text:job.text};
      } else if (book.lastMailPoll>now-600000) return reply(200,data);
    } else if (claim && ['accepted','check'].includes(action)) {
      const job = queue.find(j=>j.state==='sending' && j.receipt===claim);
      if (!job) return reply(409);
      if (action==='accepted') {
        book.outbox = queue.filter(j=>j!==job);
        book.mailAccepted = (book.mailAccepted || 0)+1;
      } else {
        job.state = 'check';
        delete job.receipt;
      }
    } else return reply(400);
    book.lastMailPoll = now;
    try {
      await save(snap);
      return reply(200,data);
    } catch (e) {
      if (e.status!==409) throw e;
    }
  }
  return reply(409);
}
