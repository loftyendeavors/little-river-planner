/* The stills of this round. Run with the planner's made-up farm served twice, each copy with every job due before its day ticked:
 *   node shots.cjs <out folder> <address for Jun 25> <address for Jun 28> <Jun 28 storage state> [width] [height] [scale] */
const { chromium } = require('playwright');
const path = require('path');
const [out, FRI, MON, STATE, W = 390, H = 844, SCALE = 2] = process.argv.slice(2);
const HERE = process.env.CREW || __dirname;
const faults = [];
(async () => {
  const b = await chromium.launch();
  async function open(day, at, url, { state, w = +W, h = +H } = {}) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +SCALE, hasTouch: true, isMobile: w < 700, timezoneId: 'America/New_York', reducedMotion: 'reduce', storageState: state });
    const p = await c.newPage();
    p.on('pageerror', e => faults.push(`${day} ${e.message}`));
    await p.clock.setFixedTime(`${day}T${at}:00-04:00`);
    await p.goto(`${url}/index.html`);
    await p.waitForFunction('window.LRFApp && LRFApp.state.ready', null, { timeout: 20000 });
    await p.waitForTimeout(700);
    return p;
  }
  const lay = async p => { await p.addStyleTag({ path: path.join(HERE, 'crew.css') }); await p.addScriptTag({ path: path.join(HERE, 'crew.js') }); };
  const shot = async (p, name) => {
    await p.waitForTimeout(350);
    await p.evaluate(() => { document.activeElement?.blur(); const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
    await p.screenshot({ path: path.join(out, name + '.png') });
    // nothing cut at the side, nothing pressed under 44 across or down, no letter under 13
    const bad = await p.evaluate(() => {
      const top = [...document.querySelectorAll('dialog[open], .np-crew-veil, .np-veil, .np-crew-hello')].at(-1) || document.body, said = [];
      const seen = el => { const r = el.getBoundingClientRect(); return r.width && r.height && r.bottom > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== 'hidden'; };
      if (document.documentElement.scrollWidth > innerWidth + 1) said.push(`page ${document.documentElement.scrollWidth} wide`);
      for (const el of top.querySelectorAll('[class*="np-crew"], [class*="np-crew"] *')) {
        if (!seen(el) || el.closest('svg, .np-dialog > header')) continue;
        const r = el.getBoundingClientRect();
        if (r.right > innerWidth + 1 || r.left < -1) said.push(`out at the side: ${el.className} ${el.textContent.slice(0, 30)}`);
        if (el.scrollWidth > el.clientWidth + 1 && !el.matches('input, select, img') && getComputedStyle(el).display !== 'inline') said.push(`cut: ${el.className} ${el.textContent.slice(0, 30)}`);
        if (el.matches('button, select, input') && (r.height < 47.5 || r.width < 47.5)) said.push(`small to press ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.slice(0, 30)}`);
        if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(el).fontSize) < 13) said.push(`small letters: ${el.textContent.slice(0, 30)}`);
      }
      return said;
    });
    for (const x of new Set(bad)) faults.push(`${name}: ${x}`);
  };
  const mark = (p, marks) => p.evaluate(marks => {
    for (const [n, sel, dx = 0, dy = 0] of marks) {
      const el = typeof sel === 'string' ? document.querySelector(sel) : [...document.querySelectorAll(sel[0])].find(x => x.textContent.includes(sel[1])), r = el.getBoundingClientRect(), i = document.createElement('i');
      i.className = 'np-crew-mark';
      i.textContent = n;
      i.style.cssText = `position:fixed;z-index:200;left:${r.left + dx}px;top:${r.top + dy}px;width:24px;height:24px;border-radius:99px;background:#13241c;color:#fff;font:600 13px/24px "Instrument Sans";text-align:center`;
      document.body.append(i);
    }
  }, marks);
  const unmark = p => p.evaluate(() => document.querySelectorAll('.np-crew-mark').forEach(x => x.remove()));
  const go = (p, place) => p.evaluate(x => document.querySelector(`#phoneBar [data-place="${x}"]`).click(), place);
  const row = (p, name, part) => p.evaluate(([n, part]) => [...document.querySelectorAll('.np-do[data-line]')].find(r => r.querySelector('.np-do-name b').textContent === n).querySelector(part).click(), [name, part]);
  const press = (p, words, within = 'body') => p.evaluate(([t, w]) => [...document.querySelector(w).querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim().startsWith(t))[0].click(), [words, within]);

  async function friday() {
    const p = await open('2027-06-25', '09:40', FRI);
    for (const n of ['Plant out Fallow Gold', 'Sow Sable Sprite', 'Plant out Flint Dawn']) { await row(p, n, '.np-ring'); await p.waitForTimeout(600); }
    await go(p, 'harvest');
    for (let i = 0; i < 2; i++) {
      await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('[data-hook="pick-line"]')?.click());   // after a pick the next crop opens by itself
      await p.waitForTimeout(300);
      await p.evaluate(() => {
        const box = document.querySelector('#pickView .np-hv-amount input');
        box.value = box.placeholder;
        box.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await p.evaluate(() => document.querySelector('[data-hook="pick-save"]').click());
      await p.waitForTimeout(300);
    }
    await p.evaluate(() => document.querySelector('#pickView [aria-label="Back"]')?.click());
    await go(p, 'today');
    await shot(p, 'yours-friday');
    await lay(p);
    await p.evaluate(() => {
      const S = LRFCrew.state;
      S.did.set('Plant out Fallow Gold', { who: 'Sam', at: '9:05' }).set('Sow Sable Sprite', { who: 'Maya', at: '8:50' }).set('Plant out Flint Dawn', { who: 'Sam', at: '9:12' });
      S.notes.set('Sow Meadow Tide', 'Use the deep trays');
      LRFCrew.as('Maya');
    });
    await p.waitForTimeout(300);
    await mark(p, [[1, '[data-hook="crew-add"]', -10, -8], [2, ['.np-do', 'Use the deep trays'], -12, 24], [3, '.np-top small', 118, -2], [4, '#phoneBar', 8, -12]]);
    await shot(p, 'crew-today');
    await unmark(p);
    const fold = () => p.evaluate(() => [...document.querySelectorAll('.np-do-fold')].find(x => /done/.test(x.textContent)).click());
    await fold();
    await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('.np-do')].at(-1).scrollIntoView({ block: 'end' }));
    await shot(p, 'crew-foot');
    await fold();
    await p.waitForTimeout(300);
    await p.evaluate(() => scrollTo(0, 0));
    await p.evaluate(() => document.querySelector('#tkDate').scrollIntoView({ block: 'end' }));
    await row(p, 'Sow Meadow Tide', '.np-do-open');
    await shot(p, 'crew-job');
    await press(p, 'Can’t do it', '.np-veil');
    await p.waitForTimeout(200);
    await p.evaluate(() => {
      document.querySelectorAll('.np-crew-why button')[1].click();
      const i = document.querySelector('.np-crew-veil input');
      i.value = 'Only 3 deep trays left';
      i.dispatchEvent(new Event('input'));
    });
    await shot(p, 'crew-cant');
    await press(p, 'Tell', '.np-crew-veil');
    await shot(p, 'crew-told');
    await p.evaluate(() => document.querySelector('[data-hook="crew-add"]').click());
    await p.waitForTimeout(200);
    await p.evaluate(() => {
      const i = document.querySelector('.np-crew-veil input'), s = document.querySelector('.np-crew-veil select');
      i.value = 'Fix the door';
      i.dispatchEvent(new Event('input'));
      s.value = 'House B';
      s.dispatchEvent(new Event('change'));
    });
    await shot(p, 'crew-add');
    await press(p, 'Add it', '.np-crew-veil');
    await row(p, 'Plant out Meadow Tide', '.np-do-open');
    await shot(p, 'crew-hold');
    await p.evaluate(() => document.querySelector('[data-hook="tasks-card-close"]').click());
    await go(p, 'harvest');
    await shot(p, 'crew-harvest');
    await p.evaluate(() => [...document.querySelectorAll('[data-hook="pick-line"]')].find(x => /Scallion/.test(x.textContent)).click());
    await p.waitForTimeout(300);
    await p.evaluate(() => {
      const box = document.querySelector('#pickView .np-hv-amount input');
      box.value = '12';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await shot(p, 'crew-pick');
    await p.evaluate(() => { LRFCrew.state.picked.set('Cherry tomato', { who: 'Sam', at: '8:15' }).set('Lettuce', { who: 'Sam', at: '8:40' }).set('Scallion', { who: 'Maya', at: '9:38' }); document.querySelector('[data-hook="pick-save"]').click(); });
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#pickView [aria-label="Back"]')?.click());
    await go(p, 'map');
    await p.waitForTimeout(800);
    await shot(p, 'crew-map');
    await go(p, 'today');
    await p.evaluate(() => LRFCrew.welcome('Ana'));
    await shot(p, 'crew-hello');
    await p.evaluate(() => { document.querySelector('.np-crew-hello').remove(); LRFCrew.as(null); });
    await go(p, 'harvest');
    await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-hook="pick-tally"]').click());
    await shot(p, 'yours-picked');
    await go(p, 'today');
    await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('.np-do-fold')].find(x => /done/.test(x.textContent)).click());
    await p.waitForTimeout(300);
    await shot(p, 'yours-after');
    await p.evaluate(() => [...document.querySelectorAll('.np-do')].at(-1).scrollIntoView({ block: 'end' }));
    await shot(p, 'yours-done');
    await p.evaluate(() => [...document.querySelectorAll('.np-do')].find(r => /Sow Meadow Tide/.test(r.textContent)).querySelector('.np-do-open').click());
    await shot(p, 'yours-job');
  }
  async function farm() {
    const p = await open('2027-06-25', '09:40', FRI);
    await lay(p);
    await p.evaluate(() => LRFFarmPage.open());
    await p.waitForTimeout(400);
    await p.evaluate(() => LRFCrew.farm());
    await p.evaluate(() => document.querySelector('.np-crew-card').scrollIntoView({ block: 'center' }));
    await shot(p, 'yours-crew');
    await p.evaluate(() => LRFCrew.personSheet(LRFCrew.crew[0]));
    await shot(p, 'yours-maya');
    await p.evaluate(() => { document.querySelector('dialog[open]').close(); LRFCrew.state.newName = 'Ana'; LRFCrew.personSheet(null); });
    await shot(p, 'yours-add');
  }
  async function laptop() {
    const p = await open('2027-06-25', '09:40', FRI, { w: 1707, h: 842 });
    await lay(p);
    await p.evaluate(() => LRFFarmPage.open());
    await p.waitForTimeout(400);
    await p.evaluate(() => LRFCrew.farm());
    await shot(p, 'yours-laptop');
  }
  async function monday() {
    const p = await open('2027-06-28', '09:05', MON, { state: STATE });
    await lay(p);
    await p.evaluate(() => { LRFCrew.state.walkDay = true; LRFCrew.as('Maya'); });
    await shot(p, 'crew-monday');
    await p.evaluate(() => LRFWalkView.open());
    await p.waitForTimeout(400);
    await press(p, 'Change an answer', '[data-hook="walk"]');
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(420);
      const id = await p.evaluate(() => document.querySelector('.np-walk-page').dataset.page);
      if (id === 'look:tomato') await shot(p, 'crew-walk');
      if (id === 'new') await shot(p, 'crew-problems');
      if (/^end/.test(id)) break;
      await p.evaluate(() => document.querySelector('[data-hook="walk-next"]').click());
    }
    await shot(p, 'crew-walked');
  }
  async function yes() {
    const p = await open('2027-06-28', '10:20', MON, { state: STATE });
    await lay(p);
    await p.evaluate(() => { const S = LRFCrew.state; S.waits = true; S.walked = { who: 'Maya', at: '9:22' }; LRFCrew.as(null); });
    await shot(p, 'yours-monday');
    await p.evaluate(() => LRFWalkView.open());
    await p.waitForTimeout(400);
    await press(p, 'Change an answer', '[data-hook="walk"]');
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(420);
      if (/^move/.test(await p.evaluate(() => document.querySelector('.np-walk-page').dataset.page))) break;
      await p.evaluate(() => document.querySelector('[data-hook="walk-next"]').click());
    }
    await shot(p, 'yours-move');
  }
  async function walked() {
    const p = await open('2027-06-28', '10:20', MON, { state: STATE });
    await lay(p);
    await p.evaluate(() => { const S = LRFCrew.state; S.waits = S.review = true; S.walked = { who: 'Maya', at: '9:22' }; LRFCrew.as(null); LRFWalkView.open(); });
    await p.waitForTimeout(400);
    await press(p, 'Change an answer', '[data-hook="walk"]');
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(420);
      if (/^end/.test(await p.evaluate(() => document.querySelector('.np-walk-page').dataset.page))) break;
      await p.evaluate(() => document.querySelector('[data-hook="walk-next"]').click());
    }
    await shot(p, 'yours-walked');
  }
  await Promise.all([friday(), farm(), +W === 390 ? laptop() : null, monday(), yes(), walked()]);
  await b.close();
  console.log(faults.length ? faults.join('\n') : 'no faults');
})().catch(e => {
  console.log(faults.join('\n')); console.error(e); process.exit(1); });
