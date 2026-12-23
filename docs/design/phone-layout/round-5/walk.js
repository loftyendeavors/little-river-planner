/* The farm walk, round 7: one question a page. A drawing, with made-up readings. Rules: js/rules.js. Problems and their checks: js/probs.js. */
const WORD = ['Spindly', 'Lean', 'Balanced', 'Lush', 'Bullish'];
const TOM = ['Thin stem, small pale leaves, flowers near the tip.', 'Stem a little thin, flowers near the tip.', 'Leaves open by noon, top not curled.', 'Stem thickening, top starting to curl.', 'Thick stem, top curled tight, flowers far down.'];
const FAR = ['2 to 3 in.', 'about 3 in.', '3 to 5 in.', '5 to 6 in.', 'over 6 in.'];
const CROP = {
  full: { n: 'Full-size tomatoes', s: 'Full size', where: 'beds 2 to 4', tom: 1, say: TOM },
  cherry: { n: 'Cherry tomatoes', s: 'Cherry', where: 'bed 1, with grape', tom: 1, say: TOM },
  cuke: { n: 'Cucumbers', s: 'Cucumbers', where: 'bed 1', say: ['Thin tip. Long gaps between leaves.', 'Tip a little thin. Gaps a little long.', 'Even gaps between leaves. Strong tendrils.', 'Tip thickening. Gaps getting short.', 'Thick, bunched tip. Very big, drooping leaves.'] },
  pepper: { n: 'Peppers', s: 'Peppers', where: 'beds 2 and 3', say: ['Small leaves. Small, weak flowers.', 'Leaves a little small. Stem a little thin.', 'Even leaves. Strong white flowers.', 'Leaves getting big. Stem thickening.', 'Big, dark leaves. Large flowers on thick stalks.'] }
};
const SIGN = { up: [['curl', 'Tops curled tight', 'ball'], ['pale', 'Big pale flowers', 'flower'], ['shoot', 'Suckers on clusters', 'shoot']], down: [['small', 'Small weak flowers', 'small'], ['pale2', 'Pale new leaves', 'pale']] };
const HOUSE = { A: { n: 'House A', crops: ['full', 'cherry'], beds: [[1, 'cherry'], [2, 'full'], [3, 'full'], [4, 'full']], keep: 4 }, B: { n: 'House B', crops: ['cuke', 'pepper'], beds: [[1, 'cuke'], [2, 'pepper'], [3, 'pepper']], keep: 0 } };
const MUCH = { few: ['A few plants', 2], patches: ['Patches', 7], widespread: ['Most of the house', 17] };
const MID = { firm: ['Firm all day', 'Held out at 1 pm', 'r23-turgor-firm'], flagged: ['Flagged, then back', 'Limp at 1 pm, firm by 7 pm', 'r23-turgor-mid'], limp: ['Still limp by evening', 'Not back by 7 pm', 'r23-turgor-limp'] };
const LEAK = { tape: ['Tape split', 'Mend the tape'], fitting: ['Fitting', 'Mend the fitting'], emitter: ['Emitter', 'Mend the emitter'], header: ['Header', 'Mend the header'] };

/* The days to try. Each stands by itself: what the planner would know on the way in. */
const K0 = { id: 'kDef', at: [[2, 'door']], much: 'few', since: 'June 28', tissue: 1, key: 'K' }, C0 = { id: 'bacterialCanker', at: [[4, 'middle']], much: 'few', since: 'June 28', lab: 1, key: 'C' }, F0 = { id: 'feDef', at: [[1, 'back']], much: 'few', since: 'June 28', tissue: 1, key: 'F' };
const SCEN = {
  '0628': { chip: 'Mon June 28', long: 'Monday, June 28', mon: 1, n: 0,
    A: { last: { full: 1, cherry: 0 }, move: { id: 'drier', crop: 'full', t: 'Drier beds', did: 'Skipped Thursday’s water, beds 2 to 4' }, week: { high: 88, light: 'mixed' }, mid: 'The beds ran drier, and it hit 88 °F.', soil: { bed: 3, spot: 'middle', reads: 31, near: 62 },
      open: [{ id: 'leafMold', at: [[3, 'middle']], much: 'few', since: 'June 21', key: 'M' }], jobs: [['Lower the plants', 'Full size and cherry'], ['Take off the leaves with leaf mold', 'Bed 3, middle']], own: [['Fix the door latch', 'Yours, added June 21']] },
    B: { last: { cuke: -1, pepper: 0 }, move: { id: 'small', crop: 'cuke', t: 'Pick smaller', did: 'Picked small, took off bent fruit', hand: 0 }, week: { high: 86, light: 'mixed' }, leak: 'Bed 2’s meter rose overnight with no run.', leakAt: [2, 'middle'], open: [], jobs: [['Pick cucumbers small', 'Last week’s move'], ['Lower the cucumbers', 'Bed 1']], own: [] } },
  '0705': { chip: 'Mon July 5', long: 'Monday, July 5', mon: 1, n: 7,
    A: { last: { full: 2, cherry: 0 }, move: { id: 'leaf', crop: 'full', t: 'Fewer leaves', did: 'Took 2 extra leaves a plant', hand: 0 }, week: { high: 82, light: 'mixed' }, open: [K0, C0], jobs: [['Take 2 extra leaves a plant', 'Last week’s move, full size']], own: [] },
    B: { last: { cuke: 0, pepper: 0 }, week: { high: 82, light: 'mixed' }, open: [F0], jobs: [], own: [] } },
  '0708': { chip: 'Thu July 8', long: 'Thursday, July 8', n: 10 },
  '0712': { chip: 'Mon July 12', long: 'Monday, July 12', mon: 1, n: 14,
    A: { last: { full: 0, cherry: 0 }, stemDue: 1, week: { high: 84, light: 'bright' }, open: [K0, C0], jobs: [], own: [] },
    B: { last: { cuke: 0, pepper: 0 }, week: { high: 84, light: 'bright' }, open: [F0], jobs: [], own: [] } }
};
/* A tissue result: the element that was suspected, and the others that look like it. House B shows them on its own crops. */
const LABS = {
  K: { h: 'A', f: K0, el: 'Potassium', unit: '%', pic: 't-kdef', plain: 'Scorched edges', no: 'The scorched edges come from something else.', alt: [['Magnesium', 'Yellow between the veins', 't-ylow'], ['Nitrogen', 'Pale all over', 't-ndef'], ['Phosphorus', 'Purple underneath', 't-pdef']] },
  F: { h: 'B', f: F0, el: 'Iron', unit: 'ppm', pic: 'c-fedef', plain: 'Green net on new leaves', no: 'The green net comes from something else.', alt: [['Calcium', 'Hooked, burnt new leaves', 'c-cadef'], ['Magnesium', 'Yellow between the veins', 'c-ylow'], ['Nitrogen', 'Pale all over', 'c-ndef']] },
  C: { h: 'A', f: C0, disease: 1 }
};

const app = document.getElementById('walk'), $ = (q, r = app) => r.querySelector(q), $$ = (q, r = app) => [...r.querySelectorAll(q)];
const im = n => PICS[n] || '', low = s => s[0].toLowerCase() + s.slice(1), cap = s => s[0].toUpperCase() + s.slice(1);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TICK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.700 4.700L19 7.500"/></svg>';
const CK_ = `<i class="w-ck">${TICK}</i>`;
const CREST = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#fff" stroke="#13241c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><path fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" d="M27 60Q30 75 24 86M72 42Q80 41 86 47Q79 47 73 51C80 62 72 67 67 58"/><circle cx="64.5" cy="45.5" r="3.2" fill="#fff"/></svg>';
const FLASK = '<i class="w-np"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#13241c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3.500h6M10 3.500v6L5 18.500a1.500 1.500 0 0 0 1.400 2h11.200a1.500 1.500 0 0 0 1.400-2L14 9.500v-6M7.600 14.500h8.800"/></svg></i>';
const CAMI = '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#13241c" stroke-width="1.7" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg>';

const walk0 = (day, h) => { const w = { look: {}, sign: {}, mm: [0, 0, 0], open: {}, found: [], done: null, own: [], way: null, over: false, began: false, before: new Set }; w.done = new Proxy({}, { get: (_, k) => isDone(ref(day, h, k)), set: (_, k, v) => { mark(ref(day, h, k), v); return true; } }); return w; };
const LAB = {};                                     // what the lab said belongs to the plant, not to a Monday
const fresh = day => ({ day, h: null, A: walk0(day, 'A'), B: walk0(day, 'B'), lab: LAB, pg: null, hist: [], taps: 0, sheet: false, voice: false, undo: null });
const ST = {}, at = day => ST[day] = ST[day] || fresh(day);
/* every job of last week carries one name, so a tick on Today and a tick here are the same tick */
for (const [d, x] of Object.entries(SCEN)) for (const h of ['A', 'B']) if (x[h]) { x[h].jobs.forEach((j, i) => j[2] = `${d}${h}j${i}`); x[h].own.forEach((j, i) => j[2] = `${d}${h}o${i}`); }
const isDone = id => PH.done(id), mark = (id, v) => PH.mark(id, !!v);
const ref = (d, h, k) => { const L = k[0] === 'j' ? due(d, h) : SCEN[d][h].own, j = L[+k.slice(1)]; return j ? j[2] : d + h + k; };
/* July 12 asks about what the walk of July 5 gave and is still not ticked; the other Mondays bring their own */
const due = (d, h) => d !== '0712' ? SCEN[d][h].jobs : ST[d] && ST[d][h].left || leftOver(h);
let S = at('0628'), t0 = 0;
const W = () => S[S.h], X = () => ({ ...SCEN[S.day][S.h], jobs: due(S.day, S.h) }), H = () => HOUSE[S.h];

