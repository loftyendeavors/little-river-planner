/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Water: the irrigation clocks as last read, and what is sent to them. The page of every zone (js/clockspage.js) and each clock's own page
 * (js/clockview.js) are drawn from it.
 *
 * Commands go straight to /hw/command (never on test accounts) and show as done only once /hw/status reads them back.
 * Parts waiting on #800 (longest run) or #695 (offline queue, schedule write/restore) show their spec unset state
 * and never invent figures.
 */
(function (root) {
  'use strict';

  const App = root.LRFApp;
  const UI = root.LRFUI;
  const W = root.LRFWaterFeed;
  const H = root.LRFHydrawise;
  const WC = root.LRFWaterCharts;
  const P = root.LRFParts;
  const { h } = UI;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_CONTROLLER_MINUTES = 240;
  const READBACK_DELAY_MS = 4000;
  const PENDING_POLL_MS = 15000;
  const PENDING_TIMEOUT_MS = 120000;
  const IDLE_POLL_MS = 60000;
  const GAL_PER_SQFT_INCH = 0.6233766;

  const state = {
    mode: 'clocks',          // 'clocks' | 'control'
    selectedClockKey: '',
    selectedZoneKey: '',
    panelMode: 'none',       // 'none' | 'zone' | 'suspend'
    suspendTarget: null,     // null (whole clock) | { id, relay, name }
    suspendChoice: '2',      // '1' | '2' | '7' | 'date'
    suspendDate: '',
    runDraft: {},            // zoneKey -> integer minutes
    pendingCmd: {},          // 'clock:<id>' or 'zone:<cId>:<zId>' -> pending record
    cmdError: '',
    testNotice: '',
    host: null,
    ctx: null,
    active: false,
    lastPhone: false,
    runsDialog: null
  };

  const hw = {
    status: null,
    runs: [],
    error: '',
    at: 0,
    busy: false,
    timer: null,
    off: false,
    serviceKey: '',
    year: 0,
    gen: 0
  };

  /* ── helpers: safe data access, test-account guard, formatting ── */

  const book = () => (App.state && App.state.plan && App.state.plan.lrfNext && App.state.plan.lrfNext.waterFeed) || {};
  const planZones = () => W.values(book().zones);
  const allGardens = () => (App.state && App.state.plan && App.state.plan.gardens) || [];
  const hwService = () => (root.LRFService && root.LRFService.service ? root.LRFService.service() : null);
  const hwServiceKey = () => (root.LRFService && root.LRFService.signIn ? root.LRFService.signIn() : '');
  const nowMs = () => Date.now();
  const isPhoneLayout = () => document.body.classList.contains('phone') || window.innerWidth <= 760;
  const zoneKeyOf = (clockKey, stationId) => clockKey + ':' + String(stationId);
  const pendingZoneKey = (clockId, stationId) => 'zone:' + String(clockId) + ':' + String(stationId);
  const pendingClockKey = clockId => 'clock:' + String(clockId);
  const countWord = (n, singular, plural) => n + ' ' + (n === 1 ? singular : (plural || singular + 's'));

  function gardenName(id) {
    const found = allGardens().find(g => g.id === id);
    return found ? found.name : 'Former garden';
  }

  function isFriendFarm() {
    if (App.friendsFarm && App.friendsFarm()) {
      return true;
    }
    const svc = hwService();
    return Boolean(svc && root.LRFFeatures && root.LRFFeatures.friends(svc.base));
  }

  /** Test accounts, sample plans, friend farms and read-only windows never send commands to equipment. */
  function isTestAccount() {
    if (App.isSample && App.isSample()) {
      return true;
    }
    if (isFriendFarm()) {
      return true;
    }
    if (App.windowState && App.windowState() === 'held') {
      return true;
    }
    const plan = App.state && App.state.plan;
    return Boolean(plan && plan.settings && plan.settings.testAccount);
  }

  function localDayKey(ms) {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatClockTime(ms) {
    const raw = new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
    return WC.formatTime(raw);
  }

  function formatFullDate(ms) {
    return new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }

  function formatFullDateTime(ms) {
    return formatFullDate(ms) + ', ' + formatClockTime(ms);
  }

  function formatShortSlot(ms, refMs) {
    if (localDayKey(ms) === localDayKey(refMs)) {
      return formatClockTime(ms);
    }
    const day = new Date(ms).toLocaleDateString('en-US', { weekday: 'short' });
    return day + ' ' + formatClockTime(ms);
  }

  function formatWeekday(ms) {
    return new Date(ms).toLocaleDateString('en-US', { weekday: 'long' });
  }

  function formatDurationHM(totalMins) {
    const mins = Math.max(0, Math.round(Number(totalMins) || 0));
    if (mins < 60) {
      return WC.formatMins(mins);
    }
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? hrs + ' h ' + rem + ' min' : hrs + ' h';
  }

  function sv(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v != null && v !== false) {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  /** Estimated inches for a run only when the planner has both a real zone flow rate and served soil bed area. */
  function estimatedInches(zone, minutes) {
    if (!zone || !App.state || !App.state.engine || !App.state.plan) {
      return null;
    }
    const today = root.LRFEngine.s2d(localDayKey(nowMs()));
    const rateInfo = W.zoneRateOn(book(), App.state.engine, zone, today);
    const gpm = rateInfo && rateInfo.gpm;
    if (!Number.isFinite(gpm) || gpm <= 0) {
      return null;
    }
    let area = 0;
    for (const bid of Array.isArray(zone.beds) ? zone.beds : []) {
      const b = App.state.engine.bedOf(bid);
      if (b && b.w > 0 && b.l > 0) {
        area += b.w * b.l;
      }
    }
    if (!(area > 0)) {
      return null;
    }
    return (gpm * minutes) / (area * GAL_PER_SQFT_INCH);
  }

  function zoneMaxMinutes(zone) {
    if (zone && Number.isFinite(Number(zone.maxMinutes)) && Number(zone.maxMinutes) >= 1) {
      return Math.min(MAX_CONTROLLER_MINUTES, Math.round(Number(zone.maxMinutes)));
    }
    return null;
  }

  function zoneMaxRuns(zone) {
    if (zone && Number.isFinite(Number(zone.maxRuns)) && Number(zone.maxRuns) >= 1) {
      return Math.round(Number(zone.maxRuns));
    }
    return null;
  }

  function defaultRunMinutes(item) {
    const cap = item.maxMinutes || MAX_CONTROLLER_MINUTES;
    let mins = 15;
    if (item.station && item.station.run > 0) {
      mins = Math.max(1, Math.round(item.station.run / 60));
    } else if (item.zone) {
      const runs = W.groups(book(), 'run').filter(g => g.chosen.zoneId === item.zone.id);
      const last = runs.length ? runs[runs.length - 1].chosen : null;
      if (last && (last.planned > 0 || last.elapsed > 0)) {
        mins = Math.max(1, Math.round(last.planned || last.elapsed));
      }
    }
    return Math.min(cap, Math.max(1, mins));
  }

  function currentRunMinutes(clock, item) {
    const zk = zoneKeyOf(clock.key, item.station.id);
    const cap = item.maxMinutes || MAX_CONTROLLER_MINUTES;
    const saved = state.runDraft[zk];
    if (Number.isFinite(saved) && saved >= 1) {
      return Math.min(cap, Math.round(saved));
    }
    return defaultRunMinutes(item);
  }

  function setRunMinutes(clock, item, value) {
    const zk = zoneKeyOf(clock.key, item.station.id);
    const cap = item.maxMinutes || MAX_CONTROLLER_MINUTES;
    state.runDraft[zk] = Math.min(cap, Math.max(1, Math.round(Number(value) || 1)));
  }

  /* ── Hydrawise network state (reads /hw/status & /hw/runs, commands /hw/command) ── */

  function resetIfChanged() {
    const key = hwServiceKey();
    const year = App.planYear();
    if (key === hw.serviceKey && year === hw.year) {
      return false;
    }
    clearTimeout(hw.timer);
    hw.timer = null;
    hw.gen += 1;
    hw.busy = false;
    hw.status = null;
    hw.runs = [];
    hw.error = '';
    hw.at = 0;
    hw.off = false;
    hw.serviceKey = key;
    hw.year = year;
    clearAllPending();
    state.cmdError = '';
    state.testNotice = '';
    return true;
  }

  function clearPendingKey(key) {
    const rec = state.pendingCmd[key];
    if (rec && rec.timeoutId) {
      clearTimeout(rec.timeoutId);
    }
    delete state.pendingCmd[key];
  }

  function clearAllPending() {
    for (const key of Object.keys(state.pendingCmd)) {
      clearPendingKey(key);
    }
  }

  function hasPendingCommands() {
    return Object.values(state.pendingCmd).some(rec => rec && !rec.unconfirmed);
  }

  function pruneExpiredPending() {
    const now = nowMs();
    const unseen = [];
    let changed = false;
    for (const [key, rec] of Object.entries(state.pendingCmd)) {
      if (!rec || rec.unconfirmed) {
        continue;
      }
      if (now - rec.sentAt >= PENDING_TIMEOUT_MS) {
        if (rec.timeoutId) {
          clearTimeout(rec.timeoutId);
          rec.timeoutId = null;
        }
        if (rec.ack && (rec.action === 'suspendall' || rec.action === 'suspend')) {
          rec.unconfirmed = true;
        } else {
          // Its clock has been read since and the zone was not running: the run never began.
          const c = hw.status && (hw.status.controllers || []).find(x => String(x.id) === String(rec.clockId));
          const running = c && (c.zones || []).some(z => String(z.id) === String(rec.zoneId) && z.running);
          const off = c && (c.offline === true || c.online === false || c.offlineSince);
          if (rec.action === 'run' && rec.ack && rec.plannerZoneId && c && !off && !running && Number(c.at) * 1000 > rec.sentAt) {
            unseen.push({ zoneId: rec.plannerZoneId, minutes: rec.minutes });
          }
          clearPendingKey(key);
        }
        changed = true;
      }
    }
    if (unseen.length) {
      state.ctx.takeBack(unseen);
    }
    return changed;
  }

  function closeSuspendPanelFor(targetId) {
    if (state.panelMode !== 'suspend') {
      return;
    }
    const matchesWhole = targetId == null && !state.suspendTarget;
    const matchesZone = targetId != null && state.suspendTarget && state.suspendTarget.id === targetId;
    if (matchesWhole || matchesZone) {
      state.panelMode = 'none';
      if (root.LRFClockView) {
        root.LRFClockView.closeSheet();
      }
    }
  }

  function reconcileAfterStatus(status, ackedBeforePoll) {
    pruneExpiredPending();
    if (!status || !Array.isArray(status.controllers)) {
      return;
    }
    const nowSec = status.now || Math.floor(nowMs() / 1000);
    for (const c of status.controllers) {
      const ck = pendingClockKey(c.id);
      const cPending = state.pendingCmd[ck];
      const zones = Array.isArray(c.zones) ? c.zones : [];
      const isOff = Boolean(c.offline === true || c.online === false || c.offlineSince);
      const cSuspended = Boolean(c.suspendedUntil && c.suspendedUntil > nowSec);
      if (cPending) {
        const freshClock = !isOff && cPending.ack && ((Number(c.at) || 0) > (cPending.prevAt || 0) || Boolean(ackedBeforePoll && ackedBeforePoll.has(ck)));
        if (cPending.action === 'stopall' && !zones.some(z => z.running)) {
          clearPendingKey(ck);
        } else if (cPending.action === 'suspendall') {
          if (cSuspended) {
            clearPendingKey(ck);
            closeSuspendPanelFor(null);
          } else if (freshClock) {
            if (cPending.timeoutId) {
              clearTimeout(cPending.timeoutId);
              cPending.timeoutId = null;
            }
            cPending.unconfirmed = true;
            closeSuspendPanelFor(null);
          }
        } else if (cPending.action === 'resumeall' && !cSuspended && freshClock) {
          clearPendingKey(ck);
        }
      }
      for (const z of zones) {
        const zk = pendingZoneKey(c.id, z.id);
        const zPending = state.pendingCmd[zk];
        if (!zPending) {
          continue;
        }
        const zSuspended = Boolean(z.suspendedUntil && z.suspendedUntil > nowSec);
        const freshZone = !isOff && zPending.ack && ((Number(c.at) || 0) > (zPending.prevAt || 0) || Boolean(ackedBeforePoll && ackedBeforePoll.has(zk)));
        if (zPending.action === 'run' && z.running) {
          clearPendingKey(zk);
        } else if (zPending.action === 'stop' && !z.running) {
          clearPendingKey(zk);
        } else if (zPending.action === 'suspend') {
          if (zSuspended) {
            clearPendingKey(zk);
            closeSuspendPanelFor(z.id);
          } else if (freshZone) {
            if (zPending.timeoutId) {
              clearTimeout(zPending.timeoutId);
              zPending.timeoutId = null;
            }
            zPending.unconfirmed = true;
            closeSuspendPanelFor(z.id);
          }
        } else if (zPending.action === 'resume' && !zSuspended && freshZone) {
          clearPendingKey(zk);
        }
      }
    }
  }

  function schedulePoll() {
    clearTimeout(hw.timer);
    hw.timer = null;
    if (!state.active || !hwService() || hw.off || isFriendFarm()) {
      return;
    }
    const interval = hasPendingCommands() ? PENDING_POLL_MS : IDLE_POLL_MS;
    hw.timer = setTimeout(() => {
      load(false);
    }, interval);
  }

  async function load(force) {
    clearTimeout(hw.timer);
    hw.timer = null;
    const changed = resetIfChanged();
    if (!hwService() || hw.off || isFriendFarm() || !App.feature('water')) {
      hw.status = null;
      return;
    }
    if (!force && !state.active) {
      return;
    }
    const stale = force || changed || !hw.at || (nowMs() - hw.at > (hasPendingCommands() ? 10000 : 30000));
    if (!hw.busy && stale) {
      const gen = hw.gen;
      const ackedBeforePoll = new Set();
      for (const [k, rec] of Object.entries(state.pendingCmd)) {
        if (rec && rec.ack) {
          ackedBeforePoll.add(k);
        }
      }
      hw.busy = true;
      try {
        const status = await root.LRFService.ask('/hw/status');
        let runs = [];
        if (status && status.configured) {
          const since = new Date(App.planYear(), 0, 1).toISOString();
          const ans = await root.LRFService.ask('/hw/runs?since=' + encodeURIComponent(since));
          runs = Array.isArray(ans && ans.runs) ? ans.runs : [];
        }
        if (hw.gen !== gen) {
          return;
        }
        hw.status = status;
        hw.runs = runs;
        hw.error = '';
        reconcileAfterStatus(status, ackedBeforePoll);
      } catch (ex) {
        if (hw.gen !== gen) {
          return;
        }
        if (ex && ex.status === 404) {
          hw.off = true;
        } else {
          hw.error = (ex && ex.message) || 'The controllers could not be reached.';
        }
      } finally {
        if (hw.gen === gen) {
          hw.busy = false;
          hw.at = nowMs();
        }
      }
      if (hw.gen !== gen) {
        return;
      }
      schedulePoll();
      if (state.active) {
        draw();
      }
    } else if (!hw.busy) {
      schedulePoll();
    }
  }

  /* ── Build honest clock and zone view-models from /hw/status + plan zones ── */

  function buildLiveClock(c, ctx) {
    const ck = pendingClockKey(c.id);
    const rawZones = Array.isArray(c.zones) ? c.zones : [];
    const waitingAll = H.waitingFor(ctx.status, c);
    const atSec = Number(c.at) || 0;
    const offlineFlag = H.isOffline(ctx.status, c);
    const offlineSinceMs = c.offlineSince ? Number(c.offlineSince) * 1000 : (atSec > 0 ? atSec * 1000 : null);
    const clockRunsToday = hw.runs.filter(r => r && r.c === c.id && r.start && r.confirmed !== false && localDayKey(Date.parse(r.start)) === ctx.todayKey);
    const clockSuspend = c.suspendedUntil && c.suspendedUntil > ctx.nowSec
      ? { untilSec: Number(c.suspendedUntil) }
      : null;
    const clockPending = state.pendingCmd[ck] || null;

    const items = rawZones.map(st => {
      const matchedZone = H.zoneOf(ctx.zones, c.name, st.relay);
      const allMatched = H.zonesOf(ctx.zones, c.name, st.relay);
      const clash = allMatched.length > 1 ? allMatched : null;
      const zk = pendingZoneKey(c.id, st.id);
      const zPending = state.pendingCmd[zk] || null;
      const openRun = ctx.openMap.get(String(c.id) + ':' + String(st.id)) || null;
      const stationRunsToday = clockRunsToday.filter(r => r.relay === st.relay);
      const todayMins = stationRunsToday.reduce((sum, r) => sum + Math.max(1, Math.round((r.seconds || 0) / 60)), 0);
      const highCurrent = Boolean(st.highCurrent || (st.fault && st.fault.kind === 'high_current'));
      const highCurrentAtMs = st.highCurrentAt
        ? Number(st.highCurrentAt) * 1000
        : (st.fault && st.fault.at ? Number(st.fault.at) * 1000 : null);
      const zSuspend = st.suspendedUntil && st.suspendedUntil > ctx.nowSec
        ? { untilSec: Number(st.suspendedUntil) }
        : clockSuspend;
      const zWaiting = waitingAll.filter(w => String(w.zone) === String(st.id) || Number(w.relay) === Number(st.relay));
      const plannedMins = openRun && openRun.planned > 0
        ? Math.max(1, Math.round(openRun.planned / 60))
        : (st.planned > 0 ? Math.max(1, Math.round(st.planned / 60)) : null);
      const leftMins = st.running ? Math.max(1, Math.round((st.left || 0) / 60)) : 0;

      let kind = 'none';
      if (zPending || (clockPending && clockPending.action === 'stopall' && st.running)) {
        kind = 'sent';
      } else if (st.running) {
        kind = 'run';
      } else if (highCurrent) {
        kind = 'fault';
      } else if (offlineFlag) {
        kind = 'wait';
      } else if (zSuspend) {
        kind = 'susp';
      } else if (st.next) {
        kind = 'next';
      }

      return {
        station: st,
        zone: matchedZone,
        clash: clash,
        gardenLabel: matchedZone ? gardenName(matchedZone.gardenId) : '',
        maxMinutes: zoneMaxMinutes(matchedZone),
        maxRuns: zoneMaxRuns(matchedZone),
        kind: kind,
        pending: zPending,
        openRun: openRun,
        leftMins: leftMins,
        plannedMins: plannedMins,
        runsToday: stationRunsToday,
        todayMins: todayMins,
        highCurrent: highCurrent,
        highCurrentAtMs: highCurrentAtMs,
        suspend: zSuspend,
        waiting: zWaiting,
        flowGpm: st.flowGpm != null && Number.isFinite(Number(st.flowGpm)) ? Number(st.flowGpm) : null,
        gallonsToday: st.gallonsToday != null && Number.isFinite(Number(st.gallonsToday)) ? Number(st.gallonsToday) : null,
        currentLabel: typeof st.current === 'string' && st.current.trim() ? st.current.trim() : '',
        canRestore: Boolean(st.previousSchedule || st.canRestore)
      };
    });

    const runningItem = items.find(it => it.kind === 'run') || null;
    const faultItem = items.find(it => it.kind === 'fault') || null;
    const sendingItem = items.find(it => it.kind === 'sent') || null;
    const allSuspended = items.length > 0 && (Boolean(clockSuspend) || items.every(it => it.kind === 'susp'));

    let statusKind = 'online';
    let statusLabel = 'Online';
    if (offlineFlag) {
      statusKind = 'offline';
      statusLabel = 'Offline';
    } else if (faultItem) {
      statusKind = 'fault';
      statusLabel = 'Zone off';
    } else if (runningItem) {
      statusKind = 'running';
      statusLabel = 'Running';
    } else if (allSuspended) {
      statusKind = 'suspended';
      statusLabel = 'Suspended';
    } else if (sendingItem || clockPending) {
      const pendingRec = clockPending || (sendingItem && sendingItem.pending);
      statusKind = 'sending';
      statusLabel = pendingRec && pendingRec.unconfirmed ? 'Sent' : 'Sending';
    }

    return {
      key: String(c.id),
      id: c.id,
      name: c.name,
      live: true,
      controller: c,
      atMs: atSec > 0 ? atSec * 1000 : (hw.at || null),
      offline: offlineFlag,
      offlineSinceMs: offlineSinceMs,
      statusKind: statusKind,
      statusLabel: statusLabel,
      items: items,
      runningItem: runningItem,
      faultItem: faultItem,
      sendingItem: sendingItem,
      clockPending: clockPending,
      clockSuspend: clockSuspend,
      allSuspended: allSuspended,
      waiting: waitingAll,
      runsToday: clockRunsToday,
      flowMeter: c.flowMeter || null,
      scheduleReadBack: c.scheduleReadBack || null,
      totalSlots: Number.isInteger(c.totalSlots) && c.totalSlots > items.length ? c.totalSlots : null
    };
  }

  function buildClocks() {
    pruneExpiredPending();
    const b = book();
    const zones = planZones();
    const status = hw.status;
    const refMs = nowMs();
    const todayKey = localDayKey(refMs);
    const nowSec = (status && status.now) || Math.floor(refMs / 1000);
    const openMap = new Map();
    if (status && Array.isArray(status.open)) {
      for (const o of status.open) {
        openMap.set(String(o.c) + ':' + String(o.zone), o);
      }
    }
    const clocks = [];
    const seenNames = new Set();

    if (status && status.configured && Array.isArray(status.controllers)) {
      const ctx = { status: status, zones: zones, todayKey: todayKey, nowSec: nowSec, openMap: openMap };
      for (const c of status.controllers) {
        seenNames.add(String(c.name || '').trim().toLowerCase());
        clocks.push(buildLiveClock(c, ctx));
      }
    }

    const planGroups = new Map();
    for (const z of zones) {
      if (!z.controller) {
        continue;
      }
      const norm = String(z.controller).trim().toLowerCase();
      if (seenNames.has(norm)) {
        continue;
      }
      if (!planGroups.has(norm)) {
        planGroups.set(norm, { name: z.controller, zones: [] });
      }
      planGroups.get(norm).zones.push(z);
    }
    for (const [norm, group] of planGroups.entries()) {
      group.zones.sort((a, c) => (Number(a.station) || 0) - (Number(c.station) || 0));
      const items = group.zones.map(z => ({
        station: { id: 'plan-' + z.id, relay: Number(z.station) || 0, name: z.name, running: false, left: 0, next: null, run: 0 },
        zone: z,
        clash: null,
        gardenLabel: gardenName(z.gardenId),
        maxMinutes: zoneMaxMinutes(z),
        maxRuns: zoneMaxRuns(z),
        kind: 'none',
        pending: null,
        openRun: null,
        leftMins: 0,
        plannedMins: null,
        runsToday: [],
        todayMins: 0,
        highCurrent: false,
        highCurrentAtMs: null,
        suspend: null,
        waiting: [],
        flowGpm: null,
        gallonsToday: null,
        currentLabel: '',
        canRestore: false
      }));
      clocks.push({
        key: 'plan:' + norm,
        id: null,
        name: group.name,
        live: false,
        controller: null,
        atMs: null,
        offline: false,
        offlineSinceMs: null,
        statusKind: 'disconnected',
        statusLabel: 'Not connected',
        items: items,
        runningItem: null,
        faultItem: null,
        sendingItem: null,
        clockPending: null,
        clockSuspend: null,
        allSuspended: false,
        waiting: [],
        runsToday: [],
        flowMeter: null,
        scheduleReadBack: null,
        totalSlots: null
      });
    }

    return { clocks: clocks, pendingRuns: H.pending(b, zones, hw.runs) };
  }

  /* ── Sending commands (/hw/command) with test-account guard & read-back rule ── */

  function computeSuspendDays() {
    if (state.suspendChoice === 'date') {
      if (!state.suspendDate) {
        throw Error('Choose a date to suspend until.');
      }
      const target = Date.parse(state.suspendDate + 'T23:59:59');
      if (!Number.isFinite(target)) {
        throw Error('Choose a valid date.');
      }
      const diff = Math.ceil((target - nowMs()) / 86400000);
      if (diff < 1 || diff > 365) {
        throw Error('Choose a date between 1 and 365 days from today.');
      }
      return diff;
    }
    const n = Number(state.suspendChoice);
    if (!Number.isInteger(n) || n < 1 || n > 365) {
      throw Error('Choose how many days to suspend.');
    }
    return n;
  }

  /** taken: what to do once the service has accepted it, and not where it was refused or only previewed. */
  function sendCommand(clock, action, item, amount, summaryText, taken) {
    state.cmdError = '';
    state.testNotice = '';
    if (!clock || !clock.live || !clock.controller) {
      state.cmdError = 'Connect Cloud sync with Hydrawise to control this clock.';
      draw();
      return;
    }
    if (action === 'run' && item && item.maxMinutes && Number(amount) > item.maxMinutes) {
      state.cmdError = 'Run time cannot exceed this zone’s hard maximum of ' + WC.formatMins(item.maxMinutes) + '.';
      draw();
      return;
    }
    let body;
    try {
      body = H.command(action, clock.controller, item ? item.station : null, amount, nowMs());
    } catch (ex) {
      state.cmdError = ex.message;
      draw();
      return;
    }
    if (isTestAccount()) {
      state.testNotice = 'Test account: would send ' + summaryText + ' to ' + clock.name + '. Nothing was sent to equipment.';
      draw();
      return;
    }
    const pKey = item ? pendingZoneKey(clock.id, item.station.id) : pendingClockKey(clock.id);
    if (state.pendingCmd[pKey] && state.pendingCmd[pKey].timeoutId) {
      clearTimeout(state.pendingCmd[pKey].timeoutId);
    }
    const pendingRec = {
      action: action,
      sentAt: nowMs(),
      prevAt: Number(clock.controller.at) || 0,
      ack: false,
      unconfirmed: false,
      timeoutId: null,
      label: summaryText,
      minutes: action === 'run' ? Math.round(Number(amount)) : null,
      untilSec: body.until || null,
      clockId: clock.id,
      zoneId: item ? item.station.id : null,
      zoneName: item ? item.station.name : '',
      plannerZoneId: item && item.zone ? item.zone.id : null
    };
    // the runs a stop ends, as they stand when it is pressed
    const ended = (action === 'stop' ? [item] : action === 'stopall' ? clock.items : [])
      .filter(it => it.zone && (it.station.running || it.pending && it.pending.action === 'run'))
      .map(it => ({ zoneId: it.zone.id, minutes: it.pending && it.pending.action === 'run' ? it.pending.minutes : it.plannedMins }));
    pendingRec.timeoutId = setTimeout(() => {
      if (state.pendingCmd[pKey] !== pendingRec) {
        return;
      }
      if (pruneExpiredPending() && state.active) {
        draw();
      }
    }, PENDING_TIMEOUT_MS + 50);
    state.pendingCmd[pKey] = pendingRec;
    draw();

    root.LRFService.ask('/hw/command', { body: body }).then(() => {
      pendingRec.ack = true;
      if (taken && !pendingRec.cancelled) {
        taken();
      }
      if (ended.length) {
        state.ctx.takeBack(ended);
      }
      UI.toast(summaryText + ' · waiting for ' + clock.name + ' to read it back');
      schedulePoll();
      setTimeout(() => {
        load(true);
      }, READBACK_DELAY_MS);
    }, ex => {
      clearTimeout(pendingRec.timeoutId);
      delete state.pendingCmd[pKey];
      state.cmdError = (ex && ex.message) || 'Hydrawise could not be reached.';
      UI.toast(state.cmdError);
      draw();
    });
  }

  function cancelPending(clock, item) {
    state.cmdError = '';
    if (isTestAccount()) {
      state.testNotice = 'Test account: nothing was sent to equipment.';
      draw();
      return;
    }
    const pKey = item ? pendingZoneKey(clock.id, item.station.id) : pendingClockKey(clock.id);
    const pending = state.pendingCmd[pKey];
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeoutId);
    if (pending.action === 'run' && item) {
      pending.cancelled = true;
      sendCommand(clock, 'stop', item, null, 'Stop ' + item.station.name);
      return;
    }
    delete state.pendingCmd[pKey];
    draw();
  }

  function cancelWaitingItem(clock, waitItem) {
    state.cmdError = '';
    if (isTestAccount()) {
      state.testNotice = 'Test account: would cancel waiting change for ' + clock.name + '. Nothing was sent to equipment.';
      draw();
      return;
    }
    if (!waitItem || !waitItem.id) {
      state.cmdError = 'Waiting change cancellation requires the schedule service.';
      draw();
      return;
    }
    root.LRFService.ask('/hw/waiting/cancel', { body: { id: waitItem.id, controller: clock.id } }).then(() => {
      UI.toast('Waiting change cancelled · ' + clock.name);
      load(true);
    }, ex => {
      state.cmdError = (ex && ex.message) || 'Could not cancel the waiting change.';
      draw();
    });
  }

  /* ── Shared small UI components ── */

  function statusChip(kind, label) {
    return h('span.ck-chip.ck-chip--' + kind, h('i.ck-chip-dot', { 'aria-hidden': 'true' }), label);
  }

  function factRow(label, value, tone) {
    const valTag = tone ? 'strong.ck-fact-val.ck-fact-val--' + tone : 'strong.ck-fact-val';
    return h('div.ck-fact', h('span.ck-fact-label', label), h(valTag, value));
  }

  function waitingCard(clock, compact) {
    if (!clock.waiting || !clock.waiting.length) {
      return null;
    }
    const items = clock.waiting.map(w => {
      const titleText = w.summary || w.label || (w.action === 'run' ? 'Run ' + (w.zoneName || 'station') + (w.minutes ? ' ' + WC.formatMins(w.minutes) : '') : String(w.action || 'Change'));
      const metaParts = [];
      if (w.meantFor) {
        metaParts.push('Meant for ' + w.meantFor);
      }
      if (w.madeAt) {
        const madeStr = typeof w.madeAt === 'number' ? formatShortSlot(w.madeAt * 1000, nowMs()) : String(w.madeAt);
        metaParts.push('made ' + madeStr);
      }
      const statusText = w.sentAt ? 'Went ' + formatShortSlot(Number(w.sentAt) * 1000, nowMs()) : 'Waiting for ' + clock.name;
      const cancelBtn = WC.actionKey({
        label: 'Cancel',
        kind: 'secondary',
        ariaLabel: 'Cancel ' + titleText,
        onClick: () => cancelWaitingItem(clock, w)
      });
      cancelBtn.dataset.hook = 'ck-wait-cancel';
      return h('div.ck-wait-row', { dataset: { hook: 'ck-wait-row' } },
        h('div.ck-wait-copy',
          h('strong.ck-wait-title', titleText),
          metaParts.length ? h('span.ck-muted', metaParts.join(' · ')) : null,
          compact ? h('span.ck-wait-state', statusText) : null),
        !compact ? h('span.ck-wait-state', statusText) : null,
        cancelBtn);
    });

    return h('section.wc-card.ck-wait-card', { dataset: { hook: 'ck-waiting' } },
      h('div.ck-card-head',
        h('h3.ck-card-title', (compact ? 'Waiting · ' : 'Waiting for ' + clock.name + ' · ') + clock.waiting.length),
        h('span.ck-muted', 'goes when it’s back')),
      h('div.ck-wait-list', items),
      h('p.ck-muted.ck-wait-foot', 'When the clock is back, everything that waited goes, a run by hand however late. Cancel any you no longer want.'));
  }

  /* ── The dialog for reviewing unrecorded controller runs ── */

  function closeRunsDialog() {
    if (state.runsDialog) {
      if (state.runsDialog.open) {
        state.runsDialog.close();
      }
      state.runsDialog.remove();
      state.runsDialog = null;
    }
  }

  function openPendingRunsDialog(found) {
    closeRunsDialog();
    const add = () => {
      const b = book();
      const fresh = H.pending(b, planZones(), found.ready.map(x => x.run)).ready;
      if (fresh.length) {
        const addedRes = H.add(b, fresh, null);
        const msg = countWord(addedRes.added.length, 'controller run') + ' added';
        if (App.saveWaterFeed(addedRes.book, msg, addedRes.undo)) {
          UI.toast(msg, { label: 'Undo', run: App.undo });
        }
      }
      closeRunsDialog();
    };
    const dlg = P.sheet('Runs not in your records', { note: h('small', 'Read from your clocks'), close: closeRunsDialog, hook: 'ck-runs' },
      h('div.np-ck-runs', found.ready.map(x => h('p', h('b', gardenName(x.zone.gardenId) + ', ' + x.zone.name), formatShortSlot(Date.parse(x.run.start), nowMs()) + ', ' + WC.formatMins(H.minutes(x.run.seconds))))),
      found.unlinked.length ? h('p', countWord(found.unlinked.length, 'run') + ' on stations with no zone. Set up the zone first to add them.') : null,
      found.ready.length ? h('footer', P.key('Add ' + countWord(found.ready.length, 'watering'), add, { look: 'go', hook: 'ck-add-runs' })) : null);
    state.runsDialog = dlg;
    document.body.append(dlg);
    dlg.showModal();
  }

  function openClockControl(clock, stationId) {
    state.selectedClockKey = clock.key;
    state.mode = 'control';
    state.cmdError = '';
    state.testNotice = '';
    state.suspendTarget = null;
    if (stationId != null) {
      state.selectedZoneKey = String(stationId);
      state.panelMode = 'zone';
    } else {
      state.selectedZoneKey = '';
      state.panelMode = 'none';
    }
    draw();
  }

  /* ── What the two pages are given ── */

  const shared = {
    MAX_CONTROLLER_MINUTES: MAX_CONTROLLER_MINUTES,
    state: state,
    nowMs: nowMs,
    localDayKey: localDayKey,
    formatClockTime: formatClockTime,
    formatFullDateTime: formatFullDateTime,
    formatShortSlot: formatShortSlot,
    formatWeekday: formatWeekday,
    formatDurationHM: formatDurationHM,
    countWord: countWord,
    sv: sv,
    estimatedInches: estimatedInches,
    currentRunMinutes: currentRunMinutes,
    setRunMinutes: setRunMinutes,
    defaultRunMinutes: defaultRunMinutes,
    computeSuspendDays: computeSuspendDays,
    isTestAccount: isTestAccount,
    statusChip: statusChip,
    factRow: factRow,
    waitingCard: waitingCard,
    sendCommand: sendCommand,
    cancelPending: cancelPending,
    cancelWaiting: cancelWaitingItem,
    openClock: openClockControl,
    openRuns: openPendingRunsDialog,
    load: load,
    draw: draw
  };

  /* ── Top-level render ── */

  function draw() {
    if (!state.host || !state.active) {
      return;
    }
    const phone = isPhoneLayout();
    state.lastPhone = phone;
    const { clocks, pendingRuns } = buildClocks();
    if (clocks.length && !clocks.some(c => c.key === state.selectedClockKey)) {
      state.selectedClockKey = (clocks.find(c => c.offline) || clocks[0]).key;
    }
    const selected = clocks.find(c => c.key === state.selectedClockKey) || null;
    const control = state.mode === 'control' && selected;
    state.host.hidden = !control;
    state.ctx.page.hidden = Boolean(control);
    if (control) {
      state.ctx.page.replaceChildren();
      state.host.replaceChildren(h('div.ck-page.ck-page--control', { dataset: { hook: 'ck-page', mode: 'control' } },
        h('header.wf-dashboard-head.ck-page-head', h('div', state.ctx.head())),
        hw.error ? h('div.wc-card.ck-error-card', { role: 'alert', dataset: { hook: 'ck-error' } },
          h('p.wf-error', hw.error),
          WC.actionKey({ label: 'Read again', kind: 'secondary', onClick: () => load(true) })) : null,
        ...root.LRFClockView.renderControl(clocks, selected, phone, shared)));
      return;
    }
    root.LRFClockView.closeSheet();
    state.host.replaceChildren();
    root.LRFClocksPage.render(state.ctx.page, { clocks: clocks, pending: pendingRuns, hw: hw, ctx: state.ctx, S: shared, phone: phone, friend: isFriendFarm(), connected: Boolean(hwService() && !hw.off && !isFriendFarm()) });
  }

  function render(host, ctx) {
    state.host = host;
    state.ctx = ctx;
    state.active = true;
    const changed = resetIfChanged();
    draw();
    if (hwService() && !hw.off && !isFriendFarm() && ((!hw.timer && !hw.busy) || changed)) {
      load(changed);
    }
  }

  function leave() {
    state.active = false;
    clearTimeout(hw.timer);
    hw.timer = null;
    closeRunsDialog();
    root.LRFClockView.closeSheet();
    root.LRFClocksPage.shut();
    if (state.ctx) {
      state.ctx.page.hidden = true;
      state.ctx.page.replaceChildren();
    }
  }

  function openClock(clockKey, stationId) {
    state.mode = 'control';
    if (clockKey != null) {
      state.selectedClockKey = String(clockKey);
    }
    if (stationId != null) {
      state.selectedZoneKey = String(stationId);
      state.panelMode = 'zone';
    }
    if (state.active) {
      draw();
    }
  }

  window.addEventListener('resize', () => {
    if (state.active && isPhoneLayout() !== state.lastPhone) {
      draw();
    }
  });

  root.LRFClocksView = {
    render: render,
    leave: leave,
    openClock: openClock,
    refresh: () => load(true)
  };
})(typeof window !== 'undefined' ? window : globalThis);
