// Where each kitchen's invoices go: its emails, its business mailing address, and the day the grower checked them.
// The order service keeps this itself, whether or not QuickBooks is connected. It never leaves the farm side.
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
  data.kitchens = {...data.kitchens,[b.id]:{business:text(input.business) || b.name,emails,address,checked:input.ok === true ? today : ''}};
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
    checked:c?.checked || '',paper:false,ready:!!c?.checked,...(from && from === where ? {books} : {})};
}
const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// QuickBooks may hold the business name as the first line of the address, or the town as one line of text.
export function sameAddr(c,theirs,names) {
  const skip = new Set([c.business,...names].map(key));
  const flat = lines => lines.map(key).filter(l => l && !skip.has(l)).join(' ');
  return flat(placeLines(c.address)) === flat(booksLines(theirs));
}
