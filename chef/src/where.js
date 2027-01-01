// Where a kitchen's invoices go: what the card shows, and what it says to the farm's service. The card itself is bills.tsx.
export const PAYER = /^\/i\/([A-Za-z0-9_-]{43})\/?$/;
export const MOST = 5;
const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$/;
export const blank = name => ({emails:[''],business:name || '',address:{street:'',town:'',state:'',zip:''}});
const mails = draft => [...new Set(draft.emails.map(e => e.trim().toLowerCase()).filter(Boolean))];

// Which of its faces the card has. A change waiting for the farm comes first, then the farm's No, then whoever pays.
export function faceOf(card,payer,own) {
  if (card.want) return 'sent';
  if (card.no) return 'no';
  // Whoever pays is asked even when the kitchen said yes before it sent the link.
  if (card.waiting && !payer && !own) return 'waits';
  if (card.said && !card.waiting) return 'agreed';
  return card.now ? 'ask' : 'none';
}
// What is wrong with a line as it is typed, in one sentence.
export function wrongMail(draft) {
  const list = mails(draft);
  // The service and QuickBooks keep plain addresses only.
  if (!list.length || !list.every(e => EMAIL.test(e) && /^[\x21-\x7e]+$/.test(e))) return 'Check that email address.';
  return list.join(', ').length > 100 ? 'Those emails are too long together. Take one off.' : '';
}
export function wrongPlace({business,address:a}) {
  return business.trim() && a.street.trim() && a.town.trim() && /^[A-Za-z]{2}$/.test(a.state.trim()) && /^\d{5}(-\d{4})?$/.test(a.zip.trim()) ? '' :
    'Fill in the name, street, town, state and ZIP.';
}
export function tidy(draft) {
  const a = draft.address;
  return {emails:mails(draft),business:draft.business.trim(),
    address:{street:a.street.trim(),town:a.town.trim(),state:a.state.trim().toUpperCase(),zip:a.zip.trim()}};
}
// One card for the visit, kept outside the page: the calendar is drawn again whenever the harvest changes, and what is being typed stays.
export function makeBills({ask,payer=false}) {
  let at = {card:null,ended:false,failed:false,form:false,step:0,draft:null,error:'',busy:false,saved:false,sharing:false,own:false,linked:false};
  const told = new Set();
  const put = more => {
    at = {...at,...more};
    told.forEach(f => f());
  };
  const held = () => at.busy || at.form || at.saved || at.sharing || !!at.draft || at.step > 0;
  async function read() {
    // An answer that comes while something is pressed or typed waits for the next look.
    if (held()) return;
    const {status,body} = await ask({action:'bills'});
    if (held()) return;
    if (status === 200 && typeof body?.name === 'string') return put({card:body,ended:false,failed:false});
    // Paused, withdrawn, or a service that does not know this card: nothing is shown of it. Out of reach keeps what is there.
    if (status) put({card:null,ended:status === 404,failed:status !== 404});
    else put({failed:!at.card});
  }
  async function tell(action,sent={}) {
    if (at.busy) return null;
    put({busy:true,error:''});
    const {status,body} = await ask({action,...sent});
    if (status === 200 && typeof body?.name === 'string') {
      put({busy:false,card:body});
      return body;
    }
    put({busy:false,error:status && status !== 503 && typeof body?.error === 'string' ? body.error : 'That did not reach the farm. Try again.'});
    // Something else was saved meanwhile: show it beside the reason.
    if (status === 409) {
      const now = await ask({action:'bills'});
      const other = now.body?.want;
      // The other person's ask came in while this one was typed: it is named, and sending again is a choice.
      if (now.status === 200) put({card:now.body,...(other && at.draft ? {error:other.emails.join(', ')+' was just asked for. Send again to use yours instead.'} : {})});
    }
    return null;
  }
  // What is typed starts from what was asked for last, or from what is on file.
  const start = c => {
    const from = c.want || c.now;
    return from ? {emails:[...from.emails],business:from.business,address:{...from.address}} : blank(c.name);
  };
  return {payer,read,put,
    get:() => at,
    watch:f => {
      told.add(f);
      return () => told.delete(f);
    },
    edit:() => put({form:true,step:0,draft:start(at.card),error:''}),
    // Typing opens the form for good: another person's ask changes the card's face, and what was typed has to stay on the page.
    type:draft => put({draft,form:true,error:''}),
    cancel:() => put({form:false,step:0,draft:null,error:''}),
    // A kitchen with nothing on file is asked for the email first, then the address.
    next:() => {
      const error = wrongMail(at.draft || blank(at.card.name));
      put(error ? {error} : {step:1,error:''});
    },
    back:() => put({step:0,error:''}),
    async send() {
      const {draft} = at, error = wrongMail(draft) || wrongPlace(draft);
      if (error) return put({error});
      if (await tell('bills-change',{...tidy(draft),at:at.card.asked || 0})) put({form:false,step:0,draft:null});
    },
    async yes() {
      const {emails,business,address} = at.card.now;
      if (!await tell('bills-yes',{emails,business,address,at:at.card.asked || 0})) return;
      put({saved:true});
      setTimeout(() => put({saved:false}),900);
    },
    fine:() => tell('bills-seen'),
    // The chef answers after all, instead of waiting for whoever pays.
    mine:() => put({own:true}),
    share:sharing => put({sharing,error:'',linked:false}),
    async link() {
      const key = (await tell('bills-link'))?.key || '';
      if (key) put({linked:true});
      return key;
    }
  };
}
// One question to the service. A status of 0 is no answer at all.
export function askAt(url,credentials='omit') {
  return async input => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(),15000);
    try {
      const r = await fetch(url,{method:'POST',cache:'no-store',mode:'same-origin',credentials,redirect:'error',referrerPolicy:'no-referrer',
        headers:{'content-type':'application/json'},body:JSON.stringify({input}),signal:stop.signal});
      return {status:r.status,body:await r.json().catch(() => null)};
    } catch {
      return {status:0,body:null};
    } finally {
      clearTimeout(timer);
    }
  };
}
