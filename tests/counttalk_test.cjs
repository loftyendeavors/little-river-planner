/* What Scout hears over a packet of seed (js/counttalk.js, #1262): a sentence, the question that is open, and what it is taken for. Beside the clear
 * ones stand those that must be asked again: talk beside the count, two amounts at once, a name like two others, a name that isn't on the list.
 * usage: node counttalk_test.cjs <app-dir> */
'use strict';
const path = require('path');
const load = file => require(path.resolve(process.argv[2], 'js', file));
const T = load('counttalk.js'), SL = load('seedlib.js');

const row = (key, name, crop, packet, more = {}) => ({ key, stockKey: name, name, crop, supplier: '', lot: Boolean(packet), year: null, unit: 'seeds', packet: { size: 0, packs: 1, grams: null, rate: null, unit: 'seeds', ...packet }, counted: false, asksYear: false, ...more });
const johnnys = 'Johnny’s Selected Seeds', territorial = 'Territorial Seed Company';
const rows = [
  row('pink', 'Pink Button', 'Bachelor’s Button', { size: 5600, grams: 28, rate: 200 }), row('red', 'Red Button', 'Bachelor’s Button', { size: 5600 }), row('two', 'Cucumber Snack F1', 'Cucumber', { size: 50, packs: 2 }),
  row('starj', 'Mellow Star', 'Pepper', { size: 250 }, { supplier: johnnys }), row('start', 'Mellow Star', 'Pepper', { size: 100, packs: 5 }, { supplier: territorial }), row('new', 'Cannes Mix II-III', 'Snapdragon', null),
  row('sam', 'Samurai 252', 'Beet', { size: 100 }), row('napa', 'Mini Napa #2', 'Cabbage', { size: 100 }), row('rise', 'Moonrise', 'Marigold', { size: 100 }), row('sun', 'Sunrise', 'Marigold', { size: 100 }),
  row('oua', 'Ouachita', 'Blackberry', { size: 10 }), row('grams', 'Dara', 'Carrot', { size: 10, unit: 'g' }, { unit: 'g' }), row('bare', 'Polka', 'Raspberry', {}), row('loose', 'Napoli', 'Carrot', null, { unit: 'g' }),
  row('tide', 'Ember Tide', 'Stock', { size: 100 }), row('frost', 'Ember Frost', 'Stock', { size: 100 })
];
const by = key => rows.find(r => r.key === key), stars = [by('starj'), by('start')];
const at = (page, key, more = {}) => ({ page, planYear: 2027, rows, row: key ? by(key) : undefined, ...more });
const said = (h, page) => {
  if (!h) return '-';
  if (h.do !== 'count') return h.do === 'name' ? ['name?', how(h)].filter(Boolean).join(' ') : h.do;
  return [h.fix ? 'no:' : '', h.named ? h.rows.map(r => r.key).join('|') + (h.sure ? '' : '?') : '', how(h)].filter(Boolean).join(' ');
};
const how = h => [h.full != null && `${h.full} full`, h.level != null && `${h.level}`, h.all && 'all', h.number != null && `#${h.number}`, h.seeds && 'seeds', h.grams != null && `${h.grams}g`, h.size && `of ${h.size}`, h.near && 'near', h.heavy && 'heavy', h.year, h.noYear && 'no year'].filter(Boolean).join(' ');

