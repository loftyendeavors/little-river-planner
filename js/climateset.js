/* A house's set point on the Climate page (#505): the controller's day as a strip with each stage under it, as last read. Read only.
 * start(view) gives back { fill(h, box), at(ms) }: fill draws a house into its block, at() puts the mark at the hour the page stands at.
 * view: oldRead (is a house's reading old).
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit;
  const { clr, el, hourText, setText, stagesOf } = K;
  const DAY = 1440;
  /* a stage of the controller's day, as it is called here, in the order it is listed */
  const STAGE = { day: 'Day', nite: 'Night', dif: 'Before day' };
  const ORDER = Object.keys(STAGE);
  const clock = minutes => hourText(new Date(2000, 0, 1, 0, minutes));
  const clockOfText = s => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? clock(+m[1] * 60 + +m[2]) : '';
  };

  function start(view) {
    let mark = null;
    /** Midnight to midnight, each stage as long as it lasts. */
    function strip(stages) {
      const box = el('div', 'cl-stages');
      box.setAttribute('aria-hidden', 'true');
      stages.forEach(([from, value, key], i) => {
        const to = stages[(i + 1) % stages.length][0];
        for (const [a, b] of to > from ? [[from, to]] : [[from, DAY], [0, to]]) {
          if (b <= a) continue;
          const seg = box.appendChild(el('i', key, b - a > 200 ? value + '°' : ''));
          seg.style.left = (a / DAY) * 100 + '%';
          seg.style.width = ((b - a) / DAY) * 100 + '%';
        }
      });
      mark = box.appendChild(el('b'));
      return box;
    }
    function row([from, value, key]) {
      const r = el('div', 'cl-set-r'), x = r.appendChild(el('span'));
      x.append(el('b', 'row-name', STAGE[key]), el('span', 'row-detail', 'from ' + clock(from)));
      r.appendChild(el('b', 'cl-set-v', value + '°F'));
      return r;
    }
    /** What stands in the way of the programme, in words; nothing when the house runs as it is set. */
    function standing(h) {
      const out = [];
      if (h.temporary) {
        const until = clockOfText(h.temporary.until);
        out.push(`Running now: ${h.now.setF}°F, a temporary set point${until ? `, until ${until}` : ''}.`);
      }
      if (h.hold) out.push('Hold is on: nothing is sent to this house.');
      if (h.stopped) out.push('Changes to this house are stopped until you allow them on the Houses page.');
      return out;
    }
    function fill(h, { now, body, note }) {
      const stages = stagesOf(h);
      clr(body);
      mark = null;
      setText(now, h.now && h.now.setF !== null ? `${view.oldRead(h) ? 'was' : 'running'} ${h.now.setF}°F` : '');
      if (stages.length) body.appendChild(strip(stages));
      for (const stage of [...stages].sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]))) body.appendChild(row(stage));
      if (!stages.length && h.now && h.now.setF !== null) {
        const r = body.appendChild(el('div', 'cl-set-r'));
        r.append(el('b', 'row-name', 'At the last reading'), el('b', 'cl-set-v', h.now.setF + '°F'));
      }
      setText(note, [...standing(h), h.now ? 'Set points are changed on the Houses page or in HeadGrower.' : 'No reading from this house.'].join(' '));
    }
    function at(ms) {
      if (!mark) return;
      const d = new Date(ms);
      mark.style.left = ((d.getHours() * 60 + d.getMinutes()) / DAY) * 100 + '%';
    }
    return { fill, at };
  }
  root.LRFClimateSet = { start, STAGE };
})(typeof window !== 'undefined' ? window : globalThis);
