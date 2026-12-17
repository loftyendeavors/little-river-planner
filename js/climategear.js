/* What stands in a greenhouse (#505): the small pictures of it, drawn as it stands now, and the Equipment page of an open house, where it is
 * said what is there, what works it, how much air it moves, and what each terminal of the controller is joined to. Nothing here is sent to a
 * controller: it is a record, and the controls, the temperatures, the night's estimate and the summer's air read it. The kinds and the terminals are js/housecontrols.js's.
 *
 * LRFClimateGear.pic(kind, state, size): state { on, open (0 to 100), none }
 * LRFClimateGear.start(view): { page, mount }. view: houseOf, gear(h) (the house's record), put(id, kind, fields), runner(h, key) (a run
 * to see what an output moves), redraw.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit, HC = root.LRFHouseControls, S = root.LRFClimateSet;
  const { clr, el, sv } = K, { button, stepper } = S, { ASKS, GEAR, PORTS } = HC;

  // ── the pictures: 80 by 60, flat, in the colours of the houses above ──
  const WALL = '#eef2ea', EDGE = '#5d7064', SHADE = '#cfd8ce', WARM = '#e3a23c', AIR = '#8fb9cf', DEEP = '#3f5248';
  const line = (s, d, o) => sv('path', { d, fill: 'none', stroke: EDGE, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o }, s);
  const box = (s, x, y, width, height, fill, o) => sv('rect', { x, y, width, height, rx: 4, fill, stroke: EDGE, 'stroke-width': 2, ...o }, s);
  const blades = (s, x, y, r, n, fill, turn) => {
    for (let i = 0; i < n; i++) sv('path', { d: `M0,0C${r * 0.15},${-r * 0.5} ${r * 0.75},${-r * 0.95} ${r * 0.5},${-r * 0.98}C${r * 0.05},${-r} ${-r * 0.3},${-r * 0.6} 0,0Z`, fill, transform: `translate(${x} ${y}) rotate(${(360 / n) * i + turn})` }, s);
    sv('circle', { cx: x, cy: y, r: r * 0.16, fill: DEEP }, s);
  };
  const DRAW = {
    heater(s, { on }) {
      line(s, 'M24,4V14M56,4V14');
      box(s, 14, 14, 52, 30, WALL);
      for (const y of [21, 27, 33]) sv('rect', { x: 21, y, width: 30, height: 3, rx: 1.5, fill: on ? WARM : SHADE }, s);
      sv('circle', { cx: 59, cy: 22, r: 2.5, fill: on ? WARM : SHADE }, s);
      if (on) for (const x of [26, 36, 46]) line(s, `M${x},48q3,3 0,5q-3,2 0,5`, { stroke: WARM });
    },
    boiler(s, { on }) {
      box(s, 24, 8, 32, 44, WALL);
      sv('circle', { cx: 40, cy: 20, r: 6, fill: '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      line(s, 'M40,20L43,17');
      sv('rect', { x: 31, y: 34, width: 18, height: 10, rx: 3, fill: on ? WARM : SHADE }, s);
      line(s, 'M56,16H68V52M56,44H62V52');
    },
    /** A roof's own outline, its half at the right lifted from the ridge by as much as it is open. */
    ridge(s, { open = 0 }) {
      const turn = -Math.min(100, Math.max(0, open)) * 0.44 - (open > 0 ? 6 : 0);
      sv('path', { d: 'M12,56V36C12,22 26,12 40,8C54,12 68,22 68,36V56Z', fill: WALL }, s);
      line(s, 'M12,56V36C12,22 26,12 40,8M60,20.5C65,25 68,30 68,36V56M12,56H68');
      const g = sv('g', { transform: `rotate(${turn} 40 8)` }, s);
      line(g, 'M40,8C48,10.5 55,15 60,20.5', { stroke: open > 0 ? AIR : EDGE, 'stroke-width': 4 });
      if (open > 0) for (const x of [36, 44]) line(s, `M${x},42V30M${x - 4},34L${x},30L${x + 4},34`, { stroke: AIR });
    },
    louvers(s, { open = 0 }) {
      box(s, 16, 6, 48, 48, open > 0 ? '#dcebf2' : WALL);
      for (const y of [12, 20, 28, 36, 44]) {
        if (open > 0) line(s, `M22,${y + 7}L58,${y + 1}`, { stroke: DEEP, 'stroke-width': 2.5 });
        else sv('rect', { x: 21, y: y - 1, width: 38, height: 7, rx: 1.5, fill: '#fff', stroke: EDGE, 'stroke-width': 1.25 }, s);
      }
    },
    exhaust(s, { on }) {
      box(s, 16, 6, 48, 48, WALL);
      sv('circle', { cx: 40, cy: 30, r: 20, fill: on ? '#dcebf2' : '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      blades(s, 40, 30, 18, 4, on ? AIR : SHADE, on ? 22 : 0);
      if (on) line(s, 'M68,20H76M68,30H78M68,40H76', { stroke: AIR });
    },
    shutter(s, { on }) {
      box(s, 12, 6, 56, 48, WALL);
      for (const y of [14, 24, 34, 44]) line(s, `M18,${y}H62`, { stroke: SHADE });
      sv('circle', { cx: 40, cy: 30, r: 16, fill: '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      blades(s, 40, 30, 14, 3, on ? AIR : SHADE, 10);
    },
    haf(s, { on }) {
      line(s, 'M40,2V12');
      sv('circle', { cx: 40, cy: 32, r: 21, fill: '#fff', stroke: EDGE, 'stroke-width': 2 }, s);
      blades(s, 40, 32, 18, 3, on ? AIR : SHADE, 0);
      sv('circle', { cx: 40, cy: 32, r: 13, fill: 'none', stroke: EDGE, 'stroke-width': 1, opacity: 0.5 }, s);
    },
    paddle(s, { on }) {
      line(s, 'M40,4V24');
      for (const x of [8, 46]) sv('rect', { x, y: 27, width: 26, height: 6, rx: 3, fill: on ? AIR : SHADE, stroke: EDGE, 'stroke-width': 1.5 }, s);
      sv('rect', { x: 33, y: 23, width: 14, height: 12, rx: 4, fill: DEEP }, s);
      if (on) line(s, 'M24,44v8M40,44v8M56,44v8', { stroke: AIR });
    },
    sides(s, { open = 0 }) {
      const up = open > 0 ? 26 : 46;
      sv('path', { d: 'M12,54V30C12,16 68,16 68,30V54Z', fill: WALL }, s);
      line(s, 'M12,54V30C12,16 68,16 68,30V54M12,54H68');
      line(s, `M14,${up}H66`, { 'stroke-width': 6, stroke: open > 0 ? AIR : SHADE });
    },
    shade(s) {
      line(s, 'M8,10H72');
      sv('path', { d: 'M12,10H56V38q-5.5,6 -11,0q-5.5,6 -11,0q-5.5,6 -11,0q-5.5,6 -11,0Z', fill: SHADE, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
    },
    mist(s, { on }) {
      line(s, 'M6,14H74', { 'stroke-width': 4 });
      for (const x of [22, 40, 58]) {
        line(s, `M${x},14V20`);
        for (const [a, b] of [[-5, 30], [0, 36], [5, 30], [-3, 44], [4, 48]]) sv('circle', { cx: x + a, cy: b, r: 1.8, fill: on ? AIR : SHADE }, s);
      }
    },
    lights(s, { on }) {
      line(s, 'M22,4V14M58,4V14');
      box(s, 10, 14, 60, 10, WALL);
      for (const x of [18, 29, 40, 51, 62]) line(s, `M${x},30V${x % 2 ? 42 : 48}`, { stroke: on ? WARM : SHADE });
    },
    siren(s) {
      sv('path', { d: 'M18,24H30L50,10V48L30,36H18Z', fill: WALL, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
      line(s, 'M58,22q5,7 0,14M65,16q9,13 0,26');
    }
  };
  DRAW.backup = DRAW.heater;
  function pic(kind, state, size) {
    const w = size || 72, s = sv('svg', { viewBox: '0 0 80 60', width: w, height: w * 0.75, 'aria-hidden': 'true', class: 'cl-art' });
    (DRAW[kind] || DRAW.exhaust)(s, state || {});
    return s;
  }

  // ── the Equipment page ──
  function start(view) {
    const AT = { box: null, house: '', pick: '', port: '', all: false, ports: false, type: '' };   // all, ports: what is not used, or is known already, is shown too. type: the box to put the keyboard in
    const SAFE = ['boiler', 'backup'];   // the heat that can hang on a thermostat of its own
    const portOf = key => PORTS.find(p => p.key === key), has = g => g && g.by !== 'none';
    /** What a terminal is joined to: the kinds of the record that name it, then what the controls know of it. */
    function joined(h, key) {
      const gear = view.gear(h), kind = Object.keys(GEAR).find(k => has(gear[k]) && gear[k].by === key);
      if (kind) return { kind, name: GEAR[kind].name };
      const d = h.drives[key];
      if (d && d.as !== 'none') return { kind: d.as, name: d.name };
      const next = Object.keys(GEAR).find(k => gear[k] && gear[k].next === key);
      if (next) return { kind: next, name: GEAR[next].name, next: true };
      return d || !['h2', 'c1', 'c2', 'c3', 'c4', 'vent4'].includes(key) ? null : { ask: true };
    }
    function workedBy(kind, g) {
      const t = GEAR[kind];
      if (!has(g)) return g && g.next ? `Planned, on ${portOf(g.next).name}` : 'Not in this house';
      if (g.by === 'own') return g.atF ? `Thermostat at ${g.atF}°F` : 'Its own ' + t.own.split(' ').pop();
      if (g.by === 'always') return 'Runs all the time';
      if (g.by === 'hand') return t.hand || 'By hand';
      if (g.by === 'ask') return 'What works it?';
      return portOf(g.by).name;
    }
    const said = v => (+v).toLocaleString('en-US');
    /** What is written down of a thing, in short: "24 in., 5,000 cfm". */
    const figures = (kind, g) => (GEAR[kind].asks || []).filter(f => has(g) && g[f]).map(f => `${said(g[f])} ${ASKS[f].unit.replace(' across', '').replace('an hour', '/ h')}`).join(', ');
    const line2 = (box, name, why, part) => {
      const r = box.appendChild(el('div', 'cl-set-r')), x = r.appendChild(el('span'));
      x.append(el('b', 'row-name', name), el('span', 'row-detail', why || ''));
      r.appendChild(part);
    };
    const seg = (name, options, is, press) => {
      const s = el('span', 'seg cl-pick');
      s.setAttribute('role', 'group');
      s.setAttribute('aria-label', name);
      for (const [v, word] of options) {
        const b = s.appendChild(el('button', null, word));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(is === v));
        b.addEventListener('click', () => press(v));
      }
      return s;
    };
    const put = (h, kind, fields) => {
      view.put(h.id, kind, fields);
      draw();
    };
    /** A figure to write down: its name over a box with its unit. One that cannot be is not taken, and the box goes back to what it was. */
    function ask(h, kind, field, value) {
      const a = ASKS[field], cell = el('label', 'cl-ask-f'), box = el('span', 'cl-ask-b'), i = el('input', 'field');
      i.inputMode = 'decimal';
      i.autocomplete = 'off';
      i.setAttribute('value', value ? said(value) : '');
      i.dataset.at = `ask-${kind}-${field}`;
      i.classList.toggle('wide', field === 'btu');
      i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
      i.addEventListener('change', () => {
        const v = parseFloat(i.value.replace(/[^\d.]/g, '')), ok = v >= a.low && v <= a.high;
        if (i.value.trim() && !ok) {
          i.value = i.defaultValue;
          i.title = `Between ${said(a.low)} and ${said(a.high)}`;
          return;
        }
        i.setAttribute('value', i.value);
        view.put(h.id, kind, { [field]: ok ? Math.round(v * 10) / 10 : 0 });   // the page is drawn anew once the keyboard is in the next box
      });
      box.append(i, el('span', null, a.unit));
      cell.append(el('span', null, a.name), box);
      return cell;
    }
    /** One kind of thing, opened: how many, the figures the page works with, and what works it. */
    function editor(h, kind) {
      const t = GEAR[kind], g = view.gear(h)[kind] || { by: 'none' }, d = el('section', 'cl-gear-e'), there = has(g), ports = PORTS.filter(p => p.takes.includes(kind));
      const first = g.next || (ports.some(p => p.page) ? 'ask' : t.always ? 'always' : ports.length ? 'ask' : 'hand');
      const head = d.appendChild(el('header', 'cl-gear-h'));
      head.appendChild(el('b', 'cl-gear-t', t.name));   // its picture is in the tile it opened from
      if (!there) {
        d.appendChild(el('p', 'cl-cap', g.next ? `To go on ${portOf(g.next).name}. ${portOf(g.next).does}` : ports.length ? `It would go on ${ports.map(p => p.name).join(' or ')}.` : 'It has no terminal on the controller.'));
        head.appendChild(button(g.next ? 'It is wired now' : 'Add it', 'small', () => put(h, kind, { by: first, next: '', ...(t.many && !g.n && { n: 1 }) })));
        return d;
      }
      head.appendChild(button('Not in this house', 'small quiet', () => put(h, kind, { by: 'none' })));
      if (t.many || t.asks) {
        const row = d.appendChild(el('div', 'cl-asks'));
        if (t.many) {
          const cell = row.appendChild(el('div', 'cl-ask-f'));
          cell.append(el('span', null, 'How many'), stepper({ key: 'gear-n', text: String(g.n || '–'), low: (g.n || 1) <= 1, high: g.n >= 24, down: 'One fewer', up: 'One more', by: w => put(h, kind, { n: Math.max(1, (g.n || 0) + w) }) }));
        }
        for (const f of t.asks || []) row.appendChild(ask(h, kind, f, g[f]));
      }
      const ways = [...ports.map(p => [p.key, p.name]), ...(t.own ? [['own', t.own]] : []), ...(t.always ? [['always', 'Always on']] : []), ...(t.hand ? [['hand', t.hand]] : [])];
      if (ways.length > 1 || g.by === 'ask') line2(d, 'Worked by', g.by === 'ask' ? 'not said yet' : '', seg(t.name + ', worked by', ways, g.by, v => put(h, kind, { by: v, next: '' })));
      if (portOf(g.by)) d.appendChild(el('p', 'cl-cap', portOf(g.by).does));
      return d;
    }
    const safest = h => SAFE.find(k => has(view.gear(h)[k]) && view.gear(h)[k].by === 'own') || 'backup';
    /** The heat that works without the controller, where nobody has to look for it: is there any, and where its thermostat is set. */
    function safety(h) {
      const kind = safest(h), t = GEAR[kind], g = view.gear(h)[kind] || { by: 'none' }, there = has(g) && g.by === 'own';
      const row = el('section', 'cl-blk cl-safe'), x = row.appendChild(el('span', 'cl-safe-t')), set = fields => put(h, kind, fields);
      row.dataset.hook = 'climate-safety';
      row.prepend(pic(kind, { on: there }, 72));
      x.append(el('b', null, t.name), el('small', null, has(g) && !there ? `On ${portOf(g.by) ? portOf(g.by).name : 'the controller'}, so it has no thermostat here` : there ? 'Works even if the controller fails' : 'None: nothing heats this house if the controller fails'));
      row.appendChild(seg(`${t.name} on its own thermostat`, [[true, 'Yes'], [false, 'No']], there, v => set(v ? { by: 'own', next: '', atF: g.atF || t.atF } : { by: 'none' })));
      if (there) {
        const f = row.appendChild(el('span', 'cl-safe-f'));
        f.append(el('span', null, 'Thermostat set at'), stepper({ key: 'gear-f', text: `${g.atF || t.atF}°F`, low: g.atF <= 32, high: g.atF >= 90, down: 'One degree lower', up: 'One degree higher', by: w => set({ atF: (g.atF || t.atF) + w }) }));
      }
      if (there) {
        row.appendChild(el('p', 'cl-cap', `Write here what the thermostat in the house says. It is not moved from here.${kind === 'backup' ? warn(h, g.atF) : g.over ? ` With it at ${g.atF}° this house’s sensor has stayed near ${g.atF + g.over}° at night, so the night’s estimate goes by that.` : ''}`));
      }
      return row;
    }
    /** A backup that starts before the controller's heat is the one that heats the house, and its gas is on no meter here. */
    function warn(h, atF) {
      const on = h.settings && h.controller.set.nite ? h.controller.set.nite - h.settings.set.h1.offset : null;
      return atF && on && atF >= on ? ` The main heat waits until ${on}° at night, so the backup does the heating and its gas is not counted. A night set point of ${atF + h.settings.set.h1.offset + 1}° or more puts the main heat first.` : '';
    }
    /** Whether the house has the air it wants in summer: a line for each thing that moves or lets in air, and a way to what is not written down. */
    function summer(h) {
      const sums = HC.air(view.gear(h), h.plan);
      if (!sums || !sums.rows.length) return null;
      const box = el('section', 'cl-blk cl-sum'), head = box.appendChild(el('header', 'cl-panel-h'));
      box.dataset.hook = 'climate-air';
      head.append(el('h4', null, 'Enough air for summer?'), el('small', null, `${said(sums.floor)} sq ft of floor`));
      const left = r => (r.kind === r.asks.kind ? '' : GEAR[r.asks.kind].name.toLowerCase() + ', ');
      const SAY = {
        fans: r => [r.asks ? `Wants about ${said(r.want)} cfm to stay 8\u00a0to\u00a010° over outside.${r.plans ? ' What these do not move, the planned exhaust fan has to.' : ''}`
          : r.have === 0 ? `Wants about ${said(r.want)} cfm to stay 8\u00a0to\u00a010° over outside. Planned: one exhaust fan of that size, or two of half.`
            : r.rise ? `On the fans alone, about ${r.rise[0]} to ${r.rise[1]}° over outside.${r.planned ? ` A planned fan of ${said(r.planned)} cfm would bring it to 8\u00a0to\u00a010°.` : ''}` : 'Keeps the house within 8\u00a0to\u00a010° of outside.', 'Fans that draw air through'],
        inlets: r => [r.asks ? 'Wants 1.25 times the fans’ own openings.' : r.have >= r.want ? 'Room enough for these fans to draw.' : 'Too small for these fans: they pull against it and move less.', 'Louvers for them to draw through'],
        roof: r => [r.asks ? 'Wants 15 to 20% of the floor, and as much open low down.' : `${said(r.area)} sq ft. It draws with as much open low down: ${r.low === null ? 'the louvers’ size is not written down' : `${said(r.low)} sq ft now, and the doors make up the rest`}.`, 'Roof vent'],
        mixing: () => ['Evens the air out and dries leaves. It takes no heat out of the house.', 'Circulation fans']
      };
      for (const r of sums.rows) {
        const [why, name] = SAY[r.id](r), row = box.appendChild(el('div', 'cl-sum-r')), x = el('span', 'cl-sum-t');
        row.dataset.row = r.id;
        x.append(el('b', 'row-name', name), el('span', 'row-detail', why));
        row.append(pic(r.kind, { on: true, open: 60 }, 48), x);
        if (r.asks) {
          const b = row.appendChild(button(`Add the ${left(r)}${ASKS[r.asks.field].name.toLowerCase().replace('air, each', 'cfm').replace('opens by', 'opening')}`, 'small', () => {
            Object.assign(AT, { pick: r.asks.kind, port: '', come: true, type: `ask-${r.asks.kind}-${r.asks.field}` });
            draw();
          }));
          b.dataset.hook = 'climate-air-add';
          continue;
        }
        const f = row.appendChild(el('span', 'cl-sum-f' + (r.short ? ' short' : ''))), bar = f.appendChild(el('i'));
        bar.style.setProperty('--at', Math.min(100, Math.round((r.have / r.want) * 100)) + '%');
        f.append(el('b', null, r.id === 'roof' ? `${r.have}%` : `${said(r.have)} ${r.unit}`), el('small', null, r.id === 'roof' ? 'of 15 to 20% of the floor' : `wants ${said(r.want)}`));
      }
      box.appendChild(el('p', 'cl-cap', 'Rules of thumb from UMass, UConn and eXtension, for full sun and no shade cloth. A guide for choosing a fan, not a measurement.'));
      return box;
    }
    /** One terminal, opened: what it does, what is on it, and what could be. */
    function socket(h, key) {
      const p = portOf(key), on = joined(h, key), d = el('section', 'cl-gear-e'), real = on && !on.ask && !on.next;
      d.appendChild(el('b', 'cl-gear-t', p.name));
      d.appendChild(el('p', null, p.does));
      const run = ['h', 'c'].includes(key[0]) && view.runner(h, key);
      if (on && on.ask) line2(d, 'Nobody has said what is on it', key === 'vent4' ? 'it moves together with Vent C from here. Watch the house when the vents open, then press it below' : run ? 'run it, look what moves, then press that below' : 'run it in HeadGrower, look what moves, then press that below', run || el('span'));
      else if (real && run && key[0] === 'c') line2(d, 'Check it', 'run it and watch what moves', run);
      if (on && on.next) line2(d, `Planned: ${on.name.toLowerCase()}`, 'it gets its switch on the panel once it is wired', button('It is wired now', 'small', () => put(h, on.kind, { by: key, next: '', n: 1 })));
      if (!p.page) d.appendChild(el('p', 'cl-cap', 'The controller does not let it be worked from here. What is on it is only written down.'));
      const row = d.appendChild(el('div', 'cl-movers'));
      for (const kind of p.takes) {
        const b = row.appendChild(el('button', 'cl-mover' + (real && on.kind === kind ? ' on' : '')));
        b.type = 'button';
        b.append(pic(kind, { on: true, open: 40 }, 64), el('span', null, GEAR[kind].name));
        b.setAttribute('aria-pressed', String(!!(real && on.kind === kind)));
        b.addEventListener('click', () => put(h, kind, { by: key, next: '', ...(GEAR[kind].many && !(view.gear(h)[kind] || {}).n && { n: 1 }) }));
      }
      const none = row.appendChild(el('button', 'cl-mover' + (!on || on.next ? ' on' : '')));
      none.type = 'button';
      none.append(el('i', 'cl-hole'), el('span', null, 'Nothing'));
      none.setAttribute('aria-pressed', String(!on || !!on.next));
      none.addEventListener('click', () => {
        if (real && view.gear(h)[on.kind]) view.put(h.id, on.kind, { by: 'none' });
        view.free(h.id, key);
        draw();
      });
      return d;
    }
    function draw(opened) {
      const box = AT.box, h = AT.house && view.houseOf(AT.house);
      if (!box || !box.isConnected || !h) return;
      const at = document.activeElement, held = at && at.dataset.at, top = box.parentElement.scrollTop, gear = view.gear(h);
      if (at && at.tagName === 'INPUT' && box.contains(at) && at.value !== at.defaultValue) return;   // a figure half typed is not drawn over
      clr(box);
      const safe = box.appendChild(safety(h));
      const a = box.appendChild(el('section', 'cl-blk')), ha = a.appendChild(el('header', 'cl-panel-h'));
      const spareKinds = Object.keys(GEAR).filter(k => !has(gear[k]) && !(gear[k] || {}).next), more = (at, open, words) => {
        const b = button(open ? (at === 'all' ? 'Hide unused' : 'Show fewer') : words, 'small cl-more', () => {
          AT[at] = !open;
          if (open) Object.assign(AT, { pick: '', port: '' });
          draw();
        });
        b.dataset.at = 'more' + at;
        b.dataset.hook = 'climate-more-' + at;
        b.setAttribute('aria-expanded', String(open));
        return b;
      };
      ha.append(el('h4', null, 'In this house'), el('small', null, 'press one to change it'), more('all', AT.all, 'Add equipment'));
      const grid = a.appendChild(el('div', 'cl-gear'));
      const order = Object.keys(GEAR).sort((x, y) => (has(gear[y]) - has(gear[x])) || (!!(gear[y] || {}).next - !!(gear[x] || {}).next));
      for (const kind of order) {
        if (kind === safest(h) || (!AT.all && spareKinds.includes(kind) && AT.pick !== kind)) continue;
        const g = gear[kind], there = has(g), b = grid.appendChild(el('button', 'cl-gear-b' + (there ? '' : g && g.next ? ' next' : ' none') + (there && g.by === 'ask' ? ' ask' : '')));
        b.type = 'button';
        b.dataset.hook = 'climate-gear';
        b.dataset.at = 'gear' + kind;
        b.dataset.kind = kind;
        b.setAttribute('aria-expanded', String(AT.pick === kind));
        b.append(pic(kind, { on: there, open: there ? 40 : 0 }, 72), el('b', null, GEAR[kind].name + (there && g.n > 1 ? ` × ${g.n}` : '')), el('small', null, workedBy(kind, g)), ...(figures(kind, g) ? [el('small', 'cl-gear-n', figures(kind, g))] : []));
        b.addEventListener('click', () => {
          AT.pick = AT.pick === kind ? '' : kind;
          AT.port = '';
          draw(true);
        });
      }
      const air = summer(h);
      if (air) box.appendChild(air);
      const c = box.appendChild(el('section', 'cl-blk')), hc = c.appendChild(el('header', 'cl-panel-h'));
      /* what is known of a terminal is in the tiles above already: only what nobody has said stands here unasked */
      const open = p => (joined(h, p.key) || {}).ask, unsaid = PORTS.filter(open).length;
      hc.append(el('h4', null, 'The controller’s terminals'), el('small', null, unsaid ? `${unsaid} nobody has named` : 'all named'), more('ports', AT.ports, `Show all ${PORTS.length}`));
      const board = c.appendChild(el('div', 'cl-ports'));
      for (const p of PORTS) {
        if (!AT.ports && !open(p) && AT.port !== p.key) continue;
        const on = joined(h, p.key), b = board.appendChild(el('button', 'cl-port' + (!on ? ' free' : on.ask ? ' ask' : on.next ? ' next' : '')));
        b.type = 'button';
        b.dataset.hook = 'climate-port';
        b.dataset.at = 'port' + p.key;
        b.dataset.port = p.key;
        b.setAttribute('aria-expanded', String(AT.port === p.key));
        b.append(el('span', null, p.name), on && !on.ask && !on.next ? pic(on.kind, { on: true, open: 40 }, 48) : el('i', 'cl-hole'), el('b', null, !on ? 'Free' : on.ask ? 'Not known' : on.next ? on.name + ' to come' : on.name));
        b.addEventListener('click', () => {
          AT.port = AT.port === p.key ? '' : p.key;
          AT.pick = '';
          draw(true);
        });
      }
      /* what is pressed opens right under its own row: the tiles after it close up around it (grid-auto-flow: dense) */
      const tile = AT.pick ? grid.querySelector(`[data-kind=${AT.pick}]`) : board.querySelector(`[data-port=${AT.port || 'none'}]`), e = AT.pick ? editor(h, AT.pick) : AT.port ? socket(h, AT.port) : null;
      if (e) (tile || safe).after(e);
      if (e && opened) e.classList.add('arrive');
      box.appendChild(el('p', 'cl-cap', 'This is the planner’s own record of the house. It is kept in this browser for now, so a phone and a laptop each have their own. Nothing here is sent to the controller.'));
      box.parentElement.scrollTop = top;
      const again = held && box.querySelector(`[data-at="${held}"]`);
      board.hidden = !board.firstChild;
      if (again) again.focus({ preventScroll: true });
      const type = AT.type && box.querySelector(`[data-at="${AT.type}"]`);
      AT.type = '';
      if (type) type.focus({ preventScroll: true });
      const shown = (opened || AT.come) && box.querySelector('.cl-gear-e');
      AT.come = false;
      if (shown) shown.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    return {
      mount(host) {
        AT.box = host.appendChild(el('div', 'cl-board cl-gear-board'));
        return AT.box;
      },
      page(h) {
        if (AT.house && AT.house !== h.id && !AT.come) Object.assign(AT, { pick: '', port: '' });
        AT.house = h.id;
        draw();
      },
      port(key) {
        Object.assign(AT, { port: key, pick: '', come: true });
      },
      pick(kind) {
        Object.assign(AT, { port: '', pick: kind, come: true });
      }
    };
  }
  root.LRFClimateGear = { pic, start };
})(typeof window !== 'undefined' ? window : globalThis);
