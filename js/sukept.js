/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Successions in the plan, on the Map (js/mapsuccession.js): every succession the plan keeps, and every crop sown on two days or more without
 * being kept as one, each with its season week by week and the next sowing. The one that is pressed stands on its beds, and there its sowings
 * still to come are moved, spaced again, left out or taken out.
 *
 *   const kept = LRFSuKept.create(shell)        shell: what js/mapsuccession.js lends it
 *   kept.open(id), kept.parts(), kept.marks(), kept.press(bed), kept.esc(), kept.title()
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession, Parts = root.LRFParts, W = root.LRFSuWeeks;
  const { h, day, num } = UI, dollars = UI.dollars, plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
  const span = (a, z) => (+a === +z ? day(a) : UI.span(a, z).replace(/\s*[–-]\s*/, ' to ')), low = crop => UI.cropName(crop.name).toLowerCase();
  const started = r => (r.sow && r.sow < r.field ? r.sow : r.field);

  function create(shell) {
    const { desk, eng, say, tile, disc, head, quiet } = shell, Su = root.LRFSuccessions;
    let memo = { eng: null, list: null };

    /** Its jobs that begin it: sown, or set in the bed. A planting nothing has been recorded of is still to come. */
    function begun(e, p) {
      const steps = root.LRFWeek.steps(e, p).filter(s => ['sow', 'field'].includes(s.kind));
      return { done: steps.some(s => s.done || s.passed), first: steps[0] || null };
    }
    /** What the page lists, the next to sow first: { id, run, crop, varietyId, unit, list: [{ p, r, done, first }], next, late }. */
    function all() {
      const e = eng(), today = App.today();
      if (memo.eng === e && memo.today === today) return memo.list;
      const sh = App.shows(e), of = p => ({ p, r: e.calc(p), ...begun(e, p) }), order = (a, b) => a.r.field - b.r.field, list = [];
      const add = (id, run, plants) => {
        const mine = plants.filter(p => sh.planting(p)).map(of).filter(x => x.r).sort(order), crop = e.crop(run ? run.cropId : mine[0] && mine[0].p.cropId);
        if (!crop || !mine.length || !mine.some(x => desk.lay().bed(x.r.b.id))) return;
        const next = mine.find(x => !x.done && x.first), kinds = new Set(mine.map(x => x.p.varietyId || '')), late = next && E.d2s(next.first.planned) < today ? E.dayDiff(E.s2d(today), next.first.planned) : 0;
        list.push({ id, run, crop, varietyId: kinds.size === 1 ? [...kinds][0] : '', list: mine, next, late, unit: Su.draft.unit(e, crop, (run && run.thing) || '', kinds.size === 1 ? [...kinds][0] : '') });
      };
      for (const run of App.runs().filter(Su.kept.shown)) if (['bed', undefined].includes(run.kind)) add(run.id, run, S.runPlantings(e.plan, run.id));
      const alone = new Map(), runs = new Set(App.runs().map(r => r.id));
      for (const p of e.plan.plantings) if (!(p.run && runs.has(p.run.id)) && Su.plans(e, e.crop(p.cropId)) && e.isSoilBed(e.bedOf(p.bedId))) alone.set(p.cropId, [...(alone.get(p.cropId) || []), p]);
      for (const [cropId, plants] of alone) if (new Set(plants.map(p => p.date)).size > 1) add(`crop ${cropId}`, null, plants);
      list.sort((a, b) => (a.next ? +a.next.first.planned : 9e15) - (b.next ? +b.next.first.planned : 9e15));
      memo = { eng: e, today, list };
      return list;
    }
    const picked = () => {
      const st = shell.state, list = all();
      return list.find(x => x.id === st.pick) || (Parts.onPhone() ? null : list[0]) || null;   // a phone shows the list first, or the one that was pressed
    };
    function open(id) {
      const list = all(), one = list.find(x => x.id === id) || (Parts.onPhone() ? null : list[0]), at = one && (one.next || one.list[0]).r.b.id;
      shell.take({ at: 'kept', pick: one ? one.id : '', change: null }, desk.lay().bed(at) ? at : undefined);
      return true;
    }
    function choose(x) {
      const st = shell.state;
      Object.assign(st, { pick: x.id, change: null });
      shell.seeGarden((x.next || x.list[0]).r.b.id);
      shell.draw();
    }
    const lateSaid = n => (n < 7 || (n < 14 && n > 7) ? `${plural(n, 'day')} late` : n === 7 ? 'a week late' : `${num(Math.floor(n / 7))} weeks late`);
    const nextSaid = x => {
      if (!x.next) return [h('small', 'all of it sown')];
      const bed = say().where(x.next.r.b.id), sow = x.next.first.kind === 'sow' || !(x.next.r.sow && x.next.r.sow < x.next.r.field);
      return x.late ? [h('b', { dataset: { hot: '' } }, `${sow ? 'Sow' : 'Plant'} today`), h('small', `${bed}, ${lateSaid(x.late)}`)] : [h('b', `${sow ? 'Sow' : 'Plant'} ${day(x.next.first.planned)}`), h('small', `for ${bed}`)];
    };
    const readOf = x => W.read(eng(), { cropId: x.crop.id, unit: x.unit, thing: (x.run && x.run.thing) || '', mine: x.list.map(({ p, r }) => ({ p, r })), gone: x.list.map(({ p, r }) => ({ p, r })) });
    const gives = (x, read) => (read.own ? `${W.amount(read.own.total, read)}${read.own.worth > 0 ? `, ${dollars(read.own.worth)}` : ''}` : plural(x.list.length, 'planting'));

    // ── the list, under the garden ──
    function rows() {
      const list = all(), here = picked(), read = list.map(readOf), has = read.flatMap(r => r.list.filter(w => w.own > 1e-6).map(w => w.i)), most = Parts.onPhone() ? 30 : Math.max(12, Math.min(52, Math.floor((shell.room() - 496) / 20))), a = has.length ? Math.min(...has) : 0, from = Math.max(a, Math.min(Math.max(0, read[0].at(E.s2d(App.today()))) - 2, Math.max(a, (has.length ? Math.max(...has) : 0) - most + 1))), z = Math.min(51, from + most - 1, has.length ? Math.max(...has) : 51);
      return [h('header', h('h3', 'Successions in the plan'), W.months(read[0].list, from, z), h('small', 'Next')),
        h('div.np-su-kept', list.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(x === here), dataset: { hook: 'su-kept-row', key: 'kept' + x.id, run: x.id }, onclick: () => choose(x) }, tile(x.crop.id, x.varietyId),
          h('span', h('b', UI.cropName(x.crop.name)), h('small', gives(x, read[i]))), W.squares(read[i].list.map(w => ({ ...w, all: w.own })), from, z), h('span', nextSaid(x)))))];
    }

    // ── the one that is pressed ──
    const title = () => 'Successions in the plan';
    function about(x) {
      const { run } = x, many = plural(x.list.length, 'planting');
      if (!run) return `${many}, not kept as one`;
      if (x.list.length === 1) return many;
      return run.by === 'amount' && run.want > 0 ? `${F.amount(run.want, x.unit, F.groupOf(x.crop, x.unit, (App.state.plan.lrfNext || {}).groups))} a week, ${many}` : run.reach === 'refill' ? `back to back, ${many}` : `every ${plural(run.every || 0, 'day')}, ${many}`;
    }
    function panel() {
      const st = shell.state, x = picked();
      if (!x) return null;
      if (st.change) return changing(x);
      const left = x.list.filter(q => !q.done), held = x.run ? App.waiting().filter(w => w.run && w.run.id === x.run.id) : [], gaps = x.run ? Su.kept.missing(x.run, x.list, held) : [], still = root.LRFCardKit.readOnly();
      return [head(tile(x.crop.id, x.varietyId, true), UI.cropName(x.crop.name), about(x)),
        h('div.np-su-sowings', x.list.map((q, i) => h('div.np-su-sowing', { dataset: { late: q === x.next && x.late ? '' : 'no', done: q.done ? '' : 'no' } }, h('button', { type: 'button', dataset: { key: 'member' + q.p.id, hook: 'su-member', planting: q.p.id }, title: 'Its own card', onclick: () => {
          desk.back();
          App.select({ type: 'planting', id: q.p.id });
        } }, disc(q.done ? Parts.icon('tick') : num(i + 1), q.done ? 'done' : ''), h('span', h('b', say().where(q.r.b.id)), h('small', q.r.harvestDays > 0 ? `pick ${span(q.r.first, q.r.last)}` : `in the bed ${day(q.r.field)}`)),
        h('span', q.done ? h('small', `sown ${day(started(q.r))}`) : [h('b', q === x.next && x.late ? 'Sow today' : `Sow ${day(started(q.r))}`), q === x.next && x.late ? h('small', lateSaid(x.late)) : null]))))),
        gaps.length ? h('p.np-su-said', { dataset: { hook: 'su-gap' } }, `Planting ${gaps.map(k => num(k)).join(', ')} ${gaps.length === 1 ? 'is' : 'are'} not in the plan: no bed was free, or ${gaps.length === 1 ? 'it was' : 'they were'} taken out.`) : null,
        held.map(w => quiet(`${plural(1, 'planting')} of it waits for a bed, under To place`, () => {
          desk.back();
          App.setDate(E.s2d(w.date));
          App.setView('timeline');
          App.select({ type: 'waiting', id: w.id });
        }, 'su-waiting')).slice(0, 1),
        x.late && !still ? Parts.key(UI.own(say().where(x.next.r.b.id), '', ' is sown'), () => sown(x), { hook: 'su-sown' }) : null,
        !x.run || still || !left.length ? null : h('footer', Parts.key(left.length === x.list.length ? 'Remove it' : `Remove ${num(left.length)} left`, () => remove(x, left), { hook: 'su-remove' }), Parts.key('Change it', () => change(x), { look: 'go', hook: 'su-edit' }))];
    }
    /** The sowing that is late is recorded as done today, as Tasks would. */
    function sown(x) {
      const { p, first } = x.next;
      const done = App.recordWork([{ id: p.id, kind: first.kind }], { date: App.today() });
      if (done) UI.toast(`${UI.cropName(x.crop.name)}: ${first.kind === 'sow' ? 'sown' : 'planted'} today`, { label: 'Undo', run: App.undo });
    }
    async function records() {
      try {
        return await App.runEditRecords();
      } catch (_) {
        UI.toast('The work recorded for this succession could not be read. Load its copy again to change it.');
        return null;
      }
    }
    /** What is not sown yet goes; what is recorded stays. */
    async function remove(x, left) {
      const kept = await records();
      if (!kept) return;
      const whole = left.length === x.list.length, preview = whole ? null : App.previewRunEdit(x.run.id, { shift: '0', every: '', drop: left.map(q => q.p.id) }, kept);
      if (preview && preview.error) {
        UI.toast(preview.error);
        return;
      }
      if (!await desk.quietly(() => (whole ? App.removeRun(x.run.id, { plantings: true }) : App.applyRunEdit(preview)))) return;
      UI.toast(`${UI.cropName(x.crop.name)}: ${plural(left.length, 'planting')} taken out`, { label: 'Undo', run: App.undo });
    }

    // ── changing it ──
    async function change(x) {
      const kept = await records(), st = shell.state;
      if (!kept || !st || st.at !== 'kept') return;
      st.change = { shift: 0, every: null, drop: new Set(), records: kept };
      shell.draw();
    }
    const preview = x => {
      const c = shell.state.change;
      return App.previewRunEdit(x.run.id, { shift: String(c.shift), every: c.every == null ? '' : String(c.every), drop: [...c.drop] }, c.records);
    };
    function changing(x) {
      const c = shell.state.change, made = preview(x), line = root.LRFSuLines.line, set = change => {
        Object.assign(c, change);
        shell.draw();
      }, every = c.every ?? x.run.every, rows = made.rows || [];
      const after = m => (m.after && m.after.bedId && made.next ? made.next.calc(m.after) : null);
      return [head(tile(x.crop.id, x.varietyId, true), `Change ${low(x.crop)}`, 'What is recorded stays as it is'),
        h('div.np-su-body', line('Move them', Parts.stepper('Move them', num(c.shift), 'days', way => set({ shift: c.shift + way * 7 }), { least: -366, most: 366, typed: { id: 'suMapShift', set: v => set({ shift: Math.round(v || 0) }) } }), c.shift ? (c.shift < 0 ? 'sooner' : 'later') : 'as planned'),
          x.run.reach === 'refill' ? null : line('Days apart', Parts.stepper('Days apart', every ? num(every) : null, '', way => set({ every: Math.max(1, Math.min(366, (every || 7) + way)) }), { least: 1, most: 366, typed: { id: 'suMapApart', set: v => set({ every: v > 0 ? Math.round(v) : null }) } }), c.every == null ? 'as planned' : null)),
        h('div.np-su-sowings', rows.map((m, i) => {
          const p = m.before, r = p.bedId && eng().calc(p), next = after(m), out = c.drop.has(p.id);
          return h('div.np-su-sowing', { dataset: { left: out ? '' : 'no' } }, h('button', { type: 'button', disabled: m.locked, 'aria-pressed': String(!out), title: m.locked ? 'Its work is recorded' : out ? 'Put it back' : 'Leave it out', dataset: { key: 'edit' + p.id, hook: 'su-skip', planting: p.id }, onclick: () => {
            if (!c.drop.delete(p.id)) c.drop.add(p.id);
            shell.draw();
          } }, disc(m.locked ? Parts.icon('tick') : num(i + 1), m.locked ? 'done' : ''), h('span', h('b', p.bedId ? say().where(p.bedId) : 'Waits for a bed'), h('small', out ? 'left out' : next && next.harvestDays > 0 ? `pick ${span(next.first, next.last)}` : '')),
          h('span', h('b', next && !out ? `Sow ${day(started(next))}` : ''), r && next && +started(r) !== +started(next) ? h('small', `was ${day(started(r))}`) : null)));
        })),
        made.error ? h('p.np-su-said', { role: 'alert', dataset: { hot: '' } }, made.error) : quiet('Keep them as single plantings', () => apart(x), 'su-apart'),
        h('footer', Parts.key('Not now', () => {
          shell.state.change = null;
          shell.draw();
        }), Parts.key('Save', () => save(made, x), { look: 'go', shut: !!made.error || !(made.ops && made.ops.length), hook: 'su-save' }))];
    }
    /** The weeks as they would be, with the outline of how they were. */
    function changedWeeks(x) {
      const made = preview(x), was = readOf(x);
      if (made.error || !made.next) return null;
      const next = made.rows.map(m => m.after).filter(p => p && p.bedId).map(p => ({ p, r: made.next.calc(p) })).filter(q => q.r), read = W.read(eng(), { cropId: x.crop.id, unit: x.unit, thing: x.run.thing || '', mine: next, gone: x.list.map(({ p, r }) => ({ p, r })) });
      const picks = next.filter(q => q.r.harvestDays > 0), from = picks.reduce((a, q) => (!a || q.r.first < a ? q.r.first : a), null), to = picks.reduce((a, q) => (!a || q.r.last > a ? q.r.last : a), null);
      if (!read.own || !from) return [h('header', h('h2', 'None of it left'))];
      const { list, size } = shell.frame(read, from, to);
      return [h('header', h('h2', W.amount(read.own.total, read), read.own.worth > 0 ? h('span', dollars(read.own.worth)) : null), h('p', `picked ${span(from, to)}${was.own && Math.abs(was.own.total - read.own.total) > 0.05 ? `, was ${W.amount(was.own.total, was)}` : ''}`), W.chips(list, { filled: false })),
        W.chart(list, read, { place: shell.place, size, want: x.run.by === 'amount' ? +x.run.want || 0 : 0, was: new Map(was.list.map(w => [w.i, w.all])), marks: picks.map((q, i) => ({ n: i + 1, id: q.p.id, week: shell.middle(read, { firstPick: q.r.first, lastPick: q.r.last }) }))})];
    }
    /** One succession's own weeks, among all there is of its crop. */
    function seasonOf(x) {
      const read = readOf(x), picks = x.list.filter(q => q.r.harvestDays > 0);
      if (!read.own || !picks.length) return [h('header', h('h2', plural(x.list.length, 'planting')))];
      const from = picks.reduce((a, q) => (q.r.first < a ? q.r.first : a), picks[0].r.first), to = picks.reduce((a, q) => (q.r.last > a ? q.r.last : a), picks[0].r.last), { list, size } = shell.frame(read, from, to);
      return [h('header', h('h2', W.amount(read.own.total, read), read.own.worth > 0 ? h('span', dollars(read.own.worth)) : null), h('p', `picked ${span(from, to)}`), W.chips(list, { filled: false })), W.chart(list, read, { mine: 'This one', adds: false, place: shell.place, size, want: x.run && x.run.by === 'amount' ? +x.run.want || 0 : 0 })];
    }
    async function save(made, x) {
      if (!await desk.quietly(() => App.applyRunEdit(made))) return;
      if (shell.state) shell.state.change = null;
      UI.toast(`${UI.cropName(x.crop.name)}: changes saved`, { label: 'Undo', run: App.undo });
    }
    async function apart(x) {
      if (!await desk.quietly(() => App.removeRun(x.run.id, {}))) return;
      if (shell.state) shell.state.change = null;
      UI.toast(`${UI.cropName(x.crop.name)}: ${plural(x.list.length, 'planting')}, each on its own now`, { label: 'Undo', run: App.undo });
    }

    /** With no succession in the plan: what one is, and the first step. */
    function none() {
      const bed = desk.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).find(b => say().isOpen(b.id, desk.day())), beds = desk.lay().gardens.some(g => g.kind === 'beds');
      return [h('header', h('h3', 'No succession in the plan yet')), h('p.np-su-said', { dataset: { hook: 'su-none' } }, 'A succession is one crop planted again and again, so that there is some to pick every week.'),
        !beds ? Parts.key('Add a bed', () => {
          desk.back();
          App.setView('plan');
        }, { look: 'go', hook: 'su-first' }) : bed ? Parts.key(UI.own(say().where(bed.id), 'Plan one in '), () => shell.start(bed.id), { look: 'go', hook: 'su-first' }) : null];
    }

    return {
      open, title,
      parts() {
        const x = picked();
        if (!all().length) return { panel: null, weeks: none() };
        return { panel: panel(), weeks: (shell.state.change && changedWeeks(x)) || (x && Parts.onPhone() ? seasonOf(x) : rows()) };
      },
      marks() {
        const x = picked(), beds = new Map();
        if (!x) return [];
        x.list.forEach((q, i) => {
          const id = q.r.b.id, late = q === x.next && !!x.late, had = beds.get(id), said = q.done ? '' : late ? 'Sow today' : q.r.sow && q.r.sow < q.r.field ? `Plant ${day(q.r.field)}` : `Sow ${day(q.r.field)}`, n = q.done ? '✓' : i + 1;
          if (!had) beds.set(id, { bed: id, look: late ? 'late' : q.done ? 'done' : 'own', words: said, ns: [n], crop: UI.cropName(x.crop.name), laid: { p: q.p, r: q.r } });
          else Object.assign(had, { ns: [...had.ns, n], words: had.words || said, look: late ? 'late' : had.look === 'done' ? (q.done ? 'done' : 'own') : had.look });
        });
        return [...beds.values()];
      },
      press(bed) {
        const x = all().find(q => q.list.some(m => m.r.b.id === bed));
        if (!x) return false;
        const now = picked();
        if (now && now.id === x.id) return false;   // pressed again: the bed's own card
        choose(x);
        return true;
      },
      esc() {
        const st = shell.state;
        if (st.change) st.change = null;
        else if (Parts.onPhone() && st.pick) st.pick = '';
        else return false;
        shell.draw();
        return true;
      }
    };
  }
  root.LRFSuKept = { create };
})(window);
