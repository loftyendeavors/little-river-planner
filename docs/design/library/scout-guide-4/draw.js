/* The drawing, over the planner's own page: it moves what her bar shows into the list. Not code to paste. */
(() => {
  const h = LRFUI.h, later = new Set(), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches && !window.MOVES;
  let shown = '', busy = false, held = null;
  const text = el => (el ? el.textContent.trim() : '');
  function lead(rows) {
    const caps = [...document.querySelectorAll('#pguide .sg-pic')].map(p => [text(p.querySelector('.sg-cap b')), text(p.querySelector('.sg-cap small'))]);
    const first = rows[0], name = text(first.querySelector('.np-do-name b')), tag = text(document.querySelector('#pguide .sg-tag'));
    const verb = name.match(/^(?:Direct sow|Sow|Pot up|Harden off|Plant out|Move out|Pull out)/)?.[0] || '';
    const many = rows.length > 1, t = LRFSowView.tasks().find(x => x.key === first.dataset.line), n = first.querySelector('.np-do-n b')?.textContent, unit = text(first.querySelector('.np-do-n')).replace(n, '').trim();
    const crop = t.line.crop?.name || '', where = many ? '' : (t.line.open || []).map(m => m.r.b).filter((b, i, a) => a.indexOf(b) === i);
    const place = where && where.length ? `${LRFApp.state.engine.gardenOf(where[0]).name}${where.length === 1 && /^\d+$/.test(where[0].bed) ? ` bed ${where[0].bed}` : ''}` : '';
    const names = rows.map(r => text(r.querySelector('.np-do-name b')).replace(verb + ' ', ''));
    return {
      title: many ? `${verb} ${caps[0]?.[0] || `${rows.length} crops`}` : name, amount: many ? caps[1]?.[0] || '' : `${n} ${unit}`, late: tag,
      sub: many ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : [crop, caps[1]?.[1] && /cells/.test(caps[1][1]) ? caps[1][1] : '', place ? `${t.sow && t.id !== 'direct' ? 'for ' : ''}${place}` : ''].filter(Boolean).join(', ')
    };
  }
  function block(x, art) {
    const [n, ...unit] = x.amount.split(' ');
    return h('section.lead-job', { 'data-one': art && art.querySelectorAll('.sg-pic').length === 1 ? '1' : null }, art,
      h('div.lead-text', h('b', x.title), x.amount ? h('span', h('b', n), ' ' + unit.join(' ')) : null, h('small', x.late ? [h('i', x.late), ', '] : null, x.sub), x.more || null));
  }
  /** The job that was asked about goes: done, it ticks and lifts off the top; left for later, it sinks into the list. */
  function leave() {
    if (!held || calm()) { held = null; return; }
    const { el: old, box, way } = held;
    held = null;
    old.classList.add('is-going', way);
    Object.assign(old.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    if (way === 'is-done') old.append(h('span.lead-done', { 'aria-hidden': 'true' }, LRFUI.icon ? LRFUI.icon('check') : '✓'));
    document.body.append(old);
    const run = way === 'is-done'
      ? old.animate([{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 1, offset: 0.55 }, { transform: 'translateY(-40px)', opacity: 0 }], { duration: 620, easing: 'ease-out' })
      : old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${Math.min(360, innerHeight - box.top)}px) scale(.94)`, opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.4,0,.8,.4)' });
    run.onfinish = () => old.remove();
  }
  function draw() {
    if (busy) return;
    busy = true;
    const box = document.getElementById('pguide'), list = document.getElementById('tkRows'), card = box.querySelector('.sg-card');
    const asking = document.body.classList.contains('guided') && !box.hidden && !card.hidden && box.dataset.mode !== 'ended' && text(box.querySelector('[data-hook="guide-yes"]')) !== 'Close';
    if (document.body.classList.contains('asking') && !asking) setTimeout(() => scrollTo(0, 0));
    document.body.classList.toggle('asking', asking);
    if (list) {
      const rows = [...list.querySelectorAll('.np-do[data-asked]')], old = list.parentNode.querySelector('.lead-job'), key = rows.map(r => r.dataset.line).join();
      // what was left for later stands together at the foot
      const put = [...list.querySelectorAll('.np-do')].filter(r => later.has(r.dataset.line) && !r.hasAttribute('data-asked'));
      if (put.length && !list.querySelector('.is-later')) {
        const rest = list.querySelector('.np-do-rest'), group = [h('p.np-do-rest.is-later', 'Left for later'), ...put];
        rest ? rest.before(...group) : list.append(...group);
        if (/^Nothing is due today/.test(text(rest))) rest.remove();
      }
      if (!asking || !rows.length) { old?.remove(); leave(); shown = ''; }
      else if (!old || shown !== key) {
        const from = rows[0].getBoundingClientRect(), pics = document.querySelector('#pguide .sg-pics'), el = block(lead(rows), pics ? pics.cloneNode(true) : null);
        rows.forEach(r => r.classList.add('is-led'));
        const follows = !!held;
        old?.remove();
        list.before(el);
        const to = el.getBoundingClientRect();
        if (!calm()) el.animate(follows ? [{ transform: 'translateY(56px)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: `translateY(${from.top - to.top}px)`, height: '52px', opacity: 0.6 }, { transform: 'none', height: `${to.height}px`, opacity: 1 }], { duration: 240, delay: follows ? (held.way === 'is-done' ? 460 : 180) : 0, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.2,1)' });
        leave();
        shown = key;
        list.scrollTop = 0;
        scrollTo(0, 0);
      } else rows.forEach(r => r.classList.add('is-led'));
    }
    const facts = box.querySelector('.sg-facts');
    box.querySelector('.sg-art').classList.toggle('has-facts', !!facts);
    busy = false;
  }
  addEventListener('click', e => {
    const key = e.target.closest('[data-hook="guide-no"], [data-hook="guide-yes"]'), now = document.querySelector('.lead-job:not(.is-going)');
    if (key && now) held = { el: now.cloneNode(true), box: now.getBoundingClientRect(), way: key.dataset.hook === 'guide-yes' ? 'is-done' : 'is-put' };
    if (e.target.closest('[data-hook="guide-no"]')) document.querySelectorAll('.np-do[data-asked]').forEach(r => !document.querySelector('#pguide .sg-facts') && later.add(r.dataset.line));
  }, true);
  const watch = new MutationObserver(() => { watch.disconnect(); draw(); on(); });
  const on = () => { watch.observe(document.getElementById('pguide'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-mode'] }); watch.observe(document.getElementById('swWrap'), { childList: true, subtree: true }); };
  on();
  /** For the pictures only: a job that Today's list doesn't hold yet, put in her card and in the block as it would stand. */
  window.standIn = ({ pics, title, amount, sub, late, more, ask, no, yes, who }) => {
    watch.disconnect();
    const list = document.getElementById('tkRows'), g = n => document.querySelector(`#pguide .${n}`);
    list.parentNode.querySelector('.lead-job')?.remove();
    list.querySelectorAll('.is-led').forEach(r => r.classList.remove('is-led'));
    list.querySelectorAll('[data-asked]').forEach(r => r.removeAttribute('data-asked'));
    list.before(block({ title, amount, sub, late, more }, pics));
    g('sg-art').classList.remove('has-facts');
    g('sg-ask').textContent = ask;
    g('sg-tag')?.remove();
    if (who) g('sg-who').textContent = who;
    document.querySelector('[data-hook="guide-no"]').textContent = no;
    document.querySelector('[data-hook="guide-yes"]').textContent = yes;
  };
})();
