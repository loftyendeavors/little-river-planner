/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The page round the ground while the layout is edited: its head, the panel at the right, and the line under the ground.
 *
 * The panel says what is picked and gives its figures and keys; under them stands what is changed and not saved yet, a line for each change
 * with its own Undo, what the grower has to be asked about, and Cancel and Save. js/mapedit.js holds the draft and makes every change;
 * js/gardenmaker.js fills the panel while a garden is made. Lengths are said in feet, and a width or a path in inches, as a tape is read.
 *
 *   LRFLayoutPanel.open()       the page opens; draw(): it is said again from the draft as it stands
 *   LRFLayoutPanel.escape()     closes what is open over the page; false where nothing was
 *   LRFLayoutPanel.askLeave()   asks before what waits is left: 'save' | 'drop' | 'stay'
 *   LRFLayoutPanel.say(line)    { title, was }: a line of js/layoutdraft.js in words; named(ids): some spaces, by their numbers
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, M = root.LRFMap, Geo = root.LRFMapGeo, BL = root.LRFBedLines, Block = root.LRFGardenBlock, Parts = root.LRFParts, Edit = root.LRFMapEdit, T = Edit.tools, S = T.state;
  const { h, s, num, clear } = UI, { $ } = UI, { plural, ph, eng, plan, bedOf, gardenOf, kindOf, nameOf } = T;
  const Maker = () => root.LRFGardenMaker;
  const round2 = n => Math.round(n * 100) / 100;
  const inch = ft => `${num(ft * 12, 1)} in`;
  const inches = ft => (ft == null ? null : round2(ft * 12));
  // what stands open: the row that turns, the rest of what can be set, and a card under a key of the head or the foot
  const shown = { turn: false, more: false, card: '' };
  const wide = root.matchMedia('(min-width: 2400px)');

  // ── words ──
  const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
  const listed = words => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0] || '');
  /** Some numbers, the ones that follow each other as "13 to 15". */
  function numbers(all) {
    const runs = [];
    for (const n of all.map(Number).sort((a, b) => a - b)) {
      const run = runs.at(-1);
      if (run && run[1] === n - 1) run[1] = n;
      else runs.push([n, n]);
    }
    return listed(runs.map(([a, b]) => (a === b ? num(a) : b === a + 1 ? `${num(a)} and ${num(b)}` : `${num(a)} to ${num(b)}`)));
  }
  const NAMES = { bed: ['Bed', 'Beds'], tower: ['Tower', 'Towers'], containers: ['Group', 'Groups'], bench: ['Bench', 'Benches'] };
  /** Spaces of one garden by their numbers: "Beds 13 to 15". */
  function named(ids) {
    const beds = ids.map(bedOf).filter(Boolean), kinds = [...new Set(beds.map(kindOf))];
    if (!beds.length) return '';
    if (beds.length === 1) return nameOf(beds[0]);
    if (new Set(beds.map(b => b.gardenId)).size > 1) return plural(beds.length, 'bed');
    if (kinds.length > 1 || !beds.every(b => /^\d+$/.test(String(b.bed).trim()))) return beds.length > 4 ? plural(beds.length, 'space') : listed(beds.map(nameOf).sort(natural));
    return `${NAMES[kinds[0]][1]} ${numbers(beds.map(b => b.bed))}`;
  }
  /** The same inside a line. A bed's own name keeps its capital. */
  const within = ids => named(ids).replace(/^(Bed|Tower|Group|Bench)(?=s? \d|es \d)/, word => word.toLowerCase());
  const MEDIA = { soil: 'in soil', bag: 'in grow bags', container: 'in containers' };
  const GROWN = { personal: 'personal use', commercial: 'commercial' };
  /** One part of how a garden lies: what it is now, and what it was. */
  function partWords(p) {
    const mixed = 'several sizes';
    if (p.what === 'beds') return [p.now ? plural(p.now, p.unit) : 'taken out', p.now ? num(p.was) : plural(p.was, p.unit)];
    if (p.what === 'w' || p.what === 'l') {
      const [size, kind, other] = p.what === 'w' ? [inch, 'wide', 'widths'] : [Block.feet, 'long', 'lengths'], beds = p.ids ? within(p.ids) : 'beds';
      return [p.now == null ? `${beds} of other ${other}` : `${beds} ${p.ids ? 'made ' : ''}${size(p.now)} ${kind}`, p.was == null ? mixed : size(p.was)];
    }
    if (p.what === 'path') return [p.now == null ? 'other paths' : `${inch(p.now)} paths`, p.was == null ? mixed : inch(p.was)];
    if (p.what === 'pots') return p.now === p.was ? ['set out another way', ''] : [plural(p.now, 'container'), num(p.was)];
    if (p.what === 'fit') return [`drawn at ${num(p.now * 100, 1)}%`, `${num(p.was * 100, 1)}%`];
    if (p.what === 'turned') return [`turned ${num(Math.abs(p.by), 1)}° ${p.by < 0 ? 'left' : 'right'}`, ''];
    if (p.what === 'spots') return [`${plural(p.now, 'bed')} moved`, ''];
    if (p.what === 'ground') return [!p.now ? 'its ground drawn round its beds' : p.now.odd ? 'a ground of an odd shape' : `a ground of ${num(p.now.w, 1)} × ${num(p.now.l, 1)} ft`, p.was ? `${num(p.was.w, 1)} × ${num(p.was.l, 1)} ft` : ''];
    return ['moved', ''];
  }
  /** One line of what is changed. title: what it is now; was: what it was, or what comes with it. */
  function say(line) {
    const { what, name, now, was } = line, lie = parts => ({ title: `${name}, ${listed(parts.map(p => p[0]))}`, was: parts.some(p => p[1]) ? `${parts.map(p => p[1]).filter(Boolean).join(', ')} before` : '' });
    if (what === 'new') return { title: `${name}, ${plural(line.parts[0].now, line.parts[0].unit)}`, was: `A new garden${line.sqft ? `, ${num(line.sqft)} sq ft of beds` : ''}` };
    if (what === 'lie') return lie(line.parts.map(partWords));
    if (what === 'scale') return { title: `Another scale for the ${ph()}`, was: `${num(was, 3)} ft a pixel before` };
    if (what === 'farmtops') return { title: now == null ? 'Bed tops as wide as the beds' : `Bed tops ${num(now, 1)} in`, was: `${was == null ? 'As wide as the beds' : `${num(was, 1)} in`} before` };
    const whose = line.whole ? name : `${name}, ${within(line.ids)}`;
    if (what === 'names') return line.ids.length === 1 ? { title: `${name}, ${nameOf({ ...bedOf(line.ids[0]), bed: now })}`, was: `${was} before` } : { title: `${name}, ${plural(line.ids.length, 'bed')} with another number`, was: '' };
    if (what === 'media') return { title: `${whose} ${now == null && line.ids.length > 1 && was == null ? 'grown in something else' : MEDIA[now || 'soil']}`, was: `${MEDIA[was || 'soil'].replace(/^in /, '').replace(/^./, c => c.toUpperCase())} before` };
    if (what === 'tops') return { title: `${whose}, ${now == null ? 'bed top as every bed' : `bed top ${num(now, 1)} in`}`, was: `${was == null ? 'As every bed' : `${num(was, 1)} in`} before` };
    return { title: `${whose}, ${now ? GROWN[now] : line.whole ? GROWN.commercial : 'as its garden'}`, was: `${was ? GROWN[was].replace(/^./, c => c.toUpperCase()) : line.whole ? 'Commercial' : 'As its garden'} before` };
  }

  // ── parts of the panel ──
  const key = (words, press, { id, hook, ...look } = {}) => {
    const el = Parts.key(words, press, look);
    if (id) el.id = id;
    if (hook) el.dataset.hook = hook;
    return el;
  };
  const row = (name, ...held) => h('div.np-lay-row', h('span', name), held);
  const note = (text, hook) => h('p.np-lay-note', hook ? { dataset: { hook } } : {}, text);
  /** A figure with its minus and plus, typed as well. now() is read when a key is pressed, so a run of presses adds up. set(n) makes the change. */
  function figure(name, { id, unit, by, least, most, now, set, hint, start }) {
    const step = way => {
      const n = now() ?? start;
      if (n != null) set(Math.min(most, Math.max(least, round2((way > 0 ? Math.floor(n / by + 1e-6) : Math.ceil(n / by - 1e-6)) * by + way * by))));
    };
    return Parts.stepper(name, now(), unit, step, { least, most, open: start != null, typed: { id, hint, set: n => (n == null ? Edit.refresh() : set(n)) } });
  }
  /** A choice in one tray, each side with an id of its own. chosen: null where what is picked differs. */
  function sides(id, name, all, chosen, choose, data = {}) {
    const el = Parts.segment(name, all.map(([value, words]) => [value, words]), chosen, choose);
    el.id = id;
    Object.assign(el.dataset, data);
    [...el.children].forEach((b, i) => {
      b.dataset.value = all[i][0];
      if (all[i][2]) b.id = all[i][2];
    });
    return el;
  }
  const word = (id, value, set, name) => h('label.np-lay-word', h('input', { type: 'text', id, value, maxlength: 60, autocomplete: 'off', spellcheck: false, 'aria-label': name, onchange: e => set(e.target.value) }));
  const head = (title, small, close) => h('header.np-lay-title', h('p', h('b', title), small ? h('small', small) : null), close);
  const letGo = () => key('', () => Edit.pick([]), { id: 'leClose', icon: 'close', look: 'quiet', label: 'Let go of what is picked' });
  const same = (beds, of) => (beds.length && beds.every(b => +of(b) === +of(beds[0])) ? +of(beds[0]) : null);
  const soilOf = beds => beds.filter(b => kindOf(b) === 'bed');
  const picked = () => Edit.picked().map(bedOf).filter(Boolean);

  // ── what can be set of what is picked ──
  const { beds: COUNT, w: WIDE, l: LONG, path: PATH } = Block.LIMITS;
  const inchFigure = (name, id, limit, now, set) => figure(name, { id, unit: 'in', by: limit.by * 12, least: limit.least * 12, most: limit.most * 12, now: () => inches(now()), set: n => set(n / 12) });
  const widthRow = () => row('Width', inchFigure('Bed width', 'fLayW', WIDE, () => same(soilOf(picked()), b => b.w), n => Edit.resize('w', n)));
  function lengthRow() {
    const set = n => Edit.resize('l', n), el = figure('Bed length', { id: 'fLayL', unit: 'ft', ...LONG, now: () => same(soilOf(picked()), b => b.l), set }), offer = offered(), input = el.querySelector('input');
    if (offer) {
      // the length asked for elsewhere stands in the field, and is set only when the grower says so
      input.value = String(offer.l);
      input.dataset.proposed = String(offer.l);
      input.dispatchEvent(new Event('input'));
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && +input.value === offer.l) set(offer.l);
      });
    }
    return row('Length', el);
  }
  /** A length a fix under Loose ends asks for these beds, as long as they are the ones picked and have another. */
  function offered() {
    const offer = S.propose, beds = picked();
    return offer && beds.length === offer.ids.length && offer.ids.every(id => S.picked.includes(id)) && soilOf(beds).length === beds.length && same(beds, b => b.l) !== offer.l ? offer : null;
  }
  function offerBlock() {
    const offer = offered(), beds = picked(), l = same(beds, b => b.l), one = beds.length === 1;
    return offer && h('div.np-lay-ask', { id: 'leOffer' }, h('b', 'Not set yet'), h('p', `${offer.why ? `${offer.why.charAt(0).toUpperCase()}${offer.why.slice(1)}. ` : ''}${one ? 'The bed is' : 'The beds are'} ${l == null ? 'of several lengths' : Block.feet(l)} now.`),
      h('div', key(`Set ${one ? 'it' : `all ${beds.length}`} to ${num(offer.l, 1)} ft`, () => Edit.resize('l', offer.l), { id: 'leOfferSet', look: 'pale' }),
        key(one ? 'Leave it' : 'Leave them', () => {
          S.propose = null;
          Edit.refresh();
        }, { id: 'leOfferDrop', look: 'white' })));
  }
  const stepOf = beds => (beds.every(b => kindOf(b) === 'containers') ? 90 : 15);   // containers stand square to something, a bed lies as the ground does
  function turnRow() {
    const at = () => (M.shapeOf(S.picked[0]) || { rot: 0 }).rot, by = way => Edit.turnTo(at() + way * stepOf(picked()));
    return row('Turned', h('div.np-lay-turn', key('', () => by(-1), { icon: 'back', label: `Turn ${stepOf(picked())}° to the left`, hook: 'turn-left' }),
      Parts.figure('Turned', round2(Geo.turn(at())), '°', { id: 'leTurn', set: n => (n == null ? Edit.refresh() : Edit.turnTo(n)) }), key('', () => by(1), { icon: 'turn', label: `Turn ${stepOf(picked())}° to the right`, hook: 'turn-right' })));
  }
  const flip = name => () => {
    shown[name] = !shown[name];
    draw();
  };
  const turnKey = () => {
    const el = key('Turn', flip('turn'), { id: 'leTurnKey', icon: 'turn', on: shown.turn });
    el.setAttribute('aria-expanded', String(shown.turn));
    return el;
  };
  function grownIn(beds) {
    const choices = Edit.tools.mediaChoices(), kinds = [...new Set(beds.map(b => T.mediaOf(b)))], now = kinds.length === 1 ? kinds[0] : null;
    return beds.length && choices.length > 1 ? row('Grown in', sides('leMedia', 'Grown in', choices.map(([value, words, id]) => [value, words, id]), now, value => Edit.setMedia(value), { hook: 'bed-media', media: now || '' })) : null;
  }
  function grownFor(garden, beds) {
    const F = root.LRFForecast, uses = garden ? [garden.use === 'personal' ? 'personal' : 'commercial'] : [...new Set(beds.map(b => F.useOfBed(eng(), b).use))], now = uses.length === 1 ? uses[0] : null;
    const by = beds.length === 1 && !garden && F.useOfBed(eng(), beds[0]).by;
    return [row('Grown for', sides('leUse', 'Grown for', [['commercial', 'Commercial'], ['personal', 'Personal use']], now, use => T.setUse(garden ? 'garden' : 'bed', garden ? [garden.id] : beds.map(b => b.id), use), { scope: garden ? 'garden' : 'bed', use: now || '' })),
      by === 'garden' ? note(`As ${gardenOf(beds[0]).name || 'its garden'}, until you choose.`, 'use-said') : now === 'personal' ? note('Left out of the projected revenue.', 'use-said') : null];
  }
  /** Where the crops stand on the bed, in inches: every bed's, until a bed is given its own. */
  function topRow(soil) {
    const own = soil.some(b => b.topIn != null), now = () => same(soilOf(picked()), b => BL.topOf(b, eng()));
    return row('Bed top', own ? key('As every bed', () => Edit.setTop(null), { look: 'quiet', id: 'leTopClear' }) : null,
      figure('Bed top', { id: 'leTop', unit: 'in', by: 1, least: BL.MIN_TOP, most: Math.min(...soil.map(b => b.w * 12)), now, set: n => Edit.setTop(n) }));
  }
  const fitRow = garden => row(`Drawn on the ${ph()}`, figure(`Drawn on the ${ph()}`, { id: 'leDrawn', unit: '%', by: 1, least: 50, most: 200, now: () => round2(T.scaleOf(plan().gardens.find(g => g.id === garden.id)) * 100), set: n => Edit.drawAt(plan().gardens.find(g => g.id === garden.id), n) }));

  /** Six small pictures for lining up: three bars against a line. */
  function glyph(where) {
    const along = where[0] === 'v', at = where.length === 1 ? 9 : where[1] === '0' ? 2 : 16, bars = [[4, 10], [8, 6], [12, 13]];
    const g = s('svg.np-icon', { viewBox: '0 0 18 18', 'aria-hidden': 'true' });
    g.append(along ? s('path', { d: `M1 ${at}H17` }) : s('path', { d: `M${at} 1V17` }));
    bars.forEach(([, len], i) => {
      const from = where.length === 1 ? at - len / 2 : where[1] === '0' ? at + 1 : at - 1 - len;
      g.append(along ? s('rect', { x: 2.5 + i * 5, y: from, width: 3, height: len, rx: 1 }) : s('rect', { x: from, y: 2.5 + i * 5, width: len, height: 3, rx: 1 }));
    });
    return g;
  }
  const SIDES = [['u0', 'Left sides'], ['u', 'Middles, side to side'], ['u1', 'Right sides'], ['v0', 'Top ends'], ['v', 'Middles, end to end'], ['v1', 'Bottom ends']];
  /** Lining up what is picked, and the paths between. The figures here are what the three keys under them use. */
  function tidyPart() {
    const beds = picked(), t = Edit.typical(), k = eng() && M.feetPerPx() ? T.pxPerFt(beds[0]) : 1, frame = T.frameNow(), boxes = T.shapes(S.picked).map(o => Geo.box(o, frame));
    const between = Geo.pathsOf(boxes, 'u', 30 * k)[0], ends = Geo.pathsOf(boxes, 'v', 60 * k)[0];
    const top = Math.min(...boxes.map(b => b.v)), tall = Math.max(...boxes.map(b => b.v1 - b.v0)), level = boxes.filter(b => b.v - top < tall / 2).length;   // how many stand side by side: those level with the first one
    const field = (id, name, value, unit) => Parts.figure(name, value, unit, { id, set() {} }), path = field('lePath', 'Path between', inches(round2(between ? between / k : t.pathFt)), 'in'), cols = field('leCols', 'Side by side', level), gap = field('leEnd', 'Between rows', round2(ends ? ends / k : Math.max(t.pathFt, 3)), 'ft');
    const read = el => +el.querySelector('input').value;
    return h('section', { id: 'leTidy' }, row('Line up', h('div.np-lay-six', { role: 'group', 'aria-label': 'Line up' }, SIDES.map(([where, title]) => {
      const el = key('', () => Edit.lineUp(where), { label: title });
      el.title = title;
      el.dataset.align = where;
      el.append(glyph(where));
      return el;
    }))),
    row('Path between', path), row('Side by side', cols), row('Between rows', gap),
    h('div.np-lay-three', key('This path', () => Edit.spaceOut('u', read(path) / 12), { id: 'leSpread' }), key('Even paths', () => Edit.spaceOut('u', null), { id: 'leEven' }),
      key('In rows', () => Edit.inRows({ columns: read(cols), pathFt: read(path) / 12, endFt: read(gap) }), { id: 'leRows' })));
  }
  /** What is not needed every day, one press away; on a wide screen it stands open. */
  function more(name, build) {
    const open = shown.more || wide.matches, el = wide.matches ? null : key(name, flip('more'), { id: 'leMore', icon: open ? 'up' : 'down', look: 'quiet' });
    if (el) el.setAttribute('aria-expanded', String(open));
    return [el, open ? h('div.np-lay-more', build()) : null];
  }
  const takeOut = words => h('div.np-lay-end', key(words, () => Edit.remove(), { id: 'leRemove', look: 'quiet' }));
  function follows(beds) {
    const n = beds.reduce((sum, b) => sum + eng().plantingsIn(b.id).length, 0);
    return note(n ? `${plural(n, 'planting')} ${n === 1 ? 'follows' : 'follow'} ${beds.length === 1 ? 'it' : 'them'}. Moving and turning change nothing in the plan.` : 'Nothing is planted here this season.', 'layout-follow');
  }

  // ── what is picked ──
  /** A garden's own settings, on the Map: the one place for its name, kind, days open and frost. */
  function toSettings(id) {
    App.setView('map');
    root.LRFMapPage.settings(id);
  }
  function whole(garden) {
    const beds = picked(), soil = soilOf(beds), first = beds[0], live = () => T.rowOf(garden).filter(x => !x.out).length, WORD = { bed: 'Beds', tower: 'Towers', containers: 'Groups', bench: 'Benches' };
    const count = figure('Beds', { id: 'leCount', ...COUNT, now: live, set: n => Edit.setCount(garden, n) }), path = () => (T.pathOf(garden) || {}).ft ?? null;
    return [head(garden.name, '', letGo()),
      h('div.np-lay-grid', row(WORD[kindOf(first)], count), soil.length ? [lengthRow(), widthRow(), T.pathOf(garden) ? row('Path', inchFigure('Path', 'leRowPath', PATH, path, n => Edit.setRow(garden, { path: n }))) : null] : null),
      offerBlock(),
      h('div.np-lay-keys', { id: 'leActions' }, turnKey(), key('Copy', () => Edit.duplicate(), { id: 'leCopy', icon: 'copy' }),
        beds.every(b => /^\d+$/.test(String(b.bed).trim())) ? key('Number', () => Edit.numberInOrder(), { id: 'leNumber', icon: 'number' }) : null,
        key('Odd shape', () => Edit.setOdd(!S.odd), { id: 'leOdd', icon: 'odd', on: S.odd })),
      shown.turn ? turnRow() : null,
      ...(S.odd ? oddShape(garden, beds) : more('More about this garden', () => [grownIn(soil), grownFor(garden, beds), soil.length ? topRow(soil) : null, fitRow(garden), beds.length > 1 ? tidyPart() : null,
        h('button.np-lay-door', { type: 'button', id: 'leSettings', onclick: () => Edit.leave(() => toSettings(garden.id)) }, h('b', 'Name, kind, days open and frost'), Parts.icon('right')), follows(beds), takeOut('Take this garden out')]))];
  }
  /** The ground of a garden that is no plain rectangle round its beds: its size, or its outline traced on the photo. */
  function oddShape(garden, beds) {
    const box = T.groundBox(garden), k = T.groundK(garden), w = round2(box.W / k), l = round2(box.L / k), o = box.own && M.outlineOf(garden) ? garden.ground.outline : null;
    const groups = beds.filter(b => kindOf(b) === 'containers'), fit = box.own && groups.length === 1 ? T.potsOf(garden, groups[0]) : null, grid = fit && fit.count && !fit.tooMany ? T.groundGrid(garden, groups[0], fit) : null;
    const field = (id, name, value, side) => row(name, Parts.figure(name, value, 'ft', { id, set: n => (n == null ? Edit.refresh() : T.typeGround(garden, side, n)) }));
    const back = { ...garden };
    if (o) {
      back.ground = { ...garden.ground };
      delete back.ground.outline;
    }
    return [h('section', { id: 'leGround' },
      h('div.np-lay-grid', field('leGroundWIn', 'Ground across', w, 'w'), field('leGroundLIn', 'Ground along', l, 'l')),
      note(`${num(o ? Geo.outlineArea(o) : w * l)} sq ft. ${box.own ? 'The garden’s own ground: drag its grips or type a size. Beds and paths stay as they are.' : 'Measured round its beds. Drag a grip or type a size, and it has a ground of its own.'}`, 'ground-said'),
      o ? note(`Traced in ${num(o.length)} dots. Sides: ${Geo.outlineSides(o).map(x => num(x, 1)).join(', ')} ft`, 'outline-sides') : null,
      fit ? note(fit.tooMany ? 'More pots than can be counted. Use larger ones, or a smaller ground.' : fit.count ? `It holds ${plural(fit.count, 'pot')}, ${num(fit.columns)} side by side${grid && !grid.fits ? ', but set out as a rectangle they would cross the outline' : ''}.` : 'It holds none of these containers.', 'ground-pots') : null,
      h('div.np-lay-keys', key(o ? 'Trace it again' : 'Trace its outline', () => T.startTrace(garden), { id: 'leTrace', icon: 'pen', hook: 'outline-start' }),
        o ? key('A rectangle again', () => T.change(`${garden.name} back to a rectangle`, new Map(), [{ kind: 'garden', before: garden, after: back }]), { id: 'leUntrace', hook: 'outline-clear' }) : null,
        box.own ? key('Round its beds', () => T.setGround(garden, null, `Draw ${garden.name} round its spaces`), { id: 'leGroundClear', hook: 'ground-clear' }) : null,
        grid && grid.fits ? key(`Fill it with ${num(fit.count)}`, () => T.fillGround(garden, groups[0]), { id: 'leGroundFill', icon: 'crate', hook: 'ground-fill' }) : null))];
  }
  function one(bed) {
    const garden = gardenOf(bed), soil = soilOf([bed]), alone = T.wholeGarden();
    if (kindOf(bed) === 'containers') return pots(bed, garden, alone);
    return [head(nameOf(bed), garden.name || '', letGo()),
      row('Name or number', word('leBed', bed.bed, text => T.renameBed(bedOf(bed.id), text), 'Name or number')),
      soil.length ? h('div.np-lay-grid', widthRow(), lengthRow()) : null, offerBlock(),
      h('div.np-lay-keys', { id: 'leActions' }, turnKey(), key('Copy', () => Edit.duplicate(), { id: 'leCopy', icon: 'copy' }), key('Add the next', () => Edit.addNext(), { id: 'leAdd', icon: 'plus' }),
        alone ? key('Odd shape', () => Edit.setOdd(!S.odd), { id: 'leOdd', icon: 'odd', on: S.odd }) : key('Whole garden', () => Edit.pickGarden(bed.gardenId), { id: 'leWhole' })),
      shown.turn ? turnRow() : null,
      ...(alone && S.odd ? oddShape(garden, [bed]) : more('More about this bed', () => [grownIn(soil), grownFor(null, [bed]), soil.length ? topRow(soil) : null, alone ? fitRow(garden) : null, follows([bed]), takeOut(`Take out ${nameOf(bed).toLowerCase()}`)]))];
  }
  function several(beds) {
    const soil = soilOf(beds), gardens = [...new Set(beds.map(b => gardenOf(b).name))];
    return [head(soil.length === beds.length ? plural(beds.length, 'bed') : plural(beds.length, 'space'), gardens.length === 1 ? gardens[0] : `In ${plural(gardens.length, 'garden')}`, letGo()),
      soil.length ? h('div.np-lay-grid', widthRow(), lengthRow()) : null, offerBlock(),
      h('div.np-lay-keys', { id: 'leActions' }, turnKey(), key('Copy', () => Edit.duplicate(), { id: 'leCopy', icon: 'copy' }),
        gardens.length === 1 && beds.every(b => /^\d+$/.test(String(b.bed).trim())) ? key('Number', () => Edit.numberInOrder(), { id: 'leNumber', icon: 'number' }) : null,
        gardens.length === 1 ? key('Whole garden', () => Edit.pickGarden(beds[0].gardenId), { id: 'leWhole' }) : null),
      shown.turn ? turnRow() : null, tidyPart(),
      ...more('More about these beds', () => [grownIn(soil), grownFor(null, beds), soil.length ? topRow(soil) : null, follows(beds), takeOut('Take them out')])];
  }
  /** A group of pots or crates: a picture of it as it stands, what it is, and how its rows are set out. */
  function pots(bed, garden, alone) {
    const e = eng(), cells = M.cellsOf(bed.id) || { columns: 1, count: bed.count }, layout = bed.potLayout || {}, x = M.shapeOf(bed.id), [cw] = e.ctDims(e.ctOf(bed)), gap = +layout.gapFt || 0, net = +layout.netIn > 0 ? +layout.netIn : 36, aisle = Geo.aisleOf(layout);
    const most = Geo.acrossUnder(net / 12, cw, gap), across = Number.isInteger(layout.across) && layout.across > 0 ? layout.across : 0, broad = across ? across * cw + (across - 1) * gap : 0, dir = T.rowsOf(bed);
    const thing = /pot/i.test(String((e.ctOf(bed) || {}).name || '')) ? 'pot' : 'crate', short = T.shortOf(bed), set = patch => T.setGroup(bedOf(bed.id), patch);
    const typed = (id, name, value, unit, patch, hint) => row(name, Parts.figure(name, value, unit, { id, hint, set: n => (n == null && !hint ? Edit.refresh() : set(patch(n))) }));
    const choice = (id, name, options, value, choose) => row(name, h('label.np-lay-pick', h('select', { id, 'aria-label': name, onchange: ev => choose(ev.target.value) }, options.map(([v, words]) => h('option', { value: v, selected: v === value }, words))), Parts.icon('down')));
    const fit = most ? T.netFit(bed, most, aisle) : null, now = Math.max(1, Math.floor(+bed.count || 1)), aisles = [1.5, 2, 2.5, 3, 4];
    if (!aisles.includes(aisle)) aisles.push(aisle);
    return [head(nameOf(bed), garden.name || '', letGo()),
      h('div.np-lay-pots', { id: 'leForm', dataset: { hook: 'net-rows' } }, picture(bed, cells, across, thing),
        short.length ? h('p.np-lay-short', { dataset: { hook: 'net-short' } }, short.length === 1 ? `${short[0].name} ${num(short[0].n)} short` : `${plural(short.length, 'crop')} short of ${thing}s`) : null,
        h('div.np-lay-keys', { id: 'leActions' }, turnKey(), key('Copy', () => Edit.duplicate(), { id: 'leCopy', icon: 'copy' }), key('Add the next', () => Edit.addNext(), { id: 'leAdd', icon: 'plus' }),
          alone ? key('Odd shape', () => Edit.setOdd(!S.odd), { id: 'leOdd', icon: 'odd', on: S.odd }) : key('Whole garden', () => Edit.pickGarden(bed.gardenId), { id: 'leWhole' })),
        shown.turn && x && !x.round ? turnRow() : null,
        ...(alone && S.odd ? oddShape(garden, [bed]) : [
          row('Name', word('leBed', bed.bed, text => T.renameBed(bedOf(bed.id), text), 'Name')),
          choice('leCt', 'Container', (plan().containers || []).map(c => [c.id, c.name]), bed.ct, ct => set({ ct })),
          typed('leCount', 'How many', now, '', n => ({ count: n })),
          row('Rows run', sides('leRowsRun', 'Rows run', [['ns', 'North and south'], ['ew', 'East and west']], dir, to => {
            if (to !== dir) T.setRows(bedOf(bed.id), to, most, aisle);
          }, { hook: 'rows-run' })),
          typed('leAcross', `${thing === 'pot' ? 'Pots' : 'Crates'} across a net`, across || null, '', n => ({ across: n > 0 ? n : 0 }), 'no nets'),
          across ? null : typed('leColumns', 'Side by side', cells.columns, '', n => ({ columns: n })),
          typed('leNetIn', 'Net width', net, 'in', n => ({ netIn: n })),
          broad * 12 > net + 1e-6 ? note(`${num(across)} across is ${num(broad * 12, 1)} in: wider than the ${num(net)} in net.`, 'net-over') : !most ? note(`One ${thing} is wider than the ${num(net)} in net.`) : null,
          typed('leGap', 'Space in a row', gap, 'ft', n => ({ gapFt: n })),
          choice('leAisle', 'Aisle', aisles.sort((a, b) => a - b).map(v => [String(v), `${num(v, 1)} ft`]), String(aisle), v => set({ aisleFt: +v })),
          most ? h('div.np-lay-end', key(fit && fit.count !== now ? `Lay out under nets, ${num(now)} to ${num(fit.count)}` : 'Lay out under nets', () => T.layUnderNets(bedOf(bed.id), most, aisle), { id: 'leNetLay', icon: 'crate' })) : null,
          grownFor(null, [bed]), alone ? fitRow(garden) : null, follows([bed]), takeOut('Take this group out')]))];
  }
  /** The group's own grid, turned as it stands on the ground, each container in the color of the crop that stands in it on the plan's day. */
  function picture(bed, cells, across, thing) {
    const { grid } = cells, x = M.shapeOf(bed.id), rot = x ? x.rot : 0, a = rot * Math.PI / 180, inUse = new Map();
    if (!grid) return null;
    const e = eng(), seats = M.seatsOf(bed.id);
    for (const r of (e.bedStatus(bed, App.state.date) || {}).crops || []) for (const i of seats.get(r.planting.id) || []) inUse.set(i, e.cropColor(r.c));
    const W = grid.W, L = grid.L, bw = Math.abs(W * Math.cos(a)) + Math.abs(L * Math.sin(a)), bl = Math.abs(W * Math.sin(a)) + Math.abs(L * Math.cos(a)), pad = Math.max(cells.w, cells.l) * 0.6, g = s('g', { transform: `rotate(${rot})` });
    for (let i = 0; i < cells.count; i++) {
      const [gx, gy] = grid.pos(i), fill = inUse.get(i) || 'none', at = { x: -W / 2 + gx + cells.w * 0.05, y: -L / 2 + gy + cells.l * 0.05, width: cells.w * 0.9, height: cells.l * 0.9 }, free = inUse.has(i) ? '' : '.free';
      g.append(cells.round ? s('circle' + free, { cx: at.x + at.width / 2, cy: at.y + at.height / 2, r: at.width / 2, fill }) : s('rect' + free, { ...at, rx: Math.min(cells.w, cells.l) * 0.12, fill }));
    }
    return h('figure.np-lay-pic', s('svg', { viewBox: `${-bw / 2 - pad} ${-bl / 2 - pad} ${bw + 2 * pad} ${bl + 2 * pad}`, role: 'img', 'aria-label': `${plural(cells.count, thing)}, ${num(inUse.size)} in use` }, g),
      h('figcaption', h('b', plural(cells.count, thing)), h('small', `${across && grid.bands > 1 ? `${plural(grid.bands, 'row')} of ${num(grid.across)} across` : `${num(grid.columns)} by ${num(grid.rows)}`}, ${num(inUse.size)} in use`)));
  }

  // ── with nothing picked, and with a tool in hand ──
  function gardens() {
    const all = [...plan().gardens].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || natural(a.name, b.name)), rows = [];
    for (const g of all) {
      const own = T.inGarden(g.id);
      if (!own.length) continue;
      const soil = soilOf(own), others = own.length - soil.length, w = same(soil, b => b.w), l = same(soil, b => b.l), boxes = own.filter(b => kindOf(b) === 'containers').reduce((n, b) => n + (+b.count || 0), 0);
      const what = [soil.length ? `${plural(soil.length, 'bed')}${w && l ? `, ${inch(w)} by ${Block.feet(l)}` : ''}` : '', boxes ? plural(boxes, 'container') : others ? plural(others, 'tower') : ''].filter(Boolean).join(', ');
      rows.push(h('button.np-lay-garden.le-garden', { type: 'button', dataset: { garden: g.id }, onclick: e => {
        Edit.pickGarden(g.id, { add: e.shiftKey });
        M.fitSpaces(S.picked, true, 0.28);
      } }, h('b', g.name), h('small', what), own.some(b => !(M.shapeOf(b.id) || {}).placed) ? h('small', { dataset: { hook: 'not-placed' } }, `Not on the ${ph()} yet`) : null, Parts.icon('right')));
    }
    return [head('Your gardens', rows.length ? 'Press one here, or a bed on the ground' : 'None yet. Make the first one.'), h('div.np-lay-list', { id: 'leList' }, rows)];
  }
  function tape() {
    const t = S.tape, stop = key('', () => Edit.setTool('tape'), { id: 'leClose', icon: 'close', look: 'quiet', label: 'Stop measuring' });
    if (!t) return [head('Measure', '', stop), note(`Drag between two points on the ground. The distance is read in feet from the ${ph()}’s scale.`)];
    const real = Parts.figure('It really is', null, 'ft', { id: 'leReal', hint: '0', set() {} }), input = real.querySelector('input'), set = () => Edit.setScale(input.value);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') set();
    });
    return [head('Measure', '', stop), h('p.np-lay-led', { id: 'leMeasured' }, T.feetBetween(t)), note('Drag again to measure something else.'),
      h('section', { id: 'leScale' }, row('It really is', real, key('Set the scale', set, { id: 'leSetScale' })),
        note(`If you know what this line measures, a house or a bed you have taped, type it: every space is then drawn to that scale. Middles stay where they are on the ${ph()}. One pixel of it is ${num(M.feetPerPx(), 3)} ft now.`))];
  }
  function trace() {
    const garden = S.trace && plan().gardens.find(g => g.id === S.trace.gardenId), n = S.trace ? S.trace.pts.length : 0;
    return [head(garden ? garden.name : 'Outline', 'Its outline', key('', () => Edit.setTool('outline'), { id: 'leClose', icon: 'close', look: 'quiet', label: 'Stop tracing' })),
      h('p.np-lay-led', { dataset: { hook: 'trace-said' } }, plural(n, 'dot')), note(`Press the ground at each corner, and the first dot again to close it. Each side’s length is read in feet from the ${ph()}’s scale.`)];
  }

  // ── what is changed, and what has to be asked ──
  const crops = plantings => {
    const names = [...new Set(plantings.map(p => root.LRFMapSay.cropWord((eng().crop(p.cropId) || {}).name || 'a crop').toLowerCase()))];
    return names.length > 3 ? plural(names.length, 'crop') : listed(names);
  };
  const hold = ids => `${named(ids)} ${ids.length === 1 ? 'holds' : 'hold'}`;
  const said = day => `${UI.day(day)}${day.getFullYear() === App.planYear() ? '' : `, ${day.getFullYear()}`}`;
  const stay = ids => key(ids.length === 1 ? 'Keep the bed' : 'Keep the beds', () => Edit.keepBeds(ids), { look: 'white', hook: 'keep-beds' });
  /** Beds whose crop is sown: they stay, and the page says until when. */
  const heldBlock = x => h('div.np-lay-ask', { dataset: { hook: 'layout-held', garden: x.gardenId } }, h('b', `${hold(x.ids)} ${crops(x.plantings)}`),
    h('p', x.until === Infinity ? `Sown already, and ${x.ids.length === 1 ? 'the bed stays' : 'the beds stay'} as long as they stand.` : `Sown already. ${x.ids.length === 1 ? 'The bed stays' : 'The beds stay'} until the last pick on ${said(x.until)}.`), h('div', stay(x.ids)));
  /** The beds that plantings can go to, by garden: "South Field 3 and 4". */
  function whereTo(places) {
    const to = new Map();
    for (const { to: id } of places.values()) {
      const g = gardenOf(bedOf(id));
      to.set(g.name, (to.get(g.name) || new Set()).add(String(bedOf(id).bed)));
    }
    return listed([...to].map(([name, beds]) => `${name} ${[...beds].every(b => /^\d+$/.test(b)) ? numbers([...beds]) : listed([...beds].sort(natural))}`));
  }
  /** Beds with plantings not sown yet: they can go to other beds, where every one of them has a place. */
  function askBlock(x) {
    return h('div.np-lay-ask', { dataset: { hook: 'layout-ask', garden: x.gardenId } }, h('b', `${hold(x.ids)} ${crops(x.plantings)}, not sown yet`),
      h('p', x.places ? `There is room for ${x.plantings.length === 1 ? 'it' : 'all of them'} in ${whereTo(x.places)}, on the same days.` : `No open bed takes ${x.plantings.length === 1 ? 'it' : 'them'} as planned, so ${x.ids.length === 1 ? 'the bed stays' : 'the beds stay'}.`),
      h('div', x.places ? key('Move them there', () => Edit.moveThem(x.gardenId), { look: 'pale', hook: 'move-there' }) : null, stay(x.ids)));
  }
  /** Crops that were planned in beds taken out, are over by now, and were never recorded as sown: nothing says they grew, so they leave the season's figures. */
  function never() {
    const { engine, over } = S.now, all = over.flatMap(id => engine.plantingsIn(id)).filter(p => engine.offGround(p, engine.calc(p)));
    return all.length ? h('p.np-lay-worth', { dataset: { hook: 'layout-never' } }, `The ${crops(all)} planned there ${all.length === 1 ? 'was' : 'were'} never ticked as sown, so ${all.length === 1 ? 'it leaves' : 'they leave'} this season’s figures.`) : null;
  }
  /** What the change does to the season's projected revenue, where beds were made shorter or it differs. */
  function worth() {
    const was = App.state.engine, now = S.now.engine, sum = e => root.LRFForecast.kept(e).rows.reduce((n, r) => n + r.worth, 0), shorter = S.now.ops.some(o => o.kind === 'bed' && o.before && o.after && +o.after.l < +o.before.l);
    if (!S.now.ops.length) return null;
    const [a, b] = [sum(was), sum(now)], differs = Math.abs(a - b) >= 0.5;
    return shorter || differs ? h('p.np-lay-worth', { dataset: { hook: 'layout-worth' } }, differs ? `Projected revenue goes from ${UI.dollars(a)} to ${UI.dollars(b)}` : `Projected revenue stays ${UI.dollars(b)}`) : null;
  }
  function changes() {
    const { lines, held, ask, moved } = S.now;
    if (!lines.length && !S.notes.length) return null;
    return h('section.np-lay-changes', { id: 'leChanges' }, S.notes.map(text => h('p.np-lay-left', { role: 'status', dataset: { hook: 'layout-left' } }, text)),
      lines.length ? h('header', h('h3', 'Changed, not saved yet'), h('span', num(lines.length))) : null,
      lines.map(line => {
        const { title, was } = say(line), goes = line.what === 'lie' && moved.find(x => x.gardenId === line.gardenId);
        const words = h('p', h('b', title), was ? h('small', was) : null, goes ? h('small', { dataset: { hook: 'layout-goes' } }, `Moves ${crops(goes.plantings)} to ${whereTo(goes.places)}`) : null);
        return h('div.np-lay-change', { dataset: { change: line.key } }, words, Parts.key('Undo', () => Edit.revert(line.key), { label: `Undo: ${title}` }));
      }), held.map(heldBlock), ask.map(askBlock), never(), worth());
  }
  function foot() {
    const n = S.now.lines.filter(l => l.counts).length;
    if (!S.now.lines.length) return h('footer.np-lay-foot', key('Done', () => Edit.close(true), { id: 'leDone' }));
    return h('footer.np-lay-foot', key('Cancel', () => Edit.drop(), { id: 'leCancel' }), key(n ? `Save ${plural(n, 'change')}` : 'Nothing to save yet', () => Edit.save(), { id: 'leSave', look: 'go', shut: !n }));
  }

  // ── the head, and the line under the ground ──
  const HOW = [['Press', 'a bed to pick it, a garden’s name for all of it'], ['Shift', 'press to pick more, drag to pick a box'], ['Drag', 'what is picked to move it. It lines up with its neighbors and keeps their path'], ['Alt', 'drag to leave it and move a copy'], ['Ctrl', 'drag freely, with no lining up'],
    ['Arrows', 'move it half a foot; with Shift 5 ft, with Alt a tenth'], ['Delete', 'takes out what is picked'], ['Save', 'nothing changes in the plan until then. Plantings stay with their beds']];
  // the keys of the head and the line under the ground stand from the start; what they read is brought up to the draft (figures)
  const keys = {};
  const flipCard = name => () => {
    shown.card = shown.card === name ? '' : name;
    cards();
    const first = shown.card && $(name).querySelector('button, input');
    if (first) first.focus({ preventScroll: true });
  };
  function dress() {
    const help = UI.help('Nothing changes in the plan until you save.', null, HOW, { id: 'leHelp', label: 'How Edit layout works', hook: 'layout-help', card: { hook: 'layout-help-card' } });
    keys.make = key('Make a garden', () => Edit.setTool('make'), { id: 'leNew', icon: 'plus', look: 'white' });
    keys.tape = key('Measure', () => Edit.setTool('tape'), { id: 'leTape', icon: 'ruler', look: 'white' });
    keys.picture = key('Picture', flipCard('layoutPicture'), { id: 'lePicture', icon: 'photo', look: 'white' });
    const head = Parts.head('Edit layout', { keys: [keys.make, keys.tape, h('div.np-print', keys.picture, $('layoutPicture'))] });
    head.querySelector('h1').after(help);
    $('layoutHead').replaceWith(head);
    keys.tops = h('button.np-lay-tops', { type: 'button', id: 'leTops', onclick: flipCard('layoutTops') }, h('span', 'Bed tops'), h('b'));
    $('layoutFoot').append(h('b', 'Your ground'), h('p', { id: 'leFigures', dataset: { hook: 'layout-figures' } }), h('div.np-print', keys.tops, h('div.np-pop.np-lay-up', { id: 'layoutTops', hidden: true })));
    root.addEventListener('pointerdown', e => {
      if (shown.card && !e.target.closest('.np-print')) escape();
    });
  }
  function cards() {
    for (const [id, el] of [['layoutPicture', keys.picture], ['layoutTops', keys.tops]]) {
      $(id).hidden = shown.card !== id;
      el.setAttribute('aria-expanded', String(shown.card === id));
    }
  }
  function escape() {
    const help = $('leHelp');
    if (help.getAttribute('aria-expanded') === 'true') {
      help.click();
      help.focus({ preventScroll: true });
      return true;
    }
    if (!shown.card) return false;
    const from = shown.card === 'layoutTops' ? keys.tops : keys.picture, inside = $(shown.card).contains(document.activeElement);
    shown.card = '';
    cards();
    if (inside) from.focus({ preventScroll: true });
    return true;
  }
  /** What the ground comes to, and the width the crops stand on, for the whole farm. */
  function figures() {
    const beds = M.spaces().map(bedOf).filter(Boolean), soil = soilOf(beds), top = T.farmTop(), others = beds.length - soil.length;
    $('leFigures').replaceChildren(...[plural(new Set(beds.map(b => b.gardenId)).size, 'garden'), soil.length ? plural(soil.length, 'bed') : '', others ? `${plural(others, 'other space')}` : '', soil.length ? `${num(soil.reduce((n, b) => n + b.w * b.l, 0))} sq ft of beds` : ''].filter(Boolean).map(text => h('span', text)));
    keys.tops.parentNode.hidden = !soil.length;
    if (!soil.length && shown.card === 'layoutTops') shown.card = '';
    keys.tops.lastChild.textContent = top == null ? 'as wide as the bed' : `${num(top, 1)} in`;
    keys.make.setAttribute('aria-pressed', String(S.tool === 'make'));
    keys.tape.setAttribute('aria-pressed', String(S.tool === 'tape'));
    refill($('layoutTops'), [h('p', 'The width the crops stand on. A bed can have its own.'),
      figure('Every bed top', { id: 'leTopFarm', unit: 'in', by: 1, least: BL.MIN_TOP, most: BL.MAX_TOP, hint: 'as the bed', start: Edit.typical().bedFt * 12, now: () => T.farmTop() ?? null, set: n => Edit.setFarmTop(n) }),
      top == null ? null : key('As wide as the bed', () => Edit.setFarmTop(null), { id: 'leTopFarmClear' })]);
    cards();
  }

  // ── drawing ──
  /** New contents, with the keyboard and the roll of the page where they were. */
  function refill(el, parts) {
    const at = el.contains(document.activeElement) ? document.activeElement : null, name = at && (at.id ? `#${CSS.escape(at.id)}` : at.getAttribute('aria-label') ? `[aria-label="${CSS.escape(at.getAttribute('aria-label'))}"]` : ''), typing = at && at.tagName === 'INPUT' && at.type === 'text' ? [at.value, at.selectionStart, at.selectionEnd] : null;
    clear(el).append(...parts.flat(3).filter(Boolean));
    const next = name && el.querySelector(name);
    if (!next) return;
    next.focus({ preventScroll: true });
    if (typing && next.value === typing[0]) next.setSelectionRange(typing[1], typing[2]);
  }
  // A figure that was typed is taken as the next key goes down. The panel waits with what it then says until that key is let go, or the press would be lost.
  let pressing = false, late = false;
  function draw() {
    if (pressing) {
      late = true;
      return;
    }
    const panel = $('layoutPanel');
    if (!S.on) {
      clear(panel);
      return;
    }
    figures();
    if (S.tool === 'make') {
      Maker().draw(panel);
      return;
    }
    const body = panel.querySelector('.np-lay-body'), roll = body ? body.scrollTop : 0, beds = picked();
    const parts = S.tool === 'tape' ? tape() : S.tool === 'outline' ? trace() : !beds.length ? gardens() : beds.length === 1 ? one(beds[0]) : T.wholeGarden() ? whole(T.wholeGarden()) : several(beds);
    refill(panel, [h('div.np-lay-body', parts.flat(3).filter(Boolean), changes()), foot()]);
    panel.querySelector('.np-lay-body').scrollTop = roll;
  }
  function open() {
    Object.assign(shown, { turn: false, more: false, card: '' });
    late = pressing = false;
  }
  /** One field of what is picked, brought into view and in hand, also where it stands with the rest that is a press away. */
  function show(id) {
    if (!$(id) && !shown.more) {
      shown.more = true;
      draw();
    }
    const el = $(id), into = el && (el.matches('input') ? el : el.querySelector('[aria-pressed="true"], button'));
    if (!into) return;
    into.focus();
    if (into.select) into.select();
    into.scrollIntoView({ block: 'nearest' });
  }

  /** Leaving with changes waiting: one question, three answers. On a phone the garden has no place yet, so it can't be saved from here. */
  function askLeave(phone) {
    const n = S.on ? S.now.lines.length : 0, making = Maker().waiting(), save = making && !n ? `Keep ${Maker().name()}` : 'Save them';
    return new Promise(resolve => {
      const done = how => {
        dialog.close();
        dialog.remove();
        resolve(how);
      };
      const dialog = h('dialog.dialog.np.np-lay-leave', { id: 'leLeave', 'aria-labelledby': 'leLeaveTitle', oncancel: e => {
        e.preventDefault();
        done('stay');
      } }, h('h3', { id: 'leLeaveTitle' }, making && !n ? `${Maker().name()} isn’t kept yet` : n === 1 ? 'One change isn’t saved yet' : `${num(n)} changes aren’t saved yet`), h('p', 'Nothing is in the plan until you save it.'),
      h('div', key('Stay here', () => done('stay'), { hook: 'leave-stay' }), key('Leave without saving', () => done('drop'), { hook: 'leave-drop' }), phone ? null : key(n === 1 && !making ? 'Save it' : save, () => done('save'), { look: 'go', hook: 'leave-save' })));
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector('button:last-of-type').focus();
    });
  }

  dress();
  const panel = $('layoutPanel');
  panel.addEventListener('pointerdown', () => {
    pressing = true;
  }, true);
  const letUp = () => root.setTimeout(() => {   // after the click the press ends in
    pressing = false;
    if (late) {
      late = false;
      draw();
    }
  });
  root.addEventListener('pointerup', letUp, true);
  root.addEventListener('pointercancel', letUp, true);
  wide.addEventListener('change', () => draw());

  root.LRFLayoutPanel = { open, show, draw, escape, askLeave, say, named, key, figure, inchFigure, row, note, refill };
})(window);
