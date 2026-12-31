/* A drawing for issue #1307, not part of the planner. shots.cjs lays it over the running planner. Nothing here is saved. */
(function (root) {
  'use strict';
  const P = root.LRFParts, Page = root.LRFPestsPage, Looks = root.LRFPestLooks, Finds = root.LRFWalkFinds, Form = root.LRFPestForm, { h, toast } = root.LRFUI, App = root.LRFApp, E = root.LRFEngine;
  const STATES = ['Massachusetts', 'Rhode Island', 'Connecticut', 'Long Island'];
  const KINDS = [
    { id: 'cucumber-downy', name: 'Cucumber downy mildew', crop: 'Yellow patches boxed in by the veins', pic: 'c-dm', look: 'cucumber-downy', sign: 'Cucumber leaves' },
    { id: 'basil-downy', name: 'Basil downy mildew', crop: 'Yellow leaves, gray dust underneath', pic: 'n-downy', look: 'basil-downy', sign: 'Basil leaves' },
    { id: 'late-blight', name: 'Late blight', crop: 'On tomatoes and potatoes', pic: '', sign: 'Tomato, potato leaves' }
  ];
  const long = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).replace(' ', '\u00a0'), phone = () => P.onPhone();
  let heard = null, now = null, box = null;

  const asked = Looks.asked;
  Looks.asked = ctx => {
    const got = asked(ctx), x = heard && KINDS.find(k => k.id === heard.id), look = x?.look && Looks.LOOKS.find(y => y.id === x.look);
    if (!look) return got;
    const at = new Map();
    for (const y of ctx.stands) if (look.on(y.crop) && y.from <= ctx.today && y.to >= ctx.today && ctx.beds(y.gardenId).includes(y.bedId)) at.set(y.gardenId, (at.get(y.gardenId) || new Set()).add(y.bedId));
    const places = [...at].map(([gardenId, ids]) => ({ gardenId, bedIds: [...ids] })).slice(0, 3), near = `Reported in ${heard.where} on ${long(heard.day)}.`;
    if (!places.length) return got;
    const rest = got.list.filter(y => y.look.id !== look.id), first = { look: { ...look, say: `${look.say} ${near}` }, places, left: places, found: [], clean: [], nights: [] };
    return { list: [first, ...rest].slice(0, 4), more: got.more + (rest.length > 3 && rest.length === got.list.length ? 1 : 0) };
  };

  function stage(title, note, body, foot, { up, back } = {}) {
    const cross = P.key('', () => box.close(), { icon: 'close', look: 'white', label: 'Close' }), small = up && phone();
    box.toggleAttribute('data-up', !!small);
    const head = phone() && !small ? P.phoneHead(root.LRFUI.own(title), { note, back, scout: cross })
      : h('header', back ? P.key('', back, { icon: 'left', look: 'white', label: 'Back' }) : null, h('div', h('h2', { 'data-own': true }, title), note ? h('small', note) : null), cross);
    box.replaceChildren(head, body, ...(foot ? [h('div.np-pest-foot', foot)] : []));
  }
  function start() {
    document.querySelectorAll('dialog.np-pest-win').forEach(x => { x.close(); x.remove(); });
    box = h('dialog.np.np-dialog.np-pest-win');
    box.toggleAttribute('data-phone', phone());
    document.body.append(box); which(); box.showModal(); document.activeElement.blur();
  }
  function which() {
    stage('What Did You Hear Of?', '', h('div.np-pest-did', KINDS.map(k => h('button', { type: 'button', onclick: () => { now = { ...k, where: 'Massachusetts', day: App.today() }; form(); } },
      Page.pic('look', k.pic ? Finds.findPic(k.pic) : ''), h('p', h('b', k.name), h('small', k.crop)), P.icon('right')))), null, { up: true, back: () => { box.close(); open(); } });
  }
  function form() {
    const ask = (name, tall, body) => h('div.np-pest-ask', tall ? { 'data-tall': true } : {}, h('span', name), h('div', body));
    const where = h('label.np-pest-val', h('select', { 'aria-label': 'Where', onchange: e => { now.where = e.target.value; } }, STATES.map(x => h('option', { value: x, selected: x === now.where }, x))));
    const day = h('label.np-pest-val', h('input', { type: 'date', value: now.day, max: App.today(), 'aria-label': 'Day', onchange: e => { now.day = e.target.value; } }));
    stage(now.name, 'Reported near', h('section.np-card', ask('Where', false, where), ask('Day', false, day)), [h('div.np-pest-then', h('p', h('small', 'Look at'), h('b', now.sign)), h('p', h('small', 'How often'), h('b', 'Every week, sooner if wet'))),
      h('div', P.key('Save', () => { heard = now; box.close(); box.remove(); Page.draw(); toast('Written down: reported near', { label: 'Undo', run: () => { heard = null; Page.draw(); } }); }, { look: 'go', big: true }))], { back: which });
  }
  /** The planner's own "What Did You Do?", with the fourth line. */
  function open() {
    Form.open();
    const list = document.querySelector('dialog.np-pest-win .np-pest-did');
    list.append(h('button', { type: 'button', onclick: start }, Page.pic('look', Finds.findPic('c-dm')), h('p', h('b', 'Heard of a disease'), h('small', 'Reported nearby, not seen here')), P.icon('right')));
    document.activeElement.blur();
  }
  root.NEAR = { open, start, pick: i => { box.querySelectorAll('.np-pest-did button')[i].click(); }, save: () => box.querySelector('.np-pest-foot .np-key').click(), sign: () => document.querySelector('[data-look="cucumber-downy"]').closest('button').click() };
})(window);
