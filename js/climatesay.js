/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The one sentence at the head of the Climate page: what matters most at the greenhouses now, and what to do about it. Rules only: it is
 * given facts and gives words, it draws nothing and asks for nothing, and it says no more than the facts hold.
 *
 * Each thing that could lead is a point. They stand in a fixed order and the first one leads; the next one follows it in short:
 *   1 danger        a house that is not read, an alarm, a house under its set point, a change or a run that did not go through
 *   2 wind          an advisory, or gusts of 35 mph or more, by what the controllers say of the vents
 *   3 other warning the weather service's own words
 *   4 at odds       old readings; heat on while the vents or fans run; a house that would overheat with everything switched off
 *   5 the night     frost, a cold night, or heat that will be called on (a mild night leaves the lead to the day until noon)
 *   6 the day       bright or dull, and how warm
 *   7 all is well   only as far as it is known: how the houses stand, and that no heat is needed
 * What a house's own reading says cannot be ticked away; the wind can, and the next point leads.
 *
 * say(facts) -> { key, level: 'alert' | 'watch' | 'ok', text, short, more, item, takes }. short: what is left of it once it is put away, empty when
 * nothing is the matter; item: the line of "Needs you" it takes in, or ''; takes: every such line.
 * facts: {
 *   now, ms; sunset, sunrise (ms, or null);
 *   houses: [{ id, name, tempF, setF, heatOn, ventPct, fansOn, ageMin, silent, old, under, alarm, stopped, sealed, peak: { v, ms } | null,
 *              night: { by: 'controller' | 'other' | '', ms, lowF, boiler, atF } | null }]   null for what is not known
 *   wind: { name, gust, from, to, item } | null     warnings: [{ name, title, item }]     strays: [{ what, house, item }]
 *   low: { v, ms } | null     day: { highF, skyPct } | null
 * }
 */
