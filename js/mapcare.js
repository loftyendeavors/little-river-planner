/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the Map says when it is asked about Water, Fertility or Health (#1723, #1844): which beds are short of water, which are behind on nitrogen, and
 * which are in trouble. All answer for today and for no other day: nobody knows the soil or the pests of a day to come.
 *
 * No figure is worked out here. How full a zone's soil is and when it runs dry is This week's (js/waterweekview.js); what a crop was fed
 * and should have been fed by now is js/cropfeed.js's; what was found, looked at and
 * sprayed is the pests' record and the farm walk's (js/pestspage.js, js/walklog.js). What is not known is never shown as fine: a bed without a figure
 * for its water or its nitrogen is drawn plain, and a bed nobody has looked at in two weeks is white.
 *
 *   LRFMapCare.is(ask)               is it one of the three questions?
 *   LRFMapCare.bed(b, ask)           what a bed of the Map says: { care: { look, level, dim }, ... } for js/mapdraw.js. look: 'hot' needs somebody now
 *   LRFMapCare.name(garden, ask)     what stands beside its name, the longest first; hot(garden, ask): in orange
 *   LRFMapCare.pointed(id, ask)      the bed under the pointer, in a few words; '' where there is nothing to say
 *   LRFMapCare.summary(ask)          { title, keys, note, marks, door }. marks: a card each, the worst first
 *   LRFMapCare.foot(ask, { close, redraw })    the foot of the Map on a computer
 *   LRFMapCare.tile(garden, beds, ask), badge(garden, ask), rows(ask, row, redraw, open), words(ask)     a garden's tile, the word on its corner, the list under the farm and its heading, on a phone
 *   LRFMapCare.pictures(ask)         the pictures of what was found, for the painter
 *   LRFMapCare.changed(ask)          has the answer changed since the foot or a phone's list last gave it? The soil dries and a keep out ends while the page is open
 *   LRFMapCare.leave()               no card is pressed any more
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Parts = root.LRFParts, App = root.LRFApp, E = root.LRFEngine, { h } = UI;
  const UNSEEN = 14;                 // days without a look after which nobody can say how a bed does
  const KEEPS = 20000, FRESH = 180;  // how long an answer is kept, in ms; how old the clocks' word may be, in seconds, for a valve that is open now
  const RAIN = 0.1;                  // inches: less does not wet the ground
  const ACRE = 43560;
  const TILE = 8;                    // beds a phone's tile has room to show
  const HOT = ['many', 'all', 'widespread'];   // how much of a bed has it, from which on somebody has to act now
  const MUCH = { few: 'a few', many: 'many', all: 'all over', patches: 'in patches', widespread: 'on most plants' };
  const is = ask => ask === 'water' || ask === 'fertility' || ask === 'health';
  const meters = ask => ask === 'water' || ask === 'fertility';   // each bed as full as it stands, not one shade
  const state = { only: '', told: '' };   // the card that is pressed; what the foot, or a phone's list, last said
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const lay = () => root.LRFMapPage.lay();
  const pests = () => root.LRFPestsPage;

  // ── words ──
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const weekday = (iso, style = 'long') => E.s2d(iso).toLocaleDateString('en-US', { weekday: style });
  const cap = words => words.charAt(0).toUpperCase() + words.slice(1);
  /** Beds as they are said: 1–4, 7. A bed with a name in place of a number is named. */
  function listed(beds) {
    const out = [];
    for (const b of beds) {
      const n = /^\d+$/.test(b.number) ? +b.number : NaN, last = out[out.length - 1];
      if (last && n === last[1] + 1) last[1] = n;
      else out.push([Number.isNaN(n) ? b.number || b.called : n, n]);
    }
    return out.map(([a, b]) => (typeof a !== 'number' || a === b ? `${a}` : `${a}–${b}`)).join(', ');
  }
  const inOrder = beds => beds.slice().sort((a, b) => (parseFloat(a.number) || 0) - (parseFloat(b.number) || 0));
  const nameOf = id => App.state.plan.gardens.find(g => g.id === id)?.name || '';
  const place = m => [m.garden, listed(m.beds)].filter(Boolean).join(' ');
  /** The beds of the Map that these ids are: ground alone, since towers and crates answer for themselves. */
  const bedsOf = ids => inOrder(ids.map(id => lay().bed(id)).filter(b => b && b.garden.kind === 'beds'));

  // ── water ──
  const blank = (title, note, door) => ({ title, note, door, marks: [], of: new Map(), names: new Map() });
  /** Its zones, each { id, row, garden, beds, level, now, at: the day it goes under its line or '', running }. */
  function readWater() {
    if (!App.feature('water')) return blank('Water Is Off', 'Switch on Irrigation and feed on your farm’s page to see it here');
    const Page = root.LRFWaterWeekView.page, read = root.LRFWaterView.clocksRead(), v = Page.look({ status: read.status, alerts: { items: [], tasks: [] }, waiting: !!root.LRFClimateView?.reading() });
    if (!v.zones.length) return blank('No Zone Is Set Up', 'A zone is the beds one valve waters', true);
    const zones = v.zones.map(z => {
      const { row } = z, m = { id: z.id, row, garden: nameOf(z.gardenId), gardenId: z.gardenId, beds: bedsOf(book().zones?.[z.id]?.beds || []), known: !!row.now, running: runs(read, row) };
      if (!m.known) return m;
      const { here, today } = Page.daysOf(v, z), dry = here.slice(Math.max(0, today)).find(d => d.pctFull < row.refill), level = row.now.level;
      const now = level < row.refill, at = now ? v.day : dry ? dry.date : '';
      return { ...m, week: here, today, level, now, at, tonight: !now && at === v.day, look: now ? 'hot' : at ? 'soon-water' : 'water' };
    });
    const known = zones.filter(z => z.known);
    const leaks = leaksNow();
    if (!known.length && !leaks.length) return blank(v.blind ? 'Can’t Tell Which Beds Are Dry' : 'No Figures Yet', v.blind ? Page.noForecast(v) || v.blind : v.zones[0].row.why[0]?.text || 'No zone’s soil is worked out yet', true);
    const under = z => z.level - z.row.refill, of = new Map(), names = new Map();
    // a bed on two valves is as dry as the drier of them
    for (const z of known) for (const b of z.beds) if (!of.has(b.id) || under(z) < under(of.get(b.id))) of.set(b.id, z);
    for (const g of lay().gardens) {
      const mine = zones.filter(z => z.beds.some(b => b.garden === g)), open = mine.find(z => z.running), first = mine.filter(z => z.at).sort(sooner)[0];
      const day = first && (first.now ? 'Now' : first.tonight ? 'Tonight' : weekday(first.at, 'short'));
      // a valve that is open does not hide another zone that is dry
      if (first?.now) names.set(g.id, { hot: true, words: ['Dry Now', 'Now'], badge: 'Now' });
      else if (open) names.set(g.id, { words: [`Watering, ${open.running} min left`, `Watering, ${open.running} min`, 'Watering'] });
      else if (first) names.set(g.id, { words: [`Dry ${day}`, day] });
      else if (mine.some(z => !z.known && z.beds.some(b => planted(b.id)))) names.set(g.id, { words: ['Can’t Tell'] });
    }
    for (const m of leaks) for (const g of new Set(m.beds.map(b => b.garden))) {
      const was = names.get(g.id), short = m.sure ? 'Leak' : 'Check';
      // a possible leak does not hide that a zone is dry
      if (!was?.leak && (m.sure || !was?.hot)) names.set(g.id, { hot: true, leak: true, words: [m.verdict, short], badge: short });
    }
    const dries = known.filter(z => z.at).sort(sooner), now = dries.filter(z => z.now), dry = now.length, bare = known.length < zones.length;
    const marks = [...leaks.filter(m => m.sure), ...now, ...leaks.filter(m => !m.sure), ...dries.filter(z => !z.now)];
    const sure = leaks.filter(m => m.sure).length, title = leaks.length ? [sure ? count(sure, 'Leak') : count(leaks.length, 'Possible Leak'), dry ? count(dry, 'Dry Zone') : ''].filter(Boolean).join(', ') : dry ? `${count(dry, 'Zone')} ${dry === 1 ? 'Needs' : 'Need'} Water` : bare ? `Can’t Tell for ${count(zones.length - known.length, 'Zone')}` : 'No Zone Is Dry';
    return { marks, of, names, title, keys: [['hot', 'Dry Now'], ['soon-water', 'Soon'], ['water', 'Wet'], ['none', bare ? 'Not Known' : 'No Valve']] };
  }
  /** The leaks the planner reads (js/waterview.js), on the bed a meter or the walk points to, or on all the beds of the valve. sure: found or likely. */
  const leaksNow = () => root.LRFWaterView.leaks().map(x => ({ ...x, id: `leak|${x.item.source}|${x.item.zoneIds.join()}`, leak: true, sure: x.item.verdict !== 'Possible', look: 'leak', garden: nameOf(x.item.gardenId), gardenId: x.item.gardenId,
    beds: bedsOf(x.item.bedId ? [x.item.bedId] : x.item.zoneIds.flatMap(id => book().zones?.[id]?.beds || [])) })).filter(m => m.beds.length).sort((a, b) => Number(b.sure) - Number(a.sure));
  const sooner = (a, b) => a.at.localeCompare(b.at) || Number(b.now) - Number(a.now) || a.level - b.level;
  /** The minutes a zone's open valve has left, by what its clock last said; 0: it is shut, or nobody has asked the clock lately. */
  function runs({ status, at }, row) {
    const age = (Date.now() - at) / 1000, clock = age < FRESH && (status?.controllers || []).find(c => c.name === row.clock), open = clock && (clock.zones || []).find(z => z.running && String(z.relay) === String(row.station));
    return open ? Math.max(0, Math.ceil(((open.left || 0) - age) / 60)) : 0;
  }
  const soon = z => (z.now ? 'Dry Now' : z.tonight ? 'Dry Tonight' : `Dry ${weekday(z.at, 'short')}`);
  const percent = z => `${Math.round(z.level)}%`;

  // ── fertility ──
  const FOR_NO = { target: 'no nitrogen target yet', record: 'no feeding written down', amount: 'fed, amount not known', bag: 'in bags, on your own recipe', container: 'in pots, on your own recipe', tower: 'in a tower, on your own recipe' };
  const behind = m => (m.look === 'hot' ? 'Feed Now' : 'Low');
  /** Its beds by what grows in them: a mark for each crop of a garden that is behind, over the beds that stand alike. */
  function readFertility() {
    if (!App.feature('water')) return blank('Feeding Is Off', 'Switch on Irrigation and feed on your farm’s page to see it here');
    const F = root.LRFCropFeed, eng = App.state.engine, today = App.today(), of = new Map(), names = new Map(), whys = new Map(), groups = new Map();
    let grown = 0, soil = 0;
    for (const id of new Set(lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds.map(b => b.bed.gardenId)))) {
      const garden = eng.plan.gardens.find(g => g.id === id), basis = root.LRFWaterFeed.bedBasis(eng, garden);
      let fed = null;
      for (const bed of eng.plan.beds.filter(b => b.gardenId === id && lay().bed(b.id))) {
        const crops = eng.cropsAt(bed.id, E.s2d(today));
        if (!crops.length) continue;
        grown++;
        const ground = F.growsIn(eng, bed);
        if (ground === 'soil') soil++;
        else {
          whys.set(bed.id, FOR_NO[ground] || FOR_NO.target);
          continue;
        }
        fed = fed || F.feedings(eng, book(), garden);
        for (const r of crops) {
          const p = r.planting, x = F.ofPlanting(eng, book(), p, today, { fed }), now = x ? F.dueNow(eng, p, today, x) : { look: 'unknown', why: 'record' };
          if (now.look === 'unknown') {
            whys.set(bed.id, FOR_NO[now.why]);
            continue;
          }
          // only beds that were fed alike, week for week, share a card
          const weeks = now.look === 'fed' ? [] : F.weeks(eng, p, today, x, { fed });
          const key = [id, p.cropId, now.look, Math.round(now.level * 100), Math.round(now.due), Math.round(now.have), x.goal.n, x.k.have === null ? '' : Math.round(x.k.have), x.organic, x.compost, now.atLeast, weeks.map(w => [w.due, w.fed].map(n => (n === null ? '' : Math.round(n))))].join('|');
          if (!groups.has(key)) groups.set(key, { id: key, garden: nameOf(id), gardenId: id, crop: eng.crop(p.cropId)?.name || '', ids: [], acres: 0, x, weeks, ...now, level: now.level * 100 });
          const m = groups.get(key), part = bed.l > 0 ? Math.min(1, r.len / bed.l) : 1;
          if (!m.ids.includes(bed.id)) m.ids.push(bed.id);
          m.acres += basis.areaOf(bed.id) * part / ACRE;
          // of two crops in a bed the one further behind is shown
          if (!of.has(bed.id) || F.soonest(m, of.get(bed.id)) < 0) of.set(bed.id, m);
        }
      }
    }
    // a bed with one crop on course and another that can't be told isn't known to be fed
    for (const id of whys.keys()) if (of.get(id)?.look === 'fed') of.delete(id);
    const all = [...groups.values()].map(m => ({ m, beds: bedsOf(m.ids) }));
    for (const { m, beds } of all) m.beds = beds;
    const marks = all.map(a => a.m).filter(m => m.look !== 'fed' && m.beds.length).sort(F.soonest), hot = marks.filter(m => m.look === 'hot').length;
    for (const g of lay().gardens) {
      const first = marks.find(m => m.beds.some(b => b.garden === g));
      if (first) names.set(g.id, first.look === 'hot' ? { hot: true, words: ['Feed Now', 'Now'], badge: 'Now' } : { words: ['Low'] });
    }
    const told = of.size, dark = soil - told;   // crops on a recipe of their own are not judged, so nothing is missing for them
    if (!grown) return { ...blank('Nothing Is Growing Today', 'Each bed shows here once its crop is in'), whys };
    if (!told) return { ...blank('No Bed Can Be Told Yet', 'It takes a crop with a nitrogen target and its feedings written down'), whys };
    return { marks, of, names, whys, title: hot ? `Feed ${count(hot, 'Place')} Now` : marks.length ? `${count(marks.length, 'Place')} ${marks.length === 1 ? 'Runs' : 'Run'} Low` : dark ? `Can’t Tell for ${count(dark, 'Bed')}` : 'No Bed Is Short',
      keys: [['hot', 'Feed Now'], ['low', 'Low'], ['fed', 'Fed'], ['none', grown > told ? 'Not Known' : 'Open']] };
  }

  // ── health ──
  const planted = id => App.state.engine.cropsAt(id, E.s2d(App.today())).length > 0;
  const later = (a, b) => (a.day !== b.day ? a.day > b.day : (Date.parse(a.at) || 0) > (Date.parse(b.at) || 0));
  /** Every find that has no end written down: the farm walk's as the walk itself asks after them, and those of the pests' record. */
  function findsOpen(rows, today) {
    const Log = root.LRFPestLog, walked = App.state.plan.gardens.filter(g => pests().named(g.id)).flatMap(g => root.LRFWalkLog.openFinds(book(), g.id, Log.plus(today, 1)).map(f => ({
      id: `${f.walk}|${f.find}`, day: f.lastDay || f.date, at: f.lastDay ? '' : f.row.at, since: f.date, code: f.code, level: f.severity, worse: f.lastAnswer === 'worse', better: f.lastAnswer === 'better', photos: f.row.photos || [],
      places: [{ gardenId: g.id, bedIds: [...new Set(f.places.map(x => x.bedId).filter(Boolean))] }] })));
    const own = rows.filter(r => r.kind === 'look' && !r.none && !r.walk && r.code && r.day <= today).map(r => ({ ...r, since: r.day, photos: r.photos || [] }));
    return [...walked, ...own].sort((a, b) => (later(a, b) ? -1 : later(b, a) ? 1 : 0));
  }
  /** When each bed was last looked at: a look at it or at its whole garden, or a farm walk that came to the page of new finds. */
  function looksAt(rows, today) {
    const last = new Map(), seen = (gardenId, ids, day) => {
      if (day > today) return;
      for (const id of ids.length ? ids : pests().bedsOf(gardenId)) if (!(last.get(id) >= day)) last.set(id, day);
    };
    for (const r of rows) if (r.kind === 'look') for (const p of r.places) seen(p.gardenId, p.bedIds, r.day);
    for (const w of root.LRFWalkLog.walks(book())) if (w.pages && (w.pages.new || w.pages.finish)) seen(w.gardenId, [], w.date);
    return last;
  }
  function readHealth() {
    const Page = pests(), Log = root.LRFPestLog, today = App.today(), now = Date.now(), eng = App.state.engine, names = new Map(), out = new Map();
    // who may not go in is said whatever is switched off: a switch makes no bed safe
    for (const x of Log.keepOut(book(), now)) for (const p of x.row.places) if (!out.has(p.gardenId)) out.set(p.gardenId, x);
    for (const g of lay().gardens) {
      const x = [g.id, ...(g.ids || [])].map(id => out.get(id)).find(Boolean);
      if (x) names.set(g.id, { hot: true, badge: 'Out', words: x.until === null ? ['Keep Out, Label Not Entered', 'Keep Out'] : [`Keep Out to ${hourOf(x.until, today)}`, 'Keep Out'] });
    }
    if (!Page.shown()) return { ...blank('Pests and Diseases Is Off', 'Switch it on on your farm’s page to see it here'), names };
    const rows = Page.record(), last = looksAt(rows, today), finds = findsOpen(rows, today), clean = rows.filter(r => r.kind === 'look' && r.none && r.day <= today), of = new Map(), had = new Set();
    /** A crop's trouble goes out with the crop: a find made on what is no longer in the bed is over. */
    const stands = (id, day) => {
      const then = eng.cropsAt(id, E.s2d(day)).map(r => r.planting.id), here = eng.cropsAt(id, E.s2d(today)).map(r => r.planting.id);
      return here.length > 0 && (!then.length || then.some(p => here.includes(p)));
    };
    const marks = finds.flatMap(f => f.places.map(p => {
      const ids = (p.bedIds.length ? p.bedIds : Page.bedsOf(p.gardenId)).filter(id => {
        const key = `${id}|${f.code}`, first = !had.has(key);   // a newer look at the same trouble says how it is now
        had.add(key);
        return first && stands(id, f.since) && !clean.some(c => (!c.code || c.code === f.code) && later(c, f) && Log.covers(c, p.gardenId, id));
      });
      if (!ids.length) return null;
      const bad = f.worse || (!f.better && HOT.includes(f.level)), own = f.photos.map(id => root.LRFThumbs.get(id)).find(Boolean), pic = own || Page.picOf(f.code);
      return { ...f, id: `${f.id}|${p.gardenId}`, gardenId: p.gardenId, garden: nameOf(p.gardenId), ids, beds: bedsOf(ids), bad, look: bad ? 'hot' : 'watch', pic, own: !!own, name: f.code === 'unknown' ? 'Not Named Yet' : cap(Page.problemName(f.code)), out: out.get(p.gardenId) };
    })).filter(Boolean).sort((a, b) => Number(b.bad) - Number(a.bad) || (a.again || '9').localeCompare(b.again || '9') || b.day.localeCompare(a.day));
    for (const m of marks) for (const b of m.beds) of.set(b.id, [...(of.get(b.id) || []), m]);
    const looks = new Map(), unseen = id => !last.has(id) || E.dayDiff(E.s2d(today), E.s2d(last.get(id))) >= UNSEEN;
    for (const g of lay().gardens.filter(g => g.kind === 'beds')) {
      const grown = g.beds.filter(b => planted(b.id));
      for (const b of grown) looks.set(b.id, of.has(b.id) ? of.get(b.id)[0].look : unseen(b.id) ? 'unseen' : 'fine');
      const days = grown.map(b => last.get(b.id) || '').sort();
      if (grown.length && !names.has(g.id) && days[0] && grown.every(b => looks.get(b.id) === 'unseen')) names.set(g.id, { words: [`Last Look ${UI.day(E.s2d(days.at(-1)))}`] });
    }
    const n = look => [...looks.values()].filter(x => x === look).length, bad = n('hot');
    return { marks, of, names, looks, note: looks.size && !last.size && !marks.length ? 'Write down a look, and its beds answer here' : '',
      title: !looks.size && !marks.length ? 'Nothing Is Growing Today' : !last.size && !marks.length ? 'No Bed Looked At Yet' : bad ? `${count(bad, 'Bed')} in Trouble` : 'No Bed in Trouble',
      keys: looks.size ? [['watch', `${n('watch')} Watch`], ['fine', `${n('fine')} Fine`], ['unseen', `${n('unseen')} Not Looked At`]] : null };
  }
  /** An hour, with its day where it is not today's: "8 am", "Tue 8 am". */
  function hourOf(ms, today) {
    const d = new Date(ms), at = d.toLocaleTimeString('en-US', { hour: 'numeric', ...(d.getMinutes() ? { minute: '2-digit' } : {}) }).toLowerCase(), iso = E.d2s(d), far = E.dayDiff(d, E.s2d(today)) > 6;
    return iso === today ? at : `${far ? UI.day(E.s2d(iso)) : weekday(iso, 'short')} ${at}`;
  }

  // ── what is read, kept for a moment: every bed and every name asks for it ──
  const kept = {};
  const markOf = x => JSON.stringify([x.title, x.note, x.keys, [...x.names], x.marks.map(m => [m.id, m.look, m.verdict, m.says, m.level, m.acres, m.at, m.day, m.out?.until, m.ids]), x.looks && [...x.looks], x.whys && [...x.whys], [...x.of].map(([id, z]) => [id, z.level ?? z.length])]);
  function read(ask) {
    const was = kept[ask], eng = App.state.engine, on = lay();
    if (!was || was.eng !== eng || was.lay !== on || Date.now() - was.when > KEEPS) kept[ask] = { eng, lay: on, when: Date.now(), x: { water: readWater, fertility: readFertility, health: readHealth }[ask]() };
    return kept[ask].x;
  }
  function changed(ask) {
    delete kept[ask];
    return markOf(read(ask)) !== state.told;
  }

  // ── a bed, and a garden's name ──
  const PLAIN = { state: 'rest', parts: [], crops: [], clash: false, care: { look: 'none' }, word: [''] };
  function bed(b, ask) {
    const x = read(ask), said = (care, photo, word) => ({ state: 'crop', crops: [], parts: [{ f0: 0, f1: 1, photos: photo ? [photo] : [], rows: [] }], clash: false, word: [word || ''], care });
    if (meters(ask)) {
      // a bed two crops share answers for the one whose card is pressed
      const z = (state.only && x.marks.find(m => m.id === state.only && !m.leak && m.beds.some(q => q.id === b.id))) || x.of.get(b.id);
      const leak = state.only && x.marks.find(m => m.id === state.only && m.leak), dim = leak ? !leak.beds.some(q => q.id === b.id) : !!state.only && state.only !== z?.id;
      return z ? said({ look: z.look, level: Math.max(0, Math.min(1, z.level / 100)), dim }) : PLAIN;
    }
    const mine = x.of.get(b.id) || [], look = x.looks?.get(b.id), m = state.only ? mine.find(f => f.id === state.only) : mine[0];
    if (!look) return PLAIN;
    return said({ look: m ? m.look : look, dim: !!state.only && !m }, m?.pic, m?.name);
  }
  const name = (g, ask) => read(ask).names.get(g.id)?.words || [];
  const leaking = (g, ask) => !!read(ask).names.get(g.id)?.leak;
  const hot = (g, ask) => !!read(ask).names.get(g.id)?.hot;
  function pointed(id, ask) {
    const x = read(ask), it = x.of.get(id);
    if (ask === 'water') return [it ? `${percent(it)} full` : '', it?.at ? soon(it).toLowerCase() : '', x.marks.find(m => m.leak && m.beds.some(b => b.id === id))?.verdict.toLowerCase()].filter(Boolean).join(', ');
    if (ask === 'fertility') return it ? `${it.atLeast ? 'at least ' : ''}${percent(it)} of the season’s nitrogen${it.atLeast ? ', an amount is missing' : it.look === 'fed' ? '' : `, ${UI.num(it.short, 0)} lb an acre behind`}` : x.whys?.get(id) || '';
    return it ? it.map(m => m.name).join(', ') : { unseen: 'not looked at in two weeks', fine: 'nothing found' }[x.looks?.get(id)] || '';
  }
  const pictures = ask => (ask === 'health' && lay() ? [...new Set(read(ask).marks.map(m => m.pic).filter(Boolean))] : []);

  // ── what a card opens ──
  const swatches = keys => (keys || []).map(([look, words]) => h('span.np-care-key', h('i', { dataset: { look } }), words));
  /** A bed in small, as full as it stands on the Map. */
  const tube = z => h('span.np-care-tube', { 'aria-hidden': 'true', dataset: { look: z.look }, style: { '--level': percent(z) } });
  const picture = m => h('span.np-care-pic', m.pic ? h('img', { src: m.pic, alt: '' }) : Parts.icon('find'));
  const openWater = z => () => {
    const { at } = root.LRFWaterWeekView.page;
    if (z) Object.assign(at, { pressed: z.id, sheet: Parts.onPhone() });
    root.LRFWaterView.openPart('This week');
  };
  function openedWater(z) {
    const { row } = z, D = root.LRFDosatrons, from = z.beds.map(b => D.sourceOf(book(), App.state.engine.bedOf(b.id))?.dosatron).find(Boolean), where = row.clock ? `${row.clock}${row.station ? `, valve ${row.station}` : ''}` : 'No clock';
    return h('section.np-care-open', { 'aria-label': place(z), dataset: { ask: 'water' } },
      h('header', h('p', h('b', place(z)), h('small', h('span', row.measured ? 'From its meter.' : 'Worked out, no meter.'), ' ', h('span', `Needs water below ${Math.round(row.refill)}%`))), h('p', { 'data-hot': z.now ? '' : null }, h('b', percent(z)), h('small', z.now ? 'Too Dry Now' : z.tonight ? 'Dry Tonight' : `Dry ${weekday(z.at)}`))),
      h('div.np-care-week', { style: { '--line': `${row.refill}%` } }, z.week.map((d, i) => {
        const level = i === z.today ? z.level : d.pctFull;
        return level == null ? h('span') : h('span', { 'data-gone': i < z.today ? '' : null, dataset: { look: level < row.refill ? 'hot' : 'water' }, style: { '--level': `${level}%` } }, h('b', `${Math.round(level)}%`));
      })),
      h('ol', z.week.map((d, i) => h('li', { 'aria-current': i === z.today ? 'date' : null }, h('b', i === z.today ? 'Today' : weekday(d.date, 'short')), h('small', { 'data-rain': d.rain >= RAIN ? '' : null }, d.rain >= RAIN ? 'Rain' : d.minutes ? `${Math.round(d.minutes)} min` : '–')))),
      h('footer', h('small', where, from ? [h('br'), `Fed by ${from.name}`] : null), Parts.key('Open Water', openWater(z), { look: 'go' })));
  }
  /** A crop's bed week by week, on its garden's ground: the pale part is what was due by each Sunday, and in it stands what was on. Under it, in pounds an acre, the week, the season and the potassium. */
  function openedFeed(m) {
    const F = root.LRFCropFeed, D = root.LRFDosatrons, eng = App.state.engine, from = m.beds.map(b => D.sourceOf(book(), eng.bedOf(b.id))?.dosatron).find(Boolean), lb = n => UI.num(n, 0), figure = (value, name) => h('li', h('b', value), h('small', name));
    const { x, weeks } = m, now = weeks.find(w => w.now), part = n => Math.max(0, Math.min(100, n / x.goal.n * 100)), here = m.short * m.acres, last = weeks.at(-1);
    // the month stands where it changes and on this week, so seven dates have room on a phone
    const date = (w, i) => w.now || !i || w.from.slice(5, 7) !== weeks[i - 1].from.slice(5, 7) ? UI.day(E.s2d(w.from)) : String(+w.from.slice(8));
    const left = [x.organic ? `Organic fertilizer counts at ${lb(F.FIRST_YEAR * 100)}% of its nitrogen.` : '', x.compost ? 'Compost’s nitrogen isn’t counted.' : '', x.k.goal && x.goal.provisional ? 'The potassium target is provisional.' : ''].filter(Boolean).join(' ');
    return h('section.np-care-open', { 'aria-label': `${m.crop}, ${place(m)}`, dataset: { ask: 'fertility' } },
      h('header', h('p', h('b', place(m)), h('small', `${m.crop}, lb an acre`)), h('p', { 'data-hot': m.look === 'hot' ? '' : null }, h('b', `${lb(m.short)} lb Behind`), h('small', m.look === 'hot' ? 'Feed Now' : 'Running Low'))),
      h('ol.np-care-weeks', weeks.map((w, i) => h('li', { 'aria-current': w.now ? 'date' : null, 'data-next': w.had === null && !w.now ? '' : null },
        h('i', { 'aria-hidden': 'true', dataset: { look: w.look || 'none' }, style: { '--level': `${part(w.had || 0)}%`, '--line': `${part(w.due)}%` } }, w === last ? h('small', { 'data-under': part(w.due) > 85 ? '' : null }, 'Due') : null),
        h('b', date(w, i)), h('small', w.fed === null ? '–' : `${lb(w.fed)} lb`)))),
      h('ul.np-care-figures', figure(now.fed === null ? 'Not Known' : `${lb(now.fed)} of ${lb(now.more)}`, 'This week (N)'), figure(`${lb(m.have)} of ${lb(x.goal.n)}`, 'This season (N)'),
        figure(x.k.have === null ? 'Not Known' : x.k.goal ? `${lb(x.k.have)} of ${lb(x.k.goal)}` : lb(x.k.have), 'Potassium (K₂O)')),
      left ? h('small', left) : null,
      h('footer', h('small', `${UI.num(here, here < 10 ? 1 : 0)} lb behind on ${m.beds.length === 1 ? 'this bed' : `these ${m.beds.length} beds`}`, from ? [h('br'), `Fed by ${from.name}`] : null), Parts.key('Open Feed', () => root.LRFWaterView.openPart('Feed'), { look: 'go' })));
  }
  function openedFind(m) {
    const Page = pests(), today = App.today(), days = E.dayDiff(E.s2d(today), E.s2d(m.since)), when = days < 7 && days > 1 ? weekday(m.since) : Page.dayWord(m.since), crop = Page.cropWords(m.ids, today, 1), until = m.out && m.out.until;
    return h('section.np-care-open', { 'aria-label': `${m.name}, ${place(m)}`, dataset: { ask: 'health' } }, m.pic ? h('img', { src: m.pic, alt: '' }) : null, m.pic && !m.own ? h('small.np-care-made', 'Illustration') : null,
      h('header', h('p', h('b', m.name), h('small', [place(m), crop.toLowerCase()].filter(Boolean).join(', ')))),
      h('ul', h('li', [`Found ${when}`, MUCH[m.level]].filter(Boolean).join(', ')), m.worse || m.better ? h('li', `${m.worse ? 'Worse' : 'Better'} ${Page.dayWord(m.day)}`) : null,
        m.out ? h('li', { 'data-hot': '' }, `Sprayed ${Page.dayWord(m.out.row.day)}. ${until ? `Keep out to ${hourOf(until, today)}` : 'Keep out until its label is entered'}`) : null, m.again ? h('li', h('b', `Look Again ${cap(again(m))}`)) : null),
      h('footer', Parts.key('Open Pests', () => root.LRFSowView.openPage('pests'), { look: 'pale' }), Parts.key('Record a Look', () => root.LRFPestForm.look({ places: [{ gardenId: m.gardenId, bedIds: m.ids }] }), { look: 'go' })));
  }
  /** A day to look again that has passed is today's work. */
  const again = m => pests().dayWord(m.again < App.today() ? App.today() : m.again);
  const opened = (ask, m) => (m.leak ? openedLeak : { water: openedWater, fertility: openedFeed, health: openedFind }[ask])(m);
  function openedLeak(m) {
    return h('section.np-care-open', { 'aria-label': `${m.verdict}, ${place(m)}`, dataset: { ask: 'leak' } },
      h('header', h('p', h('b', place(m)), h('small', m.says)), h('p', { 'data-leak': '' }, h('b', m.verdict))),
      m.chart(),
      h('footer', h('small', m.item.open ? 'Its inches aren’t counted while it’s open.' : 'Nothing is cut until it’s checked.'), Parts.key(m.item.open ? 'Open To Do' : 'Check It on the Walk', m.check, { look: 'go' })));
  }

  // ── a computer's foot ──
  const card = (ask, m, press) => h('button.np-care-card', { type: 'button', 'aria-pressed': String(state.only === m.id), dataset: { mark: m.id }, onclick: () => press(m) },
    m.leak ? [m.sign(), h('span', h('b', m.garden), h('small', { 'data-leak': '' }, [listed(m.beds), m.verdict].join(', ')))] : meters(ask) ? [tube(m), h('span', h('b', m.garden), h('small', { 'data-hot': m.look === 'hot' ? '' : null }, [listed(m.beds), ask === 'water' ? soon(m) : behind(m)].filter(Boolean).join(', '))), h('strong', percent(m), ask === 'fertility' ? h('small', 'of season') : null)]
      : [picture(m), h('span', h('b', m.name), h('small', { 'data-hot': m.out ? '' : null }, m.out ? `Keep out of ${m.garden}` : place(m)))]);
  const shut = () => document.querySelectorAll('.np-map > .np-care-open').forEach(el => el.remove());
  function foot(ask, { close, redraw }) {
    const x = read(ask);
    state.told = markOf(x);
    if (!x.marks.some(m => m.id === state.only)) state.only = '';
    const say = h('div.np-week-when.np-care-says', h('p', { role: 'status' }, h('b', x.title), h('small', x.keys ? swatches(x.keys) : x.note)));
    const cards = h('div.np-care-cards', { role: 'group', 'aria-label': 'Only these beds' }, x.marks.map(m => card(ask, m, press)), !x.marks.length && x.keys && x.note ? h('p', x.note) : null), end = Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' });
    end.classList.add('np-week-close');
    function press(m) {
      state.only = state.only === m.id ? '' : m.id;
      for (const el of cards.children) el.setAttribute('aria-pressed', String(el.dataset.mark === state.only));
      redraw();
      stand();
    }
    /** The pressed card's week or find, over its card and beside the garden it is about, never on it. */
    function stand() {
      shut();
      const m = x.marks.find(y => y.id === state.only), at = m && cards.querySelector('[aria-pressed="true"]'), page = at && at.closest('.np-map');
      if (!page) return;
      const el = opened(ask, m), a = at.getBoundingClientRect(), p = page.getBoundingClientRect(), boxes = m.beds.flatMap(b => b.garden.beds).map(b => root.LRFMapPage.boxOf(b.id)).filter(Boolean);
      page.append(el);
      const wide = el.offsetWidth, x0 = Math.min(...boxes.map(b => b.left)) - p.left, word = m.leak && root.LRFMapPage.view().names.get(m.beds[0].garden.id)?.el.querySelector('span'), x1 = Math.max(...boxes.map(b => b.right), word ? word.getBoundingClientRect().right : 0) - p.left;   // a house is narrower than its name with "Likely Leak"
      let left = a.left - p.left + a.width / 2 - wide / 2;
      if (boxes.length && left < x1 + 16 && left + wide > x0 - 16) left = x1 + 24 + wide < p.width - 24 ? x1 + 24 : x0 - 24 - wide;
      Object.assign(el.style, { left: `${Math.max(24, Math.min(left, p.width - wide - 24))}px`, bottom: `${p.bottom - a.top + 12}px` });
    }
    return { parts: [say, cards, x.door ? Parts.key('Open Water', openWater(), { look: 'white' }) : null, end].filter(Boolean), stand };
  }
  /** The leaks whose sign stands on the Map: each { id, beds, marker }, the pressed one alone while a card is pressed. */
  const signs = ask => (ask !== 'water' || Parts.onPhone() ? [] : read(ask).marks.filter(m => m.leak && (!state.only || state.only === m.id)));
  /** A leak's sign on the Map does what its card at the foot does. */
  const pressed = id => document.querySelector(`.np-care-card[data-mark="${CSS.escape(id)}"]`)?.click();
  function leave() {
    state.only = '';
    shut();
  }

  // ── a phone ──
  function tile(g, beds, ask) {
    const step = Math.ceil(beds.length / TILE), few = beds.filter((_, i) => i % step === 0);
    // of a long garden a share of its beds is shown, but never without the ones that need somebody
    const show = few.some(b => b.care?.look === 'hot') ? few : few.map((b, i) => beds.slice(i * step, (i + 1) * step).find(o => o.care?.look === 'hot') || b);
    return [h('span.np-fm-beds', show.map(({ care }) => h('i', { dataset: { look: care ? care.look : 'none' }, style: care?.level == null ? {} : { '--level': `${Math.max(3, Math.round(care.level * 100))}%` } }))), badge(g, ask)];
  }
  /** The word on the corner of a tile whose garden needs somebody now, or is not to be entered. */
  function badge(g, ask) {
    const word = read(ask).names.get(g.id)?.badge;
    return word ? h('span.np-care-fig', { 'data-leak': leaking(g, ask) ? '' : null }, word) : null;
  }
  function words(ask) {
    const x = read(ask);
    state.told = markOf(x);
    return h('p.np-answers', { role: 'status' }, h('b', x.title), h('small', x.keys ? swatches(x.keys) : x.note));
  }
  /** Its list: a line a mark, and under the pressed one what it opens. row(x, press): a line as js/mapfarm.js makes it. Above them the gardens
   *  that are not to be entered, each with its hour, whether or not anything was found there: a tile has no room to say until when. */
  function rows(ask, row, redraw, open) {
    const x = read(ask), out = ask === 'health' ? lay().gardens.filter(g => x.names.get(g.id)?.badge).map(g => {
      const el = row({ beds: [], pic: h('span.np-care-pic', Parts.icon('close')), name: g.name, detail: x.names.get(g.id).words[0] }, () => open(g));
      el.dataset.look = 'hot';
      return el;
    }) : [];
    return [...out, ...lines(ask, x, row, redraw)];
  }
  function lines(ask, x, row, redraw) {
    if (!x.marks.length) return x.door ? [Parts.key('Open Water', openWater(), { look: 'pale' })] : x.keys && x.note ? [h('p.np-fm-none', x.note)] : [];
    return x.marks.flatMap(m => {
      const on = state.only === m.id, line = m.leak ? { pic: m.sign(), name: place(m), detail: m.verdict, word: '', day: '' } : ask === 'water' ? { pic: tube(m), name: place(m), detail: m.now ? 'Too Dry Now' : m.tonight ? 'Dry Tonight' : `Dry ${weekday(m.at)}`, word: percent(m), day: '' }
        : ask === 'fertility' ? { pic: tube(m), name: place(m), detail: `${m.crop}, ${m.look === 'hot' ? 'feed now' : 'running low'}`, word: percent(m), day: 'of season' }
        : { pic: picture(m), name: m.name, detail: `${place(m)}${m.out ? ', keep out' : ''}`, word: m.again ? 'Look Again' : '', day: m.again ? cap(again(m)) : '' };
      const el = row({ beds: m.beds.map(b => b.id), ...line }, () => {
        state.only = on ? '' : m.id;
        redraw();
      });
      if (m.leak) el.dataset.look = 'leak';
      else if (m.look === 'hot' && meters(ask) || m.out) el.dataset.look = 'hot';
      el.setAttribute('aria-expanded', String(on));
      return on ? [el, opened(ask, m)] : [el];
    });
  }
  root.LRFMapCare = { is, bed, name, hot, leaking, signs, pressed, pointed, summary: read, foot, tile, badge, words, rows, pictures, changed, leave };
})(window);
