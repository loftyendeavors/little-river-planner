/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Jobs on your iPhone" on the farm's page: whether the planner sends the page of the next seven days' jobs (js/farmday.js, js/sync.js) for the widget
 * on the grower's own iPhone, and the key with which the grower's own Claude account reads it. Off until it is turned on here.
 *
 *   LRFPhoneJobs.word()   what its line on the farm's page says: { text, bad }, or null where there is no line: nothing keeps the plan in a cloud, or
 *                         the cloud has not said yet whether it is on (no connection, or a second window, which only shows the plan)
 *   LRFPhoneJobs.open()   its window
 *
 * The key is told once, as it is made, and is kept nowhere here: one that is lost is replaced by a new one, which ends the old.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, UI = root.LRFUI, { h, toast } = UI;
  const CLAUDE = 'https://claude.ai/customize/connectors';
  const sync = () => App.sync().farmday;
  const why = error => (error && error.kind === 'offline' ? 'There is no connection right now. Try again when there is.' : (error && error.message) || 'That did not work. Try again.');
  const when = iso => (new Date(iso).toDateString() === new Date().toDateString() ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : UI.day(new Date(iso)));

  function word() {
    const now = App.syncInfo();
    if (!now.supported || !now.configured || now.status === 'signin' || now.day === null) return null;
    return now.day && now.dayNote ? { text: 'Not sent', bad: true } : { text: now.day ? 'On' : 'Off', bad: false };
  }

  function show(title, under, body) {
    const box = P.sheet(title, { note: under ? h('small', under) : null, hook: 'phone-jobs-sheet', close: () => box.close() }, body);
    box.classList.add('np-crew-sheet');
    box.addEventListener('close', () => box.remove(), { once: true });
    document.body.append(box);
    box.showModal();
    return box;
  }
  const problem = () => h('p.np-crew-bad', { role: 'alert' });
  /** A press that waits for the service: the keys rest meanwhile, and what went wrong is said over them. */
  const waits = (said, run) => async event => {
    const keys = [...event.currentTarget.closest('dialog').querySelectorAll('.np-key[data-big="true"], .np-two > .np-key')];
    for (const key of keys) key.disabled = true;
    said.textContent = '';
    try {
      await run();
    } catch (error) {
      said.textContent = why(error);
    }
    for (const key of keys) key.disabled = false;
  };
  const HOLDS = 'It holds today’s jobs and the next six days’: each one’s name, amount and place, whether it is done or late, whether it is inside, and when it has to be ready. Never a price, a kitchen, a person or your notes.';

  /** What Claude has to be given, each with a key that copies it. It stands here until the window is closed. */
  function keySheet({ url, key }) {
    const line = (words, value, dataset) => {
      const input = h('input.np-input', { type: 'text', readOnly: true, value, dataset, onfocus: () => input.select() });
      const copy = P.key('Copy', async () => {
        try {
          await root.navigator.clipboard.writeText(value);
          toast(`${words} copied`);
        } catch (_) {
          input.focus();   // the browser refused: it stands picked, to be copied by hand
        }
      }, { label: `Copy the ${words.toLowerCase()}` });
      return h('label.np-crew-field', h('b', words), h('div.np-phone-copy', input, copy));
    };
    show('Give Claude the key', 'It is shown only this once', [
      h('ol.np-phone-steps',
        h('li', 'Open ', h('a', { href: CLAUDE, target: '_blank', rel: 'noopener noreferrer' }, 'Connectors in Claude'), ', press Add, then Add custom connector.'),
        h('li', 'Paste the address, and press Continue.'),
        h('li', 'Under Sign-in method choose API key, and paste the key. Send it as “Authorization: Bearer”.'),
        h('li', 'Press Add. Then ask Claude for your jobs widget.')),
      line('Address', url, { hook: 'phone-jobs-url' }), line('Key', key, { hook: 'phone-jobs-key' }),
      h('p', 'Give the key to nobody else: whoever has it can read this page of jobs. It opens nothing else and can change nothing.')]);
  }

  function offSheet() {
    const said = problem();
    const box = show('Jobs on your iPhone', 'For a widget on your Home and Lock Screen', [
      h('p.np-crew-ink', 'The planner sends one small page after each save, and Claude reads it for the widget. You need the Claude app and a paid Claude plan.'), h('p', HOLDS), said,
      P.key('Turn on', waits(said, async () => {
        const got = await sync().turnOn();
        box.close();
        keySheet(got);
      }), { look: 'go', big: true, hook: 'phone-jobs-on' })]);
  }
  function onSheet() {
    const said = problem(), sent = h('p.np-crew-ink', { dataset: { hook: 'phone-jobs-sent' } }, 'Looking…'), note = App.syncInfo().dayNote;
    const fresh = P.key('Make a new key', waits(said, async () => {
      const got = await sync().turnOn();
      box.close();
      keySheet(got);
    }), { hook: 'phone-jobs-new' });
    const off = P.key('Turn off', waits(said, async () => {
      await sync().turnOff();
      box.close();
      toast('Turned off. The page of jobs is deleted.');
    }), { look: 'warn', hook: 'phone-jobs-off' });
    const box = show('Jobs on your iPhone', 'On', [sent, note ? h('p.np-crew-bad', note) : null, h('p', HOLDS), said, h('div.np-two', fresh, off),
      h('p', 'A new key ends the old one. Turned off, the page is deleted at once and the widget gets nothing new. Changing your passphrase does not end this key.')]);
    sync().look().then(now => {
      sent.textContent = now.record && now.record.meta && now.record.meta.made ? `Jobs last sent ${when(now.record.meta.made)}` : 'No jobs have been sent yet. They go with the next save.';
    }, error => {
      sent.textContent = why(error);
    });
  }
  const open = () => (App.syncInfo().day ? onSheet() : offSheet());

  root.LRFPhoneJobs = { word, open };
})(window);
