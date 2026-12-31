/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A new farm's crops, its first plan and its first job: the last three pages of the setup (js/farmsetup.js), which has the frame round them.
 *
 * What is chosen is kept in this browser until it is planted, so that a setup left part way goes on from the same crops. The plan itself is
 * worked out by js/firstplan.js each time it is shown and is nowhere until the grower's one yes, which is one step that Undo takes back.
 *
 *   LRFFarmCrops.open(host)       host: { go(step), draw(), out(view) } what the setup does for a page; shut() when it closes
 *   LRFFarmCrops.page(step)       what stands in the page: 'crops', 'plan' or 'job'
 *   LRFFarmCrops.line(step)       what Scout says on it, or null
 *   LRFFarmCrops.chosen()         how many crops are chosen
 *   LRFFarmCrops.back()           the first plan was undone: its crops are chosen again
 *   LRFFarmCrops.forget()         none: another farm is started
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Parts = root.LRFParts, First = root.LRFFirstPlan, Common = root.LRFCommonCrops, Lib = root.LRFLibrary, Voice = root.LRFRiverWalk;
  const { h, day, num } = UI, { key } = Parts, KEPT = 'lrf-next:setup-crops';
  const WALL = Common.wall.map(g => ({ group: g.group, crops: g.crops.filter(c => First.held({}, Lib, c.id) !== First.held({}, Lib, 'mg_mix')) }));   // trays of microgreens are no crop of a bed
  const names = new Map(WALL.flatMap(g => g.crops.map(c => [c.id, c.name]))), nameOf = id => names.get(id) || (App.state.engine.crop(id) || {}).name || id;
  const held = id => First.held(App.state.plan, Lib, id);
  const bare = new Set(Common.list.filter(c => !c.photo).map(c => c.id));   // no photo in the store yet: the box finds them, the wall leaves them out

  const recall = () => {
    try {
      return JSON.parse(root.localStorage.getItem(KEPT) || '[]').filter(id => names.has(id));
    } catch (_) {
      return [];
    }
  };
  const keep = () => {
    try {
      if (chosen.length) root.localStorage.setItem(KEPT, JSON.stringify(chosen));
      else root.localStorage.removeItem(KEPT);
    } catch (_) { /* they are chosen again the next time */ }
  };

  // counts: beds the grower asked for. again: what was said to Scout's second sowing, 'yes' or 'no'. on: the crop whose beds are being changed. at: the day the picture shows
  let host = null, chosen = recall(), counts = {}, again = '', on = '', at = null, draft = null, drawnOn = '', stopEar = null, hears = false, said = '';
  // was: what was planted from, for the page its Undo leads back to
  let photos = null, wall = null, was = null;

  // ── photos: from the one store, a letter where there is none ──
  function picture(id) {
    const el = h('span.np-first-pic', { 'aria-hidden': 'true', dataset: { crop: id } }, h('b', nameOf(id).charAt(0)));
    wear(el);
    return el;
  }
  function wear(el) {
    const photo = photos && photos[el.dataset.crop];
    if (photo && !el.querySelector('img')) el.append(h('img', { src: photo.url, alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', draggable: false, onerror: e => e.target.remove() }));
  }
  function fetchPhotos() {
    if (photos) return;
    photos = {};
    App.storePhotos([...names.keys()].map(id => App.state.engine.crop(id) || Common.record(id))).then(got => {
      photos = got;
      for (const el of document.querySelectorAll('.np-first-pic')) wear(el);
      if (wall) credits();
    }, () => {
      photos = null;   // asked for again the next time
    });
  }
  function credits() {
    const by = new Map(Object.values(photos || {}).filter(p => p.credit).map(p => [p.credit.page, p.credit]));
    wall.credits.replaceChildren(...(by.size ? ['Photos: ', ...[...by.values()].flatMap((c, i) => [i ? ', ' : '', h('a', { href: c.page, target: '_blank', rel: 'noopener' }, `${c.by} (${c.license})`)])] : []));
  }

  // ── 4. what do you grow ──
  function choose(id, yes) {
    chosen = chosen.filter(x => x !== id);
    if (yes) chosen.push(id);
    [counts, again, on, at] = [{}, '', '', null];   // another list is another plan
    keep();
    told();
    host.draw();   // the bar leads to a first plan only where there is one
  }
  const tile = c => h('button.np-first-tile', { type: 'button', 'aria-pressed': String(chosen.includes(c.id)), dataset: { crop: c.id }, onclick: () => choose(c.id, !chosen.includes(c.id)) }, picture(c.id), h('b', c.name));
  /** The page brought up to what is chosen; its tiles and its box stay the same ones. */
  function told() {
    for (const el of wall.el.querySelectorAll('.np-first-tile')) el.setAttribute('aria-pressed', String(chosen.includes(el.dataset.crop)));
    const n = chosen.length;
    wall.go.replaceChildren(n ? `Plan ${n === 1 ? 'this one' : `these ${n}`}` : 'Choose your crops');
    wall.go.disabled = !n;
    wall.said.textContent = said || 'Growing figures are filled in. Varieties can come later.';
  }
  /** What the box holds, looked for among all crops: the ones a first plan can hold to press, the others with the reason they wait. */
  function look() {
    const text = wall.box.value.trim().toLowerCase();
    wall.groups.hidden = !!text;
    wall.found.hidden = !text;
    if (!text) return;
    const hits = [...names].filter(([, name]) => name.toLowerCase().split(' ').some((_, i, all) => all.slice(i).join(' ').startsWith(text)));
    const near = hits.length ? hits : First.read(Lib, text).ids.map(id => [id, nameOf(id)]);
    wall.found.replaceChildren(...(near.length ? near.map(([id, name]) => {
      const why = held(id);
      return why ? h('div.np-first-tile', { 'data-waits': true }, picture(id), h('b', name), h('small', why)) : tile({ id, name });
    }) : [h('p', 'No crop by that name. You can add it under Crops once your plan is made.')]));
  }
  /** Names typed, pasted or said: each one found is chosen, and what was not found is said. */
  function take(text) {
    const { ids, lost } = First.read(Lib, text), can = ids.filter(id => !held(id)), wait = ids.filter(id => held(id)), fresh = can.filter(id => !chosen.includes(id));
    const list = all => all.slice(0, 4).join(', ') + (all.length > 4 ? ` and ${all.length - 4} more` : '');
    said = [can.length ? `Chosen: ${list(can.map(nameOf))}.` : '', wait.length ? `Not for a first plan: ${list(wait.map(nameOf))}.` : '', lost.length ? `Not found: ${list(lost)}.` : ''].filter(Boolean).join(' ') || 'No crop by that name.';
    wall.box.value = '';
    look();
    if (fresh.length) [chosen, counts, again, on, at] = [chosen.concat(fresh), {}, '', '', null];
    keep();
    told();
    host.draw();
  }
  const Speech = () => root.SpeechRecognition || root.webkitSpeechRecognition;
  function listen() {
    if (stopEar) {
      stopEar();
      return;
    }
    stopEar = Voice.listen(Speech(), take, () => {
      stopEar = null;
      wall.mic.setAttribute('aria-pressed', 'false');
      wall.box.placeholder = wall.hint;
    });
    if (stopEar) {
      wall.mic.setAttribute('aria-pressed', 'true');
      wall.box.placeholder = 'Listening…';
    }
  }
  function crops() {
    wall = { hint: `Find any of ${names.size} crops` };
    said = '';
    wall.box = h('input', { type: 'search', enterKeyHint: 'search', autocomplete: 'off', maxLength: 600, 'aria-label': 'Find a crop, or paste a list', placeholder: wall.hint, dataset: { hook: 'setup-find-crop' }, oninput: look, onpaste: e => {
      const text = e.clipboardData.getData('text');
      if (!/[\n,;\t]/.test(text.trim())) return;
      e.preventDefault();
      take(text);
    } });
    wall.mic = key('Say them', listen, { icon: 'mic', look: 'white', on: false, hook: 'setup-say-crops' });
    wall.mic.hidden = !hears;
    wall.go = key('Choose your crops', () => host.go('plan'), { look: 'go', hook: 'setup-plan' });
    wall.said = h('p', { role: 'status', dataset: { hook: 'setup-said' } });
    wall.groups = h('div.np-first-groups', WALL.map(g => h('section', { 'aria-label': g.group }, h('h2', g.group), h('div', g.crops.filter(c => !held(c.id) && !bare.has(c.id)).map(tile)))));
    wall.found = h('div.np-first-found', { hidden: true });
    wall.credits = h('p.np-first-credits');
    wall.el = h('div.np-first-wall', wall.groups, wall.found, wall.credits);
    fetchPhotos();
    credits();
    const find = h('form.np-first-find', { onsubmit: e => {
      e.preventDefault();
      if (wall.box.value.trim()) take(wall.box.value);
    } }, h('label.np-setup-box', Parts.icon('find'), wall.box), wall.mic);
    const page = h('div.np-first-crops', h('h1', 'What do you grow?'), wall.said, find, wall.go, wall.el);
    told();
    return [page];
  }

  // ── 5. the first plan ──
  const work = () => {
    drawnOn = App.today();
    return First.draft(App.state.plan, Lib, { crops: chosen, today: drawnOn, counts, again: again === 'yes' });
  };
  const beds = n => `${num(n)} bed${n === 1 ? '' : 's'}`;
  const picked = r => (r.open ? `from ${day(r.first)}` : +r.first === +r.last ? day(r.first) : r.first.getMonth() === r.last.getMonth() ? `${day(r.first)} to ${r.last.getDate()}` : `${day(r.first)} to ${day(r.last)}`);
  const doing = ({ r }, d) => (d < r.field ? 'wait' : d < r.first ? 'grow' : d <= r.last || endless(r) ? 'pick' : 'done');
  /** The day most beds are being picked: the plan at its fullest. */
  function fullest(items) {
    let best = null, most = -1;
    for (const { r } of items) {
      const n = items.filter(x => doing(x, r.first) === 'pick').length;
      if (n > most || (n === most && r.first < best)) [best, most] = [r.first, n];
    }
    return best;
  }
  /** Every garden's beds side by side, as they stand on one day. items: { bed, p, r } planted in them. */
  function ground(items, d, all) {
    const has = new Set(all.map(b => b.gardenId)), gardens = App.state.plan.gardens.map(g => g.id).filter(id => has.has(id)), many = 16;
    const byBed = new Map();
    for (const x of items) byBed.set(x.bed.id, (byBed.get(x.bed.id) || []).concat(x).sort((a, b) => a.r.field - b.r.field));
    const now = list => list.findLast(x => x.r.field <= d) || list[0];
    const foot = (x, how) => ({ wait: () => `In ${day(x.r.field)}`, grow: () => `Pick ${day(x.r.first)}`, pick: () => (endless(x.r) ? 'Picking' : `To ${day(x.r.last)}`), done: () => `Since ${day(E.addDays(x.r.last, 1))}` })[how]();
    return h('div.np-first-ground', { 'aria-hidden': 'true' }, gardens.map(id => {
      const line = all.filter(b => b.gardenId === id).sort((a, b) => String(a.bed).localeCompare(String(b.bed), undefined, { numeric: true })), rows = [];
      for (let i = 0; i < line.length; i += many) rows.push(line.slice(i, i + many));
      return h('section', gardens.length > 1 ? h('h3', { 'data-own': true }, (App.state.engine.gardenOf(line[0]) || {}).name) : null, rows.map(row => {
        const cells = row.map(bed => {
          const list = byBed.get(bed.id), x = list && now(list), how = x ? doing(x, d) : 'open';
          return { bed, x, how, id: x ? cropId(x.r.c.id) : '' };
        }), runs = [];
        for (const c of cells) {
          if (runs.length && runs.at(-1).id === c.id) runs.at(-1).n++;
          else runs.push({ id: c.id, n: 1 });
        }
        return h('div.np-first-beds', { style: { '--np-beds': row.length }, 'data-many': row.length > 8 }, runs.map(r => h('h4', { style: { gridColumn: `span ${r.n}` } }, r.id ? nameOf(r.id) : 'Open')),
          h('i'), cells.map(({ bed, x, how, id: crop }, i) => h('div.np-first-bed', { dataset: { how }, style: { gridColumn: i + 1, '--np-rows': x ? Math.max(1, Math.min(8, x.r.rows || 1)) : 1 } }, x ? picture(crop) : h('span.np-first-pic'), h('i'), h('b', String(bed.bed)))),
          cells.map(({ x, how }) => h('small', { dataset: { how } }, x ? foot(x, how) : '')));
      }));
    }));
  }
  const cropId = id => (names.has(id) ? id : chosen.find(x => (First.cropFor(App.state.plan, Lib, x) || {}).id === id) || id);
  const endless = r => !(r.c.hw > 0) && !(r.c.yieldDays > 0);
  /** The day the grower moved the picture to, while the plan is still for that year. */
  const dayIn = year => (at && at.getFullYear() === year ? at : null);
  function dayKeys(d) {
    const year = App.planYear(), move = by => {
      at = E.addDays(d, by);
      host.draw();
    };
    return h('div.np-first-day', { role: 'group', 'aria-label': 'The day the picture shows' }, key('', () => move(-7), { icon: 'left', look: 'white', label: 'A week earlier', shut: E.addDays(d, -7).getFullYear() < year }),
      h('output', d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')), key('', () => move(7), { icon: 'right', look: 'white', label: 'A week later', shut: E.addDays(d, 7).getFullYear() > year }));
  }
  function row(r) {
    const open = on === r.id, more = by => {
      counts = { ...Object.fromEntries(draft.rows.map(x => [x.id, x.count])), [r.id]: r.count + by };
      host.draw();
    };
    return h('div.np-first-row', { 'data-on': open, dataset: { hook: 'setup-row' } }, h('button', { type: 'button', 'aria-expanded': String(open), onclick: () => {
      on = open ? '' : r.id;
      host.draw();
    } }, picture(r.id), h('span', h('b', nameOf(r.id)), h('small', picked(r), r.frost ? '. Frost may end it sooner' : '')), open ? null : h('em', beds(r.count))),
    open ? Parts.stepper(`Beds of ${nameOf(r.id).toLowerCase()}`, r.count, '', more, { least: 1, most: r.more ? null : r.count }) : null);
  }
  const allBeds = () => (draft.full ? App.state.plan.beds : [...draft.rows.flatMap(r => r.beds.map(x => x.bed)), ...draft.open]);
  /** What the plan holds already. */
  function planted() {
    const eng = App.state.engine;
    return App.state.plan.plantings.map(p => ({ p, bed: eng.bedOf(p.bedId), r: eng.calc(p) })).filter(x => x.r && x.bed);
  }
  function plan() {
    fetchPhotos();
    draft = work();
    const { rows, left, offer, full } = draft, items = full ? planted() : rows.flatMap(r => r.beds).concat(again === 'yes' && offer ? offer.beds : []), phone = Parts.onPhone(), year = App.planYear();
    const d = dayIn(year) || (items.length ? fullest(items) : new Date(year, 5, 22));
    const words = rows.length ? `${beds(draft.total)}, picking from ${day(draft.first)}${rows.some(r => r.open) ? '' : ` to ${day(draft.last)}`}.${draft.open.length ? ` ${beds(draft.open.length)} stay${draft.open.length === 1 ? 's' : ''} open.` : ''}`
      : full ? 'Every bed has a planting.' : left.every(l => l.why === left[0].why) ? `It is too late in ${year} for these. Under Farm the plan can be for ${year + 1}.` : 'None of these fits this year.';
    return [h('div.np-first-stage', items.length ? dayKeys(d) : null, ground(items, d, allBeds())), h('div.np-setup-card', h('div.np-setup-body', h('h1', !rows.length ? (full ? 'No bed is open' : 'Nothing fits this year') : phone ? 'Does this suit you?' : 'Does this plan suit you?'), h('p.np-first-sum', { role: 'status', dataset: { hook: 'setup-sum' } }, words),
      rows.length ? h('div.np-setup-rows', rows.map(row)) : null, left.length ? h('div.np-first-left', { dataset: { hook: 'setup-left-out' } }, h('h2', 'Left out'), left.map(l => h('p', h('b', nameOf(l.id)), h('small', l.why)))) : null, phone ? offerLine() : null),
    h('footer', key(phone ? 'Change crops' : 'Back', () => host.go('crops'), { look: phone ? 'white' : null, hook: 'setup-back' }), rows.length ? key(`Plant ${beds(draft.total)}`, plant, { look: 'go', hook: 'setup-plant' }) : full ? key('Another garden', () => host.go('garden'), { look: 'go', hook: 'setup-another' }) : key('Change the farm', () => host.go('is'), { look: 'go', hook: 'setup-farm-again' })))];
  }
  function offerLine() {
    const o = draft && draft.offer;
    if (!o || again === 'no') return null;
    const name = nameOf(o.id), was = nameOf(o.was).toLowerCase(), say = answer => () => {
      again = answer;
      host.draw();
    };
    const words = again === 'yes' ? `${name} go in again on ${day(o.beds[0].r.field)}, picked ${picked(o)}` : `Your bed${o.beds.length === 1 ? '' : 's'} of ${was} open${o.beds.length === 1 ? 's' : ''} on ${day(o.day)}. ${name} fit there, picked ${picked(o)}`;
    return h('div.np-first-offer', { dataset: { hook: 'setup-offer' } }, h('p', words), ...(again === 'yes' ? [key('Take them out', say(''), { look: 'white' })] : [key('Not now', say('no')), key('Plant them', say('yes'), { look: 'pale', hook: 'setup-again' })]));
  }
  /** The one yes: the crops new to the plan and every planting, in one step. */
  function plant() {
    if (App.today() !== drawnOn) {   // past midnight: a day shown may have gone by
      host.draw();
      return;
    }
    const { records, plantings, total } = draft;
    if (!App.commit(`Your first plan, ${beds(total)}`, [...records.map(after => ({ kind: 'crop', before: null, after })), ...plantings.map(after => ({ before: null, after }))])) return;
    was = { chosen, counts, again, ids: plantings.map(p => p.id) };
    chosen = [];
    keep();
    host.go('job');
  }

  // ── 6. the first job ──
  const DO = { tray: ['Sow', 'in trays'], bed: ['Sow', 'in the beds'], set: ['Set out', ''] };
  const and = list => (list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
  const wordsOf = j => [DO[j.kind][0], and(j.ids.map(id => nameOf(cropId(id)).toLowerCase())), DO[j.kind][1]].filter(Boolean).join(' ');
  const dayOf = text => E.s2d(text).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
  function job() {
    fetchPhotos();
    const items = planted(), [first, ...then] = First.jobs(items), year = App.planYear();
    const d = dayIn(year) || fullest(items) || new Date(year, 5, 22), gaps = [...new Set(items.filter(x => endless(x.r)).map(x => x.r.c.id))].map(id => nameOf(cropId(id)).toLowerCase());
    return [h('div.np-first-stage', dayKeys(d), ground(items, d, App.state.plan.beds)), h('div.np-setup-card', h('div.np-setup-body', h('h1', 'Your first job'),
      first ? h('div.np-first-job', { dataset: { hook: 'setup-first-job' } }, picture(cropId(first.ids[0])), h('p', h('b', wordsOf(first)), h('span', first.day === App.today() ? 'Today' : dayOf(first.day)))) : null,
      then.length ? h('div.np-setup-rows.np-first-then', h('h2', 'Then'), then.slice(0, 6).map(j => h('div.np-setup-row', h('time', dayOf(j.day)), h('span', wordsOf(j))))) : null,
      h('p.np-first-sum', 'Seed isn’t counted yet: it needs your varieties.', gaps.length ? ` No source says how long ${and(gaps)} ${gaps.length === 1 && !/s$/.test(gaps[0]) ? 'is' : 'are'} picked. Set it under Crops.` : '')),
    h('footer', key('Count your seed', () => host.out('seeds'), { hook: 'setup-seeds' }), key('Open Today', () => host.out('sow'), { look: 'go', hook: 'setup-today' })))];
  }

  async function hearing() {
    hears = !!Speech() && (await Voice.state(Speech())) === 'available';
    if (wall) wall.mic.hidden = !hears;
  }
  root.LRFFarmCrops = {
    open: by => {
      host = by;
      chosen = recall();
      [counts, again, on, at, said] = [{}, '', '', null, ''];
      hearing();
    },
    shut: () => {
      if (stopEar) stopEar();
      host = wall = draft = null;
    },
    page: step => {
      if (stopEar) stopEar();
      return { crops, plan, job }[step]();
    },
    line: step => (step === 'plan' && !Parts.onPhone() ? offerLine() : null),
    chosen: () => chosen.length,
    /** Whether the plan last planted here was taken out again; an earlier first plan may still stand. */
    undone: () => !App.state.plan.plantings.some(p => !was || was.ids.includes(p.id)),
    /** The planting was undone: the same crops and beds are there to be looked at again. */
    back: () => {
      if (was) ({ chosen, counts, again } = was);
      keep();
    },
    forget: () => {
      chosen = [];
      keep();
    }
  };
})(window);
