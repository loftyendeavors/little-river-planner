/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The owner's greenhouses as they are built: size, shape, openings, heaters, fans, cover and what an hour of heat burns. Plain data,
 * read only, and no set point in it (those come with each reading). js/houses.js joins a record to its readings by `id`, and only
 * where the sync service says the greenhouse service is joined to it, so on any other farm this file is never used. It is the start: what
 * the plan has of a thing (lrfNext.houses) stands over it, joined by LRFHouseControls.record().
 * From the Houses page’s own records, Dec 16, 2026. A thing he changes is saved with the plan and stands over these.
 *   heaters       corner of the house; `role` controller, or backup: on a thermostat of its own, which the controller does not see
 *   startsAtF     what a backup's thermostat is set to. It stays there: 40 °F in both houses (the owner, Dec 16, 2026, 3:03 pm)
 *   drives        what each of the controller's outputs moves, where somebody has stood in the house and seen it (the controls test, Dec 22, 2026); one that
 *                 is not here has not been looked at, and the screen says so rather than guess
 *   gear          what stands in the house: { [kind of js/housecontrols.js GEAR]: { by, n, atF, over, next, and the figures of its ASKS } }. atF: its own thermostat's number;
 *                 over: how much warmer than that the house was measured to stay. `by` is the output that works it,
 *                 or own (a thermostat of its own), always (runs all the time), hand, or ask: nobody has said. `next`: the output it is to go on.
 *                 free: outputs that are joined to nothing
 *                 house, doors, usual (door day), cloth and net are not worked by anything, and have no `by` (js/climatesetup.js)
 *   gas           therms an hour of the controller's heat burns, and dollars a therm; null where they are not known
 */
