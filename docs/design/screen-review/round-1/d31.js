window.draw31 = (point) => {
  const ends = { produce: [[228, 241, 230], [137, 193, 153]], micro: [[246, 237, 215], [214, 180, 101]] };
  const val = t => parseFloat((t.childNodes[0]?.data || '0').replace(/,/g, '')) * (/k$/.test(t.childNodes[0]?.data || '') ? 1000 : 1);
  for (const tr of document.querySelectorAll('.np-fc-row')) {
    const tds = [...tr.querySelectorAll('td.np-fc-c')];
    const best = Math.max(...tds.map(val)); let k = 0;
    while (k < tds.length) {
      if (tds[k].hasAttribute('data-zero')) { k++; continue; }
      let e = k; while (e + 1 < tds.length && !tds[e + 1].hasAttribute('data-zero')) e++;
      const w = tds[k].getBoundingClientRect().width, n = e - k + 1, pal = ends[tds[k].dataset.kind] || ends.produce, was = tds.map(val);
      const col = i => `rgb(${pal[0].map((a, c) => Math.round(a + (pal[1][c] - a) * was[i] / best)).join(' ')})`;
      // the color runs from the middle of one week to the middle of the next
      const stops = [`${col(k)} 0`]; for (let i = k; i <= e; i++) stops.push(`${col(i)} ${((i - k + 0.42) / n * 100).toFixed(2)}%`, `${col(i)} ${((i - k + 0.58) / n * 100).toFixed(2)}%`); stops.push(`${col(e)} 100%`);
      const rib = document.createElement('i'); rib.className = 'rib'; rib.style.width = (n * w - 2) + 'px'; rib.style.background = `linear-gradient(rgb(255 255 255 / .28), rgb(255 255 255 / 0) 60%), linear-gradient(90deg, ${stops})`;
      const txt = tds.map(t => t.childNodes[0]?.nodeType === 3 ? t.childNodes[0].data : '');
      tds[k].style.zIndex = 1; tds[k].append(rib);
      for (let i = k; i <= e;) { let j = i; while (j + 1 <= e && txt[j + 1] === txt[i]) j++; const f = document.createElement('span'); f.className = 'fig'; f.textContent = txt[i]; f.style.width = ((j - i + 1) * w) + 'px'; tds[i].style.zIndex = i === k ? 1 : 2; tds[i].append(f); i = j + 1; }
      k = e + 1;
    }
  }
  if (!point) return;
  const row = document.querySelector(`.np-fc-row[data-crop="${point.crop}"]`), td = [...row.querySelectorAll('td.np-fc-c')].find(t => t.dataset.from === point.week), r = td.getBoundingClientRect();
  const put = (cls, css, html = '') => { const d = document.createElement('div'); d.className = 'pt ' + cls; d.style.cssText = 'position:fixed;' + css; d.innerHTML = html; document.body.append(d); return d; };
  const said = td.childNodes[0].data, unit = row.querySelector('.np-fc-total small').textContent, name = row.querySelector('.np-fc-crop > :last-child').textContent;
  put('ring', `left:${r.left + 1}px;top:${r.top + 1}px;width:${r.width - 2}px;height:24px`, said);
  const t = put('tag', `left:${r.left + r.width / 2}px;top:${r.top - 44}px;transform:translateX(-50%)`, `${said} ${unit}<small>${name}, ${point.say}</small>`);
};

window.draw31p = () => {
  const mid = { produce: ['', '#e2f0e4', '#c9e3cf', '#aad3b4', '#8bc29a'], micro: ['', '#f5ebd3', '#ecdbb1', '#e2c98d', '#d8b86c'] };
  for (const y of document.querySelectorAll('.np-fc-year')) {
    const runs = [...y.children].map(i => ({ l: parseFloat(i.style.left), w: parseFloat(i.style.width.replace('calc(', '')), t: +i.dataset.tone, k: i.dataset.kind }));
    y.querySelectorAll('i').forEach(i => i.remove());
    for (let a = 0; a < runs.length;) { let b = a; while (b + 1 < runs.length && Math.abs(runs[b].l + runs[b].w - runs[b + 1].l) < 0.1) b++;
      const L = runs[a].l, W = runs[b].l + runs[b].w - L, st = [], wk = 1.43; for (let i = a; i <= b; i++) { const c = (mid[runs[i].k] || mid.produce)[runs[i].t]; st.push(`${c} ${(runs[i].l + wk - L) / W * 100}%`, `${c} ${(runs[i].l + runs[i].w - wk - L) / W * 100}%`); }
      const i = document.createElement('i'); i.style.cssText = `position:absolute;top:0;bottom:0;left:${L}%;width:${W}%;border-radius:99px;box-shadow:inset 0 0 0 1px rgb(31 107 65 / .07);background:linear-gradient(rgb(255 255 255 / .28), rgb(255 255 255 / 0) 60%), linear-gradient(90deg, ${st})`; y.append(i); a = b + 1; }
  }
};
