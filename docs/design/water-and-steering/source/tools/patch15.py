import re
MARK = '// ==== round 14 roll-out end ===='
def rep(s, a, b, n=1, must=True):
    if a not in s:
        if must: raise SystemExit(f'missing: {a[:90]}')
        return s
    return s.replace(a, b) if n == 0 else s.replace(a, b, n)
def cut_row(s, key, end_marker):
    a = s.index('{{' + key + '.vb}}'); st = s.rfind('<div style="display:flex', 0, a); e = s.index(end_marker, a) + len(end_marker)
    return s[:st], s[st:e], s[e:]
FILLNX = """
NEEDS.forEach((n, i) => { const r = needRow15(n, i); if (!NX[n.id]) NX[n.id] = r; else NX[n.id].no = r.no; });
NX.prain = needRow15({ id: 'prain', zs: ZONES.filter(z => OFF15[z.id] && z.kind === 'out') }, 0);
"""
TEXT = [
 ('The tank: how full the ground is now, and its lowest point this week against the refill point. A one-off is asked only when it would cross.', 'Each meter now, against its refill point. A one-off is asked only when the root zone would cross it.'),
 ('No meter on this zone yet: the tank is worked out from the water.', 'No meter on this zone yet: the root zone is worked out from the water.'),
 ('The lines, the tank, the badge and the suggestion are one FAO-56 daily balance.', 'The root zone, the status bar, the badge and autopilot are one FAO-56 daily balance.'),
 ('(the last 7 days, got against need)', '(this week so far, water in against crop use)'),
 ('One press each. Left alone, the week runs as approved.', 'One press each; one press for a group with one cause. Left alone, the week runs as approved.'),
]
def patch15(name, s, AP14, R15):
    s = rep(s, MARK, MARK + '\n' + AP14 + '\n' + R15 + '\n')
    s = s.replace('gap7(z)', 'gapW15(z)').replace("+ '%', n: 4 }]", "+ '%', n: HBNO15 }]")
    s = s.replace("pk.line = 'Ground ' +", "pk.line = 'Root zone ' +")
    s = s.replace('9 zones checked against today’s forecast: nothing to do.', 'The rest checked against today’s forecast: nothing to do.')
    for a, b in TEXT: s = s.replace(a, b)
    if name == 'Water':
        pre, row, post = cut_row(s, 'zt', '{{metT}}</button></div></div>')
        s = pre + '<div style="display:flex;gap:12px;align-items:center;border-top:1px solid #eef2ef;padding-top:10px"><button class="more" onClick="{{metTog}}" aria-expanded="{{metA}}" style="font-size:12px">{{metT}}</button></div>' + post
        s = rep(s, 'const lensT11 =', FILLNX + 'const lensT11 =')
        s = rep(s, 'corridor11(sel, 350, 270, { extra: ex })', 'corridor11(sel, 350, 320, { extra: ex })')
        s = rep(s, 'const nv = needView(NEEDS, s, set).map(', 'const nv = groupNeeds15(needView(NEEDS, s, set), s, set).map(')
        s = rep(s, "if (q.id === 'n4' || !z) u = udFeed('B');", "if (q.grp) u = q.grpU; else if (q.id === 'n4' || !z) u = udFeed('B');")
        s = rep(s, "const cv = carryView(CARRY.water, s, set);", "nv.forEach((q, i) => { q.no = String(i + 1); }); const cv = carryView(CARRY.water, s, set);")
    if name == 'PhoneWater':
        s = rep(s, 'const swOf =', FILLNX + 'const swOf =')
        s = rep(s, 'const nv = needView(NEEDS, s, set).map(', 'const nv = groupNeeds15(needView(NEEDS, s, set), s, set).map(')
        s = rep(s, "need: !s.need.n3, no: '3'", "need: !!NEEDS.find(n => n.z === 'a1' && !s.need[n.id]), no: String(NEEDNO.a1 || '')")
        s = rep(s, "need: !s.need.n4, no: '4'", "need: !s.need.n4, no: String(HBNO15)")
        s = rep(s, "say: '1 more water, 1 less, 5 keep. Front Field South and Glass Front need you.'", "say: outSay15(s.need)")
        s = rep(s, 'const open = nv.filter(q => q.open).length;', 'nv.forEach((q, i) => { q.no = String(i + 1); }); const open = nv.filter(q => q.open).length;')
    if name == 'Dashboard':
        s = rep(s, "NEEDS.map(q => { const r = ROWS[q.id];", "groupNeeds15(needView(NEEDS, { need: {} }, () => {}), { need: {} }, () => {}).map((q, i) => { const r = (a => [String(i + 1)].concat(a.slice(1)))(ROWS[q.id] || (n => [n.no, n.zt, n.why1, n.by])(needRow15(q.grp ? q : NEEDS.find(x => x.id === q.id), i)));")
        s = rep(s, "needs: { o1: true, o4: true, a1: true, hB: true }", "needs: { ...Object.fromEntries(Object.keys(NEEDNO).map(k => [k, true])), hB: true }")
        s = rep(s, "cc = zz ? corridor13(zz, 240, 60, { tiny: 1 }) : null;", "cc = zz ? (y => ({ S: status14(zz, 240, 34), fig: { gapT: y.t, st: null, c: y.c }, sr: series14(zz, {}) }))(rzSay(zz)) : null;")
        s = rep(s, "nowC: cc ? stCol13(cc.fig.st) : T13.ink, nowS: cc ? cc.fig.nowGot + ' got · ' + cc.fig.nowNeed + ' needed' : 'at its fill'", "nowC: cc ? cc.fig.c : T13.ink, nowS: cc ? 'so far ' + f1(cc.sr.nowP.wg) + ' in · use ' + f1(cc.sr.nowP.wn) : 'at its fill'")
    if name == 'PhonePush':
        s = rep(s, "title: 'Front Field South: Thursday’s rain didn’t come',", "title: 'Thursday’s rain didn’t come: ' + ZONES.filter(z => OFF15[z.id] && z.kind === 'out').length + ' outside zones',")
        s = rep(s, "body: s.st === 'ok' ? 'One extra run Saturday, 6 am, 40 min.' : '0.02 in fell of 0.35 counted. With 91° this weekend it goes below its refill point Sunday. One extra run Saturday, 6 am, 40 min?',",
                "body: (n => s.st === 'ok' ? 'One extra run each, Saturday 6 am: ' + n + ' zones.' : '0.02 in fell of 0.35 counted. With 91° this weekend each goes under its refill point by Sunday. One extra run each, Saturday 6 am, 45 to 60 min?')(ZONES.filter(z => OFF15[z.id] && z.kind === 'out').length),")
        s = rep(s, "afterT: s.st === 'ok' ? 'Sent to 175 at 10:31, read back. Saturday only.'", "afterT: s.st === 'ok' ? 'Sent to 175 at 10:31, read back; 205’s two wait for it. Saturday only.'")
        s = rep(s, '>Approve once</button>', '>Approve all</button>')
        s = rep(s, 'One press sends it to the 175 clock. Leave it and nothing changes.', 'One press sends all of them; each is one press away on Water. Leave it and nothing changes.')
        s = rep(s, '<b style="display:block;font-size:14px">Glass Front: rain didn’t come</b><span style="font-size:13px;color:#36453d">+18 min Saturday, 6 am</span>', '<b style="display:block;font-size:14px">House A full size: 91° weekend</b><span style="font-size:13px;color:#36453d">+30 min Saturday, 4 pm</span>')
    if name == 'TheMap':
        s = rep(s, "const needs = { o1: true, o4: true, a1: true, hB: true };", "const needs = { ...Object.fromEntries(Object.keys(NEEDNO).map(k => [k, true])), hB: true };")
        s = rep(s, "'Four places, numbered as in Needs you: press one and its row opens. Everything plain needs nothing.'", "mapSay15('need')")
        s = rep(s, "'Front Field South more, Glass East less, House A beds 2 to 4 a day off and cherry (bed 1) not: the move landed on the right valve.'", "mapSay15('week')")
        s = rep(s, "'Got against need, the last 7 days.'", "'Water in against crop use, this week so far.'")
        s = rep(s, "'Friday: only House A full size is short, by design (the dry-down). Nothing else to do, and that is the answer.'", "mapSay15('gap')")
        i = s.index("'Front Field South: more water, a lot (28 → 40 min)"); j = s.index("')", i) + 1
        s = s[:i] + "mapSay15('o1')" + s[j:]
        i = s.index("{ t: 'zone', id: 'o3' }, 'Front Field North holds"); j = s.index("')", i) + 1
        s = s[:i] + "{ t: 'zone', id: 'b2' }, mapSay15('b2')" + s[j:]
        s = s.replace("'Pointing at a zone that holds', 'The same card, a grey badge.'", "'Pointing at a zone that keeps', 'The same card, a grey badge.'")
    if name == 'HouseB':
        a = s.index('Drain, now and then'); st = s.rfind('<div class="card"', 0, a); depth = 0
        for m in re.finditer(r'<div\b|</div>', s[st:]):
            depth += 1 if m.group(0) == '<div' else -1
            if depth == 0: e = st + m.end(); break
        card = ('<div class="card" style="padding:20px 24px;align-self:start"><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="kick">Drain, now and then</span><span class="lab">a check when you think of it; nothing waits on it</span></div>'
          '<sc-for list="{{drains}}" as="d" hint-placeholder-count="2"><div style="display:flex;align-items:baseline;gap:12px;padding:12px 0 2px;border-top:1px solid #eef2ef;margin-top:10px;flex-wrap:wrap">'
          '<b style="font-size:15px;min-width:96px">{{d.n}}</b><b style="font-size:24px;line-height:28px;color:{{d.lc}}">{{d.last}}</b><span class="lab">{{d.when}} · aim 10 to 20% · {{d.was}} · drain EC {{d.ecLast}}</span></div>'
          '<div style="font-size:13px;color:{{d.sc}};font-weight:600">{{d.say}}</div></sc-for></div>')
        s = s[:st] + card + s[e:]
        s = rep(s, "const drains = DRAIN.map(d => ({ ...d,", "const drains = DRAIN.map(d => ({ ...d, last: d.d[2] + '%', lc: d.d[2] < 10 || d.d[2] > 20 ? '#a8650f' : '#15803d', when: 'July 5, on the walk', was: 'before: ' + d.d[1] + '% June 28, ' + d.d[0] + '% June 21', ecLast: d.ec[2],")
    if name == 'HouseA':
        pre, row, post = cut_row(s, 'mt', '</span></div></div>')
        s = pre + '<div class="lab" style="margin-top:10px;padding-top:10px;border-top:1px solid #eef2ef;font-size:13px;line-height:18px">{{mg.line}}: the dip the move planned, and no further.</div>' + post
    if name == 'ZoneChart':
        s = rep(s, "lastT: 'Last week: got ' + f.lastGot + ' in, needed ' + f.lastNeed + ' in' + (Math.abs(lw) < .15 ? ', on target.'", "lastT: 'Last week: ' + f.lastGot + ' in of water for ' + f.lastNeed + ' in of crop use' + (Math.abs(lw) <= TOL ? ', on target.'")
        s = rep(s, "'Over last week: ' + c2.fig.lastGot + ' in got, ' + c2.fig.lastNeed + ' in needed, water ran past the roots. This week less.'", "'Last week: ' + c2.fig.lastGot + ' in of water for ' + c2.fig.lastNeed + ' in of crop use; it ran past the roots. This week less.'")
        s = rep(s, "'. Got counts what went in.'", "'. Water in counts what went in.'")
        s = rep(s, "For the bags, got counts what went in; the drain sits beside it.", "For the bags, water in counts what went in; the drain sits beside it.")
        s = rep(s, "' in for the week, against a forecast need of ' + w.thisNeed + ' in.'", "' in for the week against ' + w.thisNeed + ' in of crop use.'")
        s = rep(s, "' The extra ' + f1(refill) + ' in puts back what last week left short.'", "' The extra ' + f1(refill) + ' in brings it back up to Ideal.'")
        s = rep(s, "' ' + f1(-refill) + ' in under: ' + (z.skip ? 'the Thursday dry-down, on purpose.' : 'it was over last week.')", "' ' + f1(-refill) + ' in under: ' + (z.skip ? 'the Thursday dry-down, on purpose.' : 'down to Ideal.')")
    if name == 'PhoneWater':
        s = rep(s, "{ v: l.nowGot + ' in', t: 'got, last 7 days' }, { v: l.nowNeed + ' in', t: 'it needs' }", "{ v: f1(series14(z, { extra: extraOf(s, z.id) }).nowP.wg) + ' in', t: 'water in, this week' }, { v: f1(series14(z, { extra: extraOf(s, z.id) }).nowP.wn) + ' in', t: 'crop use' }")
    if name == 'HouseA':
        s = s.replace("glyph: 'drop', word: 'Hold', fig: ''", "glyph: 'drop', word: 'Keep', fig: ''")
    if name == 'ZoneChart':
        a = s.index('{{zt.vb}}'); st = s.rfind('<div style="width:150px;flex:none">', 0, a); e = s.index('</svg></div>', a) + len('</svg></div>')
        s = s[:st] + s[e:]
    return s
BOARDS = ['RootZone', 'Water', 'ZoneChart', 'HouseA', 'HouseB', 'Dashboard', 'TheMap', 'Feed', 'Clocks', 'Equipment', 'HouseGlass', 'HouseCuke', 'PhoneWater', 'PhoneHouse', 'PhoneFeed', 'PhoneClock', 'PhonePush']
