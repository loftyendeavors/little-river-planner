/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map on a phone (#1540): the whole farm as one tile a garden, and under it what asks for something. A garden that is pressed opens as one
 * strip of its beds, with a row a bed under it.
 *
 *   const farm = new LRFMapFarm.Farm(stage, { view, keys, tell })   keys: { three, week, open }: This week, Open and Plant, which stand over its list
 *       it stands in the place js/mapgarden.js has on a computer, and answers the same calls: now, open(garden), close(plain), step(by),
 *       order(), farm(lay, say), redraw(), pick(id), clear()
 *   farm.asks('week' | 'open')        which list stands under the farm
 *   LRFMapFarm.whole(lay)             the farm as a phone reads it: a big field opens as one garden and not by its tens
 *   LRFMapFarm.bar(keys, more)        { parts, set(title, note) }: what stands at the foot while something is planted or moved
 * tell: what js/mapgarden.js tells, and { tool(): what the grower has in hand, tile(garden): a tile was pressed, row(beds, planting, event): a line of a
 *       list, plant(garden): the key of open ground, find(), back(), next(by) }
 * A tool offers beds as js/mapplant.js and js/mapmove.js list them (tool.offers): { bed, detail, word, day, on }.
 *
 * No figure is worked out here: every word is js/mapsay.js's.
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Parts = root.LRFParts, Draw = root.LRFMapDraw, Lay = root.LRFMapLay, Care = root.LRFMapCare, Year = root.LRFMapYear, E = root.LRFEngine, App = root.LRFApp, { h } = UI, { still } = root.LRFSpring;
  const COLUMNS = 3, SMALL = 24;                  // tiles to a row; the most beds a tile shows one by one
  const MONTH = 28;                               // days: ground that stays empty this long has time for a crop before the next one
  const BED = 18, HUNDRED = 26, TOWER = 34, BETWEEN = 4, SIDE = 16, PAD = 8;   // pixels: the least a finger can tell apart in a garden's strip, or that holds a number over 99, the room between beds, at the screen's edges, and round a tile and in it
  const uniq = a => [...new Set(a)];
  const upTo = (n, list) => list.reduce((out, x, i) => ((out[Math.floor(i * n / list.length)] ||= []).push(x), out), []);

  const whole = lay => Lay.whole(lay.gardens.map(({ tens, ...g }) => g), true);

  /** Gardens in rows from north to south, west before east in each: the grower finds a garden about where it lies. */
  function rows(gardens) {
    const mid = (g, k) => g.sheet[k] + g.sheet[k + 2] / 2, list = gardens.slice().sort((a, b) => mid(a, 1) - mid(b, 1));
    return Array.from({ length: Math.ceil(list.length / COLUMNS) }, (_, i) => list.slice(i * COLUMNS, (i + 1) * COLUMNS).sort((a, b) => mid(a, 0) - mid(b, 0)));
  }
  const inOrder = g => {
    const level = g.beds.length && g.beds[0].level;
    return g.beds.slice().sort((a, b) => (a.number && b.number ? parseFloat(a.number) - parseFloat(b.number) : 0) || (level ? a.q[1] - b.q[1] : a.q[0] - b.q[0]));
  };

  // ── what a bed says ──
  const photosOf = parts => uniq(parts.flatMap(p => p.photos));
  const toneOf = b => (b.more != null ? Draw.tones.more(b.more) : b.parts.length ? Draw.tones.crop({ pick: b.parts.some(p => p.pick), grown: Math.max(...b.parts.map(p => p.grown || 0)) }) : b.state === 'rest' ? Draw.tones.rest() : Draw.tones.open());
  /** A bed on a day: { b, state: 'pick' | 'grow' | 'open' | 'rest', key: what beds that say the same share, name, crop, photos, d: its next day as it is said, on: that day as a number, tone }. */
  function read(say, b, { day, ask, front }) {
    const parts = say.partsOf(b, day, front), [x] = say.opened({ kind: 'beds', beds: [b] }, day, ask, front).spec.beds, tone = toneOf(x), asked = !front && (ask === 'money' || ask === 'use') ? [x.when, ''] : !front && ask === 'next' && x.then ? x.then : null;
    const more = { b, tone, asked, on: say.dueOn(b.id, day), lit: front ? front.lit.has(b.id) || front.show.has(b.id) : true }, key = list => [...list, ...(asked || [])].join();
    if (parts.length) {
      const names = uniq(parts.map(p => p.name)), full = uniq(parts.map(p => p.x.full).filter(Boolean));
      return { ...more, state: parts.some(p => p.pick) ? 'pick' : 'grow', key: key(names), name: full.join(', ') || names.join(', '), crop: x.crop, photos: photosOf(parts), d: say.due(b.id, day).replace(/^to /, '') };
    }
    const eng = App.state.engine, today = say.dateOf[day], open = x.state === 'open', from = ({ p, r }) => eng.occupancyFrom(p, r);
    const next = eng.plantingsIn(b.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !eng.neverInGround(x.p, x.r) && from(x) > today).sort((x, y) => from(x) - from(y))[0];
    if (open && (!next || E.dayDiff(from(next), today) >= MONTH)) return { ...more, state: 'open', key: key(['open']), name: 'Open', d: say.due(b.id, day).replace(/^to /, ''), photos: [] };
    if (!next) return { ...more, state: 'rest', key: key(['']), name: 'Nothing planned', d: '', photos: [] };
    const comes = say.planting(next.p, next.r);
    return { ...more, state: 'rest', key: key(['to plant', comes.name]), name: comes.full || comes.crop, crop: comes.crop, d: UI.day(from(next)), on: +from(next), photos: [comes.varietyId || root.LRFThumbs.varietyOf(comes.cropId)].filter(Boolean) };
  }
  /** Beds beside each other that say the same stand as one row. */
  function runs(list) {
    const out = [];
    for (const x of list) {
      const last = out[out.length - 1];
      if (last && last[0].key === x.key && last[0].state === x.state && last[0].lit === x.lit) last.push(x);
      else out.push([x]);
    }
    return out;
  }
  /** What stands at the end of a row: a word, and a day under it. Of several beds the first to plant, to pick or to close, and the last still picked. */
  function when(run) {
    const [x] = run, days = uniq(run.filter(x => x.d).sort((a, b) => a.on - b.on).map(x => x.d)), season = d => /season/i.test(d), first = days.length > 1 ? `from ${days[0]}` : days[0];
    if (x.asked) return x.asked;
    if (x.state === 'pick') return ['Picking', days.length ? `to ${days[days.length - 1]}` : ''];
    if (x.state === 'grow') return days.length ? ['Pick', first] : ['Growing', ''];
    if (x.state === 'open') return ['', !days.length ? '' : days.every(season) ? 'All season' : `Until ${days.find(d => !season(d))}${days.length > 1 ? ' or later' : ''}`];
    return days.length ? ['Plant', first] : ['', ''];
  }
  const numbers = run => {
    const [a, z] = [run[0].b, run[run.length - 1].b], of = b => b.number || '';
    return run.length > 1 ? `${of(a)}–${of(z)}` : of(a);
  };

  // ── its pieces ──
  const photo = ids => h('span.np-fm-photo', ids.map(id => root.LRFThumbs.pic(id)).filter(Boolean).slice(0, 2).map(src => h('img', { src, alt: '', draggable: 'false', decoding: 'sync' })));
  const sign = what => h('span.np-fm-sign', what);
  const plus = () => sign(Parts.icon('plus'));
  const plantKey = () => (App.crew ? null : h('span.np-fm-plant', 'Plant'));   // a helper's Map is to look at
  /** x: { beds: the ids it is about, number, pic, name, detail, word, day, key, state, on } */
  function row(x, press) {
    const el = h('button.np-fm-row', { type: 'button', onclick: press, dataset: { state: x.state || '', ...(x.beds && x.beds.length ? { bed: x.beds[0] } : {}) } }, x.number != null ? h('i', x.number.includes('–') ? { dataset: { run: '' } } : null, x.number) : null, x.pic, h('span', h('b', x.name), x.detail ? h('small', x.detail) : null),
      x.word || x.day ? h('em', x.word ? h('b', x.word) : null, x.day ? h('small', x.day) : null) : null, x.key || null);
    if (x.on != null) el.setAttribute('aria-pressed', String(!!x.on));
    el.beds = x.beds || [];
    return el;
  }
  /** Beds by their numbers: "3 and 4", "1 to 6 and 9". */
  function listed(beds) {
    const out = [];
    for (const word of beds.map(b => b.number || b.called).filter(Boolean)) {
      const last = out[out.length - 1];
      if (last && +word === last.to + 1) last.to = +word;
      else out.push({ from: word, to: +word });
    }
    const words = out.flatMap(({ from, to }) => (to > +from + 1 ? [`${from} to ${to}`] : to > +from ? [from, String(to)] : [from]));
    return words.length > 2 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words.join(' and ');
  }
  /** One crop with one date in several beds of a garden is one line: "Hill Garden 3 and 4". */
  function together(lines, lay) {
    const out = [];
    for (const x of lines) {
      const b = lay.bed(x.bed), same = out.find(o => ['name', 'word', 'day', 'detail', 'on'].every(k => o[k] === x[k]) && o.garden === b.garden);
      if (same) same.all.push(b);
      else out.push({ ...x, garden: b.garden, all: [b] });
    }
    return out.map(({ all, ...x }) => ({ ...x, beds: all.map(b => b.id), numbers: listed(inOrder({ beds: all })), several: all.length > 1 }));
  }
  /** What stands at the foot while something is planted or moved: a title, a line, and its keys. */
  function bar(keys, more) {
    const title = h('b'), note = h('small');
    return { parts: [h('header', h('p.np-answers', { role: 'status' }, title, note), more || null), h('div.np-keys', keys)], set(name, says) {
      title.textContent = name;
      note.textContent = says;
    } };
  }
  /** Drawn anew, what had the keyboard has it again. */
  function fill(host, parts) {
    const held = host.contains(document.activeElement) && document.activeElement, { bed, garden } = held ? held.dataset : {}, at = held ? [...host.querySelectorAll('button')].indexOf(held) : -1;
    host.replaceChildren(...parts.filter(Boolean));
    if (!held) return;
    const all = [...host.querySelectorAll('button')], to = all.find(b => (bed && b.dataset.bed === bed) || (garden && b.dataset.garden === garden)) || all[at];
    if (to) to.focus({ preventScroll: true });
  }

  class Farm {
    constructor(stage, { view, keys, tell }) {
      Object.assign(this, { stage, view, keys, tell, lay: null, say: null, now: null, picked: null, kind: '', all: false });
      this.tiles = h('div.np-fm-farm');
      this.words = h('header.np-fm-words');
      this.list = h('div.np-fm-list');
      this.sheet = h('div.np-fm-sheet', h('i.np-fm-grip', { 'aria-hidden': 'true' }), keys.three, this.words, this.list);
      this.el = h('div.np-fm', { tabindex: -1, 'aria-label': 'The farm' }, this.tiles, this.sheet);
      this.ground = h('div.np-fm', { hidden: true });
      stage.prepend(this.el, this.ground);
      new root.ResizeObserver(() => {
        if (this.wide !== stage.clientWidth) this.draw();
      }).observe(stage);
    }
    farm(lay, say) {
      Object.assign(this, { lay, say });
      if (!this.now) {
        this.draw();
        return;
      }
      const g = lay.room(this.now.garden.id);
      if (!g) {
        this.close(true);
        return;
      }
      this.now.garden = g;
      this.draw();
    }
    order() {
      return rows(this.lay.gardens).flat();
    }
    asks(kind) {
      this.kind = kind;
      this.draw();
      this.el.scrollTop = 0;
    }
    pick(id) {
      this.picked = id;
      this.marks();
    }
    marks() {
      if (this.now) for (const b of this.ground.querySelectorAll('[data-bed]')) b.toggleAttribute('data-on', this.picked != null && (b.beds || [b.dataset.bed]).includes(this.picked));
    }
    clear() {
      Object.assign(this, { now: null, picked: null, kind: '', all: false });
      this.shows();
    }
    // a computer keeps these for the hand of a mouse and for the room beside a card
    ready() {}
    forget() {}
    aside() {}
    drip() {}
    point() {}
    next(by) {
      const all = this.order(), i = all.findIndex(g => g.id === this.now.garden.id);
      return all[i + by] || null;
    }

    // ── from the farm to a garden, and back: its tile grows into its ground ──
    shows() {
      this.el.hidden = !!this.now;
      this.ground.hidden = !this.now;
    }
    tile(id) {
      return this.tiles.querySelector(`[data-garden="${CSS.escape(id)}"]`);
    }
    grow(el, from) {
      if (still() || !el || !from) return;
      const to = el.getBoundingClientRect();
      if (!to.width) return;
      el.animate([{ transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.4 }, { transformOrigin: '0 0', transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,.05,.12,1)' });
    }
    open(g, { plain } = {}) {
      const garden = this.lay.room(g.id) || g;
      if (this.now && this.now.garden.id === garden.id) return;
      const was = this.now, tile = !was && this.tile(garden.id), from = tile && tile.getBoundingClientRect(), after = was && this.order().findIndex(x => x.id === garden.id) > this.order().findIndex(x => x.id === was.garden.id);
      this.now = { garden, el: this.ground, beds: null, rows: null, ok: true, laid: { boxes: [] } };
      this.tell.opened(garden);
      this.draw();
      this.shows();
      this.ground.scrollTop = 0;
      if (!plain && !still()) {
        if (from) this.grow(this.now.beds, from);
        const parts = [...this.ground.children].filter(x => was || x !== this.now.beds);
        for (const x of parts) x.animate([{ opacity: 0, transform: was ? `translateX(${after ? 24 : -24}px)` : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
      this.tell.stands(this.now);
    }
    step(by) {
      const to = this.now && this.next(by);
      if (to) this.open(to);
    }
    close(plain) {
      const S = this.now, from = S && S.beds && S.beds.getBoundingClientRect();
      if (!S) return;
      this.now = null;
      this.picked = null;
      this.tell.closed(S);
      this.draw();
      this.shows();
      if (!plain) this.grow(this.tile(S.garden.id), from);
    }

    // ── what is drawn ──
    redraw() {
      this.draw();
    }
    draw() {
      if (!this.say || !this.lay || !Parts.onPhone()) return;   // it still stands behind a computer's Map, whose keys are not its own
      this.wide = this.stage.clientWidth;
      if (this.now) this.garden(this.now.garden);
      else this.farmed();
    }
    /** The beds that are lit: those of the list under the farm, or those that what is in hand asks for. */
    farmed() {
      const { say, lay, view } = this, { day, ask, front } = view, tool = this.tell.tool(), week = front ? null : say.inFront('week', day), open = front ? null : say.inFront('open', day);
      if (Year.is(ask) && !front && !tool) {
        this.keys.three.hidden = true;
        fill(this.words, []);
        Year.phone(this);
        return;
      }
      Year.phone(null);
      const kind = front ? '' : this.kind || (week.rows.length ? 'week' : 'open'), lit = front ? new Set([...front.lit, ...front.show]) : kind === 'week' ? week.show : open.lit, figures = !front && (ask === 'money' || ask === 'use'), care = !front && Care.is(ask);
      // with a crop in hand the gardens that can't take it only stand in the way of the list, until they are asked for
      const has = g => g.beds.some(b => lit.has(b.id)), few = tool && !this.all && lay.gardens.some(has);
      if (!tool) this.all = false;
      fill(this.tiles, rows(few ? lay.gardens.filter(has) : lay.gardens).flat().map(g => this.tiled(g, { day, ask, front }, lit, figures)));
      this.keys.three.hidden = !!front || care;
      for (const which of ['week', 'open']) this.keys[which].setAttribute('aria-pressed', String(kind === which));
      const offers = tool && tool.offers && tool.offers();
      fill(this.words, !front || tool ? [] : [h('p.np-answers', { role: 'status' }, h('b', front.title), h('small', front.note)), front.kind === 'crop' ? Parts.key('', this.tell.find, { icon: 'find', look: 'pale', label: 'Find another' }) : null, Parts.key('', this.tell.back, { icon: 'close', look: 'pale', label: 'Close' })]);
      if (care) {
        fill(this.words, [Care.words(ask), Parts.key('', () => root.LRFMapPage.setAsk('name'), { icon: 'close', look: 'pale', label: 'Close' })]);
        fill(this.list, Care.rows(ask, row, () => this.draw(), this.tell.tile));
        return;
      }
      if (view.playing) return;   // the season runs over the tiles alone: a list that changes ten times a second can't be read
      const lines = offers ? this.offered(offers) : front ? this.found(front) : kind === 'week' ? this.week(week) : this.opens(open);
      const none = offers ? 'No bed takes it on this day.' : kind === 'week' ? 'Nothing to plant or pick in these seven days.' : kind === 'open' ? 'No bed is open.' : '';
      fill(this.list, [...lines, !lines.length && none ? h('p.np-fm-none', none) : null, few ? Parts.key('Every garden', () => {
        this.all = true;
        this.draw();
        this.el.scrollTop = 0;
      }, { look: 'pale' }) : null]);
    }
    tiled(g, { day, ask, front }, lit, figures) {
      const { say, lay } = this, { spec } = say.garden(g, day, ask, front), room = (this.wide - 2 * SIDE - (COLUMNS - 1) * PAD) / COLUMNS - 2 * PAD, n = g.beds.filter(b => lit.has(b.id)).length;
      const at = new Map(spec.beds.map(b => [b.id, b])), small = g.kind === 'crates' ? spec.crops.slice(0, 6).map(c => [{ parts: [{ pick: c.picking > 0, grown: c.standing ? 0.55 : 0 }], more: c.more, lit: n > 0 }])
        : upTo(Math.min(g.beds.length, g.kind === 'towers' ? 6 : SMALL), inOrder(g)).map(list => list.map(b => ({ ...at.get(b.id), lit: lit.has(b.id) })));
      if (!front && Care.is(ask) && g.kind === 'beds') return h('button.np-fm-tile', { type: 'button', dataset: { garden: g.id, care: ask }, onclick: () => this.tell.tile(g) }, h('b', this.called(g, room)), Care.tile(g, inOrder(g).map(b => at.get(b.id)), ask));
      const care = !front && Care.is(ask), says = figures ? say.name(g, day, ask) : [], end = figures ? says[says.length - 1] : n && !care ? String(n) : '';
      return h('button.np-fm-tile', { type: 'button', dataset: { garden: g.id }, onclick: () => this.tell.tile(g) }, h('b', this.called(g, room)), h('span.np-fm-beds', small.map(list => {
        const b = list.find(x => x.lit) || list[0];
        return h('i', { style: { background: Draw.fill(toneOf(b)) }, dataset: b.lit || figures ? {} : { dim: '' } });
      }), end ? h('em', { dataset: figures ? { figure: '' } : {} }, end) : null), care ? Care.badge(g, ask) : null);
    }
    /** The longest of a garden's names that one line of this many pixels holds. */
    fits(g, room) {
      const says = this.lay.says(g);
      return says.find(t => Draw.width(t, 13, 600) * 0.98 <= room) || says.at(-1);
    }
    /** The garden's name as long as two lines of its tile hold it. */
    called(g, room) {
      const size = t => Draw.width(t, 13, 600) * 0.96, fits = name => {
        let lines = 1, line = '';
        for (const w of name.split(' ')) {
          const longer = line ? `${line} ${w}` : w;
          if (size(longer) <= room) line = longer;
          else if (size(w) > room || ++lines > 2) return false;
          else line = w;
        }
        return true;
      }, says = this.lay.says(g);
      return says.find(fits) || says[says.length - 1];
    }
    at(x) {
      return [x.garden.name, x.numbers].filter(Boolean).join(' ');
    }
    week(front) {
      const lines = front.rows.map(x => ({ bed: x.bed, planting: x.planting, pic: x.photo.varietyId, name: x.name, word: x.quiet.trim(), day: x.word }));
      return together(lines, this.lay).map(x => row({ ...x, pic: photo([x.pic]), detail: this.at(x), state: x.word === 'Last pick' ? 'pick' : '' }, e => this.tell.row(x.beds, x.planting, e)));
    }
    opens(front) {
      return front.rows.map(x => {
        const g = this.lay.room(x.garden);
        return row({ pic: sign(x.detail.split(' ')[0]), name: x.name, detail: x.quiet === 'all season' ? 'Open all season' : `Open ${x.quiet.replace('to ', 'until ')}`, key: plantKey(), state: 'open' }, () => this.tell.plant(g));
      });
    }
    /** A crop looked for, or what Successions would plant. */
    found(front) {
      const lines = (front.rows || []).map(x => {
        const b = this.lay.bed(x.bed), it = read(this.say, b, { day: this.view.day, ask: 'name', front: null }), [word, day] = x.word ? [x.quiet.trim(), x.word] : when([it]);
        return { bed: x.bed, pic: x.word ? [] : it.photos, name: x.word ? front.title : it.name, word, day, state: it.state };
      });
      return together(lines, this.lay).map(x => row({ ...x, pic: x.pic.length ? photo(x.pic) : plus(), detail: this.at(x) }, e => this.tell.row(x.beds, null, e)));
    }
    /** The beds that can take what is in hand, those of a garden that say the same in one line, which opens it. */
    offered(offers) {
      return together(offers, this.lay).map(x => {
        const [id] = x.beds, says = !x.numbers ? '' : x.several ? `Beds ${x.numbers}` : /^\d/.test(x.numbers) ? `Bed ${x.numbers}` : x.numbers;
        return row({ ...x, pic: x.on ? sign(Parts.icon('check')) : plus(), name: x.garden.name, detail: says && x.detail ? `${says}, ${x.detail[0].toLowerCase()}${x.detail.slice(1)}` : says || x.detail, state: 'offer' }, e => (x.several ? this.tell.tile(x.garden) : this.tell.press(id, e)));
      });
    }

    // ── a garden ──
    garden(g) {
      const { say, view } = this, { day } = view, on = E.dayDiff(say.dateOf[day], new Date()) ? ` on ${UI.day(say.dateOf[day])}` : '', tool = this.tell.tool(), S = this.now, press = id => e => this.tell.press(id, e);
      const to = [this.next(-1), this.next(1)], turns = h('div.np-fm-turn', to.map((x, i) => (x ? Parts.key(UI.own(this.short(x)), () => this.tell.next(i ? 1 : -1), { icon: i ? 'right' : 'left', look: 'white', label: x.name }) : h('span'))));
      let plot = null, body;
      if (g.kind === 'crates') {
        this.tell.headline(say.headline(g, day) + on);
        body = say.opened(g, day, view.ask).spec.rows.map(c => {
          const [a, b] = c.lines, [, word, d] = /^(Picking|Pick|From),? (.*)$/.exec(a) || [0, a, ''];
          return row({ beds: [c.id], pic: photo([c.photo].filter(Boolean)), name: c.crop, detail: c.sub, word: word === 'From' ? 'Plant' : word, day: d || b, state: c.hot ? 'pick' : 'grow' }, press(c.id));
        });
      } else {
        const list = inOrder(g).map(b => read(say, b, view)), bare = g.kind === 'towers' ? 0 : list.filter(x => say.isOpen(x.b.id, day)).length, n = g.beds.length, what = g.kind === 'towers' ? 'tower' : 'bed';
        this.tell.headline([`${n} ${what}${n === 1 ? '' : 's'}`, bare ? `${bare} empty` : ''].filter(Boolean).join(', ') + on);
        plot = this.plot(g, list, press);
        body = tool && tool.offers ? this.choices(list, tool, press) : g.kind === 'towers' ? this.towers(list, press) : runs(list).map(run => this.bed(run, press));
      }
      fill(this.ground, [plot, h('div.np-fm-body', body), turns]);
      S.beds = plot || this.ground.querySelector('.np-fm-body');
      S.laid.boxes = [...S.beds.children].map(b => [b.dataset.bed]);
      this.marks();
    }
    bed(run, press) {
      const [x] = run, [word, day] = when(run), many = x.name.split(', ').length > 2, beds = run.map(x => x.b.id), number = numbers(run);
      if (x.state === 'open') return row({ beds, number, pic: plus(), name: 'Open', detail: x.asked ? word : day, day: x.asked ? day : '', key: plantKey(), state: 'open' }, press(beds[0]));
      return row({ beds, number, pic: photo(uniq(run.flatMap(o => o.photos))), name: many ? x.crop : x.name, detail: many ? x.name : x.crop && x.crop !== x.name ? x.crop : '', word, day, state: x.state }, press(beds[0]));
    }
    /** With a crop in hand only the beds that take it have a line; the garden's strip still shows them all. */
    choices(list, tool, press) {
      const offers = new Map(tool.offers().map(o => [o.bed, o])), lines = list.filter(x => offers.has(x.b.id)).map(x => {
        const o = offers.get(x.b.id);
        return row({ ...o, beds: [x.b.id], number: x.b.number || '', pic: o.on ? sign(Parts.icon('check')) : x.photos.length ? photo(x.photos) : plus(), name: x.name, detail: o.detail || (x.crop !== x.name ? x.crop : ''), state: 'offer' }, press(x.b.id));
      });
      return lines.length ? lines : [h('p.np-fm-none', 'No bed here takes it on this day.')];
    }
    /** Towers by what grows in them: a grower looks for the lettuce, not for tower 14. */
    towers(list, press) {
      const kinds = new Map();
      for (const x of list) kinds.set(x.key + x.state, [...(kinds.get(x.key + x.state) || []), x]);
      return [...kinds.values()].sort((a, b) => b.length - a.length).map(run => {
        const [x] = run, [word, day] = when(run), beds = run.map(x => x.b.id);
        return row({ beds, pic: x.photos.length ? photo(x.photos) : plus(), name: x.name, detail: [x.crop && x.crop !== x.name ? x.crop : '', `${run.length} ${run.length === 1 ? 'tower' : 'towers'}`].filter(Boolean).join(', '), word, day, state: x.state }, press(beds[0]));
      });
    }
    /** The garden's own ground: every bed on its side and in its place, with its number and its photo. */
    plot(g, list, press) {
      const level = !!g.beds[0].level, towers = g.kind === 'towers', room = this.wide - 2 * SIDE - 2 * PAD, most = least => Math.max(1, Math.floor((room + BETWEEN) / (least + BETWEEN))), says = x => (towers ? `Tower ${x.b.bed.bed}` : x.b.number ? `Bed ${x.b.number}` : x.b.called);
      const bed = (x, style) => h('button', { type: 'button', 'aria-label': `${says(x)}, ${x.name}`, onclick: press(x.b.id), dataset: { bed: x.b.id, state: x.state, ...(x.lit ? {} : { dim: '' }) }, style: { ...style, background: Draw.fill(x.tone) } }, h('i', towers ? x.b.bed.bed : x.b.number || ''),
        towers ? null : x.state === 'open' ? h('span.np-fm-plus', Parts.icon('plus')) : x.photos.length ? photo(x.photos.slice(0, 1)) : null);
      const made = (lies, columns, beds) => h('div.np-fm-plot', { dataset: { lies }, style: { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } }, beds);
      if (level) {
        const X = Lay.ranks(g.beds.map(b => b.q[0]), 8), Y = Lay.ranks(g.beds.map(b => b.q[1]), 3);
        return made('level', X.count, list.map(x => bed(x, { gridColumn: X(x.b.q[0]) + 1, gridRow: Y(x.b.q[1]) + 1 })));
      }
      // the beds of every block stand in one line; a field with more than the screen's width holds goes on under it
      const line = towers ? Math.max(...uniq(g.beds.map(b => b.line)).map(n => g.beds.filter(b => b.line === n).length)) : list.length, each = Math.ceil(line / Math.ceil(line / most(towers ? TOWER : list.some(x => (x.b.number || '').length > 2) ? HUNDRED : BED)));
      return made(towers ? 'towers' : list.length > 3 * each ? 'many' : 'upright', each, list.map(x => bed(x)));
    }
    /** A garden's name for a key half as wide as the screen. */
    short(g) {
      const says = this.lay.says(g), room = (this.wide - 2 * SIDE - 12) / 2 - 60;
      return says.find(t => Draw.width(t, 15, 600) <= room) || says[says.length - 1];
    }
  }

  root.LRFMapFarm = { Farm, whole, bar };
})(window);
