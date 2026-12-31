/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The week's work on paper (#1310), to hang where the crew meets: a row a day with a large date, the nursery at the left and the field at the
 * right. The trays to fill are drawn small, so that a heavy day shows. How a tray or a bed is laid out is on the day's own sheets
 * (js/nurserysheet.js, js/fieldsheet.js); here a crop is said once a day. What is recorded or skipped is left off.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, T = root.LRFTrays, Paper = root.LRFPaper;
  const { h, s, num } = UI, { box, notes, noteEl } = Paper, Tasks = () => root.LRFSowView, Field = () => root.LRFFieldSheet;
  const TONES = ['#dedede', '#8c8c8c', '#4a4a4a', '#bababa'];   // the varieties of one tray, by turns; white is empty
  const plural = (n, one) => `${num(n)} ${n === 1 ? one : `${one}s`}`;
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const lateIn = week => (week === T.monday(App.today()) ? Tasks().standing().filter(t => isOpen(t) && t.due < week) : []);
  /** Sowings over two weeks late: the paper lists what the page lists, so they and the later work of their plantings are only counted. */
  const missed = () => root.LRFTodayMissed.split(Tasks().tasks(), App.today()).missed;
  function fieldWork() {
    const ids = new Set(missed().flatMap(t => t.items().map(i => i.id)));
    return ids.size ? new Map([...Field().work()].map(([iso, jobs]) => [iso, jobs.filter(j => !ids.has(j.p.id))])) : Field().work();
  }

  /** The things of a list under what they share, in the order they come. */
  function group(list, keyOf) {
    const out = new Map();
    for (const x of list) out.set(keyOf(x), [...(out.get(keyOf(x)) || []), x]);
    return [...out.values()];
  }
  const crop = t => Field().cropWords(t.line.crop);
  const crops = list => group(list, crop).map(of => crop(of[0]));

  // ── the nursery ──
  const line = (did, words, said = []) => h('p.np-pr-do', { dataset: { hook: 'week-line' } }, box(), h('span', h('b', did), ` ${words}`, noteEl(said)));
  /** What waits for its bed has no box: it is not to be ticked as done. */
  const waits = (words, said = []) => h('p.np-pr-do', { dataset: { hook: 'week-held' } }, h('i'), h('span', h('b', 'On hold'), ` ${words}`, noteEl(said)));
  /** The notes shared on what is still to do of some jobs, a note that is not for all of them with its variety. */
  const notesOf = list => notes(list.flatMap(t => t.items().map(i => ({ ...i, who: t.line.variety ? `${t.line.name} ${crop(t)}` : crop(t) }))));
  /** The trays or sheets of several jobs, each once however many varieties stand in it; pots where no sowing filled a tray. */
  function carried(list) {
    const ids = { tray: new Set(), sheet: new Set() };
    let pots = 0;
    for (const { line: l, key } of list) {
      const load = Tasks().desk.carried({ line: l }), trays = Math.ceil(l.trays - 1e-9);
      if (load) for (const id of load.ids) ids[load.word].add(id);
      else if (trays > 0) for (let i = 0; i < trays; i++) ids.tray.add(`${key}|${i}`);
      else pots += l.pots || 0;
    }
    return [ids.tray.size && plural(ids.tray.size, 'tray'), ids.sheet.size && plural(ids.sheet.size, 'sheet'), pots && plural(pots, 'pot')].filter(Boolean).join(', ');
  }
  function inTrays(list) {
    return group(list, crop).map(of => {
      const kinds = new Set(of.map(t => t.line.variety || t.line.name)).size;
      return kinds > 1 ? `${crop(of[0])} (${num(kinds)})` : crop(of[0]);
    }).join(', ');
  }
  function nursery(list) {
    const of = (...ids) => list.filter(t => ids.includes(t.id)), sown = of('plugs', 'rockwool'), live = of('live'), harden = of('harden');
    return [sown.length ? line('Sow', inTrays(sown), notesOf(sown)) : null,
      live.length ? line('Live trays', live.map(t => `${t.line.name.toLowerCase()} ${num(Math.ceil(t.line.trays - 1e-9))}`).join(', '), notesOf(live)) : null,
      ...group(of('potup'), crop).map(x => line('Pot up', `${crop(x[0])}, ${plural(x.reduce((n, t) => n + t.line.pots, 0), 'pot')}`, notesOf(x))),
      harden.length ? line('Harden off', `${crops(harden).join(', ')}: ${carried(harden)}`, notesOf(harden)) : null].filter(Boolean);
  }
  /** A tray to fill, 10 by 20 inches as it is, its cells under it. */
  function tray(t) {
    const W = 19, H = 38, rim = 2.6, each = (H - rim * 2) / t.rows;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, s('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, rx: 3.4, fill: '#fff', stroke: '#000', 'stroke-width': 0.8 }),
      t.parts.map((p, i) => s('rect', { x: rim, y: rim + (p.from - 1) * each, width: W - rim * 2, height: (p.to - p.from + 1) * each, rx: 1.3, fill: TONES[i % TONES.length], stroke: '#000', 'stroke-width': 0.5 })));
    return h('span', svg, num(t.cells));
  }

  // ── the field ──
  const inBeds = jobs => {
    const { garden } = jobs[0], names = [...new Set(jobs.map(j => String(j.bed.bed)))].sort(natural);
    const run = names.length > 2 && names.every((n, i) => /^\d+$/.test(n) && (!i || +n === +names[i - 1] + 1));
    return `${garden.name}${/\d$/.test(garden.name) ? ':' : ''} ${run ? `${names[0]} to ${names[names.length - 1]}` : names.join(', ')}`;
  };
  /** How much of a crop goes in: the rows sown in a bed and their length, or feet of bed where beds differ; else plants, or what it is stocked as. */
  function amount(jobs) {
    const [j] = jobs, sum = of => jobs.reduce((n, x) => n + (of(x) || 0), 0);
    if (j.did !== 'Sow') return `${num(Math.ceil(sum(x => x.n) - 1e-9))}${j.unit === 'plants' ? '' : ` ${j.unit}`}`;
    if (j.r.ct) return plural(sum(x => x.r.len), 'container');
    const size = Tasks().rowsBy(jobs);
    return size ? `${Tasks().rowsWords(size)}${size.beds > 1 ? ' each' : ''}` : `${num(sum(x => x.r.physicalLength))} ft`;
  }
  /** What comes out stands before what goes in. A crop is said once with its beds; towers, and crates carried out, garden by garden, as many crops stand in each. */
  function field(every, iso) {
    const jobs = Field().free(iso, every), held = Field().held(iso, every);
    const name = j => Field().cropWords(j.r.c), names = of => group(of, name).map(x => name(x[0])).join(', '), byGarden = of => group(of, j => j.garden.id);
    const did = (what, tower) => jobs.filter(j => j.did === what && !!j.r.tw === !!tower);
    const each = what => group(did(what), j => [name(j), j.garden.id, j.unit].join('|'));
    const said = of => notes(of.map(j => ({ id: j.p.id, kind: j.kind, who: inBeds([j]) }))), into = of => `${name(of[0])}, ${amount(of)} in ${inBeds(of)}`;
    return [...each('Pull out').map(of => line('Pull out', `${name(of[0])}, ${inBeds(of)}`, said(of))), ...byGarden(did('Pull out', true)).map(of => line('Pull out', `${inBeds(of)}: ${names(of)}`, said(of))),
      ...byGarden(did('Move out')).map(of => line('Move out', `${names(of)}: ${inBeds(of)}`, said(of))),
      ...each('Plant').map(of => line('Plant', into(of), said(of))), ...each('Sow').map(of => line('Sow', into(of), said(of))),
      ...byGarden(did('Plant', true)).map(of => line('Plant', `${inBeds(of)}: ${group(of, name).map(x => `${name(x[0])} ${num(new Set(x.map(j => j.bed.id)).size)}`).join(', ')}`, said(of))),
      ...group(held, l => [l.did, l.crop, l.garden.id, l.unit, l.free].join('|')).map(of => {
        const all = of.flatMap(l => l.jobs);
        return waits(`${of[0].did.toLowerCase()} ${into(all)}. ${Tasks().freeWords(of[0].free)}`, said(all));
      })];
  }

  // ── the page ──
  const row = (when, words, left, right) => h('div.np-pr-day', { dataset: { hook: 'week-row', day: when || 'late' } }, h('p', h('b', { 'data-word': !when }, when ? String(E.s2d(when).getDate()) : 'Late'), h('span', words)), h('div', left), h('div', right));
  function dayRow(iso, tasks, jobs) {
    const off = new Set(missed().map(t => t.key)), trays = root.LRFTrayMapView.dayTrays(iso).filter(t => t.parts.some(p => (p.state === 'open' || p.state === 'part') && !off.has(p.key)));
    return row(iso, UI.DAYS[E.s2d(iso).getDay()], [trays.length ? h('div.np-pr-fill', trays.map(tray)) : null, nursery(tasks.filter(t => t.due === iso && t.half === 'nursery'))], field(jobs.get(iso) || [], iso));
  }
  /** What an earlier week left, a line a job: its beds and trays are on Tasks, where it is recorded or put off. */
  function lateRow(late) {
    const VERBS = [['Sow', 'plugs', 'rockwool'], ['Live trays', 'live'], ['Pot up', 'potup'], ['Harden off', 'harden'], ['Sow', 'direct'], ['Plant', 'plant'], ['Move out', 'move'], ['Pull out', 'out']];
    const parts = late.flatMap(t => Tasks().desk.byBed(t, App.today())), now = parts.filter(x => !x.free).map(x => x.t), held = parts.filter(x => x.free);
    const said = half => VERBS.map(([did, ...ids]) => [did, now.filter(t => t.half === half && ids.includes(t.id))]).filter(([, of]) => of.length).map(([did, of]) => line(did, crops(of).join(', '), notesOf(of)));
    const n = missed().length, them = n === 1 ? 'it' : 'them';
    return row(null, 'to do', [said('nursery'), n ? h('p', { dataset: { hook: 'week-missed' } }, `${plural(n, 'sowing')} over two weeks late ${n === 1 ? 'is' : 'are'} not listed here. Drop or move ${them} on Today.`) : null], [said('field'), held.map(({ t, free }) => waits(`${t.sow ? 'sow' : 'plant'} ${crop(t)}, ${Tasks().desk.handling(t)[0]} in ${Tasks().desk.place(t)}. ${Tasks().freeWords(free)}`, notesOf([t])))]);
  }
  const title = week => {
    const from = E.s2d(week), to = E.s2d(T.add(week, 6)), long = x => x.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    return `${long(from)} to ${from.getMonth() === to.getMonth() ? to.getDate() : long(to)}`;
  };
  function draw(host, form, list) {
    const paper = new Paper.Paper(host, { hook: 'week-sheet', form, name: 'Week', title }), jobs = fieldWork(), open = Tasks().standing().filter(isOpen);
    const head = () => h('div.np-pr-day.np-pr-halves', h('p'), h('p', App.nurseryWord('Nursery')), h('p', 'Field'));
    for (const week of new Set(list.map(T.monday))) {
      const late = lateIn(week), more = late.length || (week === T.monday(App.today()) && missed().length);
      paper.page(week);
      paper.body.append(head());
      paper.lines([...[0, 1, 2, 3, 4, 5, 6].map(i => dayRow(T.add(week, i), open, jobs)), ...(more ? [lateRow(late)] : [])], { under: () => [head()] });
      const notes = h('div.np-sheet-sign', h('span', 'Notes'), h('i'));
      paper.body.append(notes);
      if (!paper.fits()) notes.remove();   // a line to write on is not worth a page of its own
    }
    return paper.end();
  }
  /** The days with work, and today where only late work is left. */
  function days() {
    const found = new Set(Tasks().standing().filter(t => isOpen(t) && t.half === 'nursery').map(t => t.due));
    for (const [iso, jobs] of fieldWork()) if (jobs.some(j => j.did !== 'Clear')) found.add(iso);
    if (lateIn(T.monday(App.today())).length || missed().length) found.add(App.today());
    return [...found].sort();
  }
  root.LRFWeekSheet = { id: 'week', page: 'sow', name: 'Week', whole: true, forms: [['week', 'Week']], days, draw, none: { week: 'No work' } };
})(window);
