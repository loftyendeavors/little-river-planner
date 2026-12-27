'use strict';
/* Farms of a new grower, who has arranged nothing on the Map yet: made of the made-up farm's own crops and varieties, on other ground.
 *   field    one field of 120 beds, 30 inches by 100 feet
 *   level    the same with beds that run west to east, 60 of them
 *   blocks   four blocks of 24 beds and two tunnels
 *   small    two gardens of 12 beds, one with beds that run west to east
 *   beside   a field of 80 beds with a garden and a tunnel at its side
 * usage: require('./farm/new_farms.cjs')(plan, name), or node new_farms.cjs <app-dir> <plan.json> <name>, which writes the plan out
 */
const FT = 0.25;   // feet to one of the map's pixels
const bed = (w, l, step) => ({ w, l, step });
const FARMS = {
  field: [['Big Field', 0, 0, 120, bed(2.5, 100, 5)]],
  level: [['Big Field', 0, 0, 60, { ...bed(2.5, 100, 5), level: true }]],
  blocks: [['Home Block', 0, 0, 24, bed(3.5, 50, 5)], ['Pond Block', 140, 0, 24, bed(3.5, 50, 5)], ['Orchard Block', 0, 82, 24, bed(3.5, 50, 5)], ['Far Block', 140, 82, 24, bed(3.5, 50, 5)],
    ['Tunnel 1', 284, 0, 3, { ...bed(5, 50, 8), type: 'tunnel' }], ['Tunnel 2', 284, 82, 3, { ...bed(5, 50, 8), type: 'tunnel' }]],
  small: [['Home Garden', 0, 0, 12, bed(3.5, 40, 5)], ['Creek Garden', 78, 6, 12, { ...bed(3.5, 40, 5), level: true }]],
  beside: [['Big Field', 0, 0, 80, bed(2.5, 100, 5)], ['Home Garden', 420, 0, 12, bed(3.5, 40, 5)], ['Tunnel 1', 420, 60, 3, { ...bed(5, 40, 8), type: 'tunnel' }]]
};
const RUNS = [4, 2, 2, 0, 5, 3, 2, 6, 4, 4, 4, 2];   // beds in a row with one variety; 0: two beds stay open

module.exports = (plan, name) => {
  const gardens = [], beds = [], plantings = [], [like] = plan.gardens, soil = plan.beds.find(b => b.type === 'RB'), seen = new Set();
  const kinds = plan.plantings.filter(p => p.varietyId && p.date > '2027-05-25' && p.date < '2027-07-05' && !p.count && !seen.has(p.varietyId) && seen.add(p.varietyId)).map(({ date, cropId, varietyId }) => ({ date, cropId, varietyId }));
  let at = 0;
  for (const [title, x, y, n, { w, l, step, level, type }] of FARMS[name]) {
    const id = `g-${title.toLowerCase().replace(/ /g, '-')}`;
    const { mapScale, onMap, measuredSize, ...rest } = like;
    gardens.push({ ...rest, id, name: title, type: type || 'field', order: gardens.length });
    for (let i = 0, run = 0, left = RUNS[0]; i < n; i++) {
      const px = level ? { x: (x + l / 2) / FT, y: (y + i * step + w / 2) / FT, rot: 90 } : { x: (x + i * step + w / 2) / FT, y: (y + l / 2) / FT, rot: 0 }, bedId = `${id.slice(2)}-${i + 1}`;
      beds.push({ ...soil, id: bedId, bed: String(i + 1), gardenId: id, orient: level ? 'EW' : 'NS', w, l, note: '', px });
      if (RUNS[run] && i < n - n / 20) plantings.push({ id: `n${plantings.length + 1}`, bedId, ft: l, ...kinds[at % kinds.length] });
      if (--left > 0 || (left === 0 && !RUNS[run])) continue;
      at++;
      run = (run + 1) % RUNS.length;
      left = RUNS[run] || 1;
    }
  }
  return { ...plan, gardens, beds, plantings, map: { ftPerPx: FT }, nursery: { ...plan.nursery, batches: [] }, liveTrayPlans: [] };
};

if (require.main === module) {
  const [app, file, name] = process.argv.slice(2), path = require('path'), IO = require(path.resolve(app, 'js/planio.js')), raw = JSON.parse(require('fs').readFileSync(file, 'utf8'));
  process.stdout.write(JSON.stringify(module.exports(raw.format ? IO.unpack(raw) : IO.split(raw).core, name)));
}
