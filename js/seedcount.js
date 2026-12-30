/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Count seed (#1261): a list of every packet, each with pictures of how full it is. The grower presses the one that looks like the packet, the row folds
 * and says if there is enough for the season. On a phone it is a page of cards with a number pad; from WIDE on it is a table to type in.
 * js/countvoice.js counts the same list by voice, through `spoken` below: one list, one way to save and one Undo.
 * What a row holds, what a picture is worth and what is saved are js/seedlib.js's ("counting the seed"); this page only shows and asks.
 * The drawings: docs/design/library/rating-board-3/count/.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, SL = root.LRFSeedLib, T = root.LRFThumbs, Parts = root.LRFParts;
  const { $, h, s, clear, num } = UI;
  const wide = root.matchMedia('(min-width: 1000px)');
  const SIZES = [100, 250, 500, 1000];
  const FILTERS = [['all', 'All', () => true], ['sow', 'To sow', r => r.toSow > 0], ['none', 'Nothing entered', r => !r.lot], ['year', 'No year', r => !!r.lot && !r.lot.year && !(r.mark && r.mark.noYear)]];
  const fresh = () => ({ page: 'list', filter: 'all', query: '', again: new Set(), touched: new Set(), full: new Map(), size: new Map(), have: new Set(), wrong: new Map(), became: new Map(), at: new Set(), pad: null, adding: null, steps: [] });
  let ui = fresh(), list = null, back = null, keep = new Map(), shape = '';
  /** Marks for the style sheet and the checks: only those that are so. */
  const marks = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
  const page = () => $('countPage');
  const isOpen = () => !page().hidden;

  // ── words ──
  const dayOf = d => (d ? d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '');
  const amount = (q, unit) => (unit === 'g' ? `${num(q, q > 0 && q < 10 ? 1 : 0)} g` : num(q));
  /** What a row's lot holds, with "About" before an estimate. */
  const holds = r => `${r.lot && r.lot.about === true && Number(r.lot.quantity) > 0 ? 'About ' : ''}${amount(r.lot ? Number(r.lot.quantity) : 0, r.unit)}`;
  const unitWord = unit => (unit === 'g' ? 'Grams' : 'Seeds');
  const lotWeight = r => {
    const said = /^\s*(\d+\s*\/\s*\d+|\d[\d,.]*)\s*(oz|ounces?|lbs?|pounds?|kg|g|grams?)\b/i.exec(r.lot.packLabel || '');
    return said ? `${said[1].replace(/\s/g, '')} ${/^o/i.test(said[2]) ? 'oz' : /^[pl]/i.test(said[2]) ? 'lb' : said[2].toLowerCase().replace(/grams?/, 'g')}` : `${num(r.packet.grams, r.packet.grams < 10 ? 1 : 0)} g`;
  };
  /** The full packet in words: "Packet of 250", "1 oz, about 5,600", "2 packets of 50", "1/4 lb". short: as the table's column has it. */
  function packetWords(r, short) {
    const p = r.packet;
    if (!p) return '';
    const one = p.unit === 'g' ? (p.grams ? lotWeight(r) : amount(p.size, 'g')) : p.grams ? `${lotWeight(r)}, ${short ? '' : 'about '}${num(p.size)}` : num(p.size);
    if (p.packs > 1) return short ? `${p.packs} × ${one}` : `${p.packs} packets of ${one}`;
    return short || p.grams || p.unit === 'g' ? one : `Packet of ${one}`;
  }
  const levelWords = f => ({ 1: 'full', 0.75: 'three quarters left', 0.5: 'half left', 0.25: 'a quarter left', 0: 'none left' })[f];
  const picture = f => ({ 1: 'Full', 0.75: 'Three quarters full', 0.5: 'Half full', 0.25: 'A quarter full', 0: 'None' })[f];
  /** Is there enough: { kind: 'ok' | 'short' | '', lead, rest }. have: what the variety would hold, where that is being typed. */
  function enough(r, have = r.have, ready = !r.open) {
    if (!r.need) return { kind: '', lead: '', rest: `Not in the ${App.planYear()} plan` };
    const due = `${amount(r.toSow, r.need.unit)} to sow, ${dayOf(r.first)}`;
    if (r.need.unit !== r.unit) return { kind: '', lead: '', rest: `${due}. The plan counts it in ${r.need.unit === 'g' ? 'grams' : 'seeds'}` };
    if (!ready) return { kind: '', lead: '', rest: r.counted ? `${due}. ${r.open} more packet${r.open === 1 ? '' : 's'} of it to count` : due };
    const short = r.toSow - have;
    return short > 0 ? { kind: 'short', lead: `${amount(short, r.unit)} short`, rest: due + (r.onOrder ? `. ${amount(r.onOrder, r.unit)} on order` : '') } : { kind: 'ok', lead: 'Enough', rest: due };
  }

  // ── pieces ──
  /** A seed packet from the front, with how much is left in it. */
  function packet(f, height) {
    const y = 20 + 60 * (1 - f);
    return s('svg', { class: 'np-packet', viewBox: '0 0 64 84', width: height * 0.76, height, 'aria-hidden': 'true' }, s('path', { d: 'M5 16 11 4h42l6 12v58a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6Z' }),
      f > 0 ? s('path', { class: 'fill', d: `M8 ${Math.min(y, 74)}h48V74a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4Z` }) : null, s('path', { d: 'M5 16h54' }));
  }
  const thumb = (r, size) => T.el({ varietyId: r.variety ? r.variety.id : '', cropId: r.crop ? r.crop.id : '', color: r.crop && App.state.engine.cropColor(r.crop), label: r.name, size });
  const bar = (share, kind) => h('div.np-level', { dataset: marks({ kind }) }, h('i', { style: { width: `${Math.max(0, Math.min(1, share)) * 100}%` } }));
  /** A row of choices, one pressed. items: [[value, what it shows, its name for a reader], …] */
  const choices = (name, items, chosen, press, { shut, pics } = {}) => h('div.np-pick', { role: 'group', 'aria-label': name, dataset: marks({ pics: pics && '1' }), style: { '--np-n': items.length } },
    items.map(([value, face, label]) => h('button', { type: 'button', 'aria-pressed': String(value === chosen), 'aria-label': label, disabled: !!shut, tabindex: pics && wide.matches ? -1 : null, dataset: { value }, onclick: e => press(value, e.currentTarget) }, face)));
  /** The pictures. base: unopened packets that stand beside the open one. most: a lot of several has its full ones asked before. */
  function pictures(r, p, chosen, press, { base = 0, shut, several } = {}) {
    return choices('What is left', SL.COUNT_LEVELS.filter(f => !several || f < 1).map(f => {
      const holds = SL.packetsHold(p, f), said = f ? amount(holds, p.unit) : 'None';
      return [f, [packet(f, wide.matches ? 32 : 40), wide.matches ? null : said], `${picture(f)}${f ? `, ${said}${p.unit === 'g' ? '' : ' seeds'}` : ''}`];
    }), chosen, (f, at) => press(base + f, at), { shut, pics: true });
  }
  /** How a lot's figure reads as packets: { full, level }, level only where it is exactly a picture's own number. */
  function standing(r) {
    const p = r.packet, q = Number(r.lot.quantity);
    if (!(p.size > 0)) return { full: null, level: q === 0 ? 0 : null };   // nothing says what its packet holds, so no picture stands for its figure
    for (let full = 0; full <= p.packs; full++) for (const f of SL.COUNT_LEVELS) if ((p.packs === 1 ? !full : f < 1) && SL.packetsHold(p, full + f) === q && (f || q === 0 || full)) return { full, level: f };
    return { full: null, level: null };
  }
  const share = r => (r.lot && r.packet.size ? Math.min(1, r.lot.quantity / (r.packet.size * r.packet.packs)) : 0);
  const rowOf = key => list.rows.find(r => r.key === key);

  // ── saving: each press is one step, and one Undo ──
  const top = () => App.state.undo[App.state.undo.length - 1];
  function saved(done) {
    if (done) ui.steps.push(top());
    return done;
  }
  const edit = (r, words, change) => saved(App.editStock(`${r.name}: ${words}`, change, r.name));
  /** when: { year } or { noYear: true } where it was said with the amount, and then it is one step with it. */
  function saveLeft(r, quantity, { size = ui.size.get(r.key), ...when } = {}) {
    const words = `${amount(quantity, r.unit)}${r.unit === 'g' ? '' : ' seeds'} counted`;
    if (r.lot) return edit(r, words, (lib, ctx) => SL.countLot(lib, r.lot.id, { quantity, ...when }, ctx));
    if (!quantity && !size) return edit(r, 'none, counted', (lib, ctx) => SL.countNone(lib, r.key, ctx));
    return addPacket(r, { quantity, packSize: size, ...when });
  }
  function addPacket(r, { quantity, packSize, year, noYear }) {
    let id = '';
    const done = edit(r, `a packet with ${amount(quantity, r.unit)}${r.unit === 'g' ? '' : ' seeds'} added`, (lib, ctx) => {
      const next = SL.countAdd(lib, { key: r.stockKey, unit: r.unit, quantity, packSize, supplier: r.supplier, year }, ctx);
      id = next.lots[next.lots.length - 1].id;
      return noYear ? SL.countLot(next, id, { noYear }, ctx) : next;
    });
    if (done) {
      ui.touched.add(id);
      ui.became.set(r.key, id);
    }
    return done && id;
  }
  const saveYear = (r, year) => edit(r, year ? `packed for ${year}` : 'year can’t be told', (lib, ctx) => SL.countLot(lib, r.lot.id, year ? { year } : { noYear: true }, ctx));
  /** The first row still open from this variety on. */
  function nextOpen(stockKey) {
    const from = list.rows.findIndex(r => r.stockKey === stockKey);
    return [...page().querySelectorAll('[data-row]')].find(el => !el.dataset.done && list.rows.indexOf(rowOf(el.dataset.row)) >= from);
  }
  /** After a press the row folds; the next one's pictures come to where the thumb is. */
  function settle(r, at) {
    const y = at && at.isConnected ? at.getBoundingClientRect().top : null;
    ui.touched.add(r.key);
    ui.again.delete(r.key);
    ui.full.delete(r.key);
    read();
    if (list.rows.length && list.counted === list.rows.length && !ui.query) ui.page = 'end';
    draw();
    if (y == null || wide.matches || ui.page !== 'list') return;
    const next = nextOpen(r.stockKey), strip = next && next.querySelector('.np-pick, .np-pair');
    if (strip) page().querySelector('.np-count-list').scrollTop += strip.getBoundingClientRect().top - y;
  }

  // ── the list ──
  function read() {
    list = SL.countList(App.state.engine, App.inventoryNow(), { today: App.today(), year: App.planYear() });
  }
  const words = r => `${r.name} ${r.crop ? r.crop.name : ''} ${r.supplier}`.toLowerCase();
  const found = () => {
    const q = ui.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return list.rows.filter(r => q.every(w => words(r).includes(w)));
  };
  const shownRows = () => (ui.query.trim() ? found() : list.rows.filter(r => FILTERS.find(f => f[0] === ui.filter)[2](r) || ui.touched.has(r.key)));
  /** A sowing that is due and not ticked would come off this packet a second time if it is ticked after the count (rule 10). */
  function lateLine(r) {
    if (!r.late.length) return null;
    const n = r.late.reduce((k, i) => k + i.amount, 0), first = r.late.reduce((a, b) => (a.start < b.start ? a : b)).start;
    return h('p.np-late', { dataset: { hook: 'count-late' } }, h('span', `${amount(n, r.need.unit)}${r.need.unit === 'g' ? '' : ' seeds'} due ${dayOf(first)} not ticked off. If sown, tick it before you count.`),
      Parts.key('Tasks', () => {
        close();
        root.LRFSowView.openPage('sow');
        root.LRFSowView.show(App.today());
      }, {}));
  }
  const verdict = (r, e = enough(r)) => [e.lead ? h('b', { dataset: { kind: e.kind } }, e.lead) : null, e.lead ? ` ${e.rest}` : e.rest];
  const yearAsk = (r, press) => {
    const y = App.planYear(), now = r.lot.year || (r.mark && r.mark.noYear ? 'no' : null), older = now && now !== 'no' && now < y - 2;
    return [h('p.np-ask', 'Year on the packet'), choices('Year on the packet', [[y, String(y)], [y - 1, String(y - 1)], [y - 2, String(y - 2)], ['old', older ? String(now) : 'Older'], ['no', 'Can’t tell']], older ? 'old' : now, press)];
  };
  function pressYear(r, value, at) {
    if (value === 'old') {
      ui.pad = { key: r.key, what: 'year', text: '', from: ui.page };
      ui.page = 'pad';
      draw();
      return;
    }
    if (saveYear(r, value === 'no' ? null : value)) settle(r, at.parentNode);
  }
  const sizeAsk = (r, sizes) => {
    const now = ui.size.get(r.key), own = now && !sizes.includes(now);
    return [h('p.np-ask', `${unitWord(r.unit)} in a full packet`), choices('A full packet', [...sizes.map(n => [n, num(n)]), ['other', own ? num(now) : 'Other']], own ? 'other' : now, n => {
      if (n === 'other') {
        ui.pad = { key: r.key, what: 'size', text: '', from: ui.page };
        ui.page = 'pad';
      } else ui.size.set(r.key, n);
      draw();
    })];
  };
  const pressLeft = (r, p) => (n, at) => {
    if (saveLeft(r, SL.packetsHold(p, n))) settle(r, at.parentNode);
  };
  /** What an open row asks: the year, a packet's size, the unopened ones, the pictures. */
  function asks(r) {
    if (r.asksYear) return yearAsk(r, (v, at) => pressYear(r, v, at));
    if (!r.lot) {
      if (!ui.have.has(r.key)) return h('div.np-pair', Parts.key('None', e => {
        if (saveLeft(r, 0)) settle(r, e.currentTarget.parentNode);
      }, { look: 'white' }), Parts.key('I have a packet', () => {
        ui.have.add(r.key);
        draw();
      }, { look: 'ink' }));
      const p = { size: ui.size.get(r.key) || 0, unit: r.unit };
      return [sizeAsk(r, SIZES), p.size ? pictures(r, p, null, pressLeft(r, p)) : null];
    }
    const p = r.packet, now = r.counted ? standing(r) : { full: null, level: null };
    if (!(p.size > 0)) return h('p.np-say', 'The size of this packet isn’t known. Press the box and type what is left.');
    if (p.packs === 1) return [pictures(r, p, now.level, pressLeft(r, p)), r.counted ? yearAsk(r, (v, at) => pressYear(r, v, at)) : null];
    const full = ui.full.has(r.key) ? ui.full.get(r.key) : now.full;
    return [h('p.np-ask', 'Unopened packets'), choices('Unopened packets', Array.from({ length: p.packs + 1 }, (_, n) => [n, n ? String(n) : 'None']), full, (n, at) => {
      if (n === p.packs) {
        if (saveLeft(r, SL.packetsHold(p, n))) settle(r, at.parentNode);
        return;
      }
      ui.full.set(r.key, n);
      draw();
    }), h('p.np-ask', 'And one open'), pictures(r, p, full === now.full ? now.level : null, pressLeft(r, p), { base: full || 0, shut: full == null || full === p.packs, several: true }), r.counted ? yearAsk(r, (v, at) => pressYear(r, v, at)) : null];
  }
  /** Two packets of one variety from two suppliers are told apart by them. */
  const from = r => (r.lot && r.supplier && list.rows.some(x => x.stockKey === r.stockKey && x.lot && x.supplier && x.supplier !== r.supplier) ? root.LRFCountTalk.shop(r.supplier) : '');
  const under = r => {
    const shop = from(r), size = packetWords(r);
    return [shop, shop ? size.charAt(0).toLowerCase() + size.slice(1) : size, r.lot && r.lot.year].filter(Boolean).join(', ');
  };
  function card(r) {
    const e = enough(r);
    if (r.counted && !ui.again.has(r.key)) {
      return h('div.np-row', { dataset: marks({ row: r.key, done: '1', at: ui.at.has(r.key) && '1' }) }, h('button.np-row-head', { type: 'button', 'aria-expanded': 'false', onclick: () => {
        ui.again.add(r.key);
        draw();
      } }, thumb(r, 44),
        h('span.np-row-name', h('b', r.name), r.need ? [e.lead ? h('small', { dataset: { kind: e.kind } }, e.lead) : null, h('small', e.rest)] : h('small', under(r))),
        h('span.np-row-left', h('b', r.lot ? holds(r) : 'None'), packet(share(r), 34))), lateLine(r));
    }
    const level = r.asksYear && r.packet.packs === 1 ? standing(r).level : null, typed = r.mark && r.lot, year = ui.filter === 'none' ? '' : dayOf(r.first);
    const head = [thumb(r, 44), h('span.np-row-name', h('b', r.name), h('small', r.lot ? (level != null ? `${[from(r), packetWords(r)].filter(Boolean).join(', ')}, ${levelWords(level)}` : under(r)) : [`${amount(r.toSow, r.unit)} to sow`, year].filter(Boolean).join(', ')))];
    return h('div.np-row', { dataset: marks({ row: r.key, at: ui.at.has(r.key) && '1' }) }, h('div.np-row-top', r.counted ? h('button.np-row-head', { type: 'button', 'aria-expanded': 'true', onclick: () => {
      ui.again.delete(r.key);
      draw();
    } }, head) : h('span.np-row-head', head),
      r.lot || ui.have.has(r.key) ? h('button.np-box', { type: 'button', 'aria-label': `Type what is left of ${r.name}`, dataset: marks({ typed: typed && '1' }), onclick: () => {
        ui.pad = { key: r.key, what: 'left', text: '', weigh: false, from: ui.page };
        ui.page = 'pad';
        draw();
      } }, typed ? holds(r) : unitWord(r.unit)) : null),
    asks(r), r.counted && r.need ? h('p.np-say', verdict(r)) : null, lateLine(r));
  }

  // ── the table, to type in ──
  const typedAs = r => {
    if (!r.mark) return '';
    if (!r.lot) return '0';
    const at = standing(r), part = { 0.75: '3/4', 0.5: '1/2', 0.25: '1/4' }[at.level];
    if (at.level == null || r.lot.quantity === 0) return amount(r.lot.quantity, r.unit);
    return at.level === 1 && r.packet.packs === 1 ? '1/1' : [at.full || '', part || ''].filter(Boolean).join(' ') + (part ? '' : '/1');
  };
  function cell(name, value, save, attrs = {}) {
    const el = h('input.np-cell', { type: 'text', value, autocomplete: 'off', spellcheck: false, 'aria-label': name, ...attrs });
    let was = value;
    const take = () => {
      if (el.value.trim() === was.trim()) return true;
      was = el.value;
      return save(el.value.trim());
    };
    el.addEventListener('change', () => setTimeout(take));   // once the keyboard stands in the next cell: the row is made again, and draw() puts it back there
    el.addEventListener('focus', () => el.select());
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        el.value = was;
        e.stopPropagation();
        return;
      }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const key = el.closest('[data-row]').dataset.row, rows = shownRows(), next = rows[rows.findIndex(r => r.key === key) + 1] || rows.find(r => !r.counted && r.key !== key);   // from the last row, back to the first one still open
      if (take() === false) return;
      focusLeft(attrs.dataset.cell === 'size' && ui.size.get(key) ? key : next && next.key);
    });
    return el;
  }
  const focusLeft = key => {
    const row = key && page().querySelector(`[data-row="${CSS.escape(key)}"]`), size = row && row.querySelector('[data-cell="size"]'), el = size && !size.value && !row.dataset.done ? size : row && row.querySelector('[data-cell="left"]');
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest' });
    }
  };
  function wrong(r, text) {
    if (text) ui.wrong.set(r.key, text);
    else ui.wrong.delete(r.key);
    draw();
    return !text;
  }
  function typeLeft(r, text) {
    if (!text) return true;
    try {
      const said = SL.readLeft(text, r.packet || { size: ui.size.get(r.key) || 0, unit: r.unit, rate: null });
      ui.wrong.delete(r.key);
      if (saveLeft(r, said.quantity)) settle(r);
      return true;
    } catch (error) { return wrong(r, error.message); }
  }
  function typeYear(r, text) {
    if (text === '?' && !r.mark) return wrong(r, 'Say what is left first, then ? for a year you can’t tell.');
    if (text === '?') {
      ui.wrong.delete(r.key);
      if (saveYear(r, null)) settle(r);
      return true;
    }
    if (!/^(19|20)\d\d$/.test(text) || +text > App.planYear() + 1) return wrong(r, 'Type the year on the packet, such as 2025, or ? if you can’t tell.');
    ui.wrong.delete(r.key);
    if (saveYear(r, +text)) settle(r);
    return true;
  }
  function typeSize(r, text) {
    const n = Number(text.replace(/,/g, ''));
    if (text && n === 0) {
      ui.wrong.delete(r.key);
      if (saveLeft(r, 0)) settle(r);
      return true;
    }
    if (!Number.isInteger(n) || n < 1) return wrong(r, 'Type how many seeds a full packet holds, such as 250.');
    ui.size.set(r.key, n);
    return wrong(r, '');
  }
  function line(r) {
    const e = enough(r), p = r.packet || { size: ui.size.get(r.key) || 0, packs: 1, unit: r.unit }, now = r.mark ? (r.lot ? standing(r) : { full: 0, level: 0 }) : { full: null, level: null }, bad = ui.wrong.get(r.key);
    const full = ui.full.has(r.key) ? ui.full.get(r.key) : now.full, known = p.size > 0, several = known && p.packs > 1;
    const pics = pictures(r, p, several && full !== now.full ? null : now.level, (n, at) => {
      if (several && full == null) {
        wrong(r, 'Say how many are unopened first, or type it: 1 1/2 is one unopened and one half.');
        return;
      }
      if (n && !known) {
        wrong(r, r.lot ? 'The size of this packet isn’t known. Type what is left.' : 'Type how much a full packet holds first.');
        return;
      }
      ui.wrong.delete(r.key);
      if (saveLeft(r, SL.packetsHold(p, n))) settle(r, at.parentNode);
    }, { base: full || 0, several, shut: several && full === p.packs });
    const unopened = several ? h('select.np-cell', { 'aria-label': `Unopened packets of ${r.name}`, title: 'Unopened packets', onchange: ev => {
      const n = +ev.target.value;
      if (n === p.packs) {
        if (saveLeft(r, SL.packetsHold(p, n))) settle(r);
      } else {
        ui.full.set(r.key, n);
        ui.wrong.delete(r.key);
        draw();
      }
    } },
      full == null ? h('option', { value: '', selected: true }, '–') : null, Array.from({ length: p.packs + 1 }, (_, n) => h('option', { value: n, selected: n === full }, String(n)))) : null;
    return h('tr', { dataset: marks({ row: r.key, done: r.counted && '1' }) },
      h('td', h('div.np-row-top', thumb(r, 40), h('span.np-row-name', h('b', r.name), h('small', r.lot ? r.supplier || 'No supplier' : 'Nothing entered')))),
      h('td', r.lot ? h('span.np-soft', packetWords(r, true)) : cell(`A full packet of ${r.name}`, p.size ? num(p.size) : '', text => typeSize(r, text), { inputmode: 'numeric', dataset: { cell: 'size' } })),
      h('td', h('div.np-pics', unopened, pics)),
      h('td', cell(`What is left of ${r.name}`, typedAs(r), text => typeLeft(r, text), { dataset: { cell: 'left' }, 'aria-invalid': bad ? 'true' : null })),
      h('td.np-num', r.mark ? holds(r) : ''),
      h('td', r.lot ? cell(`Year on ${r.name}`, r.lot.year ? String(r.lot.year) : r.mark && r.mark.noYear ? '?' : '', text => typeYear(r, text), { inputmode: 'numeric', placeholder: 'Year', dataset: marks({ cell: 'year', asks: r.asksYear && '1' }) }) : null),
      h('td', bad ? h('p.np-wrong', { role: 'alert' }, bad) : [r.counted && e.lead ? bar(r.have / r.toSow, e.kind) : null, h('p', e.lead ? [h('b', { dataset: { kind: e.kind } }, e.lead), ` ${amount(r.have, r.unit)} for ${amount(r.toSow, r.unit)}, ${dayOf(r.first)}${e.kind === 'short' && r.onOrder ? `. ${amount(r.onOrder, r.unit)} on order` : ''}`] : e.rest)], lateLine(r)));
  }
  const HEADS = ['Variety', 'Full packet', 'Press what is left', 'Or type it', 'Amount', 'Year', 'Is there enough?'];

  // ── drawing: a row is made again only when something it shows has changed, so the keyboard stays where it is ──
  const facts = r => JSON.stringify([r.lot && [r.lot.quantity, r.lot.about === true, r.lot.year, r.lot.unit], r.mark, r.toSow, r.first, r.have, r.open, r.onOrder, r.late.length, ui.again.has(r.key), ui.full.get(r.key), ui.size.get(r.key), ui.have.has(r.key), ui.wrong.get(r.key), ui.at.has(r.key), from(r), ui.filter === 'none']);
  function rowNode(r) {
    const now = facts(r), was = keep.get(r.key);
    if (was && was.facts === now) return was.node;
    const node = wide.matches ? line(r) : card(r);
    if (was && was.node.isConnected) was.node.replaceWith(node);
    keep.set(r.key, { facts: now, node });
    return node;
  }
  function rowsInto(host, rows, extra) {
    const now = [wide.matches, ui.filter === 'none', ...rows.map(r => r.key)].join('\n');
    const nodes = rows.map(rowNode);
    if (shape === now && host.childElementCount && !extra) return;
    shape = extra ? '' : now;
    const crops = [];
    rows.forEach((r, i) => {
      const id = r.crop ? r.crop.id : '';
      if (!crops.length || crops[crops.length - 1].id !== id) crops.push({ id, name: r.crop ? r.crop.name : 'No crop', rows: [], nodes: [] });
      crops[crops.length - 1].rows.push(r);
      crops[crops.length - 1].nodes.push(nodes[i]);
    });
    clear(host);
    const none = h('p.np-say', ui.query.trim() ? 'No packet on the list by that name.' : 'Nothing here.');
    if (wide.matches) host.append(h('div.np-table', h('table', h('thead', h('tr', HEADS.map(t => h('th', { scope: 'col' }, t)))), crops.map(c => h('tbody', h('tr.np-crop', h('th', { colspan: HEADS.length, scope: 'rowgroup' }, c.name)), c.nodes))), rows.length ? null : none));
    else if (!rows.length) host.append(h('section.np-count-card', none));
    else for (const c of crops) {
      const first = ui.filter === 'none' && ui.page === 'list' ? c.rows.map(r => r.first).filter(Boolean).sort((a, b) => a - b)[0] : null;
      host.append(h('section.np-count-card', { 'aria-label': c.name }, h('header', h('h3', c.name), first ? h('small', `Sown ${dayOf(first)}`) : null), c.nodes));
    }
    if (extra) host.append(extra);
    else if (rows.length && !ui.query.trim()) host.append(h('div.np-count-end', Parts.key('What is short now', () => {
      ui.page = 'end';
      draw();
    }, { look: 'white' })));
  }

  // ── the pages ──
  const head = (title, note, leave, label, more = null) => h('header.np-top', { dataset: { part: 'head' } }, Parts.key('', leave, { icon: 'close', look: 'white', label }), h('h1', title, note ? h('small', note) : null), more,
    wide.matches ? null : Parts.key('', () => { if (App.undo({ forStep: ui.steps[ui.steps.length - 1] })) ui.steps.pop(); }, { icon: 'undo', look: 'white', label: 'Undo', shut: !ui.steps.length || ui.steps[ui.steps.length - 1] !== top() }));
  const toList = () => {
    ui.page = ui.page === 'find' && list.rows.length && list.counted === list.rows.length ? 'end' : 'list';
    ui.query = '';
    ui.adding = null;
    ui.pad = null;
    draw();
  };
  const progress = () => h('div.np-level', { role: 'progressbar', 'aria-label': 'Counted', 'aria-valuemin': 0, 'aria-valuemax': list.rows.length, 'aria-valuenow': list.counted }, h('i', { style: { width: `${list.rows.length ? list.counted / list.rows.length * 100 : 0}%` } }));
  const filters = () => h('div.np-chips', { dataset: { part: 'chips' }, role: 'group', 'aria-label': 'Which packets' }, FILTERS.map(([id, name, test]) => h('button', { type: 'button', 'aria-pressed': String(ui.filter === id), onclick: () => {
    ui.filter = id;
    ui.touched.clear();
    draw();
    const l = page().querySelector('.np-count-list');
    if (l) l.scrollTop = 0;
  } }, `${name} ${num(list.rows.filter(test).length)}`)));
  const finder = () => {
    const el = h('input', { type: 'search', placeholder: 'Find a packet', 'aria-label': 'Find a packet by variety, crop or supplier', autocomplete: 'off', value: ui.query, dataset: { hook: 'count-find' }, oninput: e => {
      ui.query = e.target.value;
      draw(true);
    } });
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' && wide.matches) {
        e.preventDefault();
        focusLeft((shownRows()[0] || {}).key);
      }
    });
    return h('label.np-find', Parts.icon('find'), el);
  };
  /** The same count by eye: the seed wall, a bin at a time (js/seedwall.js). */
  const byPhoto = () => Parts.key('By photo', () => {
    close();
    root.LRFSeedWall.open();
  }, { look: 'white', hook: 'count-by-photo' });
  const counted = () => `${num(list.counted)} of ${num(list.rows.length)} counted`;
  function listPage() {
    if (wide.matches) return [h('div.np-count-head', h('h1', 'Count seed'), h('div.np-count-so', { dataset: { part: 'so' } }, h('p', counted()), progress()), finder(), byPhoto(), Parts.key('Add a packet', () => startAdding(), { look: 'ink' }), Parts.key('Close', close, { look: 'white' })),
      h('div.np-count-bar', filters(), h('p', 'Type ', h('b', '1/2'), ', ', h('b', '130'), ' or ', h('b', '18 g'), '. ', h('b', 'Enter'), ' goes to the next packet. A year you can’t tell is ', h('b', '?'), '.')), h('div.np-count-list')];
    return [head('Count seed', counted(), close, 'Close', byPhoto()), h('div', { dataset: { part: 'so' } }, progress()), filters(), h('div.np-count-list'),
      h('div.np-count-foot', h('button.np-find', { type: 'button', dataset: { hook: 'count-find' }, onclick: () => {
        ui.page = 'find';
        draw();
        page().querySelector('input').focus();
      } }, Parts.icon('find'), h('span', 'Find', h('span', ' a packet'))), Parts.key('Add one', () => startAdding(), { look: 'ink', big: true }), scoutKey())];
  }
  /** Her key: she counts along, and hears each packet as it is said. */
  function scoutKey() {
    if (!Voice()?.can()) return null;
    const key = Parts.key('Scout', () => Voice().start(), { look: 'white', big: true, label: 'Count with Scout', hook: 'count-scout' });
    key.prepend($('pmark').querySelector('svg').cloneNode(true));
    key.classList.add('np-count-scout');
    return key;
  }
  function findPage() {
    const rows = ui.query.trim() ? found() : [], kinds = new Set(rows.map(r => r.stockKey)).size;
    return [head('Find a packet', rows.length ? `${num(rows.length)} packet${rows.length === 1 ? '' : 's'}, ${kinds} variet${kinds === 1 ? 'y' : 'ies'}` : 'By variety, crop or supplier', toList, 'Back to the list'), finder(), h('div.np-count-list')];
  }
  const findKeys = () => h('div.np-pair', Parts.key('Another packet', () => startAdding(ui.query), { look: 'white' }), Parts.key('Not on the list', () => {
    startAdding(ui.query);
    ui.adding.unknown = true;
    draw();
  }, { look: 'white' }));

  // a packet no row stands for: another of a variety, or one the planner has never heard of
  const live = () => App.state.plan.varieties.filter(v => v && v.active !== false && !v.deleted && !v.stub);
  const seedCrop = c => !!c && (c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed')) === 'seed';
  const unitFor = (v, crop) => {
    const r = v && list.rows.find(x => x.stockKey === 'v:' + v.id);
    return r ? r.unit : crop && crop.micro && App.state.engine.liveSow(crop).how !== 'cells' ? 'g' : 'seeds';
  };
  function startAdding(query = '') {
    ui.adding = { query, varietyId: '', unknown: false, name: '', cropId: '', supplier: '', from: ui.page };
    ui.size.delete('new');
    const hits = query.trim() ? matching(query) : [];
    if (hits.length === 1) ui.adding.varietyId = hits[0].id;
    ui.page = 'add';
    draw();
  }
  function matching(query) {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean), eng = App.state.engine;
    return live().filter(v => {
      const c = eng.crop(v.cropId), text = `${v.name} ${c ? c.name : ''} ${SL.supplierOf(v)}`.toLowerCase();
      return seedCrop(c) && q.every(w => text.includes(w));
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  /** The row a packet being added would be: what sizeAsk and pictures need. */
  function newRow() {
    const a = ui.adding, eng = App.state.engine, variety = a.varietyId ? eng.variety(a.varietyId) : null, crop = eng.crop(variety ? variety.cropId : a.cropId) || null;
    return { key: 'new', stockKey: variety ? 'v:' + variety.id : '', unit: unitFor(variety, crop), variety, crop, name: variety ? variety.name : a.name.trim(), supplier: a.unknown ? a.supplier.trim() : SL.supplierOf(variety), lot: null };
  }
  function keepNew(r, quantity) {
    if (App.isSample()) {
      UI.toast('This is the sample plan. Load your own first.');
      return;
    }
    const packSize = ui.size.get('new');
    let id = '';
    if (r.variety) id = addPacket(r, { quantity, packSize });
    else {
      const block = App.stockBlock();
      if (block) {
        UI.toast(block);
        return;
      }
      const ctx = { now: new Date().toISOString(), uid: App.uid, year: App.planYear(), name: r.name }, inventory = App.inventoryNow();
      let made, after;
      try {
        made = SL.quickLot(App.state.plan, inventory, { name: r.name, cropId: ui.adding.cropId, vendor: r.supplier, year: '', quantity, unit: r.unit }, ctx);
        after = SL.countAdd(inventory, { key: 'v:' + made.variety.id, unit: r.unit, quantity, packSize, supplier: r.supplier || SL.supplierOf(made.variety) }, ctx);
      } catch (error) {
        UI.toast(error.message);
        return;
      }
      const ops = [{ kind: 'inventory', before: App.state.plan.seedInventory || null, after }];
      if (made.added) ops.unshift({ kind: 'variety', before: null, after: made.added });
      if (saved(App.commit(`${r.name}: a packet with ${amount(quantity, r.unit)}${r.unit === 'g' ? '' : ' seeds'} added`, ops, { unchecked: true }))) id = after.lots[after.lots.length - 1].id;
    }
    if (!id) return;
    ui.touched.add(id);
    ui.size.delete('new');
    toList();
    const el = page().querySelector(`[data-row="${CSS.escape(id)}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      if (wide.matches) el.querySelector('[data-cell="year"]').focus();
    }
  }
  function addPage() {
    const a = ui.adding, out = [head(a.unknown ? 'Not on the list' : 'Add a packet', '', toList, 'Back to the list')], r = newRow();
    const field = (name, el) => h('label.np-field', h('span', name), el), crops = App.state.engine.crops().filter(seedCrop).sort((x, y) => x.name.localeCompare(y.name));
    if (!a.unknown && !r.variety) {
      const hits = a.query.trim() ? matching(a.query) : [], host = h('div');
      const box = h('input', { type: 'search', placeholder: 'Variety, crop or supplier', 'aria-label': 'Which variety', autocomplete: 'off', value: a.query, oninput: e => {
        a.query = e.target.value;
        draw(true);
      } });
      host.append(...hits.slice(0, 30).map(v => {
        const c = App.state.engine.crop(v.cropId);
        return h('button.np-row-head', { type: 'button', dataset: { pick: v.id }, onclick: () => {
          a.varietyId = v.id;
          draw();
        } }, thumb({ variety: v, crop: c, name: v.name }, 44), h('span.np-row-name', h('b', v.name), h('small', [c && c.name, SL.supplierOf(v)].filter(Boolean).join(', '))));
      }));
      return [...out, h('label.np-find', Parts.icon('find'), box), h('div.np-count-list', hits.length ? h('section.np-count-card.np-hits', host) : a.query.trim() ? h('section.np-count-card', h('p.np-say', 'No variety by that name.')) : null,
        h('div.np-pair', Parts.key('Not on the list', () => {
          a.unknown = true;
          a.name = a.query;
          draw();
        }, { look: 'white' })))];
    }
    const ready = a.unknown ? !!(a.name.trim() && a.cropId) : true, size = ui.size.get('new'), own = r.variety && list.rows.filter(x => x.stockKey === r.stockKey && x.packet && x.packet.size > 0).map(x => x.packet.size)[0];
    const sizes = own && !SIZES.includes(own) ? [own, ...SIZES.slice(0, 3)] : SIZES, p = { size: size || 0, unit: r.unit };
    const asked = h('div.np-row', a.unknown ? null : h('div.np-row-top', thumb(r, 44), h('span.np-row-name', h('b', r.name), h('small', [r.crop && r.crop.name, r.supplier].filter(Boolean).join(', ')))),
      ready ? [sizeAsk(r, sizes), size ? pictures(r, p, null, n => {
        if (n) keepNew(newRow(), SL.packetsHold(p, n));
        else toList();
      }) : null] : h('p.np-say', 'Name it and choose its crop, then say how full it is.'));
    const type = key => e => {
      const was = !!(a.name.trim() && a.cropId);
      a[key] = e.target.value;
      if (was !== !!(a.name.trim() && a.cropId) || key === 'cropId') draw(true);
    };
    return [...out, h('div.np-count-list', h('section.np-count-card', a.unknown ? h('div.np-fields', field('Variety', h('input', { type: 'text', value: a.name || (a.name = a.query), autocomplete: 'off', dataset: { cell: 'name' }, oninput: type('name') })),
      field('Crop', h('select', { dataset: { cell: 'crop' }, onchange: type('cropId') }, h('option', { value: '' }, 'Choose'), crops.map(c => h('option', { value: c.id, selected: c.id === a.cropId }, c.name)))),
      field('Supplier', h('input', { type: 'text', value: a.supplier, autocomplete: 'off', dataset: { cell: 'supplier' }, oninput: type('supplier') }))) : null, asked))];
  }

  // a number pad, so the phone's own keyboard never covers the packet
  function padPage() {
    const d = ui.pad, r = d.key === 'new' ? newRow() : rowOf(d.key);
    const p = r.packet || { size: ui.size.get(r.key) || 0, unit: r.unit, rate: null }, leave = () => {
      ui.page = d.from;
      ui.pad = null;
      draw();
    };
    const title = d.what === 'year' ? 'Year on the packet' : d.what === 'size' ? `${unitWord(r.unit)} in a full packet` : r.name, note = d.what === 'left' ? packetWords(r) : r.name;
    const grams = d.what === 'left' && (d.weigh || r.unit === 'g');
    let said = null, why = '';
    if (d.text) {
      try {
        if (d.what === 'left') said = SL.readLeft(d.text + (grams ? ' g' : ''), p);
        else if (d.what === 'year' && (!/^(19|20)\d\d$/.test(d.text) || +d.text > App.planYear() + 1)) {
          if (d.text.length >= 4) why = 'That is not a year on a packet.';
        }
        else if (+d.text > 0) said = { quantity: +d.text };
      } catch (error) { why = error.message; }
    }
    const e = said && d.what === 'left' ? enough(r, r.have - (r.lot ? Number(r.lot.quantity) : 0) + said.quantity, r.open <= (r.counted ? 0 : 1)) : null;
    const press = c => {
      if (c === 'back') d.text = d.text.slice(0, -1);
      else if (d.text.length < 9 && (c !== '.' || !d.text.includes('.'))) d.text += c;
      draw();
    };
    const go = () => {
      if (!said) return;
      if (d.what === 'size') {
        ui.size.set(r.key, said.quantity);
        leave();
        return;
      }
      if (!(d.what === 'year' ? saveYear(r, said.quantity) : saveLeft(r, said.quantity))) return;
      ui.page = d.from;
      ui.pad = null;
      settle(r);
      const next = nextOpen(r.stockKey);
      if (next) next.scrollIntoView({ block: 'center' });
    };
    const face = c => h('button', { type: 'button', 'aria-label': c === 'back' ? 'Take the last figure away' : c === '.' ? 'Point' : null, disabled: c === '.' && !grams, dataset: marks({ soft: (c === 'back' || c === '.') && '1' }), onclick: () => press(c) }, c === 'back' ? Parts.icon('rub') : c);
    return [head(title, note, leave, 'Back to the list'), d.what === 'left' && p.rate ? Parts.segment('Count or weigh', [[false, 'Seeds'], [true, 'Weight']], d.weigh, v => {
      d.weigh = v;
      d.text = '';
      draw();
    }) : null,
      h('section.np-count-card.np-pad-said', { 'aria-live': 'polite' }, d.what === 'left' ? packet(said && p.size ? Math.min(1, said.quantity / (p.size * (p.packs || 1))) : 0, 120) : null,
        h('div', h('p.np-pad-figure', d.text || '0', grams ? h('small', ' g') : null), why ? h('p.np-wrong', why) : null, said && said.about ? h('p', h('b', `About ${num(said.quantity)} seeds`)) : null, e ? h('p', verdict(r, e)) : null)),
      h('div.np-pad', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map(face)), Parts.key(d.what === 'size' ? 'Use this size' : 'Save, and next', go, { look: 'go', big: true, shut: !said })];
  }

  function endPage() {
    const { now, before } = SL.countShort(list), all = list.counted === list.rows.length, none = list.rows.filter(r => r.counted && !r.lot).length, lots = list.rows.filter(r => r.lot && r.counted).length;
    const short = now.map(r => {
      const lack = r.toSow - r.have - r.onOrder;
      return h('div.np-row', { dataset: { short: r.stockKey } }, h('div.np-row-top', thumb(r, 44), h('span.np-row-name', h('b', r.name), h('small', `Sown ${dayOf(r.first)}`)), h('span.np-row-lack', h('b', { dataset: { kind: 'short' } }, `${amount(lack, r.unit)} short`), h('small', `${amount(r.have, r.unit)} for ${amount(r.toSow, r.unit)}`), r.onOrder ? h('small', `${amount(r.onOrder, r.unit)} on order`) : null)), bar(r.have / r.toSow, 'short'));
    });
    return [head(all ? `All ${num(list.rows.length)} counted` : counted(), `${num(lots)} packet${lots === 1 ? '' : 's'}, ${num(none)} variet${none === 1 ? 'y' : 'ies'} with none`, close, 'Close'),
      h('div.np-count-list', h('section.np-count-card', h('div.np-count-sum', h('h3', now.length ? `${num(now.length)} variet${now.length === 1 ? 'y is' : 'ies are'} short` : 'Nothing is short'), h('p', `Before the count it was ${num(before)}`), all ? null : h('p', 'Packets not counted yet stand at what was entered before.')), short),
        h('div.np-pair', Parts.key('Back to the list', toList, { look: 'white' }), all ? Parts.key('Start a new count', () => { if (saved(App.editStock('A new seed count', (lib, ctx) => SL.countAgain(lib, ctx)))) {
          ui = { ...fresh(), steps: ui.steps };
          read();
          draw();
        } }, { look: 'white' }) : null)),
      Parts.key('Open the order sheet', () => root.LRFSeeds.openOrder(), { look: 'go', big: true })];
  }

  /** typing: only what follows from the words being typed is drawn, so the box keeps its place in them. */
  function draw(typing) {
    if (!isOpen()) return;
    if (ui.page === 'pad' && ui.pad.key !== 'new' && !rowOf(ui.pad.key)) {
      ui.page = 'list';
      ui.query = '';
      ui.pad = null;
    }   // Undo or another device took its packet away
    const el = page(), was = el.querySelector('.np-count-list'), top = was ? was.scrollTop : 0, same = el.dataset.page === ui.page && el.dataset.wide === String(wide.matches);
    el.dataset.page = ui.page;
    el.dataset.wide = String(wide.matches);
    if (!same) {
      keep = new Map();
      shape = '';
    }
    const at = document.activeElement, cellAt = typing && el.contains(at) ? [at.dataset.cell, at.selectionStart] : null, inRow = el.contains(at) && at.dataset.cell && at.closest('[data-row]'), text = inRow && at.value, isList = ui.page === 'list' || ui.page === 'find';
    const made = { list: listPage, find: findPage, add: addPage, pad: padPage, end: endPage }[ui.page]().filter(Boolean);
    if (!isList || !same) clear(el).append(...made);
    // the list and the box being typed in stay as they are; the parts round them that say how far the count is are put in new
    else for (const part of made.flatMap(n => [...(n.dataset.part ? [n] : []), ...n.querySelectorAll('[data-part]')])) {
      const old = el.querySelector(`[data-part="${part.dataset.part}"]`), held = [...old.querySelectorAll('button')].indexOf(document.activeElement);
      old.replaceWith(part);
      if (held >= 0 && part.querySelectorAll('button')[held]) part.querySelectorAll('button')[held].focus({ preventScroll: true });
    }
    const host = el.querySelector('.np-count-list');
    if (ui.page === 'list') rowsInto(host, shownRows());
    if (ui.page === 'find') rowsInto(host, ui.query.trim() ? found() : [], ui.query.trim() ? findKeys() : h('div'));
    if (host && same) host.scrollTop = top;
    if (!same && !el.contains(document.activeElement)) el.focus({ preventScroll: true });   // a page that takes another's place keeps the keyboard
    if (inRow && !at.isConnected) {
      const key = inRow.dataset.row, put = [key, ui.became.get(key)].map(k => k && el.querySelector(`[data-row="${CSS.escape(k)}"] [data-cell="${at.dataset.cell}"]`)).find(Boolean);
      if (put) {
        put.focus({ preventScroll: true });
        if (ui.wrong.has(key) && at.dataset.cell === 'left') {
          put.value = text;
          put.select();
        }
      }
    }
    if (cellAt && !el.contains(document.activeElement)) {
      const box = cellAt[0] ? el.querySelector(`[data-cell="${cellAt[0]}"]`) : el.querySelector('input');
      if (box) {
        box.focus();
        if (cellAt[1] != null && box.setSelectionRange) box.setSelectionRange(cellAt[1], cellAt[1]);
      }
    }
    Voice()?.drawn();
  }

  // ── by voice ──
  const Voice = () => root.LRFCountVoice;
  /** What js/countvoice.js may do on this page. Every press of its own does the same. */
  const spoken = {
    page: () => ui.page,
    list: () => list,
    size: key => ui.size.get(key) || 0,
    /** The rows as they stand on screen, for the next one is the next the grower sees. */
    shown: () => (ui.page === 'list' ? shownRows() : list.rows),
    dayOf,
    /** Outline these rows, and bring the first of them into sight. */
    show(keys) {
      const all = new Set(shownRows().map(r => r.key));
      ui.at = new Set(keys);
      for (const key of keys) if (!all.has(key)) ui.touched.add(key);
      if (ui.page !== 'list') toList();
      else draw();
      const el = keys.length && page().querySelector('[data-at]');
      if (el) el.scrollIntoView({ block: 'center', behavior: root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
    /** Keep what was said of a row: { quantity, size, year, noYear }, a year alone where no quantity is given. Its key once it is saved, else ''. */
    save(key, { quantity, size, year, noYear }) {
      const r = rowOf(key), when = year ? { year } : noYear ? { noYear } : {};
      if (!r || !(quantity == null ? saveYear(r, year || null) : saveLeft(r, quantity, { size: quantity ? size : 0, ...when }))) return '';
      settle(r);
      const now = [key, ui.became.get(key)].find(k => k && rowOf(k));
      return now || '';
    },
    /** Take the last step of this count back: 'done', 'none' where there is none, or 'later' where something else was changed since. */
    undo() {
      const step = ui.steps.at(-1);
      if (!step) return 'none';
      if (step !== top() || !App.undo({ forStep: step, quiet: true })) return 'later';
      ui.steps.pop();
      return 'done';
    },
    type(key, what) {
      ui.pad = { key, what, text: '', weigh: false, from: 'list' };
      ui.page = 'pad';
      draw();
    },
    end() {
      ui.at = new Set();
      ui.page = 'end';
      draw();
    },
    order: () => root.LRFSeeds.openOrder(),
    left() {
      ui.at = new Set();
      draw();
    }
  };

  // ── opening and leaving ──
  const behind = () => [document.querySelector('.work'), $('phoneBar'), $('morePage'), ...(document.body.classList.contains('phone') ? [document.querySelector('header.np-bar')] : [])];
  function fit() {
    const bar = document.querySelector('header.np-bar');
    page().style.top = document.body.classList.contains('phone') ? '0' : `${Math.round(bar.getBoundingClientRect().bottom)}px`;
  }
  function open() {
    const start = () => {
      ui = fresh();
      back = document.activeElement;
      keep = new Map();
      shape = '';
      page().hidden = false;
      for (const el of behind()) el.inert = true;
      fit();
      read();
      if (list.rows.length && list.counted === list.rows.length) ui.page = 'end';
      draw();
      const first = wide.matches && ui.page === 'list' ? (shownRows().find(r => !r.counted) || {}).key : '';
      if (first) focusLeft(first);
      else page().querySelector('button').focus({ preventScroll: true });
    };
    const block = App.stockBlock();
    if (!block) start();
    else App.loadInventory().then(() => {
      const still = App.stockBlock();
      if (still) UI.toast(still);
      else start();
    }).catch(() => UI.toast(block));
  }
  function close() {
    if (!isOpen()) return;
    Voice()?.close();
    page().hidden = true;
    clear(page());
    delete page().dataset.page;   // the next opening draws the whole page: there is no list left to keep
    for (const el of [...behind(), document.querySelector('header.np-bar')]) el.inert = false;
    // the page behind is drawn again as packets are counted: the key that opened this is found by its id
    const to = back && (back.isConnected ? back : back.id && $(back.id));
    if (to) to.focus({ preventScroll: true });
  }
  function init() {
    const again = () => {
      if (isOpen()) {
        read();
        draw();
      }
    };
    App.on('plan', again);
    App.on('view', close);
    for (const b of document.querySelectorAll('header.np-bar [data-view-btn]')) b.addEventListener('click', close);
    wide.addEventListener('change', () => {
      if (isOpen()) {
        Voice()?.close();                              // the table is typed in: she counts along on the cards
        fit();
        if (ui.page === 'find' || (ui.page === 'pad' && ui.pad.from !== 'add')) toList();
        else draw();
      }
    });
    root.addEventListener('resize', () => {
      if (isOpen()) fit();
    });
    page().addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (ui.page === 'list' || ui.page === 'end') close();
      else toList();
    });
  }
  root.LRFSeedCount = { init, open, close, behind, SIZES, packet, choices, spoken };
})(window);