(function (root) {
  'use strict';
  const HOUR = 3600000, GUST = 35, FROST = 32, COLD = 40, HOT = 90;
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  /** An hour in words, to the hour: "2 pm", "noon", "midnight". */
  function hour(ms) {
    const h = new Date(Math.round(ms / HOUR) * HOUR).getHours();
    return h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
  }
  /** The same with its day, where it is neither today nor the night that begins today. */
  function when(ms, now) {
    const at = new Date(Math.round(ms / HOUR) * HOUR), near = sameDay(at, now) || at - now < 24 * HOUR && at.getHours() < 8;
    return hour(ms) + (near ? '' : ' ' + at.toLocaleDateString([], { weekday: 'long' }));
  }
  const both = words => words.join(', ').replace(/, ([^,]*)$/, ' and $1');
  /** "House A", "Houses A and B", "Houses A and B and Glass GH"; all of them: "every house". */
  function named(list, all) {
    if (all && all.length > 2 && list.length === all.length) return 'every house';
    const plain = list.filter(h => /^House /.test(h.name)), rest = list.filter(h => !/^House /.test(h.name));
    if (plain.length < 2) return both(list.map(h => h.name));
    return both(['Houses ' + (rest.length ? plain.map(h => h.name.slice(6)).join(', ') : both(plain.map(h => h.name.slice(6)))), ...rest.map(h => h.name)]);
  }
  const big = s => s[0].toUpperCase() + s.slice(1);
  const span = minutes => (minutes < 90 ? `${Math.round(minutes)} minutes` : `${Math.round(minutes / 60)} hours`);
  /** "58°F", or "56 to 58°F". */
  function range(list) {
    const v = list.map(h => Math.round(h.tempF)), lo = Math.min(...v), hi = Math.max(...v);
    return lo === hi ? `${lo}°F` : `${lo} to ${hi}°F`;
  }

  // ── the points ──
  function dangers(f) {
    const out = [], quiet = f.houses.filter(h => h.silent), add = (key, houses, text, more, brief, item = '') => out.push({ key, level: 'alert', text, more, brief: brief || text, item, takes: houses.map(h => `${h.id}-${key}`) });
    if (quiet.length) {
      const all = quiet.length === f.houses.length, age = Math.min(...quiet.map(h => (fin(h.ageMin) ? h.ageMin : Infinity)));
      add('silent', quiet, `${all ? 'No reading from any house' : `No reading from ${named(quiet)}`}${Number.isFinite(age) ? ` for ${span(age)}` : ''}.`, `Check that the controller${quiet.length > 1 ? 's are' : ' is'} online in HeadGrower.`);
      if (all) out[0].takes.push('all-silent');   // the one line that stands for them all
    }
    for (const h of f.houses.filter(q => !q.silent && q.alarm)) add('alarm', [h], `The alarm is on in ${h.name}: ${h.alarm}.`, `It read ${Math.round(h.tempF)}°F. Look at the house first.`, `The alarm is on in ${h.name}.`);
    const cold = f.houses.filter(h => !h.silent && !h.old && h.under > 3);
    if (cold.length) {
      const most = Math.round(Math.max(...cold.map(h => h.under))), off = cold.filter(h => !h.heatOn), one = cold.length === 1;
      const what = one ? `${cold[0].name} is ${most}° below its set point` : `${big(named(cold, f.houses))} ${cold.length === f.houses.length && cold.length > 2 ? 'is' : 'are'} below set point, by up to ${most}°`;
      const heat = !off.length ? ', with the heat on' : off.length === cold.length ? ', and the heat is off' : `, and the heat is off in ${named(off)}`;
      // a house whose doors have been looked at says which it is, the doors or the heater (#1118)
      const known = one && cold[0].check;
      add('under', cold, `${what}${heat}.`, `${one ? `${Math.round(cold[0].tempF)}°F inside, set to ${Math.round(cold[0].setF)}°F. ` : ''}${known ? known.say : off.length ? 'Check why the heater has not started.' : 'Check that the burner is lit and nothing stands open.'}`, `${what}.`);
    }
    for (const h of f.houses.filter(q => !q.silent && !q.old && q.check && !(cold.length === 1 && cold[0] === q))) out.push({ key: 'weak', level: 'watch', text: `${h.name}: ${h.check.say}`, more: h.check.kind === 'doors' ? h.check.action : '', brief: `${h.name}: ${h.check.say}`, item: '', takes: [h.id + '-weak'] });
    for (const h of f.houses.filter(q => !q.silent && q.stopped)) add('stopped', [h], `A change to ${h.name} did not go through.`, 'Nothing more is sent there until you allow it on the Houses page.');
    for (const s of f.strays || []) add('stray', [], `${s.what} in ${s.house} did not switch off again.`, 'The controller still has this in Auto, so it can come on by itself. Switch it off on the panel.', '', s.item);
    return out;
  }
  function wind(f) {
    const w = f.wind;
    if (!w || !(w.gust >= GUST)) return [];
    const on = w.from <= f.now + HOUR / 2, known = f.houses.filter(h => !h.silent && !h.old && fin(h.ventPct)), open = known.filter(h => h.ventPct > 0), dark = f.houses.filter(h => !known.includes(h));
    const from = !on ? `from ${when(w.from, f.now)}` : w.to ? `until ${when(w.to, f.now)}` : 'now', gusts = `gusts to ${w.gust} mph`;
    let text;
    if (open.length) text = `Close up ${open.length === f.houses.length && open.length > 1 ? '' : named(open) + ' '}${on ? 'now' : 'before ' + when(w.from, f.now)}: ${gusts}${open.length === 1 ? ', and its vents are open' : open.length === f.houses.length ? ', with vents open in every house' : ', and their vents are open'}.`;
    else text = `${big(gusts)} ${from}. ${!known.length ? 'Check that the vents are shut and the doors latched.' : dark.length ? `Check the vents of ${named(dark)}, and every door.` : 'The vents are shut, so check the doors.'}`;
    const until = on || !w.to ? '' : ` until ${when(w.to, f.now)}`, more = [`${w.name || 'High wind'}${until}.`, open.length ? 'Latch the doors too.' : '', open.length && dark.length ? `The vents of ${named(dark)} are not known.` : ''].filter(Boolean).join(' ');
    return [{ key: 'wind', level: 'alert', text, more, brief: `${big(gusts)} ${from}${open.length ? ', vents open' : ''}.`, item: w.item || '' }];
  }
  /** The other notices that stand, as one point: the first leads with its hours, and the rest are named after it. */
  function warnings(f) {
    const [first, ...rest] = f.warnings || [];
    if (!first) return [];
    const names = both([...new Set(rest.map(w => w.name))]);
    return [{ key: 'warning', level: 'alert', text: first.title + '.', more: names && `${names} too.`, brief: names ? `${both([...new Set(f.warnings.map(w => w.name))])}.` : first.title + '.', item: first.item }];
  }
  function odds(f) {
    const out = [], old = f.houses.filter(h => h.old && !h.silent), all = old.length === f.houses.length, waste = f.houses.filter(h => !h.silent && !h.old && h.heatOn && (h.ventPct > 0 || h.fansOn));
    if (old.length) out.push({ key: 'old', level: 'watch', text: `${all ? 'The readings are' : `The reading from ${named(old)} is`} ${span(Math.min(...old.map(h => h.ageMin)))} old.`, more: 'The controllers are read every 15 minutes, so one is late.', item: '', takes: all ? ['all-old'] : old.map(h => h.id + '-old') });
    if (waste.length) out.push({ key: 'waste', level: 'watch', text: `${big(named(waste, f.houses))} ${waste.length > 1 && !(waste.length === f.houses.length && waste.length > 2) ? 'are' : 'is'} heating with the ${waste.some(h => h.ventPct > 0) ? 'vents open' : 'fans on'}.`, more: 'Close up, or open at a warmer temperature.', item: '', takes: waste.map(h => h.id + '-heatvent') });
    const hot = f.houses.filter(h => h.sealed && h.peak && h.peak.v >= HOT);
    if (hot.length) out.push({ key: 'hot', level: 'watch', text: `${big(named(hot))} could reach ${Math.round(Math.max(...hot.map(h => h.peak.v)))}°F about ${hour(hot[0].peak.ms)}, with nothing set to open.`, more: 'Turn the vents back to Auto before the sun is on the house.', item: '' });
    return out.map(p => ({ brief: p.text, ...p }));
  }
  /** Who holds the houses tonight, by the estimate: the controller's heat first, then what stands on a thermostat of its own. */
  function holders(f) {
    const seen = f.houses.filter(h => h.night), by = test => seen.filter(h => test(h.night)), heat = by(n => n.by === 'controller').sort((a, b) => a.night.ms - b.night.ms), backup = by(n => n.by === 'other' && !n.boiler), boiler = by(n => n.by === 'other' && n.boiler), out = [];
    if (heat.length) {
      const first = heat[0], last = heat[heat.length - 1], same = last.night.ms - first.night.ms < HOUR;
      out.push(`the heat should come on in ${named(heat, f.houses)}${same ? ` about ${hour(first.night.ms)}` : `, first in ${first.name} about ${hour(first.night.ms)}`}`);
    }
    if (backup.length) out.push(`the backup heater${backup.length > 1 ? 's' : ''} should hold ${named(backup)} at about ${Math.round(Math.min(...backup.map(h => h.night.lowF)))}°F`);
    if (boiler.length) out.push(`the boiler should keep ${named(boiler)} near ${Math.round(Math.min(...boiler.map(h => h.night.lowF)))}°F`);
    return { seen, out };
  }
  function night(f) {
    if (!f.low) return [];
    const v = Math.round(f.low.v), { seen, out } = holders(f), at = `${v}°F outside about ${hour(f.low.ms)}`, risk = seen.filter(h => h.night.lowF <= FROST + 2);
    const called = seen.filter(h => h.night.by === 'controller').map(h => h.night.ms), backup = seen.filter(h => h.night.by === 'other' && !h.night.boiler);
    const brief = `${v}°F outside tonight` + (called.length ? `, with the heat on from about ${hour(Math.min(...called))}.` : backup.length ? `, with ${named(backup)} on the backup heater${backup.length > 1 ? 's' : ''}.` : seen.length === f.houses.length ? ', and no main heat should be needed.' : '.');
    if (risk.length) return [{ key: 'risk', level: 'alert', text: `${big(named(risk, f.houses))} could get down to ${Math.round(Math.min(...risk.map(h => h.night.lowF)))}°F tonight.`, more: `${big(at)}. Raise the night set point, or see that the backup heat is ready.`, brief: `${big(named(risk))} could get down to ${Math.round(Math.min(...risk.map(h => h.night.lowF)))}°F tonight.`, item: '' }];
    if (v > COLD && !out.length) return [];
    const lead = v <= FROST ? 'Frost tonight' : v <= COLD ? 'A cold night ahead' : 'A mild night';
    const p = { key: 'night', level: v <= FROST ? 'watch' : 'ok', brief, item: v <= FROST ? 'frost' : '' };
    if (!out.length) return [{ ...p, text: `${lead}, ${at}.`, more: seen.length === f.houses.length ? 'No heat should be needed.' : '' }];
    return [{ ...p, soft: v > COLD, text: `${lead}: ${out[0]}.`, more: [`${big(at)}.`, ...out.slice(1).map(s => big(s) + '.')].join(' ') }];
  }
  function day(f) {
    if (!f.day || !fin(f.day.highF) || !f.sunset || f.now > f.sunset - 2 * HOUR) return [];
    const sky = f.day.skyPct, word = !fin(sky) ? 'The day' : sky <= 35 ? 'A bright day' : sky <= 70 ? 'Sun and cloud' : 'A dull day', read = f.houses.filter(h => !h.silent && !h.old && fin(h.tempF));
    const text = word === 'The day' ? `Up to ${Math.round(f.day.highF)}°F outside today` : `${word}, up to ${Math.round(f.day.highF)}°F outside`;
    return [{ key: 'day', level: 'ok', text: read.length ? `${text}, with the houses at ${range(read)} now.` : text + '.', more: '', brief: text + '.', item: '' }];
  }
  function well(f) {
    const read = f.houses.filter(h => !h.silent && !h.old && fin(h.tempF)), free = f.houses.every(h => h.night && !h.night.by);
    if (read.length < f.houses.length) return [{ key: 'some', level: 'ok', text: read.length ? `${big(named(read))} ${read.length > 1 ? 'stand' : 'stands'} at ${range(read)}.` : 'Nothing to tell yet.', more: '', brief: '', item: '' }];
    const over = f.houses.every(h => fin(h.setF) && h.tempF >= h.setF), fine = f.houses.every(h => fin(h.setF) && h.tempF >= h.setF - 3), all = `${f.houses.length > 1 ? 'Every house is' : f.houses[0].name + ' is'} ${over ? 'at or above' : 'close to'} its set point, ${range(read)}`;
    return [{ key: 'well', level: 'ok', text: fine ? `${all}${free ? ', and no heat should be needed tonight' : ''}.` : `The houses stand at ${range(read)}.`, more: '', brief: '', item: '' }];
  }

  function say(f) {
    if (!f.houses.length) return null;
    const nights = night(f), days = day(f), early = days.length && nights.length && nights[0].soft && new Date(f.now).getHours() < 12;
    const points = [...dangers(f), ...wind(f), ...warnings(f), ...odds(f), ...(early ? [...days, ...nights] : [...nights, ...days]), ...well(f)];
    const first = points[0], next = points.slice(1).find(p => p.brief && p.key !== first.key && !(p.key === 'day' && first.level !== 'ok'));   // the sky is no news beside an alarm
    return { key: first.key, level: first.level, text: first.text, short: first.level === 'ok' ? '' : (first.brief || first.text).replace(/\.$/, ''), more: [first.more, next ? next.brief : ''].filter(Boolean).join(' '), item: first.item || '', takes: [...(first.takes || []), ...(first.item ? [first.item] : [])] };
  }
  root.LRFClimateSay = { GUST, hour, named, say };
  if (typeof module !== 'undefined') module.exports = root.LRFClimateSay;
})(typeof window !== 'undefined' ? window : globalThis);
