/* Little River Farm Planner — the assumptions list.
 *
 * One table for the numbers the whole plan rests on: days to first harvest for
 * every crop, and for each variety that differs, in each growing condition the
 * farm has (field, unheated tunnel, heated greenhouse, towers).
 *
 * Each row says where its days start: the day the crop goes into the bed, the day
 * it is sown in the nursery, or the day seed is sown in place. The numbers in the
 * row count from there; the last column shows what that comes to from seed.
 *
 * Grey is what the planner uses when nothing is set. A number typed here is used
 * as typed, by every planting that has not been given its own. Clearing a cell
 * goes back to the grey number.
 *
 * Above the table: how many plantings still keep figures of their own, and the
 * window that lets them follow the list, with what would move shown first.
 *
 * A second table, "Yield and price", holds the other half of the list: what each
 * crop is sold by and for, how it is picked (a total over its harvest days, a
 * weekly figure, or all at once), its yield in each growing condition, how long
 * it keeps, and how long its ground is held afterwards.
 *
 * That second half is shown in two ways over the same figures: one crop at a time (js/yieldcard.js), which is what the
 * button on the page opens, and all on one page, the table drawn here.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI;
  const { h, clear, num } = UI;
  const $ = UI.$;
  const LABEL = { field: 'Field', tunnel: 'Unheated tunnel', heated: 'Heated greenhouse', tower: 'Towers' };
  const START = { transplant: 'Transplanting', seed: 'Seeding in trays', direct: 'Direct seeding' };
  const FROM = { transplant: 'transplanting', seed: 'seeding in trays', direct: 'direct seeding' };
  const FIXED = { sown: ['Direct seeding', 'Seeded in place: its days are counted from the day it is seeded.'], planted: ['Planting', 'Planted as a bulb or a bought plant: its days are counted from the day it goes in.'], tray: ['Seeding in trays', 'Its days are counted from the day the tray is seeded.'] };
  const ui = { scope: 'mine', query: '', open: new Set(), places: new Set(), dirty: true, frame: 0, mode: 'days', way: 'card' };
  const SHORT = { field: 'Field', tunnel: 'Tunnel', heated: 'Heated', tower: 'Towers' };
  /** The kinds of place drawn as columns: Towers only while Towers is on in Features (#355). Every figure behind them is kept. */
  const envs = (eng = App.state.engine) => eng.ENVS.filter(env => env !== 'tower' || App.shows(eng).towers);
  /** A kind of place counted toward where a crop mostly grows: none for one whose column is not drawn. */
  const shownEnv = (eng, env) => (env && envs(eng).includes(env) ? env : null);
  const UNITS = ['each', 'bunch', 'lb', 'pint', 'quart', 'clamshell', 'head', 'stem'];
  const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
  const PATTERN_SAY = { weekly: 'picked gradually', once: 'cleared at once', spread: 'picked on demand' };
  const PATTERN_TIP = { spread: 'On demand: the yield is a total, held and spread evenly over the harvest window.', weekly: 'Gradually: the yield is a week’s picking, every week of the harvest window.', once: 'Clear: the yield is a total, all of it counted the day the crop is ready.' };
  // what a figure of the list is for, in words: the engine's own (E2d), with the rows or the spacing the figure says
  const fromSaid = (eng, x, cell) => x.basis === 'ft' && cell && cell.rows ? `a foot of a bed of ${cell.rows} row${cell.rows === 1 ? '' : 's'} (a row-foot gives 1/${cell.rows} of it)` : x.basis === 'plant' && cell && cell.inRow ? `a plant ${fig(cell.inRow)} in apart (held a row-foot where a planting’s spacing differs)` : eng.perSaid(x.basis);
  const soldBy = unit => unit === 'each' ? 'sold each' : `sold by the ${unit}`;
  // which of the two ways the second half was last looked at: a preference kept in this browser, not a figure of the plan
  const WAY_KEY = 'lrf-next:yield-way';
  const wayKept = value => { try { if (value === undefined) return root.localStorage.getItem(WAY_KEY); root.localStorage.setItem(WAY_KEY, value); } catch (_) { /* a browser that keeps nothing: the card, each time */ } return null; };
  /** A yield or a price as it is read: no more decimals than it needs. */
  const fig = n => n == null || !Number.isFinite(+n) ? '' : String(+(+n).toFixed(Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : Math.abs(n) >= 0.1 ? 2 : 3));
  const money = UI.dollars;
  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;

  /** Compute the shared modal figure across non-tower places and which place chips should appear by default. */
  function sharedPlan(active, main, read, eq) {
    const nonTower = active.filter(e => e !== 'tower');
    const pool = nonTower.length ? nonTower : active;
    const allMine = pool.length > 0 && pool.every(e => read(e).mine != null);
    const valOf = e => allMine ? read(e).val : read(e).fallback;
    const groups = [];
    for (const e of pool) {
      const v = valOf(e);
      let g = groups.find(x => eq(x.val, v));
      if (!g) {
        g = { val: v, envs: [] };
        groups.push(g);
      }
      g.envs.push(e);
    }
    groups.sort((a, b) => {
      if (b.envs.length !== a.envs.length) return b.envs.length - a.envs.length;
      const aMain = a.envs.includes(main) ? 1 : 0;
      const bMain = b.envs.includes(main) ? 1 : 0;
      return bMain - aMain;
    });
    const sharedVal = groups.length ? groups[0].val : null;
    const sharedMine = allMine && pool.some(e => eq(read(e).mine, sharedVal)) ? sharedVal : null;
    const matchPool = pool.filter(e => eq(valOf(e), sharedVal));
    const repEnv = matchPool.find(e => e === main) || matchPool[0] || pool[0];
    const rep = repEnv ? read(repEnv) : null;
    const defaultEnvs = planted => active.filter(e => {
      const r = read(e);
      if (e === 'tower') return !!((planted && planted.has('tower')) || r.mine != null);
      if (planted && planted.has(e)) return true;
      if (!eq(r.val, sharedVal)) return true;
      return r.mine != null && (sharedMine == null || !eq(r.mine, sharedMine));
    });
    const targetsForSet = planted => {
      const out = [];
      for (const e of pool) {
        const r = read(e);
        if (r.mine == null || (sharedMine != null && eq(r.mine, sharedMine))) out.push(e);
      }
      if (active.includes('tower') && pool !== active) {
        const r = read('tower');
        const usedTower = !!((planted && planted.has('tower')) || r.mine != null);
        const matchesShared = r.mine == null ? eq(r.val, sharedVal) : (sharedMine != null && eq(r.mine, sharedMine));
        if (usedTower && matchesShared) out.push('tower');
      }
      return out;
    };
    const targetsForClear = () => active.filter(e => {
      const r = read(e);
      return r.mine != null && sharedMine != null && eq(r.mine, sharedMine);
    });
    return { pool, sharedVal, sharedMine, repEnv, rep, defaultEnvs, targetsForSet, targetsForClear };
  }

  function daysWhy(t) {
    return {
      library: 'Planner default, not yet checked against a guide',
      guide: t.guide ? `${t.guide.sources.map(x => `${x.name} gives ${x.range[0]} to ${x.range[1]} days from ${x.basis}`).join('. ')}${t.guide.kept ? '' : `. The planner had ${t.guide.was}`}` : '',
      supplier: `The supplier prints ${t.printed} days${t.basis && t.basis !== 'unspecified' ? ' from ' + (FROM[t.basis] || t.basis) : ''} for this variety`,
      variety: 'Kept on the variety',
      crop: 'Same as the crop',
      'crop-mine': 'Your number for the crop',
    }[t.source];
  }

  function daysCells(eng, kind, id, row, name, planted, main) {
    const active = envs(eng).filter(e => row[e] && row[e].source !== 'none');
    if (!active.length) return [h('td.as-cell.none', { title: 'Nothing on the farm has a growing space yet' }, '—'), h('td.as-byplace')];
    const sp = sharedPlan(active, main, e => ({ val: row[e].mine || row[e].fallback, mine: row[e].mine || null, fallback: row[e].fallback, t: row[e] }), (a, b) => a === b);
    const rep = sp.rep;
    const turned = rep.t.off ? ` Counted from ${FROM[rep.t.start]}: ${rep.t.start === 'seed' ? `less ${rep.t.off} nursery days` : `${rep.t.off} days less as a transplant`}, ${rep.t.bed} in the bed.` : '';
    const sharedTip = sp.sharedMine ? `Your shared figure across places without one of their own.${turned} Clear it to go back to ${rep.fallback}.` : `${daysWhy(rep.t)}: ${rep.fallback} days.${turned}`;
    const sharedCls = sp.sharedMine ? '.mine' : rep.t.source === 'supplier' || rep.t.source === 'variety' ? '.own' : rep.t.source === 'guide' ? '.guide' : '';
    const sharedInput = h('input' + (sp.sharedMine ? '.mine' : ''), {
      type: 'number',
      min: 1,
      max: 730,
      step: 1,
      value: sp.sharedMine || '',
      placeholder: rep.fallback,
      title: sharedTip,
      'aria-label': `${name}, everywhere: days to harvest`,
      dataset: { key: `${kind}|${id}|*` },
      onchange: async e => {
        const n = Math.round(+e.target.value);
        const days = n > 0 ? Math.min(730, n) : 0;
        if (days === (sp.sharedMine || 0)) {
          e.target.value = sp.sharedMine || '';
          return;
        }
        const envsToChange = days ? sp.targetsForSet(planted) : sp.targetsForClear();
        if (!envsToChange.length) {
          e.target.value = sp.sharedMine || '';
          return;
        }
        const label = days ? `${name}, everywhere: ${days} days` : `${name}, everywhere: back to ${rep.fallback} days`;
        if (!await App.setAssumption(kind, id, envsToChange, days, label)) schedule();
      },
    });
    const sharedTd = h('td.as-cell.as-shared' + sharedCls, sharedInput);
    const def = sp.defaultEnvs(planted);
    const rowKey = `days:${kind}:${id}`;
    const expanded = ui.places.has(rowKey);
    const hidden = active.length - def.length;
    const shownEnvs = expanded ? active : def;
    const firstNew = active.find(e => !def.includes(e));
    const chips = shownEnvs.map(env => {
      const t = row[env];
      const offNote = t.off ? ` Counted from ${FROM[t.start]}: ${t.start === 'seed' ? `less ${t.off} nursery days` : `${t.off} days less as a transplant`}, ${t.bed} in the bed.` : '';
      const tip = t.mine ? `Your number${t.off ? '' : ', used as it is'}.${offNote} Clear it to go back to ${t.fallback}.` : `${daysWhy(t)}: ${t.fallback} days.${offNote}`;
      const where = `${name}, ${LABEL[env].toLowerCase()}`;
      const chipCls = t.mine ? '.mine' : t.source === 'supplier' || t.source === 'variety' ? '.own' : t.source === 'guide' ? '.guide' : '';
      const input = h('input' + (t.mine ? '.mine' : ''), {
        type: 'number',
        min: 1,
        max: 730,
        step: 1,
        value: t.mine || '',
        placeholder: t.fallback,
        title: tip,
        'aria-label': `${where}: days to harvest`,
        dataset: { key: `${kind}|${id}|${env}` },
        onchange: async e => {
          const n = Math.round(+e.target.value);
          const days = n > 0 ? Math.min(730, n) : 0;
          if (days === (t.mine || 0)) {
            e.target.value = t.mine || '';
            return;
          }
          if (!await App.setAssumption(kind, id, env, days, days ? `${where}: ${days} days` : `${where}: back to ${t.fallback} days`)) schedule();
        },
      });
      return h('label.as-pchip' + chipCls, h('span', SHORT[env]), input);
    });
    const addBtn = hidden > 0 ? h('button.as-addplace', {
      type: 'button',
      dataset: { hook: 'add-place', placeBtn: rowKey },
      'aria-expanded': String(expanded),
      title: expanded ? `Hide unused places for ${name}` : `Show every growing place for ${name}`,
      onclick: () => {
        if (expanded) {
          ui.places.delete(rowKey);
          render();
          const btn = document.querySelector(`#asBody [data-place-btn="${CSS.escape(rowKey)}"]`);
          if (btn) btn.focus();
          return;
        }
        ui.places.add(rowKey);
        render();
        if (firstNew) {
          const nextInput = document.querySelector(`#asBody [data-key="${CSS.escape(`${kind}|${id}|${firstNew}`)}"]`);
          if (nextInput) {
            nextInput.focus();
            if (nextInput.select) nextInput.select();
          }
        }
      },
    }, expanded ? 'Less' : '+ Place') : null;
    return [sharedTd, h('td.as-byplace', h('div.as-pstrip', ...chips, addBtn))];
  }

  /** "28 + 52 = 80": days in the nursery, days in the bed, and what that comes to from seed. */
  function seedCell(t, env) {
    if (!t || t.source === 'none' || t.fixed || t.method !== 'TP') return h('td.as-seed');
    const short = t.mine && t.mine - t.off < 1;
    return h('td.as-seed' + (short ? '.bad' : ''), { title: `${LABEL[env]}: sown ${t.nursery} days before it goes in the bed, ${t.bed} days there, so ${t.total} days from seed to first harvest.${short ? ' The number leaves nothing for the bed: check what its days are counted from.' : ''}` },
      h('span', `${t.nursery} + ${t.bed} = `), h('b', String(t.total)));
  }

  function places() {
    const eng = App.state.engine, plan = App.state.plan, body = clear($('asPlacesBody')), counts = {};
    const shows = App.shows(eng);
    for (const g of [...plan.gardens].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
      const spaces = plan.beds.filter(b => b.gardenId === g.id && b.active !== false && shows.bed(b));
      if (!spaces.length || g.active === false) continue;
      const towers = spaces.every(b => eng.isTower(b)), env = eng.envOf(spaces[0]);
      if (env) counts[env] = (counts[env] || 0) + 1;
      const pick = towers || !env ? h('span.as-fixed', towers ? 'Towers' : 'Living trays')
        : h('select', { 'aria-label': `Growing conditions in ${g.name}`, onchange: async e => { if (!await App.setGardenType(g.id, e.target.value)) schedule(); } },
          [['field', 'Field'], ['tunnel', 'Unheated tunnel'], ['greenhouse', 'Heated greenhouse']].map(([value, text]) => h('option', { value, selected: g.type === value }, text)));
      body.append(h('label.as-place', h('span', h('b', g.name), h('small', `${spaces.length} space${spaces.length === 1 ? '' : 's'}`)), pick));
    }
    $('asPlacesSum').textContent = `Where things grow · ${envs(eng).filter(e => counts[e]).map(e => `${LABEL[e]} ${counts[e]}`).join(' · ')}`;
  }

  // ───────────────────────── where days start ─────────────────────────
  const hintWord = hint => FROM[hint.from];
  /** A published starting point is offered when taking it would change how this crop is counted. */
  function hintFor(eng, c, guessed) {
    const hint = eng.startHint(c.id), rule = eng.startRule(c.id);
    return hint && !rule.set && (hint.from !== 'transplant' || guessed) ? hint : null;
  }
  const hintChange = (eng, c, hint) => ({ cropId: c.id, from: hint.from, less: hint.less != null && hint.less !== eng.START_LESS ? hint.less : null });
  function startCell(eng, c) {
    const fixed = eng.startFixed(c), rule = eng.startRule(c.id);
    if (fixed) return h('td.as-start', h('span.as-fixed', { title: FIXED[fixed][1] }, FIXED[fixed][0]));
    const pick = h('select.as-from' + (rule.set ? '.mine' : ''), { 'aria-label': `${c.name}: days counted from`, dataset: { start: c.id },
      title: rule.set ? `Your choice: the numbers in this row count from ${FROM[rule.from]}.` : 'Not set: the numbers count from the day the crop goes in the bed, as they always have.',
      onchange: async e => {
        const value = e.target.value;
        if (!await App.setStart(c.id, { from: value === 'unset' ? null : value }, value === 'unset' ? `${c.name}: days counted as before` : `${c.name}: days counted from ${FROM[value]}`)) schedule();
      } },
      Object.entries(START).map(([value, text]) => h('option', { value, selected: rule.from === value }, text)), rule.set ? h('option', { value: 'unset' }, 'Back to not set') : null);
    const less = rule.from !== 'direct' ? null : h('label.as-less', { title: 'A figure for seed sown in place. As a transplant the crop is in the bed this many days less. Johnny’s gives about 14.' }, '−',
      h('input', { type: 'number', min: 0, max: 120, step: 1, value: rule.lessSet ? rule.less : '', placeholder: String(rule.less), 'aria-label': `${c.name}: days less as a transplant`, dataset: { less: c.id },
        onchange: async e => { const raw = e.target.value.trim(); if (!await App.setStart(c.id, { less: raw === '' ? null : Math.max(0, Math.round(+raw)) }, raw === '' ? `${c.name}: back to ${eng.START_LESS} days less as a transplant` : `${c.name}: ${Math.max(0, Math.round(+raw))} days less as a transplant`)) schedule(); } }), 'd');
    return h('td.as-start', h('div.as-startbox', pick, less));
  }
  function varietyStartCell(eng, c, v) {
    if (eng.startFixed(c)) return h('td.as-start');
    const basis = eng.STARTS.includes(v.catalogMaturityBasis) ? v.catalogMaturityBasis : 'unspecified';
    return h('td.as-start', h('select.as-from' + (basis !== 'unspecified' ? '.own' : ''), { 'aria-label': `${v.name}: days counted from`, dataset: { vstart: v.id },
      title: basis === 'unspecified' ? 'Counted as the crop row says.' : `This variety’s own: its numbers count from ${FROM[basis]}, whatever the crop row says.`,
      onchange: async e => {
        const value = e.target.value, after = { ...v, catalogMaturityBasis: value };
        if (v.catalogDtm && !v.catalogSourceChoice) after.catalogSourceChoice = 'url';
        if (!await App.revise(value === 'unspecified' ? `${v.name}: days counted as the crop’s are` : `${v.name}: days counted from ${FROM[value]}`, [{ kind: 'variety', before: v, after }])) schedule();
      } },
      h('option', { value: 'unspecified', selected: basis === 'unspecified' }, 'As the crop'), Object.entries(START).map(([value, text]) => h('option', { value, selected: basis === value }, text))));
  }

  // ───────────────────────── what Loose ends lists for this page, and the two sheets it opens ─────────────────────────
  // The two notices that stood on this page (plantings that differ from the list; published guidance not used) are sheets
  // now, opened from Loose ends in the header (DESIGN.md, rule 4). Their words and controls are as they were.
  let differDlg = null, guideDlg = null, kept = null;
  /** The crops of the grower's own whose published starting point differs from how the plan counts now. */
  function guidance(eng, plan) {
    const used = new Map(), list = plan.settings.cropTypeList || {}, out = [], sh = App.shows(eng);
    for (const p of plan.plantings) if (sh.planting(p)) bump(used, p.cropId);
    for (const c of eng.crops()) {
      if (c.micro) continue;
      const varieties = eng.varietiesOf(c.id);
      if (!root.LRFPanels.isMine(c, used, varieties, list)) continue;
      const guessed = !eng.startFixed(c) && varieties.some(v => envs(eng).some(env => eng.timingFor(c.id, v.id, env).startBy === 'guess'));
      const hint = hintFor(eng, c, guessed);
      if (hint) out.push({ c, hint });
    }
    return out;
  }
  /** The one set of crops counted on every tab of Assumptions: everything except cover crops. */
  const cropList = eng => eng.crops().filter(c => !eng.isCoverCrop(c));
  /**
   * The grower's own crops that stand on a yield nobody has checked (the starting value a new crop is given, or none), and
   * those with no price: { yields, prices, crops: their ids in the list's order }. Each is marked in its row of "All on one page".
   */
  function unchecked(eng, plan) {
    const used = new Map(), list = plan.settings.cropTypeList || {}, out = { yields: 0, prices: 0, crops: [] }, sh = App.shows(eng);
    for (const p of plan.plantings) if (sh.planting(p)) bump(used, p.cropId);
    for (const c of cropList(eng)) {
      if (!root.LRFPanels.isMine(c, used, c.micro ? [] : eng.varietiesOf(c.id), list)) continue;
      const hc = eng.harvestFor(c.id), y = hc.open.yield && eng.ENVS.every(e => hc.cells[e].mine == null), p = hc.open.price && hc.price.mine == null;
      if (y) out.yields++;
      if (p) out.prices++;
      if (y || p) out.crops.push(c.id);
    }
    return out;
  }
  /** Yield and price, all on one page, at the first crop that has a yield to check or a price to set. */
  function openUnchecked() {
    const first = unchecked(App.state.engine, App.state.plan).crops[0];
    if (App.state.view !== 'assume') App.setView('assume');
    setMode('harvest', 'list', first);
  }
  /** All three are "when you have a minute": none is counted on the header's button. */
  function loose() {
    const s = App.auditSurvey(), hv = s.harvest, figures = s.days.own + s.days.waiting + s.nursery.differ + hv.yield + hv.window + hv.turnover + hv.copy, offers = guidance(App.state.engine, App.state.plan), open = unchecked(App.state.engine, App.state.plan);
    return [
      figures || s.guessed.plantings ? { key: 'differ', kind: 'minute', name: 'Plantings that differ from your list', detail: 'On Assumptions: what moves is shown first', word: figures ? plural(figures, 'figure') : plural(s.guessed.plantings, 'planting'), n: figures, open: openDiffer } : null,
      offers.length ? { key: 'guide', kind: 'minute', name: 'Published guidance not yet used', detail: 'On Assumptions: where days are counted from', word: plural(offers.length, 'crop'), n: offers.length, open: openGuide } : null,
      // (it stood as a notice above the list, on "All on one page": N crops stand on a yield nobody has checked · N have no price)
      open.crops.length ? { key: 'yields', kind: 'minute', name: 'Yields not checked, and crops with no price', detail: `On Assumptions: ${[open.yields ? `${plural(open.yields, 'yield')} to check` : '', open.prices ? `${plural(open.prices, 'price')} to set` : ''].filter(Boolean).join(', ')}`, word: plural(open.crops.length, 'crop'), n: open.crops.length, open: openUnchecked } : null
    ].filter(Boolean);
  }
  // A sheet is in the page only while it is open, like every other window here. What it shows (the summary; the offers) is kept
  // in a part of the page that is not drawn, where it is filled as before, and is lent to the sheet for as long as it is open.
  function sheet(id, part, foot, shut) {
    const dlg = h('dialog.dialog.as-sheet', { id, oncancel: e => { e.preventDefault(); shut(); } }, part, foot);
    document.body.append(dlg); dlg.showModal();
    return dlg;
  }
  function closeDiffer() { if (!differDlg) return; kept.append($('asAudit')); differDlg.close(); differDlg.remove(); differDlg = null; }
  function closeGuide() { if (!guideDlg) return; kept.append($('asHints')); guideDlg.close(); guideDlg.remove(); guideDlg = null; }
  function openDiffer() {
    if (App.state.view !== 'assume') App.setView('assume');
    render();
    if (!differDlg) differDlg = sheet('asDifferDlg', $('asAudit'), h('div.sheet-foot', h('button.btn.primary', { type: 'button', id: 'asDifferDone', onclick: closeDiffer }, 'Done')), closeDiffer);
  }
  function openGuide() {
    if (App.state.view !== 'assume') App.setView('assume');
    ui.mode = 'days'; render();
    if (!$('asHints').hidden && !guideDlg) guideDlg = sheet('asGuideDlg', $('asHints'), null, closeGuide);
  }
  function sheets() {
    kept = h('div', { id: 'asKept', hidden: true }, h('section.as-audit', { id: 'asAudit', 'aria-label': 'Figures kept on plantings' }), h('div.as-guide', { id: 'asHints', hidden: true }));
    document.body.append(kept);
  }

  // ───────────────────────── figures kept on plantings: the summary ─────────────────────────
  function auditNote() {
    const host = $('asAudit');
    if (!host) return;
    const s = App.auditSurvey(), d = s.days, hv = s.harvest, later = hv.yield + hv.window + hv.turnover + hv.copy, open = d.own + d.waiting + s.nursery.differ + later;
    const fig = (label, n, title, kind) => h('span', { title, dataset: { hook: 'audit-fig', kind } }, h('i', label), h('b', num(n)));
    const say = [d.own ? `${num(d.own)} their own days` : '', hv.yield ? `${num(hv.yield)} their own yield` : '', hv.window ? `${num(hv.window)} their own harvest window` : '', s.nursery.differ ? `${num(s.nursery.differ)} their own nursery weeks` : ''].filter(Boolean);
    clear(host).append(
      h('h2.au-head', h('b', 'Plantings that differ from your list')),
      h('p.au-line.au-lead', { id: 'asDiffLine' }, !open ? 'Every planting follows your list.' : `Some plantings keep figures of their own, so your list does not decide them: ${say.length ? say.join(', ') : 'copies of crop values'}. Most can follow it with nothing changing; the rest would move a date or a yield.`),
      h('div.au-acts',
        open ? h('button.btn.small', { type: 'button', id: 'asTidy', title: 'Every figure that can go onto the list with no date, yield or dollar changing. Shown first; a snapshot is kept, and one undo takes it back.', onclick: () => { closeDiffer(); tidy(); } }, 'Move onto the list what changes nothing…') : null,
        h('button.btn.small', { type: 'button', id: 'asReview', disabled: !open, title: open ? 'The plantings that would change if they followed the list, crop by crop, with what would move. Nothing changes until you press Apply.' : 'Nothing to see: every planting follows the list.', onclick: () => { closeDiffer(); openAudit(); } }, 'See what differs…')),
      h('details.au-more', { id: 'asAuditMore' }, h('summary', 'The count, kind by kind'),
      h('p.au-figs', fig('own days', d.own, 'Plantings that carry their own days to harvest and do not follow this list', 'days'), fig('own nursery weeks', s.nursery.differ, 'Plantings that carry nursery weeks of their own that differ from the crop’s now', 'nursery'),
        fig('own yield', hv.yield, 'Plantings that carry their own yield', 'yield'), fig('own harvest window', hv.window, 'Plantings that carry their own harvest window', 'window'), fig('own turnover', hv.turnover, 'Plantings that carry their own turnover days', 'turnover'),
        hv.copy ? fig('copied crop values', hv.copy, 'Plantings holding a copy of crop values made with them: yield, price, marketable share, harvest window, unit', 'copy') : null,
        d.waiting ? fig('to place', d.waiting, 'Waiting plantings that carry their own days', 'waiting') : null, fig('tray batches', s.trays, 'Tray batches take their days from the tray plan, which is their own list. They are left alone.', 'trays'),
        hv.cycles && App.shows().towers ? fig('tower cycles', hv.cycles, 'A tower cycle’s single harvest day and no turnover are what make it a cycle. They are left alone.', 'cycles') : null),
      h('p.au-line', { id: 'asAuditLine' }, !d.own ? 'Every planting follows this list for its days to harvest.' : `${num(d.own)} of ${num(s.plantings - s.trays)} plantings in ${App.shows().all ? 'beds, towers and crates' : ['beds', App.shows().towers && 'towers', App.shows().crates && 'crates'].filter(Boolean).join(App.shows().towers !== App.shows().crates ? ' and ' : ', ')} keep their own days. ${d.agree ? `${num(d.agree)} carry the number the list already gives; ` : ''}${num(d.differ)} carry a different one.`),
      h('p.au-line', { id: 'asHarvestLine' }, !later ? 'Every planting follows this list for its yield, harvest window and turnover.' : `${num(hv.yield)} keep their own yield, ${num(hv.window)} their own harvest window and ${num(hv.turnover)} their own turnover days${hv.copy ? `; ${num(hv.copy)} carry a copy of crop values taken when they were made` : ''}. “See what differs…” shows what letting each go would change, before anything does.`),
      s.guessed.plantings ? h('p.au-line.au-warn', { id: 'asGuessLine' }, `${plural(s.guessed.plantings, 'planting')} count${s.guessed.plantings === 1 ? 's' : ''} from a start guessed from the wording of a supplier’s page: ${s.guessed.crops.map(id => (App.state.engine.crop(id) || {}).name).filter(Boolean).join(', ')}. Setting “Days counted from” for the crop settles it.`) : null,
      h('p.au-fine', `Spacing set on ${num(s.later.spacing)} stays with the planting: beds differ.${d.recorded + hv.recorded ? ` ${plural(d.recorded + hv.recorded, 'planting')} with recorded work keep${d.recorded + hv.recorded === 1 ? 's' : ''} ${d.recorded + hv.recorded === 1 ? 'its' : 'their'} figures.` : ''}`)));
  }
  /**
   * One press for the part nobody needs to think about: every figure that can go onto the list with nothing changing. What it
   * would do is worked out first and said, and it is done only if he agrees; whatever would move a date, a yield, the season's
   * worth or the ground is left exactly as it is, for the window that shows what differs.
   */
  async function tidy(button) {
    if (button) button.disabled = true;
    try {
      const made = App.auditStudy(), rows = made.rows, choices = Object.fromEntries(rows.map(r => [r.key, r.choice]));
      let view = App.auditPreview(rows, choices);
      const quiet = v => !v.harvest && !v.sowing && !v.yields.length && !v.ground.length && !v.fresh.length && !v.crops.length && Math.abs(v.worth[1] - v.worth[0]) < 0.005;
      if (!quiet(view)) {
        // the suggestion is meant to move nothing; if a group would, it is kept, and the rest is looked at again
        const touched = new Set([...view.moves.map(m => m.id), ...view.yields.map(y => y.id), ...view.ground.map(g => g.id), ...view.fresh.flat()]);
        for (const r of rows) if (choices[r.key] !== 'keep' && r.ids.some(id => touched.has(id))) choices[r.key] = 'keep';
        view = App.auditPreview(rows, choices);
      }
      const step = view.step, differ = rows.filter(r => choices[r.key] === 'keep').length;
      if (!step.ops.length || !quiet(view)) { UI.toast(differ ? 'Nothing can go onto the list without something changing. “See what differs…” shows each case.' : 'Every planting already follows your list.'); return false; }
      const ok = await UI.confirm({ title: `Move ${plural(step.plantings, 'planting')} onto your list?`, confirmLabel: 'Move them',
        body: `Worked out on your plan as it stands: ${plural(step.plantings, 'planting')} stop carrying figures of their own, and ${plural(step.taken, 'line')} of your list take the figures they carried. No harvest date, no sowing date, no yield and no dollar changes (projected revenue stays at ${money(view.worth[0])}), and no ground is booked twice that was not before. ${step.kept ? `${plural(step.kept, 'planting')} that would change stay exactly as they are.` : ''} The plan as it stands is kept as a snapshot first, and one undo takes this back.` });
      if (!ok) return false;
      return !!(await App.auditApply(rows, choices));
    } finally { if (button && button.isConnected) button.disabled = false; }
  }

  // ───────────────────────── figures kept on plantings: the review window ─────────────────────────
  let audit = null;
  // how the window sets its groups out; it is kept while the page is open
  const auView = { by: 'crop', all: false };
  const KINDS = ['days', 'weeks', 'wait', 'yield', 'window', 'turn', 'copy'], KIND = { days: 'Days to harvest', weeks: 'Nursery weeks', wait: 'To place', yield: 'Yield', window: 'Harvest days', turn: 'Turnover days', copy: 'Copied value' };
  const DO = { take: 'The list takes', follow: 'Use the list’s', keep: 'Keep their own' };
  const LATER = ['yield', 'window', 'turn', 'copy'];
  const COPY = { yield: 'yield', price: 'price', mk: 'marketable share', hw: 'harvest days', harvestMode: 'how long it is picked', yieldDays: 'length of season', harvestUntil: 'picked until', baseUnit: 'unit', yBasis: 'counted by' };
  const copyValue = (field, v) => v == null ? 'none' : field === 'mk' ? `${Math.round(v * 100)}%` : field === 'price' ? `$${fig(v)}` : field === 'hw' || field === 'yieldDays' ? `${v} d` : field === 'harvestMode' ? (v === 'season' ? 'to season end' : 'a set number of days') : field === 'yBasis' ? (v === 'ft' ? 'bed-foot' : String(v)) : String(v);
  function effectText(row, view, choice) {
    if (choice === 'keep') return 'stays as it is';
    if (row.kind === 'wait') return 'no bed yet, so no date to move';
    const moves = row.ids.map(id => view.byId.get(id)).filter(Boolean);
    const span = (list, later, sooner) => { const a = Math.min(...list.map(Math.abs)), b = Math.max(...list.map(Math.abs)); return `${a === b ? b : `${a} to ${b}`} day${b === 1 ? '' : 's'} ${list[0] > 0 ? later : sooner}`; };
    if (LATER.includes(row.kind)) {
      const out = [], first = moves.map(m => m.first).filter(Boolean), last = moves.map(m => m.last).filter(Boolean);
      if (first.length) out.push(`harvest ${span(first, 'later', 'sooner')}`); else if (last.length) out.push(`harvest ends ${span(last, 'later', 'sooner')}`);
      const ys = row.ids.map(id => view.yById.get(id)).filter(Boolean);
      if (ys.length) {
        const a = ys.reduce((n, y) => n + y.units[0], 0), b = ys.reduce((n, y) => n + y.units[1], 0), wa = ys.reduce((n, y) => n + y.units[0] * y.price[0], 0), wb = ys.reduce((n, y) => n + y.units[1] * y.price[1], 0), unit = ys[0].unit[1];
        if (Math.abs(a - b) > 1e-6) out.push(`yield ${num(a)} → ${num(b)}${unit && unit !== 'each' ? ' ' + unit : ''}`);
        if (Math.abs(wa - wb) >= 0.5) out.push(`revenue ${money(wa)} → ${money(wb)}`);
      }
      const ground = row.ids.map(id => view.gById.get(id)).filter(Boolean).map(g => g.days);
      if (ground.length && !moves.length) out.push(`ground held ${span(ground, 'longer', 'less')}`);
      if (out.length) return out.join(', ');
      return choice === 'take' && row.take ? `nothing changes · ${row.take.level === 'crop' ? 'crop' : 'variety'} line${row.take.env ? ', ' + LABEL[row.take.env].toLowerCase() : ''}: ${fig(row.take.typed)}` : 'nothing changes';
    }
    if (!moves.length) return choice === 'take' && row.take ? `no date moves · ${row.take.level === 'crop' ? 'crop' : 'variety'} line, ${LABEL[row.take.env].toLowerCase()}: ${row.take.typed}` : 'no date moves';
    const first = moves.map(m => m.first).filter(Boolean), sow = moves.map(m => m.sow).filter(Boolean), last = moves.map(m => m.last).filter(Boolean), out = [];
    if (first.length) out.push(`harvest ${span(first, 'later', 'sooner')}`); else if (last.length) out.push(`harvest ends ${span(last, 'later', 'sooner')}`);
    if (sow.length) out.push(`sown ${span(sow, 'later', 'earlier')}`);
    return out.join(', ');
  }
  function openAudit() {
    if (audit) return;
    const eng = App.state.engine, sh = App.shows(eng), made = App.auditStudy();
    const rows = made.rows.filter(r => sh.all || ((r.env !== 'tower' || sh.towers) && r.ids.some(id => { const p = eng.planting(id); return !p || sh.planting(p); })));
    const choices = Object.fromEntries(rows.map(r => [r.key, r.choice]));
    const body = h('tbody', { id: 'auBody' }), sum = h('div.au-sum', { id: 'auSum' }), view = auView;
    const apply = h('button.btn.primary', { type: 'button', id: 'auApply' }, 'Apply');
    const close = () => { if (!audit) return; audit = null; el.close(); el.remove(); };
    const name = r => { if (r.same) return [h('b', 'Copies that say what the crop says now')]; const c = eng.crop(r.cropId), v = eng.variety(r.varietyId); return [h('b', c ? c.name : 'Crop'), r.kind === 'copy' ? h('small', COPY[r.field] || r.field) : v ? h('small', v.name) : r.varieties && r.varieties.length > 1 ? h('small', `${r.varieties.length} varieties`) : null]; };
    const unitWord = r => r.unit && r.unit !== 'each' ? ' ' + r.unit : '', weeklyOf = r => { const x = eng.harvestFor(r.cropId); return !!(x && x.weekly); };
    const windowWord = x => x === 'season' ? 'to season end' : x === 'window' ? 'a set window' : `${x} d`, range = (list, f) => !list.length ? '' : list.length > 1 ? `${f(list[0])}–${f(list[list.length - 1])}` : f(list[0]);
    const theirs = r => r.kind === 'weeks' ? `${num(r.weeks, 1)} wk` : r.kind === 'yield' ? `${fig(+r.value)}${unitWord(r)}` : r.kind === 'window' ? windowWord(r.value) : r.kind === 'turn' ? `${r.value} d` : r.kind === 'copy' ? (r.same ? '' : copyValue(r.field, r.value)) : String(r.days);
    const lists = r => r.kind === 'weeks' ? `${num(r.listWeeks, 1)} wk` : r.kind === 'days' ? (r.listDays.length > 1 ? `${r.listDays[0]}–${r.listDays[r.listDays.length - 1]}` : String(r.listDays[0])) : r.kind === 'yield' ? range(r.list.slice().sort((a, b) => a - b), fig) : r.kind === 'window' ? r.list.map(windowWord).join(', ') : r.kind === 'turn' ? range(r.list.slice().sort((a, b) => a - b), x => `${x} d`) : r.kind === 'copy' && !r.same ? copyValue(r.field, r.now) : '';
    const later = r => r.kind === 'copy' ? (r.same ? [['follow', 'Let them go'], ['keep', 'Keep the copies']] : [['follow', `Use the crop’s ${copyValue(r.field, r.now)}`], ['keep', 'Keep the copy']])
      : [r.take ? ['take', `${DO.take} ${fig(r.take.typed)}${r.kind === 'yield' ? (weeklyOf(r) ? ' a week' : '') : ' d'}`] : null, ['follow', r.agrees ? 'Follow the list' : `${DO.follow} ${lists(r)}`], ['keep', DO.keep]];
    const options = r => LATER.includes(r.kind) ? later(r) : r.kind === 'days' ? [r.take ? ['take', `${DO.take} ${r.take.typed}${r.take.typed !== r.days ? ` (${r.days} in the bed)` : ''}`] : null, ['follow', r.agrees ? 'Follow the list' : `${DO.follow} ${r.listDays.length > 1 ? r.listDays[0] + '–' + r.listDays[r.listDays.length - 1] : r.listDays[0]}`], ['keep', DO.keep]]
      : r.kind === 'weeks' ? [['follow', `Use the crop’s ${num(r.listWeeks, 1)} wk`], ['keep', DO.keep]] : [['follow', 'Follow the list'], ['keep', DO.keep]];
    const effects = new Map();
    const draw = () => {
      const view = App.auditPreview(rows, choices), step = view.step;
      view.byId = new Map(view.moves.map(m => [m.id, m])); view.yById = new Map(view.yields.map(y => [y.id, y])); view.gById = new Map(view.ground.map(g => [g.id, g]));
      for (const r of rows) { const cell = effects.get(r.key); if (!cell) continue; cell.textContent = effectText(r, view, choices[r.key]); cell.classList.toggle('moves', choices[r.key] !== 'keep' && r.ids.some(id => view.byId.has(id) || (LATER.includes(r.kind) && (view.yById.has(id) || view.gById.has(id))))); }
      const n = step.plantings, eng2 = view.engine, worthMoved = Math.abs(view.worth[1] - view.worth[0]) >= 0.5;
      const fig = (label, value, bad) => h('span' + (bad ? '.bad' : ''), h('i', label), h('b', num(value)));
      const pairLine = ([a, b]) => { const p = eng2.planting(a), q = eng2.planting(b), bed = p && eng2.bedOf(p.bedId); return h('li', `${bed ? App.bedLabel(bed) : 'A space'}: ${p ? App.cropLabel(p) : '?'} and ${q ? App.cropLabel(q) : '?'}`); };
      const fresh = sh.all ? view.fresh : view.fresh.filter(([a, b]) => {
        const pa = eng2.planting(a), pb = eng2.planting(b);
        return (!pa || sh.planting(pa)) && (!pb || sh.planting(pb));
      });
      UI.add(clear(sum),
        h('b.au-sumhead', { id: 'auHead' }, n ? `${plural(n, 'planting')} will follow the list` : 'Nothing will change'),
        h('p.au-figs', { id: 'auFigs' }, fig('list takes', step.taken), fig('harvest dates moved', view.harvest, view.harvest > 0), fig('sowing dates moved', view.sowing, view.sowing > 0), fig('new double bookings', fresh.length, fresh.length > 0),
          view.settled.length ? fig('double bookings settled', view.settled.length) : null,
          h('span' + (worthMoved ? '.bad' : ''), { id: 'auWorth', title: 'Projected revenue: the season’s harvest at each crop’s price, before and after this step' }, h('i', 'projected revenue'), h('b', worthMoved ? `${money(view.worth[0])} → ${money(view.worth[1])}` : money(view.worth[0])))),
        h('p.au-line', `${plural(step.kept, 'planting')} keep${step.kept === 1 ? 's' : ''} ${step.kept === 1 ? 'its' : 'their'} own figures.${view.harvest ? ` The largest move is ${Math.abs(view.most)} day${Math.abs(view.most) === 1 ? '' : 's'} ${view.most > 0 ? 'later' : 'sooner'}.` : ''}`),
        fresh.length ? h('ul.au-new', { id: 'auNew' }, fresh.slice(0, 6).map(pairLine), fresh.length > 6 ? h('li', `and ${num(fresh.length - 6)} more`) : null) : null,
        view.crops.length ? h('ul.au-new.au-crops', { id: 'auCrops' }, view.crops.slice(0, 6).map(c => h('li', `${c.name}: ${num(c.total[0])} → ${num(c.total[1])}${c.unit && c.unit !== 'each' ? ' ' + c.unit : ''}, ${money(c.worth[0])} → ${money(c.worth[1])}`)), view.crops.length > 6 ? h('li', `and ${num(view.crops.length - 6)} more crops`) : null) : null,
        h('p.au-fine', `${view.standing ? `The ${plural(view.standing, 'pair')} already booked into the same ground ${view.standing === 1 ? 'is' : 'are'} not counted as new. ` : ''}${made.held ? `${plural(made.held, 'planting')} with recorded work ${made.held === 1 ? 'is' : 'are'} left as ${made.held === 1 ? 'it is' : 'they are'}. ` : ''}The plan as it stands is kept as a snapshot first, and one undo takes this back.`));
      apply.disabled = !step.ops.length;
    };
    // What is shown: the groups that would change if they followed the list (the ones the planner suggests keeping), crop by crop;
    // or, on request, every group, and by kind of figure as the window was first built. What is not shown keeps its suggestion.
    const differs = r => r.choice === 'keep', shown = () => (view.all ? rows : rows.filter(differs)), quiet = rows.filter(r => !differs(r)).length;
    const rowEl = (r, first) => {
      const effect = h('td.au-effect'); effects.set(r.key, effect);
      const pick = h('select', { 'aria-label': 'What to do', dataset: { row: r.key }, onchange: e => { choices[r.key] = e.target.value; draw(); } }, options(r).filter(Boolean).map(([value, text]) => h('option', { value, selected: choices[r.key] === value }, text)));
      return h('tr.au-row', { dataset: { key: r.key, kind: r.kind } },
        h('td.au-name', first), h('td.au-where', r.kind === 'wait' ? 'To place' : r.env ? LABEL[r.env] : ''), h('td.au-n', num(r.ids.length)),
        h('td.au-n', r.kind === 'wait' ? String(r.days) : theirs(r)),
        h('td.au-n.au-list', r.kind === 'wait' ? '' : lists(r)), h('td.au-do', pick), effect);
    };
    const section = (title, kind, note) => {
      const list = shown().filter(r => r.kind === kind);
      if (!list.length) return;
      body.append(h('tr.au-sec', h('td', { colSpan: 7 }, h('b', title), h('small', note))));
      for (const r of list) body.append(rowEl(r, name(r)));
    };
    const fill = () => {
      clear(body); effects.clear();
      const list = shown();
      if (!list.length) body.append(h('tr.au-none', h('td', { colSpan: 7, id: 'auNone' }, quiet ? `Nothing differs: all ${plural(quiet, 'group')} can follow your list with nothing changing. Apply does that, or tick the box below to see them.` : 'Every planting follows your list.')));
      else if (view.by === 'kind') {
        section('Days to harvest', 'days', 'their own number, against what the list gives');
        section('Nursery weeks', 'weeks', 'kept on the planting, where the crop now says otherwise');
        section('To place', 'wait', 'waiting plantings that carry their own days');
        section('Yield', 'yield', 'their own figure, a total over the harvest, against what the list gives');
        section('Harvest days', 'window', 'how long they are picked, against the crop’s');
        section('Turnover days', 'turn', 'how long the ground is held after the last harvest');
        section('Copied crop values', 'copy', 'crop values copied onto a planting when it was made');
      } else {
        // crop by crop: everything one crop's plantings carry is read together
        const groups = new Map(), label = r => r.same ? 'Copies that say what the crop says now' : (eng.crop(r.cropId) || { name: 'Crop' }).name;
        for (const r of list) { const k = label(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        for (const [title, mine] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
          body.append(h('tr.au-sec.au-crop', { dataset: { crop: title } }, h('td', { colSpan: 7 }, h('b', title), h('small', `${plural(mine.reduce((n, r) => n + r.ids.length, 0), 'planting')} in ${plural(mine.length, 'group')}`))));
          for (const r of mine.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))) { const v = eng.variety(r.varietyId); body.append(rowEl(r, [h('b', KIND[r.kind] || r.kind), r.same ? null : r.kind === 'copy' ? h('small', COPY[r.field] || r.field) : v ? h('small', v.name) : r.varieties && r.varieties.length > 1 ? h('small', `${r.varieties.length} varieties`) : null])); }
        }
      }
      draw();
    };
    const el = h('dialog.dialog.bk.audit', { id: 'auditDlg', oncancel: e => { e.preventDefault(); close(); } },
      h('button.icon-btn.close', { type: 'button', id: 'auClose', 'aria-label': 'Close', title: 'Close. Nothing is changed.', onclick: () => close() }, '×'),
      h('h2', 'Plantings that differ from your list'),
      h('p.dlg-lead', 'These carry a figure of their own, and following your list would change a date or a yield. For each group, choose: keep their own, or use the list’s and see what moves. Nothing changes until you press Apply.'),
      h('div.au-view', { id: 'auView' },
        h('div.seg', { role: 'group', 'aria-label': 'How the groups are set out', id: 'auBy' }, [['crop', 'By crop'], ['kind', 'By kind of figure']].map(([id, text]) => h('button', { type: 'button', dataset: { by: id }, 'aria-pressed': String(view.by === id), onclick: e => { view.by = id; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b.dataset.by === id)); fill(); } }, text))),
        quiet ? h('label.ah-check', h('input', { type: 'checkbox', id: 'auAll', checked: view.all, onchange: e => { view.all = e.target.checked; fill(); } }), h('span', `Also show the ${plural(quiet, 'group')} that can follow the list with nothing changing`)) : null),
      h('div.au-scroll', h('table.au', h('thead', h('tr', h('th', 'Crop and variety'), h('th', 'Where'), h('th.au-n', 'Plantings'), h('th.au-n', 'Theirs'), h('th.au-n', { title: 'What the list gives these plantings today' }, 'List'), h('th', 'What to do'), h('th', 'What that does'))), body)),
      sum,
      h('div.dialog-actions',
        h('button.btn.quiet', { type: 'button', id: 'auKeepAll', title: 'Set every group to stay as it is', onclick: () => { for (const r of rows) choices[r.key] = 'keep'; for (const s of el.querySelectorAll('select[data-row]')) s.value = 'keep'; draw(); } }, 'Keep all'),
        h('button.btn.quiet', { type: 'button', id: 'auSuggested', title: 'Back to what the planner suggests: follow the list wherever no date moves', onclick: () => { for (const r of rows) choices[r.key] = r.choice; for (const s of el.querySelectorAll('select[data-row]')) s.value = choices[s.dataset.row]; draw(); } }, 'Suggested'),
        h('span.grow'),
        h('button.btn', { type: 'button', id: 'auCancel', onclick: () => close() }, 'Cancel'), apply));
    apply.addEventListener('click', async () => {
      if (apply.disabled) return;
      apply.disabled = true;
      const done = await App.auditApply(rows, choices);
      if (done) close(); else apply.disabled = false;
    });
    audit = { el, rows, choices, close, draw };
    document.body.append(el); el.showModal(); fill();
  }

  // ───────────────────────── yield and price: the second table ─────────────────────────
  /** A cell with one number in it. `mine` is the grower's, `fallback` what is used without one. Clearing goes back to the fallback. */
  function figCell({ cls = '', key, mine, fallback, label, tip, min = 0, max, whole, open, save }) {
    const shown = mine != null ? fig(mine) : '';
    const input = h('input', { type: 'number', min, max, step: whole ? 1 : 'any', value: shown, placeholder: fallback == null ? '' : typeof fallback === 'string' ? fallback : fig(fallback), title: tip, 'aria-label': label, dataset: { hk: key },
      onchange: async e => {
        const raw = e.target.value.trim(), n = raw === '' ? null : whole ? Math.round(+raw) : +raw;
        if (n != null && (!Number.isFinite(n) || n < min || (max != null && n > max))) { e.target.value = shown; return; }
        if ((n == null && mine == null) || (n != null && mine != null && Math.abs(n - mine) < 1e-9)) { e.target.value = shown; return; }
        if (!await save(n)) schedule();
      } });
    return h('td.as-cell.ah-c' + cls + (mine != null ? '.mine' : open ? '.open' : ''), input);
  }
  const unitOptions = (value, fallback) => [...new Set([...UNITS, fallback, value].filter(Boolean))];
  function harvestHead() {
    const th = (cls, text, title, small) => h('th' + cls, { title }, small ? h('small', small) : null, text);
    clear($('ahHead')).append(h('tr', h('th', 'Crop'),
      th('.ah-unit', 'Sold by', 'The unit the crop is counted and sold in. The yield and the price are in this unit; one unit is never turned into another.'),
      th('.ah-price', 'Price $', 'What one unit sells for. A variety can have its own.'),
      th('.ah-pick', 'Picked', 'The harvest pattern. Gradually: a week’s picking, every week. Clear: all of it the day it is ready. On demand: a total, spread evenly.'),
      th('.ah-days', 'Picked to', 'The harvest window: to the season’s end where it grows, or for a set number of days. The ground is held that long.'),
      th('.ah-y', 'Yield', 'Shared yield (a total, or a week’s picking where picked gradually). Type here to set every place that follows it.'),
      th('.ah-byplace', 'By place', 'Shown only where a place differs from Yield, or where the crop is grown there. Press + Place to set another.'),
      th('.ah-comes', 'Comes to', 'The total and the week’s figure, where the crop mostly grows. One is yours; the other follows from the harvest window.'),
      h('th.ah-s', { title: 'The part of what is packed that is sold: what is left after the share for personal use', hidden: App.state.plan.settings.houseKeeps === false }, 'Sold %')));
  }
  function comesTo(hc, env, unit) {
    const cell = hc.cells[env];
    if (hc.micro) return h('td.as-seed.ah-comes');
    if (!cell || cell.value == null) return h('td.as-seed.ah-comes.bad', { title: 'No yield is set, so nothing is forecast for this crop.' }, 'No yield');
    const u = unit === 'each' ? '' : ' ' + unit, weeks = fig(hc.nominal / 7), per = fromSaid(App.state.engine, hc, cell);
    const from = hc.basis === 'ft' ? (cell.rows ? `a bed-ft of ${cell.rows} rows` : 'a bed-ft') : 'a plant';
    if (hc.pattern.value === 'once') {
      const onceTip = `${LABEL[env]}: ${fig(cell.total)}${u} from ${per}, cleared in one day. ${hc.house.sold}% of it is counted as sold.`;
      return h('td.as-seed.ah-comes', { title: onceTip }, h('b', `${fig(cell.total)}${u}`), h('small', `cleared once · ${from}`));
    }
    const tip = `${LABEL[env]}: ${fig(cell.total)}${u} from ${per} over ${hc.nominal} harvest days, which is ${fig(cell.weekly)} a week. ${hc.house.sold}% of it is counted as sold.`;
    return h('td.as-seed.ah-comes', { title: tip }, h('b', `${fig(cell.total)}${u}`), h('small', hc.weekly ? `${fig(cell.weekly)} × ${weeks} wk · ${from}` : `${fig(cell.weekly)}/wk · ${from}`));
  }
  /** The harvest window, as on the card: one joined choice, to the season's end or for a set number of days (js/yieldcard.js). */
  function harvestCell(eng, c, hc) {
    const YC = root.LRFYieldCard, { season, offer } = YC.windowOf(eng, c, hc);
    const once = hc.pattern.value === 'once';
    const label = once ? `${c.name}: days ground is held` : `${c.name}: harvest days`;
    const tip = once
      ? (hc.days.mine != null
        ? `Your number: cleared in one day in the Forecast, bed held ${hc.days.mine} days. Clear it to go back to ${hc.season ? 'the end of the season' : hc.days.fallback + ' days'}.`
        : season
          ? 'Cleared in one day in the Forecast; bed held to the season’s end. Type days here to hold the ground for that many days instead.'
          : `Cleared in one day in the Forecast; bed held ${hc.days.fallback} days from the crop’s record.`)
      : (hc.days.mine != null
        ? `Your number: picked for ${hc.days.mine} days. Clear it to go back to ${hc.season ? 'the end of the season' : hc.days.fallback + ' days'}.`
        : season
          ? 'Type a number to pick it for that many days instead of to the season’s end. What that moves is shown first.'
          : `From the crop’s record: picked for ${hc.days.fallback} days.`);
    const td = figCell({ cls: '.ah-days', key: `days|${c.id}`, mine: hc.days.mine, fallback: offer, whole: true, min: 1, max: 400, label,
      tip,
      save: n => YC.setWindow(c, n, schedule) });
    td.replaceChildren(YC.windowChoice(eng, c, hc, td.firstChild, true, schedule));
    return td;
  }
  function trayPriceTip(c, hc) {
    const tp = hc.trayPrice;
    if (!tp || !tp.prices.length) {
      if (c.baseUnit !== 'tray' && hc.price.mine == null && hc.price.fallback > 0) {
        return `Crop record holds $${fig(hc.price.fallback)} per ${c.baseUnit || 'each'}, not per tray. Type a tray price here or set it on Nursery › Live trays.`;
      }
      return hc.price.mine != null ? `Your price for one tray. Clear it to go back to ${fig(hc.price.fallback)}.` : `From the crop’s record: $${fig(hc.price.fallback)} for one tray.`;
    }
    const range = tp.single != null ? `$${fig(tp.single)}/tray` : `$${fig(tp.prices[0])}–$${fig(tp.prices[tp.prices.length - 1])}/tray`;
    if (hc.price.mine != null && tp.allOwn) return `Your box says $${fig(hc.price.mine)}, while the tray plan uses ${range} (Nursery › Live trays).`;
    if (tp.own > 0 && !tp.allOwn) return `${plural(tp.own, 'batch', 'batches')} of ${num(tp.total)} use ${range} from Nursery › Live trays; the rest use this box.`;
    return `From the tray plan (${range}). Change it under Nursery › Live trays.`;
  }
  function harvestTable(eng, plan, q, list) {
    const sh = App.shows(eng);
    const used = new Map(), where = new Map(), whereV = new Map(), ownY = new Map();
    for (const p of plan.plantings) {
      if (!sh.planting(p)) continue;
      bump(used, p.cropId);
      if (p.yield != null && p.yield !== '' && !p.liveTray) bump(ownY, p.cropId);
      const env = shownEnv(eng, eng.envOf(eng.bedOf(p.bedId)));
      if (env) { const m = where.get(p.cropId) || new Map(); bump(m, env); where.set(p.cropId, m); if (p.varietyId) { const mv = whereV.get(p.varietyId) || new Map(); bump(mv, env); whereV.set(p.varietyId, mv); } }
    }
    const mainEnv = (m, cells) => { const best = m ? [...m.entries()].sort((a, b) => b[1] - a[1])[0][0] : null; return best && cells[best].used ? best : envs(eng).find(e => cells[e].used) || 'field'; };
    harvestHead();
    const body = clear($('ahBody')), crops = cropList(eng);
    let shown = 0, mineCount = 0;
    for (const c of crops) {
      const varieties = c.micro ? [] : eng.varietiesOf(c.id), mine = root.LRFPanels.isMine(c, used, varieties, list), hc = eng.harvestFor(c.id);
      if (mine) mineCount++;
      if (ui.scope === 'mine' && !mine && !q) continue;
      const nameHit = !q || String(c.name).toLowerCase().includes(q), hits = q ? varieties.filter(v => String(v.name).toLowerCase().includes(q)) : varieties;
      if (!nameHit && !hits.length) continue;
      shown++;
      const open = ui.open.has(c.id) || (q && !nameHit), unit = hc.unit.value, main = mainEnv(where.get(c.id), hc.cells), u = unit === 'each' ? '' : ' ' + unit, loose = hc.open.yield && eng.ENVS.every(e => hc.cells[e].mine == null);
      const unitCell = hc.micro ? h('td.as-start', h('span.as-fixed', { title: 'A live tray is counted and sold by the tray.' }, 'tray'))
        : h('td.as-start', h('select.as-from.ah-sel' + (hc.unit.mine ? '.mine' : ''), { 'aria-label': `${c.name}: sold by`, dataset: { hk: `unit|${c.id}` }, title: hc.unit.mine ? `Your choice. The crop’s record says ${hc.unit.fallback}.` : 'From the crop’s record. Choose another to change it.',
          onchange: async e => { const value = e.target.value, to = value === '(default)' ? hc.unit.fallback : value; root.LRFYieldCard.unitChanged(c.id, unit); if (!await App.setSell(c.id, { unit: value === '(default)' || value === hc.unit.fallback ? null : value }, `${c.name}: ${soldBy(to)}`)) schedule(); } },
          unitOptions(unit, hc.unit.fallback).map(x => h('option', { value: x, selected: x === unit }, x)), hc.unit.mine ? h('option', { value: '(default)' }, `Back to ${hc.unit.fallback}`) : null));
      const pickCell = hc.micro ? h('td.as-start', h('span.as-fixed', { title: 'A live tray is counted whole on the Monday it is due.' }, 'When due'))
        : h('td.as-start', h('select.as-from.ah-sel' + (hc.pattern.mine ? '.mine' : ''), { 'aria-label': `${c.name}: picked`, dataset: { hk: `pick|${c.id}` }, title: `${PATTERN_TIP[hc.pattern.value]}${hc.pattern.mine ? '' : ' Not set: the default.'}`,
          onchange: async e => { const value = e.target.value; if (!await App.setSell(c.id, { pattern: value === 'unset' ? null : value }, `${c.name}: ${value === 'unset' ? 'picked as before' : PATTERN_SAY[value]}`)) schedule(); } },
          Object.entries(PATTERN).map(([value, text]) => h('option', { value, selected: hc.pattern.value === value }, text)), hc.pattern.mine ? h('option', { value: 'unset' }, 'Back to not set') : null));
      const fixed = (text, title) => h('td.as-cell.none', { title }, text);
      const yieldCells = (kind, id, x, name, planted, rowMain) => {
        if (x.micro) return [fixed('—', 'A live tray is one tray.'), fixed('—', 'A live tray is one tray.')];
        const active = envs(eng).filter(e => x.cells[e] && x.cells[e].used);
        if (!active.length) return [fixed('—', 'Nothing on the farm has a growing space yet'), fixed('—')];
        const eq = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-6);
        const read = e => {
          const cell = x.cells[e];
          return { val: cell.mine != null ? cell.mine : cell.fallback, mine: cell.mine, fallback: cell.fallback, cell };
        };
        const sp = sharedPlan(active, rowMain, read, eq);
        const rep = sp.rep;
        const what = `${x.weekly ? 'picked each week from' : 'in all from'} ${fromSaid(eng, x, rep.cell)}`;
        const back = rep.fallback == null ? 'no yield at all' : fig(rep.fallback);
        const sharedTip = sp.sharedMine != null
          ? `Your shared figure: ${fig(sp.sharedMine)}${u} ${what}. Clear it to go back to ${back}.`
          : rep.cell.by === 'crop-mine'
            ? `Your figure for the crop: ${fig(rep.fallback)}${u} ${what}.`
            : rep.fallback == null
              ? 'No yield is set for this crop.'
              : `${kind === 'crops' && loose ? 'A starting value nobody has checked' : 'From the crop’s record, not yet checked'}: ${fig(rep.fallback)}${u} ${what}.`;
        const sharedTd = figCell({
          cls: '.ah-y.ah-shared',
          key: `y|${kind}|${id}|*`,
          mine: sp.sharedMine,
          fallback: rep.fallback,
          open: kind === 'crops' && loose && sp.sharedMine == null,
          label: `${name}: yield everywhere`,
          tip: sharedTip,
          save: n => {
            const targets = n == null ? sp.targetsForClear() : sp.targetsForSet(planted);
            if (!targets.length) return Promise.resolve(false);
            const msg = n == null ? `${name}, everywhere: yield back to ${back}` : `${name}, everywhere: ${fig(n)}${u} ${x.weekly ? 'a week' : 'in all'}`;
            return App.setYield(kind, id, targets, n, msg);
          },
        });
        const def = sp.defaultEnvs(planted);
        const rowKey = `harvest:${kind}:${id}`;
        const expanded = ui.places.has(rowKey);
        const hidden = active.length - def.length;
        const shownEnvs = expanded ? active : def;
        const firstNew = active.find(e => !def.includes(e));
        const chips = shownEnvs.map(env => {
          const cell = x.cells[env];
          const placeWhat = `${x.weekly ? 'picked each week from' : 'in all from'} ${fromSaid(eng, x, cell)}`;
          const placeBack = cell.fallback == null ? 'no yield at all' : fig(cell.fallback);
          const tip = cell.mine != null
            ? `Your figure: ${fig(cell.mine)}${u} ${placeWhat}. Clear it to go back to ${placeBack}.`
            : cell.by === 'crop-mine'
              ? `Your figure for the crop: ${fig(cell.fallback)}${u} ${placeWhat}.`
              : cell.fallback == null
                ? 'No yield is set for this crop.'
                : `${kind === 'crops' && loose ? 'A starting value nobody has checked' : 'From the crop’s record, not yet checked'}: ${fig(cell.fallback)}${u} ${placeWhat}.`;
          const shown = cell.mine != null ? fig(cell.mine) : '';
          const isOpen = kind === 'crops' && loose && cell.mine == null;
          const chipCls = cell.mine != null ? '.mine' : isOpen ? '.open' : '';
          const input = h('input' + (cell.mine != null ? '.mine' : ''), {
            type: 'number',
            min: 0,
            step: 'any',
            value: shown,
            placeholder: cell.fallback == null ? '' : fig(cell.fallback),
            title: tip,
            'aria-label': `${name}, ${LABEL[env].toLowerCase()}: yield`,
            dataset: { hk: `y|${kind}|${id}|${env}` },
            onchange: async e => {
              const raw = e.target.value.trim();
              const n = raw === '' ? null : +raw;
              if (n != null && (!Number.isFinite(n) || n < 0)) {
                e.target.value = shown;
                return;
              }
              if ((n == null && cell.mine == null) || (n != null && cell.mine != null && Math.abs(n - cell.mine) < 1e-9)) {
                e.target.value = shown;
                return;
              }
              const msg = n == null ? `${name}, ${LABEL[env].toLowerCase()}: yield back to ${placeBack}` : `${name}, ${LABEL[env].toLowerCase()}: ${fig(n)}${u} ${x.weekly ? 'a week' : 'in all'}`;
              if (!await App.setYield(kind, id, env, n, msg)) schedule();
            },
          });
          return h('label.as-pchip' + chipCls, h('span', SHORT[env]), input);
        });
        const addBtn = hidden > 0 ? h('button.as-addplace', {
          type: 'button',
          dataset: { hook: 'add-place', placeBtn: rowKey },
          'aria-expanded': String(expanded),
          title: expanded ? `Hide unused places for ${name}` : `Show every growing place for ${name}`,
          onclick: () => {
            if (expanded) {
              ui.places.delete(rowKey);
              render();
              const btn = document.querySelector(`#ahBody [data-place-btn="${CSS.escape(rowKey)}"]`);
              if (btn) btn.focus();
              return;
            }
            ui.places.add(rowKey);
            render();
            if (firstNew) {
              const nextInput = document.querySelector(`#ahBody [data-hk="${CSS.escape(`y|${kind}|${id}|${firstNew}`)}"]`);
              if (nextInput) {
                nextInput.focus();
                if (nextInput.select) nextInput.select();
              }
            }
          },
        }, expanded ? 'Less' : '+ Place') : null;
        return [sharedTd, h('td.ah-byplace', h('div.as-pstrip', ...chips, addBtn))];
      };
      const extraNum = ({ tag, key, mine, fallback, whole, max, aria, tip, unitText, save }) => {
        const shown = mine != null ? fig(mine) : '';
        const input = h('input', {
          type: 'number',
          min: 0,
          max,
          step: whole ? 1 : 'any',
          value: shown,
          placeholder: fallback == null ? '' : typeof fallback === 'string' ? fallback : fig(fallback),
          title: tip,
          'aria-label': aria,
          dataset: { hk: key },
          onchange: async e => {
            const raw = e.target.value.trim();
            const n = raw === '' ? null : whole ? Math.round(+raw) : +raw;
            if (n != null && (!Number.isFinite(n) || n < 0 || (max != null && n > max))) {
              e.target.value = shown;
              return;
            }
            if ((n == null && mine == null) || (n != null && mine != null && Math.abs(n - mine) < 1e-9)) {
              e.target.value = shown;
              return;
            }
            if (!await save(n)) schedule();
          },
        });
        return h('label.ah-extra-fld' + (mine != null ? '.mine' : ''), h('span.ah-extra-lab', tag), input, h('span.ah-extra-unit', unitText));
      };
      const canOpen = varieties.length > 0 || !hc.micro;
      const moreTip = [varieties.length ? `${varieties.length} variet${varieties.length === 1 ? 'y' : 'ies'}` : null, !hc.micro ? 'keeps and turnover' : null].filter(Boolean).join(', ');
      body.append(h('tr.as-crop' + (open ? '.open' : ''), { dataset: { crop: c.id } },
        h('td', h('div.as-name',
          canOpen ? h('button.as-more', { type: 'button', 'aria-expanded': String(!!open), 'aria-label': `${open ? 'Hide' : 'Show'} ${moreTip} for ${c.name}`, title: moreTip, onclick: () => { ui.open.has(c.id) ? ui.open.delete(c.id) : ui.open.add(c.id); render(); } }, open ? '▾' : '▸') : h('span.as-more'),
          root.LRFThumbs.el({ cropId: c.id, color: eng.cropColor(c), label: c.name, size: 24, cls: 'key' }),
          h('span.as-nc', h('b', c.name),
            loose ? h('small.as-guess', { title: 'This yield is the starting value a new crop is given, or there is none. Type the real one.' }, hc.cells[main].fallback == null ? 'no yield' : 'yield not checked') : null,
            hc.open.price && hc.price.mine == null ? h('small.as-guess', { title: 'No price is set, so this crop adds nothing to projected revenue.' }, 'no price') : null,
            ownY.get(c.id) ? h('small', { title: `${ownY.get(c.id)} planting${ownY.get(c.id) === 1 ? ' carries its' : 's carry their'} own yield and ${ownY.get(c.id) === 1 ? 'does' : 'do'} not follow this row. “See what differs…” above lets them follow it.` }, `${ownY.get(c.id)} own`) : null,
            !hc.micro && hc.keep.mine != null && hc.keep.mine > 0 ? h('small', `keeps ${fig(hc.keep.mine)} wk`) : null,
            !hc.micro && hc.turnover.mine != null ? h('small', `turnover ${hc.turnover.mine} d`) : null))),
        unitCell,
        figCell({ cls: '.ah-price', key: `price|${c.id}`, mine: hc.price.mine, fallback: hc.price.fallback, open: hc.open.price, label: `${c.name}: price`, tip: hc.micro ? trayPriceTip(c, hc) : hc.price.mine != null ? `Your price for one ${unit === 'each' ? 'of them' : unit}. Clear it to go back to ${fig(hc.price.fallback)}.` : `From the crop’s record: $${fig(hc.price.fallback)} for one ${unit === 'each' ? 'of them' : unit}.`,
          save: n => App.setSell(c.id, { price: n }, n == null ? `${c.name}: price back to $${fig(hc.price.fallback)}` : `${c.name}: $${fig(n)}${unit === 'each' ? ' each' : ' a ' + unit}`) }),
        pickCell,
        hc.micro ? fixed('—', 'A live tray is ready on one day.') : harvestCell(eng, c, hc),
        yieldCells('crops', c.id, hc, c.name, where.get(c.id), main),
        comesTo(hc, main, unit),
        !hc.house.farm ? h('td.as-cell.none', { hidden: true }) : hc.micro ? fixed('—') : figCell({ cls: '.ah-s', key: `share|${c.id}`, mine: hc.share.mine, fallback: hc.share.fallback, max: 100, label: `${c.name}: sold percent`, tip: `Of what is packed, the part counted as sold: the rest is for personal use. ${hc.share.mine != null ? 'Yours.' : 'From the crop’s record.'}`, save: n => App.setSell(c.id, { share: n }, n == null ? `${c.name}: sold share back to ${hc.share.fallback}%` : `${c.name}: ${fig(n)}% sold`) })));
      // a line for each other thing the crop sells: the same figures as its column on the card (js/things.js)
      for (const line of root.LRFThings.listRows({ eng, c, hc, figCell, places: 2, house: hc.house.farm })) body.append(line);
      if (open && !hc.micro) {
        const keepFld = extraNum({
          tag: 'Keeps wk',
          key: `keep|${c.id}`,
          mine: hc.keep.mine,
          fallback: 0,
          max: 60,
          aria: `${c.name}: keeps, weeks`,
          tip: 'Weeks it keeps after picking. What is picked is counted as there to sell evenly over those weeks. Nothing set: it is sold as it is picked.',
          unitText: 'wk',
          save: n => App.setSell(c.id, { keep: n }, n == null || n === 0 ? `${c.name}: sold as it is picked` : `${c.name}: keeps ${fig(n)} week${n === 1 ? '' : 's'}`),
        });
        const turnFld = extraNum({
          tag: 'Turnover',
          key: `turn|${c.id}`,
          mine: hc.turnover.mine,
          fallback: hc.turnover.fallback,
          whole: true,
          max: 120,
          aria: `${c.name}: turnover days`,
          tip: `Days the ground is held after the last harvest. ${hc.turnover.mine != null ? 'Yours for this crop.' : `Nothing set: the farm’s ${hc.turnover.fallback} days.`} A planting with its own number keeps it.`,
          unitText: 'days',
          save: n => App.setSell(c.id, { turnover: n }, n == null ? `${c.name}: turnover back to ${hc.turnover.fallback} days` : `${c.name}: ${n} turnover day${n === 1 ? '' : 's'}`),
        });
        body.append(h('tr.as-extra', { dataset: { extraFor: c.id } }, h('td', { colSpan: hc.house.farm ? 9 : 8 }, h('div.ah-extra', keepFld, turnFld))));
      }
      if (!open) continue;
      for (const v of (nameHit ? varieties : hits)) {
        const hv = eng.harvestFor(c.id, v.id);
        const vu = hv.unit.value;
        const vMain = mainEnv(whereV.get(v.id), hv.cells);
        body.append(h('tr.as-var', { dataset: { variety: v.id } },
          h('td', h('div.as-name', root.LRFThumbs.el({ varietyId: v.id, color: eng.cropColor(c), label: v.name, size: 22 }), h('span.as-nc', h('span.as-vname', v.name)))),
          h('td.as-start', h('select.as-from.ah-sel' + (hv.unit.mine ? '.own' : ''), { 'aria-label': `${v.name}: sold by`, dataset: { hk: `vunit|${v.id}` }, title: hv.unit.mine ? `This variety’s own unit. Its yield and price are in ${vu}; give it a yield of its own, since the crop’s is in ${unit}.` : 'Sold as the crop is.',
            onchange: async e => { const value = e.target.value; if (!await App.setSellV(v.id, { unit: value || null }, value ? `${v.name}: ${soldBy(value)}` : `${v.name}: sold as the crop is`)) schedule(); } },
            h('option', { value: '', selected: !hv.unit.mine }, 'As the crop'), unitOptions(hv.unit.mine, null).map(x => h('option', { value: x, selected: hv.unit.mine === x }, x)))),
          figCell({ cls: '.ah-price', key: `vprice|${v.id}`, mine: hv.price.mine, fallback: hv.price.fallback, label: `${v.name}: price`, tip: hv.price.mine != null ? 'This variety’s own price. Clear it to use the crop’s.' : `The crop’s price: $${fig(hv.price.fallback)}.`, save: n => App.setSellV(v.id, { price: n }, n == null ? `${v.name}: priced as the crop` : `${v.name}: $${fig(n)}${vu === 'each' ? ' each' : ' a ' + vu}`) }),
          h('td'), h('td'),
          yieldCells('varieties', v.id, hv, v.name, whereV.get(v.id), vMain),
          comesTo(hv, vMain, vu), h('td', { hidden: !hv.house.farm })));
      }
    }
    if (!shown) body.append(h('tr', h('td.empty', { colSpan: 9 }, q ? `No crop or variety matches “${ui.query}”.` : 'No crops yet.')));
    for (const [scope, count] of [['mine', mineCount], ['all', crops.length]]) { const el = document.querySelector(`[data-as-scope="${scope}"] small`); if (el) el.textContent = count; }
  }
  /** How many figures of the grower's own the current half of the list holds, in words. */
  function countLine(plan) {
    const a = plan.assumptions, cells = a ? Object.values(a.crops || {}).concat(Object.values(a.varieties || {})).flatMap(r => Object.values(r)) : [];
    const days = cells.filter(c => c && c.dtm != null).length, yields = cells.filter(c => c && c.yield != null).length, starts = a && a.starts ? Object.keys(a.starts).length : 0;
    const lines = a ? Object.values(a.sell || {}).concat(Object.values(a.sellV || {})).reduce((n, r) => n + Object.keys(r).filter(k => k !== 'house' && k !== 'looked' && k !== 'things').length, 0) : 0;
    const things = a ? Object.values(a.sell || {}).reduce((n, r) => n + Object.keys((r && r.things) || {}).length, 0) : 0;
    const harvest = ui.mode === 'harvest';
    const said = harvest
      ? [yields ? [String(yields), ` yield${yields === 1 ? '' : 's'}`] : null,
        lines ? [String(lines), ` crop figure${lines === 1 ? '' : 's'}`] : null,
        things ? [String(things), ` other thing${things === 1 ? '' : 's'} sold from a crop`] : null].filter(Boolean)
      : [days ? [String(days), ` number${days === 1 ? '' : 's'} of your own`] : null,
        starts ? ['', '“Days counted from” set for ', String(starts), ` crop${starts === 1 ? '' : 's'}`] : null].filter(Boolean);
    // a part is a number then its words, or (for the starts) words, a number, words
    clear($('asCount')).append(...(said.length ? said.flatMap((part, i) => [i ? ' · ' : '', h('span', part.length === 2 ? [h('b', part[0]), part[1]] : [part[1], h('b', part[2]), part[3]])]) : ['Nothing set yet: every figure is a default']));
  }
  const HEAD = {
    start: ['Starting and nursery', 'One crop at a time: how it is started, and what that comes to in trays, seed, mix and bench room. Grey is the farm’s or the library’s figure: type over it to make it yours. Nothing moves until you change a box, and what a box would move is shown under it first: Enter or Tab takes it, Esc leaves it, Undo takes it back.'],
    days: ['Days to first harvest', 'Days to harvest for each crop in each place it grows. Each row says what its days are counted from. Each number is used as it stands, whatever the month or the house. Grey is the default: type over it to make it yours. A variety with its own figure keeps it; a planting with no variety uses the crop’s row.'],
    harvest: ['Yield and price', 'Each crop’s unit, price, harvest pattern and marketable yield (a plant, or a foot of bed) in each place it grows. Grey is the default: type over it to make it yours. A planting with its own figure keeps it until “See what differs…” lets it go.'],
    card: ['Yield and price', 'One crop at a time: its unit, price, marketable yield in each place it grows, and harvest pattern. Each box says what it means. “All on one page” shows the same figures as a list.']
  };
  function chrome() {
    const harvest = ui.mode === 'harvest', start = ui.mode === 'start', card = (harvest && ui.way === 'card') || start, view = document.getElementById('assumeView');
    $('asTitle').textContent = HEAD[ui.mode][0]; $('asLead').textContent = HEAD[harvest && card ? 'card' : ui.mode][1];
    $('asTable').hidden = harvest || start;
    $('ahTable').hidden = !harvest || card;
    $('snHost').hidden = !start;
    $('snFigs').hidden = !start;
    $('asCount').hidden = start;
    $('asPlaces').hidden = start; $('asKey').hidden = false;
    for (const b of document.querySelectorAll('[data-as-mode]')) b.setAttribute('aria-pressed', String(b.dataset.asMode === ui.mode));
    view.dataset.mode = ui.mode;
    // the second half's two ways, and the farm's own switch for what is kept for personal use
    if (card) view.dataset.way = 'card'; else delete view.dataset.way;
    $('ahWay').hidden = !harvest; $('ycHost').hidden = !card || start; $('ahPlanWide').hidden = !harvest; $('ahHouseFarm').hidden = !harvest;
    for (const b of document.querySelectorAll('[data-ah-way]')) b.setAttribute('aria-pressed', String(b.dataset.ahWay === ui.way));
    $('ahHouseOn').checked = App.state.plan.settings.houseKeeps !== false;
    $('ahWeeklyOverplanting').hidden = !harvest;
    const overplanting = $('ahWeeklyOverplantingPct');
    if (document.activeElement !== overplanting || overplanting.disabled) overplanting.value = App.weeklyOverplanting() ?? '';
  }

  function render() {
    cancelAnimationFrame(ui.frame);
    if (!App.state.ready || App.state.view !== 'assume') { ui.dirty = true; return; }
    ui.dirty = false;
    const eng = App.state.engine, plan = App.state.plan, q = ui.query.trim().toLowerCase(), list = plan.settings.cropTypeList || {};
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : null, focusKey = focus && (focus.key ? ['key', focus.key] : focus.start ? ['start', focus.start] : focus.less ? ['less', focus.less] : focus.vstart ? ['vstart', focus.vstart] : focus.hk ? ['hk', focus.hk] : null);
    const refocus = () => { if (!focusKey) return; const el = document.querySelector(`#${focusKey[0] === 'hk' ? 'ahBody' : 'asBody'} [data-${focusKey[0]}="${CSS.escape(focusKey[1])}"]`); if (el) { el.focus(); if (el.select && el.tagName === 'INPUT') el.select(); } };
    const shows = App.shows(eng);
    const used = new Map(), pins = new Map(), usedV = new Map(), pinsV = new Map(), where = new Map(), whereV = new Map();
    for (const p of plan.plantings) {
      if (!shows.planting(p)) continue;
      const own = eng.pinned(p) && !p.liveTray;
      bump(used, p.cropId); if (own) bump(pins, p.cropId);
      if (p.varietyId) { bump(usedV, p.varietyId); if (own) bump(pinsV, p.varietyId); }
      const env = shownEnv(eng, eng.envOf(eng.bedOf(p.bedId)));
      if (env) { const m = where.get(p.cropId) || new Map(); bump(m, env); where.set(p.cropId, m); if (p.varietyId) { const mv = whereV.get(p.varietyId) || new Map(); bump(mv, env); whereV.set(p.varietyId, mv); } }
    }
    places(); auditNote(); chrome(); countLine(plan);
    if (ui.mode === 'start') {
      // Starting and nursery (N1): one crop at a time, drawn by js/startcard.js; its line of figures is its own
      $('asHints').hidden = true;
      const made = root.LRFStartCard.render({ eng, plan, q, list, scope: ui.scope, redraw: render });
      for (const [scope, count] of [['mine', made.mine], ['all', made.all]]) { const el = document.querySelector(`[data-as-scope="${scope}"] small`); if (el) el.textContent = count; }
      clear($('snFigs')).append(...made.figs.flatMap((f, i) => [i ? ' · ' : '', h('span', f.flatMap((x, j) => j % 2 ? [' ', h('b', x), ' '] : [x]))]));
      return;
    }
    if (ui.mode === 'harvest' && ui.way === 'card') {
      $('asHints').hidden = true;
      const made = root.LRFYieldCard.render({ eng, plan, q, list, scope: ui.scope, redraw: render });
      for (const [scope, count] of [['mine', made.mine], ['all', made.all]]) { const el = document.querySelector(`[data-as-scope="${scope}"] small`); if (el) el.textContent = count; }
      return;
    }
    if (ui.mode === 'harvest') { $('asHints').hidden = true; harvestTable(eng, plan, q, list); refocus(); return; }
    const trayDaysText = cropId => {
      const year = +((plan.settings || {}).year || new Date().getFullYear());
      const plans = plan.liveTrayPlans || [];
      const active = plans.filter(tp => tp.year === year);
      const source = active.length ? active : plans;
      const days = new Set();
      for (const tp of source) {
        for (const r of tp.rows || []) {
          if (r.cropId === cropId && +r.days > 0) days.add(Math.round(+r.days));
        }
      }
      if (!days.size) {
        const rack = (plan.plantings || []).filter(p => p.cropId === cropId && eng.isRack(eng.bedOf(p.bedId)));
        const inYear = rack.filter(p => {
          const r = eng.calc(p);
          return r && r.first instanceof Date && r.first.getFullYear() === year;
        });
        for (const p of inYear.length ? inYear : rack) {
          if (+p.dtm > 0) days.add(Math.round(+p.dtm));
        }
      }
      if (!days.size) return 'set on tray plan';
      const sorted = [...days].sort((a, b) => a - b);
      return sorted.length === 1 ? `${sorted[0]} d · tray plan` : `${sorted[0]}–${sorted[sorted.length - 1]} d · tray plan`;
    };
    const body = clear($('asBody')), crops = cropList(eng);
    const useCell = (n, pinned) => h('td.as-use', n ? String(n) : '', pinned ? h('span', { title: `${pinned} of them carry their own days to harvest and do not follow this row. “See what differs…” above lets them follow it.` }, ` · ${pinned} own`) : null);
    // The condition a crop is mostly grown in: the one its "from seed" figure is worked out for.
    const mainEnv = (m, row, or) => { const best = m ? [...m.entries()].sort((a, b) => b[1] - a[1])[0][0] : null; return best && row[best].source !== 'none' ? best : or || envs(eng).find(e => row[e].source !== 'none') || 'field'; };
    let shown = 0, mineCount = 0;
    const offers = guidance(eng, plan);
    for (const c of crops) {
      const varieties = c.micro ? [] : eng.varietiesOf(c.id), mine = root.LRFPanels.isMine(c, used, varieties, list);
      if (mine) mineCount++;
      if (c.micro) {
        if (ui.scope === 'mine' && !mine && !q) continue;
        if (q && !String(c.name).toLowerCase().includes(q)) continue;
        shown++;
        body.append(h('tr.as-crop', { dataset: { crop: c.id } },
          h('td', h('div.as-name', h('span.as-more'),
            root.LRFThumbs.el({ cropId: c.id, color: eng.cropColor(c), label: c.name, size: 24, cls: 'key' }),
            h('span.as-nc', h('b', c.name),
              h('small', { title: 'Days to ready are set on the tray plan, under Nursery › Live trays.' }, trayDaysText(c.id))))),
          startCell(eng, c),
          h('td.as-cell.none', { title: 'Set on the tray plan, under Nursery.' }, '—'),
          h('td.as-cell.none', { title: 'Set on the tray plan, under Nursery.' }, '—'),
          h('td.as-seed'),
          useCell(used.get(c.id) || 0, pins.get(c.id) || 0)));
        continue;
      }
      const rowsV = !eng.startFixed(c) ? varieties.map(v => ({ v, t: Object.fromEntries(envs(eng).map(env => [env, eng.timingFor(c.id, v.id, env)])) })) : null;
      const guessed = !!rowsV && rowsV.some(x => envs(eng).some(env => x.t[env].startBy === 'guess'));
      const hint = hintFor(eng, c, guessed);
      if (ui.scope === 'mine' && !mine && !q) continue;
      const nameHit = !q || String(c.name).toLowerCase().includes(q), hits = q ? varieties.filter(v => String(v.name).toLowerCase().includes(q)) : varieties;
      if (!nameHit && !hits.length) continue;
      shown++;
      const open = ui.open.has(c.id) || (q && !nameHit), row = Object.fromEntries(eng.ENVS.map(env => [env, eng.timingFor(c.id, null, env)])), main = mainEnv(where.get(c.id), row);
      body.append(h('tr.as-crop' + (open ? '.open' : ''), { dataset: { crop: c.id } },
        h('td', h('div.as-name',
          varieties.length ? h('button.as-more', { type: 'button', 'aria-expanded': String(!!open), 'aria-label': `${open ? 'Hide' : 'Show'} ${varieties.length} varieties of ${c.name}`, title: `${varieties.length} variet${varieties.length === 1 ? 'y' : 'ies'}`, onclick: () => { ui.open.has(c.id) ? ui.open.delete(c.id) : ui.open.add(c.id); render(); } }, open ? '▾' : '▸') : h('span.as-more'),
          root.LRFThumbs.el({ cropId: c.id, color: eng.cropColor(c), label: c.name, size: 24, cls: 'key' }),
          // the name is never cut short: where the offer does not fit beside it, the offer goes on a line of its own
          h('span.as-nc', h('b', c.name),
            hint ? h('button.as-hint', { type: 'button', dataset: { hint: c.id }, title: `${hint.says}. Press to use it; what moves is shown first.`, onclick: () => App.setStart(c.id, hintChange(eng, c, hint), `${c.name}: days counted from ${hintWord(hint)}`) }, `Johnny’s: ${hintWord(hint)}`) : null))),
        startCell(eng, c),
        daysCells(eng, 'crops', c.id, row, c.name, where.get(c.id), main),
        seedCell(row[main], main),
        useCell(used.get(c.id) || 0, pins.get(c.id) || 0)));
      if (!open) continue;
      for (const v of (nameHit ? varieties : hits)) {
        const t = rowsV ? rowsV.find(x => x.v === v).t : Object.fromEntries(envs(eng).map(env => [env, eng.timingFor(c.id, v.id, env)]));
        const guess = envs(eng).map(env => t[env]).find(x => x.startBy === 'guess');
        const vMain = mainEnv(whereV.get(v.id), t, main);
        body.append(h('tr.as-var', { dataset: { variety: v.id } },
          h('td', h('div.as-name', root.LRFThumbs.el({ varietyId: v.id, color: eng.cropColor(c), label: v.name, size: 22 }), h('span.as-nc', h('span.as-vname', v.name),
            v.catalogDtm ? h('small', `prints ${v.catalogDtm} d`) : null,
            guess ? h('small.as-guess', { title: 'The supplier does not say what these days count from: this reads its page’s wording, a guess. Set the crop’s row or this variety.' }, `read as from ${FROM[guess.start]}: a guess`) : null,
            !guess && v.catalogMaturityBasis === 'seed' && eng.startRule(c.id).from === 'direct' ? h('small.as-guess', { title: 'Its days count from seeding in trays, so the nursery time comes off. If its supplier meant seed sown in place, set it to Direct seeding.' }, 'seeding in trays, not the crop’s direct seeding') : null))),
          varietyStartCell(eng, c, v),
          daysCells(eng, 'varieties', v.id, t, v.name, whereV.get(v.id), vMain),
          seedCell(t[vMain], vMain),
          useCell(usedV.get(v.id) || 0, pinsV.get(v.id) || 0)));
      }
    }
    if (!shown) body.append(h('tr', h('td.empty', { colSpan: 6 }, q ? `No crop or variety matches “${ui.query}”.` : 'No crops yet.')));
    for (const [scope, count] of [['mine', mineCount], ['all', crops.length]]) { const el = document.querySelector(`[data-as-scope="${scope}"] small`); if (el) el.textContent = count; }
    // Every published starting point that differs from how the plan counts now, in one press.
    const all = $('asHints');
    if (all) {
      all.hidden = !offers.length;
      clear(all);
      if (offers.length) all.append(h('h2', h('b', `${plural(offers.length, 'crop')} of yours ${offers.length === 1 ? 'has' : 'have'} published guidance on where days are counted from that the plan does not use yet`)),
        h('p', 'Each crop’s row offers its own. “Use them all…” counts each the way Johnny’s says, and shows what moves first.'),
        h('small', offers.map(o => o.c.name).join(', ')),
        h('div.sheet-foot', h('button.btn', { type: 'button', id: 'asGuideCancel', onclick: closeGuide }, 'Cancel'),
          h('button.btn.primary', { type: 'button', id: 'asHintsAll', title: 'Count each of these crops the way Johnny’s says. What moves is shown before anything changes.', onclick: () => { closeGuide(); App.setStarts(offers.map(o => hintChange(eng, o.c, o.hint)), `${plural(offers.length, 'crop')}: days counted from where Johnny’s says`, { ask: true }); } }, 'Use them all…')));
      else closeGuide();
    }
    refocus();
  }
  /** Redraw after the browser has moved the focus on, so tabbing from cell to cell keeps its place. */
  function schedule() { cancelAnimationFrame(ui.frame); ui.frame = requestAnimationFrame(render); }

  function init() {
    // "?" says the page's lead, then the glossary's words for the half on show (his notes of Nov 16, section 3), then the controls
    const WORDS = {
      start: [['Germination', 'The share of seeds that come up. Cells and seed are counted for it.'], ['Spare', 'Seedlings raised over the plants the bed takes.'], ['Seeds a cell', 'Seeds sown in one cell of a plug tray.'],
        ['Days from sowing to planting', 'How long a crop is in the nursery before it goes in the bed.'], ['Days in rockwool', 'How long a tower crop is in its rockwool sheet before it goes in a tower.'], ['Pots a carrier', 'How many pots one carrying tray holds: 10 or 15.']],
      days: [['Transplanting', 'Days count from the day the crop goes in the bed.'], ['Seeding in trays', 'Days count from sowing in the nursery, so the nursery time comes off.'],
        ['Direct seeding', 'A figure for seed sown in place. As a transplant the crop is in the bed about two weeks less.'], ['Seed to harvest', 'Days in the nursery plus days in the bed, where the crop mostly grows.']],
      harvest: [['Weekly overplanting', 'Extra planned for new Weekly amount successions. Blank uses 0%. A draft keeps the percentage it started with. Nursery spare plants are counted separately.'], ['Marketable yield', 'What is packed and fit to sell: from a plant, from a tray, or, for a crop sown in rows, from a whole bed whose length and rows the box says.'], ['Row-foot', 'One foot of one row. A sown crop’s yield typed for a bed is kept a row-foot, so a bed gives it by its rows and its length. A figure that does not say its rows is a bed-foot: every bed gives it by its length alone.'], ['Gradually', 'The yield is a week’s picking, every week of the harvest window.'],
        ['Clear', 'The yield is a total, all of it on the day it is ready.'], ['On demand', 'The yield is a total, spread evenly over the harvest window.'], ['Harvest window', 'The days a planting is picked: to the season’s end, or a set number.'],
        ['Days before', 'How many days before the crop’s days to harvest something else it sells is first picked, as baby carrots are before the big ones. Empty: picked with the crop. No date moves.'],
        ['A young stand', 'A cane stand gives a share of a mature stand’s yield the year it is planted and the year after, all of it from the third. The grey figures are published ones and count only once a stand’s year is typed on its planting; yours replace them. An empty year is a mature stand.']]
    };
    // the controls it names are the page's own tools; the crop list's rows carry titles too, and are not controls of the page
    $('asTitle').after(UI.help(() => $('asLead').textContent, () => document.querySelector('#assumeView .as-tools'), () => (WORDS[ui.mode] || []).filter(([term]) => term !== 'Days in rockwool' || App.shows().towers), { hook: 'assume-help', card: { hook: 'assume-help-card' }, label: 'What this page is for' }));
    sheets();
    $('asSearch').addEventListener('input', e => { ui.query = e.target.value; render(); });
    for (const button of document.querySelectorAll('[data-as-scope]')) {
      button.addEventListener('click', () => { ui.scope = button.dataset.asScope; for (const b of document.querySelectorAll('[data-as-scope]')) b.setAttribute('aria-pressed', String(b === button)); render(); });
    }
    for (const button of document.querySelectorAll('[data-as-mode]')) button.addEventListener('click', () => { ui.mode = button.dataset.asMode; render(); });
    const kept = wayKept();
    if (kept === 'list' || kept === 'card') ui.way = kept;
    // "All on one page" opens at the crop the card was on
    for (const button of document.querySelectorAll('[data-ah-way]')) button.addEventListener('click', () => { const was = ui.way; ui.way = button.dataset.ahWay; wayKept(ui.way); render(); if (ui.way === 'list' && was === 'card') showRow(root.LRFYieldCard.current()); });
    $('ahWeeklyOverplantingPct').addEventListener('change', async e => {
      const input = e.currentTarget;
      if (!input.validity.badInput) {
        input.disabled = true;
        await App.setWeeklyOverplanting(input.value === '' ? null : input.valueAsNumber);
        input.disabled = false;
      }
      input.value = App.weeklyOverplanting() ?? '';
    });
    $('ahHouseOn').addEventListener('change', async e => { if (!await App.setHouseFarm(e.target.checked)) schedule(); });
    App.on('plan', () => { if (audit) audit.close(); if (App.state.view === 'assume') schedule(); else ui.dirty = true; });
    App.on('view', () => { if (App.state.view !== 'assume') { root.LRFYieldCard.reset(); root.LRFStartCard.reset(); } else if (ui.dirty) render(); });
  }

  /**
   * Show one half of the list. For the second half, `way` is 'card' (one crop at a time) or 'list' (all on one page), and `crop`
   * opens the card on that crop. A script that names no way is given the list, which is what such scripts were written for;
   * the button on the page opens whichever way was last chosen in this browser, the card to begin with. With 'list', `crop`
   * opens the list at that crop's row (`options.varieties`: with its varieties shown).
   */
  function setMode(mode, way, crop, options = {}) {
    ui.mode = mode === 'harvest' ? 'harvest' : mode === 'start' ? 'start' : 'days';
    const listed = ui.mode === 'start' || (ui.mode === 'harvest' && way === 'list');
    if (listed && crop) {
      // a crop's card, or its row on the list: "My crops" would hide a crop that is not the grower's (Find, review of #128)
      const eng = App.state.engine, c = eng.crop(crop), sh = App.shows(eng), used = new Map();
      for (const p of App.state.plan.plantings) {
        if (sh.planting(p)) used.set(p.cropId, (used.get(p.cropId) || 0) + 1);
      }
      if (c && ui.scope === 'mine' && !root.LRFPanels.isMine(c, used, c.micro ? [] : eng.varietiesOf(c.id), App.state.plan.settings.cropTypeList || {})) {
        ui.scope = 'all';
        for (const b of document.querySelectorAll('[data-as-scope]')) b.setAttribute('aria-pressed', String(b.dataset.asScope === 'all'));
        UI.toast(`All crops shown: ${c.name} is not in the plan.`);   // the one answer, where it happened (rule 3)
      }
    }
    if (ui.mode === 'start' && crop) {
      // a crop's card: whatever was typed in the search box would hide it
      if (ui.query) { ui.query = ''; $('asSearch').value = ''; }
      root.LRFStartCard.open(crop);
    }
    if (ui.mode === 'harvest') ui.way = way === 'card' ? 'card' : 'list';
    if (ui.mode === 'harvest' && ui.way === 'card' && crop) root.LRFYieldCard.open(crop);
    if (ui.mode === 'harvest' && ui.way === 'list' && crop) {
      // the list at one crop's row: whatever was typed in the search box would hide it, so that is cleared
      if (ui.query) { ui.query = ''; $('asSearch').value = ''; }
      if (options.varieties) ui.open.add(crop);
    }
    render();
    if (ui.mode === 'harvest' && ui.way === 'list' && crop) showRow(crop);
  }
  /** Bring one crop's row of the list into view, and mark it until the list is next drawn. */
  function showRow(cropId) {
    const row = cropId && document.querySelector(`#ahBody tr.as-crop[data-crop="${CSS.escape(cropId)}"]`);
    if (!row) return false;
    row.classList.add('as-at');
    row.scrollIntoView({ block: 'center' });
    return true;
  }

  root.LRFAssume = { init, LABEL, crops: cropList, loose, unchecked, openDiffer, openGuide, openAudit, audit: () => audit, auditView: change => Object.assign(auView, change || {}), tidy, setMode, mode: () => ui.mode, way: () => ui.way, fig };
})(window);
