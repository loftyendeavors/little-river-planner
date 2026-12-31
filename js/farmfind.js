/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Finding where a farm is: a town by its name, a street address, and the name of the town a point is in.
 *
 * Towns come from the government's list of place names (USGS, public domain), which answers a web page itself. Street addresses come
 * from the Census Bureau, which does not, so they are asked for through the plan sync service (worker/lrf-plan-sync.js, POST /place):
 * a planner without sync finds towns only.
 */
(function (root) {
  'use strict';
  const NAMES = 'https://carto.nationalmap.gov/arcgis/rest/services/geonames/MapServer/', TOWNS = 1, VILLAGES = 3;
  const KINDS = ['City', 'Town', 'Village', 'Township', 'Borough'];
  const STATES = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|PR Puerto Rico'
    .split('|').map(s => [s.slice(0, 2), s.slice(3).toUpperCase()]).sort((a, b) => b[1].length - a[1].length);   // the longest first: West Virginia ends in Virginia

  const ZIP = /[\s,]*\b\d{5}(-\d{4})?\s*$/;
  /** "burlington, vermont" as { name: "BURLINGTON", state: "VT" }; the state is '' where none is given. A word alone is a town: Washington is one too. */
  function townOf(text) {
    const words = text.replace(ZIP, '').toUpperCase().replace(/[^\p{L}\d' .,-]/gu, '').replace(/\s+/g, ' ').trim(), comma = words.lastIndexOf(',');
    const tail = comma > 0 ? words.slice(comma + 1).trim() : '';
    const state = STATES.find(([short, long]) => (comma > 0 ? tail === short || tail === long : words.endsWith(` ${short}`) || words.endsWith(` ${long}`)));
    if (!state) return { name: words.replace(/,.*/, '').trim(), state: '' };
    return { name: (comma > 0 ? words.slice(0, comma) : words.slice(0, words.length - (words.endsWith(` ${state[1]}`) ? state[1].length : 2))).trim(), state: state[0] };
  }
  const plain = name => name.replace(new RegExp(`^(${KINDS.join('|')}) of `), '');
  async function names(layer, ask) {
    const answer = await root.fetch(`${NAMES}${layer}/query?${new URLSearchParams({ f: 'json', outFields: 'gaz_name,state_alpha,county_name', outSR: 4326, ...ask })}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const said = answer.ok ? await answer.json() : null;
    if (!said || !Array.isArray(said.features)) throw new Error('The list of places could not be reached.');
    return said.features.filter(f => f.attributes && f.attributes.gaz_name && f.geometry && (f.geometry.points || []).length);
  }
  /** The towns of a name: [{ name: "Burlington, VT", county, lat, lon }]. One town listed twice is one. */
  async function towns(text) {
    const { name, state } = townOf(text), quoted = name.replace(/'/g, "''"), here = state ? ` AND state_alpha='${state}'` : '';
    if (!name) return [];
    // the middle of a village first: a town's own record may be spread over its whole ground
    const found = (await Promise.all([names(VILLAGES, { where: `UPPER(gaz_name)='${quoted}'${here}` }),
      names(TOWNS, { where: `UPPER(gaz_name) IN (${KINDS.map(k => `'${k.toUpperCase()} OF ${quoted}'`).join(',')})${here}` })])).flat();
    const out = new Map();
    for (const { attributes: a, geometry } of found) {
      const key = `${plain(a.gaz_name)}|${a.state_alpha}|${a.county_name}`, [lon, lat] = geometry.points[0];
      if (!out.has(key)) out.set(key, { name: `${plain(a.gaz_name)}, ${a.state_alpha}`, county: a.county_name || '', lat, lon });
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name) || a.county.localeCompare(b.county));
  }
  /** The name of the town a point is in or nearest to, within 10 miles; '' where there is none. */
  async function near({ lat, lon }) {
    const ask = { geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, distance: 16000, units: 'esriSRUnit_Meter' }, wide = Math.cos(lat * Math.PI / 180);
    const far = f => Math.min(...f.geometry.points.map(([x, y]) => Math.hypot((x - lon) * wide, y - lat)));
    for (const layer of [TOWNS, VILLAGES]) {
      const [best] = (await names(layer, ask)).sort((a, b) => far(a) - far(b));
      if (best) return `${plain(best.attributes.gaz_name)}, ${best.attributes.state_alpha}`;
    }
    return '';
  }
  /** A street address, through the sync service { base, key }: [{ name, address, lat, lon }]. */
  async function address(text, service) {
    const answer = await root.fetch(`${service.base}/place`, { method: 'POST', cache: 'no-store', headers: { authorization: `Bearer ${service.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ address: text }) });
    const said = await answer.json().catch(() => null);
    if (!answer.ok || !said || !Array.isArray(said.found)) throw new Error('The address could not be looked up.');
    return said.found;
  }
  const WAY = '(?:road|rd|street|st|lane|ln|avenue|ave|drive|dr|way|court|ct|circle|cir|trail|trl|place|pl|path|terrace|ter)';
  /** "Federal Way, WA": with nothing but a state after it, a name that ends like a road's is a town's. */
  const onlyState = text => {
    const after = text.slice(text.indexOf(',') + 1).replace(ZIP, '').trim().toUpperCase();
    return STATES.some(state => state.includes(after));
  };
  /** A house number, or a road named before its town: no town, so it is not sent to the list of towns. */
  const isAddress = text => /^\s*\d+\S*\s+\S/.test(text) || (new RegExp(`^[^,]*\\S\\s+${WAY}\\.?\\s*,`, 'i').test(text) && !onlyState(text));

  /**
   * What was typed, looked up: { list, street, why }. street: the places are addresses, or stand for one. Without the sync service a street
   * address is found as far as its town, where one is named: the photo is moved from there. why: words for the grower, '' where all is well.
   */
  async function look(text, service) {
    if (!isAddress(text)) {
      const list = await towns(text);
      return { list, street: false, why: list.length ? '' : 'No town by that name. Add the state, as in Dover, DE.' };
    }
    if (service && /^\s*\d/.test(text)) {   // the address service finds a house, not a road
      const list = await address(text, service);
      return { list, street: true, why: list.length ? '' : 'Nothing by that address. Type your town, then move the photo.' };
    }
    const town = text.split(',').slice(1).join(',').replace(ZIP, '').trim();
    if (!town) return { list: [], street: false, why: 'Add your town and state after the street, as in 40 Oak Road, Dover, DE.' };
    const list = await towns(town);
    return { list, street: false, why: list.length ? '' : 'No town by that name. Add the state, as in Dover, DE.' };
  }
  const ROAD = new RegExp(`^\\s*(?:\\d+\\S*\\s+)?(?:(?:north|south|east|west|[nsew])\\.?\\s+)?([\\p{L}][\\p{L}' -]*)\\s+${WAY}\\b`, 'iu');
  /** A name for the farm from its road: "40 Hollow Oak Road" is Hollow Oak Farm. '' for a road whose name says nothing of the place, or none. */
  function farmOf(text) {
    const road = isAddress(text) && ROAD.exec(text.split(',')[0]);
    if (!road || /^(main|county|state|first|second|third)$/i.test(road[1])) return '';
    const typed = road[1], flat = typed === typed.toLowerCase() || typed === typed.toUpperCase();   // O'Hara keeps its own capitals
    return `${flat ? typed.toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase()) : typed} Farm`;
  }

  const api = { towns, near, address, isAddress, townOf, look, farmOf };
  root.LRFFarmFind = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
