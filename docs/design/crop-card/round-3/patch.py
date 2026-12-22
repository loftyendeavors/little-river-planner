import sys, shutil
d, src = sys.argv[1:3]; p = d + '/js/card.js'; s = open(p).read()
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
rep("    return fold('work', figs, () => [h('ol.schedule.card-work', steps.map(line)), sowPart(p), failPart(p)]);", "    if (bodyOnly) return [h('ol.schedule.card-work', steps.map(line)), sowPart(p), failPart(p)];\n    return fold('work', figs, () => [h('ol.schedule.card-work', steps.map(line)), sowPart(p), failPart(p)]);")
rep("  function workRow(p, r) {", """  function recordStep(p, r, st, anchor) {
    const parts = workRow(p, r, true).filter(Boolean), host = h('div', { hidden: true }, parts); anchor.after(host);
    const b = host.querySelector(`[data-hook="card-job-record"][data-job="${st.kind}"]`) || host.querySelector('[data-hook="card-sow-record"]');
    if (!b) return; const at = anchor.getBoundingClientRect(); b.getBoundingClientRect = () => at; b.click(); if (cal) cal.lrfAnchor = anchor;
  }
  function workRow(p, r, bodyOnly) {""")
rep("  function partsOf(what) {", """  const ccHelp = { get draw() { return draw; }, openCalendar, pickDay, plantingMenu, bedMenu, jobWords, recordStep, toCropData, workBody: (p, r) => workRow(p, r, true).filter(Boolean),
    openings: bed => openingsFor(eng(), bed), openBedFromMap: (...a) => openBedFromMap(...a),
    dots: more => h('button.icon-btn.card-more', { type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', title: 'More', dataset: { hook: 'card-more' }, onclick: e => openMenu(more(), e.currentTarget) }, '⋯'),
    cross: () => h('button.icon-btn.card-x', { type: 'button', 'aria-label': 'Close', dataset: { hook: 'card-close' }, onclick: () => App.select(null) }, '×') };
  function partsOf(what) {
    if (root.LRFCropCard && ['planting', 'bed', 'opening'].includes(what.kind) && !(what.kind === 'bed' && bedAdd)) { const cc = root.LRFCropCard.parts(what, ccHelp); if (cc) return cc; }""")
rep("""    bedRow = plantingId ? { bedId, id: plantingId } : null;
    App.select({ type: 'bed', id: bedId });""", """    bedRow = plantingId ? { bedId, id: plantingId } : null;
    if (plantingId) { App.select({ type: 'planting', id: plantingId }); revealPicked(); return; }
    App.select({ type: 'bed', id: bedId });""")
open(p, 'w').write(s)
i = open(d + '/index.html').read(); a = '<script src="js/card.js"></script>'; assert i.count(a) == 1
open(d + '/index.html', 'w').write(i.replace(a, '<script src="js/cropcard.js"></script>\n' + a))
open(d + '/css/app.css', 'a').write(open(src + '/cropcard.css').read()); shutil.copy(src + '/cropcard.js', d + '/js/cropcard.js')
