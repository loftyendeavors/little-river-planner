/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Climate's Season page (#1022): last season's settings, moved, and what each move would have done to damp nights, days over 90 °F and gas.
 * Every figure is js/farmcore.js's (seasonTotals, seasonChanges); this file asks for the season, draws it and puts what was chosen on
 * To do. It sends nothing to a controller. Drawing: docs/design/proposals/826/season.html.
 * What was chosen is read back from the To dos themselves, so there is no record of its own: season-<year>-<setting>.
 */
(function (root) {
  'use strict';
  const FROM = '04-02', TO = '11-12', IDS = ['a', 'b', 'glass'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nb = s => esc(s).replace(/(\d) (°F|am|pm|h(?= a day))/g, '$1\u00a0$2').replace(/(House|Heat) (A|B|1)\b/g, '$1\u00a0$2');
  const num = v => Math.round(v).toLocaleString('en-US'), dollars = v => '$' + num(v);
  /** One house's days as the rules read them: the outside figures of its paired days under the greenhouse service's own summary of each. */
  function seasonRows(house, days) {
    return days.map(d => {
      const ref = name => (d.reference.find(r => r.source === name) || {}).metrics || {};
      const own = Object.fromEntries(Object.entries(ref('house-day-v2')).filter(([, v]) => v !== null));
      return { ...ref('headgrower-hya-daily-v1'), ...own, house, date: d.date };
    });
  }
  /** The last season that has ended on a day: '2026-12-22' gives 2026, '2026-06-01' gives 2025. */
  const lastSeason = day => Number(day.slice(0, 4)) - (day.slice(5) > TO ? 0 : 1);

  const SAME = ['damp', 'hot', 'gas'];
  const TOTAL = { damp: ['Damp nights', 'damp nights', num], hot: ['Days over 90 °F', 'days over 90 °F', num], gas: ['Gas', 'of gas', dollars] };
  const list = names => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const dullDays = ['Ripens a little slower on dull days'];
  /** The words of each setting. `at` holds its stops, the first of them last season's; what they do is asked of the rules. */
  function settingsOf(found, name, ventAt) {
    return found.map(s => {
      const who = list(s.houses.map(name)), first = name(s.houses[0]);
      if (s.id === 'day') {
        return { ...s, icon: 'flame', title: `Turn down ${first}’s day heat`, sub: `From mid-March. Vents still open at ${ventAt} °F.`, stops: [s.home, ...s.at.slice().reverse()], unit: ' °F', lo: Math.min(...s.at) - 1, hi: s.home + 1, band: s.guide, start: s.suggested,
          crop: () => dullDays[0], due: '03-15', todo: v => `Set ${first}’s day heat to ${v} °F, and its first cooling step ${ventAt - v} °F over it`,
          why: `It was set to ${s.home} °F by day most of last season, against a crop guide of ${s.guide[0]} to ${s.guide[1]} °F with the sun doing the rest. ${s.guide[1]} °F is the gentler choice.` };
      }
      if (s.id === 'dry') {
        return { ...s, icon: 'drop', title: 'Let the houses dry themselves at night', sub: `${who}. Spring and fall.`, stops: [0, s.humidity], say: v => (v ? `At ${v}%` : 'Off'), lo: 0, hi: s.humidity, start: s.humidity,
          crop: () => 'No known cost', due: '04-01', todo: v => `At the controller, turn on Dehumidify at ${v}% humidity, nights only, in ${who}. Off from mid-June to September 1.`,
          why: 'The controller has its own Dehumidify mode: when the air passes the humidity you set, it vents, warms the house, and vents again. The vents alone can’t do this, because they open only when a house is warmer than its set point. In July and August the air outside is as damp, so it would burn gas for little. It is set at the controller, not from here.' };
      }
      if (s.id === 'shade') {
        return { ...s, icon: 'sun', title: 'Pull shade by 9 am on hot days', sub: `${who}. Any day that will pass 90 °F.`, stops: [0, 30, 50], say: v => (v ? v + '%' : 'None'), lo: 0, hi: 50, start: 0,
          crop(v, shown) {
            const lost = shown.filter(h => s.lightLost[h] && s.lightLost[h][v / 100] !== null).map(h => (shown.length > 1 ? name(h) + ' ' : '') + s.lightLost[h][v / 100] + '%');
            return 'Less light for the season' + (lost.length ? ': ' + lost.join(', ') : '');
          },
          due: '05-01', todo: v => `Hot days: pull ${v}% shade by 9 am when 90 °F is coming`,
          why: 'Fruit crops lose about 0.7 to 1% of their pounds for each 1% of light. Cloth left on all summer did worse in trials: 50% cut marketable peppers 29% in Iowa, and 30% cut tunnel tomatoes about 40% one season and little the next in Georgia. Heat costs fruit too, so try it on one house first. This takes last season as one with no cloth up.' };
      }
      return { ...s, icon: 'flame', title: `Warm ${first} on late-summer nights`, sub: 'July 20 to September 9, the damp weeks drying can’t reach.', stops: [s.home, ...s.at], unit: ' °F', lo: s.guide[0] - 1, hi: Math.max(...s.at) + 1, band: s.guide, start: s.home,
        crop: v => `Nights about ${Math.max(1, Math.round(s.warmer[v]))} °F warmer than the ${s.averaged} °F they averaged`, due: '07-20', todo: v => `Set ${first}’s night heat to ${v} °F, and back to ${s.home} °F on September 10`,
        why: `Those nights already averaged ${s.averaged} °F, over the ${s.guide[0]} to ${s.guide[1]} °F tomatoes want, and warmer nights make thinner plants.` };
    });
  }
  function checksOf(found, name) {
    return found.map(c => {
      const who = name(c.house);
      if (c.id === 'lit') return { ...c, icon: 'flame', ask: `Does ${who}’s Heat 1 light?`, ok: 'It lights', no: 'It doesn’t', due: '03-01', fix: `Fix ${who}’s Heat 1 before planting`,
        sub: `On ${c.nights} nights it was called for about ${c.hours} h a day, and the house still averaged ${c.night} °F on a ${c.setPoint} °F set point.` };
      if (c.id === 'wide') return { ...c, icon: 'vent', ask: `Do ${who}’s vents open all the way?`, ok: 'They do', no: 'They don’t', due: '05-01', fix: `Fix ${who}’s vents before May`,
        sub: `On ${c.days} days with both houses’ vents sent wide open, ${who} peaked higher on ${c.hotter}, by about ${c.by} °F.` };
      return { ...c, icon: 'flame', ask: `Is only Heat 1 heating ${who}?`, ok: 'Only Heat 1', no: 'Something else', due: '04-01', fix: `Turn off the other heat in ${who}`,
        sub: `On ${c.nights} nights it held about ${c.night} °F on a ${c.setPoint} °F set point, with Heat 1 nearly off.` };
    });
  }

  const path = (d, how) => `<path d="${d}" ${how}/>`, line = w => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`, full = 'fill="currentColor"';
  const ICON = {
    flame: path('M24 11c2 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8c0 3 1 4 3 5c-1-6 0-10 2-14Z', full), drop: path('M24 10C29 17 33 22 33 28a9 9 0 0 1-18 0c0-6 4-11 9-18Z', full), vent: path('M15 19L33 12M15 28L33 21M15 37L33 30', line(4.4)),
    sun: path('M24 17.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13Z', full) + path('M24 10.5v1.5M24 36v1.5M10.5 24h1.5M36 24h1.5M14.5 14.5l1 1M32.5 32.5l1 1M33.5 14.5l-1 1M15.5 32.5l-1 1', line(3))
  };
  const icon = name => `<svg class="cs-ic" viewBox="0 0 48 48" aria-hidden="true">${ICON[name]}</svg>`;
  const arrow = down => `<svg class="cs-way" viewBox="0 0 19 21" aria-hidden="true">${path(down ? 'M9.5 2V18M2.5 11.5L9.5 18.5L16.5 11.5' : 'M9.5 19V3M2.5 9.5L9.5 2.5L16.5 9.5', line(4))}</svg>`;

  function start({ host, ask, names, tomatoes, today, stamp, App, onShow }) {
    const F = root.LRFCore, K = root.LRFWalkLog, UI = root.LRFUI, GUIDE = root.LRFCropGuide;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let on = false, house = 'all', year = 0, rows = [], sets = [], checks = [], at = {}, said = {}, why = null, state = '', asked = 0, run = 0, tomato = [];
    const $ = q => host.querySelector(q);
    const name = id => names()[id] || id;
    const book = () => (App.state.plan.lrfNext || {}).waterFeed || {};
    const shownHouses = () => (house === 'all' ? IDS.filter(h => rows.some(r => r.house === h)) : [house]);
    const here = x => (x.houses || [x.house]).some(h => shownHouses().includes(h));
    const idOf = x => `season-${year + 1}-${x.id}`;
    const isSet = x => !!x.stops;
    const word = (s, v) => (s.say ? s.say(v) : v + s.unit);
    /* what the rules are asked: the moves of these things, at what they stand at now or at `over` */
    function movesOf(things, over = {}) {
      const m = { tomato };
      for (const x of things) {
        if (isSet(x)) {
          const v = x.stops[x.id in over ? over[x.id] : at[x.id]];
          if (v === x.stops[0]) continue;
          m[x.id] = x.id === 'shade' ? v / 100 : x.id === 'dry' ? true : v;
        } else if (x.id in over ? over[x.id] : said[x.id] === 'no') m[x.id] = x.id === 'wide' ? x.by : true;
      }
      return m;
    }
    function sum(moves, how = 'mid') {
      const mine = shownHouses(), by = F.seasonTotals(rows.filter(r => mine.includes(r.house)), moves, how), out = { by };
      for (const k of SAME) out[k] = Object.values(by).reduce((n, h) => (h[k] === null ? n : (n || 0) + h[k]), null);
      return out;
    }
    /** What one thing adds after the ones above it, so that they add up to the totals. */
    function effect(x, over) {
      const all = [...sets, ...checks], above = all.slice(0, all.indexOf(x)), before = movesOf(above), after = movesOf([...above, x], over);
      const [a, b] = [sum(before), sum(after)], ends = ['low', 'high'].map(how => [sum(before, how), sum(after, how)]);
      return SAME.map(k => ({ k, by: a[k] === null ? 0 : b[k] - a[k], range: ends.map(([p, q]) => Math.abs((q[k] || 0) - (p[k] || 0))).sort((p, q) => p - q) }))
        .filter(e => Math.abs(e.by) >= 1).sort((p, q) => (p.by > 0) - (q.by > 0));
    }
    const effectHTML = list => list.map(({ k, by, range }) => `<span class="cs-eff ${by < 0 ? 'less' : 'more'}">${arrow(by < 0)}<b>${TOTAL[k][2](Math.abs(by))}</b><em>${nb(TOTAL[k][1])}${range[1] > range[0] ? `<small>${TOTAL[k][2](range[0])} to ${TOTAL[k][2](range[1])}</small>` : ''}</em></span>`).join('');

    async function load() {
      const mine = ++asked;
      year = lastSeason(today());
      state = 'asking';
      draw();
      try {
        const got = await Promise.all(IDS.map(id => ask(`/houses/season?house=${id}&from=${year}-${FROM}&to=${year}-${TO}`)));
        if (mine !== asked) return;
        rows = got.flatMap(g => seasonRows(g.house, g.days));
        tomato = tomatoes(`${year + 1}-07-01`);
        const c = GUIDE.crops.tomato.climate, value = k => c[k].value;
        const found = F.seasonChanges(rows, { tomato, guide: { day: [value('dayHeat').dull, value('dayHeat').bright], night: [value('night').dull[0], value('night').bright[1]] } });
        sets = settingsOf(found.settings, name, value('dayVent').bright);
        checks = checksOf(found.checks, name);
        state = rows.length && (sets.length || checks.length) ? 'ready' : 'none';
        readBack();
      } catch (error) {
        if (mine !== asked) return;
        state = error && error.status === 404 ? 'none' : 'failed';
      }
      draw();
    }
    /** What was chosen before, from the To dos it left; with none, each setting where the rules start it. */
    function readBack() {
      const kept = new Map(K.tasks(book()).map(t => [t.id, t.text])), any = [...sets, ...checks].some(x => kept.has(idOf(x)));
      at = {};
      said = {};
      for (const s of sets) at[s.id] = any ? Math.max(0, s.stops.findIndex((v, i) => i && s.todo(v) === kept.get(idOf(s)))) : s.stops.indexOf(s.start);
      if (any) for (const c of checks) said[c.id] = kept.get(idOf(c)) === c.fix ? 'no' : kept.has(idOf(c)) ? undefined : 'ok';
    }
    /** Everything chosen, as the To dos it makes: { id, text, due }. A question not answered is itself one. */
    const wanted = () => [...checks.filter(c => said[c.id] !== 'ok').map(c => ({ x: c, text: said[c.id] === 'no' ? c.fix : c.ask, due: c.due })),
      ...sets.filter(s => at[s.id]).map(s => ({ x: s, text: s.todo(s.stops[at[s.id]]), due: s.due }))].map(({ x, text, due }) => ({ id: idOf(x), text, due: `${year + 1}-${due}` })).sort((p, q) => (p.due < q.due ? -1 : p.due > q.due ? 1 : 0));
    const keptTasks = () => K.tasks(book()).filter(t => t.id.startsWith(`season-${year + 1}-`)).sort((p, q) => (p.due < q.due ? -1 : 1));
    function add() {
      const want = wanted(), old = keptTasks();
      let next = book();
      for (const t of old) if (!want.some(w => w.id === t.id)) next = K.removeTask(next, t.id);
      for (const w of want) if (!old.some(t => t.id === w.id && t.text === w.text)) next = K.task(next, { ...w, date: today(), at: stamp() });
      if (App.saveWaterFeed(next, 'Season To do')) UI.toast('Added to To do', { label: 'Undo', run: App.undo });
      draw();
    }
    function tick(id, done) {
      App.saveWaterFeed(K.tick(book(), id, done ? today() : null, stamp()), done ? 'Season To do done' : 'Season To do not done');
      draw();
    }

    const spot = (s, i) => (s.stops[i] - s.lo) / (s.hi - s.lo), place = x => `calc(var(--p) + (100% - 2 * var(--p)) * ${x.toFixed(4)})`;
    function draw() {
      if (!on) return;
      if (state !== 'ready') {
        const words = { asking: 'Reading last season…', none: `No record of the ${year} season to work from yet.`, failed: 'Last season could not be read.' }[state];
        host.innerHTML = `<div class="card cl-note" role="status"><span>${words}</span>${state === 'failed' ? '<button type="button" class="btn" data-do="again">Try again</button>' : ''}</div>`;
        return;
      }
      const S = sets.filter(here), Q = checks.filter(here);
      host.innerHTML = `<p class="cs-lead">Move a setting, see <span>${year}</span><svg viewBox="0 0 34 15" aria-hidden="true">${path('M2 7.5H31M25 2L31 7.5L25 13', line(3.4))}</svg><b>${year + 1}</b></p><div class="cs-tot"></div>` +
        (S.length ? `<section class="card cs-set" aria-label="Settings">${S.map((s, i) => (i && S[i - 1].costsCrop === s.costsCrop ? '' : `<header class="cs-grp"><h3>${s.costsCrop ? 'Your call' : 'Worth doing'}</h3>${s.costsCrop ? `<span>These cost the crop, so they start as in ${year}</span>` : ''}</header>`) + rowHTML(s)).join('')}</section>` : '') +
        (Q.length ? `<section class="card cs-chk" aria-label="Checks"><header class="cs-grp"><h3>Check at the houses</h3><span>A fault counts only once you find it</span></header>${Q.map(q => `<div class="cs-q" data-id="${q.id}">${icon(q.icon)}<div class="cs-nt"><b>${nb(q.ask)}</b><span>${nb(q.sub)}</span></div><div class="cs-ans" role="group" aria-label="${esc(q.ask)}"><button type="button" data-a="ok">${esc(q.ok)}</button><button type="button" data-a="no">${esc(q.no)}</button></div><div class="cs-im"></div></div>`).join('')}</section>` : '') +
        '<div class="cs-end"></div>';
      update();
    }
    const rowHTML = s => `<div class="cs-rw" data-id="${s.id}">${icon(s.icon)}<div class="cs-nt"><b>${nb(s.title)}</b><span>${nb(s.sub)} <button type="button" class="cl-link cs-why" data-do="why" aria-label="Why: ${esc(s.title)}">Why</button></span></div>
      <div class="cs-tk${s.band ? ' banded' : ''}" role="slider" tabindex="0" aria-label="${esc(s.title)}" aria-valuemin="0" aria-valuemax="${s.stops.length - 1}" data-hook="season-${s.id}"><i class="cs-rail"></i>${s.band ? `<span class="cs-band" style="left:${place((s.band[0] - s.lo) / (s.hi - s.lo))};right:calc(100% - ${place((s.band[1] - s.lo) / (s.hi - s.lo))})"><i>Crop guide</i></span>` : ''}${s.stops.map((v, i) => `<span class="cs-tick" style="left:${place(spot(s, i))}"><i>${esc(word(s, v)).replace(' °F', '°')}</i></span>`).join('')}<span class="cs-ar"><s></s></span><span class="cs-pl was" style="left:${place(spot(s, 0))}">${nb(word(s, s.stops[0]))}</span><span class="cs-pl now"></span></div>
      <div class="cs-im" aria-live="polite"></div><p class="cs-wt" hidden></p></div>`;
    function update() {
      const all = [...sets, ...checks];
      totals(sum({ tomato }), sum(movesOf(all)), ['low', 'high'].map(how => sum(movesOf(all), how)));
      for (const s of sets.filter(here)) {
        const r = $(`.cs-rw[data-id=${s.id}]`), i = at[s.id], v = s.stops[i], track = r.querySelector('.cs-tk'), now = r.querySelector('.now'), ar = r.querySelector('.cs-ar'), x = spot(s, i), x0 = spot(s, 0);
        r.classList.toggle('home', !i);
        track.setAttribute('aria-valuenow', i);
        track.setAttribute('aria-valuetext', i ? `${word(s, v)}, from ${word(s, s.stops[0])}` : `${word(s, v)}, as in ${year}`);
        now.innerHTML = nb(word(s, v));
        now.style.left = place(x);
        ar.className = 'cs-ar ' + (x < x0 ? 'left' : 'right');
        ar.style.left = `calc(${place(Math.min(x, x0))} + var(--h))`;
        ar.style.right = `calc(100% - ${place(Math.max(x, x0))} + var(--h))`;
        r.querySelectorAll('.cs-tick').forEach((t, j) => t.classList.toggle('on', j === i || !j));
        r.querySelector('.cs-im').innerHTML = i ? effectHTML(effect(s)) + `<span class="cs-crop">${nb('Crop: ' + s.crop(v, shownHouses().filter(h => s.houses.includes(h))).replace(/^./, c => c.toLowerCase()))}</span>` : `<span class="cs-as">As in ${year}. Move it to see.</span>`;
        const w = r.querySelector('.cs-wt');
        w.hidden = why !== s.id;
        w.innerHTML = nb(s.why);
        r.querySelector('.cs-why').setAttribute('aria-expanded', String(why === s.id));
      }
      for (const q of checks.filter(here)) {
        const r = $(`.cs-q[data-id=${q.id}]`), a = said[q.id], e = effect(q, { [q.id]: true });
        r.querySelectorAll('[data-a]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.a === a)));
        const less = e.filter(z => z.by < 0).map(z => TOTAL[z.k][2](-z.by) + ' ' + TOTAL[z.k][1]).join(', ');
        r.querySelector('.cs-im').innerHTML = a === 'ok' ? '<span class="cs-as">Nothing to fix</span>' : a === 'no' ? effectHTML(e) : less ? `<span class="cs-as">${nb('If not, fixing it takes off ' + less)}</span>` : '';
      }
      foot();
    }
    function foot() {
      const want = wanted(), kept = keptTasks(), same = kept.length === want.length && want.every(w => kept.some(t => t.id === w.id && t.text === w.text));
      const moved = sets.some(s => at[s.id] !== s.stops.indexOf(s.start));
      const day = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      $('.cs-end').innerHTML = (kept.length ? `<section class="card cs-did" aria-label="On your To do"><header class="cs-grp"><h3>On your To do</h3></header><ul>${kept.map(t => `<li><label><input type="checkbox" data-task="${esc(t.id)}"${t.done ? ' checked' : ''}><time>${t.due ? day(t.due) : ''}</time><span>${nb(t.text)}</span></label></li>`).join('')}</ul></section>` : '') +
        (same ? '' : `<button type="button" class="btn primary cs-go" data-do="add" data-hook="season-add"${want.length || kept.length ? '' : ' disabled'}>${kept.length ? 'Update To do' : want.length ? `Add ${want.length} to To do` : 'Nothing to add yet'}</button>`) +
        (moved ? '<button type="button" class="btn" data-do="back">Back to suggested</button>' : '') +
        `<details class="cs-fine"><summary>How ${year + 1} is worked out</summary><p>${nb(`Estimates for April 2 to November 12, and the likely range for each, with ${year}’s weather and what the vents and heaters really did each night. A damp night averages 85% humidity or more; Glass GH has no humidity sensor. Each effect is what that change adds after the ones above it. Gas is Houses A and B at 2 therms an hour and $1.977 a therm, not checked against a bill. Nothing here is sent to a controller.`)}</p></details>`;
    }
    function totals(was, now, ends) {
      const box = $('.cs-tot'), keys = SAME.filter(k => was[k] !== null), mine = ++run, t0 = performance.now();
      if (box.dataset.k !== keys.join()) {
        box.dataset.k = keys.join();
        box.dataset.n = keys.length;
        box.innerHTML = keys.map(k => `<div class="card cs-tl" data-k="${k}"><span>${nb(TOTAL[k][0])}</span><div class="cs-fg"><b></b><i></i></div><div class="cs-sh" role="img"><i></i><span><s></s></span></div><div class="cs-ft"><span class="cs-by"></span><span class="cs-rg"></span></div></div>`).join('');
      }
      const jobs = keys.map(k => {
        const e = box.querySelector(`[data-k=${k}]`), f = TOTAL[k][2], b = e.querySelector('b'), A = was[k], B = now[k], from = b.dataset.v === undefined ? B : Number(b.dataset.v);
        e.classList.toggle('same', A === B);
        e.classList.toggle('up', B > A);
        e.querySelector('.cs-fg i').textContent = f(A);
        e.querySelector('.cs-sh i').style.width = (A ? Math.min(1, B / A) * 100 : 100).toFixed(2) + '%';
        e.querySelector('.cs-sh').setAttribute('aria-label', `${TOTAL[k][0]}: ${f(A)} in ${year}, ${f(B)} in ${year + 1}`);
        e.querySelector('.cs-by').innerHTML = house === 'all' ? Object.entries(now.by).filter(([, v]) => v[k] !== null).map(([h, v]) => `<span>${esc(name(h).replace(/^House /, '').replace(/ GH$/, ''))} <b>${f(v[k])}</b></span>`).join('') : '';
        const g = ends.map(x => x[k]).sort((p, q) => p - q);
        e.querySelector('.cs-rg').textContent = g[1] > g[0] ? `likely ${f(g[0])} to ${f(g[1])}` : '';
        return q => {
          b.dataset.v = from + (B - from) * q;
          b.textContent = f(Number(b.dataset.v));
        };
      });
      const step = t => {
        if (mine !== run) return;
        const q = still.matches ? 1 : Math.min(1, Math.max(0, (t - t0) / 240));
        for (const j of jobs) j(1 - (1 - q) ** 3);
        if (q < 1) requestAnimationFrame(step);
      };
      step(t0);
    }

    const setOf = t => sets.find(s => s.id === t.closest('.cs-rw').dataset.id);
    function put(s, i) {
      i = Math.max(0, Math.min(s.stops.length - 1, i));
      if (at[s.id] === i) return;
      at[s.id] = i;
      update();
    }
    let drag = null;
    function pick(x) {
      const s = setOf(drag), box = drag.getBoundingClientRect(), p = parseFloat(getComputedStyle(drag).getPropertyValue('--p')), v = (x - box.left - p) / (box.width - 2 * p);
      put(s, s.stops.reduce((best, _, i) => (Math.abs(spot(s, i) - v) < Math.abs(spot(s, best) - v) ? i : best), 0));
    }
    host.addEventListener('pointerdown', e => {
      const t = e.target.closest('.cs-tk');
      if (!t || e.button) return;
      drag = t;
      t.setPointerCapture(e.pointerId);
      pick(e.clientX);
    });
    host.addEventListener('pointermove', e => { if (drag && e.buttons) pick(e.clientX); });
    for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, () => { drag = null; });
    host.addEventListener('keydown', e => {
      const t = e.target.closest('.cs-tk'), way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!t || (!way && e.key !== 'Home')) return;
      e.preventDefault();
      e.stopPropagation();   // the page's own arrow keys turn from house to house
      const s = setOf(t);
      put(s, way ? at[s.id] + way * (s.stops[1] > s.stops[0] ? 1 : -1) : 0);
    });
    host.addEventListener('change', e => { if (e.target.dataset.task) tick(e.target.dataset.task, e.target.checked); });
    host.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const what = b.dataset.do;
      if (b.dataset.a) {
        const id = b.closest('.cs-q').dataset.id;
        said[id] = said[id] === b.dataset.a ? undefined : b.dataset.a;
        update();
      } else if (what === 'why') {
        const id = b.closest('.cs-rw').dataset.id;
        why = why === id ? null : id;
        update();
      } else if (what === 'add') add();
      else if (what === 'again') load();
      else if (what === 'back') {
        for (const s of sets) at[s.id] = s.stops.indexOf(s.start);
        update();
        $('.cs-tk').focus({ preventScroll: true });
      }
    });
    return {
      isOn: () => on,
      house: () => house,
      show(yes) {
        if (on === yes) return;
        on = yes;
        house = 'all';
        host.hidden = !yes;
        onShow();
        if (!yes) return;
        if (state === 'ready' && year === lastSeason(today())) {
          readBack();
          draw();
        } else load();
      },
      turn(id) {
        house = id;
        why = null;
        draw();
      },
      forget() {   // another sign-in: another farm's season, or none
        asked += 1;
        state = '';
        rows = [];
        if (on) load();
      }
    };
  }
  const api = { start, seasonRows, lastSeason };
  root.LRFClimateSeason = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
