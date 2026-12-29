// node draw.cjs <address of a running planner on the made-up farm> : puts draw.js over its Forecast and takes the pictures.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), at = process.argv[2];
  for (const [name, width, height, phone] of [['laptop', 1707, 842, false], ['phone', 390, 844, true]]) {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone, timezoneId: 'America/New_York', reducedMotion: 'reduce', bypassCSP: true }), p = await c.newPage();
    p.on('pageerror', e => console.log('PAGE ERROR', e.message));
    await p.clock.setFixedTime('2027-12-01T09:40:00-05:00');
    await p.goto(at);
    await p.waitForFunction('window.LRFApp && LRFApp.state.ready');
    if (phone) {
      await p.evaluate(() => document.querySelector('#phoneBar [data-place="harvest"]').click());
      await p.waitForTimeout(600);
      await p.evaluate(() => [...document.querySelectorAll('button,a')].find(x => x.offsetParent && x.textContent.trim() === 'Forecast').click());
    } else await p.evaluate(() => LRFApp.setView('harvest'));
    await p.waitForTimeout(1200);
    await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
    console.log(name, JSON.stringify(await p.evaluate(phone => {
      const old = [...document.querySelectorAll('#hvWrap *')].find(x => x.offsetParent && x.matches('.np-fc-every, .np-fc-sheet, table')), box = phone ? old.parentElement : old.closest('table').parentElement;
      if (phone) for (const x of [...box.children]) { if (!x.matches('.np-top, .np-tabs')) x.remove(); } else box.replaceChildren();
      box.append(__oy.page);
      return [box.className, __oy.asked, __oy.of];
    }, phone)));
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, name + '.png'), fullPage: phone });
    await c.close();
  }
  await b.close();
})();
