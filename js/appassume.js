/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Crop data's figures, yields, sales, things sold, audit, farm dates, features and farm/garden settings: extracted from js/app.js (#267). */
(function (root) {
  'use strict';

  /** Wire assumptions, yields, things sold, audit, farm dates and feature switches against the host app state. */
  function create(ctx) {
    const {
      E,
      Lib,
      IO,
      UI,
      toast,
      state,
      uid,
      clone,
      elsewhere,
      setDate,
      isSample,
      noted,
      planYear,
      bedLabel,
      cropLabel,
      withOps,
      commit,
      refuse,
      undo,
      names,
      worthOf,
      worthSaid,
      dollars,
      FD,
      save,
      held   // set in a draft (below): what this copy of the module writes to in place of the plan
    } = ctx;

    // ───────────────────────── assumptions ─────────────────────────
    // A change to the list, or to a garden's growing conditions, is a statement about the world, not
    // an edit to the plan. It is never refused. What it does to the plan is shown first when it would
    // book two crops into the same ground; those then wait on the overview under "To settle".
    const forecastOf = eng => (root.LRFForecast.kept ? root.LRFForecast.kept(eng) : root.LRFForecast.build(eng));
    const sameRect = (a, b) => (!a && !b) || (Boolean(a && b) && a.a0 === b.a0 && a.a1 === b.a1 && a.x0 === b.x0 && a.x1 === b.x1);
    const sameDate = (a, b) => (a === Infinity && b === Infinity) || (!a && !b) || (Boolean(a && b) && +a === +b);
    /** Beds whose conflict pairs could differ between `before` and `after`: only those need `conflicts()` checked. */
    function dirtyBedsBetween(before, after) {
      const dirty = new Set();
      const p0 = before.plan;
      const p1 = after.plan;
      const sameGlobals = p0.assumptions === p1.assumptions
        && p0.crops === p1.crops
        && p0.varieties === p1.varieties
        && p0.beds === p1.beds
        && p0.gardens === p1.gardens
        && p0.settings === p1.settings
        && p0.containers === p1.containers
        && p0.nursery === p1.nursery
        && p0.cropUnits === p1.cropUnits;
      if (p0.gardens !== p1.gardens) {
        const changedGardens = new Set();
        for (const g1 of p1.gardens || []) {
          const g0 = (p0.gardens || []).find(g => g.id === g1.id);
          if (!g0 || g0.active !== g1.active) changedGardens.add(g1.id);
        }
        for (const g0 of p0.gardens || []) {
          if (!(p1.gardens || []).some(g => g.id === g0.id)) changedGardens.add(g0.id);
        }
        if (changedGardens.size) {
          for (const b of p1.beds || []) if (changedGardens.has(b.gardenId)) dirty.add(b.id);
          for (const b of p0.beds || []) if (changedGardens.has(b.gardenId)) dirty.add(b.id);
        }
      }
      if (p0.beds !== p1.beds) {
        for (const b1 of p1.beds || []) {
          const b0 = before.bedOf(b1.id);
          if (b0 === b1) continue;
          if (!b0 || before.capOf(b0) !== after.capOf(b1) || b0.type !== b1.type || b0.active !== b1.active || b0.liveTrayPool !== b1.liveTrayPool || JSON.stringify(b0.restPeriods || null) !== JSON.stringify(b1.restPeriods || null)) {
            dirty.add(b1.id);
          }
        }
        for (const b0 of p0.beds || []) {
          if (!after.bedOf(b0.id)) dirty.add(b0.id);
        }
      }
      for (const p of p1.plantings || []) {
        const q = before.planting(p.id);
        if (!q) {
          if (p.bedId) dirty.add(p.bedId);
          continue;
        }
        if (sameGlobals && p === q) continue;
        if (q.bedId !== p.bedId) {
          if (q.bedId) dirty.add(q.bedId);
          if (p.bedId) dirty.add(p.bedId);
          continue;
        }
        if (!p.bedId || dirty.has(p.bedId)) continue;
        const a = after.calc(p);
        const b = before.calc(q);
        if (Boolean(a) !== Boolean(b)) {
          dirty.add(p.bedId);
          continue;
        }
        if (!a) continue;
        const sameOcc = sameDate(before.occupancyFrom(q, b), after.occupancyFrom(p, a))
          && sameDate(before.occupancyThrough(q, b), after.occupancyThrough(p, a))
          && b.len === a.len
          && b.physicalLength === a.physicalLength
          && b.cap === a.cap
          && b.tw === a.tw
          && b.ct === a.ct
          && b.rack === a.rack
          && (b.failed || null) === (a.failed || null)
          && Boolean(q.liveTray) === Boolean(p.liveTray)
          && before.standKey(q) === after.standKey(p)
          && sameRect(before.footprint(q, b), after.footprint(p, a));
        if (!sameOcc) dirty.add(p.bedId);
      }
      for (const q of p0.plantings || []) {
        if (!after.planting(q.id) && q.bedId) dirty.add(q.bedId);
      }
      return dirty;
    }
    function pairsInBeds(eng, bedIds) {
      const set = new Set();
      for (const bedId of bedIds) {
        for (const p of eng.plantingsIn(bedId)) {
          const r = eng.calc(p);
          if (!r) continue;
          for (const o of eng.conflicts(p, r)) {
            if (!o.rest) set.add([p.id, o.p.id].sort().join('|'));
          }
        }
      }
      return set;
    }
    function overlapDiff(before, after) {
      const dirty = dirtyBedsBetween(before, after);
      if (!dirty.size) return { overlaps: 0, settled: 0 };
      const was = pairsInBeds(before, dirty);
      const now = pairsInBeds(after, dirty);
      let overlaps = 0;
      let settled = 0;
      for (const k of now) if (!was.has(k)) overlaps++;
      for (const k of was) if (!now.has(k)) settled++;
      return { overlaps, settled };
    }
    const overlapsBetween = (before, after) => overlapDiff(before, after).overlaps;
    function impact(before, after) {
      let changed = 0, later = 0, sooner = 0, most = 0;
      const byCrop = new Map();
      for (const p of after.plan.plantings) {
        const a = after.calc(p), q = before.planting(p.id), b = q && before.calc(q);
        if (!a || !b) continue;
        const shift = E.dayDiff(a.first, b.first);
        if (shift || +a.last !== +b.last) { changed++; const row = byCrop.get(p.cropId) || { cropId: p.cropId, n: 0, shifts: [] }; row.n++; row.shifts.push(shift); byCrop.set(p.cropId, row); }
        if (shift > 0) later++; else if (shift < 0) sooner++;
        if (Math.abs(shift) > Math.abs(most)) most = shift;
      }
      const { overlaps, settled } = overlapDiff(before, after);
      const worthOf = eng => forecastOf(eng).rows.reduce((n, r) => n + r.worth, 0);
      return { changed, later, sooner, most, overlaps, settled, byCrop: [...byCrop.values()], worth: [worthOf(before), worthOf(after)] };
    }
    /** The open Pull out rows on Tasks that a step puts on another day, or adds (js/week.js): each row is a crop, a place and a day. */
    function pullOuts(before, after) {
      const W = root.LRFWeek, year = planYear();
      const rows = eng => W.lines(eng, eng.plan, year).filter(l => l.section === 'out' && l.open.length);
      const dayIn = (eng, id) => { const p = eng.planting(id), st = p && W.step(eng, p, 'out'); return st && !st.done ? E.d2s(st.planned) : null; };
      const seen = new Set();
      let n = 0;
      for (const line of rows(before)) {
        for (const m of line.open) seen.add(m.p.id);
        if (line.open.some(m => dayIn(after, m.p.id) !== line.date)) n++;
      }
      return n + rows(after).filter(line => line.open.some(m => !seen.has(m.p.id))).length;
    }
    /** `options.shown`: whoever called has shown what the step does, worth and ground booked twice included, and the grower agreed. */
    async function assume(label, ops, options = {}) {
      if (held) return held.take(label, ops, options);
      const basePlan = state.plan;
      for (const own of options.owns || []) {
        const kept = keptOwn(...own, ops);
        options = { ...options, more: [options.more, kept.more].filter(Boolean).join(' · '), offers: [...(options.offers || []), ...(kept.offers || [])] };
      }
      const plan = withOps(basePlan, ops, 'do');
      const engine = E.create(plan, Lib);
      const hit = impact(state.engine, engine);
      const moves = hit.changed && !hit.most ? `${hit.changed} planting${hit.changed === 1 ? ' ends its' : 's end their'} harvest on another day` : hit.changed ? `${hit.changed} planting${hit.changed === 1 ? '' : 's'} ${hit.later && hit.sooner ? `shift${hit.changed === 1 ? '' : 's'}` : hit.later ? `harvest${hit.changed === 1 ? 's' : ''} later` : `harvest${hit.changed === 1 ? 's' : ''} sooner`}, by up to ${Math.abs(hit.most)} day${Math.abs(hit.most) === 1 ? '' : 's'}` : 'No planting’s dates change';
      const line = row => { const c = engine.crop(row.cropId), lo = Math.min(...row.shifts), hi = Math.max(...row.shifts), days = lo === hi ? Math.abs(hi) : `${Math.min(Math.abs(lo), Math.abs(hi))} to ${Math.max(Math.abs(lo), Math.abs(hi))}`; return UI.h('li', UI.h('b', c ? c.name : 'Crop'), ` ${row.n} planting${row.n === 1 ? '' : 's'}, ${lo === 0 && hi === 0 ? 'harvest ends on another day' : `${days} day${hi === 1 || hi === -1 ? '' : 's'} ${lo < 0 && hi > 0 ? 'either way' : hi > 0 ? 'later' : 'sooner'}`}`); };
      const detail = hit.changed ? UI.h('ul.moves', { id: 'assumeMoves' }, hit.byCrop.sort((a, b) => b.n - a.n).map(line)) : null;
      // what the change does to the season's worth, and to ground booked twice, is said with it
      const worth = Math.abs(hit.worth[1] - hit.worth[0]) >= 0.5 ? `projected revenue goes from ${dollars(hit.worth[0])} to ${dollars(hit.worth[1])}` : options.shown ? `projected revenue stays ${dollars(hit.worth[0])}` : '';
      const settles = hit.settled ? `${hit.settled} double booking${hit.settled === 1 ? ' is' : 's are'} settled` : '';
      const outs = hit.changed ? pullOuts(state.engine, engine) : 0;
      const also = [worth, settles, outs ? `${outs} Pull out row${outs === 1 ? '' : 's'} on Tasks move${outs === 1 ? 's' : ''} with it` : ''].filter(Boolean).join(' · ');
      const asks = (options.asks || []).join(' ');   // what a waiting figure asks before it is saved, said in the one window
      if (hit.overlaps && !options.shown) {
        const ok = await UI.confirm({ title: label, confirmLabel: 'Apply', body: `${moves}. ${hit.overlaps} pair${hit.overlaps === 1 ? '' : 's'} of plantings would then be booked into the same ground. They are not refused, because the plan was only ever as good as the number. They will wait under “Loose ends”.${also ? ' Also: ' + also + '.' : ''}${asks && ' ' + asks}`, detail });
        if (!ok) return false;
      } else if (asks) {
        if (!await UI.confirm({ title: label, confirmLabel: 'Apply', body: `${asks} ${moves}. One undo takes it all back.`, detail })) return false;
      } else if (options.ask && hit.changed && !options.shown) {
        // Several lines of the list changed at once: say what moves before it does.
        if (!await UI.confirm({ title: label, confirmLabel: 'Apply', body: `${moves}. No new double bookings. One undo takes it all back.`, detail })) return false;
      }
      // the plan moved while the window stood open: steps worked out on the plan before would write over what arrived
      if (options.together && state.plan !== basePlan) return 'moved';
      if (!commit(label, ops, { unchecked: true, noted: options.together, prebuilt: { basePlan, plan, engine } })) return false;
      // `options.more` and `options.offers`: what else is so after the step, and what can be done about it from the answer (L3)
      // `options.still`: a step that is not meant to move a harvest says so only when it does move one
      const led = hit.changed || (!also && !options.still) ? moves.charAt(0).toLowerCase() + moves.slice(1) : '';
      toast([label, led, also, options.more].filter(Boolean).join(' · '), [{ label: 'Undo', run: undo }, ...(options.offers || [])]);
      return true;
    }
    // Keep this in settings: older planners can remove `assumptions` when its last crop figure is cleared.
    const validOverplanting = pct => Number.isFinite(pct) && pct >= 0 && pct <= 1000;
    function weeklyOverplanting(plan = state.plan) {
      const setting = plan.settings?.weeklyOverplanting;
      return setting?.v === 1 && validOverplanting(setting.pct) ? setting.pct : null;
    }
    const OVER_SNAP = 'Before setting weekly overplanting';
    async function setWeeklyOverplanting(pct) {
      if (elsewhere()) return refuse(elsewhere());
      if (pct !== null && !validOverplanting(pct)) return refuse('Enter a percentage from 0 to 1000, or leave it blank.');
      const plan = state.plan, before = plan.settings, setting = before.weeklyOverplanting;
      if (setting != null && setting.v !== 1) return refuse('Open this plan in a planner that supports its weekly overplanting setting.');
      if (pct === weeklyOverplanting(plan)) return false;
      if (!setting && !isSample()) {
        const kept = await save.snapshot(OVER_SNAP, { plan, quiet: true });
        if (!kept) return refuse('Weekly overplanting could not be saved because the plan as it was could not be kept first.');
        if (state.plan !== plan) return refuse('The plan changed while it was being kept. Enter the weekly overplanting again.');
      }
      const label = pct == null ? 'Weekly overplanting cleared' : `Weekly overplanting set to ${pct}%`;
      const after = { ...before, weeklyOverplanting: { v: 1, pct } };
      if (!commit(label, [{ kind: 'settings', before, after }], { unchecked: true, page: true })) return false;
      toast(label, { label: 'Undo', run: undo });
      return true;
    }
    // Farm-wide last picking day per place (#555): off until the grower sets it, never defaulted.
    const LAST_PICKING_PLACES = { field: 'Field', tunnel: 'Unheated tunnel', heated: 'Heated greenhouse', tower: 'Towers' };
    const isLastPickingPlace = env => typeof env === 'string' && Object.prototype.hasOwnProperty.call(LAST_PICKING_PLACES, env);
    const validMonthDay = md => typeof md === 'string' && /^\d{2}-\d{2}$/.test(md) && E.validDate(E.s2d('2000-' + md));
    function lastPicking(env = 'heated', plan = state.plan) {
      if (!isLastPickingPlace(env)) {
        return null;
      }
      const setting = plan?.settings?.lastPicking;
      if (!setting || typeof setting !== 'object' || Array.isArray(setting) || setting.v !== 1) {
        return null;
      }
      return validMonthDay(setting[env]) ? setting[env] : null;
    }
    async function setLastPicking(env, md, options = {}) {
      if (elsewhere()) {
        return refuse(elsewhere());
      }
      if (!isLastPickingPlace(env)) {
        return refuse('Choose a growing place.');
      }
      const value = md == null || md === '' ? null : md;
      if (value !== null && !validMonthDay(value)) {
        return refuse('Enter a month and day (MM-DD), or leave it blank.');
      }
      const plan = state.plan;
      const before = plan.settings || {};
      const setting = before.lastPicking;
      if (setting != null && (typeof setting !== 'object' || Array.isArray(setting) || setting.v !== 1)) {
        return refuse('Open this plan in a planner that supports its last picking setting.');
      }
      if (value === lastPicking(env, plan)) {
        return false;
      }
      const next = { v: 1 };
      for (const key of Object.keys(LAST_PICKING_PLACES)) {
        const cur = key === env ? value : (setting && validMonthDay(setting[key]) ? setting[key] : null);
        if (cur != null) {
          next[key] = cur;
        }
      }
      const after = { ...before };
      if (Object.keys(next).length > 1) {
        after.lastPicking = next;
      } else {
        delete after.lastPicking;
      }
      if (!setting && !isSample()) {
        const kept = await save.snapshot('Before setting last picking', { plan, quiet: true });
        if (!kept && save.snapsKept()) {
          return refuse('Last picking could not be saved because the plan as it was could not be kept first.');
        }
        if (state.plan !== plan) {
          return refuse('The plan changed while it was being kept. Enter the last picking day again.');
        }
      }
      const label = value == null ? `${LAST_PICKING_PLACES[env]}: last picking cleared` : `${LAST_PICKING_PLACES[env]}: last picking set to ${UI.day(E.s2d('2000-' + value))}`;
      return assume(label, [{ kind: 'settings', before, after }], options);
    }

    const blankList = () => ({ v: 1, crops: {}, varieties: {} });
    const emptyList = a => !['crops', 'varieties', 'starts', 'sell', 'sellV', 'nursery'].some(k => a[k] && Object.keys(a[k]).length);
    /** One change to the list, as a step: `edit` is handed a copy to change. Empty groups are dropped, and an empty list is no list. */
    function listStep(edit) {
      const current = state.plan.assumptions || null, next = current ? clone(current) : blankList();
      edit(next);
      for (const k of ['starts', 'sell', 'sellV', 'nursery']) if (next[k] && !Object.keys(next[k]).length) delete next[k];
      if (JSON.stringify(next) === JSON.stringify(current || blankList())) return null;
      return [{ kind: 'assume', before: current, after: emptyList(next) ? null : next }];
    }
    /** Set one figure in a cell of the list (days, or a yield), leaving what else the cell holds. No value clears it. */
    function setCell(next, kind, id, env, field, value) {
      next[kind] = next[kind] || {};
      const record = { ...(next[kind][id] || {}) }, cell = { ...(record[env] || {}) };
      if (value == null) delete cell[field]; else cell[field] = value;
      if (Object.keys(cell).length) record[env] = cell; else delete record[env];
      if (Object.keys(record).length) next[kind][id] = record; else delete next[kind][id];
    }
    /** Set, or with no days clear, the grower's days to harvest for a crop or variety in one or more growing conditions. */
    function setAssumption(kind, id, env, days, label) {
      const list = Array.isArray(env) ? env : [env];
      const val = days > 0 ? Math.round(days) : null;
      const ops = listStep(next => {
        for (const e of list) setCell(next, kind, id, e, 'dtm', val);
      });
      return ops ? assume(label, ops, kind === 'crops' && val ? { owns: [[id, list, val, label]] } : {}) : Promise.resolve(false);
    }
    /**
     * The grower's own days typed for a crop do not reach a planting whose variety has days of its own there (its row on the list, or the
     * supplier's figure), nor one that carries its own. The answer says so, and offers to set those varieties to the same days, as
     * a step of its own with its own Undo, and to see the plantings that differ from the list (L3). { more, offers }, or {}.
     */
    function keptOwn(cropId, env, days, label, ops) {
      const eng = E.create(withOps(state.plan, ops, 'do'), Lib);
      const list = Array.isArray(env) ? env : [env];
      const set = new Set(list);
      const kept = new Map();
      let own = 0;
      for (const p of eng.plan.plantings) {
        const b = p.cropId === cropId ? eng.bedOf(p.bedId) : null;
        const pEnv = b ? eng.envOf(b) : null;
        const x = pEnv && set.has(pEnv) ? eng.effective(p) : null;
        if (!x) continue;
        if (eng.pinned(p)) {
          own++;
          continue;
        }
        const v = eng.variety(p.varietyId);
        if (!(x.assumed && x.assumed.level === 'crop') && v && v.cropId === cropId) {
          let entry = kept.get(v.id);
          if (!entry) {
            entry = { v, envs: new Set() };
            kept.set(v.id, entry);
          }
          entry.envs.add(pEnv);
        }
      }
      if (!kept.size && !own) return {};
      const rows = [...kept.values()];
      const n = rows.length;
      const offers = [];
      const see = root.LRFCropCheck ? { label: 'See the plantings', run: () => root.LRFCropCheck.open() } : null;
      // the varieties' days are a step of their own: what it moves is shown first (`ask`), and its answer still offers the plantings
      if (n) {
        offers.push({
          label: `Set its ${n === 1 ? 'variety' : `${n} varieties`} too`,
          run: () => {
            const more = listStep(next => {
              for (const row of rows) {
                for (const e of row.envs) setCell(next, 'varieties', row.v.id, e, 'dtm', days);
              }
            });
            if (more) assume(`${label}, for ${names(rows.map(row => row.v.name))} too`, more, { ask: true, offers: see ? [see] : [] });
          },
        });
      }
      if (see) offers.push(see);
      const said = [n ? `${names(rows.map(row => row.v.name))} keep${n === 1 ? 's' : ''} days of ${n === 1 ? 'its' : 'their'} own` : '', own ? `${UI.num(own)} planting${own === 1 ? ' keeps its' : 's keep their'} own` : ''];
      return { more: said.filter(Boolean).join(' · '), offers };
    }
    // ── the second half of the list: what a crop is sold as, how it is picked, what it yields ──
    const figure3 = x => Math.round(x * 1000) / 1000;
    /** Set, or with null clear, a yield for a crop or variety in one or more growing conditions. It is in the crop's pattern: a total, or a week's picking. */
    function setYield(kind, id, env, value, label, how) {
      const ops = yieldOps(kind, id, env, value, how);
      return ops ? assume(label, ops, how && how.shown ? { shown: true } : {}) : Promise.resolve(false);
    }
    /**
     * The step setYield makes, not yet taken (E2d). `how`, from the card's box, for a crop's own figure only: { rows } the rows of the bed the figure was typed for, or
     * { inRow } the spacing in the row a plant's figure was typed at; the figure is then kept to six places, since it was typed for a
     * whole bed and divided by its length. Without `how` the figure alone changes if it already had a yield.
     * Clearing a yield or replacing one cleared by an older device also clears its rows or spacing.
     */
    function yieldOps(kind, id, env, value, how) {
      if (kind !== 'crops') how = undefined;   // only a crop's own figure says rows or a spacing: a variety's is as it was
      const list = Array.isArray(env) ? env : [env];
      const none = value == null || value === '' || !(+value >= 0);
      const whole = v => Number.isSafeInteger(v) && v >= 1 ? v : null;
      const inches = v => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
      return listStep(next => {
        for (const e of list) {
          const was = next[kind]?.[id]?.[e]?.yield;
          const hadYield = was != null && was !== '' && Number.isFinite(+was) && +was >= 0;
          setCell(next, kind, id, e, 'yield', none ? null : how ? Math.round(+value * 1e6) / 1e6 : figure3(+value));
          if (none || how || !hadYield) {
            const rows = none || !how ? null : whole(how.rows);
            setCell(next, kind, id, e, 'rows', rows);
            setCell(next, kind, id, e, 'inRow', none || !how || rows ? null : inches(how.inRow));
          }
        }
      });
    }
    /**
     * Change a crop's line: `change` may hold unit, price, pattern, days, keep, share, turnover, until and young; a null goes back to the default.
     * Changing between a weekly figure and a total turns the crop's yields, and its varieties', into the other, so that each place it
     * grows in gives in the season what it gave (js/cropdata.js, turnYields): a place that stood at the default gets a figure of its own.
     */
    function setSell(cropId, change, label, options) {
      const ops = sellOps(cropId, change);
      return ops ? thingsFirst(cropId, label, ops, options).then(ok => ok ? assume(label, ops, options) : false) : Promise.resolve(false);
    }
    /**
     * The step setSell makes, not yet taken: for the call itself, and for whoever has to say first what it would do. `days: 'season'`
     * is the harvest choice's other side (js/cropview.js): the crop is picked to the season's end. The list's days are cleared, and
     * where the crop's own record is picked for a set number of days, that record says "to the season's end" instead (`harvestMode`,
     * the field the engine already reads), in the same step.
     */
    function sellOps(cropId, change) {
      const eng = state.engine, season = change && change.days === 'season';
      if (season) change = { ...change, days: null };
      const list = sellList(cropId, change), c = season ? eng.crop(cropId) : null;
      if (!c || c.harvestMode === 'season') return list;
      const own = (state.plan.crops || []).find(x => x.id === cropId) || null;
      return [...(list || []), { kind: 'crop', before: own, after: { ...(own || { id: cropId }), harvestMode: 'season' } }];
    }
    /** Write a crop's turned yields. Rows or a spacing left by an older device in a cell with no yield are not said of the new one. */
    function turnCells(list, cells) {
      for (const x of cells) {
        const cell = ((list[x.kind] || {})[x.id] || {})[x.env];
        if (x.yield != null && cell && cell.yield == null) {
          setCell(list, x.kind, x.id, x.env, 'rows', null);
          setCell(list, x.kind, x.id, x.env, 'inRow', null);
        }
        setCell(list, x.kind, x.id, x.env, 'yield', x.yield);
      }
    }
    /**
     * A crop turned back to the way it was picked before: its yields as they stood then, where a switch still on the undo list made the
     * ones of today from them. So a typed yield that is the same as the default is the grower's again, and a default is the default. Null
     * where there was no such switch, or where a figure or a planting of the crop has changed since: the yields are then worked out.
     */
    function yieldsBefore(eng, cropId, was, now) {
      const wayIn = list => ((list && list.sell && list.sell[cropId]) || {}).pattern || 'spread';
      const yields = list => {
        const out = new Map();
        const varieties = Object.keys((list && list.varieties) || {}).filter(id => (eng.variety(id) || {}).cropId === cropId);   // one taken out of the library still counts where it is planted
        for (const [kind, ids] of [['crops', [cropId]], ['varieties', varieties]]) {
          for (const id of ids) {
            for (const [env, cell] of Object.entries(((list && list[kind]) || {})[id] || {})) {
              if (cell && cell.yield != null) out.set(`${kind}|${id}|${env}`, { kind, id, env, yield: +cell.yield });
            }
          }
        }
        return out;
      };
      // every yield of `from`, and none where only `over` has one
      const cellsTo = (from, over) => [...from.values(), ...[...over.values()].filter(x => !from.has(`${x.kind}|${x.id}|${x.env}`)).map(x => ({ ...x, yield: null }))];
      const switched = op => op.kind === 'assume' && wayIn(op.before) === wayIn(now) && wayIn(op.after) === wayIn(was);
      const steps = (state.undo || []).flatMap(step => step.ops || []);
      const op = steps.reverse().find(switched);
      if (!op) return null;
      const today = yields(was);
      const back = cellsTo(yields(op.before), today);
      const then = clone(now);
      turnCells(then, back);
      const again = clone(then);
      again.sell[cropId] = was.sell[cropId];
      turnCells(again, root.LRFCropData.turnYields(eng, cropId, then, clone(again)));
      const made = yields(again);
      return made.size === today.size && [...today].every(([key, x]) => made.has(key) && made.get(key).yield === x.yield) ? back : null;
    }
    /** Take a crop's price confirmation off when its unit changes: a typed price keeps `looked: 0` so Confirm asks for it again. */
    function unconfirmPrice(record) {
      if (record.price != null) record.looked = 0;
      else delete record.looked;
    }
    function sellList(cropId, change) {
      const eng = state.engine, before = eng.harvestFor(cropId);
      return listStep(next => {
        next.sell = next.sell || {};
        const record = { ...(next.sell[cropId] || {}) };
        for (const key of ['unit', 'price', 'pattern', 'days', 'keep', 'share', 'turnover']) {
          if (!(key in change)) continue;
          const v = change[key];
          if (v == null || v === '') delete record[key];
          else record[key] = key === 'unit' || key === 'pattern' ? String(v) : key === 'days' ? Math.max(1, Math.round(+v)) : key === 'turnover' ? Math.max(0, Math.round(+v)) : key === 'share' ? Math.min(100, Math.max(0, +v)) : Math.max(0, +v);
        }
        // a young stand's shares (E2c part 2): `young` is [the year it is planted, the year after], each a percent or null (back to
        // the published figure); two nulls, or a null `young`, clear them
        if ('young' in change) {
          const y = [0, 1].map(i => { const n = Array.isArray(change.young) ? change.young[i] : null; return n == null || n === '' || !Number.isFinite(+n) ? null : figure3(Math.min(100, Math.max(0, +n))); });
          if (y.some(n => n != null)) record.young = y; else delete record.young;
        }
        // a last picking for a place: `until` is { place: 'MM-DD' }, or null for a place to go back to the season's end there
        if (change.until && typeof change.until === 'object') {
          const until = { ...(record.until || {}) };
          for (const [env, md] of Object.entries(change.until)) { if (!eng.ENVS.includes(env)) continue; if (typeof md === 'string' && /^\d{2}-\d{2}$/.test(md) && E.validDate(E.s2d('2000-' + md))) until[env] = md; else delete until[env]; }
          if (Object.keys(until).length) record.until = until; else delete record.until;
        }
        // sold in full, nothing is kept: the mark that some of it is goes with it
        if ('share' in change && record.share === 100) delete record.house;
        // A tick or a typed price was confirmed in the unit the crop was then sold by. With another unit it is to be looked at again:
        // the figures stay as typed, and the confirmation comes off in the same step (`looked: 0` while a typed price stands).
        if ('unit' in change && before && before.unit.value !== (record.unit || before.unit.fallback)) unconfirmPrice(record);
        // `looked`: a price the grower typed is confirmed for the year; one taken away is to be confirmed again
        if ('looked' in change) {
          if (change.looked) record.looked = planYear();
          else delete record.looked;
        } else if ('price' in change && record.looked === 0) {
          if (record.price != null) record.looked = planYear();
          else delete record.looked;
        }
        if (Object.keys(record).length) next.sell[cropId] = record; else delete next.sell[cropId];
        const weekly = (record.pattern || 'spread') === 'weekly';
        if (before && 'pattern' in change && weekly !== before.weekly) {
          const was = clone(next);
          was.sell[cropId] = { ...record, pattern: before.pattern.value };
          const cells = yieldsBefore(eng, cropId, was, next) || root.LRFCropData.turnYields(eng, cropId, was, clone(next));
          turnCells(next, cells);
        }
      });
    }
    /** A variety's own unit or price: `change` may hold unit and price; a null goes back to the crop's. */
    function setSellV(varietyId, change, label) {
      const v = state.engine.variety(varietyId), ops = listStep(next => {
        next.sellV = next.sellV || {};
        const record = { ...(next.sellV[varietyId] || {}) };
        for (const key of ['unit', 'price']) { if (!(key in change)) continue; const v = change[key]; if (v == null || v === '') delete record[key]; else record[key] = key === 'unit' ? String(v) : Math.max(0, +v); }
        if (Object.keys(record).length) next.sellV[varietyId] = record; else delete next.sellV[varietyId];
      });
      // a variety sold by a unit of its own is counted as that variety is sold, whole: its plantings leave the crop's other things
      return ops ? thingsFirst(v ? v.cropId : '', label, ops).then(ok => ok ? assume(label, ops) : false) : Promise.resolve(false);
    }
    // ── what is kept for personal use, and what has been looked at ──
    // Two marks on a crop's line of the list, beside the figures they speak of, and one switch in the farm's settings. None of the
    // three is a figure. A mark moves nothing by itself; the switch, and saying a crop is sold in full, change what counts as sold,
    // so what either does to the season's worth is shown before it is done.
    /** One crop's line with a mark set (`house`: true, `looked`: a year) or, with nothing, taken off. */
    const markStep = (cropIds, key, value) => listStep(next => {
      next.sell = next.sell || {};
      for (const cropId of [cropIds].flat()) {
        const record = { ...(next.sell[cropId] || {}) };
        if (value == null || value === false) delete record[key]; else record[key] = value;
        if (Object.keys(record).length) next.sell[cropId] = record; else delete next.sell[cropId];
      }
    });
    /** The same tick on several crops, in one step. */
    function setLookedAll(cropIds) {
      const ops = markStep(cropIds.filter(id => state.engine.crop(id)), 'looked', planYear()), n = cropIds.length;
      return ops ? assume(`${n} price${n === 1 ? '' : 's'} confirmed for ${planYear()}`, ops, { still: true }) : Promise.resolve(false);
    }
    /**
     * Tick a crop as looked at for the plan's year, or take the tick off. One step, and nothing else in the plan changes. The tick
     * is said in a message of its own, whose Undo takes back the tick and nothing before it; `note` is added to what it says. `quiet`: whoever
     * asked says it, and no message comes.
     */
    function setLooked(cropId, on, note, quiet = false) {
      const c = state.engine.crop(cropId), year = planYear(), ops = c ? markStep(cropId, 'looked', on ? year : null) : null;
      if (!ops) return false;
      const hc = state.engine.harvestFor(cropId), each = hc.micro ? 'a tray' : hc.unit.value === 'each' ? 'each' : `a ${hc.unit.value}`;
      const label = `${c.name}: $${(+hc.price.value || 0).toFixed(2)} ${each} ${on ? 'confirmed' : 'to confirm again'} for ${year}`;
      if (!commit(label, ops, { unchecked: true })) return false;
      if (!quiet) toast(`${label}${note ? ' · ' + note : ''}`, { label: 'Undo', run: undo });
      return true;
    }
    /**
     * The farm's own switch. Off: nothing is kept for personal use, every crop is sold in full whatever its line says, and the idea is
     * shown on no page. On: each crop's own share counts again. Either way the season's worth before and after is shown first.
     */
    async function setHouseFarm(on) {
      const settings = { ...state.plan.settings }, isOn = settings.houseKeeps !== false;
      if (!!on === isOn) return false;
      if (on) delete settings.houseKeeps; else settings.houseKeeps = false;
      const was = worthOf(state.engine), now = worthOf(E.create({ ...state.plan, settings }, Lib));
      const ok = await UI.confirm(on
        ? { title: 'Keep part of some crops for personal use?', confirmLabel: 'Turn it on', body: `Each crop’s own share counts again: what its line says is sold, and the rest is for personal use. ${worthSaid(was, now).replace(/^p/, 'P')}. No date and no yield changes, and one undo takes it back.` }
        : { title: 'Everything this farm packs is sold?', confirmLabel: 'Sell everything', body: `Nothing is kept for personal use: every crop counts as sold in full, and what is kept for personal use is shown on no page. Each crop’s own share is kept as it is, for the day this is turned on again. ${worthSaid(was, now).replace(/^p/, 'P')}. No date and no yield changes, and one undo takes it back.` });
      if (!ok) return false;
      const label = on ? 'Part of some crops is for personal use' : 'Everything the farm packs is sold';
      if (!commit(label, [{ kind: 'settings', before: state.plan.settings, after: settings }], { unchecked: true })) return false;
      toast(`${label} · ${worthSaid(was, now)}`, { label: 'Undo', run: undo });
      return { was, now };
    }
    // ── more than one thing sold from a crop ──
    // A crop's own line is the first thing it sells. Each other thing is a record inside that line, with an id of its own that never
    // changes (engine.thingsOf says what each holds). A thing counts for nothing until every figure it needs is there, so adding
    // one, or filling a box of one that still waits on another, moves nothing. A change that would move the forecast (the thing
    // becomes complete, stops being complete, or counts differently) says what it does to the season's worth first and is made only
    // if the grower agrees: one step, one undo.
    const THING_UNITS = ['each', 'bunch', 'lb', 'pint', 'quart', 'clamshell', 'head', 'stem', 'bouquet'];
    const thingStep = (cropId, edit) => listStep(next => {
      next.sell = next.sell || {};
      const record = { ...(next.sell[cropId] || {}) }, things = { ...(record.things || {}) };
      edit(things, record);
      if (Object.keys(things).length) record.things = things; else delete record.things;
      if (Object.keys(record).length) next.sell[cropId] = record; else delete next.sell[cropId];
    });
    const aOne = unit => unit === 'each' ? 'one' : `a ${unit}`;
    /** The season's worth before and after, with the difference in words: "goes from $96,997 to $96,872: $125 less". */
    const worthTold = (was, now) => `${worthSaid(was, now)}${Math.abs(now - was) >= 0.5 ? `: ${dollars(Math.abs(now - was))} ${now > was ? 'more' : 'less'}` : ''}`;
    /**
     * A window that asks before something is done to what a thing counts as. It opens with the button that agrees in focus, so
     * that Enter after a figure takes the figure; Escape and Cancel leave everything as it was.
     */
    function askFirst({ title, body, confirmLabel = 'Apply' }) {
      return new Promise(resolve => {
        const done = value => { dialog.close(); dialog.remove(); resolve(value); };
        const yes = UI.h('button.btn.primary', { type: 'button', onclick: () => done(true) }, confirmLabel);
        const dialog = UI.h('dialog.dialog', { dataset: { ask: 'things' }, oncancel: e => { e.preventDefault(); done(false); } }, UI.h('h2', title), UI.h('p', body),
          UI.h('div.dialog-actions', UI.h('button.btn', { type: 'button', onclick: () => done(false) }, 'Cancel'), yes));
        document.body.append(dialog); dialog.showModal(); yes.focus();
      });
    }
    /** A thing at the head of a sentence: by its name, or, where it is the crop by another unit, by how that is sold. */
    const calledSo = t => (root.LRFCropData.isUnit(t) ? `What is sold ${t.name}` : t.name);
    /** The plantings a thing is, or would be, fed by: those of its crop that follow the crop's line, in its place if it has one. */
    function thingPlantings(eng, cropId, t) {
      const taken = new Set(eng.thingsOf(cropId).filter(x => x.counts && x.from === 'place').map(x => x.place)), out = [];
      for (const p of state.plan.plantings) {
        if (p.cropId !== cropId) continue;
        const r = eng.calc(p), y = r ? eng.yieldOf(p, r) : null, v = eng.variety(p.varietyId), env = r ? eng.envOf(r.b) : null;
        if (!y || (y.own && t.from !== 'harvest') || (r.rack && r.c.micro) || (v && v.cropId === cropId && eng.sellVRule(v.id).unit)) continue;
        if (t.from === 'place' ? env === t.place : !taken.has(env)) out.push(r);
      }
      return out;
    }
    /**
     * What a step on a crop's own line, or on one of its varieties, would do to the other things the crop sells: null when it
     * leaves each as it is. Else { said, was, now }: which thing would stop being counted, start, or be fed by other plantings,
     * what the plan counts before and after, and the season's worth before and after.
     */
    function thingsAfter(cropId, ops) {
      const eng = state.engine;
      if (!ops || !cropId || !eng.thingsOf(cropId).length) return null;
      const next = E.create(withOps(state.plan, ops, 'do'), Lib);
      const rows = e => new Map(forecastOf(e).rows.filter(r => r.cropId === cropId && r.thing).map(r => [r.thing, r.plantings.length]));
      const a = rows(eng), b = rows(next), then = new Map(next.thingsOf(cropId).map(t => [t.id, t])), says = [];
      for (const t of eng.thingsOf(cropId)) {
        const t2 = then.get(t.id);
        if (!t2) continue;
        if (t.counts && !t2.counts) says.push(`${calledSo(t)} would no longer be counted: ${t2.waits.length ? `it would wait on ${thingWaits(t2).join(', ')}, typed again for the new unit` : thingWhy(t2)}.`);
        else if (!t.counts && t2.counts) says.push(`${calledSo(t)} would be counted from then on.`);
        else if ((a.get(t.id) || 0) !== (b.get(t.id) || 0)) says.push(`${calledSo(t)} would be fed by ${b.get(t.id) || 0} planting${(b.get(t.id) || 0) === 1 ? '' : 's'}, not ${a.get(t.id) || 0}.`);
      }
      if (!says.length) return null;
      const was = worthOf(eng), now = worthOf(next), before = linesOf(eng, cropId), after = linesOf(next, cropId);
      return { was, now, said: `${says.join(' ')} Today the plan counts ${before.said}. Then: ${after.said}. ${worthTold(was, now).replace(/^p/, 'P')}.` };
    }
    /** Ask before a step that would change what a thing counts as. `options.told`: whoever called has said it already. */
    async function thingsFirst(cropId, label, ops, options) {
      if (held) return held.ask({ cropId });
      const hit = options && options.told ? null : thingsAfter(cropId, ops);
      return !hit || askFirst({ title: label, confirmLabel: 'Apply', body: `${hit.said} No date changes, and one undo takes it back.` });
    }
    /** The figures a thing still waits on, each in a few words. */
    function thingWaits(t) {
      const say = { price: 'its price', share: t.from === 'bed' ? 'its share of each bed' : 'its share of the harvest', yield: 'its yield',
        weighs: `what ${aOne(t.from === 'harvest' ? t.source : t.counted || t.source)} weighs`, holds: `what ${aOne(t.unit)} holds` };
      return t.waits.map(key => say[key] || key);
    }
    /** Why a thing that has every figure is still not counted. */
    const thingWhy = t => t.why === 'taken' ? 'another thing is already sold from that place' : t.why === 'over' ? 'the shares come to more than 100' : t.why === 'place' ? 'it has no place' : '';
    /** A crop's lines of the forecast, as they are said in a window: "Carrots 233 bunches, Carrots · Babies 27 lb". */
    const linesOf = (eng, cropId) => {
      const F = root.LRFForecast;
      const rows = forecastOf(eng).rows.filter(r => r.cropId === cropId && r.total > 0);
      return { rows, said: rows.length ? rows.map(r => `${r.name} ${F.amount(r.total, r.unit, r.group)}`).join(', ') : 'nothing' };
    };
    const sameLines = (a, b) => a.length === b.length && a.every((r, i) => r.key === b[i].key && Math.abs(r.total - b[i].total) <= 1e-9 * Math.max(1, r.total) && Math.abs(r.worth - b[i].worth) <= 1e-9 * Math.max(1, r.worth));
    /**
     * Add something else a crop sells: input { name, from: 'place' | 'bed' | 'harvest', place, unit }. It is added empty, so it counts
     * for nothing and the forecast is what it was: the message says so, and what the thing waits on. Returns its id.
     */
    function addThing(cropId, input = {}) {
      const eng = state.engine, c = eng.crop(cropId), hc = c ? eng.harvestFor(cropId) : null;
      if (!hc || hc.micro || eng.isCoverCrop(c)) return false;
      const from = ['place', 'bed', 'harvest'].includes(input.from) ? input.from : null, name = String(input.name || '').trim().replace(/\s+/g, ' ').slice(0, 40), unit = String(input.unit || '').trim() || hc.unit.value, have = eng.thingsOf(cropId);
      if (!from || !name) return false;
      if (name.toLowerCase() === String(c.name).toLowerCase() || have.some(t => t.name.toLowerCase() === name.toLowerCase())) return refuse(`${c.name} already sells something called ${name}. Give this one another name.`);
      if (from === 'place' && (!eng.ENVS.includes(input.place) || have.some(t => t.from === 'place' && t.place === input.place))) return refuse('Another thing is already sold from that place.');
      const id = 't-' + uid(), record = { id, n: have.reduce((m, t) => Math.max(m, t.n), 0) + 1, name, from, unit };
      if (from === 'place') record.place = input.place;
      // packed from the harvest and sold by the crop's own unit (seconds): one of it is one
      if (from === 'harvest' && unit === hc.unit.value) Object.assign(record, { holds: 1, of: unit });
      // sold by weight where the crop itself is counted: its yield is typed in what is counted, and the helper row gives the weight
      if (from !== 'harvest' && eng.WEIGHED.includes(unit) && eng.COUNTED.includes(hc.unit.value)) record.counted = hc.unit.value;
      const ops = thingStep(cropId, things => { things[id] = record; }), worth = worthOf(eng), label = `${c.name}: ${root.LRFCropData.isUnit(record) ? `also sold ${name}` : `${name} added as something else it sells`}`;
      if (!ops || !commit(label, ops, { unchecked: true })) return false;
      const t = state.engine.thingsOf(cropId).find(x => x.id === id);
      toast(`${label} · not counted yet: it waits on ${thingWaits(t).join(', ')} · projected revenue stays ${dollars(worth)}`, { label: 'Undo', run: undo });
      return id;
    }
    /**
     * Change one thing a crop sells. `change` may hold name, unit, price, pattern, days, before, share, yield and helper (the helper row's
     * figure: what one counted thing weighs, or what one of this holds); a null empties the box. A share is held to what the other
     * things of its kind leave of 100, and harvest days to what its plantings have. A window asks first, with the season's worth
     * before and after, when the thing would start counting, stop counting, or be sold by another unit (which keeps every figure
     * as typed and takes the crop's tick off). A figure changed on a thing that already counts is applied at once, as a crop's
     * own boxes are, with a message that gives the worth before and after and an Undo. `options.asked(yes)` is told how a
     * window was answered; with `options.still` no window asks, and the message says it all (`options.more` is added to it). Returns { was, now, counts } or false.
     */
    async function setThing(cropId, id, change, label, options = {}) {
      const eng = state.engine, c = eng.crop(cropId), hc = c ? eng.harvestFor(cropId) : null, all = c ? eng.thingsOf(cropId) : [], t = all.find(x => x.id === id);
      if (!t) return false;
      const year = planYear(), one = n => Math.round(n * 1000) / 1000;
      if ('share' in change && change.share != null) {
        const others = all.filter(x => x.from === t.from && x.id !== id).reduce((n, x) => n + (x.share || 0), 0), want = +change.share;
        if (!(want >= 0) || want > 100) return refuse('A share is 0 to 100.');
        if (want + others > 100 + 1e-9) return refuse(`${t.from === 'bed' ? 'Shares of each bed' : 'Shares of the harvest'} add up to 100 with ${c.name}’s own: ${others > 0 ? `the others take ${one(others)}, so ` : ''}at most ${one(100 - others)} can ${root.LRFCropData.isUnit(t) ? `be sold ${t.name}` : `go to ${t.name}`}.`);
      }
      if ('name' in change) {
        const name = String(change.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        if (!name) return false;
        if (name.toLowerCase() === String(c.name).toLowerCase() || all.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return refuse(`${c.name} already sells something called ${name}. Give this one another name.`);
      }
      if ('before' in change && change.before != null) {
        // first picked before the crop's days to harvest (E2c part 2): never before a planting it comes from is in its bed, so that
        // the number means the same in every bed
        // only the plantings that give it, as soldOf gives them: one grown for the crop alone, or for another thing, is not
        // a `gives` that names no thing in force (taken away, or not counted yet) is nothing said, as soldOf reads it: both, by shares
        // (#84: eng.grownFor, the one reading soldOf and standYear make too)
        const gives = r => { const g = eng.grownFor(r.planting); return t.from !== 'bed' || (g !== 'first' && (!g || g === t.id)); };
        const want = Math.round(+change.before), fed = t.from === 'harvest' ? [] : thingPlantings(eng, cropId, t).filter(r => r.harvestDays > 0 && gives(r));
        const room = fed.length ? Math.min(...fed.map(r => E.dayDiff(r.first, r.field) - 1)) : null, tight = room == null ? null : fed.find(r => E.dayDiff(r.first, r.field) - 1 === room);
        if (t.from === 'harvest') return refuse(`${t.name} is packed from ${c.name}’s harvest, so it is picked when ${c.name} is.`);
        if (!(want >= 1)) return refuse('Days before are a whole number from 1. Empty the box to pick it with the crop.');
        if (room != null && want > room) return refuse(`${t.name} cannot be first picked ${want} days before ${c.name}: ${cropLabel(tight.planting)} in ${bedLabel(tight.b)} goes into its bed only ${room + 1} days before its days to harvest. Type ${Math.max(1, room)} or fewer, or empty the box to pick it with ${c.name}.`);
      }
      if ('days' in change && change.days != null && t.from !== 'harvest') {
        // a thing is never picked after its planting's last picking: more days than its plantings have would only cut what it counts as
        const fed = thingPlantings(eng, cropId, t), longest = fed.length ? Math.max(...fed.map(r => r.harvestDays + eng.aheadOf(t, r))) : null, want = Math.round(+change.days);
        if (longest != null && want > longest) return refuse(`${t.name} cannot be picked for ${want} days: the plantings it comes from are picked for ${longest} day${longest === 1 ? '' : 's'} at the most, and a thing is never picked after its planting’s last picking. Type ${longest} or fewer, or empty the box to pick it as long as ${c.name}.`);
      }
      const unitTo = 'unit' in change && change.unit && String(change.unit) !== t.unit ? String(change.unit) : null;
      const ops = thingStep(cropId, (things, record) => {
        const x = { ...things[id] }, put = (key, v) => { if (v == null || v === '' || !Number.isFinite(+v)) delete x[key]; else x[key] = +v; };
        if ('name' in change) x.name = String(change.name).trim().replace(/\s+/g, ' ').slice(0, 40);
        if ('price' in change) put('price', change.price == null ? null : Math.max(0, +change.price));
        if ('share' in change) put('share', change.share == null ? null : Math.min(100, Math.max(0, +change.share)));
        if ('yield' in change) put('yield', change.yield == null || change.yield === '' ? null : figure3(Math.max(0, +change.yield)));
        if ('days' in change) put('days', change.days == null ? null : Math.max(1, Math.round(+change.days)));
        if ('before' in change && t.from !== 'harvest') put('before', change.before == null ? null : Math.max(1, Math.round(+change.before)));
        if ('helper' in change) {
          const v = change.helper == null || !(+change.helper > 0) ? null : +change.helper;
          if (t.from !== 'harvest') put('weighs', v);
          else { delete x.holds; delete x.weighs; delete x.of; if (v != null) { x[t.way] = v; x.of = t.source; } }   // typed against the unit the crop is sold by today
        }
        if ('pattern' in change) {
          const to = eng.PATTERNS.includes(change.pattern) ? change.pattern : null;
          const weekly = (to || 'spread') === 'weekly';
          const days = 'days' in change ? x.days : t.days;
          const before = t.from !== 'harvest' ? ('before' in change ? x.before || 0 : t.before || 0) : 0;
          const nominal = days || (hc.nominal + before);
          if (to) x.pattern = to; else delete x.pattern;
          // as for a crop's own line: between a week's picking and a total the yield typed is turned into the other, and the season gives what
          // it gave; a product nothing gives yet is turned over its harvest days
          if (weekly !== (t.pattern === 'weekly') && x.yield != null) {
            const withThing = thing => {
              const list = clone(state.plan.assumptions);
              list.sell[cropId].things[id] = thing;
              return list;
            };
            const by = root.LRFCropData.turnProduct(eng, cropId, id, withThing({ ...x, pattern: t.pattern }), withThing(x));
            x.yield = root.LRFCropData.tidy(x.yield * (by || (weekly ? 7 / nominal : nominal / 7)));
          }
        }
        if (unitTo) {
          x.unit = unitTo;
          if (t.from !== 'harvest') { if (eng.WEIGHED.includes(unitTo) && eng.COUNTED.includes(hc.unit.value)) x.counted = x.counted || hc.unit.value; else delete x.counted; }
          unconfirmPrice(record);   // looked at in the unit it was then sold by: to be looked at again
        }
        things[id] = x;
      });
      if (!ops) return false;
      const next = E.create(withOps(state.plan, ops, 'do'), Lib), t2 = next.thingsOf(cropId).find(x => x.id === id), before = linesOf(eng, cropId), after = linesOf(next, cropId), was = worthOf(eng), now = worthOf(next);
      const moved = !sameLines(before.rows, after.rows) || Math.abs(now - was) >= 0.005, name = t2.name;
      label = label || `${c.name} · ${name}: changed`;
      const waits = t2.waits.length ? `it waits on ${thingWaits(t2).join(', ')}` : thingWhy(t2);
      const state2 = t2.counts ? (t.counts ? '' : 'counted from now on') : `not counted yet: ${waits}`;
      const typed = t.price != null || t.share != null || t.yield != null || t.weighs != null || t.holds != null;
      if (!options.still && (t2.counts !== t.counts || (unitTo && typed))) {
        const wasConfirmed = root.LRFCropData ? root.LRFCropData.priceConfirmed(hc, year) : hc.looked === year;
        const unitSaid = unitTo ? `No figure is turned into the new unit: ${[t.price != null ? `the price stays $${one(t.price)} and will mean $${one(t.price)} for ${aOne(unitTo)}` : '', t.yield != null ? 'the yield stays as typed' : ''].filter(Boolean).join(', ') || 'what is typed stays as typed'}.${wasConfirmed ? ` The tick for ${year} comes off, so ${c.name} goes back among the crops to check.` : ''} ` : '';
        const what = !moved ? `Nothing in the forecast changes: ${name} is ${t2.counts ? 'counted as before' : 'still not counted'}.`
          : t2.counts && !t.counts ? `${name} has every figure it needs, and is counted from now on. Today the plan counts ${before.said}. With it: ${after.said}.`
          : !t2.counts && t.counts ? `${name} would no longer be counted (${waits}), and ${c.name} would be forecast as it was before ${name} was added. Today the plan counts ${before.said}. Then: ${after.said}.`
          : `Today the plan counts ${before.said}. Then: ${after.said}.`;
        const yes = held ? held.ask({ cropId, lead: unitSaid.trim() }) : await askFirst({ title: label, confirmLabel: unitTo ? 'Change the unit' : 'Apply', body: `${unitSaid}${what} ${worthTold(was, now).replace(/^p/, 'P')}. No date changes, and one undo takes it back.` });
        if (options.asked) options.asked(yes);
        if (!yes) return false;
      }
      if (!commit(label, ops, { unchecked: true, more: [state2, options.more] })) return false;
      toast(`${label}${state2 ? ' · ' + state2 : ''}${options.more ? ' · ' + options.more : ''} · ${worthTold(was, now)}`, { label: 'Undo', run: undo });
      return { was, now, counts: t2.counts };
    }
    /** Take a thing away again. What that does to the season's worth is shown first; one undo brings it back with every figure. */
    async function removeThing(cropId, id) {
      const eng = state.engine, c = eng.crop(cropId), t = c ? eng.thingsOf(cropId).find(x => x.id === id) : null;
      if (!t) return false;
      const ops = thingStep(cropId, things => { delete things[id]; });
      if (!ops) return false;
      const next = E.create(withOps(state.plan, ops, 'do'), Lib), before = linesOf(eng, cropId), after = linesOf(next, cropId), was = worthOf(eng), now = worthOf(next), label = `${c.name}: ${t.name} taken away`;
      if (!await UI.confirm({ title: root.LRFCropData.isUnit(t) ? `Stop selling ${c.name} ${t.name}?` : `Take ${t.name} away from ${c.name}?`, confirmLabel: 'Take it away',
        body: `Its line goes, with the figures typed in it. ${t.counts ? `${c.name} is forecast as it was before ${t.name} was added. Today the plan counts ${before.said}. Then: ${after.said}.` : `${t.name} was not counted yet, so nothing in the forecast changes.`} ${worthTold(was, now).replace(/^p/, 'P')}. One undo brings it back.` })) return false;
      if (!commit(label, ops, { unchecked: true })) return false;
      toast(`${label} · ${worthSaid(was, now)}`, { label: 'Undo', run: undo });
      return { was, now };
    }
    /**
     * Say where crops' days start: `changes` is [{ cropId, from, less }]. `from` is transplant, seed or direct; `less` the days a
     * transplant saves on a figure for seed sown in place. A null for either goes back to the default. One step, whatever the number of crops.
     */
    function setStarts(changes, label, options) {
      const current = state.plan.assumptions || null, next = current ? JSON.parse(JSON.stringify(current)) : { v: 1, crops: {}, varieties: {} };
      next.starts = next.starts || {};
      for (const change of changes) {
        const record = { ...(next.starts[change.cropId] || {}) };
        for (const key of ['from', 'less']) { if (!(key in change)) continue; if (change[key] == null || change[key] === '') delete record[key]; else record[key] = key === 'less' ? Math.max(0, Math.round(+change[key])) : change[key]; }
        if (Object.keys(record).length) next.starts[change.cropId] = record; else delete next.starts[change.cropId];
      }
      if (!Object.keys(next.starts).length) delete next.starts;
      if (JSON.stringify(next) === JSON.stringify(current || { v: 1, crops: {}, varieties: {} })) return Promise.resolve(false);
      return assume(label, [{ kind: 'assume', before: current, after: emptyList(next) ? null : next }], options);
    }
    const setStart = (cropId, change, label) => setStarts([{ cropId, ...change }], label);

    // ───────────────────────── figures that wait for Save ─────────────────────────
    /**
     * The plan as it would stand with the figures that wait on the page Crops (js/cropview.js). It has this module's own setters, bound to
     * a copy of the plan: what each writes is worked out on top of the one before, and is the step it would have made at once. Nothing
     * reaches the plan until `saveDraft`. `steps`: { label, ops, more, sown }; `refused`: why the last one was turned down.
     */
    function draft() {
      const base = state.plan;
      let engine = state.engine;
      const d = { base, steps: [], asks: [], owns: [], offers: [], snaps: new Set(), refused: '' };
      const now = Object.create(state, {
        plan: { value: base, writable: true },
        engine: { get: () => engine || (engine = E.create(now.plan, Lib)) },
        undo: { get: () => [...state.undo, ...d.steps] }
      });
      const no = text => { d.refused = text; return false; };
      const take = (label, ops, options = {}) => {
        if (elsewhere()) return no(elsewhere());
        if (!ops || !ops.length) return false;
        if (!isSample()) ops = noted(ops, now.plan);   // with its note of what was typed, as each step has when it is saved: the next figure reads it
        now.plan = withOps(now.plan, ops, 'do');
        engine = null;
        d.steps.push({ label, ops, more: [options.more].flat().filter(Boolean), sown: !!options.sown });
        d.owns.push(...(options.owns || []));
        d.offers.push(...(options.offers || []));
        return true;
      };
      const own = create({ ...ctx, state: now, commit: take, refuse: no, toast: () => {},
        UI: { ...UI, confirm: async o => { d.asks.push({ said: `${o.title} ${o.body}` }); return true; } },
        save: { ...save, snapshot: async name => { d.snaps.add(name); return true; } },
        held: { take, ask: o => { d.asks.push(o); return true; } } });
      d.app = Object.assign(Object.create(root.LRFApp), own, { state: now, revise: own.assume, engineAfter: ops => E.create(withOps(now.plan, ops, 'do'), Lib) });
      return d;
    }
    const WHOLE = new Set(['assume', 'settings', 'map', 'inventory', 'trays', 'nursery']);   // kept in the plan as one record, where the rest are lists of them
    /** The steps of a draft as one: a record that several of them wrote is written once, from as it was to as it ends. */
    function together(steps) {
      const out = new Map();
      for (const op of steps.flatMap(step => step.ops)) {
        const record = op.after || op.before, key = `${op.kind || ''}|${op.key || (record && !WHOLE.has(op.kind) ? record.id : '')}`, had = out.get(key);
        out.set(key, had ? { ...had, after: op.after } : { ...op });
      }
      return [...out.values()].filter(op => JSON.stringify(op.before ?? null) !== JSON.stringify(op.after ?? null));
    }
    /**
     * Save a draft: one step, one Undo. What its figures ask before they are written, and ground it would book twice, are asked in one
     * window. Returns true, false (turned down, or Cancel: all of it still waits), or 'moved' when the plan has changed since the
     * draft was made: it is then made again on the plan as it stands.
     */
    async function saveDraft(d, label, more) {
      if (elsewhere()) return refuse(elsewhere());
      if (state.plan !== d.base) return 'moved';
      const ops = together(d.steps);
      if (!ops.length) return false;
      for (const name of d.snaps) {
        const kept = await save.snapshot(name, { plan: d.base, quiet: true });
        if (!kept && (name === OVER_SNAP || save.snapsKept())) return refuse('The plan as it stands could not be kept under Earlier versions first, so nothing was saved.');
        if (state.plan !== d.base) return 'moved';
      }
      const crops = [...new Set(d.asks.map(a => a.cropId).filter(Boolean))].map(id => { const hit = thingsAfter(id, ops); return hit ? hit.said : ''; });
      const asks = [...new Set([...d.asks.map(a => a.said || a.lead), ...crops].filter(Boolean))];
      return assume(label, ops, { together: true, still: true, asks, owns: d.owns, offers: d.offers, more });
    }

    // ───────────────────────── figures kept on plantings ─────────────────────────
    // A planting that carries its own days does not listen to the list. The audit (js/audit.js) finds them, shows what a
    // release would move before anything changes, and carries the decisions out as one step, with the plan as it stood
    // kept as a snapshot first. Recorded work and tray batches are never touched.
    const Audit = root.LRFAudit;
    const auditSurvey = () => Audit.survey(seenEngine(), Lib);
    const auditStudy = () => Audit.study(seenEngine().plan, Lib);
    function auditPreview(rows, choices) {
      const step = Audit.build(state.plan, rows, choices);
      const seen = seenEngine();
      return { step, ...Audit.preview(seen.plan, Lib, step.ops, seen) };
    }
    async function auditApply(rows, choices) {
      const step = Audit.build(state.plan, rows, choices);
      const n = step.plantings;
      if (!step.ops.length) return false;
      const seen = seenEngine();
      const view = Audit.preview(seen.plan, Lib, step.ops, seen);
      const plan = state.plan;
      // the plan as it stood is kept first; when it cannot be, nothing is changed (as for taking back a season and a join)
      const kept = await save.snapshot('Before plantings followed Crop data', { plan, quiet: true });
      if (!kept && save.snapsKept() && !isSample()) return refuse('The plan as it stands could not be kept under Earlier versions first, so no planting was changed.');
      if (state.plan !== plan) return refuse('The plan changed while it was being kept. Look at it again.');
      const label = `${n} planting${n === 1 ? '' : 's'} follow${n === 1 ? 's its' : ' their'} crop`;
      if (!commit(label, step.ops, { unchecked: true })) return false;
      const moved = view.harvest || view.sowing ? `${view.harvest} harvest date${view.harvest === 1 ? '' : 's'} and ${view.sowing} sowing date${view.sowing === 1 ? '' : 's'} moved` : 'no date moved';
      const worth = Math.abs(view.worth[1] - view.worth[0]) >= 0.5 ? ` · projected revenue goes from ${dollars(view.worth[0])} to ${dollars(view.worth[1])}` : view.yields.length ? ' · projected revenue is unchanged' : '';
      toast(`${label} · ${moved}${worth}`, { label: 'Undo', run: undo });
      return { ...step, ...view };
    }

    // ───────────────────────── the farm's dates ─────────────────────────
    // The frost dates and the days that bound planting in open ground (js/farmdates.js). A change writes the plan's settings and
    // touches no planting; what it does to the plan as it stands is worked out first, in the window that changes them (js/season.js).
    const farmTools = { trouble: (eng, p, r) => root.LRFSuccession.seasonTrouble(eng, p, r), frost: (eng, p, r) => root.LRFSuccession.frostNote(eng, p, r), worth: eng => forecastOf(eng).rows.reduce((n, r) => n + r.worth, 0) };
    const farmDates = () => FD.read(state.engine);
    /** What these dates would do, with nothing changed: the dates that differ, why they cannot stand if they cannot, and what moves. */
    function farmDatesPreview(dates) {
      const errors = FD.check(dates), changed = errors.length ? {} : FD.changed(state.engine, dates);
      if (errors.length || !Object.keys(changed).length) return { errors, changed, idle: true, same: true };
      const seen = seenEngine();
      const settings = FD.settingsWith(state.engine, dates);
      const engine = E.create({ ...seen.plan, settings }, Lib);
      return { errors, changed, settings, engine, ...FD.compare(seen, engine, farmTools) };
    }
    /** Set the farm's dates: one step, one undo. Only dates that make no season are refused; what moves is said at the time. */
    function setFarmDates(dates) {
      const view = farmDatesPreview(dates), keys = Object.keys(view.changed);
      if (view.errors.length) return refuse(view.errors[0].text);
      if (!keys.length) return false;
      const label = keys.length === 1 ? `Set ${FD.FIELDS.find(f => f.key === keys[0]).short} to ${FD.word(view.changed[keys[0]])}` : `Change ${keys.length} of the farm’s dates`;
      if (!commit(label, [{ kind: 'settings', before: state.plan.settings, after: view.settings }], { unchecked: true })) return false;
      const n = view.harvest.length, moved = n ? `${n} planting${n === 1 ? '’s harvest ends' : 's’ harvests end'} on another day` : 'no planting’s dates change';
      const fresh = view.ground.fresh.length ? ` · ${view.ground.fresh.length} new pair${view.ground.fresh.length === 1 ? '' : 's'} booked into the same ground, under “Loose ends”` : '';
      const worth = Math.abs(view.worth[1] - view.worth[0]) >= 0.5 ? ` · projected revenue goes from ${dollars(view.worth[0])} to ${dollars(view.worth[1])}` : '';
      toast(`${label} · ${moved}${fresh}${worth}`, { label: 'Undo', run: undo });
      return view;
    }
    // ── Features (#342): whole parts of the planner switched for this farm, kept in the plan (js/features.js) ──
    /** Is this browser signed in to a friend's farm of the sync service? Its parts kept for the owner's farm are then off. */
    const friendsFarm = () => root.LRFFeatures.friends(save.syncInfo().url);
    /** Is a part of the planner on for this farm? */
    const feature = key => root.LRFFeatures.on(state.plan, key, friendsFarm());
    /** A text that may name the nursery, as this farm says it (js/features.js trayWords). */
    const nurseryWord = text => root.LRFFeatures.trayWords(text, feature('nursery'));
    /** What buyers want week by week (lrfNext.buyerDemand), for a screen to weigh the harvest against: nothing while Restaurants is left out. An edit is built from the plan's own list. */
    const buyerDemand = () => (feature('restaurants') && (state.plan.lrfNext || {}).buyerDemand) || [];
    /** What a screen may draw with Towers or Crates and containers off (js/features.js view): never a filter of the plan itself. */
    const shows = (eng = state.engine) => root.LRFFeatures.view(eng, friendsFarm());
    /**
     * The engine of the plan as the screens draw it (js/features.js seenPlan), for a screen that adds up only what it draws. Read only:
     * every edit is built from state.plan and state.engine, never from this. With every part on it is state.engine itself.
     */
    const seenEngines = new WeakMap();
    function seenEngine() {
      const eng = state.engine, v = shows(eng);
      if (v.all) return eng;
      const kept = seenEngines.get(eng);
      if (kept && kept.v === v) return kept.seen;
      const seen = E.create(root.LRFFeatures.seenPlan(state.plan, v), Lib);
      seenEngines.set(eng, { v, seen });
      return seen;
    }
    /** The settings with parts switched ({ key: on }), each off from today; null where nothing moves. A part this farm is not offered is left as it is. */
    function featuresAfter(changes) {
      const F = root.LRFFeatures, moved = F.rows(friendsFarm()).filter(f => f.key in changes && feature(f.key) !== !!changes[f.key]);
      return moved.length ? { moved, settings: moved.reduce((was, f) => F.set(was, f.key, changes[f.key], E.today()), state.plan.settings) } : null;
    }
    /** Switch parts on or off, off from today: one step, one undo. Nothing they recorded is touched. */
    function setFeatures(changes) {
      const next = featuresAfter(changes);
      if (!next) return false;
      const [one, ...more] = next.moved, label = more.length ? `${next.moved.length} parts of the farm switched` : `${one.name} switched ${changes[one.key] ? 'on' : 'off'}`;
      if (!commit(label, [{ kind: 'settings', before: state.plan.settings, after: next.settings }], { unchecked: true })) return false;
      toast(label, { label: 'Undo', run: undo });
      return true;
    }
    const setFeature = (key, yes) => setFeatures({ [key]: yes });
    /** The farm's name and the plan's year, changed after the plan was started: one step, one undo. Plantings keep their own dates. */
    function setFarmInfo(input) {
      const farm = String((input && input.farm) || '').replace(/\s+/g, ' ').trim(), year = Number(input && input.year), was = state.plan.settings || {};
      if (!farm) return refuse('Give the farm a name.');
      if (farm.length > 60) return refuse('A name of 60 letters or fewer.');
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return refuse('A year, such as ' + IO.seasonYear() + '.');
      if (farm === was.farm && year === planYear()) return false;
      // the grower's own yields agreed to at a season's end come into use as the plan is turned past it, and go again with it turned back
      const from = planYear(), own = root.LRFOwnYields.turn(state.plan, from, year), figures = own.length ? listStep(next => root.LRFOwnYields.put(next, own)) : null;
      const label = year === planYear() ? `Rename the farm to ${farm}` : farm === was.farm ? `Set the plan’s year to ${year}` : `Name the farm ${farm}, ${year}`;
      if (!commit(label, [{ kind: 'settings', before: was, after: { ...was, farm, year } }, ...(figures || [])], { unchecked: true })) return false;
      setDate(state.date);
      const many = `${own.length} of your own yields ${own.length === 1 ? 'is' : 'are'}`;
      toast(figures ? `${label} · ${many} ${year > from ? 'now in use' : 'put back as before'}` : label, { label: 'Undo', run: undo });
      return true;
    }
    /** The answer to "Use your own yields next year?": what LRFOwnYields.read asked and the grower left on, none for a season's yields kept as they are. No figure changes until the plan is turned. */
    function setOwnYields(chosen) {
      const year = planYear(), before = state.plan.settings || {}, label = chosen.length ? `${chosen.length} of your own yields for ${year + 1}` : `Yields kept as they are for ${year + 1}`;
      if (!commit(label, [{ kind: 'settings', before, after: { ...before, ownYields: root.LRFOwnYields.answer(year, chosen) } }], { unchecked: true })) return false;
      toast(chosen.length ? `${label} · they come into use when the plan is turned to ${year + 1}` : label, { label: 'Undo', run: undo });
      return true;
    }
    /** The beds of each crop to plant next year, as LRFNextYear.answer gives them, or null to take the answers back. No planting moves. */
    function setNextBeds(answer) {
      const { nextBeds: had, ...rest } = state.plan.settings || {}, before = state.plan.settings || {}, next = planYear() + 1, n = answer ? answer.set.length : 0;
      if (!answer && had === undefined) return false;
      const label = answer ? `${n} crop${n === 1 ? '' : 's'} settled for ${next}` : `Answers for ${next} taken back`;
      if (!commit(label, [{ kind: 'settings', before, after: answer ? { ...rest, nextBeds: answer } : rest }], { unchecked: true })) return false;
      toast(answer ? `${label} · no planting has moved` : label, { label: 'Undo', run: undo });
      return true;
    }
    /**
     * Say where the farm is ({ lat, lon, name }), or take it away (null). One step, one Undo. No date, room or figure reads it: the
     * land behind the Map is drawn from it (js/land.js).
     */
    function setPlace(given) {
      const { place: had, ...rest } = state.plan.settings || {}, was = root.LRFPlanShape.place(had), place = given ? root.LRFPlanShape.place(given) : null;
      if (given && !place) return refuse('That is not a place on the map.');
      if (JSON.stringify(place) === JSON.stringify(was) && (place || had === undefined)) return false;
      return commit(place ? 'Set where the farm is' : 'Take away where the farm is', [{ kind: 'settings', before: state.plan.settings, after: place ? { ...rest, place } : rest }], { unchecked: true });
    }
    /**
     * The farm's phone number, as typed, or '' to take it away. Every kitchen with a page is given it, to text the farm
     * (js/cheflinks.js). One step, one Undo.
     */
    function setPhone(typed) {
      const { phone: had, ...rest } = state.plan.settings || {}, phone = root.LRFPlanShape.phone(typed);
      if (String(typed).trim() && !phone) return refuse('A phone number with its area code, such as (508) 555-0123.');
      if (phone === root.LRFPlanShape.phone(had) && (phone || had === undefined)) return false;
      const label = phone ? 'Set the farm’s phone number' : 'Take away the farm’s phone number';
      if (!commit(label, [{ kind: 'settings', before: state.plan.settings, after: phone ? { ...rest, phone } : rest }], { unchecked: true })) return false;
      toast(phone ? 'Kitchens with a page can text this number' : 'Kitchens no longer see a number', { label: 'Undo', run: undo });
      return true;
    }
    /**
     * The order the gardens are walked in at harvest, as a list of their ids, or null to go by the farm's own order of its gardens
     * again. One step, one Undo. It is only an order: no date, room or figure reads it.
     */
    function setHarvestOrder(ids) {
      const { harvestOrder: had, ...rest } = state.plan.settings || {}, there = new Set(state.plan.gardens.map(g => g.id));
      if (ids != null && (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || ids.some(id => !there.has(id)))) return refuse('Each garden stands once in the order you walk.');
      if (JSON.stringify(ids ?? null) === JSON.stringify(had ?? null)) return false;
      return commit(ids ? 'Set the order you walk at harvest' : 'Go by the farm’s order at harvest', [{ kind: 'settings', before: state.plan.settings, after: ids ? { ...rest, harvestOrder: [...ids] } : rest }], { unchecked: true });
    }
    // ── a garden's own settings (js/gardenset.js) ──
    const GS = root.LRFGardenSet;
    /** Say what kind of place a garden is, from Crop data. Its frost setting follows. */
    function setGardenType(gardenId, type) {
      const before = state.plan.gardens.find(g => g.id === gardenId), after = before && GS.after(before, { type }, Lib);
      if (!before || after === before) return Promise.resolve(false);
      return assume(GS.label(before, after), [{ kind: 'garden', before, after }]);
    }
    let lastMoves = null;   // the last answer: a name typed letter by letter asks for the same one
    /**
     * What a change of a garden's settings would do, with nothing changed: { before, after, wrong, moves }. after is before itself where nothing
     * differs; wrong says why it can't stand; moves is what it does to the plan as it stands. change, one: as LRFGardenSet.after takes them.
     */
    function gardenPreview(gardenId, change, one) {
      const before = state.plan.gardens.find(g => g.id === gardenId);
      if (!before) return null;
      const after = GS.after(before, change, Lib, one), wrong = after === before ? '' : GS.wrong(state.plan, after), seen = seenEngine();
      if (after === before || !GS.sound(after)) return { before, after, wrong, moves: null };
      const key = JSON.stringify(GS.read({ ...after, name: '' }));
      if (!lastMoves || lastMoves.seen !== seen || lastMoves.id !== gardenId || lastMoves.key !== key) {
        const engine = E.create({ ...seen.plan, gardens: seen.plan.gardens.map(g => (g.id === gardenId ? after : g)) }, Lib);
        lastMoves = { seen, id: gardenId, key, moves: GS.moves(seen, engine, gardenId, farmTools) };
      }
      return { before, after, wrong, moves: lastMoves.moves };
    }
    /** Save a change of a garden's settings: one step, one undo, whatever was changed. The page has said what it moves. */
    function setGarden(gardenId, change, one) {
      const view = gardenPreview(gardenId, change, one);
      if (!view || view.after === view.before) return false;
      if (view.wrong) return refuse(view.wrong);
      const label = GS.label(view.before, view.after);
      if (!commit(label, [{ kind: 'garden', before: view.before, after: view.after }], { unchecked: true, page: true })) return false;
      toast(label, { label: 'Undo', run: undo });
      return true;
    }

    /**
     * The floor a garden's water and feed rates are worked out over: its width and length in feet, or none (both null), when the
     * rates fall back to its bed tops. No date, room or forecast figure reads it.
     */
    function setGardenFloor(gardenId, widthFt, lengthFt) {
      const before = state.plan.gardens.find(g => g.id === gardenId);
      if (!before) return false;
      const after = { ...before };
      if (widthFt == null && lengthFt == null) delete after.measuredSize;
      else if (!(widthFt > 0) || !(lengthFt > 0) || !Number.isFinite(widthFt * lengthFt)) return refuse('Enter the floor’s width and length in feet, or leave both empty.');
      else after.measuredSize = { v: 1, widthFt, lengthFt };
      if (JSON.stringify(before.measuredSize || null) === JSON.stringify(after.measuredSize || null)) return false;
      return commit(after.measuredSize ? `${before.name}: floor ${UI.num(widthFt)} × ${UI.num(lengthFt)} ft` : `${before.name}: floor size removed`, [{ kind: 'garden', before, after }], { unchecked: true });
    }


    return {
      impact,
      overlapsBetween,
      assume,
      weeklyOverplanting,
      setWeeklyOverplanting,
      lastPicking,
      setLastPicking,
      setAssumption,
      setYield,
      yieldOps,
      setSell,
      sellOps,
      setSellV,
      setLooked,
      setLookedAll,
      draft,
      saveDraft,
      setHouseFarm,
      THING_UNITS,
      thingsAfter,
      thingWaits,
      thingWhy,
      addThing,
      setThing,
      removeThing,
      setStarts,
      setStart,
      auditSurvey,
      auditStudy,
      auditPreview,
      auditApply,
      farmDates,
      farmDatesPreview,
      setFarmDates,
      friendsFarm,
      nurseryWord,
      buyerDemand,
      feature,
      shows,
      seenEngine,
      featuresAfter,
      setFeature,
      setFeatures,
      setFarmInfo,
      setOwnYields,
      setNextBeds,
      setPhone,
      setPlace,
      setHarvestOrder,
      setGardenType,
      gardenPreview,
      setGarden,
      setGardenFloor
    };
  }

  root.LRFAppAssume = { create };
})(window);