(function (root) {
  'use strict';
  /* both heaters of A and B are Reznor UDXC-150: 150,000 Btu an hour burned (the owner, Dec 22, 2026, Rimol's list; natural gas) */
  const BTU = 150000;
  const reznor = { thermsPerHour: BTU / 100000, dollarsPerTherm: 1.977 };
  const arch = { shape: 'gothic', widthFt: 26, lengthFt: 48, cover: 'twin-wall polycarbonate', doors: ['north', 'south'], benches: 'none', ridgeVent: true, louvers: 4, paddleFans: 2, hafFans: 4, exhaustFans: 0, rollSides: false };
  const backup = { corner: 'se', role: 'backup', startsAtF: 40 };
  /* where each thing's figures came from (#1046) */
  const QUOTE = 'Rimol’s August 2026 quote', TRIED = 'Tried in the house with you, Dec 22', YOURS = 'Your word, Dec 22';
  const FIRST = 'The planner’s first record, Dec 16', BOBCAT = 'Rimol’s invoice, Jun 2026';
  /* tried one by one with the owner in House A, Dec 22, 2026: Heat 1 is the main heater, Cool 1 all the louvers, Vent C the one roof vent, and Heat 2,
   * Cool 2 to 4 and Vent D move nothing. House B is wired the same (his word, that day). The fan and shutter in the peak run on a thermostat of their own,
   * and are to go on Cool 2 */
  const free = { h2: { as: 'none' }, c2: { as: 'none' }, c3: { as: 'none' }, c4: { as: 'none' }, vent4: { as: 'none' } };
  const gear = {
    heater: { by: 'h1', btu: BTU, fuel: 'natural-gas', src: QUOTE + ', and your word, Dec 22' },
    backup: { by: 'own', atF: 40, btu: BTU, fuel: 'natural-gas', src: 'Thermostat: your word, Dec 16. Size: ' + QUOTE },
    ridge: { by: 'vent3', long: 48, src: QUOTE }, louvers: { by: 'c1', n: 4, size: 36, src: QUOTE }, exhaust: { by: 'none', n: 0, src: TRIED },
    shutter: { by: 'own', n: 1, cfm: 2697, next: 'c2', src: TRIED }, haf: { by: 'always', n: 4, cfm: 1410, src: QUOTE }, paddle: { by: 'always', n: 2, src: YOURS },
    doors: { n: 2, wide: 8, high: 8, kind: 'Slides', src: YOURS }, usual: { set: false, which: 'Both', far: 'All the way', o: 9, c: 16, t: 70 },
    cloth: { color: 'White', op: 20, side: 'East', wide: 20, long: 48, src: YOURS }, house: { wide: 26, long: 48, cover: 'Polycarbonate', src: QUOTE }
  };
  const data = [
    { id: 'a', name: 'Production House A', hotAm2026: 57, cloth2026: { on: '07-27', cooler: 0.7, err: 1.9 }, structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' }, ...free }, gear,
      plan: { ...arch, heaters: [{ corner: 'sw', role: 'controller' }, backup] } },
    { id: 'b', name: 'Production House B', hotAm2026: 37, cloth2026: { on: '07-27', cooler: 0.2, err: 2.6 }, structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' }, ...free }, gear,
      plan: { ...arch, heaters: [{ corner: 'sw', role: 'controller' }, backup] } },
    // tried one by one with the owner in the house, Dec 22, 2026: Heat 1 fires the boiler, Cool 1 opens the front louvers, Cool 2 runs the exhaust fan, Vent C opens the roof vents and
    // Vent D the side vents; Heat 2, Cool 3 and Cool 4 move nothing. The boiler also has a fail-safe thermostat of its own, wired to a low of 50 °F and left there (the owner, Dec 16, 2026, 3:03 pm).
    // With the controller's heat off the sensor was measured at 48 to 49 °F on cold nights (27 to 35 °F outside, Dec 17 to 22, 2026) and 57 to 58 on mild ones (54 to 55 outside),
    // so the estimates go by 49 and the page shows the thermostat's 50 (#1054)
    // the two ceiling fans always run, there are no circulation fans, and the lights are not in yet (the owner, that day)
    { id: 'glass', name: 'Glass GH', structure: 'Glass greenhouse', gas: null,
      drives: { h1: { as: 'heater', name: 'Boiler' }, h2: { as: 'none' }, c1: { as: 'louvers', name: 'Front louvers' }, c2: { as: 'exhaust', name: 'Exhaust fan' }, c3: { as: 'none' }, c4: { as: 'none' } },
      gear: { boiler: { by: 'own', atF: 50, over: -1, src: 'Heat 1: tried in the house with you, Dec 22. Fail-safe: your word, Dec 16' }, ridge: { by: 'vent3', src: TRIED }, sides: { by: 'vent4', src: TRIED },
        louvers: { by: 'c1', n: 2, src: TRIED }, exhaust: { by: 'c2', n: 1, src: TRIED }, paddle: { by: 'always', n: 2, src: TRIED }, lights: { by: 'none', src: YOURS },
        doors: { n: 1, src: FIRST }, house: { wide: 14, long: 37, cover: 'Glass', src: FIRST } },
      plan: { shape: 'glass', widthFt: 14, lengthFt: 37.2, cover: 'glass', doors: ['south'], benches: 'benches', ridgeVent: true,
        heaters: [{ corner: 'nw', role: 'controller' }] }, ownThermostatF: 49 },
    // the cucumber house is being built and is not on the controller: it has a record, for the page its equipment is set up on, and no other (#1046)
    { id: 'cuke', name: 'Cuke house', structure: 'Rimol Bobcat. Being built', offController: true, gas: null, drives: {}, plan: null,
      gear: { sides: { by: 'motor', long: 44, src: 'Rimol’s invoices, Jun and Nov 2026' }, louvers: { by: 'motor', n: 1, size: 24, src: BOBCAT },
        shutter: { by: 'ask', n: 1, cfm: 2697, src: BOBCAT }, haf: { by: 'ask', n: 2, cfm: 1020, src: BOBCAT }, net: { mesh: '50 mesh', src: YOURS },
        doors: { n: 1, wide: 3.5, high: 7, kind: 'Slides', src: BOBCAT }, house: { wide: 16, long: 44, cover: 'Poly film', src: 'Your word, Nov 15' } } }
  ];
  root.LRFHousesData = data;
  if (typeof module === 'object' && module.exports) {
    module.exports = data;
  }
})(typeof window !== 'undefined' ? window : globalThis);
