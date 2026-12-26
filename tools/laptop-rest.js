// The laptop's two measurements for #1393, started in the planner's own tab through his Chrome (javascript_tool). It changes nothing in the plan.
// The planner has to be the window in front, or Chrome draws nothing (seen on December 25: behind another window the pictures stop).
// 1. He unplugs. An hour in four quarters, dot, none, none, dot, so that a battery that sinks unevenly counts the same for both.
// 2. He plugs in again. Eighteen rests of nine seconds on Tasks, Timeline and Nursery, half of them with the dot: how late the first pictures come.
// Read it with JSON.stringify(window.__rest); it is kept in sessionStorage too ("rest-test": remove it at the end). window.__rest.stop = true ends it.
window.__rest = { state: 'waits for the plug to be pulled', power: [], quarters: [], touches: [], stop: false };
(async () => {
  const R = window.__rest, Q = [1, 0, 0, 1], QUARTER = 15 * 60000, title = document.title;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const keep = () => sessionStorage.setItem('rest-test', JSON.stringify(R));
  const say = words => { R.state = words; document.title = words; keep(); };
  const b = await navigator.getBattery();
  const lock = () => navigator.wakeLock.request('screen').catch(e => { R.lock = String(e); });
  await lock();
  document.addEventListener('visibilitychange', () => { R.power.push(['hidden ' + document.hidden, Date.now()]); if (!document.hidden) lock(); });
  const dot = document.createElement('i');
  dot.style.cssText = 'position:fixed;right:1px;bottom:2px;width:2px;height:2px;background:#e4ebe7;z-index:200;pointer-events:none';
  document.body.append(dot);
  const moves = dot.animate([{ transform: 'none' }, { transform: 'translateY(-2px)' }], { duration: 300, iterations: Infinity, direction: 'alternate' });
  moves.pause();
  const plug = on => new Promise(r => { if (b.charging === on) r(); else b.addEventListener('chargingchange', function f() { if (b.charging === on) { b.removeEventListener('chargingchange', f); r(); } }); });
  document.title = 'Unplug the laptop, then leave this in front';
  await plug(false);
  b.addEventListener('levelchange', () => { R.power.push([b.level, Date.now()]); keep(); });
  for (const on of Q) {
    if (R.stop || b.charging) break;
    if (on) moves.play(); else moves.pause();
    R.quarters.push({ dot: on, from: Date.now(), level: b.level });
    say(`Leave this in front: ${R.quarters.length} of 4`);
    for (let t = 0; t < QUARTER && !R.stop && !b.charging; t += 5000) await wait(5000);
    Object.assign(R.quarters.at(-1), { to: Date.now(), end: b.level });
  }
  moves.pause();
  say('Plug it in, and leave it four more minutes');
  await plug(true);
  await wait(20000);
  const box = document.createElement('i');
  box.style.cssText = 'position:fixed;left:50%;top:50%;width:40px;height:40px;border-radius:9px;background:#1f6b41;z-index:199;pointer-events:none';
  document.body.append(box);
  const order = [0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1], views = ['sow', 'timeline', 'trays'], was = LRFApp.state.view;
  document.title = 'Four more minutes';
  for (let i = 0; i < order.length && !R.stop; i++) {
    LRFApp.setView(views[i % 3]);
    if (order[i]) moves.play(); else moves.pause();
    await wait(9000);
    const gaps = await new Promise(done => {
      const g = [], t0 = performance.now();
      let p = t0;
      const f = () => { const t = performance.now(); g.push(t - p); p = t; box.style.transform = `translateX(${(t - t0) / 5}px)`; if (t - t0 < 1000) requestAnimationFrame(f); else done(g); };
      box.style.transform = 'translateX(1px)';
      requestAnimationFrame(f);
    });
    box.style.transform = 'none';
    R.touches.push({ dot: order[i], view: views[i % 3], worst: Math.round(Math.max(...gaps)), pictures: gaps.length });
    keep();
  }
  moves.cancel(); dot.remove(); box.remove();
  LRFApp.setView(was);
  say('Done, thank you');
  await wait(60000);
  document.title = title;
})();
