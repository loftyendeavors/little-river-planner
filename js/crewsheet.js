/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * Sheets for the crew (#269), printed by the browser over #printSheet as the week's sheet is (js/sowview.js), so "Save as
 * PDF" in the print window gives a PDF too. Nothing here writes the plan: it reads the engine and the Tasks rows.
 *
 * The map sheet: one landscape letter page. The farm drawn in ink, a bed in use on the day light grey, a free bed white, no
 * photo and no crop colour. Each bed with field work on the day (sow, transplant, the first pick, clearing) carries a numbered disc; the list
 * beside the map says, by number, the bed, the job and the amount, with a box to tick. Past 18 jobs (fewer where long names
 * fill the room) the list carries on to a second page and the map stays on the first. Other jobs that day with a bed (moving containers out) are listed under "Also
 * today", without a disc, as is one line for the beds picked as on other days. Jobs with no bed stay on the Tasks sheet.
 * The bench sheet: the week, as the Tasks sheet is, with today's rows marked. What stands on the benches, heated, unheated
 * and hardening off; then what is sown and what leaves the benches this week, by day.
 * The owner's answers to the plan, Dec 9, 2026 (#269).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine;
  const { h, s, num, day } = UI;
  const $ = UI.$;
  const FIRST_PAGE = 18;   // jobs listed beside the map on page 1; the rest carry on to page 2
  const PAGE_ROOM = 39;   // the list beside the map has room for about 39 printed lines; a row takes at least two (the bed's name wraps)

  const nameOf = r => (r.c.vname ? `${r.c.vname} · ${r.c.name}` : root.LRFTrays.short(r.c.name));
  const ft = n => `${num(n, 1)} ft`;
  /** The bed's own name for the crew: its garden and its number. */
  function bedName(e, bed) {
    const g = e.gardenOf(bed) || {};
    return `${g.name || 'Garden'} ${bed.bed}`;
  }

  /** The day's field work, by bed: [{ bed, jobs: [{ what, amount }] }], in garden order then bed number; and the jobs with a bed that are not field work. */
  function fieldWork(date) {
    const e = App.state.engine, key = E.d2s(date), byBed = new Map(), also = [];
    const shows = App.shows(e);
    const activeBed = bed => {
      if (!bed || bed.active === false || !shows.bed(bed)) return false;
      const g = e.gardenOf(bed);
      return (!g || g.active !== false) && shows.garden(g);
    };
    const add = (bedId, what, amount) => {
      const bed = e.bedOf(bedId);
      if (!activeBed(bed)) return;   // #355: nor its field work
      if (!byBed.has(bed.id)) byBed.set(bed.id, { bed, jobs: [] });
      byBed.get(bed.id).jobs.push({ what, amount });
    };
    const Tasks = root.LRFSowView;
    if (Tasks) {
      for (const line of Tasks.figures().list) {
        if (line.kind !== 'direct' || line.date !== key || line.skipped || line.state === 'done') continue;
        for (const m of line.open || []) {
          const r = e.calc(m.p);
          if (r) add(m.p.bedId, `Sow ${nameOf(r)}`, ft(r.physicalLength || r.len || m.p.ft || 0));
        }
      }
      for (const job of Tasks.jobs()) {
        if (job.date !== key || job.skipped || job.passed || job.state === 'done') continue;
        for (const m of job.open || []) {
          const r = e.calc(m.p);
          if (!r) continue;
          if (job.section === 'plant') add(m.p.bedId, `Transplant ${nameOf(r)}`, r.plants ? `${num(r.plants)} plants` : ft(r.physicalLength || r.len || 0));
          else if (job.section === 'move') {
            const bed = e.bedOf(m.p.bedId);
            if (activeBed(bed)) also.push({ bed, what: `Move out ${nameOf(r)}` });
          }
        }
      }
    }
    // picking and removals (Dec 10, #269; Dec 16, #444): a disc where picking starts or a crop comes out (Pull out X plants,
    // or Clear X when cleared in one day at harvest); beds picked as on other days stay one line under the list
    const picking = new Map(), pulls = new Map(), ongoing = new Map();
    const Week = root.LRFWeek;
    for (const p of App.state.plan.plantings) {
      if (!shows.planting(p)) continue;   // #355: a part switched off in Features is not on the sheet
      const r = e.calc(p);
      if (!r || !activeBed(r.b)) continue;
      const rem = e.removalOf ? e.removalOf(p, r) : null;
      const outOnDay = !!(rem && !rem.actual && rem.kind !== 'never-in-ground' && rem.kind !== 'bench' && E.validDate(rem.out) && E.d2s(rem.out) === key);
      const hasPick = r.harvestDays > 0 && e.pickingOn(p, r, date);
      const windows = hasPick ? e.pickWindows(p, r) : [];
      const starts = windows.some(([a]) => E.d2s(a) === key);
      if (outOnDay) {
        const next = Week && Week.nextHere ? Week.nextHere(e, p, r, { rem }) : '';
        if (rem.kind === 'clears-at-harvest') {
          const what = `Clear ${r.c.name}`;
          const k = `${p.bedId}|${what}`;
          if (!picking.has(k)) picking.set(k, { bedId: p.bedId, what, kinds: new Set(), nexts: new Set() });
          picking.get(k).kinds.add(r.c.vname || '');
          if (next) picking.get(k).nexts.add(next);
        } else {
          const what = Week && Week.pullOutTitle ? Week.pullOutTitle(r.c.name) : `Pull out ${r.c.name} plants`;
          const k = `${p.bedId}|${what}`;
          if (!pulls.has(k)) pulls.set(k, { bedId: p.bedId, what, nexts: new Set() });
          if (next) pulls.get(k).nexts.add(next);
          if (starts) {
            const pickWhat = `Start picking ${r.c.name}`;
            const pk = `${p.bedId}|${pickWhat}`;
            if (!picking.has(pk)) picking.set(pk, { bedId: p.bedId, what: pickWhat, kinds: new Set(), nexts: new Set() });
            picking.get(pk).kinds.add(r.c.vname || '');
          }
        }
        continue;
      }
      if (!hasPick) continue;
      if (!starts) { ongoing.set(p.bedId, true); continue; }
      const what = `Start picking ${r.c.name}`;
      const k = `${p.bedId}|${what}`;
      if (!picking.has(k)) picking.set(k, { bedId: p.bedId, what, kinds: new Set(), nexts: new Set() });
      picking.get(k).kinds.add(r.c.vname || '');
    }
    for (const x of picking.values()) {
      const named = [...x.kinds].filter(Boolean);
      const kindsText = named.length > 2 ? `${named.length} varieties` : named.join(', ');
      const nextText = [...x.nexts].join('; ');
      add(x.bedId, x.what, [kindsText, nextText].filter(Boolean).join(' · '));
    }
    for (const x of pulls.values()) {
      add(x.bedId, x.what, [...x.nexts].join('; '));
    }
    const still = new Map();
    for (const bedId of ongoing.keys()) {
      const bed = e.bedOf(bedId);
      if (!activeBed(bed) || byBed.has(bed.id)) continue;
      const g = (e.gardenOf(bed) || {}).name || 'Garden';
      still.set(g, (still.get(g) || 0) + 1);
    }
    const order = x => { const g = e.gardenOf(x.bed) || {}; return [+g.order || 0, String(g.name || '')]; };
    const sorted = list => list.sort((a, b) => {
      const [ao, an] = order(a), [bo, bn] = order(b);
      return ao - bo || an.localeCompare(bn) || String(a.bed.bed).localeCompare(String(b.bed.bed), undefined, { numeric: true });
    });
    return { beds: sorted([...byBed.values()]), also: sorted(also), picking: [...still].map(([garden, n]) => ({ garden, n })) };
  }

  /** The farm in ink: every placed bed, grey where something is in the ground on the day, a disc where there is work. */
  function inkMap(date, work) {
    const e = App.state.engine, Map_ = root.LRFMap, shows = App.shows(e);
    // on the Map built again today's is not drawn: the beds' true places are worked out from the plan
    const shapes = App.state.view === 'map' ? Map_.spaces().map(id => Map_.shapeOf(id)).filter(x => x && x.placed)
      : Map_.places(e.plan.beds.filter(b => b.active !== false && (e.gardenOf(b) || {}).active !== false && !e.isPool(b) && shows.bed(b) && shows.garden(e.gardenOf(b))));
    const fpp = Map_.feetPerPx() || 0.1;
    if (!shapes.length) return h('p.crew-none', 'No bed is drawn on the map yet.');
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const sh of shapes) {
      const rad = sh.rot * Math.PI / 180, ex = Math.abs(Math.cos(rad)) * sh.W / 2 + Math.abs(Math.sin(rad)) * sh.L / 2, ey = Math.abs(Math.sin(rad)) * sh.W / 2 + Math.abs(Math.cos(rad)) * sh.L / 2;
      x0 = Math.min(x0, sh.x - ex); x1 = Math.max(x1, sh.x + ex); y0 = Math.min(y0, sh.y - ey); y1 = Math.max(y1, sh.y + ey);
    }
    const pad = Math.max(x1 - x0, y1 - y0) * 0.04, disc = Math.max(x1 - x0, y1 - y0) / 60;   // a disc stays readable at the page's size whatever the farm's
    const foot = disc * 4;   // a strip under the farm for the north arrow and the scale bar, so neither lies on a bed
    const W = x1 - x0 + 2 * pad, H = y1 - y0 + 2 * pad + foot;
    const svg = s('svg.crew-ink', { viewBox: `${x0 - pad} ${y0 - pad} ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'The farm, with a number on each bed that has work today' });
    const numbered = new Map(work.beds.map((b, i) => [b.bed.id, i + 1]));
    for (const sh of shapes) {
      const bed = e.bedOf(sh.id);
      if (!bed) continue;
      const inUse = e.bedStatus(bed, date).crops.length > 0;
      const shape = sh.round ? s('ellipse', { cx: 0, cy: 0, rx: sh.W / 2, ry: sh.L / 2 }) : s('rect', { x: -sh.W / 2, y: -sh.L / 2, width: sh.W, height: sh.L });
      shape.setAttribute('class', inUse ? 'crew-bed used' : 'crew-bed');
      svg.append(s('g', { transform: `translate(${sh.x} ${sh.y}) rotate(${sh.rot})` }, shape));
    }
    // beds side by side (a house of rows) would put their discs on one another: each disc takes the first place along its own
    // bed, from the middle outwards, that clears the discs already set; a bed too short for any keeps its middle
    const placed = [];
    for (const sh of shapes.filter(x => numbered.has(x.id)).sort((a, b) => numbered.get(a.id) - numbered.get(b.id))) {
      const rad = sh.rot * Math.PI / 180, ax = -Math.sin(rad), ay = Math.cos(rad), reach = Math.max(0, sh.L / 2 - disc);
      const tries = [0];
      for (let k = 1; k * disc * 2.2 <= reach; k++) tries.push(k * disc * 2.2, -k * disc * 2.2);
      const spot = tries.map(t => [sh.x + ax * t, sh.y + ay * t]).find(([x, y]) => placed.every(([px, py]) => Math.hypot(px - x, py - y) >= disc * 2.1)) || [sh.x, sh.y];
      placed.push(spot);
      svg.append(s('g.crew-disc', { transform: `translate(${spot[0]} ${spot[1]})` }, s('circle', { r: disc }), s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': disc * 1.2 }, String(numbered.get(sh.id)))));
    }
    // north is up on the map; the scale bar, as on the map, a round number of feet about a sixth of the drawing wide
    const want = W * fpp / 6, step = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(n => n >= want) || 2000, bar = step / fpp;
    const bx = x1 - bar, by = y1 + pad + foot * 0.7;
    svg.append(s('g.crew-scale', s('path', { d: `M${bx} ${by - disc * 0.5}V${by}H${bx + bar}V${by - disc * 0.5}` }), s('text', { x: bx + bar / 2, y: by - disc * 0.8, 'text-anchor': 'middle', 'font-size': disc }, `${step} ft`)));
    const nx = x0, ny = y1 + pad + foot * 0.7 - disc * 2.4;
    svg.append(s('g.crew-north', s('path', { d: `M${nx} ${ny + disc * 2.4}L${nx} ${ny}M${nx - disc * 0.6} ${ny + disc}L${nx} ${ny}L${nx + disc * 0.6} ${ny + disc}` }), s('text', { x: nx + disc * 0.9, y: ny + disc * 0.9, 'font-size': disc * 1.1 }, 'N')));
    return svg;
  }

  function jobRows(list, from) {
    return list.map((b, i) => h('tr', { dataset: { bed: b.bed.id } }, h('td.crew-n', String(from + i + 1)), h('td.crew-where', bedName(App.state.engine, b.bed)),
      h('td', b.jobs.map(j => h('div', h('b', j.what), j.amount ? ` · ${j.amount}` : ''))), h('td.crew-box', '☐')));
  }
  const jobTable = (list, from) => h('table.crew-list', h('thead', h('tr', h('th', '#'), h('th', 'Bed'), h('th', 'Job'), h('th', 'Done'))), h('tbody', jobRows(list, from)));

  /** The map sheet for a day: page 1 the map and up to 18 jobs; a second page for the rest. */
  function mapSheet(date = App.state.date, opts = {}) {
    const most = opts.firstPage || FIRST_PAGE;
    const work = fieldWork(date), e = App.state.engine, farm = (App.state.plan.settings && App.state.plan.settings.farm) || 'The farm';
    // page 1 holds up to 18 jobs, fewer where long names would run the list off the page (measured on a farm's real names, Dec 10)
    let lines = 0, cut = 0;
    for (const b of work.beds) {
      const need = Math.max(2, b.jobs.reduce((n, j) => n + Math.ceil((j.what.length + j.amount.length + 3) / 34), 0)) + 0.4;
      if (cut >= most || (cut && lines + need > PAGE_ROOM)) break;
      lines += need;
      cut += 1;
    }
    const first = work.beds.slice(0, cut), rest = work.beds.slice(cut);
    const pickN = work.picking.reduce((n, x) => n + x.n, 0);
    const also = work.also.length || pickN ? h('div.crew-also', h('h3', 'Also today'), h('ul',
      pickN ? h('li', { dataset: { hook: 'crew-picking' } }, `Picking as usual: ${pickN} bed${pickN === 1 ? '' : 's'} (${work.picking.map(x => `${x.garden} ${x.n}`).join(', ')})`) : null,
      work.also.map(a => h('li', `${bedName(e, a.bed)}: ${a.what}`)))) : null;
    return h('div.crew-sheet.crew-map-sheet', { dataset: { hook: 'crew-map-sheet', jobs: String(work.beds.length) } },
      h('section.crew-page',
        h('header.crew-top', h('h1', `${farm} · ${UI.dayLong(date)}`), h('p', `${work.beds.length ? `${work.beds.length} bed${work.beds.length === 1 ? '' : 's'} with work` : 'No field work on this day'}${rest.length ? ' · the list goes on overleaf' : ''}`)),
        h('div.crew-body', h('div.crew-mapbox', inkMap(date, work)),
          h('div.crew-side', h('h2', 'Today'), work.beds.length ? jobTable(first, 0) : h('p', 'Nothing to sow, transplant or harvest.'), rest.length ? null : also,
            h('p.crew-notes', 'Notes: ________________________________')))),
      rest.length ? h('section.crew-page.crew-page2', h('header.crew-top', h('h1', `${farm} · ${UI.dayLong(date)}`), h('p', 'the list, continued')), jobTable(rest, cut), also) : null);
  }

  /** The bench sheet for the week of a day: what stands on the benches, then what is sown and what leaves, by day, today marked. */
  function benchSheet(date = App.state.date) {
    const T = root.LRFWeek, monday = T ? T.monday(E.d2s(date)) : E.d2s(date), today = App.today ? App.today() : E.d2s(new Date());
    const days = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(monday), i)));
    // the plan as drawn: with Towers or Crates and containers off (#355), their seedlings and crates are not on the sheet
    const row = App.seenEngine().benchDay(E.s2d(monday));
    const stand = (filter, title) => {
      const items = row.items.filter(filter), byCrop = new Map();
      for (const it of items) { const k = nameOf(it.r); byCrop.set(k, (byCrop.get(k) || 0) + it.eq); }
      if (!byCrop.size) return null;
      return h('div.crew-stand', h('h3', title), h('ul', [...byCrop].sort((a, b) => b[1] - a[1]).map(([k, n]) => h('li', h('span', k), h('b', `${num(n, 1)} tray${n === 1 ? '' : 's'}`)))));
    };
    const Tasks = root.LRFSowView, sow = [], out = [];
    // a sowing's trays in ink, its own rows black, as on the week's sheet and the sowing report (js/traymapview.js)
    const trayInk = r => (r.key && root.LRFTrayMapView ? root.LRFTrayMapView.lineTrays(r.key, { print: true }) : null);
    if (Tasks) {
      for (const l of Tasks.figures().list) if (l.kind !== 'direct' && days.includes(l.date) && !l.skipped && l.state !== 'done' && Tasks.seen(l)) sow.push({ date: l.date, key: l.key, what: l.name ? `${l.name}${l.sub ? ` · ${l.sub}` : ''}` : '', amount: Tasks.handling(l) });
      for (const j of Tasks.jobs()) if (days.includes(j.date) && !j.skipped && !j.passed && j.state !== 'done' && Tasks.seen(j) && (j.section === 'plant' || j.section === 'harden' || j.section === 'potup')) {
        if (j.section === 'plant' && !j.members.some(m => m.r.plannedSow && m.r.sowing)) continue;   // bulbs, canes and bought-in plants never stood on a bench
        const where = j.section === 'plant' && j.garden ? `to ${j.garden.name}` : j.section === 'harden' ? 'harden off' : 'pot up';
        out.push({ date: j.date, what: `${j.name}${j.sub ? ` · ${j.sub}` : ''}`, amount: [Tasks.handling(j, true), where].filter(Boolean).join(' · ') });
      }
    }
    const list = (rows, title) => h('div.crew-week', h('h2', title), rows.length ? h('table.crew-list', h('tbody', rows.sort((a, b) => a.date.localeCompare(b.date)).map(r => h('tr' + (r.date === today ? '.crew-today' : ''), { dataset: r.date === today ? { today: '1' } : {} },
      h('td.crew-day', `${UI.DAYS[E.s2d(r.date).getDay()]}${r.date === today ? ' ▶' : ''}`), h('td', trayInk(r), h('b', r.what), r.amount ? ` · ${r.amount}` : ''), h('td.crew-box', '☐'))))) : h('p', 'None this week.'));
    return h('div.crew-sheet.crew-bench-sheet', { dataset: { hook: 'crew-bench-sheet' } },
      h('header.crew-top', h('h1', `Nursery · week of ${day(E.s2d(monday))}`), h('p', `${num(row.total, 1)} of ${num(row.cap, 1)} heated tray spaces in use on Monday${row.harden ? ` · ${num(row.harden, 1)} hardening off` : ''}`)),
      h('div.crew-stands', stand(it => !it.harden && !it.cool, 'Heated benches'), stand(it => it.cool && !it.harden, 'Unheated benches'), stand(it => it.harden, 'Hardening off')),
      list(sow, 'Sow this week'), list(out, 'Off the benches this week'),
      h('p.crew-notes', 'Tick what was done. Enter it in the planner afterwards.'));
  }

  function print(sheet, landscape) {
    let host = $('printSheet');
    if (!host) { host = h('div', { id: 'printSheet' }); document.body.append(host); }
    host.replaceChildren(sheet);
    document.body.classList.add('printing');
    document.body.classList.toggle('print-landscape', !!landscape);
    const done = () => { document.body.classList.remove('printing', 'print-landscape'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view.'); }
    setTimeout(done, 1500);
  }
  const printMap = () => print(mapSheet(App.state.date), true);
  const printBench = () => print(benchSheet(App.state.date), false);

  function init() {
    // beside Year on today's Map, with its date (shown with it only, as Year is). On the Map built again the sheet is asked for in Find, beside Print
    const btn = h('button.tool-btn.crew-print', { type: 'button', id: 'crewPrintMap', dataset: { hook: 'crew-print-map' }, title: 'A sheet for the crew: the farm, the beds with work on the map’s day, and what to do in each' }, 'Print for the crew');
    btn.addEventListener('click', printMap);
    const year = $('mapYearBtn');
    if (year) year.after(btn); else if ($('dateNext')) $('dateNext').after(btn);
    const show = () => { btn.hidden = App.state.view !== 'map'; };
    App.on('view', show);
    show();
  }

  root.LRFCrewSheet = { init, fieldWork, mapSheet, benchSheet, printMap, printBench, FIRST_PAGE };
})(window);