/* ---------- problems ---------- */
const val = (x, h = S.h) => x && typeof x === 'object' ? x[h] : x;
const everyP = h => Object.values(PROB[h]).flatMap(g => [...(g.pics || g.secs.flatMap(s => s[1])), ...g.more]);
const pName = (id, h = S.h) => LONG[id] || (everyP(h).find(p => p[0] === id) || [0, id])[1];
const pSay = id => cap(String(val(PDESC[id]) || '').split(';')[0]) + '.';
const pPic = (id, h = S.h) => (everyP(h).find(p => p[0] === id && p[2]) || [])[2];
const groupOf = (id, h = S.h) => Object.keys(PROB[h]).find(g => { const G = PROB[h][g]; return [...(G.pics || G.secs.flatMap(s => s[1])), ...G.more].some(p => p[0] === id); }) || (WET[id] ? 'water' : 'unknown');
/* "Flowers dropping" gets its picture: it takes over from the fruit set question (see the note on set). */
PROB.A.fruit.more = PROB.A.fruit.more.filter(p => p[0] !== 'flowerDrop'); PROB.A.fruit.pics = [...PROB.A.fruit.pics.filter(p => p[0] !== 'blotchy'), ['flowerDrop', 'Flowers dropping', 't-drop']]; PROB.A.fruit.more.unshift(['blotchy', 'Blotchy ripening']);
/* One line that tells it from what it looks like (version A's short wording). */
const CK = { septoria: 'Black dots in the gray centers, under a hand lens.', bacterial: 'A green fruit nearby tells speck from spot.', bactSpeck: 'Tiny and flat. Raised scabs would be spot.', bactSpot: { A: 'Raised and rough. Flat specks would be speck.', B: 'Spotted leaves yellow and fall.' }, leafMold: 'Turn it over: olive-green velvet underneath.', powderyMildew: { A: 'White powder that rubs off.', B: 'White powder that rubs off. Boxed in by veins would be downy.' }, downyMildew: 'Turn it over early: gray-purple fuzz.', grayMold: 'Look at every pruning wound near it.', ghostSpot: 'Flat rings on sound fruit. Look for cankers nearby.', grayMoldFruit: 'Gray fuzz, not white.', earlyBlight: 'Rings inside each spot.', lateBlight: 'It spreads in days. Call it in today.',
  nDef: 'Veins pale too. Look at the injector and the tank first.', pDef: 'Cold roots can bring it on.', kDef: 'Edges first. Magnesium starts between the veins.', yellowLower: 'Between the veins first. Potassium starts at the edges.', feDef: 'Look at the pH before adding iron.', bDef: 'Calcium looks nearly the same. Only a tissue test tells.', caDef: { A: 'Look for end rot on the fruit.', B: 'Newest leaves only. End rot is the same shortage.' }, sDef: 'Newest leaves pale too. Nitrogen starts on the oldest.', paleTop: 'Veins pale too. Iron would keep them green.', blossomEndRot: 'Dry, no fuzz. Fuzz would be gray mold.', bacterialCanker: 'Cut the stem low: a yellow-brown streak. Only a lab can say.', wilt: 'Look at the stem base and roots before you water.' };
PROB.A.stems.more = PROB.A.stems.more.filter(p => p[0] !== 'bacterialCanker'); PROB.A.stems.pics.push(['bacterialCanker', 'Wilting on one side', 't-canker']);
const WET = { leak: 'Leak', drySpot: 'Dry spot', puddle: 'Puddle' };
const PLACE = { door: 'by the door', middle: 'in the middle', back: 'at the back' };
const whereW = at => { const by = {}; at.forEach(([b, s]) => (by[b] = by[b] || []).push(s)); return Object.entries(by).map(([b, s]) => `bed ${b}, ${s.length === 3 ? 'all along' : s.map(x => PLACE[x]).join(' and ')}`).join('; '); };
const labName = k => { const r = S.lab[k], L = LABS[k]; if (!r) return pName(L.f.id, L.h); if (L.disease) return r.code === 'none' ? 'Bacterial canker?' : r.code; return r.w === 'low' ? `Low ${low(L.el)} in the leaf` : r.alt ? `Low ${low(r.alt)} in the leaf` : L.plain; };
const labPic = k => { const r = S.lab[k], L = LABS[k]; if (L.disease) return r && r.code !== 'none' && { 'Gray mold on stems': 't-graystem', 'Septoria leaf spot': 't-sept', 'Bacterial spot': 't-bact', 'Bacterial speck': 't-speck' }[r.code] || 't-canker'; if (L.disease) return 't-canker'; const a = r && r.alt && L.alt.find(x => x[0] === r.alt); return a ? a[2] : L.pic; };
const labTag = k => { const r = S.lab[k], L = LABS[k]; return L.disease ? r.code === 'none' ? 'The lab found nothing clear' : 'Named by the lab' : r.w === 'low' || r.alt ? 'Tissue test' : `Not low ${low(L.el)}`; };
const oName = o => o.key in LABS ? labName(o.key) : pName(o.id), oPic = o => o.key in LABS ? labPic(o.key) : pPic(o.id);
const ACT = { thrips: 'Treat the thrips', aphids: 'Treat the aphids', mites: 'Treat the spider mites', broadMites: 'Treat the broad mites', russetMites: 'Treat the russet mites', whitefly: 'Treat the whitefly', caterpillars: 'Pick off the caterpillars', leafMold: 'Take off the leaves with leaf mold', powderyMildew: 'Take off the leaves with powdery mildew', downyMildew: 'Take off the leaves with downy mildew', septoria: 'Take off the leaves with septoria', bacterial: 'Take off the spotted leaves, dry', earlyBlight: 'Take off the leaves with target spots', grayMold: 'Cut out the gray mold', grayMoldFruit: 'Pick off the fruit with gray mold', blossomEndRot: 'Pick off the fruit with end rot', cracking: 'Pick the split fruit', wilt: 'Check the stem base and the roots' };

/* ---------- the week's move, by the engine's own rules (js/rules.js) ---------- */
function decide(noSet) {
  const w = W(), x = X(), codes = [...w.found.map(f => f.id), ...x.open.filter(o => w.open[o.key] !== 'gone').map(o => o.id)];
  const found = [codes.includes('blossomEndRot') && 'ber', codes.includes('cracking') && 'split', (codes.includes('flowerDrop') || !noSet && w.set === 'dropping') && 'drop'].filter(Boolean);
  const soil = w.soil === 'dry' || w.soil === 'wet' ? w.soil : '', mm = w.mm.every(Boolean) ? [...w.mm].sort((a, b) => a - b)[1] : null;
  return RULES.decide({ crops: H().crops, looks: w.look, signs: w.sign, last: x.last, stem: mm, found, soil, week: x.week, keep: H().keep, tried: w.worked === 'didnt' ? x.move : null });
}
const handNotDone = () => X().move && X().move.hand != null && !W().done['j' + X().move.hand];
const proposed = () => { const m = X().move, was = Math.abs(X().last[m.crop]), z = W().look[m.crop] ?? 0, now = Math.sign(z) === Math.sign(X().last[m.crop]) ? Math.abs(z) : 0; return !now ? 'worked' : now < was ? 'partly' : 'didnt'; };
/** The house's pages, from what has been answered so far. A page is here only if its answer can change the move or give a job. */
function pages() {
  const w = W(), x = X(), P = [];
  for (const k of H().crops) {
    P.push('look:' + k);
    const z = w.look[k] || 0;
    if (RULES.needsSigns(k, z, x.last[k])) P.push('signs:' + k);
    if (k === 'full' && (z || x.stemDue)) P.push('stem:0', ...(w.noStem ? [] : ['stem:1', 'stem:2']));
  }
  if (x.leak) P.push('leaks');
  if (x.mid) P.push('mid');
  if (x.soil) P.push('soil');
  for (const o of x.open) P.push('open:' + o.key);
  P.push('new');
  if (x.jobs.some(j => !w.before.has(j[2])) || x.own.some(j => !w.before.has(j[2]))) P.push('done');
  if (x.move && !handNotDone()) P.push('worked');
  const d = decide(true);
  if (d.first && d.first.id === 'more' && x.week.high >= 85) P.push('set');
  P.push('move'); if (d.kind === 'move' || jobs().length) P.push('also');
  return P;
}
function jobs() {
  const w = W(), x = X(), J = [], d = decide(), m = pick(d);
  if (m && ['more', 'fewer', 'leaf', 'small'].includes(m.id)) J.push([m.id === 'more' || m.id === 'fewer' ? `Leave ${m.id === 'more' ? H().keep + 1 : H().keep - 1} fruit on each new cluster` : m.id === 'leaf' ? 'Take 2 extra leaves a plant' : 'Pick cucumbers small, take off bent fruit', `This week’s move, ${low(CROP[d.lead.k].s)}`]);
  x.jobs.forEach(([t, s], i) => { if (!w.done['j' + i] && !J.some(j => j[0] === t)) J.push([t, 'Again: not ticked last week', x.jobs[i][2]]); });
  if (Object.values(w.sign).some(a => a.includes('shoot'))) J.push(['Snap the suckers off the clusters', '']);
  if (w.set === 'dropping' || w.found.some(f => f.id === 'flowerDrop')) J.push(['Keep every fruit that sets', 'Flowers are dropping']);
  if (w.leak) J.push([LEAK[w.leak.kind][1], cap(whereW(w.leak.at))]);
  if (w.mid === 'limp') J.push(['Look at the roots, full size', 'Still limp by evening']);
  if (x.soil && w.soil) J.push(w.soil === 'dry' ? ['Check the drip line', `Bed ${x.soil.bed}, middle. The meter was right`] : ['Reseat the soil meter', `Bed ${x.soil.bed}, middle. The ground is ${w.soil}`]);
  for (const o of x.open) if (['same', 'worse'].includes(w.open[o.key]) && ACT[o.id]) J.push([ACT[o.id], cap(whereW(o.at))]);
  for (const f of w.found) { const at = f.at.length ? cap(whereW(f.at)) : '';
    if (f.id === 'leak') J.push([LEAK[f.kind][1], at]); else if (f.id === 'drySpot') J.push(['Check the drip at the dry spot', at]); else if (f.id === 'puddle') J.push(['Find where the puddle comes from', at]);
    else if (f.id === 'unknown') J.push(['Name what’s in the photos', at]); else if (FEED.has(f.id)) f.opt || J.push(['Take a tissue sample', `${pName(f.id)}. ${at}`]);
    else if (f.id === 'bacterialCanker') f.opt || J.push(['Send a canker sample to a lab', at]); else if (f.much !== 'few' && ACT[f.id]) J.push([ACT[f.id], at]); }
  if (w.drain === 'little') J.push(['Water 1 minute longer', `${cap(CROP[w.drainOf].s)}. Under a tenth drained`]); if (w.drain === 'much') J.push(['Water 1 minute less', `${cap(CROP[w.drainOf].s)}. Over a fifth drained`]);
  x.own.forEach(([t], i) => w.done['o' + i] || J.push([t, 'Yours', x.own[i][2]]));
  w.own.forEach(t => J.push([t, 'Yours, added today']));
  return J;
}
const pick = d => d.kind === 'move' ? d.list.find(m => m.id === W().way && !m.no) || d.first : null;

