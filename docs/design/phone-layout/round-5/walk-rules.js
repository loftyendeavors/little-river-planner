(() => {
/* What the plants say, and the one move that answers it. No screen code here.
   Figures and directions come from the project's crop steering file (claude/crop-steering-knowledge.md), by section.
   Look: -2 lean, -1 a little lean, 0 right, 1 a little bullish, 2 bullish. */
const LOOK = { '-2': 'Lean', '-1': 'Slightly lean', 0: 'Right', 1: 'Slightly bullish', 2: 'Bullish' };
const low = s => s[0].toLowerCase() + s.slice(1);

/* Second signs: [id, name, picture, counts]. Asked only in the first week a crop is off, when they decide whether to move now or wait.
   counts 0: set about six weeks ago, when the buds formed (6a). It gives a job, never a move. */
const SIGNS = {
  tom: {
    bull: [['curl', 'Tops curled tight', 'sg-ball', 1], ['pale', 'Oversized pale flowers', 'sg-flower', 1], ['shoot', 'Suckers on clusters', 'sg-shoot', 0]],
    lean: [['small', 'Small weak flowers', 'sg-small', 1], ['pale2', 'Pale new leaves', 'sg-pale', 1]]
  }
};

const CROPS = {
  full: { n: 'Full size', s: 'Full-size tomatoes', where: 'beds 2 to 4', beds: [2, 3, 4], tom: 1 },
  cherry: { n: 'Cherry', s: 'Cherry tomatoes', where: 'bed 1', beds: [1], tom: 1 },
  pepper: { n: 'Peppers', s: 'Peppers', where: 'beds 2 and 3', beds: [2, 3] },
  cuke: { n: 'Cucumbers', s: 'Cucumbers', where: 'bed 1', beds: [1] }
};
/** Are second signs worth asking? Only for a tomato that's off, and wasn't off the same way last week. */
const needsSigns = (crop, look, lastWeek) => !!(CROPS[crop].tom && look && Math.sign(lastWeek || 0) !== Math.sign(look));

/** Does this crop ask for a move? One look is one sign. It takes two signs, or the same side two weeks running (6a, 7e). */
function asks(crop, look, signs, lastWeek, stem) {
  if (!look) return { speaks: false, dir: 0 };
  const dir = Math.sign(look), set = CROPS[crop].tom ? SIGNS.tom[dir > 0 ? 'bull' : 'lean'] : [], now = set.filter(s => s[3] && signs.includes(s[0])).length;
  const again = Math.sign(lastWeek || 0) === dir;
  const gauge = CROPS[crop].tom && stem ? (dir > 0 ? stem > 12 : stem < 8) : false; // 6a: over 12 mm leafy, under 8 lean
  const second = now >= (Math.abs(look) === 2 ? 1 : 2) || gauge;
  return { speaks: CROPS[crop].tom ? again || second : again, dir, again, now, gauge };
}

/* The levers. off(c) gives the reason a lever can't be used this week, or nothing. c: the week, the crop, what was found. */
const HOT = 85; // 3: day air ceiling for tomato, vent or shade to stay under
const badWater = c => c.found.some(p => p === 'ber' || p === 'split') ? 'Not with blossom end rot or split fruit.' : '';
const hotNo = c => c.high >= HOT ? `The house already hits ${c.high}°.` : '';
const LEVERS = {
  tomFruit: [
    { id: 'days', by: 'Climate', t: 'Warmer days', how: 'Vents open 2° later. Nights the same.', why: 'A wider gap between day and night pushes a tomato to fruit.', air: 1, sure: 'New England, Ontario and Greenhouse Canada agree. None gives a size.', off: hotNo },
    { id: 'drier', by: 'Water', t: 'Drier beds', how: c => `Skip water on the next bright day, ${c.where}.`, why: 'Letting the bed run down once, and holding it there, pushes to fruit.', sure: 'Guides agree on the direction. One skipped day is our own sum for your beds.', off: c => badWater(c) || (c.soil === 'dry' ? 'You found dry soil.' : '') },
    { id: 'more', by: 'By hand', t: 'More fruit', how: c => `Leave ${c.keep + 1} per new cluster, not ${c.keep}.`, why: 'More fruit pulls sugar away from the leaves.', slow: 1, sure: 'Your method, and trials back it.', off: c => c.crop === 'cherry' ? 'Cherry clusters aren’t pruned.' : c.found.includes('drop') ? 'Blossoms are dropping. Keep every fruit that sets.' : '' },
    { id: 'leaf', by: 'By hand', t: 'Fewer leaves', how: 'Take 2 extra per plant, this week only.', why: 'Less leaf for the same fruit leans the plant to fruit. It costs some growth.', sure: 'Your rule.' },
    { id: 'feed', by: 'Feed', t: 'Stronger feed', how: 'One step up at the next fill.', why: 'Stronger feed makes water harder to take up, which slows leaf.', all: 1, slow: 1, sure: 'A weak lever. In one trial it only made fruit smaller.' }
  ],
  tomLeaf: [
    { id: 'cooler', by: 'Climate', t: 'Cooler, day and night', how: '2° lower all round.', why: 'The week was dull and the house ran warm for it. That makes thin plants.', air: 1, sure: 'Ontario and Dutch practice.', off: c => c.light !== 'dull' ? 'The week was bright. They aren’t short of light.' : '' },
    { id: 'close', by: 'Climate', t: 'Cooler days', how: 'Vents open 2° sooner. Nights the same.', why: 'Day and night closer together puts more into leaf and stem.', air: 1, sure: 'Growers’ guides agree. None gives a size.', off: hotNo },
    { id: 'fewer', by: 'By hand', t: 'Less fruit', how: c => `Leave ${c.keep - 1} per new cluster, not ${c.keep}.`, why: 'A lighter load leaves more for the top of the plant.', slow: 1, sure: 'Your method, and trials back it.', off: c => c.crop === 'cherry' ? 'Cherry clusters aren’t pruned.' : '' },
    { id: 'fuller', by: 'Water', t: 'Fuller beds', how: c => `Same minutes in more, shorter runs, ${c.where}.`, why: 'Beds that never run down push to leaf.', sure: 'Ontario and Kentucky agree on the direction.', off: c => c.soil === 'wet' ? 'You found wet soil.' : badWater(c) }
  ],
  pepperFruit: [{ id: 'nights', by: 'Climate', t: 'Warmer nights', how: '3° warmer. Days the same.', why: 'Big flowers on thick stalks mean nights are too cool.', air: 1, sure: 'One guide, Alberta, for bell peppers.' }, { id: 'bagdry', by: 'Water', t: 'Drier bags', how: 'Fewer, longer waterings, peppers only.', why: 'A drier bag slows leaf.', sure: 'General practice. Not tested in your mix.' }],
  pepperLeaf: [{ id: 'cool3', by: 'Climate', t: 'Cooler, day and night', how: '3° lower all round.', why: 'Small weak flowers mean the plant is running too fast.', air: 1, sure: 'One guide, Alberta, for bell peppers.' }, { id: 'bagwet', by: 'Water', t: 'Wetter bags', how: 'More, shorter waterings, peppers only.', why: 'A moist bag pushes to leaf.', sure: 'General practice. Not tested in your mix.' }],
  cukeFruit: [{ id: 'nights', by: 'Climate', t: 'Warmer nights', how: '3° warmer. Days the same.', why: 'A thick, bunched tip comes from cool nights.', air: 1, sure: 'Two guides, Alberta and Greenhouse Canada.' }, { id: 'bagdryc', by: 'Water', t: 'Drier bags', how: 'Fewer, longer waterings, cucumbers only.', why: 'A drier bag slows leaf.', sure: 'General practice. Not tested in your mix.' }],
  cukeLeaf: [{ id: 'small', by: 'By hand', t: 'Pick smaller', how: 'And take off bent fruit, for a week.', why: 'Less fruit hanging lets the tip catch up.', sure: 'The swings are measured. How many to take is one guide’s figure.' }, { id: 'wide', by: 'Climate', t: 'Warmer days', how: '3° warmer for three days, then back.', why: 'A thin tip can mean day and night are too close.', air: 1, sure: 'One guide, Alberta.' }]
};
const listFor = (crop, dir) => LEVERS[CROPS[crop].tom ? (dir > 0 ? 'tomFruit' : 'tomLeaf') : crop + (dir > 0 ? 'Fruit' : 'Leaf')];

/** The week's answer for a house. week: {light, high}. looks: {crop: look}. One crop leads: the one that asks, most beds first. */
function decide({ crops, looks, signs, last, stem, found, soil, week, keep, tried }) {
  const A = crops.map(k => ({ k, look: looks[k] || 0, ...asks(k, looks[k] || 0, signs[k] || [], last[k], k === 'full' ? stem : null) }));
  const off = A.filter(a => a.look), up = A.filter(a => a.speaks).sort((a, b) => CROPS[b.k].beds.length - CROPS[a.k].beds.length || Math.abs(b.look) - Math.abs(a.look));
  if (!up.length) return { kind: off.length ? 'watch' : 'none', off, all: A };
  const a = up[0], c = { ...week, crop: a.k, where: CROPS[a.k].where, found, soil, keep };
  const others = A.filter(x => x.k !== a.k), clash = others.some(x => x.look && Math.sign(x.look) === -a.dir);
  const L = listFor(a.k, a.dir).map(m => {
    const how = typeof m.how === 'function' ? m.how(c) : m.how;
    let no = m.off ? m.off(c) : ''; if (!no && tried && tried.id === m.id && tried.crop === a.k) no = 'Last week’s move. It didn’t bring them back.'; if (!no && clash && (m.air || m.all)) no = `It would push the ${low(CROPS[others.find(x => x.look).k].s)} further off.`;
    const also = (m.air || m.all) && others.length ? others.filter(x => !x.look).map(x => `${CROPS[x.k].s} get it too: same ${m.air ? 'air' : 'tanks'}.`)[0] || '' : '';
    return { ...m, how, no, also };
  });
  const ok = L.filter(m => !m.no); return { kind: ok.length ? 'move' : 'stuck', lead: a, all: A, off, clash, list: [...ok, ...L.filter(m => m.no)], first: ok[0], c };
}
/** The leachate check, one crop. d: {in, out} in ounces, ec of the drain or nothing.
   10 to 20% drained: Florida HS1274 (about 10, not over 20) for soilless bags. EC bands: the planner's own (js/waterfeed.js), Alberta for peppers, Alabama and Florida for cucumbers.
   The drain share decides first. EC only speaks when the share is right, or when a lot drains and it's still salty. */
const EC = { cuke: [2.0, 2.8], pepper: [3.5, 4.0] }, SHARE = [10, 20];
function leach(k, d) {
  if (!d) return null; const pct = Math.round(d.out / d.in * 100), [lo, hi] = EC[k], salt = d.ec == null ? 0 : d.ec > hi ? 1 : d.ec < lo ? -1 : 0, n = CROPS[k].n, ecT = d.ec == null ? '' : `drain EC ${d.ec.toFixed(1)}, aim for ${lo.toFixed(1)} to ${hi.toFixed(1)}`;
  if (pct < SHARE[0]) return { pct, at: -1, salt, word: 'Too little', say: 'Salt builds up in the bag. Water 1 minute longer.', job: [`${n}: water 1 minute longer`, `${pct}% drained, aim for 10 to 20%`] };
  if (pct > SHARE[1] && salt <= 0) return { pct, at: 1, salt, word: 'Too much', say: 'It washes feed out. Water 1 minute less.', job: [`${n}: water 1 minute less`, `${pct}% drained, aim for 10 to 20%`] };
  if (pct > SHARE[1]) return { pct, at: 1, salt, word: 'Too much, and salty', say: 'Plenty drains and it’s still salty, so the feed is too strong.', job: ['Check the House B feed strength', ecT] };
  if (salt > 0) return { pct, at: 0, salt, word: 'Right, but salty', say: 'Give one long watering to rinse the bags.', job: [`${n}: one long watering to rinse the bags`, ecT] };
  if (salt < 0) return { pct, at: 0, salt, word: 'Right, but weak', say: 'The feed may be too weak. Check it.', job: ['Check the House B feed strength', ecT] };
  return { pct, at: 0, salt, word: 'Right', say: '10 to 20% is right.', job: null };
}
/** What to do about a problem that's spread or isn't better. */
const ACTS = { thrips: 'Treat the thrips', aphids: 'Treat the aphids', mites: 'Treat the spider mites', mold: 'Take off leaves with leaf mold', mildew: 'Take off leaves with powdery mildew', spots: 'Take off leaves with spots', gray: 'Cut out the gray mold', ber: 'Pick off fruit with end rot', split: 'Pick the split fruit', drop: 'Keep every fruit that sets', ylow: 'Check the magnesium', ytop: 'Check iron and pH', purple: 'Check the root temperature' };
/** Jobs the answers lead to. Every question in the walk ends in a move or one of these. Each: [id, what, why]. */
const ZN = ['door', 'middle', 'back'];
const spots = at => { const by = {}; [...at].sort().forEach(a => { const [b, z] = a.split('|'); (by[b] = by[b] || []).push(+z); }); return Object.entries(by).map(([b, z]) => `bed ${b}${z.length < 3 ? ' ' + z.map(i => ZN[i]).join(' and ') : ''}`).join(', '); };
function jobs({ house, walk, open, odd, move }) {
  const J = []; if (house === 'A') J.push(['low', 'Lower the plants', 'and take leaves touching the ground']); else J.push(['low', 'Lower the cucumbers', '']);
  if (!walk) return J; const shoots = Object.values(walk.signs || {}).some(x => x.includes('shoot')); if (shoots) J.push(['shoot', 'Snap suckers off the clusters', '']);
  if (move === 'leaf') J.push(['mv', 'Take 2 extra leaves per plant', 'this week’s move']); if (move === 'small') J.push(['mv', 'Pick cucumbers small, take off bent fruit', 'this week’s move']);
  for (const p of open) if (p.last === 'No better' || p.last === 'Many') J.push(['p-' + p.p, ACTS[p.p], spots(p.at)]);
  if (odd && walk.soil) J.push(walk.soil === 'dry' ? ['soil', 'Check the drip line', `bed ${odd[0]} ${ZN[odd[1]]}`] : ['soil', 'Reseat the soil sensor', `bed ${odd[0]} ${ZN[odd[1]]}`]);
  if (walk.set) J.push(['set', 'Keep every fruit that sets', 'no cluster pruning this week']);
  for (const k of ['cuke', 'pepper']) { const r = leach(k, walk.drain?.[k]); if (r && r.job) J.push(['dr-' + k, ...r.job]); }
  return J;
}
window.RULES = { decide, leach, SIGNS_: SIGNS, needsSigns };
if (typeof module !== 'undefined') module.exports = { ACTS, leach, decide, asks, jobs, needsSigns, spots, LEVERS, SIGNS, CROPS, LOOK };

})();
