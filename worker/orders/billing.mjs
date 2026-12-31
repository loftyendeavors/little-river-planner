// Where each kitchen's invoices go: its emails, its business mailing address, and the day the grower checked them.
// The order service keeps this itself, whether or not QuickBooks is connected.
// A kitchen is shown its own details, and only what the grower has checked. What it asks for waits beside them for the grower.
import { OrderError } from './book.mjs';

const file = 'billing/v1';
const EMAIL_RE = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$/;
const LINES = ['Line1','Line2','Line3','Line4','Line5'];
const hasCtrl = s => [...s].some(c => {
  const n = c.charCodeAt(0);
  return n < 32 || n === 127;
});
function need(ok,message,status=409) {
  if (!ok) throw new OrderError(message,status);
}

export function splitEmails(raw) {
  return [...new Set(String(raw || '').split(/[,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean))];
}
const text = v => typeof v === 'string' ? v.trim() : '';
export const placeLines = a => a ? [a.street,a.town+', '+a.state+' '+a.zip] : [];
const details = c => ({business:c.business,emails:c.emails,address:c.address});
const same = (a,b) => !!a && !!b && JSON.stringify(details(a)) === JSON.stringify(details(b));
const cityLine = a => [text(a.City),[text(a.CountrySubDivisionCode),text(a.PostalCode)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
export const booksLines = a => a ? [...LINES.map(f => text(a[f])),cityLine(a)].filter(Boolean) : [];
// On the invoice the business stands over the street. On the customer the name is a field of its own.
const booksTown = a => ({City:a.town,CountrySubDivisionCode:a.state,PostalCode:a.zip});
export const invoiceAddr = c => ({Line1:c.business,Line2:c.address.street,...booksTown(c.address)});
export const customerAddr = c => ({Line1:c.address.street,...booksTown(c.address)});

function place(raw) {
  if (raw === null || raw === undefined) return null;
  need(typeof raw === 'object' && !Array.isArray(raw),'Check the mailing address.',400);
  const [street,town,state,zip] = ['street','town','state','zip'].map(k => {
    need(raw[k] === undefined || typeof raw[k] === 'string' && raw[k].length <= 200 && !hasCtrl(raw[k]),'Check the mailing address.',400);
    return text(raw[k]);
  });
  need(street && town && /^[A-Za-z]{2}$/.test(state) && /^\d{5}(-\d{4})?$/.test(zip),'Fill in the street, town, state and ZIP.',400);
  return {street,town,state:state.toUpperCase(),zip};
}
function mailboxes(raw) {
  need(Array.isArray(raw) && raw.length <= 10,'Check the email addresses.',400);
  const out = raw.map(e => text(e).toLowerCase());
  need(out.every(e => !hasCtrl(e) && EMAIL_RE.test(e)),'Check that email address.',400);
  need(new Set(out).size === out.length,'Each email address can be listed once.',400);
  need(out.join(', ').length <= 100,'QuickBooks has room for 100 characters of email. Take one off.',400);
  return out;
}

// Emails and addresses once chosen on the QuickBooks page are read into this record one time. Nobody has checked them here.
function earlier(data) {
  const out = {};
  for (const [buyer,c] of Object.entries(data?.customers || {})) {
    const emails = Array.isArray(c.emails) ? c.emails.filter(e => e.on).map(e => text(e.email).toLowerCase()) : splitEmails(c.email);
    const a = c.address || {}, street = LINES.map(f => text(a[f])).filter(Boolean).join(', ');
    let address = null;
    try {
      address = place({street,town:a.City,state:a.CountrySubDivisionCode,zip:a.PostalCode});
    } catch { /* not a whole address: the grower fills it in */ }
    if (emails.length || address) out[buyer] = {business:text(c.name),emails:emails.filter(e => EMAIL_RE.test(e)),address,checked:''};
  }
  return out;
}
export async function loadContacts(env) {
  const obj = await env.BOOK.get(file);
  if (obj) return {etag:obj.etag,data:await obj.json()};
  const old = await env.BOOK.get('quickbooks/v1');
  return {data:{revision:0,kitchens:old ? earlier(await old.json()) : {}}};
}
async function store(env,{etag,data}) {
  return !!await env.BOOK.put(file,JSON.stringify(data),{onlyIf:etag ? {etagMatches:etag} : new Headers({'if-none-match':'*'})});
}
// Before the QuickBooks record is cleared for another company, what it held is kept here.
export async function keepContacts(env) {
  const snap = await loadContacts(env);
  if (!snap.etag && Object.keys(snap.data.kitchens).length) await store(env,snap);
}
export const contactOf = (data,buyer) => data && Object.hasOwn(data.kitchens,buyer) ? data.kitchens[buyer] : null;

export async function saveContact(env,input,kitchens,today) {
  const b = kitchens.find(k => k.id === input.kitchen);
  need(b && b.name && /^[a-zA-Z0-9_-]{1,80}$/.test(b.id),'Choose a kitchen.',400);
  need(input.ok === undefined || typeof input.ok === 'boolean','Refresh the order book.',400);
  need(input.business === undefined || typeof input.business === 'string' && !hasCtrl(input.business) && input.business.trim().length <= 100,
    'Check the business name.',400);
  const emails = mailboxes(input.emails), address = place(input.address);
  need(!input.ok || emails.length && address,'Add an email and a whole mailing address first.',400);
  const snap = await loadContacts(env), {data} = snap;
  need(Number.isSafeInteger(input.revision) && input.revision === data.revision,'These details changed. Check them again.');
  // Only the grower's press on Yes puts a day here. Any other save takes it off.
  const was = contactOf(data,b.id), now = {business:text(input.business) || b.name,emails,address};
  const {want,said,no,pay} = was || {}, met = !!want && input.ok === true && same(want,now);
  // What the kitchen asked for goes on waiting unless this is that very thing. Its Yes stands only for the details it was shown.
  const kitchen = met ? {said:{on:today,by:want.by}} : {...(want ? {want} : {}),...(same(was,now) ? {...(said ? {said} : {}),...(no ? {no} : {})} : {})};
  data.kitchens = {...data.kitchens,[b.id]:{...now,checked:input.ok === true ? today : '',...kitchen,...(pay ? {pay} : {})}};
  data.revision++;
  need(await store(env,snap),'These details changed. Check them again.');
  return b;
}
// What QuickBooks holds beside a checked contact. Written only while the details it was read for still stand.
export async function noteBooks(env,found,read) {
  for (let n = 0; n < 4; n++) {
    const snap = await loadContacts(env);
    let changed = false;
    for (const [buyer,books] of Object.entries(found)) {
      const c = contactOf(snap.data,buyer), was = contactOf(read,buyer);
      if (!c || !was || !['business','emails','address','checked'].every(k => JSON.stringify(c[k]) === JSON.stringify(was[k]))) continue;
      c.books = books;
      changed = true;
    }
    if (!changed || await store(env,snap)) return;
  }
}
export function contactView(c,where) {
  const {where:from,...books} = c?.books || {};
  return {business:c?.business || '',emails:c?.emails || [],address:placeLines(c?.address),place:c?.address || null,
    checked:c?.checked || '',paper:false,ready:!!c?.checked,...(from && from === where ? {books} : {}),
    ...(c?.said ? {said:c.said} : {}),
    ...(c?.want ? {want:{business:c.want.business,emails:c.want.emails,address:placeLines(c.want.address),place:c.want.address,at:c.want.at,by:c.want.by}} : {})};
}
export const wantsWaiting = data => Object.values(data.kitchens).filter(c => c.want).length;

// ── The kitchen's own card, and the page of whoever pays for it ──
// Neither gives a farm-side fact away: not that details nobody has checked are on file, and nothing of any other kitchen.
const PAY_DAYS = 30, DAY = 86400000;
// Characters that show as nothing or turn the text around, so what the grower reads is what is kept.
const hidden = /[\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;
function asked(input) {
  need(typeof input.business === 'string' && Array.isArray(input.emails) && input.emails.length <= 5 && input.address && typeof input.address === 'object',
    'Fill in the email and the address.',400);
  const words = [input.business,...input.emails,...Object.values(input.address)];
  need(words.every(w => typeof w === 'string' && !hidden.test(w) && !hasCtrl(w)),'Type that again without special characters.',400);
  need(input.emails.every(e => /^[\x21-\x7e]+$/.test(e.trim())),'Check that email address.',400);
  need(input.emails.map(e => e.trim()).join(', ').length <= 100,'Those emails are too long together. Take one off.',400);
  const got = {business:text(input.business),emails:mailboxes(input.emails),address:place(input.address)};
  need(got.business && got.business.length <= 100 && got.emails.length && got.address,'Fill in the email and the address.',400);
  return got;
}
function cardView(c,name,farm,now) {
  const kept = c?.checked ? details(c) : null;
  return {name,farm,now:kept,said:kept && c.said ? c.said.on : '',want:c?.want ? details(c.want) : null,asked:c?.want?.at || 0,no:c?.no ? details(c.no) : null,
    waiting:!!c?.pay?.waits && c.pay.until > now};
}
// Tried again when something else was saved meanwhile. The grower's revision stays as it is: a kitchen's press never throws out what the grower is typing.
async function change(env,edit) {
  for (let n = 0; n < 4; n++) {
    const snap = await loadContacts(env), out = edit(snap.data);
    if (!out.save || await store(env,snap)) return out;
  }
  throw new OrderError('Could not save. Try again.',409);
}
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function kitchenBills(env,{input,sheet,key,link},today,now) {
  const payer = key !== undefined;
  need(!payer || typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key),'This link has ended.',404);
  let sent = {};
  const {c,id,name,farm} = await change(env,data => {
    const id = payer ? Object.keys(data.kitchens).find(k => data.kitchens[k].pay?.key === key && data.kitchens[k].pay.until > now) : sheet.restaurant.id;
    need(id,'This link has ended.',404);
    const was = contactOf(data,id), c = {...(was || {business:'',emails:[],address:null,checked:''})}, by = payer ? 'payer' : 'kitchen';
    const {name,farm} = payer ? c.pay : {name:sheet.restaurant.name,farm:sheet.farm.name};
    const out = {c,id,name,farm,save:false};
    if (input.action === 'bills') return out;
    // The kitchen and whoever pays write on one card. An ask that is waiting is only replaced by someone who was shown it.
    const shown = () => need((input.at || 0) === (c.want?.at || 0),'A change is already waiting. Look again.');
    const answered = () => {
      if (c.pay) c.pay = {...c.pay,waits:false};
    };
    const yes = () => {
      c.said = {on:today,by};
      delete c.want;
      delete c.no;
      answered();
    };
    if (input.action === 'bills-yes') {
      need(c.checked && same(c,asked(input)),'These details changed. Look again.');
      shown();
      yes();
    } else if (input.action === 'bills-change') {
      const want = asked(input);
      if (!same(c.want,want)) {
        shown();
        if (c.checked && same(c,want)) yes();
        else {
          c.want = {...want,at:now,by};
          delete c.no;
          answered();
        }
      }
    } else if (input.action === 'bills-seen') {
      delete c.no;
    } else if (input.action === 'bills-link' && !payer) {
      // The same link again, with its days started over, so an earlier message still opens. A kitchen's new page gets a new one:
      // the key belongs to the page that made it, so turning a page off ends it for good.
      need(/^[0-9a-f]{64}$/.test(link || ''),'Open your page again.',400);
      const live = c.pay?.until > now && c.pay.link === link;
      c.pay = {key:live ? c.pay.key : newKey(),link,until:now+PAY_DAYS*DAY,waits:true,name,farm};
      sent = {key:c.pay.key};
    } else need(false,'Choose what to do.',400);
    data.kitchens = {...data.kitchens,[id]:c};
    return {...out,save:true};
  });
  return {...cardView(c,name,farm,now),...sent,...(payer ? {buyer:id,link:c.pay.link} : {})};
}
// The grower's answer names the ask it was read from, so one that came in meanwhile is never answered unseen.
export async function answerKitchen(env,input,kitchens,today) {
  need(typeof input.take === 'boolean' && Number.isSafeInteger(input.at),'Refresh the order book.',400);
  const {data} = await loadContacts(env), c = contactOf(data,input.kitchen);
  need(c?.want && c.want.at === input.at,'The kitchen changed this. Look again.');
  if (input.take) {
    return saveContact(env,{...details(c.want),kitchen:input.kitchen,ok:true,revision:input.revision},
      kitchens.some(k => k.id === input.kitchen) ? kitchens : [...kitchens,{id:input.kitchen,name:c.want.business}],today);
  }
  await change(env,now => {
    const k = contactOf(now,input.kitchen);
    need(k?.want && k.want.at === input.at,'The kitchen changed this. Look again.');
    const {want,...rest} = k;
    now.kitchens = {...now.kitchens,[input.kitchen]:{...rest,no:details(want)}};
    return {save:true};
  });
  return null;
}
const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// QuickBooks may hold the business name as the first line of the address, or the town as one line of text.
export function sameAddr(c,theirs,names) {
  const skip = new Set([c.business,...names].map(key));
  const flat = lines => lines.map(key).filter(l => l && !skip.has(l)).join(' ');
  return flat(placeLines(c.address)) === flat(booksLines(theirs));
}
