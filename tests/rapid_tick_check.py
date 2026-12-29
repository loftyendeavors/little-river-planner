"""Rapid Tasks completion on the made-up farm, with both presses delivered to the page's handler.

Usage: python3 -I rapid_tick_check.py <app-or-built-site> <shots-dir> [backup.zip]
Set WIDTH=390 for the phone view. The clock is held still between actions so a press at 300 ms stays inside the fold.
"""
import functools
import http.server
import io
import json
import os
import sys
import threading
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's


FIND_PAIR = """() => {
  const app = LRFApp, today = app.today(), lots = app.inventoryNow().lots;
  const candidates = LRFSowView.tasks().filter(t => t.sow && t.half === 'nursery' && t.state === 'open' && t.due === today);
  const subjects = candidates.flatMap(t => {
    if (t.line.open.length !== 1 || t.line.stockUnit !== 'seeds') return [];
    const {p, r, s} = t.line.open[0], plan = r.sowing;
    if (!plan || !plan.cells || s.prior || s.sown || p.workflow?.seedUse?.length) return [];
    const quantity = Math.ceil(plan.cells * plan.seedsPerCell / (plan.legacy && !plan.station ? plan.germination : 1));
    const available = lots.filter(l => l.key === t.line.stockKey && l.unit === 'seeds' && l.usable &&
      !l.deleted && (!l.status || l.status === 'usable') && Number(l.quantity) > 0);
    if (available.length !== 1 || Number(available[0].quantity) < quantity) return [];
    const lot = available[0];
    return [{key:t.key, id:p.id, kind:s.kind, lot:lot.id, stock:lot.key + '|seeds', have:Number(lot.quantity), quantity}];
  });
  const a = subjects.find(a => subjects.some(b => a.stock !== b.stock));
  return a ? [a, subjects.find(b => b.stock !== a.stock)] : [];
}"""
READ_PAIR = """pair => pair.map(t => {
  const p = LRFApp.state.engine.planting(t.id), r = LRFApp.state.engine.calc(p);
  return {
    actual: p.done?.[t.kind] || null,
    recorded: (p.workflow?.seedUse || []).map(x => [x.lotId, x.quantity]),
    lot: Number(LRFApp.inventoryNow().lots.find(l => l.id === t.lot)?.quantity),
    onHand: LRFApp.stockNow()[t.stock]?.onHand,
    planned: [p.date, +r.field, +r.first, LRFApp.state.engine.yieldOf(p, r), r.seeds]
  };
})"""
FIND_BURST = """() => {
  const now = LRFApp.today(), tasks = new Map(LRFSowView.tasks().map(t => [t.key, t])), stock = LRFApp.stockNow();
  const rows = [...document.querySelectorAll('[data-hook="tasks-row"]')];
  const run = rows.map(row => {
    const t = tasks.get(row.dataset.line);
    if (!t || t.due !== now || t.state !== 'open' || !t.sow || t.half !== 'nursery' || t.line.stockUnit !== 'seeds') return null;
    const items = t.items();
    if (items.length !== 1) return null;
    const stockKey = t.line.stockKey + '|seeds';
    return {key:t.key, ...items[0], stock:stockKey, have:stock[stockKey]?.onHand ?? 0, need:t.line.estimate};
  });
  for (let i = 0; i + 3 < run.length; i++) {
    const four = run.slice(i, i + 4), neighbor = four[3];
    if (four.some(t => !t) || new Set(four.map(t => t.stock)).size !== 4 ||
      new Set(four.map(t => t.id)).size !== 4 || !(neighbor.need > 0 && neighbor.have >= neighbor.need)) continue;
    rows[i + 1].scrollIntoView({block:'center', behavior:'instant'});
    const points = rows.slice(i, i + 4).map(row => {
      const button = row.querySelector('[data-hook="tasks-tick"]'), r = button.getBoundingClientRect();
      const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
      return button.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
    });
    if (points.every(Boolean)) return four.map((t, j) => ({...t, point:points[j]}));
  }
  return [];
}"""
READ_BURST = """rows => rows.map(t => {
  const p = LRFApp.state.engine.planting(t.id);
  return {actual:p.done?.[t.kind] ?? null, recorded:p.workflow?.seedUse ?? [], onHand:LRFApp.stockNow()[t.stock]?.onHand ?? 0};
})"""
WATCH_FOLDS = """() => {
  window.foldTimers = [];
  const schedule = window.setTimeout;
  window.setTimeout = (callback, ms, ...args) => {
    if ((ms === 480 || ms === 300) && new Error().stack.includes('/js/sowview.js')) {
      window.foldTimers.push({callback, ms});
    }
    return schedule(callback, ms, ...args);
  };
}"""


