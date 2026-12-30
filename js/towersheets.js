/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The windows of the Towers page (js/towerspage.js): one variety, with how many and in which ports; a variety to add; one tower, with the kind of
 * tower it is; and the ports picked one by one. A change to a variety shows on the page behind at once and waits there for its green key.
 * The kind of tower is a fact about the tower itself: it is saved by its own key.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, Towers = root.LRFTowers, Job = root.LRFTowerJob;
  const { h, num, toast } = root.LRFUI, page = () => root.LRFTowersPage;
  let box = null, body = null, fill = null;   // the window that is open, what stands in it, and how that is drawn again

  function shut() {
    if (box) box.close();
  }
  function show(title, note, draw, hook, own) {   // own: the title is a name the grower typed
    shut();
    body = h('div.np-tw-window');
    fill = draw;
    const mine = P.sheet(title, { note: note ? h('small', note) : null, close: () => mine.close(), hook, own }, body);
    mine.classList.add('np-tw-box');
    mine.addEventListener('close', () => {
      mine.remove();
      if (box === mine) box = body = fill = null;
    }, { once: true });
    box = mine;
    document.body.append(mine);
    again();
    mine.showModal();
  }
  /** The page behind has changed: the window says it as it stands now, and closes where what it was about is gone. */
  function again() {
    if (!box) return;
    const at = document.activeElement, i = body.contains(at) ? [...body.querySelectorAll('button, input')].indexOf(at) : -1, parts = fill();
    if (!parts) {
      shut();
      return;
    }
    body.replaceChildren(...parts.flat().filter(Boolean));
    if (i >= 0) [...body.querySelectorAll('button, input')][i]?.focus({ preventScroll: true });
  }
  /** The key that is held on a page about to be drawn anew. Gives what finds it again: the same tower or variety, else the key that says the same, else the one in its place. A key of the foot is left out
   *  of the last: it records or changes the plan, and a second Enter must not press it unseen. */
  function held(host) {
    const all = () => [...host.querySelectorAll('button, input')], idOf = el => el.dataset.tower || el.dataset.lot || el.dataset.set || '', wordsOf = el => ((el.closest('[data-flower]') || el).dataset.flower || '') + (el.getAttribute('aria-label') || el.textContent);
    const el = document.activeElement, i = host.contains(el) ? all().indexOf(el) : -1;
    if (i < 0) return () => {};
    const id = idOf(el), words = wordsOf(el);
    return () => {
      const now = all();
      ((id && now.find(b => idOf(b) === id)) || now.find(b => wordsOf(b) === words) || (now[i] && !now[i].closest('.np-tw-foot') && now[i]))?.focus?.({ preventScroll: true });
    };
  }
  const row = (name, ...what) => h('div.np-tw-row1', h('span', name), h('div', what));
  const days = n => page().plural(n, 'day');

  // ── one variety ──
  function lot(key) {
    const m = page().now(), f = m.face.get(key);
    show(f.name, f.crop === f.name ? '' : f.crop, () => {
      const now = page().now(), l = now.lots.find(x => x.key === key);
      if (!l) return null;
      const t = now.towers.find(x => x.parts.some(part => part.key === key)) || now.towers[0], total = t ? t.total : 44, k = Towers.kindOf(total), n = now.count(key), step = l.scheme === 'all' ? k.per : l.scheme === 'own' ? l.at.length : k.per / 2;
      const towers = now.towers.filter(x => x.parts.some(part => part.key === key)).length, set = plants => page().setLot(key, { plants: Math.max(l.fixed, plants) }), sown = l.fixed >= n && n > 0;
      return [
        row('Plants', sown ? h('b', num(n)) : P.stepper('Plants', n, '', way => set(Math.round((n + way * step) / step) * step), { least: Math.max(l.fixed, 0), typed: { id: 'towerPlants', set: v => (v == null ? again() : set(Math.max(0, Math.round(v)))) } })),
        row('Towers', h('b', num(towers))),
        sown ? h('p', 'Its sowing is recorded, so these towers stay as they are. Add it once more for others.') : [h('h3', 'Which ports?'), page().ways(l, total, l.scheme, (scheme, at) => (scheme === 'own' && (l.scheme === 'own' || !at.length) ? own({ ...l, key }, total, picked => {
          page().setWay(key, 'own', picked, total);
          lot(key);
        }) : page().setWay(key, scheme, at, total)), P.onPhone() ? 72 : 120)],
        maker(l, now),
        sown ? null : h('footer', P.key(l.fixed ? 'Take out what is not sown' : 'Take it out', () => {
          shut();
          page().removeLot(key);
        }, { look: 'quiet' }), h('span'), P.onPhone() ? P.key('See it large', () => {
          shut();
          page().goPorts(key);
        }, {}) : null)
      ];
    }, 'tower-lot-window', true);
  }
  /** What the maker of the towers says of this crop, beside the farm's own figures, and taken with one press each. */
  function maker(l, now) {
    const says = Towers.makerSays(l.cropId);
    if (!says) return null;
    // in the tower, as the maker counts them: a figure from a seed list counts from the sowing
    const eng = App.state.engine, Data = root.LRFCropData, own = l.varietyId ? ['varieties', l.varietyId] : ['crops', l.cropId], mine = eng.timingFor(l.cropId, l.varietyId || null, 'tower').bed, name = now.face.get(l.key).name, last = says.days && says.days[1];
    const source = h('a', { href: says.source.url, target: '_blank', rel: 'noopener' }, says.source.name), out = [];
    if (says.scheme) out.push(row('Ports', h('b', says.scheme === 'all' ? 'Every port' : 'Two a section, none in the lowest'), l.scheme === says.scheme ? h('small', 'as yours') : P.key('Use it', () => page().setWay(l.key, says.scheme, null, now.towers[0] ? now.towers[0].total : 44))));
    if (says.plants) out.push(row('Plants a tower', h('b', says.upTo ? `up to ${says.plants[1]}` : says.plants[0] === says.plants[1] ? String(says.plants[0]) : `${says.plants[0]} to ${says.plants[1]}`)));
    if (says.days) out.push(row('First picking', h('span', h('b', says.days[0] === last ? days(last) : `${says.days[0]} to ${days(last)}`), mine && mine !== last ? h('small', `yours ${mine}`) : null), mine === last ? h('small', 'as yours') : [P.key(`Use ${last}`, async () => {
      // the longer of the maker's two figures, so that nothing is promised too early. What it moves, and its Undo, the planner says itself
      await App.setAssumption(...own, 'tower', Data.daysToKeep(eng, ...own, 'tower', last), `${name} in towers: first picking after ${days(last)}`);
      again();
    })]));
    if (says.seeds) out.push(row('Seeds a plug', h('b', String(says.seeds))));
    return out.length ? h('section.np-tw-maker', { 'aria-label': 'What the maker says' }, h('h3', 'The maker says ', h('small', source)), out) : null;
  }

  // ── a variety to add ──
  /** A window to pick a variety in. groups(words) gives [[heading, [{ v, crop, name }]], …] for what is typed, `plain` having taken capitals and signs out of it. */
  const plain = t => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
  function find(title, { hook }, groups, pick) {
    let typed = '';
    const eng = App.state.engine, list = h('div.np-tw-find');
    const line = x => h('button.np-tw-pick', { type: 'button', dataset: { hook, variety: x.v.id }, onclick: () => {
      shut();
      pick(x);
    } }, P.tile({ varietyId: x.v.id, cropId: x.crop.id, color: eng.cropColor(x.crop), label: x.v.name }), h('span', h('b', x.name), h('small', root.LRFMapSay.cropWord(x.crop.name))), P.icon('plus'));
    const say = () => {
      const shown = groups(plain(typed)).filter(([, items]) => items.length);
      list.replaceChildren(...(shown.length ? shown.flatMap(([heading, items]) => [h('h3', heading), ...items.slice(0, 60).map(line)]) : [h('p', `No variety of yours matches “${typed.trim()}”. A new one is added on Crops.`)]));
    };
    const input = h('input.np-tw-input', { type: 'search', placeholder: 'Find a variety', 'aria-label': 'Find a variety', autofocus: !P.onPhone(), oninput: () => {
      typed = input.value;
      say();
    } });
    show(title, '', () => [input, list], `${hook}-window`);
    say();
  }
  /** The farm's varieties that could be picked, with the crop and the short name of each. */
  function varieties(may) {
    const eng = App.state.engine, crops = new Map(eng.plan.varieties.map(v => [v.cropId, eng.crop(v.cropId)]));
    return eng.plan.varieties.filter(v => crops.get(v.cropId) && !crops.get(v.cropId).micro && may(v)).map(v => ({ v, crop: crops.get(v.cropId), name: root.LRFMapSay.varietyWord(v.name, crops.get(v.cropId).name) }));
  }
  const matches = (x, q) => plain(x.v.name).includes(q) || plain(x.crop.name).includes(q);
  function add() {
    const m = page().now(), taken = new Set(m.lots.map(l => l.key)), inTowers = new Map(), keyOf = v => Job.keyOf({ cropId: v.cropId, varietyId: v.id });
    for (const day of m.days.values()) for (const x of day) inTowers.set(Job.keyOf(x.p), (inTowers.get(Job.keyOf(x.p)) || 0) + 1);
    const all = varieties(v => !taken.has(keyOf(v))).map(x => ({ ...x, used: inTowers.get(keyOf(x.v)) || 0, suits: !!Towers.makerSays(x.v.cropId) }))
      .sort((a, b) => b.used - a.used || b.suits - a.suits || a.crop.name.localeCompare(b.crop.name) || a.name.localeCompare(b.name));
    find('Add a crop', { hook: 'tower-pick' }, q => (q ? [['Your varieties', all.filter(x => matches(x, q))]] : [['In your towers this year', all.filter(x => x.used)], ['The maker grows these too', all.filter(x => !x.used && x.suits)]]), x => page().addLot(x.crop.id, x.v.id));
  }

  // ── one tower ──
  let kindFor = 'one', want = null;   // want: the number of ports pressed, until its key saves it
  function tower(id) {
    kindFor = 'one';
    want = null;
    const at = page().now().towers.find(t => t.id === id);
    show(page().place(at), '', () => {
      const m = page().now(), t = m.towers.find(x => x.id === id), bed = App.state.engine.bedOf(id);
      if (!bed) return null;
      const total = Math.floor(App.state.engine.capOf(bed)), k = Towers.kindOf(total), mates = Job.towersOf(App.state.engine).filter(x => x.bed.gardenId === bed.gardenId), all = kindFor === 'all' ? mates : mates.filter(x => x.id === id);
      const chosen = want || total, sizes = [...Towers.KINDS.map(x => x.total), ...(Towers.KINDS.some(x => x.total === total) ? [] : [total])].sort((a, b) => a - b), few = sizes.filter(n => n <= 60), many = sizes.filter(n => n > 60);
      const press = n => {
        want = n === total && kindFor === 'one' ? null : n;
        again();
      };
      const planted = App.state.engine.plan.plantings.filter(p => all.some(x => x.id === p.bedId)), at = Towers.kindOf(want || total), fallsOff = p => !!p.ports && (!Towers.portsIn(p.ports, at.total) || (p.ports.at || []).some(n => n >= at.total) || p.ports.to > at.sections), losing = planted.filter(p => fallsOff(p) && !(p.done && p.done.field && Towers.portsIn(p.ports, at.total)));   // a planted one with no port left would count as the whole tower
      const pick = list => h('div.np-tw-kinds', { role: 'group' }, list.map(n => h('button', { type: 'button', 'aria-pressed': String(n === chosen), dataset: { hook: 'tower-kind', ports: n }, onclick: () => press(n) }, h('b', String(Towers.kindOf(n).sections)), h('small', `${n} ports`))));
      return [
        t ? h('div.np-tw-holds', t.parts.map(x => h('button.np-tw-pick', { type: 'button', onclick: () => lot(x.key) }, root.LRFTowerPic.leaf(m.face.get(x.key).leaf, 40), h('span', h('b', m.face.get(x.key).name), h('small', page().plural(x.plants, 'plant'))), P.icon('right')))) : null,
        h('h3', `${k.sections} sections, ${total} ports`), h('p', 'The kind of tower, by its sections'), pick(few), many.length ? [h('p', 'High density, 8 ports a section'), pick(many)] : null,
        mates.length > 1 ? P.segment('Which towers', [['one', 'This tower'], ['all', bed.gardenId === mates[0].garden.id ? root.LRFUI.own(mates[0].garden.name, `All ${mates.length} in `) : `All ${mates.length} in the row`]], kindFor, v => {
          kindFor = v;
          again();
        }) : null,
        want && planted.length ? h('p', { role: 'status' }, losing.length ? `${page().plural(losing.length, 'planting')} would lose ports that ${Towers.kindOf(want).sections} sections don’t have. Give ${losing.length === 1 ? 'it' : 'them'} fewer first.` : `The ${page().plural(planted.length, 'planting')} of the year in ${all.length > 1 ? 'these towers' : 'this tower'} will count by the new ports.`) : null,
        h('footer', h('span'), P.key(want ? `Make ${all.length > 1 ? `all ${all.length}` : 'it'} ${Towers.kindOf(want).sections} sections` : 'Nothing changed', () => {
          const change = all.filter(x => x.total !== want).map(x => x.id), waited = page().waits();
          const words = `${page().plural(change.length, 'tower')} with ${Towers.kindOf(want).sections} sections, ${want} ports`;
          if (change.length && App.updateBeds(change, { type: Towers.typeText(want) }, words)) toast(waited && !page().waits() ? `${words}. The change that waited on the page is gone` : words, { label: 'Undo', run: App.undo });
          want = null;
          again();
        }, { look: 'go', shut: !want || losing.length > 0 || all.every(x => x.total === want), hook: 'tower-kind-save' }))
      ];
    }, 'tower-window', true);
  }

  // ── the ports one by one ──
  /** A tower laid open, section under section, a press for each port. done(ports) hears what was picked. */
  function own(l, total, done) {
    const k = Towers.kindOf(total), on = new Set(l.at && l.at.length ? l.at : Towers.portsIn({ v: 1, scheme: l.scheme === 'own' ? 'all' : l.scheme }, total));
    show('Pick the ports', 'Section 1 is the top one', () => [h('div.np-tw-ports', { style: { '--np-ports': k.per } }, Array.from({ length: k.sections }, (_, s) => [h('span', String(s + 1)), ...Array.from({ length: k.per }, (_, p) => {
      const n = s * k.per + p;
      return n < k.total ? h('button', { type: 'button', 'aria-pressed': String(on.has(n)), 'aria-label': `Section ${s + 1}, port ${p + 1}`, dataset: { hook: 'tower-port', port: n }, onclick: () => {
        if (!on.delete(n)) on.add(n);
        again();
      } }) : h('i');
    })])), h('footer', h('span', page().plural(on.size, 'plant'), ' a tower'), P.key('Use these ports', () => {
      shut();
      done([...on].sort((a, b) => a - b));
    }, { look: 'go', shut: !on.size, hook: 'tower-ports-use' }))], 'tower-ports-window');
  }
  root.LRFTowerSheets = { lot, add, tower, own, again, held, show, shut, find, varieties, matches };
})(window);
