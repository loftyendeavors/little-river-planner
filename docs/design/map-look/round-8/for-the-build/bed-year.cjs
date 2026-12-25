// node bed-year.cjs <repository> [plan.json]
// What the Map asks of the plan, worked out with the planner's own engine and nothing else: what stands in a bed on a day, what
// follows, when its ground is open, the fullest day, and the beds with something to do in a week. A reference for the build, not
// the build: it was held against the drawing on his plan of December 24, 2026 (../src/core.json). The README says where they differ.
const fs = require('fs'), path = require('path');
const repo = path.resolve(process.argv[2] || '.'), js = f => require(path.join(repo, 'js', f));
const E = js('engine.js'), Lib = js('library.js'), S = js('succession.js'), FD = js('farmdates.js');
const plan = JSON.parse(fs.readFileSync(process.argv[3] || path.join(__dirname, '../src/core.json'), 'utf8'));
const eng = E.create(plan, Lib), YEAR = 2027, AT_LEAST = 3;
const dates = FD.read(eng).dates, on = md => E.monthDayDate(YEAR, md), frost = on(dates.frostFirst);
const covered = bed => ['greenhouse', 'tunnel'].includes(eng.gardenOf(bed).type);

// ground in soil, and pots, where a group of pots is a bed. Towers, crates and benches are not beds here
const beds = plan.beds.filter(b => b.active !== false && eng.gardenOf(b).active !== false && (eng.isSoilBed(b) || eng.isCt(b)));
const planted = new Map(beds.map(b => [b.id, eng.plantingsIn(b.id).map(p => eng.calc(p)).filter(Boolean).sort((a, z) => a.field - z.field)]));

// open: the planner's own openings (js/succession.js), the whole bed, where at least three of his crops still go in and are picked;
// in a field until the first fall frost
const openings = S.openings(eng, { empty: true }).filter(o => o.whole && new Set(S.fits(eng, o, {}).map(f => f.crop.id)).size >= AT_LEAST)
  .map(o => ({ bed: o.bed.id, from: o.from, to: covered(o.bed) || o.to < frost ? o.to : frost })).filter(o => o.to >= o.from);
const standing = (b, d) => eng.cropsAt(b.id, d);
const openOn = (b, d) => (standing(b, d).length ? null : openings.find(o => o.bed === b.id && o.from <= d && o.to >= d) || null);

/** What comes after what is there on the day: the next crop, or the day the ground is open, whichever is first; null for neither. */
function nextAfter(b, d) {
  const now = standing(b, d), open = openOn(b, d), end = now.length ? new Date(Math.max(...now.map(r => r.last))) : open ? open.to : d;
  const crop = planted.get(b.id).find(r => r.field > end), room = openings.filter(o => o.bed === b.id && o.from > end).sort((a, z) => a.from - z.from)[0];
  if (room && (!crop || room.from < crop.field)) return { open: true, from: room.from };
  return crop ? { crop: crop.c.name, from: crop.field } : null;
}
/** The beds where, in the seven days from d, something goes in, is picked for the first time, or for the last. */
function week(d) {
  const end = E.addDays(d, 6), within = x => x >= d && x <= end;
  return beds.filter(b => planted.get(b.id).some(r => within(r.field) || (r.field <= d && (within(r.first) || within(r.last)))));
}
/** The fullest day: most feet of bed planted; among equal days the one with most beds being picked. */
function fullest() {
  let best = null;
  for (let d = new Date(YEAR, 0, 1); d.getFullYear() === YEAR; d = E.addDays(d, 1)) {
    let feet = 0, picking = 0;
    for (const b of beds) { const now = standing(b, d); if (!now.length) continue; feet += eng.isSoilBed(b) ? eng.capOf(b) : 0; if (now.some(r => r.first <= d && r.last >= d)) picking++; }
    if (!best || feet > best.feet || (feet === best.feet && picking > best.picking)) best = { day: d, feet, picking };
  }
  return best;
}

if (require.main === module) {
  const f = fullest();
  console.log(`${beds.length} beds. Fullest day ${E.d2s(f.day)}: ${f.feet} ft in soil, ${f.picking} beds being picked`);
  console.log('day         planted  open  this week  then: a crop  open  neither');
  for (const t of ['01-21', '04-20', '05-15', '07-08', '07-23', '08-20', '09-15', '10-10', '11-22']) {
    const d = E.s2d(`${YEAR}-${t}`), n = beds.map(b => nextAfter(b, d));
    console.log(`${YEAR}-${t}  ${[beds.filter(b => standing(b, d).length).length, beds.filter(b => openOn(b, d)).length, week(d).length, n.filter(x => x && x.crop).length, n.filter(x => x && x.open).length, n.filter(x => !x).length].map(v => String(v).padStart(7)).join('')}`);
  }
}
module.exports = { beds, openings, standing, openOn, nextAfter, week, fullest };
