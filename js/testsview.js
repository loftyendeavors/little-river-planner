/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden's tests (#1500), a page of Water: each number of a test on its tube against the lab's own range, what to feed where one is low, and
 * the tests of the year beside them. Tests are typed and mended here too, and so is a crop's EC range.
 * js/gardenwaterview.js opens the page and draws its head; js/gardentests.js works it out. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, LT = root.LRFLabTests, T = root.LRFGardenTests, K = root.LRFWalkLog, E = root.LRFEquipment;
  const { h, s, num } = UI, eng = () => App.state.engine;

  /**
   * The page as it opens. test: the one to show, or the newest. add: 'lab' or 'own' to type a new one, with its planting and way where an EC check is
   * asked for. range: { key, cropId } to change a crop's EC range.
   */
  const fresh = ({ test = '', add = '', planting = '', method = '', range = null } = {}) => ({ test, name: '', face: add ? 'edit' : range ? 'range' : '', start: add ? { add, planting, method } : null, draft: null, range, older: false, wrong: '' });

  // ── words ──
  const FED = { n: 'nitrogen', p: 'phosphate', k: 'potash' };
  const SAYS = { low: ['Low', 'hot'], 'in-range': ['Good', 'good'], high: ['High', 'amber'] };
  const big = text => text[0].toUpperCase() + text.slice(1);
  const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const inLine = name => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
  const dayWords = (iso, how = { month: 'long', day: 'numeric' }) => root.LRFEngine.s2d(iso).toLocaleDateString('en-US', how);
  /** A number as the lab printed it, with its thousands told apart. */
  const printed = (value, digits = 2) => (/^\d{4,}(\.\d+)?$/.test(String(value)) ? num(Number(value), digits) : String(value));
  const cropName = id => (id && eng().crop(id)?.name) || '';
  const pounds = lb => `${num(lb, lb < 1 ? 2 : lb < 10 ? 1 : 0)} lb`;
  const NEEDS = { soil: ['pH', 'Phosphorus', 'Potassium', 'Calcium', 'Magnesium', 'Organic matter'], 'soil-extract': ['pH', 'Soluble salts', 'Nitrate-N', 'Phosphorus', 'Potassium', 'Calcium', 'Magnesium'], tissue: ['Nitrogen', 'Phosphorus', 'Potassium', 'Calcium', 'Magnesium', 'Boron'], sap: ['Nitrate-N', 'Potassium'], water: ['pH', 'Alkalinity', 'Soluble salts', 'Iron', 'Sodium', 'Chloride'] };
  const UNITS = ['ppm', '%', 'mS/cm', 'mmhos/cm', 'dS/m', 'meq/L', 'mg/L', 'lb/acre'], METHODS = ['SME', '1:2', 'Modified Morgan', 'Mehlich 3', 'Bray P1', 'Olsen', 'New leaf', 'Old leaf', 'Petiole'];
  const blank = (analyte = '', was = {}) => ({ analyte, value: '', unit: was.unit || '', method: was.method || '', low: '', high: '', word: '' });

  function page(v, t) {
    const { key, choice, dial, slot, typed, count } = t, f = v.tests, plan = App.state.plan, year = v.day.slice(0, 4), tests = T.list(plan, v.book, v.id);
    const dated = tests.filter(x => LT.validDate(x.day)), ofYear = tests.filter(x => x.day.startsWith(year)), older = tests.filter(x => !ofYear.includes(x));
    const recent = dated.find(x => x.from === 'lab' && LT.addMonths(x.day, LT.RENEWAL_MONTHS) >= v.day), entry = tests.find(x => x.id === f.test) || recent || tests[0] || null;
    const set = change => {
      Object.assign(f, { wrong: '' }, change);
      v.ctx.redraw();
      if (v.phone && ('face' in change || 'test' in change || 'name' in change)) document.getElementById('waterView').scrollTop = 0;   // what a press opens stands at the top
    };
    const put = change => {
      Object.assign(f, { wrong: '' }, change);
      typed();
    };
    const attempt = act => () => {
      try {
        act();
      } catch (error) {
        put({ wrong: error.message });
      }
    };
    const wrong = () => slot(h('div.np-w-wrong', { role: 'alert' }), () => (f.wrong ? h('p', f.wrong) : null));
    const back = (name, note) => h('header.np-w-back', key('', () => set(closed), { hook: 'ts-back', icon: 'left', label: 'Back' }), h('p', h('b', name), note ? h('small', note) : null));
    const field = (name, value, change, { hook, words, type = 'text', ...more }) => h('label.np-w-field', h('span', name, words ? h('small', words) : null), h('input.np-input', { type, inputmode: type === 'number' ? 'decimal' : null, min: type === 'number' ? 0 : null, step: type === 'number' ? 'any' : null, value: value ?? '', disabled: v.shut, ...more, dataset: { hook }, oninput: e => change(e.target.value) }));
    const pick = (name, options, chosen, change, hook, words) => h('label.np-w-field', h('span', name, words ? h('small', words) : null), h('select.np-input', { disabled: v.shut, dataset: { hook }, onchange: e => change(e.target.value) }, options.map(([value, says]) => h('option', { value, selected: value === chosen }, says))));

    // ── a test ──
    const idOf = r => [r.name, r.unit, r.method].join('|');   // a report can give one nutrient by two methods
    const readings = entry ? T.inOrder(entry.readings) : [], reading = readings.find(r => idOf(r) === f.name) || (entry && T.leadOf(readings)) || null;
    const low = readings.filter(r => r.word === 'low'), high = readings.filter(r => r.word === 'high'), judged = readings.some(r => r.word);
    const names = list => (list.length > 3 ? `${count(list.length, 'number')} are` : `${big(listed(list.map((r, i) => (i ? inLine(r.name) : r.name))))} ${list.length === 1 ? 'is' : 'are'}`);
    const value = r => [printed(r.value), r.unit].filter(Boolean).join(' ');
    function title() {
      if (f.name && reading) return reading.word ? `${reading.name} is ${{ low: 'low', 'in-range': 'good', high: 'high' }[reading.word]}` : `${reading.name}${reading.value === '' ? '' : ` ${value(reading)}`}`;
      return low.length ? `${names(low)} low` : high.length ? `${names(high)} high` : judged ? 'All good' : readings.length === 1 ? `${readings[0].name} ${value(readings[0])}` : entry.name;
    }
    const dayOf = x => (LT.validDate(x.day) ? dayWords(x.day, x.day.startsWith(year) ? undefined : { month: 'long', day: 'numeric', year: 'numeric' }) : 'No day');
    function wasWords() {
      const was = reading && T.before(tests, entry, reading);
      if (!was) return '';
      const near = LT.addMonths(was.day, 11) >= entry.day, same = was.day.slice(0, 7) === entry.day.slice(0, 7);
      return ` ${f.name || (low.length || high.length) === 1 || readings.length === 1 ? 'It' : reading.name} was ${printed(was.value)} ${same ? `on ${dayWords(was.day)}` : `in ${dayWords(was.day, near ? { month: 'long' } : { month: 'long', year: 'numeric' })}`}.`;
    }
    const feedOf = r => (r && v.fed && T.stands(tests, entry, r, v.day) ? T.feeding(plan, v.book, entry, r, v.fed) : null), feed = feedOf(reading);
    const feedWords = x => `Feed ${pounds(x.lb)} of ${inLine(x.product.name)}`;
    const plannedFor = r => K.tasks(v.book).filter(x => x.id.startsWith(`test|${entry.id}|${r.nutrient}|`));
    /** The feeding ticked on Today that nobody has written down yet: until then the same pounds would be asked for twice. */
    const unwritten = (r, own = plannedFor(r)) => (own.some(x => !x.done) ? null : own.find(x => !T.written(v.book, v.id, entry, r.nutrient, v.book.tasks[x.id].body.at)) || null);
    /** What the number asks for, and the press that puts it on Today. */
    function advice() {
      if (!feed) return null;
      const food = FED[reading.nutrient], box = (words, note, press) => h('div.np-w-advice', { dataset: { hook: 'ts-advice' } }, h('p', h('b', words), note ? h('small', note) : null), press);
      if (feed.why === 'gone') return box('Its beds are no longer on the Map', 'So there is nowhere to feed.');
      if (feed.why === 'goal') return box(`No ${food} goal this year`, 'With one, this says how much to feed.', key('Set the goal', () => t.goals(v), { hook: 'ts-goal', look: 'white', shut: v.shut }));
      if (feed.why === 'unknown') return box(`Can’t say how much to feed`, `Part of the ${food} that is on isn’t known.`);
      if (feed.why === 'met') return box(`The year’s ${food} goal is met`, `${num(feed.on, 0)} of ${num(v.fed.goal[reading.nutrient])} lb an acre is on.`);
      const togo = `${num(feed.togo, feed.togo < 10 ? 1 : 0)} lb an acre to go`;
      if (feed.why === 'area') return box(togo, 'The size of its beds isn’t known.');
      if (feed.why === 'product') return box(togo, `Nothing on the shelf has ${food} in it.`, key('Open the shelf', () => t.shelf(v), { hook: 'ts-shelf', look: 'white' }));
      const on = T.bedWords(plan, feed.beds), have = feed.have === null ? 'The shelf isn’t counted.' : feed.have < feed.lb ? `You have only ${pounds(feed.have)}.` : `You have ${pounds(feed.have)}.`;
      const base = `test|${entry.id}|${reading.nutrient}|`, own = plannedFor(reading), there = own.find(x => !x.done), did = unwritten(reading, own), id = there ? there.id : `${base}${own.length + 1}`, text = `${feedWords(feed)} to ${v.name}${on ? `, ${on}` : ''}`;
      if (did) return box('Fed, but not written down', `Ticked on Today, ${dayWords(did.done)}. Write down what went on, so that it counts.`, key('Write it down', () => t.shelf(v), { hook: 'ts-shelf', look: 'white' }));
      return box(feedWords(feed), `Covers the ${togo}${on ? ` in ${on}` : ''}. ${have}`, there?.text === text ? h('strong', P.icon('tick'), 'On Today')
        : key(there ? 'Change it on Today' : 'Plan it', () => v.ctx.save(K.task(v.book, { id, text, gardenId: v.id, date: v.day, at: new Date().toISOString() }), `On Today: ${text}`), { hook: 'ts-plan', look: 'go', shut: v.shut }));
    }
    const lead = () => h('header.np-w-tests-lead', h('div', { dataset: { hook: 'ts-lead' } }, h('h2', root.LRFUI.units(title())), h('p', `${entry.name}, ${dayOf(entry)}.${v.phone && low.length + high.length !== 1 && !f.name ? '' : wasWords()}`)), advice());
    /** One number on its tube. The good range stands at the same height on every one. */
    function read(r) {
      const [says, tone] = SAYS[r.word] || ['', ''], off = r.off ? `${printed(Number(r.off.toFixed(3)))}${v.phone || !r.unit ? '' : ` ${r.unit}`} ${r.word === 'low' ? 'under' : 'over'}` : '', own = feedOf(r);
      return h('button.np-w-read', { type: 'button', 'data-tone': tone || null, 'aria-pressed': String(f.name === idOf(r)), dataset: { hook: 'ts-read', name: r.name }, onclick: () => set({ name: f.name === idOf(r) ? '' : idOf(r), test: entry.id }) },
        h('b', r.name), h('strong', r.value === '' ? '–' : printed(r.value), r.unit ? h('small', r.unit) : null),
        r.range ? h('span.np-w-tube', { 'aria-hidden': 'true' }, h('i', r.height === null ? null : h('s', { style: { '--np-fill': r.height } })), h('u'), h('small', printed(r.range[1])), v.phone || !off ? null : h('em', 'Good'), h('small', printed(r.range[0]))) : readings.some(x => x.range) ? h('span.np-w-tube', { 'data-none': 'true', 'aria-hidden': 'true' }) : null,
        h('p', says ? h('b', says) : null, off || (says && !r.range ? 'the lab’s word' : !says ? 'No range' : '')), !v.phone && own?.product && !unwritten(r) ? h('small', feedWords(own)) : null);
    }
    /** What else is known of the test, with the way to mend it. */
    function about() {
      const { test, check, planting, target } = entry, crop = planting ? App.cropLabel(planting) : check ? cropName(check.cropId) : '', due = test && LT.dueOn(test), probe = test && E.pairLabWithProbe(v.book, test);
      const facts = [test?.lab, test?.reportId ? `report ${test.reportId}` : '', crop, test?.sampleName && entry.from === 'own' ? test.sampleName : ''].filter(Boolean).join(', ');
      const lines = [facts, due ? `The house’s baseline, ${LT.isOverdue(test, v.day) ? 'was due' : 'due'} again ${dayWords(due, { month: 'long', day: 'numeric', year: 'numeric' })}` : check?.baseline ? 'Taken before the season' : '', test?.note || check?.note || '', probe ? `The probe read ${num(probe.ec, 2)} mS/cm then` : ''].filter(Boolean);
      const missing = test && entry.from === 'lab' && !judged ? 'The report’s low and high aren’t typed in, so nothing is marked low or high.' : check && !target && planting ? `${crop} has no EC range yet.` : check && target && check.method !== target.judgedBy ? `${crop || target.label} is judged by ${{ lab: 'a lab’s EC', drain: 'its drained water', pour: 'a pour-through' }[target.judgedBy]}, so this isn’t marked.` : '';
      const split = test?.disagrees?.length ? `Two records disagree on ${listed(test.disagrees.map(d => `${inLine(d.analyte)}, ${[d.here, d.unit].filter(Boolean).join(' ')} or ${[d.there, d.unit].filter(Boolean).join(' ')}`))}. Save the one that is right.` : '';
      return h('footer.np-w-tests-about', { dataset: { hook: 'ts-about' } }, h('p', split ? h('b.np-w-wrong', split) : null, missing ? h('span', missing) : null, lines.length ? h('small', lines.map(x => `${big(x)}.`.replace(/\.\.$/, '.')).join(' ')) : null),
        check && planting ? key(target ? 'Change its range' : 'Set its range', () => set({ face: 'range', draft: null, range: { key: W.cropTargetKey(v.book, planting, plan), cropId: planting.cropId, set: !target } }), { hook: 'ts-range', look: 'quiet', shut: v.shut }) : null,
        key('Edit this test', () => set({ face: 'edit', draft: null, start: { id: entry.id } }), { hook: 'ts-edit', look: 'quiet', shut: v.shut }));
    }

    // ── the season's feed, and the year's tests ──
    function seasonCard() {
      const nutrient = [reading, ...readings].map(r => r?.nutrient).find(k => k && v.fed?.goal?.[k] > 0), goal = v.fed?.goal?.[nutrient], on = v.fed?.soFar[nutrient];
      if (!nutrient) return null;
      const share = on === null ? null : on / goal, round = 2 * Math.PI * 47, food = FED[nutrient], end = 2 * Math.PI * Math.min(share || 0, 0.999) - Math.PI / 2, togo = on === null ? 0 : goal - on;
      const drawn = h('span.np-w-put', { role: 'img', 'aria-label': share === null ? `How much ${food} is on isn’t known` : `${num(share * 100, 0)}% of the year’s ${food} goal` }, s('svg', { viewBox: '0 0 108 108', 'aria-hidden': 'true' }, s('defs', s('linearGradient', { id: 'np-w-put', x1: 1, y1: 0.4, x2: 0, y2: 0.8 }, s('stop', { offset: 0, 'stop-color': '#7fc096' }), s('stop', { offset: 1, 'stop-color': '#1f6b41' }))),
        s('circle', { cx: 54, cy: 54, r: 47 }), share ? [s('circle', { cx: 54, cy: 54, r: 47, stroke: 'url(#np-w-put)', 'data-part': 'on', 'stroke-dasharray': `${Math.min(1, share) * round} ${round}`, transform: 'rotate(-90 54 54)' }), share < 1 ? s('circle', { cx: 54 + 47 * Math.cos(end), cy: 54 + 47 * Math.sin(end), r: 3.4, 'data-part': 'end' }) : null] : null), share === null || v.phone ? null : h('b', num(share * 100, 0), h('small', '%')));
      if (v.phone) return h('section.np-card.np-w-season', { 'aria-label': 'The year’s feed goal' }, drawn, h('p', h('b', share === null ? `${big(food)}: not known` : `${big(food)}: ${num(share * 100, 0)}% of the year’s goal`), h('small', `${on === null ? 'Part of it' : num(on, on && on < 1 ? 1 : 0)} of ${num(goal)} lb an acre`)));
      return h('div.np-w-season', { dataset: { hook: 'ts-season' } }, drawn, h('p', h('b', `${big(food)} put on this season`), h('strong', on === null ? 'Not known' : pounds(on)), h('small', `of ${num(goal)} an acre`), togo > 0 ? h('em', `${pounds(togo)} to go`) : share === null ? null : h('small', 'The goal is met')));
    }
    function says(x) {
      const lows = x.readings.filter(r => r.word === 'low'), bad = lows.length ? lows : x.readings.filter(r => r.word === 'high'), one = x.readings.length === 1 && x.readings[0];
      if (one && x.from !== 'lab') return [`${value(one)}${one.word ? `, ${SAYS[one.word][0].toLowerCase()}` : ''}`, one.word && one.word !== 'in-range' ? SAYS[one.word][1] : ''];
      if (bad.length) return [bad.length > 2 ? `${bad.length} ${bad[0].word}` : `${listed(bad.map((r, i) => (i ? inLine(r.name) : r.name)))} ${bad[0].word}`, SAYS[bad[0].word][1]];
      return [x.readings.some(r => r.word) ? 'All good' : count(x.readings.length, 'number'), ''];
    }
    const row = x => {
      const [words, tone] = says(x);
      return h('button', { type: 'button', 'aria-pressed': String(x === entry), dataset: { hook: 'ts-test', test: x.id }, onclick: () => set({ test: x.id, name: '', face: '' }) }, h('p', h('b', x.name), h('small', dayOf(x))), h('span', { 'data-tone': tone || null }, words));
    };
    function yearList() {
      const open = f.older || !ofYear.length || older.includes(entry);
      return [h('h3', 'Tests this year'), h('div.np-w-tests', ofYear.length ? ofYear.map(row) : h('p.np-w-said', 'None yet.'), older.length ? [open ? h('h3', 'Before this year') : null, open ? older.map(row) : key(`Earlier tests, ${older.length}`, () => set({ older: true }), { hook: 'ts-older', look: 'quiet' })] : null)];
    }
    const addKey = () => key('Add a test', () => set({ face: 'edit', draft: null, start: { add: 'lab' } }), { hook: 'ts-add', look: 'go', big: true, shut: v.shut });

    // ── typing one in ──
    /** A record as it stood when its page was opened: a sync can bring another device's change while the page is open. */
    const stood = record => JSON.stringify(record ?? null);
    const plantingsOf = bedId => eng().plantingsIn(bedId).filter(p => !p.failed && p.workflow?.outcome !== 'failed');
    /** What stands in a bed on a day, else the last planted before it, else the next to come. */
    function standing(bedId, day) {
      const from = p => String(p.date || ''), all = plantingsOf(bedId).sort((a, b) => from(b).localeCompare(from(a)));
      return all.find(p => from(p) && from(p) <= day) || all.at(-1) || null;
    }
    /** The names, units and methods the last test of a kind had, so that the next report of that lab is only its numbers. Its ranges are not carried over: they are the new report's to say. */
    const rowsFor = kind => {
      const last = tests.find(x => x.from === 'lab' && x.test.kind === kind);
      return last ? last.test.readings.map(r => blank(r.analyte, r)) : NEEDS[kind].map(name => blank(name));
    };
    function startEdit() {
      const { id, add, planting: plantingId, method } = f.start || {}, old = tests.find(x => x.id === id);
      const base = { id: '', way: add || 'lab', what: 'pH', how: 'soil', value: '', planting: '', crop: '', was: '', kind: v.id ? 'soil' : 'water', date: v.day, garden: v.id, beds: [], readings: [], lab: '', reportId: '', sampleName: '', baseline: false, note: '', paste: '', pasting: false, more: false };
      if (old?.check) return { ...base, id: old.id, was: stood(old.check), crop: old.planting ? '' : old.check.cropId || '', way: 'own', what: 'EC', how: old.check.method, value: String(old.check.ec), planting: old.check.plantingId || '', date: old.day, beds: old.beds, baseline: !!old.check.baseline, note: old.check.note || '' };
      if (old) {
        const { test } = old, one = old.from === 'own' && test.readings.length === 1 && /^(ph|ec)$/i.test(test.readings[0].analyte.trim());
        return { ...base, id: old.id, was: stood(test), way: one ? 'own' : 'lab', what: one && /^ec$/i.test(test.readings[0].analyte.trim()) ? 'EC' : 'pH', value: one ? test.readings[0].value : '', kind: test.kind, date: test.date, beds: test.bedIds.slice(), lab: test.lab || '', reportId: test.reportId || '', sampleName: test.sampleName || '', baseline: !!test.baseline, note: test.note || '',
          readings: test.readings.map(r => ({ analyte: r.analyte, value: r.value, unit: r.unit || '', method: r.method || '', low: r.range ? String(r.range[0]) : '', high: r.range ? String(r.range[1]) : '', word: r.word || '' })) };
      }
      const planting = plan.plantings.find(p => p.id === plantingId);
      return { ...base, ...(planting ? { what: 'EC', how: method || 'drain', planting: planting.id, beds: [planting.bedId] } : {}), readings: rowsFor(base.kind) };
    }
    function editFace() {
      const d = f.draft ||= startEdit(), own = d.way === 'own', check = own && d.what === 'EC' && d.how !== 'soil', old = tests.find(x => x.id === d.id), mine = change => {
        Object.assign(d, change);
        set({});
      }, keep = change => {
        Object.assign(d, change);
        put({});
      };
      const gardens = v.ctx.gardens(), beds = plan.beds.filter(b => b.gardenId === d.garden && (b.active !== false || d.beds.includes(b.id)));
      const press = b => {
        const on = d.beds.includes(b.id), next = check ? (on ? [] : [b.id]) : on ? d.beds.filter(id => id !== b.id) : [...d.beds, b.id];
        mine({ beds: next, crop: '', planting: check && next.length ? standing(b.id, d.date)?.id || '' : '' });
      };
      const bedTiles = () => (beds.length ? [h('div.np-w-row', h('p', h('b', 'Beds'), h('small', d.beds.length ? big(T.bedWords(plan, d.beds)) : check ? 'Press the bed it drained from' : 'The whole garden')), d.beds.length && !check ? key('Whole garden', () => mine({ beds: [] }), { hook: 'ts-whole', look: 'quiet' }) : null),
        h('div.np-w-bed-tiles', beds.map(b => h('button', { type: 'button', 'aria-pressed': String(d.beds.includes(b.id)), 'aria-label': `Bed ${b.bed ?? b.id}`, dataset: { hook: 'ts-bed', bed: b.id }, onclick: () => press(b) }, h('b', String(b.bed ?? '?')))))] : null);
      function whichCrop() {
        const all = check && d.beds[0] ? plantingsOf(d.beds[0]) : [];
        // a check keeps the crop it was read for, once that planting is out of the plan
        const kept = old?.check && !old.planting && old.check.cropId, asKept = kept && (d.crop || (d.planting && d.planting === old.check.plantingId)), adrift = d.planting && !asKept && !all.some(p => p.id === d.planting);
        return all.length || kept || adrift ? pick('Crop', [...(kept ? [['kept', `${cropName(old.check.cropId)}${old.check.plantingId ? ', no longer in the plan' : ''}`]] : []), ...(adrift ? [[d.planting, 'No longer in the plan']] : []), ...all.map(p => [p.id, `${App.cropLabel(p)}${p.date ? `, ${dayWords(p.date, { month: 'short', day: 'numeric' })}` : ''}`]), ['', 'No crop']], asKept ? 'kept' : d.planting, id => keep(id === 'kept' ? { planting: old.check.plantingId || '', crop: old.check.cropId } : { planting: id, crop: '' }), 'ts-planting') : null;
      }
      const day = () => field('Day', d.date, date => keep({ date }), { hook: 'ts-day', type: 'date', max: v.day });
      const ownNumber = () => [choice('What was read', [['pH', 'pH'], ['EC', 'EC']], d.what, what => mine({ what, value: '', planting: '', crop: '', beds: what === 'EC' ? d.beds.slice(0, 1) : d.beds, how: what === 'EC' ? (v.id ? 'drain' : 'soil') : 'soil' }), 'ts-what'), dial(d.what, d.value, 0.1, value => Object.assign(d, { value: value === '' ? '' : Math.round(value * 100) / 100 }), { unit: d.what === 'EC' ? 'mS/cm' : '', big: true, hook: 'ts-value', none: '–', first: d.what === 'EC' ? 2 : 6.5 }),
        d.what === 'EC' ? choice('Read in', [['drain', 'Drained water'], ['pour', 'Pour-through'], ['soil', 'Soil'], ...(d.how === 'lab' ? [['lab', 'A lab']] : [])], d.how, how => mine({ how, beds: how === 'soil' ? d.beds : d.beds.slice(0, 1), planting: d.crop ? d.planting : how !== 'soil' && d.beds[0] ? d.planting || standing(d.beds[0], d.date)?.id || '' : '' }), 'ts-how') : null];
      /** The report's rows. A row left without a number is left out, so that a lab's usual list can stand ready. */
      function rows() {
        const cell = (r, k, name, i, more = {}) => h('input.np-input', { type: 'text', value: r[k], 'aria-label': `${name}, ${r.analyte || `row ${i + 1}`}`, placeholder: v.phone || k === 'analyte' ? name : null, disabled: v.shut, ...more, dataset: { hook: `ts-cell-${k}` }, oninput: e => {
          r[k] = e.target.value;
          put({});
        } }), number = { inputmode: 'decimal' };
        const heads = ['What was tested', 'Number', 'Unit', 'Low', 'High', 'Lab’s word', 'Method', ''];
        return h('div.np-w-report', v.phone ? null : h('header', heads.map(x => h('span', x))), d.readings.map((r, i) => h('div', { dataset: { hook: 'ts-row' } }, cell(r, 'analyte', 'What was tested', i), cell(r, 'value', 'Number', i, number), cell(r, 'unit', 'Unit', i, { list: 'ts-units' }), cell(r, 'low', 'Low', i, number), cell(r, 'high', 'High', i, number),
          h('select.np-input', { 'aria-label': `The lab’s word, ${r.analyte || `row ${i + 1}`}`, disabled: v.shut, dataset: { hook: 'ts-cell-word' }, onchange: e => {
            r.word = e.target.value;
            put({});
          } }, [['', v.phone ? 'Word' : 'None'], ['low', 'Low'], ['in-range', 'Good'], ['high', 'High']].map(([word, words]) => h('option', { value: word, selected: word === r.word }, words))),
          cell(r, 'method', 'Method', i, { list: 'ts-methods' }), key('', () => mine({ readings: d.readings.filter(x => x !== r) }), { hook: 'ts-row-out', icon: 'close', look: 'quiet', label: `Leave out ${r.analyte || `row ${i + 1}`}`, shut: v.shut }))),
        h('datalist', { id: 'ts-units' }, UNITS.map(x => h('option', { value: x }))), h('datalist', { id: 'ts-methods' }, METHODS.map(x => h('option', { value: x }))));
      }
      /** The rows with the pasted ones among them, whether or not they were added first. */
      const withPasted = () => (!d.paste.trim() ? d.readings : [...d.readings.filter(r => r.value !== '' || r.low !== '' || r.word), ...LT.parsePastedReadings(d.paste).map(r => ({ analyte: r.analyte, value: r.value, unit: r.unit, method: r.method, low: r.range ? String(r.range[0]) : '', high: r.range ? String(r.range[1]) : '', word: '' }))]);
      const addPasted = attempt(() => {
        if (!d.paste.trim()) throw Error('Paste the rows first.');
        mine({ readings: withPasted(), paste: '', pasting: false });
      });
      const numbers = () => [h('p.np-w-said', 'Type the low and high from the report too. They say what is low, good or high. A row with no number is left out.'), rows(),
        h('div.np-w-which', key('Add a row', () => mine({ readings: [...d.readings, blank()] }), { hook: 'ts-row-add', look: 'white', shut: v.shut }), key('Paste from a spreadsheet', () => mine({ pasting: !d.pasting }), { hook: 'ts-paste-open', look: 'white', shut: v.shut })),
        d.pasting ? h('div.np-w-paste', h('p.np-w-said', 'Copy the rows with these columns, in this order: what was tested, number, unit, method, low, high. The last four may be left off.'), h('textarea.np-input', { rows: 5, 'aria-label': 'Rows from a spreadsheet', dataset: { hook: 'ts-paste' }, oninput: e => keep({ paste: e.target.value }) }, d.paste), key('Add these rows', addPasted, { hook: 'ts-paste-add', look: 'white' })) : null];
      const kinds = () => pick('What was sent', Object.entries(T.NAMES), d.kind, kind => mine({ kind, readings: d.readings.some(r => r.value !== '') ? d.readings : rowsFor(kind) }), 'ts-kind');
      /** The sample's name leads to the garden and the beds it was taken in the last time it was sent. */
      const sampled = name => {
        const known = LT.rememberedArea(v.book, name);
        if (!known || d.beds.length || (d.garden && d.garden !== known.gardenId) || d.kind === 'water') return;
        mine({ garden: known.gardenId, beds: known.bedIds.filter(id => plan.beds.some(b => b.id === id && b.gardenId === known.gardenId)) });
      };
      const garden = () => pick('Garden', [...(own || d.kind !== 'water' ? (d.garden ? [] : [['', 'Choose one']]) : [['', 'The whole farm']]), ...gardens.map(g => [g.id, g.name]), ...(d.garden && !gardens.some(g => g.id === d.garden) ? [[d.garden, 'A former garden']] : [])], d.garden, id => mine({ garden: id, beds: [], planting: '' }), 'ts-garden');
      const details = () => [own ? null : field('Lab', d.lab, lab => keep({ lab }), { hook: 'ts-lab' }), own ? null : field('Report number', d.reportId, reportId => keep({ reportId }), { hook: 'ts-report' }),
        own ? null : field('Sample name', d.sampleName, sampleName => keep({ sampleName }), { hook: 'ts-sample', words: 'As you wrote it on the bag', onchange: e => sampled(e.target.value) }), garden(),
        check || (!own && ['soil', 'soil-extract'].includes(d.kind)) ? h('label.np-w-field', h('span', check ? 'Before the season' : 'The house’s baseline', h('small', check ? 'What the crop starts from' : 'Due again after a year')), (toggle => {
          toggle.dataset.hook = 'ts-baseline';
          return toggle;
        })(P.toggle('Baseline', () => mine({ baseline: !d.baseline }), d.baseline))) : null, field('Note', d.note, note => keep({ note }), { hook: 'ts-note' })];
      const save = attempt(() => {
        if (d.id && stood(old?.test ?? old?.check) !== d.was) throw Error(old ? 'This test was changed on another device. Go back and open it again.' : 'This test was removed on another device.');
        const id = d.id || App.uid(), stays = old && !!old.check === check;
        // a reading that turns from one kind of record into the other is one record all along: the old one goes as the new one comes
        const book = !old || stays ? v.book : old.check ? W.removeFertilityCheck(v.book, old.id) : LT.remove(v.book, old.id);
        if (LT.validDate(d.date) > v.day) throw Error('Give a day up to today.');
        if (own && d.value === '') throw Error(`Give the ${d.what} you read.`);
        if (check && !d.beds.length) throw Error('Press the bed it was read in.');
        const planting = plan.plantings.find(p => p.id === d.planting), fields = check ? { id, plantingId: d.planting, cropId: planting?.cropId || d.crop, bedId: d.beds[0], gardenId: d.garden, date: d.date, method: d.how, ec: d.value, baseline: d.baseline, note: d.note }
          : { kind: own ? 'soil' : d.kind, date: d.date, lab: own ? '' : d.lab, reportId: own ? '' : d.reportId, sampleName: own ? '' : d.sampleName, gardenId: d.garden, bedIds: d.beds, baseline: !own && d.baseline, note: d.note,
            readings: own ? [{ analyte: d.what, value: d.value, unit: d.what === 'EC' ? 'mS/cm' : '', method: LT.OWN_METHOD }] : withPasted().filter(r => [r.value, r.low, r.high, r.word].some(x => String(x).trim() !== '')).map(r => ({ analyte: r.analyte, value: r.value, unit: r.unit, method: r.method, word: r.word, range: String(r.low).trim() !== '' || String(r.high).trim() !== '' ? [r.low, r.high] : null })) };
        if (!check && !fields.readings.length) throw Error('Give at least one number from the report.');
        const next = check ? W.saveFertilityCheck(book, fields, plan) : LT.save(book, id, fields, plan);
        if (!v.ctx.save(next, `${d.id ? 'Test changed' : 'Test added'} · ${d.garden ? t.nameOf(d.garden) : 'the whole farm'}`)) return;
        t.go(d.garden);
        set({ ...closed, test: id, name: '' });
      });
      const remove = () => {
        if (v.ctx.save(old.check ? W.removeFertilityCheck(v.book, old.id) : LT.remove(v.book, old.id), `Test removed · ${old.name}`)) set({ ...closed, test: '', name: '' });
      };
      const name = d.id ? 'Edit this test' : 'Add a test', by = choice('Who read it', [['lab', 'Lab report'], ['own', 'My own meter']], d.way, way => mine({ way, how: way === 'own' && d.what === 'EC' ? 'drain' : 'soil' }), 'ts-way');
      const foot = () => [wrong(), key('Save', save, { hook: 'ts-save', look: 'go', big: true, shut: v.shut })], out = () => (old ? key('Remove this test', remove, { hook: 'ts-remove', look: 'quiet', shut: v.shut }) : null);
      const side = [by, own ? ownNumber() : kinds(), day(), bedTiles(), whichCrop()], rest = h('div.np-w-about', details()), card = (label, look, ...inside) => h(`section.np-card.${look}`, { 'aria-label': label }, inside);
      if (v.phone) return [card(name, 'np-w-side.np-w-beside.np-w-testing', back(name), side), own ? null : card('The numbers', 'np-w-typing', numbers()), card('More about it', 'np-w-typing', rest, out()), h('footer.np-w-foot', foot())];
      return h('div.np-w-two', own ? leftCard() : card('The numbers', 'np-w-typing', h('h3', 'The numbers on the report'), numbers(), h('hr'), rest, out()), card(name, 'np-w-side.np-w-beside.np-w-testing', back(name), side, own ? [rest, out()] : null, h('footer', foot())));
    }

    // ── a crop's EC range ──
    function rangeFace() {
      const map = W.cropTargetsMap(v.book), crops = new Map([...(root.LRFLibrary?.crops || []), ...plan.crops].filter(c => c?.id).map(c => [c.id, c.name || c.id]));
      const load = (id, cropId) => {
        const was = map[id] || map[`crop:${cropId}`] || {};
        return { key: id, was: stood(map[id] || map[`crop:${cropId}`]), cropId: was.cropId || cropId, label: was.label || crops.get(cropId) || '', judgedBy: W.FERTILITY_METHODS.includes(was.judgedBy) ? was.judgedBy : 'drain', ...Object.fromEntries(['feedMin', 'feedMax', 'rootMin', 'rootMax'].map(k => [k, was[k] ?? ''])), none: !!was.none && !f.range.set };
      };
      const list = [...crops].sort((a, b) => a[1].localeCompare(b[1])), d = f.draft ||= load(f.range.key || '', f.range.cropId || (f.range.key ? '' : list[0]?.[0] || '')), was = map[d.key || `crop:${d.cropId}`], keep = change => {
        Object.assign(d, change);
        put({});
      };
      const save = attempt(() => {
        if (!d.key && !d.cropId) throw Error('Choose the crop.');
        const id = d.key || `crop:${d.cropId}`;
        if (stood(was) !== d.was) throw Error('This range was changed on another device. Go back and open it again.');
        if (v.ctx.save(W.saveCropTarget(v.book, id, { ...map[id], ...d, id }), `EC range saved · ${d.label || id}`)) set(closed);
      });
      const reset = () => {
        if (v.ctx.save(W.resetCropTarget(v.book, was.id), was.isDefault ? `Back to the usual range · ${was.label}` : `EC range removed · ${was.label}`)) set(closed);
      };
      const pair = (name, words, from, to, hook) => h('div.np-w-field', h('span', name, h('small', words)), h('span.np-w-pair', [[from, 'from'], [to, 'to']].map(([k, says]) => h('input.np-input', { type: 'number', inputmode: 'decimal', min: 0, max: 20, step: 'any', value: d[k], 'aria-label': `${name}, ${says}`, disabled: v.shut || d.none, dataset: { hook: `${hook}-${says}` }, oninput: e => keep({ [k]: e.target.value }) }))));
      const inside = [back(d.key || d.cropId ? `EC range, ${d.label || crops.get(d.cropId) || 'a crop'}` : 'EC range', 'In mS/cm'), d.key ? null : pick('Crop', list, d.cropId, cropId => set({ draft: load('', cropId) }), 'ts-crop'), field('Name', d.label, label => keep({ label }), { hook: 'ts-label' }),
        choice('Judged by', [['drain', 'Drained water'], ['pour', 'Pour-through'], ['lab', 'A lab']], d.judgedBy, judgedBy => {
          Object.assign(d, { judgedBy });
          set({});
        }, 'ts-judged'), pair('At the roots', 'What is good for it', 'rootMin', 'rootMax', 'ts-root'), pair('In the feed', 'Empty if it isn’t fed', 'feedMin', 'feedMax', 'ts-feed'),
        h('label.np-w-field', h('span', 'No range', h('small', 'Its EC is only written down')), (toggle => {
          toggle.dataset.hook = 'ts-none';
          return toggle;
        })(P.toggle('No range', () => {
          Object.assign(d, { none: !d.none });
          set({});
        }, d.none)))], out = was?.customized ? key(was.isDefault ? 'Back to the usual range' : 'Remove this range', reset, { hook: 'ts-reset', look: 'quiet', shut: v.shut }) : null, foot = [wrong(), key('Save', save, { hook: 'ts-range-save', look: 'go', big: true, shut: v.shut })];
      return v.phone ? [h('section.np-card.np-w-side.np-w-beside', { 'aria-label': 'EC range' }, inside, out), h('footer.np-w-foot', foot)] : h('div.np-w-two', leftCard(), h('section.np-card.np-w-side.np-w-beside', { 'aria-label': 'EC range' }, inside, out, h('footer', foot)));
    }

    // ── the page ──
    const testCard = () => h('section.np-card.np-w-test', { 'aria-label': entry.name, dataset: { test: entry.id } }, lead(), h('div.np-w-tubes', { 'data-many': String(readings.length > 6), style: { '--np-across': Math.max(4, Math.min(6, readings.length)) } }, readings.map(read)), about());
    const emptyCard = () => h('section.np-card.np-w-test', { 'aria-label': 'No tests yet' }, h('header.np-w-tests-lead', h('div', { dataset: { hook: 'ts-lead' } }, h('h2', 'No tests yet'), h('p', 'Type in a lab report with its low and high, or a pH or EC you read yourself.'))));
    const leftCard = () => (entry ? testCard() : emptyCard());
    if (f.face === 'edit') return editFace();
    if (f.face === 'range') return rangeFace();
    if (!v.phone) return h('div.np-w-two', leftCard(), h('section.np-card.np-w-side.np-w-beside', { 'aria-label': 'Tests this year' }, entry ? seasonCard() : null, yearList(), h('footer', addKey())));
    if (f.face === 'list') return [h('section.np-card.np-w-side.np-w-beside', { 'aria-label': 'Tests this year' }, back('Tests'), yearList()), h('footer.np-w-foot', addKey())];
    if (!entry) return [emptyCard(), h('footer.np-w-foot', addKey())];
    return [h('section.np-card.np-w-test', { 'aria-label': entry.name, dataset: { test: entry.id } }, lead()), h('div.np-w-tubes', readings.map(read)), h('section.np-card', { 'aria-label': 'About this test' }, about()), seasonCard(),
      h('button.np-card.np-w-goal.np-w-to-tests', { type: 'button', dataset: { hook: 'ts-list' }, onclick: () => set({ face: 'list' }) }, h('span', h('b', 'Tests this year'), h('small', ofYear.length ? `${ofYear.length}, the last on ${dayWords(ofYear[0].day)}` : `None yet, ${older.length} before`)), P.icon('right')), h('footer.np-w-foot', addKey())];
  }
  const closed = { face: '', draft: null, start: null, range: null, wrong: '' };
  /** One step back within the page, out of what stands in place of the test. */
  const back = f => Object.assign(f, closed);
  root.LRFTestsView = { fresh, page, back };
})(window);
