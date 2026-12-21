// Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE.
// The draft's one order book, kept in this browser. Both pages use the saved rules in worker/orders/book.mjs. Nothing is sent anywhere.
import { newBook, submit, decide, farmView, kitchen } from '../../../../worker/orders/book.mjs';
export { farmView };
export const TODAY = '2027-07-26', WEEK = '2027-07-26';
const NAME = 'lrf-orders-draft-1';
export const PHOTOS = 'https://lrf-chef-link.thelittleriverfarmcapecod.workers.dev';
// Made-up amounts for made-up kitchens. step: how far one press moves an amount.
export const CROPS = [
  { id: 'lettuce', name: 'Lettuce', unit: 'head', price: 2.75, cap: 105, photo: 'v_salanova_green_sweet_crisp', step: 1, v: [['Salanova Green Sweet Crisp', 'v_salanova_green_sweet_crisp']] },
  { id: 'cucumber', name: 'Cucumbers', unit: 'lb', price: 2.25, cap: 24, photo: 'v_katrina', step: 0.25, v: [['Katrina', 'v_katrina'], ['Quirk', 'v_quirk']] },
  { id: 'cherry', name: 'Cherry tomatoes', unit: 'lb', price: 6, cap: 16, photo: 'v_sunpeach', step: 0.25, v: [['Sunpeach', 'v_sunpeach']] },
  { id: 'basil', name: 'Basil', unit: 'lb', price: 12, cap: 3, photo: 'v_prospera_renee', step: 0.25, v: [['Prospera Renee', 'v_prospera_renee'], ['Prospera Doron', 'v_prospera_doron']] },
  { id: 'parsley', name: 'Parsley', unit: 'bunch', price: 2.5, cap: 10, photo: 'v_laica', step: 1, v: [['Laica', 'v_laica'], ['Wega', 'v_wega']] },
  { id: 'carrot', name: 'Carrots', unit: 'lb', price: 3.75, cap: 15, photo: 'v_gold_star', step: 0.25, v: [['Gold Star', 'v_gold_star'], ['Evening Star', 'v_evening_star']] },
];
export const crop = id => CROPS.find(c => c.id === id);
const mondays = Array.from({ length: 13 }, (_, i) => new Date(Date.parse('2027-07-05') + i * 6048e5).toISOString().slice(0, 10));
const all = mondays.map((_, i) => i);
export const sheet = (id, name) => ({
  v: 1, updated: TODAY, farm: { name: 'Little River Farm', grower: 'Joshua' }, restaurant: { id, name }, mondays, kinds: ['veg'],
  crops: CROPS.map(c => ({ id: c.id, name: c.name, unit: c.unit, price: c.price, kind: 'veg', photo: c.photo, min: c.unit === 'lb' ? 0.5 : 1,
    weekly: mondays.map(() => c.cap), varieties: c.v.map(([n, p]) => ({ id: p.slice(2), name: n, photo: p, weeks: all })) })),
});
export const SHEETS = { guest: sheet('guest', 'Guest Kitchen'), harbor: sheet('harbor', 'Harbor Café'), dune: sheet('dune', 'Dune House') };
const uid = () => crypto.randomUUID();
const harvestOf = d => CROPS.map(c => ({ row: c.id, sku: c.id + '|' + c.unit, unit: c.unit, week: WEEK, picked: Math.round((d.picked[c.id] || 0) * 1000) }));
export const view = d => farmView(d.book, harvestOf(d));
export function act(d, input, buyer) {
  decide(d.book, { ...input, revision: d.book.revision }, harvestOf(d), TODAY, Date.now(), buyer && SHEETS[buyer]);
  d.book.revision++;
}
export function fresh() {
  const d = { book: newBook(), picked: {} };
  const send = (b, day, a) => { submit(d.book, SHEETS[b], { id: uid(), day, note: '', items: a.map(([row, n]) => ({ row, variant: '', unit: crop(row).unit, amount: n * 1000, cents: crop(row).price * 100 })) }, TODAY, Date.now()); d.book.revision++; };
  send('dune', '2027-07-30', [['lettuce', 12], ['basil', 0.5]]);
  send('harbor', '2027-07-27', [['lettuce', 20], ['cucumber', 3], ['cherry', 2.5]]);
  const h = d.book.orders[0];
  act(d, { action: 'reserve', key: h.key, decisions: h.lines.map(() => 'approve'), amounts: h.lines.map(l => l.requested) }, 'harbor');
  send('guest', '2027-07-27', [['lettuce', 40], ['cucumber', 6], ['cherry', 4], ['basil', 1]]);
  return d;
}
let memory;
export function load() {
  try { const d = JSON.parse(localStorage.getItem(NAME)); if (d?.book?.orders && d.picked) return d; } catch { /* a private window keeps the book for this visit */ }
  return memory ||= fresh();
}
export function save(d) { memory = d; try { localStorage.setItem(NAME, JSON.stringify(d)); } catch { /* kept for this visit */ } }
export const onChange = f => addEventListener('storage', e => { if (e.key === NAME) f(); });
// What the chef page asks of the order service, answered from the same book.
export function kitchenCall(input) {
  const d = load();
  if (input.action === 'submit' && submit(d.book, SHEETS.guest, input, TODAY, Date.now())) { d.book.revision++; save(d); }
  return kitchen(d.book, SHEETS.guest, TODAY);
}