def fixture_backup(backup):
    inventory = Path(__file__).parent / 'farm' / 'data' / 'inventory.json'
    data = io.BytesIO()
    with zipfile.ZipFile(backup) as source, zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as output:
        plan = json.loads(source.read('plan.json'))
        plan['seedInventory'] = json.loads(inventory.read_text(encoding='utf-8'))
        for name in source.namelist():
            output.writestr(name, json.dumps(plan) if name == 'plan.json' else source.read(name))
    return {'name': 'tasks-fixture.zip', 'mimeType': 'application/zip', 'buffer': data.getvalue()}


def run(page, url, backup, shots, width, check):
    ready = "window.LRFApp && LRFApp.state.ready"
    morning = datetime(2027, 5, 5, 14, tzinfo=timezone.utc)
    page.clock.install(time=morning)
    page.goto(url)
    page.wait_for_function(ready)
    if backup:
        # Wait for the ordinary file import to finish writing the fixture and its stock before making edits.
        page.evaluate("""() => {
          const load = LRFApp.importBackup;
          LRFApp.importBackup = (...args) => {
            LRFApp.importBackup = load;
            window.fixtureImport = load(...args);
            return window.fixtureImport;
          };
        }""")
        page.locator('#importFile').set_input_files(fixture_backup(backup))
        if not page.evaluate('window.fixtureImport'):
            raise RuntimeError('The made-up farm backup could not be imported')
    page.evaluate('LRFApp.loadInventory()')
    page.wait_for_function('LRFApp.inventoryNow().lots.length > 0')
    page.evaluate("() => { LRFApp.setView('sow'); LRFSowView.showWeek(LRFApp.today()); LRFSowView.setScope('nursery'); }")
    # a phone folds a day's jobs of one kind into a line
    page.evaluate("""() => { for (let b; (b = document.querySelector('[data-hook="tasks-week-kind"][aria-expanded="false"]'));) b.click(); }""")
    page.clock.pause_at(morning + timedelta(minutes=10))
    page.evaluate(WATCH_FOLDS)
    today = page.evaluate('LRFApp.today()')
    pair = page.evaluate(FIND_PAIR)
    check('two separate sowings due today have enough seed in distinct counted lots', len(pair) == 2, pair)
    if len(pair) != 2:
        return
    a, b = pair

    def row(task, state):
        return page.locator(f'[data-hook="tasks-row"][data-line={json.dumps(task["key"])}][data-state="{state}"]')

    def tick(task, state='open'):
        return row(task, state).locator('[data-hook="tasks-tick"]')

    def center(button):
        return button.evaluate("""el => {
          const {left, top, width, height} = el.getBoundingClientRect();
          return [left + width / 2, top + height / 2];
        }""", timeout=1500)

    def press(button):
        button.evaluate('el => el.click()', timeout=1500)

    def read():
        return page.evaluate(READ_PAIR, pair)

    def undo_depth():
        return page.evaluate('LRFApp.state.undo.length')

    def undo():
        press(page.locator('#undoBtn'))

    def timer_count(ms):
        return page.evaluate('ms => foldTimers.filter(t => t.ms === ms).length', ms)

    def replay_timer(ms, index):
        page.evaluate('([ms, i]) => foldTimers.filter(t => t.ms === ms)[i].callback()', [ms, index])

    before = read()
    done = [{**old, 'actual': today, 'recorded': [[t['lot'], t['quantity']]],
             'lot': t['have'] - t['quantity'], 'onHand': t['have'] - t['quantity']} for t, old in zip(pair, before)]
    one_done = [done[0], before[1]]
    check('the open rows agree with the starting lots and have no recorded use',
          all(tick(t).count() == 1 and old['actual'] is None and old['recorded'] == []
              and old['lot'] == old['onHand'] == t['have'] for t, old in zip(pair, before)), before)
    depth = undo_depth()
    first_time = page.evaluate('performance.now()')
    press(tick(a))
    at_first_press = read()
    check('the first press records its date and one seed deduction immediately', at_first_press == one_done and undo_depth() == depth + 1, at_first_press)
    check('the recorded row still folds and its tick reads checked', tick(a, 'folding').get_attribute('aria-checked', timeout=1500) == 'true')
    page.clock.run_for(80)
    press(tick(a, 'folding'))
    after_repeat = read()
    check('repeating the same press keeps its record and its fold', after_repeat == one_done and undo_depth() == depth + 1 and row(a, 'folding').count() == 1, after_repeat)
    page.clock.run_for(220)
    press(tick(b))
    after_second = read()
    check('the distinct press at 300 ms makes its own actual date, deduction and Undo',
          page.evaluate('performance.now()') - first_time == 300 and after_second == done and undo_depth() == depth + 2, after_second)
    check('both checked rows stay in place until the presses pause', row(a, 'folding').count() == 1 and row(b, 'folding').count() == 1)
    if timer_count(480) >= 2:
        ends_before = timer_count(300)
        replay_timer(480, 0)
        check('a superseded start cannot schedule another collapse or disturb the new row', timer_count(300) == ends_before and row(b, 'folding').count() == 1)
    else:
        check('two folds provided timers to verify a superseded start', False)

    page.clock.run_for(480)
    old_end = timer_count(300) - 1
    press(page.locator('[data-hook="toast-action"]').filter(has_text='Undo'))
    after_undo = read()
    check('Undo during the collapse restores the second row and lot while keeping the first',
          after_undo == one_done and row(b, 'open').count() == 1 and undo_depth() == depth + 1, after_undo)
    if row(b, 'open').count() != 1:
        return
    press(tick(b))
    if old_end >= 0:
        replay_timer(300, old_end)
    check('a superseded collapse cannot redraw the new fold', old_end >= 0 and row(b, 'folding').count() == 1 and read() == done)
    undo()
    undo()
    check('the earlier completion is still separately undoable, including its stock', read() == before and undo_depth() == depth)

    # Include the second work item in the first press's real recording call. This leaves its old open row
    # attached during the first fold while the plan already holds both actuals and their counted seed use.
    page.evaluate("""task => {
      const record = LRFApp.recordWork;
      LRFApp.recordWork = (items, input) => {
        LRFApp.recordWork = record;
        return record([...items, {id:task.id, kind:task.kind}], input);
      };
    }""", b)
    press(tick(a))
    stale = tick(b)
    stale_on_screen = stale.count() == 1 and row(a, 'folding').count() == 1
    check('the updated plan has both records while the old open row is still on screen',
          stale_on_screen and read() == done and undo_depth() == depth + 1, read())
    delivered = stale.evaluate("""button => {
      const host = document.getElementById('swWrap');
      let reached = false;
      const observe = event => { reached = event.target === button; };
      host.addEventListener('click', observe, {once:true});
      button.click();
      host.removeEventListener('click', observe);
      return reached;
    }""", timeout=1500) if stale_on_screen else False
    check('a stale open row press reaches Tasks and leaves both records, stock and Undo intact',
          delivered and read() == done and undo_depth() == depth + 1, read())
    for _ in range(undo_depth() - depth):
        undo()

    press(tick(a))
    other = page.locator(f'[data-hook="tasks-day"]:not([data-day="{today}"])').first
    other_day = other.get_attribute('data-day')
    press(other)
    check('changing the Tasks date settles the fold on the press', page.evaluate('LRFSowView.where().day') == other_day and row(a, 'folding').count() == 0)
    press(page.locator(f'[data-hook="tasks-day"][data-day="{today}"]'))
    press(tick(b))
    if width <= 700:
        # The phone stays in phone mode: away to Water, and back by the bar at the foot.
        page.evaluate("() => { LRFSowView.openWater(); }")
        went_away = page.evaluate("LRFApp.state.view === 'water' && document.body.classList.contains('phone')")
        press(page.locator('#phoneBar [data-place="today"]'))
    else:
        press(page.locator('[data-word-btn="map"]'))
        went_away = page.evaluate("LRFApp.state.view === 'map'")
        press(page.locator('[data-word-btn="today"]'))
    returned = read()
    check('leaving Tasks and returning draws the current records without the old fold',
          went_away and page.evaluate('LRFSowView.where().day') == today and row(b, 'folding').count() == 0 and returned == done,
          {'left Tasks': went_away, 'day': page.evaluate('LRFSowView.where().day'), 'records': returned, 'undo': undo_depth()})
    undo_depth_before = undo_depth()
    undo()
    undo()
    after_navigation_undo = read()
    check('the two records made across navigation can both be undone', undo_depth() == undo_depth_before - 2 and after_navigation_undo == before,
          {'records': after_navigation_undo, 'undo before': undo_depth_before, 'undo after': undo_depth()})

    page.evaluate("() => { LRFSowView.showWeek(LRFApp.today()); LRFSowView.setScope('nursery'); }")   # coming back opens on the day
    # a phone's week has neither Mark all done nor the group of late jobs: those are in Today
    phone = width < 700
    mark_all = None if phone else next((button for button in page.locator('[data-hook="tasks-mark-all"]').all()
                     if all(t['key'] in json.loads(button.get_attribute('data-keys')) for t in pair)), None)
    if not phone:
        check('a Today group includes the two sowings and has Mark all done', mark_all is not None)
    if mark_all:
        press(tick(a))
        press(mark_all)
        after_group = read()
        check('Mark all done during the fold records the remaining group in one step',
              all(seen['actual'] == today and seen['recorded'] == expected['recorded'] for seen, expected in zip(after_group, done))
              and undo_depth() == depth + 2 and row(a, 'folding').count() == 0, after_group)
        undo()
        check('taking back the group leaves the already recorded row and its seed deduction', read() == one_done, read())
        undo()

    late = page.evaluate("""() => {
      const now = LRFApp.today();
      const t = LRFSowView.tasks().filter(t => t.half === 'nursery' && t.state === 'open' && !t.before &&
        t.due < now && t.due.slice(0, 7) === now.slice(0, 7)).at(-1);
      return t ? {key:t.key, due:t.due, items:t.items()} : null;
    }""")
    check('the fixture has a late Nursery task with an actual date to choose', late is not None)
    if late and not phone:
        press(page.locator('[data-hook="tasks-late"][data-half="nursery"]'))
        press(tick(a))
        press(tick(late))
        check('a late task opens its date prompt during a fold without recording prematurely',
              page.evaluate('LRFSowView.where().pop') == 'done' and undo_depth() == depth + 1)
        press(page.locator(f'#tkPop [data-pick="{late["due"]}"]'))
        actual_dates = page.evaluate('items => items.map(i => LRFApp.state.engine.planting(i.id).done?.[i.kind])', late['items'])
        check('choosing the actual day records the late work on that day and keeps the first record',
              actual_dates == [late['due']] * len(late['items']) and read()[0] == done[0] and undo_depth() == depth + 2, actual_dates)
        undo()
        undo()

    page.emulate_media(reduced_motion='reduce')
    press(tick(a))
    page.clock.run_for(300)
    press(tick(b))
    check('reduced motion records exactly the same work and seed without a fold', read() == done and row(a, 'folding').count() == row(b, 'folding').count() == 0)
    undo()
    undo()
    page.emulate_media(reduced_motion='no-preference')

    # A tap must land on the row the grower saw when choosing the next spot. Clicking a locator would follow a moved row.
    press_at = page.touchscreen.tap if width <= 700 else page.mouse.click
    if width <= 700:
        tall_viewport = page.viewport_size
        page.set_viewport_size({'width': width, 'height': 844})
        for motion in ('no-preference', 'reduce'):
            page.emulate_media(reduced_motion=motion)
            page.clock.run_for(15000)
            # Tap the first checkbox while it is in view, then put the second checkbox in the vertical band occupied by the seed confirmation.
            tick(a).scroll_into_view_if_needed()
            press_at(*center(tick(a)))
            tick(b).evaluate("""el => {
              const pane = document.getElementById('swWrap').parentElement;
              const r = el.getBoundingClientRect();
              pane.scrollTop += r.top + r.height / 2 - (innerHeight - 174);
            }""")
            next_tick = tick(b)
            second_point = center(next_tick)
            next_box = next_tick.bounding_box()
            page.clock.run_for(300)
            confirmation = page.locator('#toast.show').evaluate_all("""([toast]) =>
              toast && toast.getBoundingClientRect().toJSON()""")
            second_target = page.evaluate("""([x, y]) => {
              const hit = document.elementFromPoint(x, y);
              return hit?.closest('[data-hook="tasks-tick"]')?.closest('[data-hook="tasks-row"]')?.dataset.line
                ?? (hit?.closest('#toast') ? '#toast' : hit?.tagName);
            }""", second_point)
            press_at(*second_point)
            recorded = read()
            recorded_depth = undo_depth()
            toast_undo = page.locator('#toast.show').get_by_role('button', name='Undo', exact=True)
            if toast_undo.count() == 1:
                press_at(*center(toast_undo))
            after_toast_undo = read()
            check(f'a short phone keeps the next checkbox and the confirmation’s Undo reachable ({motion})',
                  bool(confirmation) and confirmation['top'] <= second_point[1] <= confirmation['bottom']
                  and next_box and (confirmation['left'] >= next_box['x'] + next_box['width'] or confirmation['right'] <= next_box['x']) and second_target == b['key']
                  and recorded == done and recorded_depth == depth + 2
                  and after_toast_undo == one_done and undo_depth() == depth + 1,
                  {'next tap': second_point, 'target': second_target, 'confirmation': confirmation,
                   'recorded': recorded, 'after Undo': after_toast_undo})
            while undo_depth() > depth:
                undo()

        page.set_viewport_size({'width': 320, 'height': 568})
        page.emulate_media(reduced_motion='no-preference')
        closing = page.evaluate("""today => {
          const task = LRFSowView.tasks().find(t => t.id === 'harden' && t.half === 'nursery' && t.state === 'open' &&
            t.due === today && t.items().length === 1 &&
            LRFSowView.closesSowings(t.items().map(item => ({...item, date:today}))).n === 1);
          return task && {key:task.key, ...task.items()[0]};
        }""", today)
        for text_size in ('default text', 'double text'):
            page.clock.run_for(15000)
            font = page.add_style_tag(content='#toast { font-size: 26px; }') if text_size == 'double text' else None
            actions_and_undo = False
            layout = None
            if closing:
                harden = tick(closing)
                harden.scroll_into_view_if_needed()
                press_at(*center(harden))
                page.clock.run_for(300)
                layout = page.locator('#toast.show').evaluate_all("""([toast]) => {
                  if (!toast) return null;
                  const box = el => el.getBoundingClientRect().toJSON();
                  const bounds = box(toast), text = box(toast.querySelector('span'));
                  return {bounds, text, actions:[...toast.querySelectorAll('[data-hook="toast-action"]')].map(action => {
                    const r = box(action);
                    const x = r.left + r.width / 2, y = r.top + r.height / 2;
                    return {label:action.textContent, x, y, box:r, hit:action.contains(document.elementFromPoint(x, y)),
                      fits:r.top >= text.bottom && r.left >= bounds.left && r.right <= bounds.right &&
                        r.bottom <= Math.min(bounds.bottom, innerHeight) && r.height >= 44};
                  })};
                }""")
                if layout and [a['label'] for a in layout['actions']] == ['Undo', 'Take seed off stock']:
                    undo_action = layout['actions'][0]
                    was_recorded = undo_depth() == depth + 1 and row(closing, 'folding').count() == 1
                    if undo_action['hit']:
                        press_at(undo_action['x'], undo_action['y'])
                    actions_and_undo = (was_recorded and undo_depth() == depth and tick(closing).count() == 1
                                        and layout['text']['top'] >= 0
                                        and all(a['hit'] and a['fits'] for a in layout['actions']))
            check(f'a two-action confirmation keeps both buttons below the message and inside the panel ({text_size})',
                  actions_and_undo, {'task': closing, 'layout': layout})
            while undo_depth() > depth:
                undo()
            if font:
                font.evaluate('el => el.remove()')
        page.set_viewport_size(tall_viewport)
        page.emulate_media(reduced_motion='no-preference')
        page.clock.run_for(15000)

    for motion in ('no-preference', 'reduce'):
        page.emulate_media(reduced_motion=motion)
        burst = page.evaluate(FIND_BURST)
        before_burst = page.evaluate(READ_BURST, burst)
        hit = []
        settled = False
        kept_still = False
        if len(burst) == 4:
            page.evaluate("""() => {
              const hits = [], host = document.getElementById('swWrap');
              const look = e => {
                const button = e.target.closest('[data-hook="tasks-tick"]');
                if (e.isTrusted && button) hits.push(button.closest('[data-hook="tasks-row"]').dataset.line);
              };
              host.addEventListener('click', look);
              window.readBurstHits = () => { host.removeEventListener('click', look); return hits; };
            }""")
            starts = timer_count(300)
            for elapsed, subject in zip((0, 300, 300, 300), [burst[0], *burst[:3]]):
                if elapsed:
                    page.clock.run_for(elapsed)
                press_at(*subject['point'])
            kept_still = timer_count(300) == starts
            hit = page.evaluate('window.readBurstHits()')
            page.clock.run_for(900)
            # a phone keeps the week's done jobs in one closed line
            settled = all(row(t, 'open').count() == row(t, 'folding').count() == 0 if phone else row(t, 'done').count() == 1 for t in burst[:3])
        after_burst = page.evaluate(READ_BURST, burst)
        check(f'three presses at the original positions record the intended rows and leave the neighbor’s stock alone ({motion})',
              len(burst) == 4 and hit == [t['key'] for t in [burst[0], *burst[:3]]] and undo_depth() == depth + 3 and settled and kept_still
              and all(t['actual'] is None for t in before_burst) and all(t['actual'] == today for t in after_burst[:3])
              and before_burst[3] == after_burst[3] and before_burst[3]['onHand'] >= burst[3]['need'],
              {'subjects': burst, 'hit': hit, 'before': before_burst, 'after': after_burst, 'settled': settled, 'kept still': kept_still})
        while undo_depth() > depth:
            undo()
    page.emulate_media(reduced_motion='no-preference')

    # Resume ticking with the first row already partway through a real CSS transition.
    burst = page.evaluate(FIND_BURST)
    resumed = False
    detail = {'subjects': burst}
    if len(burst) == 4:
        first, second, third, _ = burst
        before_resume = page.evaluate(READ_BURST, burst)
        full_height = row(first, 'open').evaluate('el => el.getBoundingClientRect().height')
        press_at(*first['point'])
        old_end = timer_count(300)
        page.clock.run_for(480)
        folding_row = row(first, 'folding')
        partial = folding_row.evaluate("""el => {
          void el.offsetHeight;
          const moving = el.getAnimations().filter(a => ['height', 'opacity'].includes(a.transitionProperty));
          for (const a of moving) { a.pause(); a.currentTime = a.effect.getComputedTiming().duration / 2; }
          return {height:el.getBoundingClientRect().height, opacity:Number(getComputedStyle(el).opacity), moving:moving.length};
        }""", timeout=1500) if folding_row.count() == 1 else None

        if partial and partial['moving'] == 2 and 0 < partial['height'] < full_height and timer_count(300) > old_end:
            second_point, third_point = center(tick(second)), center(tick(third))
            press_at(*second_point)
            # Any old transitions that were left running can finish. The old JS timer must be harmless too.
            held = folding_row.evaluate("""el => {
              for (const a of el.getAnimations()) if (['height', 'opacity'].includes(a.transitionProperty)) a.finish();
              return {height:el.getBoundingClientRect().height, opacity:Number(getComputedStyle(el).opacity)};
            }""", timeout=1500) if folding_row.count() == 1 else None
            replay_timer(300, old_end)
            page.clock.run_for(300)
            at_third = center(tick(third)) if tick(third).count() == 1 else None
            both_held = folding_row.count() == row(second, 'folding').count() == 1
            press_at(*third_point)
            after_resume = page.evaluate(READ_BURST, burst)
            resumed = (bool(held) and abs(held['height'] - partial['height']) < 0.5
                       and abs(held['opacity'] - partial['opacity']) < 0.01 and both_held
                       and at_third is not None and all(abs(a - b) < 0.5 for a, b in zip(at_third, third_point))
                       and [t['actual'] for t in after_resume[:3]] == [today] * 3
                       and after_resume[3] == before_resume[3] and undo_depth() == depth + 3)
            detail.update(held=held, still=both_held, third_before=third_point, third_after=at_third, records=after_resume)
        detail.update(partial=partial, full_height=full_height)
    check('a press during the collapse holds its current position and ignores the old timer through the next press', resumed, detail)
    while undo_depth() > depth:
        undo()

    # Reload with two new presses, while the second is still folding, through the browser's ordinary save path.
    press(tick(a))
    page.clock.run_for(300)
    press(tick(b))
    folding = row(b, 'folding').count() == 1
    page.screenshot(path=str(shots / f'rapid-tasks-{width}.png'), animations='disabled')
    page.reload(wait_until='commit')
    page.clock.resume()
    page.wait_for_function(ready)
    page.wait_for_function('LRFApp.inventoryNow().lots.length > 0')
    check('reload during the second fold keeps both actual dates and exactly one deduction for each', folding and read() == done, read())

    # Replace the plan in place while another fold is held. The replacement has no plantings.
    page.evaluate("() => { LRFApp.setView('sow'); LRFSowView.showWeek(LRFApp.today()); LRFSowView.setScope('nursery'); }")
    next_tick = page.locator(f'[data-hook="tasks-row"][data-state="open"][data-due="{today}"] [data-hook="tasks-tick"]').first
    at = page.evaluate('Date.now()')
    page.clock.pause_at(datetime.fromtimestamp((at + 1000) / 1000, timezone.utc))
    page.evaluate(WATCH_FOLDS)
    press(next_tick)
    earlier_fold = page.locator('[data-hook="tasks-row"][data-state="folding"]').count()
    replaced = page.evaluate("""async () => {
      const plan = {...LRFApp.state.plan, plantings:[]};
      return LRFApp.importBackup(new File([JSON.stringify(plan)], 'replacement-fixture.json'), {asked:true, quiet:true, exact:true});
    }""")
    rows_before_old_timer = page.locator('[data-hook="tasks-row"]').count()
    if timer_count(480):
        replay_timer(480, 0)
    page.clock.run_for(900)
    rows_after_old_timer = page.locator('[data-hook="tasks-row"]').count()
    check('a replacement plan shows its own rows immediately and survives the old timer',
          bool(replaced) and earlier_fold == 1 and rows_before_old_timer == rows_after_old_timer == 0
          and timer_count(480) == 1 and not timer_count(300) and undo_depth() == 0,
          {'replaced': replaced, 'fold before replacement': earlier_fold, 'rows before timer': rows_before_old_timer,
           'rows after timer': rows_after_old_timer, 'starts': timer_count(480), 'ends': timer_count(300), 'undo': undo_depth()})


def main():
    target, shots = map(Path, sys.argv[1:3])
    backup = sys.argv[3] if len(sys.argv) > 3 else None
    width = int(os.environ.get('WIDTH', '1280'))
    shots.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(target)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f'http://127.0.0.1:{server.server_address[1]}'
    results, errors = [], []

    def check(name, ok, detail=None):
        results.append((name, bool(ok), detail))

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', args=['--no-sandbox'])
        context = browser.new_context(viewport={'width': width, 'height': 1000}, timezone_id='America/New_York',
                                      has_touch=width <= 700, is_mobile=width <= 700, service_workers='block')
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(address + '/') else route.abort())
        context.add_init_script(LATE_STAY)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            run(page, address + '/index.html', backup, shots, width, check)
        except Exception as error:
            check('the Tasks check ran to its end', False, str(error)[:500])
        finally:
            browser.close()
    check('no uncaught error from the page', not errors, errors[:3])
    failed = [(name, detail) for name, ok, detail in results if not ok]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [name for name, _ in failed],
                      'details': [{'name': name, 'detail': detail} for name, detail in failed]}, ensure_ascii=False))
    return bool(failed)


if __name__ == '__main__':
    sys.exit(main())
