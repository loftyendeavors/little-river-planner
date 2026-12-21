/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Water: the Clocks tab (#859) and shared Hydrawise view state for clock pages (#874).
 * Follows design rounds 22 and 23 (docs/design/water-and-steering/Clocks.dc.html, PhoneClock.dc.html, STYLE.md)
 * using shared pieces from js/watercharts.js (#857).
 *
 * Runs by hand and suspends live on each clock's control page (js/clockview.js, "Open the clock" / "On the clock ›").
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
  const { h } = UI;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_CONTROLLER_MINUTES = 240;
  const OFFLINE_STALE_SECONDS = 600;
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
    linkDialog: null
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
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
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
          clearPendingKey(key);
        }
        changed = true;
      }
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
    const waitingAll = Array.isArray(c.waiting)
      ? c.waiting
      : Array.isArray(ctx.status.waiting)
        ? ctx.status.waiting.filter(w => String(w.controller) === String(c.id) || sameName(w.controllerName, c.name))
        : [];
    const atSec = Number(c.at) || 0;
    const offlineFlag = Boolean(
      c.offline === true
      || c.online === false
      || c.offlineSince
      || (ctx.status.now && atSec > 0 && ctx.status.now - atSec > OFFLINE_STALE_SECONDS)
      || (atSec === 0 && rawZones.length === 0)
    );
    const offlineSinceMs = c.offlineSince ? Number(c.offlineSince) * 1000 : (atSec > 0 ? atSec * 1000 : null);
    const clockRunsToday = hw.runs.filter(r => r && r.c === c.id && r.start && localDayKey(Date.parse(r.start)) === ctx.todayKey);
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

  function sendCommand(clock, action, item, amount, summaryText) {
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
      zoneName: item ? item.station.name : ''
    };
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

  /** Today's timeline on the Clocks tab (solid bars only, built solely from real runs today + running + today's next). */
  function todayTimeline(clock) {
    const refMs = nowMs();
    const todayStart = new Date(refMs);
    todayStart.setHours(0, 0, 0, 0);
    const baseMs = todayStart.getTime();
    const rows = clock.items.map(it => {
      const bars = [];
      for (const r of it.runsToday) {
        const startMin = (Date.parse(r.start) - baseMs) / 60000;
        const durMin = Math.max(2, (r.seconds || 60) / 60);
        if (startMin >= 0 && startMin < 1440) {
          bars.push({ start: startMin, dur: durMin, kind: r.by === 'planner' ? 'hand' : 'ran' });
        }
      }
      if (it.station.running) {
        const startMin = it.openRun && it.openRun.start ? (it.openRun.start * 1000 - baseMs) / 60000 : (refMs - baseMs) / 60000;
        bars.push({ start: Math.max(0, startMin), dur: Math.max(4, it.plannedMins || it.leftMins || 10), kind: 'running' });
      } else if (it.station.next && localDayKey(it.station.next * 1000) === localDayKey(refMs)) {
        bars.push({ start: (it.station.next * 1000 - baseMs) / 60000, dur: Math.max(4, (it.station.run || 600) / 60), kind: 'next' });
      }
      return { item: it, bars: bars };
    });

    if (!rows.some(r => r.bars.length > 0)) {
      const msg = clock.offline && clock.offlineSinceMs
        ? 'Not heard since ' + formatClockTime(clock.offlineSinceMs) + '. Today’s runs will appear once it is back.'
        : 'No runs recorded or scheduled for today yet.';
      return h('div.ck-today-empty', h('span.ck-kicker', 'Today'), h('p.ck-muted', msg));
    }

    const loMin = 300;
    const hiMin = 1200;
    const labelW = 152;
    const width = 920;
    const plotW = width - labelW - 18;
    const rowH = 22;
    const topPad = 8;
    const height = topPad + rows.length * rowH + 24;
    const xOf = m => labelW + ((Math.max(loMin, Math.min(hiMin, m)) - loMin) / (hiMin - loMin)) * plotW;

    const svg = sv('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      width: width,
      height: height,
      role: 'img',
      'aria-label': 'Today’s irrigation runs for ' + clock.name,
      class: 'wc-svg ck-timeline-svg'
    });
    sv('rect', { x: labelW, y: topPad, width: plotW, height: rows.length * rowH, rx: 6, fill: WC.COLORS.rowPale }, svg);
    for (let hr = 6; hr <= 18; hr += 2) {
      const x = xOf(hr * 60);
      sv('line', { x1: x.toFixed(1), y1: topPad, x2: x.toFixed(1), y2: topPad + rows.length * rowH, stroke: WC.COLORS.line, 'stroke-width': '1' }, svg);
      const t = sv('text', {
        x: x.toFixed(1),
        y: String(topPad + rows.length * rowH + 16),
        fill: WC.COLORS.mute,
        'text-anchor': 'middle',
        'font-size': '10.5',
        'font-weight': '600',
        'font-family': 'Instrument Sans, system-ui, -apple-system, sans-serif'
      }, svg);
      t.textContent = hr > 12 ? (hr - 12) + ' pm' : (hr === 12 ? '12 pm' : hr + ' am');
    }

    const fills = { ran: WC.COLORS.run, running: WC.COLORS.green, next: '#ffffff', hand: WC.COLORS.amber };
    rows.forEach((row, idx) => {
      const y = topPad + idx * rowH;
      const nameStr = row.item.station.relay + ' · ' + row.item.station.name;
      const lbl = sv('text', {
        x: '4',
        y: String(y + 15),
        fill: WC.COLORS.ink,
        'font-size': '11',
        'font-weight': '600',
        'font-family': 'Instrument Sans, system-ui, -apple-system, sans-serif'
      }, svg);
      lbl.textContent = nameStr.length > 20 ? nameStr.slice(0, 19) + '…' : nameStr;
      for (const b of row.bars) {
        const bx = xOf(b.start);
        const bw = Math.max(8, xOf(b.start + b.dur) - bx);
        sv('rect', {
          x: bx.toFixed(1),
          y: String(y + 4),
          width: bw.toFixed(1),
          height: '14',
          rx: '4',
          fill: fills[b.kind] || WC.COLORS.run,
          stroke: b.kind === 'next' ? WC.COLORS.run : null,
          'stroke-width': b.kind === 'next' ? '1.5' : null
        }, svg);
      }
    });

    const legend = h('div.ck-legend',
      h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--ran', { 'aria-hidden': 'true' }), 'Ran, read back'),
      h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--running', { 'aria-hidden': 'true' }), 'Running'),
      h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--next', { 'aria-hidden': 'true' }), 'Scheduled'),
      h('span.ck-leg-item', h('i.ck-swatch.ck-swatch--hand', { 'aria-hidden': 'true' }), 'By hand'));
    return h('div.ck-today-block', h('span.ck-kicker', 'Today'), svg, legend);
  }

  /* ── Dialogs for linking a station and reviewing unrecorded controller runs ── */

  function closeLinkDialog() {
    if (state.linkDialog) {
      if (state.linkDialog.open) {
        state.linkDialog.close();
      }
      state.linkDialog.remove();
      state.linkDialog = null;
    }
  }

  function openLinkStationDialog(clock, item) {
    closeLinkDialog();
    const zones = planZones();
    const selectId = 'ckLinkZoneSelect';
    const sel = h('select.field', { id: selectId, dataset: { hook: 'ck-link-zone-select' } },
      h('option', { value: '' }, 'Not linked to a planner zone'),
      zones.map(z => h('option', { value: z.id, selected: item.zone && item.zone.id === z.id }, gardenName(z.gardenId) + ' · ' + z.name)));
    sel.value = item.zone ? item.zone.id : '';
    const err = h('p.wf-error', { role: 'alert', hidden: true });
    const form = h('form.wf-form', {
      onsubmit: e => {
        e.preventDefault();
        try {
          const b = book();
          const chosen = b.zones && b.zones[sel.value] ? b.zones[sel.value] : null;
          const was = item.zone && b.zones && b.zones[item.zone.id];
          if (!item.clash && (chosen ? chosen.id : '') === (was ? was.id : '')) {
            closeLinkDialog();
            return;
          }
          const next = { ...b, zones: H.link(b.zones, clock.name, item.station.relay, chosen ? chosen.id : '') };
          const label = chosen ? 'Station linked · ' + chosen.name : 'Station unlinked';
          if (App.saveWaterFeed(next, label)) {
            UI.toast(label, { label: 'Undo', run: App.undo });
            closeLinkDialog();
          }
        } catch (ex) {
          err.textContent = ex.message;
          err.hidden = false;
        }
      }
    },
      h('h2', clock.name + ' · Station ' + item.station.relay + (item.station.name ? ' · ' + item.station.name : '')),
      item.clash ? h('p.wf-error', { role: 'alert' }, 'Two planner zones name this station: ' + item.clash.map(z => z.name).join(' and ') + '. Choose the one it waters.') : null,
      h('p.ck-muted', 'Linking a station connects its runs to that zone’s records.'),
      h('label.wf-field', { htmlFor: selectId }, h('span', 'Planner zone'), sel),
      err,
      h('div.dialog-actions',
        h('button.btn.small', { type: 'button', onclick: closeLinkDialog }, 'Cancel'),
        h('button.btn.primary', { type: 'submit', dataset: { hook: 'ck-link-save' } }, 'Save')));
    const dlg = h('dialog.dialog.wf-sheet', {
      'aria-label': 'Link station to planner zone',
      oncancel: e => {
        e.preventDefault();
        closeLinkDialog();
      }
    }, form);
    state.linkDialog = dlg;
    document.body.append(dlg);
    dlg.showModal();
  }

  function openPendingRunsDialog(found) {
    closeLinkDialog();
    const runLine = x => h('div.ck-fact',
      h('span.ck-fact-label', x.zone ? gardenName(x.zone.gardenId) + ' · ' + x.zone.name : x.run.cn + ' · station ' + x.run.relay),
      h('strong.ck-fact-val', formatShortSlot(Date.parse(x.run.start), nowMs()) + ' · ' + WC.formatMins(H.minutes(x.run.seconds))));
    const form = h('form.wf-form', {
      onsubmit: e => {
        e.preventDefault();
        if (found.ready.length) {
          const b = book();
          const fresh = H.pending(b, planZones(), found.ready.map(x => x.run)).ready;
          if (fresh.length) {
            const addedRes = H.add(b, fresh, null);
            const msg = countWord(addedRes.added.length, 'controller run') + ' added';
            if (App.saveWaterFeed(addedRes.book, msg, addedRes.undo)) {
              UI.toast(msg, { label: 'Undo', run: App.undo });
            }
          }
        }
        closeLinkDialog();
      }
    },
      h('h2', 'Controller runs'),
      h('p.ck-muted', 'Runs read from your clocks that are not in your watering records yet.'),
      found.ready.map(runLine),
      found.unlinked.length ? h('p.ck-muted', countWord(found.unlinked.length, 'run') + ' on unlinked stations. Link the station first to add them.') : null,
      h('div.dialog-actions',
        h('button.btn.small', { type: 'button', onclick: closeLinkDialog }, 'Close'),
        found.ready.length ? h('button.btn.primary', { type: 'submit', dataset: { hook: 'ck-add-runs' } }, 'Add ' + countWord(found.ready.length, 'watering')) : null));
    const dlg = h('dialog.dialog.wf-sheet', {
      'aria-label': 'Controller runs',
      oncancel: e => {
        e.preventDefault();
        closeLinkDialog();
      }
    }, form);
    state.linkDialog = dlg;
    document.body.append(dlg);
    dlg.showModal();
  }

  /* ── Clocks tab rendering (desktop & phone) ── */

  function nextScheduledOnClock(clock) {
    let best = null;
    for (const it of clock.items) {
      if (it.station && it.station.next && (!best || it.station.next < best.station.next)) {
        best = it;
      }
    }
    return best;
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

  function clockSummaryCard(clock, selected) {
    const refMs = nowMs();
    let kicker = 'Next';
    let lead = 'No run scheduled';
    let foot = clock.live
      ? (clock.runsToday.length ? 'Today: ' + countWord(clock.runsToday.length, 'run') + ' read' : 'No runs today yet.')
      : 'Stations listed from the plan.';

    if (clock.runningItem) {
      kicker = 'Running';
      lead = clock.runningItem.station.name + ' · ' + WC.formatMins(clock.runningItem.leftMins) + ' left';
    } else if (clock.offline) {
      kicker = 'Offline since';
      lead = clock.offlineSinceMs ? formatShortSlot(clock.offlineSinceMs, refMs) : 'Not heard';
      foot = clock.waiting.length
        ? countWord(clock.waiting.length, 'change') + ' waiting. Runs what it last held on its own.'
        : 'Runs what it last held on its own.';
    } else if (clock.allSuspended && clock.clockSuspend) {
      kicker = 'Suspended';
      lead = 'Until ' + formatShortSlot(clock.clockSuspend.untilSec * 1000, refMs);
    } else if (clock.faultItem) {
      kicker = 'Zone off';
      lead = clock.faultItem.station.name + ' · high current';
    } else {
      const nextItem = nextScheduledOnClock(clock);
      if (nextItem) {
        lead = formatShortSlot(nextItem.station.next * 1000, refMs);
      }
    }

    const selectBtn = h('button.ck-clock-card-btn', {
      type: 'button',
      'aria-pressed': String(selected),
      dataset: { hook: 'ck-clock-card', clock: clock.key },
      onclick: () => {
        state.selectedClockKey = clock.key;
        draw();
      }
    },
      h('div.ck-clock-card-top', h('strong.ck-clock-card-name', clock.name), statusChip(clock.statusKind, clock.statusLabel)),
      h('span.ck-kicker', kicker),
      h('strong.ck-clock-card-lead', lead),
      h('span.ck-muted', foot));

    return h('article.wc-card.ck-clock-card' + (selected ? '.wc-card--selected' : ''), selectBtn);
  }

  function renderClocksTabPhone(clocks, selected) {
    const refMs = nowMs();
    const parts = [];

    if (clocks.length > 1) {
      parts.push(h('nav.ck-pills', { 'aria-label': 'Clocks' },
        clocks.map(c => h('button.ck-pill-btn' + (c.key === selected.key ? '.is-selected' : ''), {
          type: 'button',
          'aria-pressed': String(c.key === selected.key),
          dataset: { hook: 'ck-clock-pill', clock: c.key },
          onclick: () => {
            state.selectedClockKey = c.key;
            draw();
          }
        }, h('strong', c.name), statusChip(c.statusKind, c.statusLabel)))));
    }

    let summaryLine = countWord(selected.items.length, 'station');
    if (selected.offline) {
      summaryLine = (selected.offlineSinceMs ? 'Offline since ' + formatClockTime(selected.offlineSinceMs) + '. ' : 'Offline. ')
        + 'Runs what it last held on its own.';
    } else if (selected.runningItem) {
      summaryLine = selected.runningItem.station.name + ' running · ' + WC.formatMins(selected.runningItem.leftMins) + ' left.';
    } else if (selected.allSuspended && selected.clockSuspend) {
      summaryLine = 'Suspended until ' + formatFullDateTime(selected.clockSuspend.untilSec * 1000) + '.';
    } else if (!selected.live) {
      summaryLine = 'Not connected to Hydrawise on this device.';
    } else if (selected.atMs) {
      summaryLine = countWord(selected.items.length, 'station') + ' · read ' + formatClockTime(selected.atMs) + '.';
    }

    const openBtn = WC.actionKey({
      label: 'Open the clock',
      kind: 'primary',
      fullWidth: true,
      onClick: () => openClockControl(selected, null)
    });
    openBtn.dataset.hook = 'ck-open-clock';

    parts.push(h('section.wc-card.ck-phone-head-card', { dataset: { hook: 'ck-selected-card' } },
      h('div.ck-clock-card-top', h('h3.ck-detail-title', selected.name), statusChip(selected.statusKind, selected.statusLabel)),
      h('p.ck-muted', summaryLine),
      openBtn));

    const waitBlock = waitingCard(selected, true);
    if (waitBlock) {
      parts.push(waitBlock);
    }

    const stationRows = selected.items.map(it => {
      let right = 'No run scheduled';
      if (it.kind === 'run') {
        right = 'Running · ' + WC.formatMins(it.leftMins) + ' left';
      } else if (it.kind === 'sent') {
        right = 'Starting · waiting';
      } else if (it.kind === 'fault') {
        right = 'Off · high current';
      } else if (it.kind === 'susp') {
        right = it.suspend ? 'Until ' + formatWeekday(it.suspend.untilSec * 1000) : 'Suspended';
      } else if (it.kind === 'wait') {
        right = it.waiting.length ? 'Waiting for ' + selected.name : 'Not heard';
      } else if (it.station.next) {
        right = formatShortSlot(it.station.next * 1000, refMs) + (it.station.run ? ' · ' + WC.formatMins(Math.max(1, Math.round(it.station.run / 60))) : '');
      }
      return h('button.ck-phone-station-row', {
        type: 'button',
        dataset: { hook: 'ck-phone-station', station: String(it.station.relay) },
        onclick: () => openClockControl(selected, it.station.id)
      },
        h('strong', it.station.name || ('Station ' + it.station.relay)),
        h('span.ck-muted', right));
    });

    parts.push(h('section.wc-card.ck-phone-stations',
      h('h3.ck-card-title', 'Its stations'),
      stationRows.length ? h('div.ck-phone-station-list', stationRows) : h('p.ck-muted', 'No stations read from this clock.'),
      h('p.ck-muted.ck-phone-note', { dataset: { hook: 'ck-laptop-only-note' } },
        'Run and Suspend are on the clock’s page. Station setup and longest runs are laptop only.')));
    return parts;
  }

  function renderClocksTabDesktop(clocks, selected) {
    const refMs = nowMs();
    const parts = [];
    parts.push(h('div.ck-cards-row', { dataset: { hook: 'ck-clock-cards' } },
      clocks.map(c => clockSummaryCard(c, c.key === selected.key))));

    const subtitleBits = [countWord(selected.items.length, 'station')];
    if (selected.offline && selected.offlineSinceMs) {
      subtitleBits.push('last heard ' + formatClockTime(selected.offlineSinceMs));
    } else if (selected.live && selected.atMs) {
      subtitleBits.push('read ' + formatClockTime(selected.atMs));
    } else if (!selected.live) {
      subtitleBits.push('not connected');
    }

    const openBtn = WC.actionKey({
      label: 'Open the clock',
      kind: 'primary',
      onClick: () => openClockControl(selected, null)
    });
    openBtn.dataset.hook = 'ck-open-clock';

    const offlineNotice = selected.offline
      ? h('div.ck-offline-banner', { dataset: { hook: 'ck-offline-banner' } },
        WC.offlineChip({
          since: selected.offlineSinceMs ? formatShortSlot(selected.offlineSinceMs, refMs) : '',
          waiting: selected.waiting.length
        }),
        h('p.ck-muted', 'It runs what it last held on its own. Nothing shows as sent before the clock reads it back.'))
      : null;

    const tableRows = selected.items.map(it => {
      const zoneLine = it.clash
        ? h('span.ck-warn-text', 'Two planner zones name it')
        : (it.zone ? h('span.ck-muted', 'Zone: ' + it.gardenLabel + ' · ' + it.zone.name) : h('span.ck-muted', 'Not linked'));
      const schedCell = it.station.next
        ? h('td',
          h('strong', it.station.run ? WC.formatMins(Math.max(1, Math.round(it.station.run / 60))) : 'Scheduled'),
          h('div.ck-muted', formatShortSlot(it.station.next * 1000, refMs)))
        : h('td', h('span.ck-muted', it.kind === 'susp' ? 'Suspended' : 'No run scheduled'));

      let maxCell;
      if (it.maxMinutes != null) {
        const maxLabel = it.maxRuns != null ? WC.formatMins(it.maxMinutes) + ' × ' + it.maxRuns + ' runs' : WC.formatMins(it.maxMinutes);
        maxCell = h('strong', { dataset: { hook: 'ck-station-max' } }, maxLabel);
      } else {
        maxCell = h('span.ck-muted', { dataset: { hook: 'ck-station-max-unset' } }, 'Longest run not set');
      }

      const lastNextBits = [];
      if (selected.offline) {
        lastNextBits.push('Not heard today');
      } else if (it.runsToday.length) {
        lastNextBits.push('Ran ' + WC.formatMins(it.todayMins) + ' today');
      }
      if (it.kind === 'run') {
        lastNextBits.push('Running · ' + WC.formatMins(it.leftMins) + ' left');
      } else if (it.kind === 'sent') {
        lastNextBits.push('Waiting for clock');
      } else if (it.kind === 'fault') {
        lastNextBits.push('Off · high current');
      } else if (it.kind === 'susp') {
        lastNextBits.push(it.suspend ? 'Suspended until ' + formatWeekday(it.suspend.untilSec * 1000) : 'Suspended');
      } else if (it.waiting.length) {
        lastNextBits.push(countWord(it.waiting.length, 'change') + ' waiting');
      } else if (!lastNextBits.length) {
        lastNextBits.push(it.station.next ? 'Next ' + formatShortSlot(it.station.next * 1000, refMs) : 'Idle');
      }

      const onClockBtn = h('button.ck-link-btn', {
        type: 'button',
        'aria-label': 'Open ' + (it.station.name || 'Station ' + it.station.relay) + ' on the clock',
        dataset: { hook: 'ck-station-on-clock', station: String(it.station.relay) },
        onclick: () => openClockControl(selected, it.station.id)
      }, 'On the clock ›');

      const linkBtn = selected.live ? h('button.ck-link-btn.ck-link-subtle', {
        type: 'button',
        'aria-label': 'Link planner zone for ' + (it.station.name || 'Station ' + it.station.relay),
        dataset: { hook: 'ck-station-link', station: String(it.station.relay) },
        onclick: () => openLinkStationDialog(selected, it)
      }, it.clash ? 'Fix clash' : (it.zone ? 'Change zone' : 'Link zone')) : null;

      return h('tr', { dataset: { hook: 'ck-station-row', station: String(it.station.relay) } },
        h('td.ck-col-num', String(it.station.relay)),
        h('th', { scope: 'row' },
          h('strong.ck-station-name', it.station.name || ('Station ' + it.station.relay)),
          h('div.ck-station-sub', zoneLine, linkBtn)),
        schedCell,
        h('td', maxCell),
        h('td', h('span.ck-muted', lastNextBits.join(' · '))),
        h('td.ck-col-now', onClockBtn));
    });

    const table = selected.items.length
      ? h('div.ck-table-wrap',
        h('table.ck-table',
          h('thead', h('tr',
            h('th', { scope: 'col' }, 'No.'),
            h('th', { scope: 'col' }, 'Station'),
            h('th', { scope: 'col' }, 'Next run'),
            h('th', { scope: 'col' }, 'Hard maximum'),
            h('th', { scope: 'col' }, 'Last · Next'),
            h('th.ck-col-now', { scope: 'col' }, 'Now'))),
          h('tbody', tableRows)))
      : h('p.ck-muted', 'No stations read from this clock yet.');

    const freeNote = selected.totalSlots
      ? h('p.ck-muted.ck-free-note', 'Stations ' + (selected.items.length + 1) + ' to ' + selected.totalSlots + ' free.')
      : null;

    parts.push(h('section.wc-card.ck-detail-card', { dataset: { hook: 'ck-selected-card' } },
      h('div.ck-detail-head',
        h('div.ck-detail-title-group',
          h('h3.ck-detail-title', selected.name),
          h('span.ck-muted', subtitleBits.join(' · '))),
        openBtn),
      offlineNotice,
      waitingCard(selected, false),
      selected.live ? todayTimeline(selected) : null,
      table,
      freeNote));
    return parts;
  }

  /* ── Shared API passed to js/clockview.js ── */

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
    computeSuspendDays: computeSuspendDays,
    isTestAccount: isTestAccount,
    statusChip: statusChip,
    factRow: factRow,
    waitingCard: waitingCard,
    sendCommand: sendCommand,
    cancelPending: cancelPending,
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
    const refMs = nowMs();
    const { clocks, pendingRuns } = buildClocks();

    if (clocks.length && !clocks.some(c => c.key === state.selectedClockKey)) {
      const offlineFirst = clocks.find(c => c.offline);
      state.selectedClockKey = (offlineFirst || clocks[0]).key;
    }
    const selected = clocks.find(c => c.key === state.selectedClockKey) || null;

    const liveClocks = clocks.filter(c => c.live);
    const onlineCount = liveClocks.filter(c => !c.offline).length;
    const offlineClocks = liveClocks.filter(c => c.offline);
    let summaryText = formatFullDate(refMs) + ' · ' + formatClockTime(refMs);
    if (liveClocks.length) {
      summaryText += ' · ' + onlineCount + ' of ' + liveClocks.length + ' online';
      if (offlineClocks.length) {
        const firstOff = offlineClocks[0];
        summaryText += ' · ' + firstOff.name + ' offline'
          + (firstOff.offlineSinceMs ? ' since ' + formatClockTime(firstOff.offlineSinceMs) : '');
      }
    }

    const headTools = [];
    if (state.ctx && state.ctx.back) {
      headTools.push(state.ctx.back);
    }
    if (hwService() && !hw.off && !isFriendFarm() && state.mode === 'clocks') {
      headTools.push(h('button.btn.small', {
        type: 'button',
        dataset: { hook: 'ck-refresh' },
        onclick: () => load(true)
      }, hw.busy ? 'Reading…' : 'Read again'));
    }

    const header = h('header.wf-dashboard-head.ck-page-head',
      h('div',
        state.ctx ? state.ctx.head : h('div.wf-title', h('h2', 'Water')),
        h('p.frame-figs', { dataset: { hook: 'ck-summary' } }, summaryText)),
      headTools.length ? h('div.wf-line', headTools) : null);

    const waitingRunCount = pendingRuns.ready.length + pendingRuns.unlinked.length;
    const pendingBar = state.mode === 'clocks' && waitingRunCount > 0
      ? h('div.wc-card.ck-runs-bar', { dataset: { hook: 'ck-pending-runs' } },
        h('strong', countWord(waitingRunCount, 'controller run') + ' not in your records'),
        WC.actionKey({ label: 'Review and add', kind: 'primary', onClick: () => openPendingRunsDialog(pendingRuns) }))
      : null;

    const errorBar = hw.error
      ? h('div.wc-card.ck-error-card', { role: 'alert', dataset: { hook: 'ck-error' } },
        h('p.wf-error', hw.error),
        WC.actionKey({ label: 'Read again', kind: 'secondary', onClick: () => load(true) }))
      : null;

    let bodyParts = [];
    if (!selected) {
      if (root.LRFClockView) {
        root.LRFClockView.closeSheet();
      }
      let emptyTitle = 'No irrigation clocks connected yet';
      let emptyCopy = 'Sign in to Cloud sync with a Hydrawise connection to see your clocks, stations and controls here.';
      if (hw.busy) {
        emptyTitle = 'Reading controllers…';
        emptyCopy = 'Checking Hydrawise through your sync service.';
      } else if (hwService() && hw.status && hw.status.configured === false) {
        emptyTitle = 'Hydrawise is not set on this sync service';
        emptyCopy = 'Add your Hydrawise API key to the sync service to read and control your clocks.';
      } else if (isFriendFarm()) {
        emptyTitle = 'Clocks are kept on the owner’s farm';
        emptyCopy = 'A test or friend farm never connects to real irrigation equipment.';
      }
      bodyParts = [
        h('section.wc-card.ck-empty-card', { dataset: { hook: 'ck-empty' } },
          h('h3.ck-card-title', emptyTitle),
          h('p.ck-muted', emptyCopy))
      ];
    } else if (state.mode === 'control' && root.LRFClockView) {
      bodyParts = root.LRFClockView.renderControl(clocks, selected, phone, shared);
    } else {
      if (root.LRFClockView) {
        root.LRFClockView.closeSheet();
      }
      bodyParts = phone
        ? renderClocksTabPhone(clocks, selected)
        : renderClocksTabDesktop(clocks, selected);
    }

    const pageRoot = h('div.ck-page' + (state.mode === 'control' ? '.ck-page--control' : '.ck-page--clocks'),
      { dataset: { hook: 'ck-page', mode: state.mode } },
      header,
      errorBar,
      pendingBar,
      ...bodyParts);

    state.host.replaceChildren(pageRoot);
  }

  function render(host, ctx) {
    state.host = host;
    state.ctx = ctx || null;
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
    closeLinkDialog();
    if (root.LRFClockView) {
      root.LRFClockView.closeSheet();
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
