/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — an empty stretch of the Forecast, pressed (#1281; the kept drawing is
 * docs/design/library/rating-board-3/round-3/fc3.webp).
 *
 * The card says which weeks have nothing and offers at most two plantings that would fill them: a bed that is open, a sowing
 * date and what it gives. The one picked is drawn dashed in the table, week by week. One press opens Successions with it filled
 * in; nothing is planted before Add is pressed there. What to offer is worked out by LRFSuccession.fillGap.
 *
 * A gap of three weeks or more is also written in its row ("16 weeks none"). "On purpose, hide it" takes that away: it is kept with
 * the plan (lrfNext.gapsHidden: { "<the row's key>|<first day>": "<last day>" }) and holds for as long as the gap lies inside those days.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const E = root.LRFEngine;
  const S = root.LRFSuccession;
  const F = root.LRFForecast;
  const { h, clear, num } = UI;
  const WRITTEN = 3;   // a gap of so many weeks is written in its row
  const EPS = 1e-9;
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

  // ── words ──
  const date = d => `${LONG[d.getMonth()]} ${d.getDate()}`;
  const dates = (a, b) => (a.getMonth() === b.getMonth() ? `${date(a)} to ${b.getDate()}` : `${date(a)} to ${date(b)}`);
  const count = n => COUNT[n] || num(n);
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
  const part = d => `${d.getDate() <= 10 ? 'early' : d.getDate() <= 20 ? 'mid' : 'late'} ${LONG[d.getMonth()]}`;
  const COUNTED = /(bean|beet|carrot|cucumber|eggplant|flower|leek|melon|onion|parsnip|pea|pepper|pumpkin|scallion|shallot|snapdragon|turnip|dahlia|zinnia|marigold|strawflower)$/i;
  /** A crop's name in the middle of a sentence, as more than one where it is counted: "radishes", "bush beans", "kale". */
  function many(name) {
    const at = name.search(/[(,·]/);
    const head = (at < 0 ? name : name.slice(0, at)).trim();
    const tail = at < 0 ? '' : name.slice(at).trim();
    const low = head.charAt(0).toLowerCase() + head.slice(1);
    const more = /(radish|tomato|potato)$/i.test(low) ? low + 'es' : COUNTED.test(low) ? low + 's' : low;
    return more + (tail ? (/^,/.test(tail) ? '' : ' ') + tail : '');
  }

  // ── the stretch ──
  const hiddenNow = () => (App.state.plan.lrfNext || {}).gapsHidden || {};
  /** The days kept for this row as empty on purpose that hold a gap: the record's key, or ''. */
  function hiddenKey(row, gap) {
    const from = E.d2s(gap.start);
    const to = E.d2s(gap.end);
    const kept = hiddenNow();
    return Object.keys(kept).find(key => {
      const day = key.slice(row.key.length + 1);
      return key.startsWith(row.key + '|') && /^\d{4}-\d\d-\d\d$/.test(day) && day <= from && String(kept[key]) >= to;
    }) || '';
  }
  /** The gaps written in a crop's row: three weeks or more with nothing between two pickings, less those hidden on purpose. */
  const written = (model, row) => F.gaps(model, [row]).filter(g => g.weeks >= WRITTEN && !hiddenKey(row, g));
  /** The empty stretch a week lies in: before a crop's first picking, between two, or after its last. Null where something is to sell. */
  function stretch(model, row, col) {
    if (F.sum(row.days, col.i0, col.i1) > EPS) {
      return null;
    }
    const season = F.season(model, [row]);
    if (!season) {
      return null;
    }
    const weeks = F.periods(model, 'week');
    const first = weeks.find(c => c.i1 >= season.i0);
    const last = weeks.find(c => c.i1 >= season.i1);
    if (col.i1 < first.i0) {
      return { where: 'before', start: model.start, end: E.addDays(first.start, -1), next: first.start, weeks: weeks.indexOf(first) };
    }
    if (col.i0 > last.i1) {
      return { where: 'after', start: E.addDays(last.end, 1), end: model.date(model.days - 1), was: last.end, weeks: weeks.length - 1 - weeks.indexOf(last) };
    }
    const gap = F.gaps(model, [row]).find(g => g.i0 <= col.i0 && col.i1 <= g.i1);
    return gap ? { where: 'between', ...gap } : null;
  }

  // ── the card ──
  // open: { ask, model, gap, box, result, at (which offer is picked), anyway }
  let open = null;
  function close() {
    if (!open) {
      return;
    }
    unpaint();
    open.box.remove();
    document.getElementById('hvWrap').removeAttribute('data-gap-open');
    open = null;
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
    root.removeEventListener('resize', place);
    document.removeEventListener('scroll', place, true);
  }
  function away(e) {
    if (open && !open.box.contains(e.target)) {
      close();
    }
  }
  function key(e) {
    if (e.key === 'Escape' && open && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }
  const picked = () => (open && open.result ? open.result.list[open.at] || null : null);
  const rowOf = () => open.ask.cell.closest('tr');

  /** The picked one's weeks, dashed: in the crop's own row where it has nothing, or in a row of its own under it for another crop. */
  function paint() {
    unpaint();
    const tr = rowOf();
    const offer = picked();
    tr.classList.add('hv-picked');
    if (!offer) {
      return;
    }
    const at = new Map(offer.weeks.map(c => [E.d2s(c.start), c]));
    const dash = (cells) => cells.forEach((td, i) => {
      td.classList.add('hv-dash');
      td.classList.toggle('first', i === 0 || cells[i - 1].nextElementSibling !== td);
      td.classList.toggle('last', i === cells.length - 1 || td.nextElementSibling !== cells[i + 1]);
      td.textContent = open.ask.say(at.get(td.dataset.from).n, offer);
    });
    const cells = [...tr.querySelectorAll('td.hv-c')];
    if (!open.result.others) {
      dash(cells.filter(td => at.has(td.dataset.from) && !td.textContent));
      tr.classList.add('hv-filled');
      return;
    }
    const name = h('td.hv-name', offer.crop.name);
    const total = h('td.hv-total', '+' + open.ask.total(offer));
    const own = cells.map(td => {
      const copy = h('td.hv-c.zero', { dataset: { from: td.dataset.from } });
      copy.classList.toggle('band', td.classList.contains('band'));
      copy.classList.toggle('now', td.classList.contains('now'));
      return copy;
    });
    const line = h('tr.hv-ghost', { dataset: { hook: 'gap-row', crop: offer.crop.id } }, name, total, own);
    let after = tr;
    while (after.nextElementSibling && after.nextElementSibling.classList.contains('hv-var')) {
      after = after.nextElementSibling;
    }
    after.after(line);
    dash(own.filter(td => at.has(td.dataset.from)));
  }
  function unpaint() {
    const table = document.getElementById('hvTable');
    if (!table) {
      return;
    }
    for (const line of table.querySelectorAll('tr.hv-ghost')) {
      line.remove();
    }
    for (const td of table.querySelectorAll('td.hv-dash')) {
      td.classList.remove('hv-dash', 'first', 'last');
      td.textContent = '';
    }
    for (const tr of table.querySelectorAll('tr.hv-picked')) {
      tr.classList.remove('hv-picked', 'hv-filled');
    }
  }
  /** Under the row, or over it where there is no room under it; its point on the week pressed. On a phone it is a sheet at the foot. */
  function place() {
    if (!open) {
      return;
    }
    const box = open.box;
    const ghost = document.querySelector('#hvTable tr.hv-ghost');
    const top = open.ask.cell.getBoundingClientRect();
    const bottom = (ghost || open.ask.cell).getBoundingClientRect().bottom;
    const phone = root.innerWidth <= 700;
    box.classList.toggle('foot', phone);
    document.getElementById('hvWrap').toggleAttribute('data-gap-open', phone);
    if (phone) {
      box.style.left = box.style.top = '';
      return;
    }
    const wide = box.offsetWidth;
    const high = box.offsetHeight;
    const middle = top.left + top.width / 2;
    const left = Math.max(12, Math.min(middle - 170, root.innerWidth - wide - 12));
    const under = bottom + 12 + high <= root.innerHeight - 8 || top.top - 12 - high < 8 && root.innerHeight - bottom > top.top;
    box.classList.toggle('over', !under);
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(under ? Math.min(bottom + 12, root.innerHeight - high - 8) : Math.max(8, top.top - 12 - high)) + 'px';
    box.style.setProperty('--point', Math.round(Math.max(24, Math.min(middle - left, wide - 24))) + 'px');
  }
  /** On a phone the sheet covers the foot of the page: the row pressed is brought over it, so that the dashed weeks are seen. */
  function reveal() {
    if (root.innerWidth > 700) {
      return;
    }
    const low = () => (document.querySelector('#hvTable tr.hv-ghost') || open.ask.cell).getBoundingClientRect().bottom;
    const table = document.getElementById('hvScroll');
    const page = table.closest('.view-harvest');
    table.scrollTop += Math.max(0, low() + 40 - table.getBoundingClientRect().bottom);   // clear of the revenue line at the table's foot
    if (page) {
      page.scrollTop += Math.max(0, low() + 12 - open.box.getBoundingClientRect().top);
    }
  }

  function title(gap, name) {
    if (gap.where === 'before') {
      return `No ${many(name)} before ${date(gap.next)}`;
    }
    return gap.where === 'after' ? `No more ${many(name)} after ${date(gap.was)}` : `No ${many(name)}, ${dates(gap.start, gap.end)}`;
  }
  /** The line under the title: what the offers come to, or why there is none. */
  function says() {
    const { gap, result, ask } = open;
    const crop = ask.eng.crop(ask.row.cropId);
    if (!open.fits) {
      return `${ask.row.name} is not sown into an open bed, so nothing is suggested.`;
    }
    if (!result) {
      return 'Looking at the open beds…';
    }
    const offers = result.list;
    if (result.others) {
      return `A cool-season crop. ${offers.length > 1 ? 'These suit the summer weeks better:' : offers.length ? 'This suits the summer weeks better:' : 'No other crop with a yield of its own fits these weeks in an open bed.'}`;
    }
    if (!offers.length) {
      return result.unset ? `${crop.name} has no yield of its own for the beds open then. Set it on Crop data.`
        : gap.where === 'between' ? 'No open bed and sowing date gives any in these weeks.' : gap.where === 'before' ? 'No open bed and sowing date gives any before then.' : 'No open bed and sowing date gives any after that.';
    }
    if (gap.where === 'after') {
      const { weeks } = offers[open.at];
      return E.dayDiff(weeks[0].start, gap.was) > 1 ? `One more sowing would bring it back from ${part(weeks[0].start)} to ${part(weeks.at(-1).end)}.` : `One more sowing would carry it to ${part(weeks.at(-1).end)}.`;
    }
    if (gap.where === 'before') {
      return `One earlier sowing would bring it in from ${part(offers[open.at].weeks[0].start)}.`;
    }
    const fills = Math.max(...offers.map(x => x.here));
    const weeks = gap.weeks === 1 ? 'the week' : fills >= gap.weeks ? `all ${count(gap.weeks)} weeks` : `${count(fills)} of the ${count(gap.weeks)} weeks`;
    return `${capital(count(offers.length))} open bed${offers.length === 1 ? '' : 's'} would fill ${weeks}.`;
  }
  const feet = x => `${num(x.ft, 1)}\u00a0ft`;
  const bedName = x => `${x.garden.name} ${x.bed.bed}`;
  /** When it is sown, where or how long the bed has been free, and what is against it. */
  function when(x, others) {
    const out = [];
    const start = x.r.sow ? `Sow ${date(x.r.sow)}, plant out ${date(x.r.field)}` : `Sow ${date(x.r.field)}`;
    if (others) {
      out.push(`${start}, ${bedName(x)}, ${feet(x)}`);
    } else {
      out.push(start);
      if (!x.r.sow) {
        out.push(x.opening.after ? `Free from ${date(x.opening.from)}` : x.opening.before ? `Open until ${date(x.opening.to)}` : 'Open all season');
      }
    }
    if (x.frost) {
      out.push(x.cut ? 'The first frost cuts it short' : 'It meets a frost date');
    }
    if (x.summer) {
      out.push('Part of it falls in its summer gap');
    }
    if (x.rotation) {
      out.push('Follows its own family');
    }
    return out.join('. ');
  }
  function offerRow(x, i) {
    const { ask, result, gap } = open;
    const long = x.weeks.length > x.here || gap.where !== 'between';
    const price = x.worth >= 0.5 ? ask.money(x.worth) : 'No price';
    return h('label.gap-offer', { dataset: { hook: 'gap-offer', crop: x.crop.id, bed: x.bed.id, date: x.p.date, ft: String(x.ft), units: String(x.units), worth: String(x.worth) } },
      h('input', { type: 'radio', name: 'gapOffer', checked: i === open.at, onchange: () => pick(i) }),
      result.others ? root.LRFThumbs.el({ cropId: x.crop.id, color: ask.eng.cropColor(x.crop), label: x.crop.name, size: 40 }) : null,
      h('span.gap-what', h('b', result.others ? x.crop.name : `${bedName(x)}, ${feet(x)}`), h('small', when(x, result.others))),
      h('span.gap-gives', h('b', ask.amount(x)), h('small', x.weeks.length === 1 ? 'in one week' : `${ask.week(x)} a week${long ? `, ${num(x.weeks.length)} weeks` : ''}`)),
      h('b.gap-worth', price));
  }
  function pick(i) {
    open.at = i;
    open.box.querySelector('.gap-says').textContent = says();
    paint();
    place();
  }
  const quiet = (dataset, text, run, help) => h('button.gap-quiet', { type: 'button', title: help || null, dataset, onclick: run }, text);
  function draw() {
    const { ask, gap, box, result } = open;
    const leave = run => () => {
      close();
      run();
    };
    const offers = result ? result.list : [];
    const kept = gap.where === 'between' ? hiddenKey(ask.row, gap) : '';
    const hide = gap.where !== 'between' || gap.weeks < WRITTEN ? null
      : kept ? quiet({ hook: 'gap-show' }, 'Show the gap again', () => setHidden(null, kept), 'It was hidden as on purpose') : quiet({ hook: 'gap-hide' }, 'On purpose, hide it', () => setHidden(gap, ''), 'The row stops saying how many weeks have none');
    // the week's own window, which an empty week opened before this card stood here
    const phone = root.innerWidth <= 700;
    const week = quiet({ hook: 'gap-week' }, ask.weekSays, leave(ask.week1), 'Its sales target, buyer demand and openings');
    clear(box);
    UI.add(box,
      h('div.gap-head',
        root.LRFThumbs.el({ cropId: ask.row.cropId, color: ask.row.color, label: ask.row.name, size: 40 }),
        h('div', h('h3', { id: 'gapTitle' }, title(gap, ask.row.name)), h('p.gap-says', { role: 'status', dataset: { hook: 'gap-says' } }, says())),
        phone ? null : week,
        h('button.gap-x', { type: 'button', 'aria-label': 'Close', onclick: close }, '×')),
      offers.length ? h('div.gap-offers', { role: 'radiogroup', 'aria-labelledby': 'gapTitle' }, offers.map(offerRow)) : null,
      h('div.gap-foot',
        offers.length ? h('button.gap-plan', { type: 'button', dataset: { hook: 'gap-plan' }, onclick: () => {
          const { focus } = picked();
          close();
          App.openAhead(focus);
        } }, 'Plan it in Successions') : null,
        result && result.others ? quiet({ hook: 'gap-anyway' }, `${capital(many(ask.row.name))} anyway`, () => work(true)) : null,
        result && result.unset ? quiet({ hook: 'gap-yield' }, 'Open Crop data', leave(() => root.LRFCropView.open(ask.row.cropId))) : null,
        quiet({ hook: 'gap-beds' }, 'All open beds', leave(ask.beds)),
        phone ? week : null,
        h('span.grow'), hide));
    paint();
    place();
  }
  function setHidden(gap, old) {
    const row = open.ask.row;
    const next = { ...hiddenNow() };
    if (old) {
      delete next[old];
    } else {
      next[`${row.key}|${E.d2s(gap.start)}`] = E.d2s(gap.end);
    }
    close();
    if (App.setOwn('gapsHidden', Object.keys(next).length ? next : null, old ? `Show the weeks with no ${row.name}` : `Hide the weeks with no ${row.name}`)) {
      UI.toast(old ? `${row.name}: the gap is shown again.` : `${row.name}: the gap is hidden.`, { label: 'Undo', run: App.undo });
    }
  }
  /**
   * The days to look at. Before a crop's first picking or after its last: the eight weeks beside its harvest, and as far as the week
   * pressed; then, where nothing fits those, the whole of the stretch. Between two pickings: the gap.
   */
  function reach(gap, col) {
    const whole = { from: gap.start, to: gap.end };
    if (gap.where === 'between') {
      return [whole];
    }
    const eight = gap.where === 'after' ? E.addDays(gap.start, 55) : E.addDays(gap.end, -55);
    const near = gap.where === 'after' ? { from: gap.start, to: eight > col.end ? eight : col.end } : { from: eight < col.start ? eight : col.start, to: gap.end };
    return near.from <= gap.start && near.to >= gap.end ? [whole] : [near, whole];
  }
  /** Work the offers out a step at a time, so that the page answers meanwhile; a card closed or asked again leaves the old work. */
  function work(anyway) {
    const me = open;
    const { ask, gap } = me;
    me.result = null;
    me.at = 0;
    me.job = (me.job || 0) + 1;
    const job = me.job;
    draw();
    me.box.focus({ preventScroll: true });
    if (!me.fits) {
      return;
    }
    const eng = ask.eng;
    const shows = App.shows(eng);
    const openings = S.openings(eng, { empty: true }).filter(o => shows.bed(o.bed));
    const spans = reach(gap, ask.col);
    const look = span => S.fillGap(eng, { row: ask.row, model: ask.model, ...span, openings, use: ask.use, today: App.today(), near: gap.where, anyway });
    let steps = look(spans.shift());
    const go = () => {
      if (open !== me || me.job !== job) {
        return;
      }
      const step = steps.next();
      if (!step.done) {
        root.setTimeout(go, 0);
        return;
      }
      if (!step.value.list.length && !step.value.others && spans.length) {
        steps = look(spans.shift());
        root.setTimeout(go, 0);
        return;
      }
      me.result = step.value;
      draw();
      reveal();
    };
    root.setTimeout(go, 0);
  }
  /**
   * Open the card on a week of a crop's row with nothing to sell. ask: { eng, model, use, row, col, cell (pressed), say(n, offer), total(offer),
   * amount(offer), week(offer), money(n), weekSays, week1(), beds() }. False where the week has something, so the page answers as ever.
   */
  function show(ask) {
    const gap = stretch(ask.model, ask.row, ask.col);
    if (!gap) {
      return false;
    }
    close();
    const box = h('section.gap-card', { role: 'dialog', tabindex: -1, 'aria-labelledby': 'gapTitle', dataset: { hook: 'gap-card', where: gap.where } });
    const crop = ask.eng.crop(ask.row.cropId);
    open = { ask, gap, box, result: null, at: 0, fits: S.candidates(ask.eng, false).includes(crop) };
    document.body.append(box);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    root.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    work(false);
    return true;
  }
  root.LRFGapCard = { show, close, written, stretch, many, state: () => open };
})(window);