const CASES = [
  ['a name, how much and the year, in one go', at('row', 'red'), `
    Pink Button, a quarter, 2025 = pink 0.25 2025
    pink button a quarter twenty twenty-five = pink 0.25 2025
    a quarter of Pink Button = pink 0.25
    Scout, Pink Button 3/4 please = pink 0.75
    Mellow Star from Johnny’s, half = starj 0.5
    Mellow Star, half = starj|start 0.5
    Samurai two fifty two, full = sam 1
    Mini Napa number 2, 130 = napa #130
    Cannes Mix, a thousand, and it’s half = new 0.5 #1000
    Wachita, none = oua 0
    Polka raspberries, none = bare 0`],
  ['how much is left, however it is put', at('row', 'red'), `
    half = 0.5
    ½ = 0.5
    at quarter = 0.25
    unopened = 1
    none left = 0 all
    one full and a half = 1 full 0.5
    1 1/2 = 1 full 0.5
    two unopened and a quarter = 2 full 0.25
    both unopened = all
    a hundred and thirty = #130
    1,300 seeds = #1300 seeds
    two point five grams = 2.5g
    packet of 250, half = 0.5 of 250
    2025 1/4 = 0.25 2025
    2025, full = 1 2025
    twenty, twenty twenty-five = #20 2025
    twenty twenty-five three quarters = 0.75 2025
    fifty twenty twenty-five = #50 2025
    half, can’t tell = 0.5 no year`],
  ['a figure that can’t be put down is not rounded to one that can', at('row', 'red'), `
    almost empty = near
    just under half = near
    two ounces = heavy
    half a pound = heavy`],
  ['what isn’t wholly understood changes nothing', at('row', 'red'), `
    what time is it = -
    like a nun = -
    the phone is ringing = -
    half of the red ones are for Tom = -
    not half = -
    don’t save that half = -
    Pink Button isn’t half = -
    if Pink Button half = -
    a quarter, 130 = -
    a quarter, half = -
    Pink Button twenty twenty twenty-five = -
    a hundred twenty twenty-five = -
    2024, 2025, half = -
    Pink Button half and Red Button none = -
    Pink Button a quarter, no, half = -
    and none = -`],
  ['a name that is on no row is asked once more, and the amount is kept', at('row', 'red'), `
    Zebra Moon, half = name? 0.5
    button, half = name? 0.5`],
  ['a word that two names share is asked about, and a piece of a word is no name', at('row', 'red'), `
    Ember, half = tide|frost 0.5
    rise, half = name? 0.5`],
  ['what the grower tells her to do', at('row', 'red'), `
    undo that = undo
    skip this one = skip
    wait a minute = wait
    that’s all = stop
    what’s short = short
    say that again = repeat
    yes = yes
    no no = no
    no, half = no: 0.5
    no, Red Button, a quarter = no: red 0.25
    no, 2024 = no: 2024
    no year = no year`],
  ['a bare number is a year where the year was asked', at('year', 'pink'), `
    25 = 2025
    twenty twenty-five = 2025
    can’t tell = no year
    2050 = #2050
    seventy = -
    Red Button, 25 = red #25
    Pink Button, 25 = pink 2025`],
  ['the other supplier’s packet is another packet', at('year', 'start'), `
    Mellow Star from Johnny’s, 25 = starj #25
    Mellow Star from Territorial, 25 = start 2025`],
  ['a crop is another packet as well', at('year', 'pink'), `
    cucumber, 25 = two #25`],
  ['a bare number is the packet where its size was asked', at('size', 'new'), `
    a thousand = of 1000
    2025 = of 2025
    half, 2025 = 0.5 2025
    Cannes Mix, half, 2025 = new 0.5 2025
    Cannes Mix, a thousand = new of 1000
    Red Button, 130 = red #130`],
  ['a packet kept in grams is as many grams', at('size', 'loose'), `
    ten grams = of 10
    2.5 = of 2.5`],
  ['how many are unopened, and then the open one', at('full', 'two'), `
    none = 0 full
    all empty = 0 all
    none of them = 0 all
    zero = 0 full
    one = 1 full
    three = 3 full
    seventy-five = #75
    Cucumber Snack, none = two 0 full
    Red Button, none = red 0`],
  ['none, said of the open packet or of them all', at('open', 'two'), `
    empty = 0 all
    both empty = -
    none of them = -`],
  ['one of the two she asked between', at('which', '', { of: stars, by: 'supplier' }), `
    Johnny’s = starj
    the second one = start
    territorial, half = start 0.5
    Red Button, half = red 0.5
    half = 0.5
    the third one = -`]
];
const fails = [];
let of = 0;
for (const [what, q, lines] of CASES) for (const line of lines.trim().split('\n')) {
  const [text, want] = line.trim().split(' = '), got = said(T.hear(q, text));
  of++;
  if (got !== want) fails.push(`${what}: "${text}" is taken for "${got}", not "${want}"`);
}
const expect = (what, got, want) => {
  of++;
  if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
};

// ── what is left in the packet, by what was said of it: the arithmetic is js/seedlib.js's own, as the keys of the page use it ──
const leaves = (key, text, page = 'row') => {
  const got = T.left(by(key), T.joined(page, {}, T.hear(at(page, key), text)), SL);
  return got.ask ? got.ask : got.quantity + (got.size ? ` of ${got.size}` : '');
};
for (const [key, text, want, page] of [
  ['pink', 'a quarter', '1400'], ['pink', 'full', '5600'], ['pink', 'none', '0'], ['pink', '130', '130'], ['pink', 'ten grams', '2000'],
  ['two', 'one full and a half', '75'], ['two', 'both unopened', '100'], ['two', 'half', 'full'], ['two', 'two', '100'], ['two', 'one', 'open'], ['two', 'one full', 'open'], ['two', 'none', '0'],
  ['new', 'a thousand and it’s half', '500 of 1000'], ['new', 'half', 'size'], ['bare', 'half', 'seeds'], ['bare', 'none', '0'],
  ['pink', '9,000', 'far'], ['sam', 'one full and a half', 'far'], ['sam', 'ten grams', 'weight'], ['pink', 'almost full', 'near'], ['pink', 'two ounces', 'heavy'],
  ['grams', 'four', '4'], ['grams', 'four seeds', 'grams'], ['pink', '1', 'how'], ['pink', 'three', 'how'], ['pink', 'three seeds', '3'], ['bare', 'three', '3', 'seeds'], ['pink', '2.5', 'how'], ['pink', 'packet of 250, half', 'differs']
]) expect(`"${text}" of ${by(key).name}, ${by(key).packet.packs} of ${by(key).packet.size}`, leaves(key, text, page), want);

