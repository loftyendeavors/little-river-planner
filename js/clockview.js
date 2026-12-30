/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Water: each Hunter clock's control page (#874).
 * Follows the drawings (docs/design/water-and-steering/ClockPage.dc.html, PhoneClockPage.dc.html, STYLE.md)
 * in Hunter's touchscreen order: Home -> Zones (tile + button on every zone) -> A zone (Run now, run time, Stop) -> Status.
 * No 24-hour dial. On laptop the zone or suspend panel sits in the right column; on phone it opens in a native <dialog> sheet.
 */
(function (root) {
  'use strict';

  const UI = root.LRFUI;
  const WC = root.LRFWaterCharts;
  const { h, num } = UI;

  let phoneDialog = null;

  function progressBar(leftMins, totalMins, tall) {
    const total = Math.max(1, Number(totalMins) || Number(leftMins) || 1);
    const pct = Math.max(4, Math.min(100, Math.round((Number(leftMins) / total) * 100)));
    return h('div.ck-prog' + (tall ? '.ck-prog--tall' : ''), {
      role: 'progressbar',
      'aria-valuemin': '0',
      'aria-valuemax': String(total),
      'aria-valuenow': String(Math.round(Number(leftMins) || 0)),
      'aria-label': WC.formatMins(leftMins) + ' remaining of ' + WC.formatMins(total)
    }, h('span.ck-prog-fill', { style: { width: pct + '%' } }));
  }

  /** Run time scale SVG (solid track + solid blue bar, ticks >= 10.5 px laptop / 11 px phone, zero dashes). */
  function runScaleSvg(valMins, maxMins, phone, sv) {
    const width = phone ? 326 : 344;
    const height = 40;
    const x0 = 6;
    const x1 = width - 8;
    const trackW = x1 - x0;
    const kx = trackW / maxMins;
    const fs = phone ? 11 : 10.5;
    const svg = sv('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      width: width,
      height: height,
      role: 'img',
      'aria-label': 'Run time ' + WC.formatMins(valMins) + ' out of ' + WC.formatMins(maxMins),
      class: 'wc-svg ck-scale-svg'
    });
    sv('rect', { x: x0, y: 6, width: trackW.toFixed(1), height: 12, rx: 6, fill: WC.COLORS.rowPale }, svg);
    sv('rect', { x: x0, y: 6, width: Math.max(12, valMins * kx).toFixed(1), height: 12, rx: 6, fill: WC.COLORS.run }, svg);
    const step = maxMins >= 180 ? 60 : maxMins >= 90 ? 30 : maxMins >= 45 ? 15 : 10;
    const ticks = [];
    for (let t = 0; t < maxMins; t += step) {
      if (maxMins - t >= step * 0.55) {
        ticks.push(t);
      }
    }
    ticks.push(maxMins);
    for (const t of ticks) {
      const x = x0 + t * kx;
      const anchor = t === 0 ? 'start' : (t === maxMins ? 'end' : 'middle');
      const label = sv('text', {
        x: x.toFixed(1),
        y: '34',
        fill: WC.COLORS.mute,
        'text-anchor': anchor,
        'font-weight': '600',
        'font-size': String(fs),
        'font-family': 'Instrument Sans, system-ui, -apple-system, sans-serif'
      }, svg);
      label.textContent = (t === 0 || t === maxMins) ? t + ' min' : String(t);
    }
    return svg;
  }

  function closeSheet() {
    if (phoneDialog) {
      if (phoneDialog.open) {
        phoneDialog.close();
      }
      phoneDialog.remove();
      phoneDialog = null;
    }
  }

  function openZonePanel(item, S) {
    S.state.selectedZoneKey = String(item.station.id);
    S.state.panelMode = 'zone';
    S.state.suspendTarget = null;
    S.state.cmdError = '';
    S.state.testNotice = '';
    S.draw();
  }

  function openSuspendPanel(item, S) {
    S.state.panelMode = 'suspend';
    S.state.suspendTarget = item ? { id: item.station.id, relay: item.station.relay, name: item.station.name } : null;
    S.state.cmdError = '';
    S.state.testNotice = '';
    S.draw();
  }

  function closeSidePanel(S) {
    S.state.panelMode = 'none';
    S.state.selectedZoneKey = '';
    S.state.suspendTarget = null;
    S.state.cmdError = '';
    S.state.testNotice = '';
    closeSheet();
    S.draw();
  }

  function syncPhoneSheet(panelEl, label, S) {
    if (!panelEl) {
      closeSheet();
      return;
    }
    if (!phoneDialog || !phoneDialog.isConnected) {
      closeSheet();
      const dlg = h('dialog.ck-phone-sheet', {
        'aria-label': label,
        oncancel: e => {
          e.preventDefault();
          closeSidePanel(S);
        },
        onclick: e => {
          if (e.target === dlg) {
            closeSidePanel(S);
          }
        }
      });
      phoneDialog = dlg;
      document.body.append(dlg);
      dlg.showModal();
    } else {
      phoneDialog.setAttribute('aria-label', label);
    }
    phoneDialog.replaceChildren(h('div.ck-sheet-inner', h('div.ck-sheet-grab', { 'aria-hidden': 'true' }), panelEl));
  }

  function renderClockHome(clock, phone, S) {
    const refMs = S.nowMs();
    let word = 'Idle';
    let tone = 'ink';
    let sub = 'No runs scheduled';
    let prog = null;
    const keys = [];

    if (clock.clockPending || clock.sendingItem) {
      const pending = clock.clockPending || clock.sendingItem.pending;
      const isUnconfirmed = Boolean(pending && pending.unconfirmed);
      const runningNow = clock.items.find(it => it.station && it.station.running) || null;
      word = isUnconfirmed ? 'Sent, not read back' : 'Sending';
      tone = 'soft';
      sub = isUnconfirmed
        ? pending.label + ' · sent, not read back by Hydrawise status'
        : pending.label + ' · waiting for ' + clock.name + ' to read it back';
      if (runningNow) {
        const stopBtn = WC.actionKey({
          label: 'Stop',
          kind: 'primary',
          ariaLabel: 'Stop watering on ' + clock.name,
          onClick: () => {
            const runningCount = clock.items.filter(it => it.station && it.station.running).length;
            if (runningCount > 1) {
              S.sendCommand(clock, 'stopall', null, null, 'Stop all zones');
            } else {
              S.sendCommand(clock, 'stop', runningNow, null, 'Stop ' + runningNow.station.name);
            }
          }
        });
        stopBtn.dataset.hook = 'ck-home-stop';
        keys.push(stopBtn);
      }
      if (isUnconfirmed && pending.action === 'suspendall') {
        const resumeBtn = WC.actionKey({
          label: 'Resume',
          kind: 'primary',
          ariaLabel: 'Resume ' + clock.name,
          onClick: () => S.sendCommand(clock, 'resumeall', null, null, 'Resume ' + clock.name)
        });
        resumeBtn.dataset.hook = 'ck-home-resume';
        keys.push(resumeBtn);
      }
      const cancelBtn = WC.actionKey({
        label: 'Cancel',
        kind: 'secondary',
        ariaLabel: 'Cancel ' + pending.label,
        onClick: () => S.cancelPending(clock, clock.clockPending ? null : clock.sendingItem)
      });
      cancelBtn.dataset.hook = 'ck-home-cancel';
      keys.push(cancelBtn);
    } else if (clock.runningItem) {
      const r = clock.runningItem;
      word = 'Running';
      tone = 'blue';
      const bits = [r.station.name, WC.formatMins(r.leftMins) + ' left'];
      if (r.plannedMins) {
        bits[1] += ' of ' + WC.formatMins(r.plannedMins);
      }
      if (r.openRun && r.openRun.by === 'planner') {
        bits[1] += ', by you';
      }
      if (r.flowGpm != null) {
        bits.push(num(r.flowGpm, 1) + ' gal a min now');
      } else {
        bits.push('ends ' + S.formatClockTime(refMs + (r.station.left || r.leftMins * 60) * 1000));
      }
      sub = bits.join(' · ');
      prog = progressBar(r.leftMins, r.plannedMins || r.leftMins, true);
      const stopBtn = WC.actionKey({
        label: 'Stop',
        kind: 'primary',
        ariaLabel: 'Stop watering on ' + clock.name,
        onClick: () => {
          const runningCount = clock.items.filter(it => it.kind === 'run').length;
          if (runningCount > 1) {
            S.sendCommand(clock, 'stopall', null, null, 'Stop all zones');
          } else {
            S.sendCommand(clock, 'stop', r, null, 'Stop ' + r.station.name);
          }
        }
      });
      stopBtn.dataset.hook = 'ck-home-stop';
      const suspBtn = WC.actionKey({
        label: 'Suspend',
        kind: 'secondary',
        ariaLabel: 'Suspend ' + clock.name,
        onClick: () => openSuspendPanel(null, S)
      });
      suspBtn.dataset.hook = 'ck-home-suspend';
      keys.push(stopBtn, suspBtn);
    } else if (clock.allSuspended) {
      word = 'Suspended';
      tone = 'amber';
      sub = clock.clockSuspend
        ? 'Until ' + S.formatFullDateTime(clock.clockSuspend.untilSec * 1000)
        : 'All zones suspended';
      const resumeBtn = WC.actionKey({
        label: 'Resume',
        kind: 'primary',
        ariaLabel: 'Resume ' + clock.name,
        onClick: () => S.sendCommand(clock, 'resumeall', null, null, 'Resume ' + clock.name)
      });
      resumeBtn.dataset.hook = 'ck-home-resume';
      keys.push(resumeBtn);
    } else if (clock.faultItem) {
      word = 'Zone off';
      tone = 'fault';
      const whenPart = clock.faultItem.highCurrentAtMs ? ' at ' + S.formatClockTime(clock.faultItem.highCurrentAtMs) : '';
      sub = clock.faultItem.station.name + ' stopped by the clock' + whenPart + ': high current';
      const suspBtn = WC.actionKey({
        label: 'Suspend',
        kind: 'secondary',
        ariaLabel: 'Suspend ' + clock.name,
        onClick: () => openSuspendPanel(null, S)
      });
      suspBtn.dataset.hook = 'ck-home-suspend';
      keys.push(suspBtn);
    } else if (clock.offline) {
      word = 'Offline';
      tone = 'soft';
      sub = (clock.offlineSinceMs ? 'Not heard since ' + S.formatClockTime(clock.offlineSinceMs) : 'Not heard')
        + ' · runs what it last held on its own';
      const suspBtn = WC.actionKey({
        label: 'Suspend',
        kind: 'secondary',
        ariaLabel: 'Suspend ' + clock.name,
        onClick: () => openSuspendPanel(null, S)
      });
      suspBtn.dataset.hook = 'ck-home-suspend';
      keys.push(suspBtn);
    } else if (!clock.live) {
      word = 'Not connected';
      tone = 'soft';
      sub = 'Sign in to Cloud sync with a Hydrawise connection to control this clock.';
    } else {
      const scheduled = clock.items.filter(it => it.station && it.station.next);
      if (scheduled.length) {
        const earliest = scheduled.reduce((a, b) => (a.station.next < b.station.next ? a : b));
        const totalMins = scheduled.reduce((sum, it) => sum + Math.round((it.station.run || 0) / 60), 0);
        sub = 'Next: ' + S.formatFullDateTime(earliest.station.next * 1000) + ' · ' + S.countWord(scheduled.length, 'zone')
          + (totalMins > 0 ? ', ' + S.formatDurationHM(totalMins) : '');
      }
      const suspBtn = WC.actionKey({
        label: 'Suspend',
        kind: 'secondary',
        ariaLabel: 'Suspend ' + clock.name,
        onClick: () => openSuspendPanel(null, S)
      });
      suspBtn.dataset.hook = 'ck-home-suspend';
      keys.push(suspBtn);
    }

    const readStamp = clock.offline && clock.offlineSinceMs
      ? 'Last heard ' + S.formatClockTime(clock.offlineSinceMs)
      : (clock.atMs ? 'Read ' + S.formatClockTime(clock.atMs) : 'Not read yet');

    const headRow = h('div.ck-home-top',
      h('div.ck-home-id', h('h3.ck-home-name', { 'data-own': true }, clock.name), h('span.ck-muted', 'Hunter HPC · ' + S.countWord(clock.items.length, 'zone'))),
      h('div.ck-home-meta',
        h('span.ck-muted', readStamp),
        clock.live ? h('button.ck-link-btn.ck-link-subtle', { type: 'button', dataset: { hook: 'ck-refresh' }, onclick: () => S.load(true) }, 'Read again') : null));

    const bodyCol = h('div.ck-home-state',
      h('div.ck-home-word.ck-tone--' + tone, { dataset: { hook: 'ck-home-word' } }, word),
      h('p.ck-home-sub', sub),
      prog ? h('div.ck-home-prog', prog) : null);

    return h('section.wc-card.ck-home-card', { dataset: { hook: 'ck-home' } },
      headRow,
      h('div.ck-home-grid', bodyCol, keys.length ? h('div.ck-home-actions' + (phone ? '.is-phone' : ''), keys) : null),
      leftOutNote(clock));
  }

  function tileActionSpec(clock, item, S) {
    const name = item.station.name || ('Station ' + item.station.relay);
    if (item.kind === 'run') {
      return { label: 'Stop', kind: 'primary', hook: 'ck-tile-stop', aria: 'Stop zone ' + item.station.relay + ' ' + name, act: () => S.sendCommand(clock, 'stop', item, null, 'Stop ' + name) };
    }
    if (item.kind === 'sent') {
      return { label: 'Cancel', kind: 'secondary', hook: 'ck-tile-cancel', aria: 'Cancel command for zone ' + item.station.relay + ' ' + name, act: () => S.cancelPending(clock, item) };
    }
    if (item.kind === 'susp') {
      return { label: 'Resume', kind: 'secondary', hook: 'ck-tile-resume', aria: 'Resume zone ' + item.station.relay + ' ' + name, act: () => S.sendCommand(clock, 'resume', item, null, 'Resume ' + name) };
    }
    if (item.kind === 'fault') {
      return {
        label: 'Run 1 min to test',
        kind: 'secondary',
        hook: 'ck-tile-test',
        aria: 'Run 1 min to test zone ' + item.station.relay + ' ' + name,
        act: () => {
          S.setRunMinutes(clock, item, 1);
          openZonePanel(item, S);
        }
      };
    }
    return { label: 'Run', kind: 'secondary', hook: 'ck-tile-run', aria: 'Run zone ' + item.station.relay + ' ' + name, act: () => openZonePanel(item, S) };
  }

  function tileStatusLine(item, S) {
    const refMs = S.nowMs();
    if (item.kind === 'run') {
      const base = WC.formatMins(item.leftMins) + ' left';
      if (item.flowGpm != null) {
        return base + ' · ' + num(item.flowGpm, 1) + ' gal a min';
      }
      return item.plannedMins ? base + ' of ' + WC.formatMins(item.plannedMins) : base;
    }
    if (item.kind === 'sent') {
      if (item.pending && item.pending.unconfirmed) {
        return 'Sent, not read back';
      }
      const act = item.pending && item.pending.action;
      if (act === 'stop') {
        return 'Stopping · waiting for the clock';
      }
      if (act === 'suspend') {
        return 'Suspending · waiting for the clock';
      }
      if (act === 'resume') {
        return 'Resuming · waiting for the clock';
      }
      return 'Starting · waiting for the clock';
    }
    if (item.kind === 'fault') {
      return 'Off · high current' + (item.highCurrentAtMs ? ' ' + S.formatClockTime(item.highCurrentAtMs) : '');
    }
    if (item.kind === 'susp') {
      return item.suspend ? 'Until ' + S.formatWeekday(item.suspend.untilSec * 1000) : 'Suspended';
    }
    if (item.kind === 'wait') {
      return item.waiting.length ? 'Not heard · ' + (item.waiting[0].shortLabel || 'waiting') : 'Not heard';
    }
    if (item.station.next) {
      const dur = item.station.run ? ' · ' + WC.formatMins(Math.max(1, Math.round(item.station.run / 60))) : '';
      return S.formatShortSlot(item.station.next * 1000, refMs) + dur;
    }
    return 'No run scheduled';
  }

  function renderZonesGrid(clock, S) {
    const selectedId = S.state.panelMode === 'zone' ? S.state.selectedZoneKey : '';
    const tiles = clock.items.map(it => {
      const isSelected = selectedId === String(it.station.id);
      const spec = tileActionSpec(clock, it, S);
      const actBtn = WC.actionKey({
        label: spec.label,
        kind: spec.kind,
        fullWidth: true,
        disabled: !clock.live,
        ariaLabel: spec.aria,
        onClick: spec.act
      });
      actBtn.dataset.hook = spec.hook;

      const selectHead = h('button.ck-tile-head', {
        type: 'button',
        'aria-pressed': String(isSelected),
        dataset: { hook: 'ck-zone-select', station: String(it.station.relay) },
        onclick: () => openZonePanel(it, S)
      },
        h('span.ck-tile-title',
          h('span.ck-tile-num', String(it.station.relay)),
          h('strong.ck-tile-name', it.station.name || ('Station ' + it.station.relay))),
        h('span.ck-tile-line', tileStatusLine(it, S)),
        it.kind === 'run' ? h('div.ck-tile-prog', progressBar(it.leftMins, it.plannedMins || it.leftMins, false)) : null);

      return h('article.ck-tile.ck-tile--' + it.kind + (isSelected ? '.is-selected' : ''), {
        dataset: { hook: 'ck-zone-tile', station: String(it.station.relay), kind: it.kind }
      }, selectHead, h('div.ck-tile-act', actBtn));
    });

    const freeSlotNote = clock.totalSlots
      ? h('span.ck-muted', '· Stations ' + (clock.read + 1) + ' to ' + clock.totalSlots + ' free')
      : null;

    return h('section.wc-card.ck-zones-card', { dataset: { hook: 'ck-zones' } },
      h('div.ck-card-head', h('h3.ck-card-title', 'Zones'), h('span.ck-muted', '· Run, or press a zone for its run time')),
      tiles.length ? h('div.ck-zones-grid', tiles) : h('p.ck-muted', 'No zones read from this clock.'),
      h('div.ck-legend',
        h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--sched', { 'aria-hidden': 'true' }), 'Scheduled'),
        h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--ran', { 'aria-hidden': 'true' }), 'Running'),
        h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--susp', { 'aria-hidden': 'true' }), 'Suspended'),
        h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--idle', { 'aria-hidden': 'true' }), 'Not running'),
        freeSlotNote));
  }

  function renderZonePanelContent(clock, item, phone, S) {
    const refMs = S.nowMs();
    const name = item.station.name || ('Station ' + item.station.relay);
    const subtitle = item.zone ? (item.gardenLabel + ' · ' + item.zone.name) : 'Not linked to a planner zone';
    const header = h('div.ck-panel-head',
      h('div',
        h('div.ck-kicker', 'Zone ' + item.station.relay + ' · ' + clock.name),
        h('h3.ck-panel-title', name),
        h('div.ck-muted', subtitle)),
      h('button.ck-close-btn', { type: 'button', 'aria-label': 'Close zone panel', dataset: { hook: 'ck-panel-close' }, onclick: () => closeSidePanel(S) }, 'Close'));

    const feedback = [
      S.state.cmdError ? h('p.wf-error', { role: 'alert', dataset: { hook: 'ck-cmd-error' } }, S.state.cmdError) : null,
      S.state.testNotice ? h('p.ck-test-notice', { role: 'status', dataset: { hook: 'ck-test-notice' } }, S.state.testNotice) : null
    ];

    if (item.kind === 'fault') {
      const atPart = item.highCurrentAtMs ? ' at ' + S.formatClockTime(item.highCurrentAtMs) : '';
      const testBtn = WC.actionKey({
        label: 'Run 1 min to test',
        kind: 'primary',
        fullWidth: true,
        disabled: !clock.live,
        onClick: () => S.sendCommand(clock, 'run', item, 1, 'Run ' + name + ' 1 min to test')
      });
      testBtn.dataset.hook = 'ck-run-now';
      const nextText = item.station.next ? S.formatShortSlot(item.station.next * 1000, refMs) : 'None scheduled';
      return h('div.ck-panel-body', { dataset: { hook: 'ck-zone-panel', mode: 'fault' } },
        header,
        h('div.ck-fault-box',
          h('strong.ck-fault-title', 'Off · high current'),
          h('p.ck-fault-copy', 'The clock stopped it' + atPart + '. A short in the valve wire or a failing solenoid, not a leak: no water is lost.')),
        ...feedback,
        h('div.ck-panel-stack', testBtn),
        h('div.ck-facts', S.factRow('Next run', nextText), S.factRow('High current', 'Wire or solenoid check, never a leak')));
    }

    if (item.kind === 'sent' && item.pending) {
      const isUnconfirmed = Boolean(item.pending.unconfirmed);
      const cancelBtn = WC.actionKey({ label: 'Cancel', kind: 'secondary', fullWidth: true, onClick: () => S.cancelPending(clock, item) });
      cancelBtn.dataset.hook = 'ck-sent-cancel';
      const resumeBtn = isUnconfirmed && item.pending.action === 'suspend'
        ? WC.actionKey({ label: 'Resume', kind: 'primary', fullWidth: true, onClick: () => S.sendCommand(clock, 'resume', item, null, 'Resume ' + name) })
        : null;
      if (resumeBtn) {
        resumeBtn.dataset.hook = 'ck-panel-resume';
      }
      const titleSent = isUnconfirmed
        ? 'Sent, not read back'
        : 'Sent ' + S.formatClockTime(item.pending.sentAt) + (item.pending.minutes ? ' · ' + WC.formatMins(item.pending.minutes) : '');
      const copySent = isUnconfirmed
        ? item.pending.label + ' was sent, but Hydrawise status did not read it back yet.'
        : 'Shows as done once ' + clock.name + ' reads it back, usually within a minute.';
      return h('div.ck-panel-body', { dataset: { hook: 'ck-zone-panel', mode: 'sent' } },
        header,
        h('div.ck-sent-box',
          h('strong.ck-sent-title', titleSent),
          h('p.ck-muted', copySent)),
        ...feedback,
        h('div.ck-panel-stack', resumeBtn, cancelBtn));
    }

    if (item.kind === 'run') {
      const stopBtn = WC.actionKey({
        label: 'Stop',
        kind: 'primary',
        fullWidth: true,
        ariaLabel: 'Stop ' + name,
        onClick: () => S.sendCommand(clock, 'stop', item, null, 'Stop ' + name)
      });
      stopBtn.dataset.hook = 'ck-panel-stop';
      const ofText = item.plannedMins ? 'of ' + WC.formatMins(item.plannedMins) + (item.openRun && item.openRun.by === 'planner' ? ', by you' : '') : '';
      const facts = [];
      if (item.flowGpm != null) {
        facts.push(S.factRow('Flow now', num(item.flowGpm, 1) + ' gal a min'));
      }
      if (item.openRun && item.openRun.start) {
        facts.push(S.factRow('Started', S.formatClockTime(item.openRun.start * 1000) + ', read back'));
      }
      if (item.gallonsToday != null) {
        facts.push(S.factRow('Water today', num(item.gallonsToday, 1) + ' gal · measured'));
      } else if (item.todayMins > 0) {
        const inch = S.estimatedInches(item.zone, item.todayMins);
        facts.push(S.factRow('Water today', WC.formatMins(item.todayMins) + (inch != null ? ' · about ' + WC.formatInches(inch) : ' · estimated')));
      }
      if (item.station.next) {
        const dur = item.station.run ? ' · ' + WC.formatMins(Math.max(1, Math.round(item.station.run / 60))) : '';
        facts.push(S.factRow('Next run', S.formatShortSlot(item.station.next * 1000, refMs) + dur));
      }
      if (item.currentLabel) {
        facts.push(S.factRow('Current', item.currentLabel));
      }
      return h('div.ck-panel-body', { dataset: { hook: 'ck-zone-panel', mode: 'running' } },
        header,
        h('div.ck-run-box',
          h('div.ck-run-box-top',
            h('strong.ck-run-box-title', 'Running · ' + WC.formatMins(item.leftMins) + ' left'),
            ofText ? h('span.ck-muted', ofText) : null),
          progressBar(item.leftMins, item.plannedMins || item.leftMins, true)),
        ...feedback,
        h('div.ck-panel-stack', stopBtn),
        facts.length ? h('div.ck-facts', facts) : null,
        h('p.ck-muted.ck-panel-note',
          clock.flowMeter
            ? 'Measured by the ' + (typeof clock.flowMeter === 'string' ? clock.flowMeter : (clock.flowMeter.name || 'flow')) + ' meter.'
            : 'A run by hand is not a steer: the week stays as approved.'));
    }

    const cap = item.maxMinutes || S.MAX_CONTROLLER_MINUTES;
    const mins = S.currentRunMinutes(clock, item);
    const inputId = 'ckRunMinsInput';
    const minsInput = h('input.ck-mins-input', {
      id: inputId,
      type: 'number',
      inputMode: 'numeric',
      min: '1',
      max: String(cap),
      step: '1',
      value: String(mins),
      'aria-label': 'Minutes to run',
      dataset: { hook: 'ck-run-minutes' },
      onchange: () => {
        const v = Number(minsInput.value);
        if (Number.isFinite(v) && v >= 1 && v <= cap) {
          S.setRunMinutes(clock, item, v);
          S.state.cmdError = '';
          S.draw();
        }
      }
    });

    const minusBtn = h('button.ck-step-btn', {
      type: 'button',
      'aria-label': 'One minute less',
      disabled: mins <= 1,
      dataset: { hook: 'ck-step-minus' },
      onclick: () => {
        S.setRunMinutes(clock, item, mins - 1);
        S.state.cmdError = '';
        S.draw();
      }
    }, '−');

    const plusBtn = h('button.ck-step-btn', {
      type: 'button',
      'aria-label': 'One minute more',
      disabled: mins >= cap,
      dataset: { hook: 'ck-step-plus' },
      onclick: () => {
        S.setRunMinutes(clock, item, mins + 1);
        S.state.cmdError = '';
        S.draw();
      }
    }, '+');

    const presets = [5, 10, 15, 30].filter(q => q <= cap).map(q => h('button.ck-preset-btn' + (mins === q ? '.is-selected' : ''), {
      type: 'button',
      'aria-pressed': String(mins === q),
      dataset: { hook: 'ck-preset', minutes: String(q) },
      onclick: () => {
        S.setRunMinutes(clock, item, q);
        S.state.cmdError = '';
        S.draw();
      }
    }, q + ' min'));

    const inch = S.estimatedInches(item.zone, mins);
    const capCaption = (item.maxMinutes != null
      ? 'Hard maximum ' + WC.formatMins(item.maxMinutes) + ' a run'
      : 'Longest run not set · controller limit ' + WC.formatMins(S.MAX_CONTROLLER_MINUTES))
      + (inch != null ? ' · about ' + WC.formatInches(inch) + ', estimated' : '');

    const runNowBtn = WC.actionKey({
      label: 'Run now · ' + WC.formatMins(mins),
      kind: 'primary',
      fullWidth: true,
      disabled: !clock.live,
      onClick: () => {
        const raw = Number(minsInput.value);
        if (!Number.isFinite(raw) || raw < 1) {
          S.state.cmdError = 'Enter the minutes to run, from 1 to ' + cap + '.';
          S.draw();
          return;
        }
        if (raw > cap) {
          S.state.cmdError = item.maxMinutes != null
            ? 'Run time cannot exceed this zone’s hard maximum of ' + WC.formatMins(item.maxMinutes) + '.'
            : 'Enter the minutes to run, from 1 to ' + S.MAX_CONTROLLER_MINUTES + '.';
          S.draw();
          return;
        }
        const chosen = Math.round(raw);
        S.setRunMinutes(clock, item, chosen);
        S.sendCommand(clock, 'run', item, chosen, 'Run ' + name + ' ' + WC.formatMins(chosen));
      }
    });
    runNowBtn.dataset.hook = 'ck-run-now';

    const sideBtn = item.kind === 'susp'
      ? WC.actionKey({ label: 'Resume', kind: 'secondary', disabled: !clock.live, onClick: () => S.sendCommand(clock, 'resume', item, null, 'Resume ' + name) })
      : WC.actionKey({ label: 'Suspend…', kind: 'secondary', disabled: !clock.live, onClick: () => openSuspendPanel(item, S) });
    sideBtn.dataset.hook = item.kind === 'susp' ? 'ck-panel-resume' : 'ck-panel-suspend';

    const facts = [];
    const nextText = item.station.next
      ? S.formatShortSlot(item.station.next * 1000, refMs) + (item.station.run ? ' · ' + WC.formatMins(Math.max(1, Math.round(item.station.run / 60))) : '')
      : 'None scheduled';
    facts.push(S.factRow('Next run', nextText));
    if (item.gallonsToday != null) {
      facts.push(S.factRow('Water today', num(item.gallonsToday, 1) + ' gal · measured'));
    } else if (item.todayMins > 0) {
      const todayIn = S.estimatedInches(item.zone, item.todayMins);
      facts.push(S.factRow('Water today', WC.formatMins(item.todayMins) + (todayIn != null ? ' · about ' + WC.formatInches(todayIn) : ' · estimated')));
    } else {
      facts.push(S.factRow('Water today', 'None today'));
    }
    const schedText = item.kind === 'susp' && item.suspend
      ? 'Suspended until ' + S.formatShortSlot(item.suspend.untilSec * 1000, refMs)
      : (item.station.run ? 'From clock · ' + WC.formatMins(Math.max(1, Math.round(item.station.run / 60))) : 'None scheduled');
    facts.push(S.factRow('Schedule', schedText));
    if (item.currentLabel) {
      facts.push(S.factRow('Current', item.currentLabel));
    }

    return h('div.ck-panel-body', { dataset: { hook: 'ck-zone-panel', mode: 'idle' } },
      header,
      item.kind === 'susp' ? h('div.ck-susp-box',
        h('strong.ck-susp-title', 'Suspended'),
        h('span.ck-muted', item.suspend ? 'Until ' + S.formatFullDateTime(item.suspend.untilSec * 1000) : 'Schedule paused')) : null,
      h('div.ck-runtime-block',
        h('div.ck-runtime-row',
          h('label.ck-runtime-label', { htmlFor: inputId }, 'Run time'),
          h('div.ck-stepper', minusBtn, minsInput, h('span.ck-mins-unit', 'min'), plusBtn)),
        h('div.ck-presets', presets),
        h('div.ck-scale-wrap', runScaleSvg(mins, cap, phone, S.sv)),
        h('div.ck-muted', capCaption)),
      ...feedback,
      h('div.ck-panel-actions', runNowBtn, sideBtn),
      h('div.ck-facts', facts));
  }

  /** Beside the keys that work the whole clock: they reach the stations its list leaves out. */
  const leftOutNote = clock => (clock.leftOut ? h('p.ck-muted', { dataset: { hook: 'ck-left-out' } }, root.LRFHydrawise.alsoReaches(clock.leftOut)) : null);

  function renderSuspendPanelContent(clock, S) {
    const target = S.state.suspendTarget;
    const title = target ? target.name : 'Every zone on ' + clock.name;
    const choices = [['1', '1 day'], ['2', '2 days'], ['7', '1 week'], ['date', 'Pick a date']];
    let daysVal = 2;
    let untilMs = S.nowMs() + 2 * 86400000;
    let dateError = '';
    try {
      daysVal = S.computeSuspendDays();
      untilMs = S.nowMs() + daysVal * 86400000;
    } catch (ex) {
      dateError = ex.message;
    }
    const untilSec = Math.floor(untilMs / 1000);
    const affected = (target ? clock.items.filter(it => it.station.id === target.id) : clock.items)
      .filter(it => it.station && it.station.next && it.station.next <= untilSec);
    const skipMins = affected.reduce((sum, it) => sum + Math.round((it.station.run || 0) / 60), 0);
    const skipsText = affected.length
      ? S.countWord(affected.length, 'scheduled run') + (skipMins > 0 ? ' · ' + S.formatDurationHM(skipMins) : '')
      : 'Scheduled runs until then';

    const dateInputId = 'ckSuspendDate';
    const minDate = S.localDayKey(S.nowMs() + 86400000);
    const dateField = S.state.suspendChoice === 'date'
      ? h('label.wf-field.ck-date-field', { htmlFor: dateInputId },
        h('span', 'Suspend until'),
        h('input.field', {
          id: dateInputId,
          type: 'date',
          min: minDate,
          value: S.state.suspendDate || minDate,
          dataset: { hook: 'ck-suspend-date' },
          onchange: e => {
            S.state.suspendDate = e.target.value;
            S.draw();
          }
        }))
      : null;

    const confirmBtn = WC.actionKey({
      label: 'Suspend ' + (daysVal === 7 ? '1 week' : S.countWord(daysVal, 'day')),
      kind: 'primary',
      fullWidth: true,
      disabled: !clock.live || Boolean(dateError),
      onClick: () => {
        let days;
        try {
          days = S.computeSuspendDays();
        } catch (ex) {
          S.state.cmdError = ex.message;
          S.draw();
          return;
        }
        const action = target ? 'suspend' : 'suspendall';
        const targetItem = target ? clock.items.find(it => it.station.id === target.id) : null;
        S.sendCommand(clock, action, targetItem, days, 'Suspend ' + (target ? target.name : clock.name) + ' ' + S.countWord(days, 'day'));
      }
    });
    confirmBtn.dataset.hook = 'ck-suspend-confirm';

    const cancelBtn = WC.actionKey({ label: 'Cancel', kind: 'secondary', onClick: () => closeSidePanel(S) });
    cancelBtn.dataset.hook = 'ck-suspend-cancel';

    return h('div.ck-panel-body', { dataset: { hook: 'ck-suspend-panel' } },
      h('div.ck-panel-head',
        h('div', h('div.ck-kicker', 'Suspend · ' + clock.name), h('h3.ck-panel-title', title)),
        h('button.ck-close-btn', { type: 'button', 'aria-label': 'Close suspend panel', dataset: { hook: 'ck-panel-close' }, onclick: () => closeSidePanel(S) }, 'Close')),
      h('div.ck-presets', choices.map(([val, lbl]) => h('button.ck-preset-btn' + (S.state.suspendChoice === val ? '.is-selected' : ''), {
        type: 'button',
        'aria-pressed': String(S.state.suspendChoice === val),
        dataset: { hook: 'ck-suspend-choice', days: val },
        onclick: () => {
          S.state.suspendChoice = val;
          if (val === 'date' && !S.state.suspendDate) {
            S.state.suspendDate = S.localDayKey(S.nowMs() + 3 * 86400000);
          }
          S.draw();
        }
      }, lbl))),
      dateField,
      target ? null : leftOutNote(clock),
      h('div.ck-facts',
        S.factRow('Until', dateError ? '—' : S.formatFullDateTime(untilMs)),
        S.factRow('Skips', dateError ? '—' : skipsText)),
      dateError ? h('p.wf-error', { role: 'alert' }, dateError) : null,
      S.state.cmdError ? h('p.wf-error', { role: 'alert', dataset: { hook: 'ck-cmd-error' } }, S.state.cmdError) : null,
      S.state.testNotice ? h('p.ck-test-notice', { role: 'status', dataset: { hook: 'ck-test-notice' } }, S.state.testNotice) : null,
      h('div.ck-panel-actions', confirmBtn, cancelBtn));
  }

  function renderStatusCard(clock, S) {
    const refMs = S.nowMs();
    let connVal = 'Not connected';
    if (clock.live) {
      connVal = clock.offline
        ? (clock.offlineSinceMs ? 'Offline since ' + S.formatShortSlot(clock.offlineSinceMs, refMs) : 'Offline')
        : 'Online' + (clock.atMs ? ' · last ' + S.formatClockTime(clock.atMs) : '');
    }

    let schedVal = 'None scheduled';
    if (clock.allSuspended && clock.clockSuspend) {
      schedVal = 'Suspended until ' + S.formatShortSlot(clock.clockSuspend.untilSec * 1000, refMs);
    } else if (clock.scheduleReadBack) {
      schedVal = String(clock.scheduleReadBack);
    } else if (clock.live) {
      const scheduledCount = clock.items.filter(it => it.station && it.station.next).length;
      schedVal = scheduledCount ? scheduledCount + ' of ' + clock.items.length + ' zones scheduled' : 'No runs scheduled';
    }

    const meterName = clock.flowMeter ? (typeof clock.flowMeter === 'string' ? clock.flowMeter : (clock.flowMeter.name || 'Flow meter')) : '';
    const meterVal = meterName ? meterName + ' · measured' : 'None · minutes, not gallons';
    const meterTone = meterName ? 'green' : '';

    let alertVal = 'None today';
    let alertTone = '';
    if (clock.faultItem) {
      alertVal = 'High current, zone ' + clock.faultItem.station.relay + (clock.faultItem.highCurrentAtMs ? ', ' + S.formatClockTime(clock.faultItem.highCurrentAtMs) : '');
      alertTone = 'fault';
    } else if (clock.offline) {
      alertVal = 'Offline';
    } else if (meterName) {
      alertVal = 'Flow alerts on';
    }

    return h('section.wc-card.ck-status-card', { dataset: { hook: 'ck-status' } },
      h('div.ck-card-head', h('h3.ck-card-title', 'Status'), h('span.ck-muted', '· Hunter HPC')),
      h('div.ck-facts',
        S.factRow('Connection', connVal),
        S.factRow('Schedule', schedVal),
        S.factRow('Flow meter', meterVal, meterTone),
        S.factRow('Alerts', alertVal, alertTone)),
      h('div.ck-status-foot',
        h('span.ck-muted', 'A test account shows what would go and sends nothing. '),
        h('button.ck-link-btn.ck-link-subtle', {
          type: 'button',
          dataset: { hook: 'ck-to-setup' },
          onclick: () => {
            S.state.mode = 'clocks';
            S.state.panelMode = 'none';
            closeSheet();
            S.draw();
          }
        }, 'Stations and hard maximums ›')));
  }

  function renderControl(clocks, clock, phone, S) {
    const backToClocks = h('button.ck-back-link', {
      type: 'button',
      dataset: { hook: 'ck-back-clocks' },
      onclick: () => {
        S.state.mode = 'clocks';
        S.state.panelMode = 'none';
        closeSheet();
        S.draw();
      }
    }, '‹ Clocks');

    const pillStrip = clocks.length > 1
      ? h('nav.ck-pills', { 'aria-label': 'Clocks' },
        clocks.map(c => h('button.ck-pill-btn' + (c.key === clock.key ? '.is-selected' : ''), {
          type: 'button',
          'aria-pressed': String(c.key === clock.key),
          dataset: { hook: 'ck-clock-pill', clock: c.key },
          onclick: () => {
            S.state.selectedClockKey = c.key;
            S.state.selectedZoneKey = '';
            S.state.panelMode = 'none';
            S.state.cmdError = '';
            S.state.testNotice = '';
            closeSheet();
            S.draw();
          }
        }, h('strong', c.name), S.statusChip(c.statusKind, c.statusLabel))))
      : null;

    let panelEl = null;
    let panelLabel = clock.name;
    if (S.state.panelMode === 'suspend') {
      panelEl = renderSuspendPanelContent(clock, S);
      panelLabel = 'Suspend ' + (S.state.suspendTarget ? S.state.suspendTarget.name : clock.name);
    } else if (S.state.panelMode === 'zone' && S.state.selectedZoneKey) {
      const picked = clock.items.find(it => String(it.station.id) === S.state.selectedZoneKey);
      if (picked) {
        panelEl = renderZonePanelContent(clock, picked, phone, S);
        panelLabel = picked.station.name || ('Zone ' + picked.station.relay);
      } else {
        S.state.panelMode = 'none';
      }
    }

    const navBar = h('div.ck-control-nav', backToClocks, pillStrip);
    const testBanner = S.isTestAccount()
      ? h('p.ck-test-notice', { role: 'status', dataset: { hook: 'ck-test-banner' } }, 'Test account — commands preview only and never send to equipment.')
      : null;
    const topErr = S.state.cmdError && !panelEl ? h('p.wf-error', { role: 'alert', dataset: { hook: 'ck-cmd-error' } }, S.state.cmdError) : null;
    const topNotice = S.state.testNotice && !panelEl ? h('p.ck-test-notice', { role: 'status', dataset: { hook: 'ck-test-notice' } }, S.state.testNotice) : null;
    const homeCard = renderClockHome(clock, phone, S);
    const waitBlock = S.waitingCard(clock, phone);
    const zonesCard = renderZonesGrid(clock, S);
    const statusCard = renderStatusCard(clock, S);

    if (phone) {
      syncPhoneSheet(panelEl, panelLabel, S);
      return [navBar, testBanner, topErr, topNotice, homeCard, waitBlock, zonesCard, statusCard].filter(Boolean);
    }

    closeSheet();
    const sideItems = [];
    if (waitBlock) {
      sideItems.push(waitBlock);
    }
    if (panelEl) {
      sideItems.push(h('aside.wc-card.wc-card--selected.ck-side-panel', { 'aria-label': panelLabel }, panelEl));
    }
    sideItems.push(statusCard);

    return [
      navBar,
      testBanner,
      topErr,
      topNotice,
      homeCard,
      h('div.ck-control-cols',
        h('div.ck-control-main', zonesCard),
        h('div.ck-control-side', sideItems))
    ].filter(Boolean);
  }

  root.LRFClockView = {
    renderControl: renderControl,
    closeSheet: closeSheet
  };
})(typeof window !== 'undefined' ? window : globalThis);