/* ---------- moving between pages ---------- */
const cur = () => S.pg, arg = () => S.pg.split(':')[1];
function go(p, keep) { if (!keep) S.hist.push(S.pg); S.pg = p; S.sheet = false; draw(); }
function next() { const P = pages(), i = P.indexOf(S.pg); go(P[i + 1]); }
function back() { S.sheet = false; const p = S.hist.pop(); if (p) { S.pg = p; if (p === 'new' || p === S.from) S.f = S.from = null; draw(); } else home(); }
function home() { S.from = null; S.pg = null; S.h = null; S.hist = []; S.f = null; S.naming = null; draw(); }
/** After a find is added, "Anything new?" is the page again; photos taken through Scout go back to the question that was open. */
function toNew() { const p = S.from || 'new', i = S.hist.lastIndexOf(p); if (i >= 0) S.hist.length = i; S.pg = p; S.from = S.f = null; draw(); }
const STAGE = { look: 0, signs: 0, stem: 0, leaks: 1, lkind: 1, mid: 1, soil: 1, open: 2, new: 2, group: 2, more: 2, feedw: 2, find: 2, where: 2, photos: 2, drain: 1, done: 3, worked: 4, set: 4, move: 4, ways: 4, also: 4, todo: 4 }, SNAME = ['Plants', 'Water', 'Problems', 'Jobs', 'The move'];
const top_ = left => `<header class="w-top">${left}<button class="scout${S.voice ? ' w-hear' : ''}" data-scout aria-label="${S.voice ? 'Stop walking hands free' : 'Scout'}" aria-expanded="${S.sheet}">${PH.crest()}</button><button class="w-close" data-home>Close</button></header>`;
const sheet = () => S.sheet ? `<div class="veil" data-shut></div><div class="sheet" role="dialog"><h2>Scout</h2>${S.h ? `<button class="row" data-voice><span class="t"><b>Walk it hands free</b><span class="d">Talk, and she fills it in</span></span></button><button class="row" data-photos><span class="t"><b>Take photos</b><span class="d">Of something you can’t name</span></span></button>` : ''}<button class="key lead" data-shut>Close</button></div>` : '';
/** One frame for every page. o: title, note, body, extra, key, off (the key waits), say (what to say to Scout). */
function page(o) {
  const st = o.stage ?? STAGE[cur().split(':')[0]], where = o.where || `${H().n} <i>${SNAME[st]}</i>`;
  app.innerHTML = `<main class="w-pg">${top_(`<b>${where}</b>`)}<div class="w-bar" aria-hidden="true">${o.where ? '' : [0, 1, 2, 3, 4].map(i => `<i class="${i <= st ? 'w-on' : ''}"></i>`).join('')}</div><div class="w-q"><h1>${o.title}</h1>${S.voice ? `<p class="w-her" aria-live="polite">${o.say || "Say it, or press it."}</p>` : o.note ? `<p>${o.note}</p>` : ''}</div><div class="w-bd">${o.body}</div><div class="w-ex">${o.extra || ''}</div><footer class="w-ft"><button class="w-k" data-back>Back</button><button class="w-k w-go" data-next></button></footer></main>${sheet()}`;
  key(o.key, o.off); }
function key(t, off) { const b = $('.w-go[data-next]'); b.disabled = !!off; b.textContent = t; }
const pr = v => `aria-pressed="${!!v}"`;
/** Marks one press and changes nothing else on the page. */
const only = (q, b) => $$(q).forEach(x => x.setAttribute('aria-pressed', x === b));

/* ---------- pictures ---------- */
const strips = {}; for (const k of Object.keys(CROP)) { const i = new Image(); i.src = im(k); strips[k] = i; }
const L3 = (a, b, c, u) => u >= 0 ? b + (c - b) * u : b + (b - a) * u;
/** The kept plant at any point from spindly to bullish: two neighbouring frames, mixed. fit: crops to the box for small ones. */
function paint(cv, k, u, small) {
  const im0 = strips[k]; if (!im0.naturalWidth) return im0.addEventListener('load', () => cv.isConnected && paint(cv, k, u, small), { once: true });
  const st = cv.parentElement, Wd = st.clientWidth, h = st.clientHeight, d = Math.min(3, devicePixelRatio || 1), side = small ? Math.max(Wd, h * 1.25) : Math.max(h, Math.min(Wd, h / .69)), g = cv.getContext('2d');
  cv.width = side * d; cv.height = side * d; cv.style.cssText = `width:${side}px;height:${side}px;left:${(Wd - side) / 2}px;top:0`;
  const F = im0.naturalHeight, f = Math.max(0, Math.min(12, (u + 2) * 3)), i = Math.min(11, Math.floor(f)), q = f - i; g.imageSmoothingQuality = 'high';
  g.globalAlpha = 1 - q; g.drawImage(im0, i * F, 0, F, F, 0, 0, cv.width, cv.height); g.globalCompositeOperation = 'lighter'; g.globalAlpha = q; if (q > .001) g.drawImage(im0, (i + 1) * F, 0, F, F, 0, 0, cv.width, cv.height);
  const sv = $('svg', st); if (!sv || !CROP[k].tom) return;
  const O = (Wd - side) / 2, t = side * 2.8 / 19, b = side * (2.8 + L3(2.3, 4.4, 7.6, u / 2)) / 19, r = k === 'full' ? 1 : -1, c = O + side * .5, x = c + r * (Math.min(side, Wd) * .5 - 34), m = (t + b) / 2, w = FAR[Math.round(u) + 2], cw = w.length * 6.8 + 20, cx = Math.max(cw / 2 + 8, Math.min(Wd - cw / 2 - 8, x));
  sv.innerHTML = `<g fill="none" stroke="#13241c" stroke-linecap="round"><path d="M${c} ${t}H${x}M${c} ${b}H${x}" stroke-width="1" opacity=".28"/><path d="M${x} ${t}V${b}M${x - 4} ${t}h8M${x - 4} ${b}h8" stroke-width="1.7"/></g><rect x="${cx - cw / 2}" y="${m - 13}" width="${cw}" height="26" rx="13" fill="#fff" stroke="#d9e2dc"/><text x="${cx}" y="${m + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="#13241c">${w}</text>`;
}
const still = () => $$('canvas[data-k]').forEach(c => paint(c, c.dataset.k, +c.dataset.u, c.dataset.s));
const row = (a, on, pic, t, s) => `<button class="w-r${pic ? '' : ' w-txt'}" data-${a} ${pr(on)}>${pic ? pic[0] === '<' ? pic : `<img src="${im(pic)}" alt="">` : ''}<span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span>${CK_}</button>`;
/** 24 plants, some of them marked: how much, without reading. */
const DOTS = n => { const near = [[2, 1], [2, 2], [3, 1], [3, 2], [2, 0], [1, 2], [1, 1], [3, 3], [2, 3], [4, 2], [1, 0], [0, 1], [4, 1], [5, 3], [0, 2], [5, 1], [3, 0], [4, 3], [5, 0], [0, 3], [1, 3], [4, 0], [5, 2], [0, 0]].slice(0, n).map(String); return `<svg class="w-gx" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => { const x = i % 6, y = i / 6 | 0, on = near.includes(String([x, y])); return `<circle cx="${10 + x * 20}" cy="${10 + y * 20}" r="7.200" fill="${on ? '#a8650f' : '#bcd3c1'}"/>`; }).join('')}</svg>`; };