// ── which of the packets of one name ──
const one = (list, s) => { const p = T.pick(list, s); return p.one ? p.one.key : p.of.map(r => r.key).join('|'); };
expect('two suppliers of one variety are asked between', one(stars, {}), 'starj|start');
expect('the only one still to count is meant', one([{ ...stars[0], counted: true }, stars[1]], {}), 'start');
expect('a packet’s size tells the two apart', one(stars, { size: 100 }), 'start');
expect('a year tells them apart where each has its own on record', one([{ ...stars[0], year: 2025 }, { ...stars[1], year: 2026 }], { year: 2025 }), 'starj');
expect('a year tells nothing where one has none on record', one([stars[0], { ...stars[1], year: 2026 }], { year: 2026 }), 'starj|start');

// ── what was said before, and what is said now ──
expect('a new amount takes the old one’s place, and the year stays', T.joined('how', { level: 0.5, year: 2025 }, { number: 130 }), { year: 2025, number: 130 });
expect('the open one is joined to the unopened', T.joined('open', { full: 1, year: 2025 }, { level: 0.5 }), { full: 1, year: 2025, level: 0.5 });
expect('a year told takes back that it can’t be', T.joined('year', { level: 0.5, noYear: true }, { year: 2024 }), { level: 0.5, year: 2024 });
expect('a year that can’t be told takes back the one before', T.joined('year', { year: 2025 }, { noYear: true }), { noYear: true });

expect('an empty open packet leaves the unopened ones', T.left(by('two'), T.joined('open', { full: 1 }, T.hear(at('open', 'two'), 'it’s empty')), SL), { quantity: 50 });
expect('three unopened of a lot of two is asked about', T.left(by('two'), T.joined('full', {}, T.hear(at('full', 'two'), 'three')), SL), { ask: 'far', quantity: 150 });

// ── what she says back ──
const tells = (key, s, after, name = '') => T.tells(by(key), s, { unit: 'seeds', have: 0, onOrder: 0, toSow: 0, ...after }, name).own;
expect('a packet and its verdict', tells('pink', { level: 0.25, year: 2025 }, { lot: { quantity: 1400 }, short: 0, have: 1400, toSow: 300 }, 'Pink Button'), 'Pink Button, a quarter, twenty twenty-five. Plenty.');
expect('what is short, and what is on order', tells('two', { full: 1, level: 0.5 }, { lot: { quantity: 75 }, short: 30, onOrder: 50, have: 75, toSow: 155 }), '75. 30 short, with 50 on order.');
expect('no verdict before every packet of a variety is counted', tells('starj', { level: 0.5 }, { lot: { quantity: 125 }, short: null }, 'Mellow Star, Johnny’s'), 'Mellow Star, Johnny’s, half.');
expect('the suppliers she asks between', T.question({ page: 'which', of: stars, rows }).title, 'Johnny’s or Territorial?');
const day = () => 'January 6', list = (counted, n) => ({ counted, rows: Array(n) }), short = n => Array.from({ length: n }, (_, i) => ({ first: new Date(2027, 0, i ? 20 : 6) })), sums = (...x) => T.sums(...x, day).map(p => p.own || p).join(' ');
expect('the sums of a count that is through', sums(list(9, 9), short(2)), 'That’s all of them. 2 varieties are short, and 1 is for January 6.');
expect('the sums of a part of it say so', sums(list(3, 9), []), '3 of 9 counted. Nothing is short so far.');

// Every fixed sentence is kept on the phone, so that a count goes on with no signal; and it is written for the ear.
const stock = new Set(T.stock());
for (const text of stock) if (!/[.?!]$/.test(text) || /undefined|null|NaN|--|—/.test(text)) fails.push(`"${text}" is no sentence for the ear`);
for (const page of ['full', 'open', 'size', 'how', 'year', 'seeds', 'name', 'end']) for (const part of Object.values(T.question(at(page, 'pink', { just: true }))).filter(x => typeof x === 'string' && /[.]$|\?$/.test(x)))
  if (page !== 'full' && part !== T.question(at(page, 'pink', { just: true })).title && !stock.has(part)) fails.push(`"${part}" isn’t among the sentences kept on the phone`);
of += stock.size;
console.log(JSON.stringify({ passed: of - fails.length, of, failed: fails, finished: true }));
process.exit(fails.length ? 1 : 0);
