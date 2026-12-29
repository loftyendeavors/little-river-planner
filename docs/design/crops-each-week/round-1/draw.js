/* draw(way, { point }) lays one of three ways over the "Each week" row. Weeks and amounts are read off the row the planner itself drew. */
(() => {
  const MO = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const el = (cls, style, html) => { const e = document.createElement(cls === 'i' || cls === 'b' ? cls : 'div'); if (cls !== 'i' && cls !== 'b') e.className = cls; Object.assign(e.style, style || {}); if (html != null) e.innerHTML = html; return e; };
  const pc = n => n.toFixed(2) + '%', short = n => n >= 1000 ? Math.round(n).toLocaleString('en-US') : n >= 10 ? String(Math.round(n)) : String(+n.toFixed(1));
  window.draw = (way, { point, next = 8, own } = {}) => {
    const row = document.querySelector('.np-cr-weeks'), wide = row.clientWidth, now = LRFEngine.s2d(LRFApp.today());
    const year = LRFApp.state.plan.year || now.getFullYear();
    const W = [...row.children].map(i => { const [, m, d, n, unit] = /Week of (\w+) (\d+): ([\d.,]+) ?(.*)/.exec(i.title); return { x: parseFloat(i.style.left), w: parseFloat(i.style.width), m: MO.indexOf(m), d: +d, n: +n.replace(/,/g, ''), unit, date: new Date(window.PLANYEAR || 2027, MO.indexOf(m), +d) }; });
    const tone = [...document.querySelectorAll('.np-cr-year .np-cr-sg')], T = { pale: getComputedStyle(tone[0]).backgroundColor, full: row.querySelector('i > i') ? getComputedStyle([...row.querySelectorAll('i > i')].find(i => !/g4/.test(i.style.background))).backgroundColor : '' };
    const top = Math.max(...W.map(w => w.n)), mix = n => `color-mix(in oklab, ${T.full} ${(n / top * 100).toFixed(0)}%, ${T.mist || `color-mix(in oklab, ${T.pale} 62%, var(--np-sheet))`})`;
    const runs = []; for (const w of W) { const r = runs.at(-1); if (r && w.x - r.at(-1).x < w.w * 1.5) r.push(w); else runs.push([w]); }
    const Mon = new Date(now); Mon.setDate(Mon.getDate() - (Mon.getDay() + 6) % 7);
    const here = W.find(w => +w.date === +new Date(Mon.getFullYear(), Mon.getMonth(), Mon.getDate())), phone = wide < 400, inYear = +Mon >= +W[0].date - 6e9 && +Mon <= +W.at(-1).date;
    const side = document.querySelector('.np-cr-weeks').previousElementSibling, lab = side.querySelector('small'); side.querySelector('b').textContent = 'Each Week';
    const box = el(`ew ew${way}`), bar = (r, host) => { const a = r[0].x, z = Math.min(100, r.at(-1).x + r.at(-1).w), s = z - a;
      const stops = r.flatMap(w => [0.42, 0.58].map(k => `${mix(w.n)} ${pc((w.x + w.w * k - a) / s * 100)}`)); host.append(el('i', { left: pc(a), width: `calc(${pc(s)} - ${r === runs.at(-1) ? 0 : 1}px)`, background: r.length > 1 ? `linear-gradient(90deg, ${stops})` : mix(r[0].n) })); };
    if (way === 1) {
      if (/at most/.test(lab.textContent)) lab.textContent = `${short(top)} at most`;
      runs.forEach(r => bar(r, box));
      const line = document.querySelector('.np-cr-back > i'), nx = line ? parseFloat(line.style.left) : null;
      if (nx != null) { const n = el('i', { left: pc(nx) }); n.className = 'now'; box.append(n); }
      // a figure stands in the middle of the weeks it holds for: the fullest first, then the longest
      const S = []; for (const r of runs) { let s = []; for (const w of r) { if (s.length && Math.abs(s[0].n - w.n) < 0.51) s.push(w); else { if (s.length) S.push(s); s = [w]; } } S.push(s); }
      const most = S.filter(s => s[0].n === top).sort((a, b) => b.length - a.length)[0];
      const peaks = S.filter(s => s.length >= 3 && s !== most).sort((a, b) => b.length - a.length);
      // every run says its own fullest week, where no steady figure of its own is written
      const own = runs.map(r => S.filter(s => r.includes(s[0])).sort((a, b) => b[0].n - a[0].n)[0]);
      const put = nx == null ? [] : [[nx / 100 * wide - 3, nx / 100 * wide + 3]], said = [];
      for (const s of [most, ...peaks, ...own]) {
        if (said.includes(s)) continue;
        const r = runs.find(r => r.includes(s[0])), a = r[0].x / 100 * wide, z = Math.min(100, r.at(-1).x + r.at(-1).w) / 100 * wide, t = short(s[0].n), half = t.length * 4.6;
        const c = Math.max(a + half + 5, Math.min(z - half - 5, (s[0].x + Math.min(100, s.at(-1).x + s.at(-1).w)) / 200 * wide));
        if (z - a < half * 2 + 6 || put.some(([p, q]) => c - half - 8 < q && c + half + 8 > p)) continue;
        put.push([c - half, c + half]); said.push(s); box.append(el('b', { left: c + 'px' }, t));
      }
      if (phone) { const ms = [...new Set(W.map(w => w.m))]; let last = -99; for (const m of ms) { const x = W.find(w => w.m === m).x / 100 * wide; if (x - last > 34 && x < wide - 24) { box.append(el('ew-mo', { left: x + 'px' }, MO[m])); last = x; } } box.style.marginBottom = '20px'; }
      if (point) { const w = W.find(w => w.m === MO.indexOf(point[0]) && w.d === point[1]); const r = el('i', { left: pc(w.x), width: pc(w.w) }); r.className = 'ring'; box.append(r, el('ew-tag', { left: pc(w.x + w.w / 2), top: '-44px' }, `<b>${short(w.n)} ${w.unit}</b><small>Week of ${MO[w.m]} ${w.d}</small>`)); }
    }
    if (way === 2) {
      const names = [...document.querySelectorAll('.np-cr-year .np-cr-months span')].map(s => [MO.indexOf(s.textContent), parseFloat(s.style.left)]);
      const M = names.length ? names : [...new Set(W.map(w => w.m))].map((m, i, a) => [m, i / a.length * 100]), Y = W[0].date.getFullYear();
      const mondays = m => { const L = []; for (let d = 1; d <= new Date(Y, m + 1, 0).getDate(); d++) if (new Date(Y, m, d).getDay() === 1) L.push(d); return L; };
      const each = M.map(([m]) => { const L = W.filter(w => w.m === m); return L.length ? L.reduce((a, w) => a + w.n, 0) / L.length : 0; }), hi = Math.max(...each);
      M.forEach(([m, x], i) => {
        const z = M[i + 1] ? M[i + 1][1] : 100, n = each[i], has = W.filter(w => w.m === m).length, all = mondays(m).length;
        const d = el('mo', { left: pc(x), width: `calc(${pc(z - x)} - 4px)`, background: n ? `color-mix(in oklab, ${T.full} ${(n / hi * 100).toFixed(0)}%, color-mix(in oklab, ${T.pale} 62%, var(--np-sheet)))` : '' }, n ? `<b>${short(n)}</b>${has < all ? `<small>${has} ${phone ? 'wk' : has > 1 ? 'weeks' : 'week'}</small>` : ''}` : '');
        if (!n) d.dataset.none = ''; if (inYear && m === now.getMonth()) d.dataset.now = '';
        box.append(d);
        if (point && MO[m] === point[0]) { d.dataset.on = ''; const t = el('ew-weeks', { left: pc((x + z) / 2) }); mondays(m).forEach(k => { const w = W.find(w => w.m === m && w.d === k); t.append(el('one', {}, `<b>${w ? short(w.n) : 'None'}</b><small>${MO[m]} ${k}</small>`)); }); box.append(t); }
      });
      lab.textContent = `Average ${W.find(w => w.n === top).unit}`; lab.style.color = 'var(--np-mut)'; lab.style.fontWeight = 400;
      if (phone) { M.forEach(([m, x]) => box.append(el('ew-mo', { left: pc(x), top: '52px', background: 'none', display: 'block' }, MO[m]))); box.style.marginBottom = '20px'; }
    }
    if (way === 3) {
      const start = inYear ? Mon : null, L = [];
      if (start) for (let k = 0; k < next; k++) { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * k); L.push(W.find(w => +w.date === +d) || { date: d, n: 0, m: d.getMonth(), d: d.getDate() }); } else L.push(...W.slice(0, next));
      const t = el('weeks'); t.style.setProperty('--n', next);
      L.forEach((w, k) => { const d = el('wk', {}, `<b>${w.n ? short(w.n) : 'None'}</b><small>${inYear && !k ? 'This Week' : `${MO[w.m]} ${w.d}`}</small>`); if (!w.n) d.dataset.none = ''; if (inYear && !k) d.dataset.now = ''; t.append(d); });
      const line = el('line'); runs.forEach(r => bar(r, line)); const a = L.find(w => w.x != null), z = L.findLast(w => w.x != null); const s = a && el('i', { left: pc(a.x), width: pc(Math.min(100, z.x + z.w) - a.x) }); if (s) s.className = 'span'; if (s) line.append(s);
      if (phone) box.append(line, t); else { box.append(line); const g = document.querySelector('.np-cr-year'), wrap = el('ew3'); wrap.style.marginTop = '4px'; wrap.append(t); g.after(wrap); } lab.textContent = W.find(w => w.n === top).unit; lab.style.color = 'var(--np-mut)'; lab.style.fontWeight = 400;
    }
    row.replaceWith(box);
  };
})();
