/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout's figure for a crop that is missing one: what it is, where it comes from, and what it would move. Rules only, nothing drawn.
 *
 * An offer is a sentence about the plan and never part of it. Nothing here writes: `keepOps`, `refuseOps` and the like give the steps that the
 * page saves when the grower presses. So no date, seed count, watering or forecast can count a figure nobody has taken.
 *
 * Three figures are offered: the days in the nursery, the season and the drip lines. What was counted, weighed or read, a price, a yield,
 * a label's figure and a set point are never offered: a guess there would be read as something that happened.
 *
 * Where a figure may come from, best first:
 *   1. days the farm typed for the crop's own varieties, where they agree
 *   2. the crop's closest relatives, those that share its word: figures typed on this farm before the crop list's, and only where all agree
 *   3. the saved page of the seller, for the varieties planted, where one sentence says it outright
 * Where a relative and a page disagree both are named, and `sure` is false: such a figure is never taken with others in one press.
 *
 * What the grower answered is in the plan, at settings.scoutGaps: `<crop>|<field>` holds { no: figure } for one refused and
 * { took, from, short, day } for one kept, and `ask|<field>` whether to go on offering that kind ('on', 'off'). A key to an answer, so that
 * two devices are joined answer by answer.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./cropdata.js'));
  else root.LRFGaps = factory(root.LRFEngine, root.LRFCropData);
})(typeof self !== 'undefined' ? self : this, function (E, D) {
  'use strict';
  const FIELDS = ['nursery', 'season', 'drip'];
  const NAME = { nursery: 'nursery days', season: 'seasons', drip: 'drip lines' };
  const MOST_DAYS = 120;   // no seedling of a market crop stands longer in a tray
  const LEAST_WEEKS = 2;   // and none is ready to plant out sooner

  // ───────────────────────── relatives ─────────────────────────
  // A word that names no crop, and crops that share a word with one they do not grow like
  const NO_WORD = new Set(['mix', 'green', 'flower', 'herb', 'bulb', 'plant', 'root', 'grass', 'seed', 'lily', 'berry', 'crop']);
  const APART = /\b(sweet ?potato|sweet pea|black[- ]eyed pea|fava bean|broad bean|(malabar|new zealand|water) spinach|jerusalem artichoke)/i;
  /** The word a crop goes by: "tomato" for Tomatoes (Grape), "pepper" for Seasoning Pepper. */
  function wordOf(c) {
    const name = String(c.name || '').replace(/\(.*$/, '').split(',')[0].trim();
    const apart = APART.exec(name);
    if (apart) return apart[1].toLowerCase();
    const word = (name.toLowerCase().match(/[a-z]+$/) || [''])[0].replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/([^s])s$/, '$1');
    return NO_WORD.has(word) ? '' : word;
  }
  /** The crops that share its word. Of two families it is another crop, whatever it is called. */
  function kinOf(eng, c) {
    const word = wordOf(c), family = x => String(x.family || '').trim().toLowerCase();
    if (!word) return [];
    return eng.crops().filter(x => x.id !== c.id && !x.micro && !eng.isCoverCrop(x) && wordOf(x) === word && (!family(x) || !family(c) || family(x) === family(c)));
  }

  // ───────────────────────── a seller's page ─────────────────────────
  // "4 to 6 weeks before planting out" counts only where its sentence speaks of sowing: a page also gives weeks for hardening off, for chilling
  // the seed, for feeding and for the bed. "Start" alone says nothing: it is as often hardening off that starts. Nor does "seeds": they are chilled too.
  const SOWN = /\bsow\w*|\bstart(?:s|ed|ing)?\s+(?:seeds?|transplants|plants|indoors|inside)\b/i;
  const OTHER = /\b(?:harden|cultivat|till|fertili[sz]|compost|amend|prepar|solari[sz]|cover crop|pot(?:ted)? up|water|stratif|chill|refrigerat|fridge|freez|cold(?! frame)|moist|soak|scarif)/i, ENDS = /[.!;](?=\s)/;
  const WEEKS = /(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s*weeks?\s+(?:before|prior\s+to)\s+(?:planting|transplanting|setting|moving)\b/gi;
  const AFTER_FROST = /after (?:(?:all|the|any) )*(?:danger of (?:a )?frost|(?:last|final|spring) (?:spring )?frost)/i;
  const EARLY = /as (?:early|soon) as (?:the )?(?:soil|ground) can be worked/i;
  // A page for a hardy crop may still say "after danger of frost" of its direct sowing: one that speaks of cold or cool weather too says no season
  const HARDY = /cold[- ](?:hardy|toleran)|frost[- ]toleran|cool[- ](?:weather|season|warm)|hardy annual|hardiness zones: biennial|in early spring/i;
  /**
   * Is the span at `m` the time from sowing? The words before it in its sentence say, from `from` on, and where they speak of neither, those
   * after it. Any word on other work rules it out. Null: no word says.
   */
  function ofSowing(page, m, from) {
    for (const said of [page.slice(from, m.index).split(ENDS).at(-1), page.slice(m.index + m[0].length).split(ENDS)[0]]) {
      if (OTHER.test(said)) return false;
      if (SOWN.test(said)) return true;
    }
    return null;
  }
  /** What one page says outright: weeks: [least, most] from sowing to planting out, season: 'warm' or 'cool'. Null where it doesn't, or says two things. */
  function pageSays(text) {
    const page = String(text || '').replace(/\s+/g, ' ');
    const found = [...page.matchAll(WEEKS)], endOf = m => (m ? m.index + m[0].length : 0);
    const spans = found.map((m, i) => ({ least: +m[1], most: +(m[2] || m[1]), sown: ofSowing(page, m, endOf(found[i - 1])) })).filter(x => x.sown !== false && x.least >= LEAST_WEEKS && x.most >= x.least && x.most * 7 <= MOST_DAYS);
    const one = spans.some(x => x.sown) && spans.every(x => x.least === spans[0].least && x.most === spans[0].most) ? [spans[0].least, spans[0].most] : null;
    const late = AFTER_FROST.test(page), early = EARLY.test(page);
    return { weeks: one, season: late && !early && !HARDY.test(page) ? 'warm' : early && !late ? 'cool' : null };
  }

  // ───────────────────────── the figure itself ─────────────────────────
  const own = (eng, c) => D.ownRec(eng.plan, c.id) || {};
  const nurseryOf = c => (D.raised(c) && +c.gh > 0 ? Math.round(+c.gh * 7) : null);
  function seasonOf(eng, c) {
    const season = eng.fieldSeasonFor(c);
    return season === 'none' ? null : season;
  }
  const FRESH_WEEKS = 4;   // what js/seedlib.js, newCrop, starts a transplanted crop with; days that were typed are written as days too
  const HAS = {
    nursery: { value: (eng, c) => nurseryOf(c), mine: (eng, c) => +own(eng, c).gh > 0, unsaid: (eng, c) => +own(eng, c).gh === FRESH_WEEKS && own(eng, c).startDays == null },
    season: { value: seasonOf, mine: (eng, c) => !!own(eng, c).fieldSeason },
    drip: { value: (eng, c) => (+c.tapeLines > 0 ? +c.tapeLines : null), mine: (eng, c) => +own(eng, c).tapeLines > 0 }
  };
  /** The figure in force, or null while there is none. */
  const stands = (eng, c, field) => HAS[field].value(eng, c);
  const inSoil = (eng, m) => {
    const beds = (eng.plan.plantings || []).filter(p => p.cropId === m.id).map(p => eng.bedOf(p.bedId)).filter(Boolean);
    return beds.length ? beds.some(b => eng.isSoilBed(b)) : m.places.some(p => p.env !== 'tower');
  };
  /** Is a figure missing that this crop needs? `m`: the crop as js/cropdata.js gives it. */
  function blank(eng, m, field) {
    const c = m.c;
    if (c.micro || m.cover || HAS[field].value(eng, c) != null) return false;
    if (field === 'nursery') {
      const at = m.places.filter(p => p.env !== 'tower');
      return D.raised(c) && !(TUBERS.test(c.name) && own(eng, c).plantingMaterial == null) && at.length > 0 && at.every(p => !p.nursery);
    }
    if (field === 'season') return !eng.isPerennial(c);   // one that stands for years is planted once: the field's opening day is not asked of it
    return inSoil(eng, m);
  }
  // Crops as often grown from a tuber or a slip: which it is, "Started" says, and without it days in a tray would be a guess
  const TUBERS = /\b(dahlia|sweet ?potato|ranunculus|anemone|tuberose|caladium|canna|ginger|turmeric)/i;
  const agree = list => (list.length && list.every(x => x === list[0]) ? list[0] : null);

  function fromVarieties(eng, m) {
    const days = eng.varietiesOf(m.id).map(D.varietyDays).filter(d => d.one > 0).map(d => d.one), value = agree(days);
    return value == null ? null : { value, kind: 'variety', words: 'as on its varieties', short: 'its varieties' };
  }
  function fromKin(eng, m, field, most) {
    const have = kinOf(eng, m.c).filter(c => !(HAS[field].unsaid && HAS[field].unsaid(eng, c))).map(c => ({ c, value: HAS[field].value(eng, c), mine: HAS[field].mine(eng, c) })).filter(x => x.value != null && (field !== 'drip' || x.value <= most));
    const typed = have.filter(x => x.mine), from = typed.length ? typed : have, value = agree(from.map(x => x.value));
    if (value == null) return null;
    // named by the one the farm grows most: that is the figure the grower knows
    const grown = id => (eng.plan.plantings || []).filter(p => p.cropId === id).length, [{ c }] = from.sort((a, b) => grown(b.c.id) - grown(a.c.id));
    return { value, kind: typed.length ? 'kin' : 'list', words: typed.length ? `as on ${c.name}` : `as ${c.name} in the crop list`, short: typed.length ? `as on ${c.name}` : 'crop list' };
  }
  /** The pages of the varieties planted; of a crop with none planted, of all it has. `pages`: variety id → text. */
  function fromPages(eng, m, field, pages, seller) {
    const all = eng.varietiesOf(m.id), planted = all.filter(v => m.used.has(v.id)), read = (planted.length ? planted : all).filter(v => pages.get(v.id)).map(v => ({ v, says: pageSays(pages.get(v.id)) }));
    const said = read.filter(x => (field === 'nursery' ? x.says.weeks : x.says.season));
    if (!said.length) return null;
    const { v } = said[0], name = seller(v), at = { kind: 'page', variety: v.id, url: v.url || '' }, page = name ? `${name} page` : 'the seller’s page';
    at.short = page;
    if (field === 'season') {
      const value = agree(said.map(x => x.says.season));
      return value ? { ...at, value, words: `${page}, ${value === 'warm' ? 'after last frost' : 'once soil can be worked'}` } : null;
    }
    // several varieties: the weeks all of them allow, and the middle of those
    const lo = Math.max(...said.map(x => x.says.weeks[0])), hi = Math.min(...said.map(x => x.says.weeks[1]));
    return lo > hi ? null : { ...at, value: Math.round((lo + hi) / 2 * 7), least: lo * 7, most: hi * 7, words: `${page}, ${lo === hi ? lo : `${lo} to ${hi}`} ${hi === 1 ? 'week' : 'weeks'}` };
  }
  /**
   * The figure for one empty field, or null: { crop, field, value, words, short, url, sure }. `words` says where it comes from,
   * `short` as much of it as a narrow column holds.
   * `pages` (variety id → text) are the seller's pages read so far, `seller(variety)` its short name with its 's,
   * `most` the drip lines a bed can have.
   */
  function figure(eng, m, field, { pages = new Map(), seller = v => v.supplier || '', most = Infinity } = {}) {
    if (!blank(eng, m, field)) return null;
    const near = (field === 'nursery' && fromVarieties(eng, m)) || fromKin(eng, m, field, most), page = field === 'drip' ? null : fromPages(eng, m, field, pages, seller);
    const best = near || page;
    if (!best) return null;
    const differ = !!near && !!page && (field === 'nursery' ? near.value < page.least || near.value > page.most : near.value !== page.value);
    return { crop: m.id, field, value: best.value, kind: best.kind, words: differ ? `${near.words}. ${page.words}` : best.words, short: differ ? 'two sources differ' : best.short, url: page && (differ || best === page) ? page.url : '', sure: !differ };
  }

  // ───────────────────────── what was answered ─────────────────────────
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const kept = plan => (isObj(plan.settings) && isObj(plan.settings.scoutGaps) ? plan.settings.scoutGaps : {});
  function answer(plan, crop, field) {
    const a = kept(plan)[`${crop}|${field}`];
    return isObj(a) ? a : {};
  }
  const stopped = (plan, field) => kept(plan)[`ask|${field}`] === 'off';
  /** The figures to show for a crop: not one refused before (the same figure from another crop is the same answer), nor a kind that was stopped. */
  function offers(eng, m, options) {
    return FIELDS.filter(field => !stopped(eng.plan, field)).map(field => figure(eng, m, field, options)).filter(o => o && answer(eng.plan, o.crop, o.field).no !== o.value);
  }
  /** Where a figure in force came from, when it was taken from Scout and has not been changed since: { from, short, day }, or null. */
  function taken(eng, c, field) {
    const a = answer(eng.plan, c.id, field);
    return a.took != null && a.took === HAS[field].value(eng, c) ? { from: String(a.from || ''), short: String(a.short || a.from || ''), day: String(a.day || '') } : null;
  }
  /** The kind to ask about, once: refused on two crops or more, and never answered. */
  function toAsk(plan) {
    const all = kept(plan);
    return FIELDS.find(field => all[`ask|${field}`] == null && Object.keys(all).filter(key => key.endsWith(`|${field}`) && isObj(all[key]) && all[key].no != null).length > 1) || null;
  }

  // ───────────────────────── the steps a press makes ─────────────────────────
  const settled = (plan, change) => D.settingsOps(plan, { scoutGaps: { ...kept(plan), ...change } }) || [];
  const CHANGE = { nursery: n => ({ gh: n / 7, startDays: n }), season: v => ({ fieldSeason: v }), drip: n => ({ tapeLines: n }) };
  /** Write the figure on the crop's record, with where it came from and the day it was taken. */
  function keepOps(eng, o, day) {
    const ops = D.cropOps(eng, eng.crop(o.crop), CHANGE[o.field](o.value));
    return ops && [...ops, ...settled(eng.plan, { [`${o.crop}|${o.field}`]: { took: o.value, from: o.words, short: o.short, day } })];
  }
  const refuseOps = (plan, list) => settled(plan, Object.fromEntries(list.map(o => [`${o.crop}|${o.field}`, { no: o.value }])));
  /** Once the grower changes a figure taken from Scout it is the grower's own: the note of where it came from goes. */
  function ownOps(plan, crop, field) {
    const key = `${crop}|${field}`, { [key]: was, ...rest } = kept(plan);
    return isObj(was) && was.took != null ? D.settingsOps(plan, { scoutGaps: Object.keys(rest).length ? rest : null }) || [] : [];
  }
  const askOps = (plan, field, on) => settled(plan, { [`ask|${field}`]: on ? 'on' : 'off' });

  // ───────────────────────── what it would move ─────────────────────────
  /**
   * The plan before a figure and after it, planting by planting: how many are sown, planted, picked or cleared on another day, how much
   * seed is drawn, how many plants stand, and the double bookings. `worth(eng)`: the season's projected revenue. Nothing here is a guess: both plans are worked out.
   */
  function moves(before, after, worth) {
    const out = { dates: 0, sown: 0, first: 0, seeds: 0, booked: 0, dollars: 0, plants: 0 }, at = d => (d ? +d : 0);
    // each double booking is found from both of its plantings
    const clashes = (eng, p) => {
      const r = p.bedId && eng.calc(p);
      return r ? eng.conflicts(p, r).filter(x => !x.rest).length : 0;
    };
    const pairs = eng => (eng.plan.plantings || []).reduce((n, p) => n + clashes(eng, p), 0) / 2;
    for (const p of before.plan.plantings || []) {
      const a = before.calc(p), q = after.planting(p.id), b = q && after.calc(q);
      if (!a || !b) {
        if (a || b) out.dates++;
        continue;
      }
      if (['sow', 'start', 'first', 'last'].some(key => at(a[key]) !== at(b[key]))) out.dates++;
      if (!a.sow && b.sow) out.sown++;
      const by = a.first && b.first ? E.dayDiff(b.first, a.first) : 0;
      if (Math.abs(by) > Math.abs(out.first)) out.first = by;
      out.seeds += (b.seeds || 0) - (a.seeds || 0);
      out.plants += (b.plants || 0) - (a.plants || 0);
    }
    out.booked = pairs(after) - pairs(before);
    out.dollars = worth ? worth(after) - worth(before) : 0;
    out.any = !!(out.dates || out.booked || Math.abs(out.seeds) >= 0.5 || Math.abs(out.plants) >= 0.5 || Math.abs(out.dollars) >= 0.5);
    return out;
  }

  return { FIELDS, NAME, wordOf, kinOf, pageSays, stands, blank, figure, offers, taken, stopped, toAsk, keepOps, refuseOps, ownOps, askOps, moves };
});
