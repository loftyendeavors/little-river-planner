window.read20 = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), days = [...document.querySelectorAll('#tkDays button')].map(b => b.dataset.day), out = [], on = document.querySelector('#tkDays [aria-pressed="true"]').dataset.day;
  for (const d of days) {
    const b = document.querySelector(`#tkDays [data-day="${d}"]`), words = b.querySelector('small').textContent; b.click(); await wait(250);
    const names = [...document.querySelectorAll('.np-do[data-due]')].filter(r => r.dataset.due === d && r.dataset.state !== 'done').map(r => r.querySelector('.np-do-name b, b')?.textContent || '');
    const pics = [...new Set([...document.querySelectorAll('.np-do[data-due]')].filter(r => r.dataset.due === d).map(r => r.querySelector('img')?.src).filter(Boolean))].slice(0, 3);
    out.push({ d, words, names, pics, folds: [...document.querySelectorAll('.np-sums button')].map(x => x.textContent) });
  }
  document.querySelector(`#tkDays [data-day="${on}"]`).click(); await wait(300);
  return out;
};
window.draw20 = (days, over, onDay, pics = {}) => {
  // one landscape behind the seven keys: over each day it stands as high as that day has work
  const box = document.querySelector('#tkDays'), W = 100, n = days.map(x => x.n || 0), top = Math.max(6, ...n);
  const ridge = (max, base, shift) => { const at = i => 92 - base - 4 * Math.sin(i * 1.9 + shift) - max * Math.sqrt((n[Math.min(6, Math.max(0, i))] || 0) / top), pt = i => [i * W + W / 2 + shift, at(i)]; let d = `M${pt(-1)}`; for (let i = 0; i <= 7; i++) { const [x0, y0] = pt(i - 1), [x1, y1] = pt(i), m = (x0 + x1) / 2; d += `C${m} ${y0} ${m} ${y1} ${x1} ${y1}`; } return `${d}V92H-50z`; };
  const back = ridge(50, 14, 22), front = ridge(34, 7, -6);
  box.replaceChildren(...days.map((x, i) => { const b = document.createElement('button'); b.className = 'wk'; const d = new Date(x.d + 'T12:00'), on = x.d === onDay; if (on) b.dataset.on = ''; if (x.now) b.dataset.now = ''; if (x.d === over) b.dataset.over = '';
    const [p, q] = on ? [['#ffffff', .1], ['#ffffff', .1]] : [['#e6f2e6', 1], ['#d3e8d6', 1]];
    b.innerHTML = `<svg viewBox="${i * W} 0 ${W} 92" preserveAspectRatio="none"><path d="${back}" fill="${p[0]}" opacity="${p[1]}"/><path d="${front}" fill="${q[0]}" opacity="${q[1]}"/></svg><span class="dt"><strong>${d.getDate()}</strong><em>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]}</em></span><span class="ph">${(pics[x.d] || []).map(s => `<img src="${s}" alt="">`).join('')}</span><span class="jb">${x.lines.map(([k, w, c]) => `<span class="${c || ''}">${k ? `<b>${k}</b> ` : ''}${w}</span>`).join(', ')}</span>`; return b; }));
};
