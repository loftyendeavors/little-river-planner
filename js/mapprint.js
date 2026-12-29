/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map on paper (#1390): what stands on the screen, the farm on its day with its question, or the garden that is open, on white. No
 * shadows and little ink. It is drawn the moment the grower prints, by Ctrl+P or from Find; the field's sheet is another one (js/fieldsheet.js).
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Draw = root.LRFMapDraw, Page = root.LRFMapPage, Lay = root.LRFMapLay;
  const W = 2400, MOST = 1750, TOP = 120;
  const text = (g, words, x, y, size, weight, color) => Draw.kit.text(g, words, x, y, size, weight, color);

  function sheet() {
    const view = Page.view(), say = Page.say(), lay = Page.lay(), { garden } = Page.acts(), { day, ask } = view, { C } = Draw;
    // the whole farm stands in for a field too long for one sheet, and for a garden printed from a phone's own menu, which can't wait for the brushes
    const S = garden.now && Page.studio().paint && !(garden.now.garden.fold && garden.now.garden.beds.length > root.LRFMapFold.TEN) ? garden.now : null;
    const question = root.LRFMapSay.QUESTIONS.find(q => q[0] === ask)[1], under = `${UI.dayLong(say.dateOf[day])}. ${view.front ? view.front.title : question}`;
    const c = UI.h('canvas.np-paper', { 'aria-hidden': 'true' });
    let g, name = root.document.querySelector('.np-farm-name').textContent;
    const start = tall => {
      c.width = W;
      c.height = Math.ceil(tall);
      g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, c.height);
    };
    if (S) {
      name = S.garden.name;
      const w = 1240, h = 560, rows = S.rows ? say.rows(S.garden) : say.opened(S.garden, day, ask, view.front), what = S.rows ? 'rows' : 'opened';
      const L = S.rows ? Lay.openRows(rows.spec.rows, w, h, say.months, S.garden.kind === 'towers') : Lay.open(S.garden, w, h, { beside: say.beside(S.garden), rows: S.garden.kind === 'crates' ? say.crateRows() : null, towers: S.garden.kind === 'towers' ? say.together(S.garden, day) : null });
      const [left, top, right, foot] = L.rim, wide = L.w + left + right, tall = L.h + top + foot, z = Math.min((W - 20) / wide, (MOST - TOP - 10) / tall);
      start(TOP + tall * z + 10);
      g.save();
      g.translate((W - wide * z) / 2, TOP);
      g.scale(z, z);
      Page.studio().paint.paint(g, what, rows.spec, L, left, top, day);
      g.restore();
    } else {
      const ends = lay.gardens.map(g => g.sheet[1] + g.sheet[3]), B = [...lay.box.slice(0, 3), Math.max(...ends)], s = Math.min((W - 40) / (B[2] - B[0]), (MOST - TOP - 60) / (B[3] - B[1])), ox = B[0] - 20 / s, oy = B[1] - (TOP + 40) / s;
      start(TOP + 60 + (B[3] - B[1]) * s);
      for (const x of lay.gardens) {
        g.save();
        Draw.garden(g, say.garden(x, day, ask, view.front).spec, { S: s, dpr: 1, ox, oy });
        g.restore();
        const [n] = say.name(x, day, view.front ? 'name' : ask), X = (x.sheet[0] - ox) * s + 2, y = (x.sheet[1] - oy) * s - 9;
        text(g, x.name, X, y, 21, 600, C.ink);
        if (n) text(g, n, X + Draw.width(x.name, 21, 600) + 10, y, 20, 400, C.go);
      }
    }
    text(g, name, 10, 52, 46, 600, C.ink);
    text(g, under, 10, 94, 30, 400, C.mut);
    return c;
  }
  const away = () => {
    for (const old of document.querySelectorAll('.np-paper')) old.remove();
  };
  /** Sheets that have a print of their own (the crew's, the week's) say so on the body. */
  const mine = () => Page.showing() && Page.acts() && Page.say() && Page.lay().gardens.length && !document.body.classList.contains('printing');
  function draw() {
    away();
    if (!mine()) return;
    Draw.flat(true);
    try {
      document.body.append(sheet());
    } finally {
      Draw.flat(false);
    }
  }
  root.addEventListener('beforeprint', draw);
  root.addEventListener('afterprint', away);
  /** From Find: once the page stands and its pictures are there. */
  async function print() {
    if (!Page.showing() || await Page.forPaper()) root.print();
    else if (Page.showing()) root.LRFUI.toast('Nothing to print: no bed is drawn yet.');
  }
  root.LRFMapPrint = { print };
})(window);
