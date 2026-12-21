/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The owner's greenhouses as they are built: size, shape, openings, heaters, fans, cover and what an hour of heat burns. Plain data,
 * read only, and no set point in it (those come with each reading). js/houses.js joins a record to its readings by `id`, and only
 * where the sync service says the greenhouse service is joined to it, so on any other farm this file is never used.
 * From the Houses page's own records, Dec 16, 2026. They move into the plan when a screen can edit them.
 *   heaters       corner of the house; `role` controller, or backup: on a thermostat of its own, which the controller does not see
 *   startsAtF     what a backup's thermostat is set to. It stays there: 40 °F in both houses (the owner, Dec 16, 2026, 3:03 pm)
 *   drives        what each of the controller's outputs moves, where somebody has stood in the house and seen it (Dec 14 and 15); one that
 *                 is not here has not been looked at, and the screen says so rather than guess
 *   gear          what stands in the house: { [kind of js/housecontrols.js GEAR]: { by, n, atF, over, next, and the figures of its ASKS } }. atF: its own thermostat's number;
 *                 over: how much warmer than that the house was measured to stay. `by` is the output that works it,
 *                 or own (a thermostat of its own), always (runs all the time), hand, or ask: nobody has said. `next`: the output it is to go on.
 *                 free: outputs that are joined to nothing
 *   gas           therms an hour of the controller's heat burns, and dollars a therm; null where they are not known
 */
(function (root) {
  'use strict';
  const reznor = { thermsPerHour: 2, dollarsPerTherm: 1.977 };
  const arch = { shape: 'gothic', widthFt: 26, lengthFt: 48, cover: 'twin-wall polycarbonate', doors: ['north', 'south'], benches: 'none', ridgeVent: true, louvers: 4, paddleFans: 2, hafFans: 4, exhaustFans: 0, rollSides: false };
  const backup = { corner: 'se', role: 'backup', startsAtF: 40 };
  /* the louvers are on Cool 1 in both houses and Cool 2, 3 and 4 are joined to nothing; an exhaust fan is to go on Cool 2 (the owner, Dec 16, 2026, 1:57 pm) */
  const free = { c2: { as: 'none' }, c3: { as: 'none' }, c4: { as: 'none' } };
  /* both heaters of A and B are Reznor UDX 200: 200,000 Btu an hour burned */
  const gear = {
    heater: { by: 'h1', btu: 200000 }, backup: { by: 'own', atF: 40 }, ridge: { by: 'vent3' }, louvers: { by: 'c1', n: 4 },
    exhaust: { by: 'none', n: 0, next: 'c2' }, shutter: { by: 'ask', n: 1 }, haf: { by: 'always', n: 4 }, paddle: { by: 'always', n: 2 }
  };
  root.LRFHousesData = [
    { id: 'a', name: 'Production House A', structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' }, ...free }, gear,
      plan: { ...arch, heaters: [{ corner: 'nw', role: 'controller' }, backup] } },
    { id: 'b', name: 'Production House B', structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' }, ...free }, gear,
      plan: { ...arch, heaters: [{ corner: 'nw', role: 'controller' }, backup] } },
    // whether the controller's Heat 1 fires the boiler has not been confirmed, so it is not named here; the boiler has a fail-safe thermostat of its own, wired to a low of 50 °F and left there (the owner, Dec 16, 2026, 3:03 pm).
    // With the controller's heat off the house's sensor was measured staying at 55 to 57 °F every night, so the estimates go by 56 and the page shows 50
    // one exhaust fan, and a louver in the wall opposite it (the owner, Dec 17, 2026, 11:26 am). Cool 1 and Cool 2 were down as two fans: which works the fan and which the louver has not been said
    { id: 'glass', name: 'Glass GH', structure: 'Glass greenhouse', gas: null,
      drives: {},
      gear: { boiler: { by: 'own', atF: 50, over: 6 }, ridge: { by: 'vent3' }, louvers: { by: 'ask', n: 1 }, exhaust: { by: 'ask', n: 1 }, paddle: { by: 'own', n: 2 }, lights: { by: 'ask' } },
      plan: { shape: 'glass', widthFt: 14, lengthFt: 37.2, cover: 'glass', doors: ['south'], benches: 'benches', ridgeVent: true,
        heaters: [{ corner: 'nw', role: 'controller' }] }, ownThermostatF: 56 }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
