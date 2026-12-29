/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the season ribbon, under the Timeline. (The Map's own strip is js/mappage.js.)
 *
 * The planning date drives everything: a dropped crop is planted on that day.
 * The ribbon is the date control, drawn over a chart
 * of how full the farm is week by week, with the frost dates marked.
 *
 * "Season…" on the ribbon opens the farm's dates (the two frost dates and the three days that bound
 * planting in open ground): the one place they are changed, with what a change does shown first.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine;
  const { s, h, clear } = UI;
  const $ = UI.$;
  let playing = null;

  const yearStart = () => new Date(App.planYear(), 0, 1);
  const yearDays = () => E.dayDiff(new Date(App.planYear(), 11, 31), yearStart()) + 1;
  const pct = d => (E.dayDiff(d, yearStart()) + 0.5) / yearDays() * 100;

  /** Share of growing spaces holding a crop, sampled weekly. */
  function occupancy() {
    const eng = App.state.engine;
    const shows = App.shows(eng);
    const spaces = App.state.plan.beds.filter(b => b.active !== false && !eng.isPool(b) && shows.bed(b) && (eng.gardenOf(b) || {}).active !== false && shows.garden(eng.gardenOf(b)));
    const out = [];
    for (let d = yearStart(), i = 0; i < 53; i++, d = E.addDays(d, 7)) {
      if (d.getFullYear() !== App.planYear()) break;
      let used = 0;
      for (const b of spaces) if (eng.cropsAt(b.id, d).length) used++;
      out.push({ d, share: spaces.length ? used / spaces.length : 0, used });
    }
    return out;
  }

  function drawChart() {
    if (!App.state.ready) return;
    const svg = clear($('seasonChart')), marks = clear($('seasonMarks')), W = 1000, H = 100, year = App.planYear();
    const series = occupancy(), x = d => (E.dayDiff(d, yearStart()) + 0.5) / yearDays() * W, y = v => H - 6 - v * (H - 14);
    if (series.length) {
      const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)} ${y(p.share).toFixed(1)}`).join(' ');
      svg.append(s('path.season-area', { d: `${line} L${x(series[series.length - 1].d).toFixed(1)} ${H} L${x(series[0].d).toFixed(1)} ${H} Z` }),
        s('path.season-line', { d: line, 'vector-effect': 'non-scaling-stroke' }));
    }
    for (let m = 0; m < 12; m++) {
      const first = new Date(year, m, 1);
      marks.append(h('span.season-month', { title: UI.MONTHS[m], dataset: { full: UI.MONTHS[m] }, style: { left: (E.dayDiff(first, yearStart()) / yearDays() * 100) + '%' } }, UI.MONTHS[m]));
    }
    const frost = App.state.engine.frostDates(year);
    for (const [d, label] of [[frost.last, 'last frost'], [frost.first, 'first frost']]) {
      if (E.validDate(d)) marks.append(h('span.season-frost' + (label === 'last frost' ? '.before' : ''), { dataset: { side: label === 'last frost' ? 'before' : 'after' }, style: { left: pct(d) + '%' }, title: `${label}: ${UI.day(d)}` }, h('i'), h('b', label)));
    }
    const peak = series.reduce((a, p) => p.share > a.share ? p : a, { share: 0 });
    // in three parts, so a narrow strip can drop the middle and keep "Peak 94%" over "week of Jun 18"
    const say = clear($('seasonPeak'));
    if (peak.share) say.append(h('span', `Peak ${Math.round(peak.share * 100)}%`), h('span.mid', ' of spaces planted,'), h('span', ` week of ${UI.day(peak.d)}`)); else say.textContent = 'No plantings yet';
    say.title = peak.share ? `Peak ${Math.round(peak.share * 100)}% of spaces planted, week of ${UI.day(peak.d)}` : '';
    fit();
  }

  /**
   * The strip follows the room it has. In a narrow column the track drops under the date and takes the full
   * width, where its months stay readable; a frost label that would run off the end reads from the other side.
   */
  function fit() {
    const foot = document.querySelector('footer.season');
    const w = foot ? foot.clientWidth : 0;
    if (!w) return;
    foot.classList.toggle('stacked', w < 900 && w >= 600);
    foot.classList.toggle('slim', w < 600);
    // beside the date and its buttons the peak has what room is left: it drops its week, then itself, sooner than be cut off
    const peak = $('seasonPeak');
    foot.classList.remove('short', 'tight', 'bare');
    const over = () => peak.scrollWidth > peak.clientWidth + 1;
    // under the track, beside the buttons, the line keeps to one: it drops "of spaces planted", then its week, then itself
    if (!foot.classList.contains('stacked') && !foot.classList.contains('slim') && over()) foot.classList.add('short');
    if ((foot.classList.contains('stacked') || foot.classList.contains('short')) && over()) { foot.classList.add('tight'); if (over()) foot.classList.add('bare'); }
    const track = $('seasonMarks').clientWidth;
    // where a month has under 30 px its name is its first letter, so twelve names never run into each other
    for (const el of document.querySelectorAll('.season-month')) el.textContent = track / 12 < 30 ? el.dataset.full.charAt(0) : el.dataset.full;
    for (const el of document.querySelectorAll('.season-frost')) el.classList.toggle('before', el.dataset.side === 'before' || track * (1 - parseFloat(el.style.left) / 100) < el.offsetWidth + 6);
  }

  function drawDate() {
    if (!App.state.ready) return;
    const d = App.state.date;
    $('dateBig').textContent = UI.day(d);
    $('dateSub').textContent = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]} · week ${UI.isoWeek(d)} · ${d.getFullYear()}`;
    const range = $('dateRange');
    range.max = yearDays() - 1; range.value = E.dayDiff(d, yearStart());
    range.setAttribute('aria-valuetext', UI.dayLong(d));
    $('seasonCursor').style.left = pct(d) + '%';
  }

  function stop() { clearInterval(playing); playing = null; $('datePlay').setAttribute('aria-pressed', 'false'); $('datePlay').textContent = 'Play season'; }
  function play() {
    if (playing) { stop(); return; }
    if (E.dayDiff(new Date(App.planYear(), 11, 31), App.state.date) < 7) App.setDate(new Date(App.planYear(), 2, 1));
    $('datePlay').setAttribute('aria-pressed', 'true'); $('datePlay').textContent = 'Pause';
    playing = setInterval(() => {
      const next = E.addDays(App.state.date, 7);
      if (next.getFullYear() !== App.planYear()) { stop(); return; }
      App.setDate(next);
    }, 380);
  }

  /** What one of the farm's dates does, in words that name no part of the planner that is switched off. */
  function does(f) {
    const sh = App.shows(), moved = [sh.crates && 'Crates', sh.towers && 'towers'].filter(Boolean);
    if (f.key !== 'frostLast' || sh.all) return f.does;
    return `A frost-tender crop set out in ground open to frost before it is marked, not stopped.${moved.length ? ` ${moved.join(' and ').replace(/^t/, 'T')} under cover move out on it, unless they have a day of their own.` : ''}`;
  }
  // ── "Season…": the farm's dates, changed with what the change does shown first (js/farmdates.js) ──
  const FD = root.LRFFarmDates;
  const plural = (n, one, many) => `${UI.num(n)} ${n === 1 ? one : many || one + 's'}`;
  const money = UI.dollars;
  /** The engine says days as 2027-05-15; a grower reads May 15. */
  const plainDays = text => String(text || '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => `${UI.MONTHS[+m - 1]} ${+d}`);
  let win = null;
  function openDates() {
    if (win || !App.state.ready) return;
    const start = App.farmDates();
    let year = start.year;
    const draft = { ...start.dates };
    const inputs = {};
    const notes = {};
    const hasDraftDates = () => FD.KEYS.some(key => draft[key] !== start.dates[key]);
    const sum = h('div.fd-sum', { id: 'fdSum', 'aria-live': 'polite' });
    const apply = h('button.btn.primary', { type: 'button', id: 'fdApply', disabled: true }, 'Apply');
    const reset = h('button.btn.quiet', { type: 'button', id: 'fdReset', disabled: true, title: 'Put the five dates back as the plan has them' }, 'Back to the plan’s dates');
    const close = () => { if (!win) return; win = null; el.close(); el.remove(); };
    const cropName = (eng, id) => { const c = eng.crop(id); return c ? c.name : 'Crop'; };
    const more = (list, limit, line, rest) => [list.slice(0, limit).map(line), list.length > limit ? h('li.fd-more', rest(list.length - limit)) : null];

    function draw() {
      const raw = App.farmDatesPreview(draft);
      const keys = Object.keys(raw.changed);
      const eng = raw.engine || App.state.engine;
      const sh = App.shows(eng);
      const keep = list => (sh.all ? list : (list || []).filter(x => { const p = eng.planting(x.id); return !p || sh.planting(p); }));
      const pairOk = ([a, b]) => {
        const pa = eng.planting(a);
        const pb = eng.planting(b);
        return (!pa || sh.planting(pa)) && (!pb || sh.planting(pb));
      };
      const ground = sh.all || !raw.ground ? raw.ground : { ...raw.ground, fresh: (raw.ground.fresh || []).filter(pairOk) };
      const view = sh.all ? raw : { ...raw, harvest: keep(raw.harvest), dates: keep(raw.dates), out: keep(raw.out), yields: keep(raw.yields), outside: keep(raw.outside), frosted: keep(raw.frosted), inside: keep(raw.inside), ground };
      for (const f of FD.FIELDS) {
        const moved = draft[f.key] !== start.dates[f.key];
        inputs[f.key].closest('.fd-row').dataset.changed = String(moved);
        inputs[f.key].setAttribute('aria-invalid', String(view.errors.some(x => x.key === f.key)));
        notes[f.key].textContent = moved ? `was ${FD.word(start.dates[f.key])}` : '';
      }
      reset.disabled = !hasDraftDates();
      apply.disabled = !!view.errors.length || !keys.length;
      clear(sum); sum.dataset.state = view.errors.length ? 'refused' : !keys.length ? 'idle' : view.same ? 'same' : 'moves';
      if (view.errors.length) { UI.add(sum, h('b.fd-head', { id: 'fdHead' }, 'These dates cannot stand'), h('ul.fd-errors', { id: 'fdErrors' }, view.errors.map(x => h('li', x.text))), h('p.fd-fine', 'Nothing is changed.')); return; }
      if (!keys.length) { UI.add(sum, h('b.fd-head', { id: 'fdHead' }, 'Nothing is changed'), h('p.fd-line', 'These are the dates the plan is worked out from now. Change one to see what it would do to the plan, before anything is changed.')); return; }
      const ids = new Set([...view.harvest, ...view.dates, ...view.out, ...view.yields].map(x => x.id)), worthMoved = Math.abs(view.worth[1] - view.worth[0]) >= 0.5;
      const fig = (label, value, marked, id) => h('span' + (marked ? '.bad' : ''), id ? { id } : {}, h('i', label), h('b', typeof value === 'number' ? UI.num(value) : value));
      const harvestLine = row => { const lo = Math.min(Math.abs(row.lo), Math.abs(row.hi)), hi = Math.max(Math.abs(row.lo), Math.abs(row.hi)), days = lo === hi ? plural(hi, 'day') : `${lo} to ${hi} days`; return h('li', h('b', cropName(eng, row.cropId)), ` ${plural(row.n, 'planting')}, harvest ends ${row.lo < 0 && row.hi > 0 ? days + ' either way' : row.hi > 0 ? days + ' later' : row.lo < 0 ? days + ' sooner' : 'on the same day; the ground is held to another day'}`); };
      const pairLine = ([a, b]) => { const p = eng.planting(a), q = eng.planting(b), bed = p && eng.bedOf(p.bedId); return h('li', `${bed ? App.bedLabel(bed) : 'A space'}: ${p ? App.cropLabel(p) : '?'} and ${q ? App.cropLabel(q) : '?'}`); };
      // one planting's reason is given whole; a crop's several plantings share the rule and each has its own day
      const whyLine = row => h('li', h('b', cropName(eng, row.cropId)), ` ${plural(row.n, 'planting')}`, row.why ? h('small', ` ${row.n === 1 ? plainDays(row.why) : plainDays(row.why).split(';')[0].replace(/\.$/, '') + '.'}`) : null);
      UI.add(sum,
        h('b.fd-head', { id: 'fdHead' }, ids.size ? `${plural(ids.size, 'planting')} would change` : 'No planting in the plan would change'),
        h('p.au-figs', { id: 'fdFigs' },
          fig('harvest ends moved', view.harvest.length, view.harvest.length > 0, 'fdHarvestN'),
          view.dates.length ? fig('sowing or planting days moved', view.dates.length, true, 'fdDatesN') : null,
          view.out.length ? fig('days of moving out moved', view.out.length, true, 'fdOutN') : null,
          fig('yields changed', view.yields.length, view.yields.length > 0, 'fdYieldN'),
          fig('new double bookings', view.ground.fresh.length, view.ground.fresh.length > 0, 'fdFreshN'),
          view.ground.settled.length ? fig('double bookings settled', view.ground.settled.length, false, 'fdSettledN') : null,
          h('span' + (worthMoved ? '.bad' : ''), { id: 'fdWorth', title: 'Projected revenue: the season’s harvest at each crop’s price, before and after' }, h('i', 'projected revenue'), h('b', worthMoved ? `${money(view.worth[0])} → ${money(view.worth[1])}` : money(view.worth[0])))),
        view.harvest.length ? h('ul.fd-list', { id: 'fdHarvest' }, more(FD.byCrop(view.harvest), 8, harvestLine, n => `and ${plural(n, 'more crop')}`)) : null,
        view.ground.fresh.length ? h('ul.au-new', { id: 'fdNew' }, more(view.ground.fresh, 6, pairLine, n => `and ${UI.num(n)} more`)) : null,
        view.outside.length ? [h('p.fd-line', { id: 'fdOutsideSay' }, h('b', `${plural(view.outside.length, 'planting')} would stand outside these dates.`), ` ${view.outside.length === 1 ? 'It stays where it is' : 'They stay where they are'}: the planner moves nothing and flags nothing. It would not offer ${view.outside.length === 1 ? 'that place' : 'those places'} again.`),
          h('ul.fd-list.fd-why', { id: 'fdOutside' }, more(FD.byCrop(view.outside), 6, whyLine, n => `and ${plural(n, 'more crop')}`))] : null,
        view.frosted && view.frosted.length ? [h('p.fd-line', { id: 'fdFrostSay', dataset: { hook: 'dates-frost' } }, h('b', `${plural(view.frosted.length, 'planting')} would cross a frost date.`), ` Marked, not moved: a frost date stops no planting.`),
          h('ul.fd-list.fd-why', { id: 'fdFrost' }, more(FD.byCrop(view.frosted), 6, whyLine, n => `and ${plural(n, 'more crop')}`))] : null,
        view.inside.length ? h('p.fd-line', { id: 'fdInsideSay' }, h('b', `${plural(view.inside.length, 'planting')} that ${view.inside.length === 1 ? 'stands' : 'stand'} outside the dates today would be inside them.`)) : null,
        view.same ? h('p.fd-line', { id: 'fdSameSay' }, 'From here on the planner offers places by the new dates.') : null,
        h('p.fd-fine', `Only the date${keys.length === 1 ? ' is' : 's are'} written. No planting is touched, so setting ${keys.length === 1 ? 'it' : 'them'} back puts everything back, and one undo does the same.${view.ground.standing && view.ground.fresh.length ? ` The ${plural(view.ground.standing, 'pair')} already booked into the same ground ${view.ground.standing === 1 ? 'is' : 'are'} not counted as new.` : ''}`));
    }

    const row = f => {
      const input = h('input', { type: 'date', id: 'fd-' + f.key, min: `${year}-01-01`, max: `${year}-12-31`, value: `${year}-${draft[f.key]}`, dataset: { key: f.key },
        onchange: e => { const d = E.s2d(e.target.value); draft[f.key] = E.validDate(d) ? E.d2s(d).slice(5) : ''; draw(); } });
      inputs[f.key] = input; notes[f.key] = h('small.fd-was');
      return h('div.fd-row', { dataset: { key: f.key, changed: 'false' } }, h('label', { for: 'fd-' + f.key }, f.label), h('span.fd-set', input, notes[f.key]), h('p.fd-does', does(f)));
    };
    // the farm's name and the plan's year, changed after the plan was started (they are written once, by the start dialog, otherwise)
    const heading = h('h2', `The season’s dates, ${year}`);
    const nameIn = h('input', { type: 'text', maxlength: 60, id: 'fdFarm', value: (App.state.plan.settings && App.state.plan.settings.farm) || '', 'aria-label': 'Farm name', dataset: { hook: 'farm-name' } });
    const yearIn = h('input', { type: 'number', min: 2000, max: 2100, step: 1, id: 'fdYear', value: year, 'aria-label': 'Year of the plan', dataset: { hook: 'farm-year' } });
    const saveFarm = h('button.btn', { type: 'button', id: 'fdFarmSave', dataset: { hook: 'farm-save' }, onclick: () => {
      if (!App.setFarmInfo({ farm: nameIn.value, year: yearIn.valueAsNumber })) return;
      if (!hasDraftDates()) {
        close();
        return;
      }
      year = App.planYear();
      heading.textContent = `The season’s dates, ${year}`;
      nameIn.value = (App.state.plan.settings && App.state.plan.settings.farm) || '';
      yearIn.value = year;
      for (const f of FD.FIELDS) {
        inputs[f.key].min = `${year}-01-01`;
        inputs[f.key].max = `${year}-12-31`;
        const next = draft[f.key] ? `${year}-${draft[f.key]}` : '';
        if (next && E.validDate(E.s2d(next))) {
          inputs[f.key].value = next;
        } else {
          draft[f.key] = '';
          inputs[f.key].value = '';
        }
      }
      draw();
    } }, 'Save name and year');
    const farmBox = h('section.fd-farm', { dataset: { group: 'farm' } }, h('h3', 'The farm'),
      h('div.su-pair', h('label.fld', 'Farm name', nameIn), h('label.fld', 'Year', yearIn)),
      h('p.fd-fine', 'Plantings keep their own dates; a new year changes the year the map and the Forecast show.'), h('div.dialog-actions', h('span.grow'), saveFarm));
    const el = h('dialog.dialog.bk.fd', { id: 'seasonDlg', oncancel: e => { e.preventDefault(); close(); } },
      h('button.icon-btn.close', { type: 'button', id: 'fdClose', 'aria-label': 'Close', title: 'Close. Nothing is changed.', onclick: () => close() }, '×'),
      heading,
      h('p.dlg-lead', 'Five days of the year the plan is worked out from. Change one and what it does to the plan is shown below. Nothing changes until you press Apply.'),
      Object.entries(FD.GROUPS).map(([group, title]) => h('section.fd-group', { dataset: { group } }, h('h3', title), FD.FIELDS.filter(f => f.group === group).map(row))),
      farmBox,
      App.shows().env('tunnel') ? h('p.fd-fine.fd-cover', 'A tunnel that still freezes counts the frost dates with its own days of protection added. A crop with a field day of its own keeps it.') : null,
      sum,
      h('div.dialog-actions', reset, h('span.grow'), h('button.btn', { type: 'button', id: 'fdCancel', onclick: () => close() }, 'Cancel'), apply));
    reset.addEventListener('click', () => { for (const key of FD.KEYS) { draft[key] = start.dates[key]; inputs[key].value = `${year}-${draft[key]}`; } draw(); });
    apply.addEventListener('click', () => { if (apply.disabled) return; if (App.setFarmDates(draft)) close(); else draw(); });
    win = { el, close, draw, draft };
    document.body.append(el); el.showModal(); draw();
  }

  /** The map's date opens the planner's own calendar (DESIGN.md, "A date: one calendar"), over the date, in place of the browser's
   *  date box: each day says what the map would show on it before it is picked. Days of the plan's year only. */
  function openCalendar(anchor = $('dateOpen')) {
    const Card = root.LRFCard, eng = App.state.engine, year = App.planYear();
    if (!Card || !Card.pickDay || !App.state.ready) return;
    const spaces = App.state.plan.beds.filter(b => b.active !== false && !eng.isPool(b) && App.shows(eng).bed(b));
    const says = value => {
      const d = E.s2d(value), n = spaces.filter(b => eng.cropsAt(b.id, d).length).length;
      return [h('p', h('b', `${UI.DAYS[d.getDay()]} ${UI.day(d)}`), ` · week ${UI.isoWeek(d)}`), h('p', h('b', UI.num(n)), ` of ${UI.num(spaces.length)} spaces planted`)];
    };
    // the date can still be typed (0.94, #126): a box at the calendar's head, taken as UI.dateTyped takes a typed date (on its last
    // digit, Enter, leaving it, or the pointer moving off it), never at every key
    const typed = UI.dateTyped(h('input.card-cal-typed', { type: 'date', id: 'datePick', value: E.d2s(App.state.date), min: `${year}-01-01`, max: `${year}-12-31`,
      'aria-label': 'Type the planning date', dataset: { hook: 'map-date-typed' } }), value => { const d = E.s2d(value); if (E.validDate(d)) App.setDate(d); });
    Card.pickDay(anchor, { title: 'The planning date', value: E.d2s(App.state.date), min: `${year}-01-01`, max: `${year}-12-31`,
      says, hook: 'map-date', above: true, field: typed, pick: value => { const d = E.s2d(value); if (E.validDate(d)) App.setDate(d); } });
  }

  function init() {
    $('dateRange').addEventListener('input', e => { if (playing) stop(); App.setDate(E.addDays(yearStart(), +e.target.value)); });
    $('dateOpen').addEventListener('click', () => { if (playing) stop(); openCalendar(); });
    $('datePrev').addEventListener('click', () => App.setDate(E.addDays(App.state.date, -7)));
    $('dateNext').addEventListener('click', () => App.setDate(E.addDays(App.state.date, 7)));
    $('datePlay').addEventListener('click', play);
    $('seasonEdit').addEventListener('click', openDates);
    let pending = 0;
    let dirtyChart = false;
    let dirtyDate = false;
    const isShown = () => App.state.view === 'timeline';
    const flushChart = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (!isShown()) {
          dirtyChart = true;
          dirtyDate = true;
          return;
        }
        dirtyChart = false;
        dirtyDate = false;
        drawChart();
        drawDate();
      });
    };
    App.on('plan', () => {
      if (!isShown()) {
        dirtyChart = true;
        dirtyDate = true;
        return;
      }
      flushChart();
    });
    App.on('date', () => {
      if (isShown()) {
        dirtyDate = false;
        drawDate();
      } else {
        dirtyDate = true;
      }
      const typed = $('datePick');   // the map's calendar, if open: its box says the day the map is on, a year out of range clamped included
      if (typed && typed.value !== E.d2s(App.state.date)) typed.value = E.d2s(App.state.date);
    });
    App.on('view', () => {
      if (!isShown()) {
        if (playing) stop();
        return;
      }
      if (dirtyChart) {
        dirtyChart = false;
        dirtyDate = false;
        drawChart();
        drawDate();
      } else {
        if (dirtyDate) {
          dirtyDate = false;
          drawDate();
        }
        fit();
      }
    });
    if (root.ResizeObserver) {
      const ro = new ResizeObserver(fit);
      const foot = document.querySelector('footer.season');
      const marks = $('seasonMarks');
      if (foot) ro.observe(foot);
      if (marks) ro.observe(marks);
    }
  }

  root.LRFSeason = { init, does, openDates, openCalendar, closeDates: () => { if (win) win.close(); } };
})(window);
