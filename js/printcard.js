/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Print (#1381): the one window every Print key opens, on the sheet of the page it is pressed on. The controls stand at the left and the
 * real pages at the right, as they come out of the printer; the green key says how many there are. A sheet says of itself what forms it
 * has, which days it has something for, and draws its own pages (js/fieldsheet.js, js/nurserysheet.js, js/picksheet.js,
 * js/weeksheet.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, T = root.LRFTrays, Paper = root.LRFPaper;
  const { h, num, day } = UI, d = iso => E.s2d(iso);
  const KEPT = 'lrf-next:print-';   // the form last chosen, sheet by sheet
  let box = null, from = null, now = null, sized = null;
  const phone = () => document.body.classList.contains('phone');
  /** Those whose page is on: a part switched off in Features has no sheet (#355). */
  const sheets = () => [root.LRFFieldSheet, root.LRFNurserySheet, root.LRFPickSheet, root.LRFWeekSheet].filter(x => !document.querySelector(`[data-view-btn="${x.page}"]`).hidden);

  function kept(sheet) {
    try {
      return root.localStorage.getItem(KEPT + sheet.id);
    } catch (_) {
      return null;
    }
  }
  function keep(sheet, form) {
    try {
      root.localStorage.setItem(KEPT + sheet.id, form);
    } catch (_) { /* a browser that keeps nothing still prints */ }
  }
  /** The day on screen; none for a whole week, which is all that a sheet of weeks has. */
  const oneDay = () => (now.sheet.whole ? null : now.day);
  /** The days on screen that the form has something for. */
  function daysOf(form = now.form) {
    const one = oneDay(), [from, to] = one ? [one, one] : [now.week, T.add(now.week, 6)];
    return now.sheet.days(form, from, to).filter(iso => iso >= from && iso <= to);
  }

  // ── the words ──
  const sameMonth = (a, b) => a.slice(0, 7) === b.slice(0, 7);
  const dayWords = iso => (sameMonth(iso, App.today()) ? `${UI.DAYS[d(iso).getDay()]} ${d(iso).getDate()}` : `${UI.DAYS[d(iso).getDay()]}, ${day(d(iso))}`);
  function timeWords() {
    if (oneDay()) return dayWords(now.day);
    const end = T.add(now.week, 6);
    return `${day(d(now.week))} to ${sameMonth(now.week, end) ? d(end).getDate() : day(d(end))}`;
  }
  const plural = n => `${num(n)} ${n === 1 ? 'page' : 'pages'}`;

  // ── the window ──
  /** The day, or its week where a whole week is on screen. */
  function goTo(iso) {
    if (now.day) now.day = iso;
    now.week = T.monday(iso);
    draw();
  }
  function move(by) {
    if (oneDay()) goTo(T.add(now.day, by));
    else goTo(T.add(now.week, by * 7));
  }
  /** The form last chosen, unless only another has something for the time on screen. */
  function firstForm() {
    const forms = now.sheet.forms.map(x => x[0]), last = kept(now.sheet), first = forms.includes(last) ? last : forms[0];
    return daysOf(first).length ? first : forms.find(x => daysOf(x).length) || first;
  }
  function change(sheet) {
    now.sheet = sheet;
    now.form = firstForm();
    draw();
    freshen();
  }
  /** A sheet that waits for word from outside the plan, as picking does for the kitchens' orders, is drawn again when it comes. */
  async function freshen(asked) {
    const { sheet } = now, was = now.form;
    if (!sheet.fresh) return;
    const wrong = await sheet.fresh();
    if (!now || now.sheet !== sheet) return;
    if (!asked && now.form === was) now.form = firstForm();
    draw(true);
    if (wrong) UI.toast(`The orders could not be read, so these pages may lack some. ${wrong}`);
  }
  function choose(form) {
    now.form = form;
    keep(now.sheet, form);
    draw();
  }
  function span(whole) {
    if (whole) now.day = null;
    else if (!now.day) now.day = daysOf()[0] || (T.monday(App.today()) === now.week ? App.today() : now.week);
    draw();
  }
  /** The next day the form has something for; past the last of them, that last one. None where the plan has none. */
  function nextDay() {
    const after = oneDay() || T.add(now.week, 6);
    if (now.sheet.next) return now.sheet.next(now.form, after);
    const days = now.sheet.days(now.form);
    return days.find(iso => iso > after) || days[days.length - 1];
  }
  function controls(pages) {
    const { sheet } = now, all = sheets(), unit = oneDay() ? 'day' : 'week', next = pages ? null : nextDay();
    const go = pages ? P.key(`Print ${plural(pages)}`, () => Paper.print(host => sheet.draw(host, now.form, daysOf())), { look: 'go', big: true, hook: 'print-go' })
      : next ? P.key(`Go to ${sheet.whole ? `the week of ${day(d(T.monday(next)))}` : dayWords(next)}`, () => goTo(next), { look: 'go', big: true, hook: 'print-next' }) : null;
    return [
      all.length > 1 ? h('h3', 'What') : null,
      all.length > 1 ? h('div.np-pr-what', { role: 'group', 'aria-label': 'What' }, all.map(x => h('button', { type: 'button', 'aria-pressed': String(x === sheet), dataset: { sheet: x.id }, onclick: () => change(x) }, x.name))) : null,
      sheet.forms.length > 1 ? P.segment('How it is printed', sheet.forms, now.form, choose) : null,
      h('h3', 'For when'),
      sheet.whole ? null : P.segment('For when', [['day', 'Day'], ['week', 'Whole week']], unit, to => span(to === 'week')),
      h('div.np-pr-time', P.key('', () => move(-1), { icon: 'left', label: `Back one ${unit}` }), h('output', timeWords()), P.key('', () => move(1), { icon: 'right', label: `Forward one ${unit}` })),
      h('div.np-pr-go', go)];
  }
  /** The window as things stand. A control pressed keeps the keyboard, though the control is drawn afresh. */
  function draw(stay) {
    if (!box) return;
    const side = box.querySelector('.np-pr-side'), pane = box.querySelector('.np-pr-pages'), days = daysOf();
    const all = () => [...side.querySelectorAll('button')], at = all().indexOf(document.activeElement), top = pane.scrollTop;
    const pages = days.length ? [...Paper.lay(host => now.sheet.draw(host, now.form, days)).children] : [];
    side.replaceChildren(...controls(pages.length).filter(Boolean));
    pane.replaceChildren(...(pages.length ? pages.map(p => h('div.np-pr-page', p)) : [h('p.np-pr-none', `${now.sheet.none[now.form]} ${oneDay() ? `on ${dayWords(now.day)}` : `in the week of ${day(d(now.week))}`}.`)]));
    pane.scrollTop = stay ? top : 0;
    fit();
    if (at >= 0) (all()[at] || all().pop()).focus({ preventScroll: true });
  }
  /** Each page as large as the room beside the controls takes whole, and never larger than the paper. */
  function fit() {
    const pane = box && box.querySelector('.np-pr-pages'), page = pane && pane.querySelector('.np-sheet');
    if (!page) return;
    const { paddingLeft, paddingTop } = getComputedStyle(pane), w = pane.clientWidth - 2 * parseFloat(paddingLeft), tall = pane.clientHeight - 2 * parseFloat(paddingTop);
    pane.style.setProperty('--np-pr-scale', String(Math.min(1, w / page.offsetWidth, phone() ? 1 : Math.max(tall / page.offsetHeight, 0.5))));
  }

  // ── open and close ──
  const outside = e => {
    if (!box) return;
    const r = box.getBoundingClientRect(), on = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!on) close();
  };
  const onKey = e => {
    if (e.key !== 'Escape' || !box || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    back();
  };
  /** Closed by hand: the keyboard is again on the key that opened the window, or on the one drawn in its place since. */
  function back() {
    const was = from;
    close();
    const key = was && (was.isConnected ? was : was.id && document.getElementById(was.id));
    if (key) key.focus({ preventScroll: true });
  }
  function close() {
    if (!box) return;
    sized.disconnect();
    box.close();
    box.remove();
    box = from = now = sized = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
  }
  /** Open on a sheet, for a day, or for the whole of a week where `day` is null. Without a form asked for, firstForm. */
  function open(id, { day: on, week, form } = {}) {
    close();
    root.LRFLooseEnds.close();   // one card of the bar at a time
    const at = document.activeElement, sheet = sheets().find(x => x.id === id);
    from = at && at !== document.body ? at : null;
    now = { sheet, day: on || null, week: on ? T.monday(on) : week, form: null };
    now.form = form || firstForm();
    box = P.sheet('Print', { id: 'printCard', close: back, hook: 'print-card' }, h('div.np-pr-side'), h('div.np-pr-pages', { tabindex: '0', role: 'group', 'aria-label': 'The pages as they print' }));
    box.classList.add('np-bar-card', 'np-pr');
    document.body.append(box);
    if (phone()) box.showModal();
    else box.show();   // the page behind stays in sight and in use
    draw();
    const main = box.querySelector('.np-pr-go .np-key') || box.querySelector('.np-pr-side button');
    main.focus({ preventScroll: true });
    freshen(form);
    sized = new ResizeObserver(fit);
    sized.observe(box.querySelector('.np-pr-pages'));
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
  }
  App.on('plan', () => draw(true));
  root.LRFPrint = { open, close };
})(window);
