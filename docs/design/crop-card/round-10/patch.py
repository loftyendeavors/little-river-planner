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
# Edit layout: the bed's top beside its width and length; one for every bed where nothing is picked. A card that sent him here gets him back.
p = d + '/js/mapedit.js'; s = open(p).read()
rep("      S.returnBed = focus.returnToBed ? focus.bedId : null;", "      S.returnBed = focus.returnToBed ? focus.bedId : null; S.returnPlanting = focus.returnToPlanting || null; S.returnView = view;")
rep("    if (App.state.view !== 'map') App.setView('map');\n    if (!S.on) {", "    const view = App.state.view; if (view !== 'map') App.setView('map');\n    if (!S.on) {")
rep("    const bedId = returnToBed === true && S.returnBed;", "    const planting = !hasOtherPicks() && S.returnPlanting, back = S.returnView, bedId = returnToBed === true && S.returnBed; S.returnPlanting = S.returnView = null;")
rep("    if (bedId && bedOf(bedId)) App.select({ type: 'bed', id: bedId });", "    if (planting && eng().planting(planting)) { if (back && back !== App.state.view) App.setView(back); App.select({ type: 'planting', id: planting }); }\n    else if (bedId && bedOf(bedId)) App.select({ type: 'bed', id: bedId });")
rep("  /** How large a garden is drawn against its real size", '''  // ── the bed's top, in inches: where the crops stand. One for every bed, and a bed's own where it differs; never wider than the bed ──
  const farmTop = () => +(plan().settings || {}).bedTopIn || null;
  function setTop(n) {
    const beds = S.picked.map(bedOf).filter(b => b && kindOf(b) === 'bed'), small = n != null && beds.find(b => n > b.w * 12 + 0.01);
    if (small || (n != null && !(n >= 6))) { toast(small ? `${describe([small.id])} is ${num(small.w * 12, 1)} in wide: its top is no wider.` : 'A bed’s top is 6 in or more.'); refresh(); return; }
    if (!change(n == null ? `${describe(beds.map(b => b.id))}: bed top as every bed` : `${describe(beds.map(b => b.id))}: bed top ${num(n, 1)} in`, new Map(beds.map(b => [b.id, { topIn: n }])))) refresh();
  }
  function setFarmTop(n) {
    const before = plan().settings || {}; if (n != null && !(n >= 6 && n <= 360)) { toast('A bed’s top is between 6 and 360 in.'); refresh(); return; }
    const after = { ...before }; if (n == null) delete after.bedTopIn; else after.bedTopIn = n; if ((before.bedTopIn || null) !== n) App.commit(n == null ? 'Bed tops as wide as the beds' : `Every bed top ${num(n, 1)} in`, [{ kind: 'settings', before, after }], { unchecked: true }); refresh();
  }
  function topField(soil) {
    const own = [...new Set(soil.map(b => b.topIn || 0))], one = own.length === 1, now = [...new Set(soil.map(b => root.LRFCropCard.topOf(b)))], F = farmTop();
    return field('Bed top (in)', number('leTop', one && own[0] ? own[0] : null, setTop, { min: 6, step: 0.5, allowBlank: true, placeholder: one && now.length === 1 ? num(now[0], 1) : 'mixed' }),
      !one ? 'Mixed. A width typed here is set on each.' : own[0] ? `Set here. Emptied, ${soil.length === 1 ? 'it follows' : 'they follow'} every bed${F ? `, ${num(F, 1)} in` : ''}.` : F ? `As every bed, ${num(F, 1)} in${soil.some(b => F > b.w * 12) ? ', or the bed’s own width where it is narrower' : ''}.` : 'Where the crops stand. As wide as the bed until it is set.');
  }
  function topsPart() {
    const soil = M.spaces().map(bedOf).filter(b => b && kindOf(b) === 'bed'), odd = soil.filter(b => b.topIn);
    return h('div.le-tops', h('label', 'Bed tops (in)', number('leTopFarm', farmTop(), setFarmTop, { min: 6, step: 0.5, allowBlank: true, placeholder: 'bed width' })), h('small', 'The width the crops stand on. A bed picked on the map can have its own.'),
      odd.length ? h('button.btn.small', { type: 'button', id: 'leTopOdd', onclick: () => pick(odd.map(b => b.id)) }, odd.length === 1 ? 'Show the one that differs' : `Show the ${num(odd.length)} that differ`) : null);
  }
  /** How large a garden is drawn against its real size''')
rep("    // A length asked for elsewhere (To settle)", "    if (soil.length) form.append(topField(soil));\n    // A length asked for elsewhere (To settle)")
rep("      h('p.lib-meta', 'Gardens'), list,", "      topsPart(), h('p.lib-meta', 'Gardens'), list,")
open(p, 'w').write(s)
i = open(d + '/index.html').read(); a = '<script src="js/card.js"></script>'; assert i.count(a) == 1
open(d + '/index.html', 'w').write(i.replace(a, '<script src="js/cropcard.js"></script>\n' + a))
open(d + '/css/app.css', 'a').write(open(src + '/cropcard.css').read()); shutil.copy(src + '/cropcard.js', d + '/js/cropcard.js')