/* ---------- the pages ---------- */
const PG = {
  look(k) {
    const w = W(), c = CROP[k]; let u = w.look[k] ?? 0, z = u, run = 0;
    page({ title: c.n, note: `How do most of them look? ${cap(c.where)}.`, say: `${c.s}: spindly, lean, balanced, lush or bullish?`,
      body: `<div class="w-stage w-plant"><canvas role="img" aria-label="${c.n}"></canvas><svg></svg></div><div class="w-say" aria-live="polite"><b></b><em></em><p></p></div><div class="w-an w-n5">${WORD.map((t, i) => `<button data-w="${i - 2}">${t}</button>`).join('')}</div>`, key: '' });
    const cv = $('.w-stage canvas'), S1 = $('.w-stage'), show = () => { const set = w.look[k] != null; $$('[data-w]').forEach(b => b.setAttribute('aria-pressed', set && +b.dataset.w === z)); const b = $('.w-say b'); b.textContent = WORD[z + 2]; b.className = set ? 'w-c' + Math.abs(z) : ''; $('.w-say p').textContent = c.say[z + 2]; $('.w-say em').textContent = set ? `Last Monday: ${WORD[X().last[k] + 2]}` : ''; key(set ? 'Next' : 'Looks balanced'); };
    const glide = to => { const from = u, n = ++run, t = performance.now(), D = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 260; const f = now => { if (n !== run || !cv.isConnected) return; const q = Math.min(1, (now - t) / D); u = from + (to - from) * (1 - (1 - q) ** 3); paint(cv, k, q === 1 ? to : u); if (q < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
    const set = v => { z = v; if (w.look[k] !== v) { w.look[k] = v; w.sign[k] = []; if (k === 'full') { w.noStem = false; if (!v && !X().stemDue) w.mm = [0, 0, 0]; } w.worked = undefined; } show(); glide(v); };
    on('[data-w]', b => set(+b.dataset.w));
    /* the picture slides too, from where it is: a finger landing on it moves nothing */
    let x0 = null, u0 = 0; S1.onpointerdown = e => { x0 = e.clientX; u0 = u; run++; S1.setPointerCapture(e.pointerId); }; S1.onpointermove = e => { if (x0 == null) return; u = Math.max(-2, Math.min(2, u0 + (e.clientX - x0) / 72)); paint(cv, k, u); };
    S1.onpointerup = S1.onpointercancel = e => { if (x0 == null) return; const far = Math.abs(e.clientX - x0) > 12; x0 = null; if (far) { S.taps++; set(Math.round(u)); } else glide(z); };
    paint(cv, k, u); show(); onNext(() => { if (w.look[k] == null) w.look[k] = 0; next(); });
  },
  signs(k) {
    const w = W(), z = w.look[k], L = SIGN[z > 0 ? 'up' : 'down'], got = w.sign[k] = w.sign[k] || [];
    page({ title: 'Any of these on them?', note: `${CROP[k].s}, ${low(WORD[z + 2])}. Press each one you see.`, body: `<div class="w-rows">${L.map(([id, t, p]) => row(`s="${id}"`, got.includes(id), p, t)).join('')}</div>`, key: got.length ? 'Next' : 'None of these', say: 'Say “curled tops”, or “none”' });
    on('[data-s]', b => { const i = got.indexOf(b.dataset.s); i < 0 ? got.push(b.dataset.s) : got.splice(i, 1); b.setAttribute('aria-pressed', i < 0); key(got.length ? 'Next' : 'None of these'); });
    onNext(next);
  },
  stem(i) {
    i = +i; const w = W();
    page({ title: `Stem, plant ${i + 1} of 3`, note: 'Bed 4, 6 in. below the tip', say: 'Say “twelve”, or “twelve point four”',
      body: `<div class="w-stage"><img alt="A tomato stem, close up"><svg viewBox="0 0 900 675" preserveAspectRatio="xMidYMid slice"></svg></div><p class="w-cap"><span>The dots show each size, cut across.</span></p><div class="w-an w-n5 w-mm">${[6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(v => `<button data-v="${v}" aria-label="${v} mm">${v}<i style="--mm:${v}"></i></button>`).join('')}</div>`, key: '' });
    const show = () => { const mm = w.mm[i], k = mm || 11, r = k / 25.4 / 2 * .98775, px = x => (x + .67) / 1.9 * 900, L = px(-.0048 - r), R = px(-.0048 + r), y = 380, c = (L + R) / 2, lab = mm ? `${mm} mm` : '? mm', bw = lab.length * 25 + 48;
      $('.w-stage img').src = im('sc' + k); $('.w-stage svg').innerHTML = `<path d="M${L} ${y - 60}V${y + 60}M${R} ${y - 60}V${y + 60}" stroke="#13241c" stroke-width="5" stroke-linecap="round"/><path d="M${L + 8} ${y}H${R - 8}" stroke="#fff" stroke-width="14" opacity=".8"/><path d="M${L + 8} ${y}H${R - 8}M${L + 30} ${y - 18}L${L + 7} ${y}L${L + 30} ${y + 18}M${R - 30} ${y - 18}L${R - 7} ${y}L${R - 30} ${y + 18}" fill="none" stroke="#13241c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="${c - bw / 2}" y="${y - 160}" width="${bw}" height="78" rx="39" fill="${mm ? '#13241c' : '#fff'}" stroke="#13241c" stroke-width="4"/><text x="${c}" y="${y - 104}" text-anchor="middle" font-size="48" font-weight="600" font-family="Instrument Sans" fill="${mm ? '#fff' : '#13241c'}">${lab}</text>`;
      $$('[data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === mm)); key(mm ? 'Next' : i ? 'Press its size' : 'Skip the stems', !mm && i); };
    on('[data-v]', b => { w.mm[i] = +b.dataset.v; w.noStem = false; show(); }); show();
    onNext(() => { if (!w.mm[i]) { w.noStem = true; w.mm = [0, 0, 0]; } next(); });
  },
  leaks() {
    const w = W();
    page({ title: 'Any leaks?', note: X().leak, say: 'Say “no leak”, or “found one”', body: `<div class="w-stage"><img src="${im('r23-leak-tape')}" alt="Water spraying from split drip tape"></div><p class="w-cap"><span>Peppers, and the header by the door. Look for wet mulch, a spray or a puddle.</span></p><div class="w-an w-n2"><button data-a="none" ${pr(w.leakA === 'none')}>No leak</button><button data-a="found" ${pr(w.leakA === 'found')}>Found one</button></div>`, key: w.leakA ? 'Next' : 'Choose one', off: !w.leakA });
    on('[data-a]', b => { only('[data-a]', b); w.leakA = b.dataset.a; if (w.leakA === 'none') w.leak = null; key('Next'); });
    onNext(() => { if (w.leakA === 'found') { S.f = { id: 'leak', at: [], much: null, from: 'leaks' }; go('where'); } else next(); });
  },
  lkind() {
    const f = S.f; page({ title: 'What kind?', note: cap(whereW(f.at)), say: 'Say “tape split”, or “fitting”', body: `<div class="w-tiles">${Object.entries(LEAK).map(([k, [t]]) => `<button class="w-t" data-k="${k}" ${pr(f.kind === k)}><img src="${im('r23-leak-' + k)}" alt=""><b>${t}</b>${CK_}</button>`).join('')}</div>`, extra: opts(f), key: f.kind ? 'Add to the jobs' : 'Choose one', off: !f.kind });
    on('[data-k]', b => { only('[data-k]', b); f.kind = b.dataset.k; key('Add to the jobs'); }); onOpt(f);
    onNext(() => { if (f.from === 'leaks') { W().leak = f; S.f = null; const P = pages(), i = P.indexOf('leaks'); const j = S.hist.lastIndexOf('leaks'); S.hist.length = j + 1; S.pg = P[i + 1]; draw(); } else add(f); });
  },
  mid() {
    const w = W();
    page({ title: 'How do they hold up?', note: `Full size at midday. ${X().mid}`, say: 'Say “firm”, “flagged” or “limp”', body: `<div class="w-rows">${Object.entries(MID).map(([k, [t, s, p]]) => row(`a="${k}"`, w.mid === k, p, t, s)).join('')}</div>`, key: w.mid ? 'Next' : 'Choose one', off: !w.mid });
    on('[data-a]', b => { only('[data-a]', b); w.mid = b.dataset.a; key('Next'); }); onNext(next);
  },
  soil() {
    const w = W(), o = X().soil;
    page({ title: 'Squeeze the soil', note: `Bed ${o.bed}, ${PLACE[o.spot]}. Its meter reads ${o.reads}%, the others are near ${o.near}%.`, say: 'Say “dry”, “moist” or “wet”', body: `<div class="w-rows">${[['dry', 'Dry', 'Falls apart', 'soil-dry'], ['moist', 'Moist', 'Holds a ball', 'soil-moist'], ['wet', 'Wet', 'Water runs out', 'soil-wet']].map(([k, t, s, p]) => row(`a="${k}"`, w.soil === k, p, t, s)).join('')}</div>`, key: w.soil ? 'Next' : 'Choose one', off: !w.soil });
    on('[data-a]', b => { only('[data-a]', b); w.soil = b.dataset.a; key('Next'); }); onNext(next);
  },
  open(k) {
    const w = W(), o = X().open.find(o => o.key === k), L = LABS[k], wait = L && !S.lab[k], p = oPic(o), n = SCEN[S.day].n;
    page({ title: oName(o), note: `Is it better? ${cap(whereW(o.at))}${wait ? `. ${n} days at the lab` : L ? `. ${labTag(k)}` : `, ${o.since}`}.`, say: 'Say “gone”, “better”, “same” or “worse”',
      body: `<div class="w-stage"><img src="${im(p || 't-canker')}" alt=""></div><p class="w-cap"><span>${o.id === 'bacterialCanker' && oName(o) !== pName(o.id) && oName(o) !== 'Bacterial canker' ? '' : cap(val(PDESC[o.id])) + '.'}</span></p><div class="w-an w-n4">${['Gone', 'Better', 'Same', 'Worse'].map(t => `<button data-a="${low(t)}" ${pr(w.open[k] === low(t))}>${t}</button>`).join('')}</div>`,
      extra: wait ? '<button data-res>The lab result is back</button>' : '', key: w.open[k] ? 'Next' : 'Choose one', off: !w.open[k] });
    on('[data-a]', b => { only('[data-a]', b); w.open[k] = b.dataset.a; key('Next'); });
    on('[data-res]', () => { S.r = null; go('lab:' + k); }); onNext(next);
  },
  new() {
    const w = W(), n = g => w.found.filter(f => groupOf(f.id) === g).length, pics = S.h === 'A' ? { pests: 't-thrips', leaves: 't-sept', feed: 't-kdef', fruit: 't-crack', stems: 't-graystem' } : { pests: 'c-mites', leaves: 'c-pm', feed: 'c-kdef', fruit: 'c-crooked', stems: 'c-stem' };
    const G = [['pests', 'Pests'], ['leaves', 'Leaves'], ['feed', 'Feeding'], ['fruit', 'Fruit and flowers'], ['stems', 'Stems and roots'], ['water', 'Drip and water']], any = w.found.length || w.drain;
    page({ title: 'Anything new?', note: any ? cap([...w.found.map(f => low(f.id === 'unknown' ? 'Not named yet' : WET[f.id] || pName(f.id)).replace(/^looks like /, '')), ...(w.drain ? ['bag drainage'] : [])].join(', ')) : 'Press where you see it.', say: 'Say “thrips, bed 2, by the door”',
      body: `<div class="w-tiles">${G.map(([g, t]) => `<button class="w-t" data-g="${g}"><img src="${im(g === 'water' ? 'r23-leak-emitter' : pics[g])}" alt=""><b>${t}</b>${n(g) ? `<i class="w-n">${n(g)}</i>` : ''}</button>`).join('')}</div>`, extra: `<button data-ph>Not sure? Take photos${n('unknown') ? ` (${n('unknown')})` : ''}</button>`, key: any ? 'Next' : 'Nothing new' });
    on('[data-g]', b => go(b.dataset.g === 'feed' ? 'feedw' : 'group:' + b.dataset.g)); on('[data-ph]', () => { S.f = null; go('photos'); }); onNext(next);
  },
  feedw() {
    page({ title: 'Which leaves show it first?', note: 'Where it starts tells you most.', say: 'Say “older”, or “newest”', body: `<div class="w-rows">${row('g="0"', 0, S.h === 'A' ? 't-ylow' : 'c-ylow', 'The older leaves', 'Low on the plant')}${row('g="1"', 0, S.h === 'A' ? 't-fedef' : 'c-fedef', 'The newest leaves', 'At the top')}</div>`, key: 'Choose one', off: 1 });
    on('[data-g]', b => go('group:feed' + b.dataset.g));
  },
  group(g) {
    const w = W(), fd = g.startsWith('feed'), G = PROB[S.h][fd ? 'feed' : g], have = id => w.found.some(f => f.id === id);
    let P = fd ? G.secs[+g[4]][1] : g === 'water' ? [['leak', 'Leak', 'r23-leak-fitting'], ['drySpot', 'Dry spot', 's-spot'], ['puddle', 'Puddle', 'puddle'], ...(S.h === 'B' ? [['drain', 'Bag drainage', 'leach']] : [])] : G.pics;
    const more = g !== 'water', odd = P.length % 2;
    page({ title: S.naming ? 'What is it?' : g === 'water' ? 'Drip and water' : G.n + (fd ? g[4] === '0' ? ', older leaves' : ', newest leaves' : ''), note: 'Press the one you see.', say: 'Say its name',
      body: `<div class="w-tiles">${P.map(([id, t, p]) => `<button class="w-t" data-id="${id}" ${pr(have(id) || id === 'drain' && w.drain)}><img src="${im(p)}" alt=""><b>${t}</b>${CK_}</button>`).join('')}${more && odd ? '<button class="w-t w-p" data-more><b>Something else</b></button>' : ''}</div>`,
      extra: more && !odd ? '<button data-more>Something else</button>' : '', key: 'Choose one', off: 1 });
    on('[data-id]', b => find(b.dataset.id)); on('[data-more]', () => go('more:' + g));
  },
  more(g) {
    const fd = g.startsWith('feed'), G = PROB[S.h][fd ? 'feed' : g];
    page({ title: 'Something else', note: G.n, say: 'Say its name', body: `<div class="w-words">${G.more.map(([id, t]) => `<button data-id="${id}">${t}</button>`).join('')}<button data-ph>Not sure? Take photos</button></div>`, key: 'Choose one', off: 1 });
    on('[data-id]', b => find(b.dataset.id)); on('[data-ph]', () => { S.f = null; go('photos'); });
  },
  find() {
    const f = S.f, un = f.id === 'unknown', p = pPic(f.id), chk = val(CK[f.id]), old = W().found.includes(f), nm = S.naming, D = { few: 'A few plants', patches: 'Patches', widespread: 'Most of it' };
    page({ title: un ? 'How much of it?' : pName(f.id), note: un ? 'Not named yet' : pSay(f.id), say: `${un ? '' : pName(f.id) + ': '}a few plants, patches, or most of it?`,
      body: `<div class="w-stage"><img src="${un ? f.shots.find(Boolean) : im(p || 'u-leaf')}" alt=""${p || un ? '' : ' hidden'}>${p || un ? '' : `<b class="w-nop">${pName(f.id)}</b>`}</div>${chk ? `<p class="w-cap w-chk"><span><b>Check</b> ${chk}</span></p>` : ''}${nm ? '' : `<div class="w-an w-n3 w-much">${Object.entries(D).map(([k, t]) => `<button data-m="${k}" ${pr(f.much === k)}>${DOTS(MUCH[k][1])}${t}</button>`).join('')}</div>`}`,
      extra: old ? '<button data-out>Take it out</button>' : '', key: nm ? 'Name it that' : f.much ? 'Next' : 'A few plants' });
    on('[data-m]', b => { only('[data-m]', b); f.much = b.dataset.m; key('Next'); });
    on('[data-out]', () => { const F = W().found; F.splice(F.indexOf(f), 1); toNew(); });
    onNext(() => { if (nm) { nm.id = f.id; S.naming = null; return home(); } f.much = f.much || 'few'; go('where'); });
  },
  where() {
    const f = S.f, has = (b, s) => f.at.some(a => a[0] === b && a[1] === s), dot = f.from === 'leaks' ? X().leakAt : null, T = f.id === 'leak' ? 'Next' : f.id === 'unknown' ? 'Keep the photos' : W().found.includes(f) ? 'Save' : 'Add it';
    page({ stage: f.from === 'leaks' ? 1 : 2, title: 'Where is it?', note: dot ? 'The dot is the meter that rose.' : `${WET[f.id] || (f.id === 'unknown' ? 'Not named yet' : pName(f.id))}. Press every spot.`, say: 'Which bed? Door, middle or back?', body: `<div class="w-grid" style="--n:${H().beds.length}"><b></b><b>Door</b><b>Middle</b><b>Back</b>${H().beds.map(([n, k]) => `<span>Bed ${n}<small>${CROP[k].s}</small></span>${Object.keys(PLACE).map(s => `<button data-c="${n}|${s}" class="${dot && dot[0] === n && dot[1] === s ? 'w-dot' : ''}" ${pr(has(n, s))} aria-label="Bed ${n}, ${s}">${TICK}</button>`).join('')}`).join('')}</div>`, extra: WET[f.id] ? '' : opts(f), key: '' });
    const show = () => key(f.at.length ? T : 'Press a spot', !f.at.length); show(); onOpt(f);
    on('[data-c]', b => { const [n, s] = b.dataset.c.split('|'), i = f.at.findIndex(a => a[0] === +n && a[1] === s); i < 0 ? f.at.push([+n, s]) : f.at.splice(i, 1); f.at.sort((a, b) => a[0] - b[0] || Object.keys(PLACE).indexOf(a[1]) - Object.keys(PLACE).indexOf(b[1])); b.setAttribute('aria-pressed', i < 0); show(); });
    onNext(() => f.id === 'leak' ? go('lkind') : add(f));
  },
  photos() {
    const f = S.f = S.f || { id: 'unknown', at: [], much: null, shots: [] };
    page({ title: 'Take up to three photos', note: 'You can name it later, or leave it unknown.', say: 'Say “take it”', body: `<div class="w-rows">${[['Close up', 'Fill the frame'], ['Whole leaf or fruit', 'From arm’s length'], ['Underneath', 'Turn the leaf over']].map(([t, s], i) => `<label class="w-shot"><i>${f.shots[i] ? `<img src="${f.shots[i]}" alt="">` : CAMI}</i><span><b>${t}</b><small>${s}</small></span><input type="file" accept="image/*" capture="environment" data-i="${i}" aria-label="${t}"></label>`).join('')}</div>`, key: f.shots.some(Boolean) ? 'Next' : 'Take one first', off: !f.shots.some(Boolean) });
    $$('.w-shot input').forEach(x => x.onchange = () => { const file = x.files[0]; if (!file) return; S.taps++; f.shots[+x.dataset.i] = URL.createObjectURL(file); const box = x.parentElement.querySelector('i'); box.innerHTML = '<img alt="">'; $('img', box).src = f.shots[+x.dataset.i]; key('Next'); });
    onNext(() => go('find'));
  },
  drain() {
    const w = W(); w.drainOf = w.drainOf || 'cuke'; const A = [['little', 'Under a tenth', 'Too little. Salt builds up in the bag.', .05], ['right', 'A tenth to a fifth', 'Right.', .15], ['much', 'Over a fifth', 'Too much. It washes the feed out.', .34]];
    page({ title: 'How much drained?', note: 'After one watering: the jar under the bag, against the jar under the spare dripper.', say: 'Say “under a tenth”', body: `<div class="w-stage"><img src="${im('leach')}" alt="Two jars. The left one sits under the spare dripper, the right one catches what drains from the bag."><svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice"><g></g></svg></div><p class="w-cap"><span></span></p><div class="w-an w-n3">${A.map(([k, t]) => `<button data-a="${k}" ${pr(w.drain === k)}>${t}</button>`).join('')}</div>`, extra: ['cuke', 'pepper'].map(k => `<button data-of="${k}" ${pr(w.drainOf === k)}>${CROP[k].s}</button>`).join(''), key: '' });
    const jar = (l, r, q) => { const b = 668, t = b - 320 * q, m = (l + r) / 2, x = (r - l) / 2; return `<path d="M${l} ${t}V${b - 12}A${x} 14 0 0 0 ${r} ${b - 12}V${t}Z" fill="#3f8fb5" opacity=".62"/><ellipse cx="${m}" cy="${t}" rx="${x}" ry="10" fill="#8cc4dc"/>`; };
    const show = () => { const a = A.find(a => a[0] === w.drain); $('.w-stage g').innerHTML = jar(206, 430, .82) + (a ? jar(764, 980, .82 * a[3]) : '') + ['Went in|318', 'Drained|872'].map(s => { const [t, x] = s.split('|'); return `<rect x="${x - 90}" y="702" width="180" height="58" rx="29" fill="#fff"/><text x="${x}" y="741" text-anchor="middle" font-family="Instrument Sans" font-size="34" font-weight="600" fill="#13241c">${t}</text>`; }).join(''); $('.w-cap span').textContent = a ? a[2] : 'Press the one that matches yours.'; key(a ? 'Add it' : 'Choose one', !a); };
    on('[data-a]', b => { only('[data-a]', b); w.drain = b.dataset.a; show(); }); on('[data-of]', b => { only('[data-of]', b); w.drainOf = b.dataset.of; }); show(); onNext(toNew);
  },
  done() {
    const w = W(), x = X(), R = [...x.jobs.map((j, i) => ['j' + i, ...j]), ...x.own.map((j, i) => ['o' + i, ...j])].filter(r => !w.before.has(r[3])), n = () => R.filter(r => w.done[r[0]]).length, T = () => !n() ? 'None of them yet' : n() === R.length ? 'All done' : 'Next';
    page({ title: 'What got done?', note: 'Last week’s jobs you haven’t ticked. The rest come back this week.', say: 'Say “all done”, or name one', body: `<div class="w-ticks">${R.map(([k, t, s]) => `<button class="w-tk" data-t="${k}" ${pr(w.done[k])}><i>${TICK}</i><span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>`, key: T() });
    on('[data-t]', b => { const k = b.dataset.t; w.done[k] = !w.done[k]; b.setAttribute('aria-pressed', w.done[k]); key(T()); }); onNext(next);
  },
  worked() {
    const w = W(), m = X().move, was = X().last[m.crop], z = w.look[m.crop], p = proposed(); if (!w.worked) w.worked = p;
    page({ title: 'Did last week’s move work?', note: `${m.t}, ${low(CROP[m.crop].s)}`, say: 'Say “worked”, “partly” or “didn’t”', body: `<div class="w-two"><div><div class="w-stage"><canvas data-k="${m.crop}" data-u="${was}"></canvas></div><p>Last Monday<b class="w-c${Math.abs(was)}">${WORD[was + 2]}</b></p></div><div><div class="w-stage"><canvas data-k="${m.crop}" data-u="${z}"></canvas></div><p>Today<b class="w-c${Math.abs(z)}">${WORD[z + 2]}</b></p></div></div><p class="w-cap"><span>From your two readings: <b>${{ worked: 'worked', partly: 'partly', didnt: 'didn’t' }[p]}</b>. Change it if you know better.</span></p><div class="w-an w-n3">${[['worked', 'Worked'], ['partly', 'Partly'], ['didnt', 'Didn’t']].map(([k, t]) => `<button data-a="${k}" ${pr(w.worked === k)}>${t}</button>`).join('')}</div>`, key: 'Next' });
    still(); on('[data-a]', b => { only('[data-a]', b); w.worked = b.dataset.a; }); onNext(next);
  },
  set() {
    const w = W();
    page({ title: 'Are the flowers setting?', note: `The next move would be more fruit, and the house hit ${X().week.high} °F.`, say: 'Say “setting”, or “dropping”', body: `<div class="w-rows">${row('a="setting"', w.set === 'setting', 't-setting', 'Setting', 'Small fruit behind the flowers')}${row('a="dropping"', w.set === 'dropping', 't-drop', 'Dropping', 'Bare stalks, dry flowers')}</div>`, key: w.set ? 'Next' : 'Choose one', off: !w.set });
    on('[data-a]', b => { only('[data-a]', b); w.set = b.dataset.a; key('Next'); }); onNext(next);
  },
  move() {
    const last = !pages().includes('also'), w = W(), d = decide(), m = pick(d), off = d.off, k = d.lead ? d.lead.k : off[0] ? off[0].k : H().crops[0], z = w.look[k] || 0, again = z && Math.sign(X().last[k]) === Math.sign(z), send = m && ['Climate', 'Water', 'Feed'].includes(m.by);
    const [t, how, why] = m ? [m.t, m.how, m.why + (m.also ? ' ' + m.also : '')] : d.kind === 'watch' ? ['No move this week', 'One Monday isn’t enough to steer on.', 'The same again next Monday is.'] : d.kind === 'stuck' ? ['No move fits this week', 'Every way is ruled out.', ''] : ['No move this week', 'Everything looks balanced.', 'Leave the house as it is.'];
    page({ title: 'This week’s move', note: send ? 'Nothing is sent until you approve the week.' : m ? 'A job by hand.' : '', say: m ? 'Say “use it”, or “other ways”' : 'Say “next”', body: `<div class="w-stage"><canvas data-k="${k}" data-u="${z}"></canvas><span class="w-chip">${CROP[k].s}: ${low(WORD[z + 2])}${again ? ', two Mondays running' : ''}</span></div><div class="w-mv"><b>${t}</b><p>${how}</p>${why ? `<small>${why}</small>` : ''}</div>`, extra: d.list ? '<button data-ways>Other ways, and why not</button>' : last ? '<button data-add>Add a to do of your own</button>' : '', key: m ? 'Use it' : last ? `Finish ${H().n}` : 'Next' });
    still(); on('[data-ways]', () => go('ways')); on('[data-add]', () => go('todo')); onNext(last ? finish : next);
  },
  ways() {
    const w = W(), d = decide(), m = pick(d); let c = m && m.id;
    page({ title: 'Other ways', note: `To bring the ${low(CROP[d.lead.k].n)} back to balanced`, say: 'Say its name', body: `<div class="w-ticks">${d.list.map(x => x.no ? `<div class="w-way w-no"><b>${x.t}</b><small>${x.no}</small></div>` : `<button class="w-way" data-m="${x.id}" ${pr(x.id === c)}><b>${x.t}</b><small>${x.how}</small></button>`).join('')}</div>`, key: 'Use this', off: !c });
    on('[data-m]', b => { only('[data-m]', b); c = b.dataset.m; }); onNext(() => { w.way = c; back(); });
  },
  also() {
    const w = W(), J = jobs(), ask = [...X().open.filter(o => w.open[o.key] !== 'gone').map(oName), ...w.found.filter(f => !WET[f.id]).map(f => f.id === 'unknown' ? 'The photos' : pName(f.id))];
    page({ title: 'This week in ' + H().n, note: J.length ? 'On Today when you finish.' : 'No jobs from this walk.', say: 'Say “add a to do”, or “finish”', body: `<div class="w-ticks">${J.length ? `<div class="card">${J.map(([t, s]) => `<div class="row"><img class="ph" alt="" src="${face(t, s, S.h)}"><span class="t"><b>${esc(t)}</b>${s ? `<span class="d">${esc(s)}</span>` : ''}</span></div>`).join('')}</div>` : ''}${ask.length ? `<p class="w-note"><b>Asked again Monday:</b> ${ask.map((a, i) => i ? low(a) : a).join(', ')}.</p>` : ''}</div>`, extra: '<button data-add>Add a to do of your own</button>', key: `Finish ${H().n}` });
    on('[data-add]', () => go('todo')); onNext(finish);
  },
  todo() {
    page({ title: 'Your to do', note: H().n, body: '<textarea id="todo" maxlength="90" placeholder="Fix the clip on the back vent" aria-label="Your to do"></textarea>', key: 'Add', off: 1 });
    const t = $('#todo'); t.oninput = () => key('Add', !t.value.trim()); t.focus(); onNext(() => { W().own.push(t.value.trim()); back(); });
  },
  /* ---------- a result comes back: the same page as a plant ---------- */
  lab(k) {
    const L = LABS[k]; if (L.disease) return PG.dlab(k); const r = S.r = S.r || { w: null, v: '', l: '', h: '', alt: null };
    const T = { low: 'The feed, the pH or the roots could be why. The feed is unchanged.', ok: L.no, high: `Not short of it. ${L.no}` };
    page({ where: `${HOUSE[L.h].n} <i>Tissue sample</i>`, title: L.el, note: `What does the report say? ${cap(whereW(L.f.at))}.`, body: `<div class="w-stage"><img src="${im(L.pic)}" alt="${L.plain}"></div><p class="w-cap"><span></span></p><div class="w-an w-n3">${[['low', 'Low'], ['ok', 'In range'], ['high', 'High']].map(([a, t]) => `<button data-a="${a}" ${pr(r.w === a)}>${t}</button>`).join('')}</div>`, extra: `<button data-fig ${pr(r.v)}>${r.v && r.l && r.h ? `${esc(r.v)} ${L.unit}, range ${esc(r.l)} to ${esc(r.h)}` : 'Add the figures (optional)'}</button>`, key: '' });
    const show = () => { $('.w-cap span').textContent = r.w ? T[r.w] : 'Beside the element, most reports print the word.'; key(!r.w ? 'Choose one' : r.w === 'low' ? 'Save' : 'Next', !r.w); };
    on('[data-a]', b => { only('[data-a]', b); if (r.w !== b.dataset.a && auto(r)) r.v = r.l = r.h = '', $('[data-fig]').textContent = 'Add the figures (optional)', $('[data-fig]').setAttribute('aria-pressed', false); r.w = b.dataset.a; show(); }); on('[data-fig]', () => go('fig:' + k)); show();
    onNext(() => r.w === 'low' ? saveLab(k, { ...r, alt: null }) : go('alt:' + k));
  },
  fig(k) {
    const L = LABS[k], r = S.r;
    page({ where: `${HOUSE[L.h].n} <i>Tissue sample</i>`, title: `${L.el} on the report`, note: 'The planner reads these before any change to the feed.', body: `<div>${[['v', 'Your sample', L.unit], ['l', 'Range from', L.unit], ['h', 'Range to', L.unit]].map(([f, t, u]) => `<label class="w-fld"><span>${t}<small>${u === '%' ? 'percent' : u}</small></span><input id="f-${f}" data-f="${f}" type="text" inputmode="decimal" autocomplete="off" maxlength="5" value="${esc(r[f])}"></label>`).join('')}<p class="w-note" id="fn"></p></div>`, key: 'Done' });
    const show = () => { const a = auto(r), odd = L.unit === '%' && parseFloat(r.v) > 10; $('#fn').textContent = odd ? `${r.v}% isn’t likely for ${low(L.el)}. Did you mean ${+(r.v / 10).toFixed(2)}?` : a ? `That reads ${{ low: 'low', ok: 'in range', high: 'high' }[a]}.` : ''; key('Done', odd); };
    $$('[data-f]').forEach((x, i, A) => { x.oninput = () => { x.value = x.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'); r[x.dataset.f] = x.value; show(); }; x.onkeydown = e => { if (e.key === 'Enter') A[i + 1] ? A[i + 1].focus() : x.blur(); }; }); show();
    onNext(() => { const a = auto(r); if (a) r.w = a; back(); });
  },
  alt(k) {
    const L = LABS[k], r = S.r;
    page({ where: `${HOUSE[L.h].n} <i>Tissue sample</i>`, title: 'Is one of these low?', note: `On the same report. ${L.no}`, body: `<div class="w-rows">${L.alt.map(([n, s, p]) => row(`e="${n}"`, r.alt === n, p, n, s)).join('')}</div>`, key: r.alt ? 'Save' : 'None of these' });
    on('[data-e]', b => { const same = r.alt === b.dataset.e; r.alt = same ? null : b.dataset.e; only('[data-e]', same ? null : b); key(r.alt ? 'Save' : 'None of these'); }); onNext(() => saveLab(k, r));
  },
  dlab(k) {
    const L = LABS[k], r = S.r = S.r || { code: null }, P = [['Bacterial canker', 't-canker'], ['Gray mold on stems', 't-graystem'], ['Bacterial spot', 't-bact'], ['Septoria leaf spot', 't-sept']], named = P.some(p => p[0] === r.code);
    page({ where: `${HOUSE[L.h].n} <i>Lab sample</i>`, title: 'What did the lab find?', note: `${cap(whereW(L.f.at))}. You suspected canker.`, body: `<div class="w-tiles">${P.map(([n, p]) => `<button class="w-t" data-a="${n}" ${pr(r.code === n)}><img src="${im(p)}" alt=""><b>${n}</b>${CK_}</button>`).join('')}</div>`, extra: `<button data-else ${pr(r.code && r.code !== 'none' && !named)}>${r.code && r.code !== 'none' && !named ? r.code : 'Another name'}</button><button data-a="none" ${pr(r.code === 'none')}>Nothing clear</button>`, key: !r.code ? 'Choose one' : r.code === 'none' ? 'Save' : 'Name it that', off: !r.code });
    on('[data-a]', b => { only('[data-a],[data-else]', b); r.code = b.dataset.a; key(r.code === 'none' ? 'Save' : 'Name it that'); }); on('[data-else]', () => go('dother:' + k)); onNext(() => saveLab(k, r));
  },
  dother(k) {
    const r = S.r; page({ where: `${HOUSE[LABS[k].h].n} <i>Lab sample</i>`, title: 'What did they name?', body: `<div class="w-words">${['Bacterial speck', 'Late blight', 'Early blight', 'Spotted wilt', 'Hollow or dark pith', 'Brown roots'].map(n => `<button data-n="${n}" ${pr(r.code === n)}>${n}</button>`).join('')}</div>`, key: 'Choose one', off: 1 });
    let c = null; on('[data-n]', b => { only('[data-n]', b); c = b.dataset.n; key('Next'); }); onNext(() => { r.code = c; back(); });
  }
};
const auto = r => { const v = parseFloat(r.v), l = parseFloat(r.l), h = parseFloat(r.h); return v >= 0 && l >= 0 && h > l ? v < l ? 'low' : v > h ? 'high' : 'ok' : null; };
function saveLab(k, r) { S.lab[k] = { ...r }; S.r = null; S.undo = k; if (S.h) { const i = S.hist.lastIndexOf('open:' + k); S.pg = S.hist[i]; S.hist.length = i; draw(); } else home(); }
/** The one optional line on a find, always above the keys: a photo, and the sample where one makes sense. */
const opts = f => (f.id === 'unknown' ? '' : `<button data-photo ${pr(f.photo)}>${f.photo ? 'Photo added' : 'Add a photo'}</button>`) + (FEED.has(f.id) ? `<button data-opt ${pr(f.opt)}>Tissue sample taken</button>` : ['bacterialCanker', 'bacterial', 'unknown'].includes(f.id) ? `<button data-opt ${pr(f.opt)}>Sent to a lab</button>` : '');
function onOpt(f) { on('[data-photo]', b => { f.photo = !f.photo; b.setAttribute('aria-pressed', f.photo); b.textContent = f.photo ? 'Photo added' : 'Add a photo'; }); on('[data-opt]', b => { f.opt = !f.opt; b.setAttribute('aria-pressed', f.opt); }); }
function finish() { const w = W(); w.over = true; PH.walked(S.day, S.h); w.at = null; w.hist = []; S.voice = false; home(); }
function find(id) { if (id === 'drain') return go('drain'); const old = W().found.find(f => f.id === id); S.f = old && !S.naming ? old : { id, at: [], much: null }; go(WET[id] ? 'where' : 'find'); }
function add(f) { if (!W().found.includes(f)) W().found.push(f); toNew(); }

/* ---------- the way out: its first page is Today now ---------- */
function list() { app.innerHTML = ''; app.hidden = true; document.body.classList.remove('walking'); PH.shut(); }
PG.names = () => { const G = [['pests', 'Pests'], ['leaves', 'Leaves'], ['feed', 'Feeding'], ['fruit', 'Fruit and flowers'], ['stems', 'Stems and roots']]; page({ where: `${H().n} <i>Your photos</i>`, title: 'What is it?', note: cap(whereW(S.naming.at)), body: `<div class="w-stage"><img src="${S.naming.shots.find(Boolean)}" alt="Your photo"></div><div class="w-tiles" style="flex:0 0 auto;grid-auto-rows:64px">${G.map(([g, t]) => `<button class="w-t w-p" data-g="${g}"><b>${t}</b></button>`).join('')}<button class="w-t w-p" data-x><b>Leave it unknown</b></button></div>`, key: 'Choose one', off: 1 }); on('[data-g]', b => go(b.dataset.g === 'feed' ? 'feedw' : 'group:' + b.dataset.g)); on('[data-x]', home); };

/* ---------- presses ---------- */
function on(q, f, free) { $$(q).forEach(b => b.addEventListener('click', () => { if (!free) S.taps++; f(b); })); }
/** The key is in the same place on every page, so a second press landing early (a shaky hand, a glove) is let go. */
function onNext(f) { const b = $('[data-next]'); b.addEventListener('click', () => { if (performance.now() - t0 < 300) return; S.taps++; f(); }); }
function draw() {
  t0 = performance.now(); if (!S.pg) return list(); { const [p, a] = S.pg.split(':'); PG[p](a); if (S.h && !S.naming) { W().at = ['move', 'also'].includes(S.pg) || PG[p] && pages().includes(S.pg) ? S.pg : W().at; W().hist = S.hist.filter(h => h && pages().includes(h)); } }
  const b = $('[data-back]'); if (b) b.onclick = () => { if (performance.now() - t0 < 300) return; S.taps++; back(); };
  const h = $('[data-home]'); if (h) h.onclick = () => { S.taps++; home(); };
  $('[data-scout]').onclick = () => { S.taps++; if (S.voice) S.voice = false; else S.sheet = !S.sheet; draw(); };
  $$('[data-shut]').forEach(x => x.onclick = e => { if (e.target === x || x.tagName === 'BUTTON') { S.sheet = false; draw(); } });
  $$('[data-voice]').forEach(x => x.onclick = () => { S.taps++; S.voice = !S.voice; S.sheet = false; draw(); });
  const ph = $('[data-photos]'); if (ph) ph.onclick = () => { S.taps++; S.f = null; S.from = pages().includes(S.pg) ? S.pg : null; go('photos'); };
}
addEventListener('resize', () => { if (S.pg && S.pg.startsWith('look')) draw(); else still(); });
/* ---------- what the phone asks of the walk ---------- */
/** The picture that stands beside a job: the problem it answers, or the crop it is for. */
function face(t, s, h) {
  const w = S[h], x = SCEN[S.day][h], l = (t + ' ' + s).toLowerCase(), hit = [...(w ? w.found : []), ...(x ? x.open : [])].find(f => (ACT[f.id] || '') === t || f.id === 'leak' && /^mend/i.test(t) || s.startsWith(pName(f.id, h)));
  if (hit && hit.id === 'leak' || /^mend/i.test(t)) return im('r23-leak-' + (hit && hit.kind || 'tape'));
  if (hit && pPic(hit.id, h)) return im(pPic(hit.id, h));
  if (/leaf mold/.test(l)) return im('t-mold'); if (/dry spot|drip line/.test(l)) return im('s-spot'); if (/soil meter/.test(l)) return im('soil-moist'); if (/puddle/.test(l)) return im('puddle'); if (/canker/.test(l)) return im('t-canker'); if (/photos/.test(l)) return im('u-leaf'); if (/roots/.test(l)) return im('r23-turgor-limp'); if (/flowers|fruit that sets/.test(l)) return im('t-drop');
  return PH.crop(h === 'A' ? /cherry/.test(l) && !/full/.test(l) ? 'v_sunpeach' : 'v_kardinata' : /pepper/.test(l) ? 'v_oranos' : 'cucumber');
}
/** Ask something of one house on one Monday, and leave the page that is open as it was. */
function on_(day, h, f) { const S0 = S, h0 = at(day).h; S = at(day); S.h = h; try { return f(S[h], SCEN[day][h]); } finally { S.h = h0; S = S0; } }
const place = (h, s) => { const p = s.replace(/^Last week’s move,? ?/, ''); return HOUSE[h].n + (/^bed/i.test(p) ? ' ' + brief(p) : p ? ', ' + low(p) : ''); };
const wordOf = (h, look) => HOUSE[h].crops.map((k, i) => (i ? low(CROP[k].s) : CROP[k].s) + ' ' + low(WORD[(look[k] || 0) + 2])).join(', ');
/** On a row of Today a place is said short: "House A bed 2, door and middle". */
const brief = s => low(s).replace(/(by|in|at) the /g, '');
/** The jobs a finished walk gives, as Today lists them. What comes back from last week is not here: it is the same job, already on Today. */
const given = (day, h) => on_(day, h, w => !w.over ? [] : jobs().filter(j => !j[2]).map(([t, s]) => ({ id: `${day}${h}:${t}|${s}`, t, s, d: s.startsWith('This week’s move') ? HOUSE[h].n + s.slice(16) : /^Bed/.test(s) ? HOUSE[h].n + ' ' + brief(s) : HOUSE[h].n + (s ? ', ' + low(s) : ''), src: face(t, s, h), h, bed: +(s.match(/bed (\d)/i) || [])[1] || 0 })));
/** Last week's jobs, ticked or not. One that this week's walk gives again is left to this week. */
const last = (day, h) => { const now = given(day, h).map(j => j.t); return due(day, h).filter(j => !now.includes(j[0])).map(([t, s, id, src]) => ({ id, t, s, d: place(h, s), src: src || on_(day, h, () => face(t, s, h)), h, bed: +(s.match(/bed (\d)/i) || [])[1] || 0 })); };
const yours = (day, h) => SCEN[day][h].own.map(([t, s, id]) => ({ id, t, d: HOUSE[h].n + ', yours', src: '', h, bed: 0 }));
/** July 12 brings what July 5 left: jobs it gave and jobs it already had, not ticked. */
const leftOver = h => { example(); return [...given('0705', h).map(j => [j.t, j.s, j.id, j.src]), ...SCEN['0705'][h].jobs].filter(j => !isDone(j[2]) ).filter((j, i, L) => L.findIndex(x => x[0] === j[0]) === i); };
/** An example of a finished walk, for the days after it when he hasn't walked it in this drawing. */
function example(only) {
  const s = at('0705'); if (!s.A.over && !s.A.began && only !== 'B') { Object.assign(s.A, { look: { full: 1, cherry: 0 }, mm: [12, 13, 12], open: { K: 'same', C: 'same' }, worked: 'partly', over: true, began: true, found: [{ id: 'thrips', at: [[2, 'door'], [2, 'middle']], much: 'patches' }] }); mark('0705Aj0', true); }
  if (!s.B.over && !s.B.began && only !== 'A') Object.assign(s.B, { look: { cuke: -1, pepper: 0 }, sign: {}, open: { F: 'better' }, over: true, began: true, found: [{ id: 'leak', kind: 'fitting', at: [[1, 'door']], much: null }] });
}
window.Walk = {
  /** One house on one Monday, as the phone says it. */
  sum(day, h) { return on_(day, h, (w, x) => { const d = w.over ? decide() : null, m = d && pick(d), st = STAGE[(w.at || 'look').split(':')[0]], q = [x.leak && 'leaks', x.mid && 'midday', x.soil && `soil in bed ${x.soil.bed}`, x.stemDue && 'stems'].filter(Boolean), n = x.open.length;
    return { n: HOUSE[h].n, began: w.began, over: w.over, st, stage: SNAME[st], word: w.over ? wordOf(h, w.look) : '', was: wordOf(h, x.last), move: d ? m ? m.t : 'No move this week' : '', how: m ? m.how : '', send: !!m && ['Climate', 'Water', 'Feed'].includes(m.by), given: given(day, h).length, open: n, also: q.join(', '), asks: !w.over ? [] : [...x.open.filter(o => w.open[o.key] !== 'gone').map(oName), ...w.found.filter(f => !WET[f.id]).map(f => f.id === 'unknown' ? 'the photos' : pName(f.id))], crops: HOUSE[h].crops.map(k => ({ k, n: CROP[k].s, u: (w.over ? w.look[k] : x.last[k]) || 0, w: WORD[((w.over ? w.look[k] : x.last[k]) || 0) + 2] })) }; }); },
  given, last, yours, example,
  /** A Monday begins: what was left is settled once, so a job ticked today stays on the list with its Undo. */
  turn(day) { if (day === '0712' && !at(day).A.began && !at(day).B.began) for (const h of ['A', 'B']) at(day)[h].left = leftOver(h); },
  open(day, h) { S = at(day); S.h = h; const w = W(); if (!w.began || w.over) { w.before = new Set([...due(day, h), ...SCEN[day][h].own].map(j => j[2]).filter(isDone)); if (w.over) w.at = null, w.hist = []; } w.over = false; w.began = true; S.pg = w.at || pages()[0]; S.hist = w.hist || []; up(); },
  /** For the drawing's list of screens: a page, with answers already on it. */
  show(day, h, pg, f) { S = at(day); S.h = h; W().began = true; f && f(W(), S); S.pg = pg; S.hist = []; up(); },
  labs: day => SCEN[day] && SCEN[day].n ? Object.keys(LABS).map(k => ({ k, n: labName(k), d: `${HOUSE[LABS[k].h].n} ${whereW(LABS[k].f.at)}`, src: im(labPic(k)), days: SCEN[day].n, back: !!LAB[k], tag: LAB[k] ? labTag(k) : '' })) : [],
  lab(day, k) { S = at(day); S.h = null; S.r = null; S.hist = []; S.pg = 'lab:' + k; up(); },
  unlab(k) { delete LAB[k]; },
  name(day, h) { S = at(day); S.h = h; S.naming = S[h].found.find(f => f.id === 'unknown'); S.hist = []; S.pg = 'names'; up(); },
  paint(root) { root.querySelectorAll('canvas[data-k]').forEach(c => paint(c, c.dataset.k, +c.dataset.u, 1)); },
  reset() { for (const k in ST) delete ST[k]; for (const k in LAB) delete LAB[k]; S = at('0628'); app.innerHTML = ''; app.hidden = true; document.body.classList.remove('walking'); },
  get taps() { return S.taps; }, get pg() { return S.pg; }, get state() { return S; }
};
function up() { app.hidden = false; document.body.classList.add('walking'); draw(); }
