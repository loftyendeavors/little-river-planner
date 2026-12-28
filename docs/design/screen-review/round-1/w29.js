window.farm29 = (off) => {
  const E = LRFEngine, W = LRFWaterFeed, A = LRFAdviceLog, K = LRFWalkLog, D = LRFDosatrons, MON = '2027-06-21', day = '2027-06-25', pl = LRFApp.state.plan;
  const dates = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(MON), i))), before = dates.map(d => E.d2s(E.addDays(E.s2d(d), -7)));
  const beds = g => pl.beds.filter(b => b.gardenId === g).map(b => b.id), Z = (id, g, name, controller, station, from, to, o) => ({ id, gardenId: g, name, controller, station, beds: beds(g).slice(from, to), tawIn: 1.2, refill: 50, inPerHour: .5, maxMinutes: 60, startLevel: 74, kc: 1, ...o });
  const list = [Z('ha1', 'g-house-a', 'House A tomatoes', 'Houses', 1, 0, 3, { startLevel: 78, kc: 1.05 }), Z('ha2', 'g-house-a', 'House A cherry', 'Houses', 2, 3, 4, { startLevel: 70 }), Z('hb', 'g-house-b', 'House B', 'Houses', 3, 0, 3, { startLevel: 72, kc: .95 }), Z('tun', 'g-tunnel', 'Caterpillar Tunnel', 'Houses', 4, 0, 3, { startLevel: 80, kc: .9 }),
    Z('sfs', 'g-south-field', 'South Field south', 'Fields', 1, 0, 8, { startLevel: 64, kc: 1.3, inPerHour: .45 }), Z('sfn', 'g-south-field', 'South Field north', 'Fields', 2, 8, 16, { startLevel: 66, kc: 1.25 }), Z('nf', 'g-north-field', 'North Field', 'Fields', 3, 0, 12, { startLevel: 78, kc: .85 }), Z('lr', 'g-long-rows', 'Long Rows', 'Fields', 4, 0, 5, { startLevel: 74, kc: 1 }),
    Z('es', 'g-east-strip', 'East Strip', 'Fields', 5, 0, 8, { startLevel: 80, kc: .8 }), Z('br', 'g-berry-rows', 'Berry Rows', 'Orchard', 1, 0, 5, { startLevel: 82, kc: .95 }), Z('fb', 'g-flower-block', 'Flower Block', 'Orchard', 2, 0, 10, { startLevel: 76, kc: .9 })];
  const zones = Object.fromEntries(list.map(z => [z.id, z])), reports = {}, ran = (days, min) => days.forEach(d => list.forEach(z => { const at = d + 'T09:00:00.000Z', r = W.run(z, { id: z.id + d, at, entered: at, elapsed: min[z.id] ?? 25, planned: '', meter: '', status: 'Completed', source: 'Grower observation' }); reports[r.id] = r; }));
  ran(before, { sfs: 28, sfn: 26, nf: 22, br: 20, es: 20, ha1: 30, ha2: 24, tun: 26 });
  let book = K.task({ zones, reports }, { id: 'left', gardenId: 'g-south-field', text: 'Write the Dosatron’s strength in', from: { walk: 'g-south-field|' + before[4], key: 'set:dose' }, at: before[4] + 'T12:00:00.000Z' });
  const sky = (sun, wet) => ({ sun: .6, days: dates.map((date, i) => ({ date, et0In: .2 * sun[i], rainIn: wet[i], light: 'mixed' })) }), opts = forecast => ({ forecast, clocks: { controllers: [{ name: 'Fields' }, { name: 'Houses' }, { name: 'Orchard' }] } });
  const week = LRFFarmWeek.weekWater(E.create({ ...pl, lrfNext: { waterFeed: book } }, LRFLibrary), MON, opts(sky([1, 1, 1, 1.2, .7, 1, 1], [0, 0, 0, .35, 0, 0, 0])));
  book = A.approveWeek(book, MON, { ...week.approval, by: 'Farm', at: MON + 'T10:30:00.000Z' });
  ran(dates.filter(d => d < day), Object.fromEntries(week.rows.map(r => [r.zoneId, r.thisWeek.minutesADay])));
  book = { ...book, reports };
  LRFFarmWeek.weekOpts = () => opts(sky([1, 1, 1, 1.2, 1, 1.2, 1.2], [0, 0, 0, .02, 0, 0, 0]));
  LRFApp.saveWaterFeed(book, 'A week');
  return JSON.stringify(week.rows.map(r => [r.zoneId, r.thisWeek.minutesADay, r.now?.level, r.now?.state, r.ends?.level]));
};
