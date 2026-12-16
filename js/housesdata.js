/* The owner's greenhouses as they are built: size, shape, openings, heaters, fans, cover and what an hour of heat burns. Plain data,
 * read only, and no set point in it (those come with each reading). js/houses.js joins a record to its readings by `id`, and only
 * where the sync service says the greenhouse service is joined to it, so on any other farm this file is never used.
 * From the Houses page's own records, Dec 16, 2026. They move into the plan when a screen can edit them.
 *   heaters       corner of the house; `role` controller, or backup: on a thermostat of its own, which the controller does not see
 *   startsAtF     what a backup's thermostat is set to, or was measured to start at, and the day that was true
 *   drives        what each of the controller's outputs moves, where somebody has stood in the house and seen it (Dec 14 and 15); one that
 *                 is not here has not been looked at, and the screen says so rather than guess
 *   gas           therms an hour of the controller's heat burns, and dollars a therm; null where they are not known
 */
(function (root) {
  'use strict';
  const reznor = { thermsPerHour: 2, dollarsPerTherm: 1.977 };
  const arch = { shape: 'gothic', widthFt: 26, lengthFt: 48, cover: 'twin-wall polycarbonate', doors: ['north', 'south'], benches: 'none', ridgeVent: true, louvers: 4, paddleFans: 2, hafFans: 4, exhaustFans: 0, rollSides: false };
  const backup = { corner: 'se', role: 'backup', startsAtF: 40, asOf: '2026-12-14' };
  root.LRFHousesData = [
    { id: 'a', name: 'Production House A', structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' }, c1: { as: 'louvers', name: 'Louvers' } },
      plan: { ...arch, heaters: [{ corner: 'nw', role: 'controller' }, backup] } },
    { id: 'b', name: 'Production House B', structure: 'Rimol institutional, 26 × 48 ft, polycarbonate', gas: reznor,
      drives: { h1: { as: 'heater', name: 'Main heat' } },
      plan: { ...arch, heaters: [{ corner: 'nw', role: 'controller' }, backup] } },
    // whether the controller's Heat 1 fires the boiler has not been confirmed, so it is not named here; the boiler has a low-limit thermostat of its own; the house was measured holding 56 °F with the controller's heat off
    { id: 'glass', name: 'Glass GH', structure: 'Glass greenhouse', gas: null,
      drives: { c1: { as: 'exhaust', name: 'Exhaust fan 1' }, c2: { as: 'exhaust', name: 'Exhaust fan 2' } },
      plan: { shape: 'glass', widthFt: 14, lengthFt: 37.2, cover: 'glass', doors: ['south'], benches: 'benches', ridgeVent: true,
        heaters: [{ corner: 'nw', role: 'controller' }] }, ownThermostatF: 56, ownThermostatAsOf: '2026-12-13' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
