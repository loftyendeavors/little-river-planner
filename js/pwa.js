/* Little River Farm Planner — keeps a copy of the app in the browser so it opens with no connection. */
(function () {
  'use strict';
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && !local)) return;
  const WAIT_MS = 5000;
  // A copy already in charge of this page means a later change of copy is an update: say so, and let the grower choose when to reload.
  let hadCopy = !!navigator.serviceWorker.controller;
  let registration = null;
  let reloading = false;
  let didReload = false;
  let reloadTimer = null;
  let cleanup = null;

  function finishReload() {
    if (didReload) return;
    didReload = true;
    if (reloadTimer !== null) {
      clearTimeout(reloadTimer);
      reloadTimer = null;
    }
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
    location.reload();
  }

  function pendingWorker(reg, prev) {
    if (reg.installing) return reg.installing;
    if (reg.waiting) return reg.waiting;
    const ctrl = navigator.serviceWorker.controller;
    if (ctrl && ctrl !== prev && ctrl.state === 'activating') return ctrl;
    if (reg.active && reg.active !== prev && reg.active.state === 'activating') return reg.active;
    return null;
  }

  function hasNewerActive(reg, prev) {
    const ctrl = navigator.serviceWorker.controller;
    if (ctrl && ctrl !== prev && ctrl.state === 'activated') return true;
    return !!reg.active && reg.active !== prev && reg.active.state === 'activated';
  }

  async function reloadNewest() {
    if (reloading) return;
    reloading = true;
    if (navigator.onLine === false) {
      finishReload();
      return;
    }
    const prevCtrl = navigator.serviceWorker.controller;
    reloadTimer = setTimeout(finishReload, WAIT_MS);
    try {
      const reg = registration || await navigator.serviceWorker.getRegistration();
      if (didReload) return;
      if (!reg) {
        finishReload();
        return;
      }
      const prev = prevCtrl || reg.active || null;
      const watched = new WeakSet();
      const watchWorker = worker => {
        if (!worker || watched.has(worker)) return;
        watched.add(worker);
        const checkState = () => {
          if (didReload) return;
          if (hasNewerActive(reg, prev)) {
            finishReload();
            return;
          }
          if (worker.state === 'redundant') {
            const next = pendingWorker(reg, prev);
            if (next) {
              watchWorker(next);
            } else {
              finishReload();
            }
          }
        };
        worker.addEventListener('statechange', checkState);
        checkState();
      };
      const onUpdateFound = () => watchWorker(reg.installing);
      reg.addEventListener('updatefound', onUpdateFound);
      cleanup = () => reg.removeEventListener('updatefound', onUpdateFound);
      watchWorker(pendingWorker(reg, prev));
      try {
        await reg.update();
      } catch (_) {
        finishReload();
        return;
      }
      if (didReload) return;
      if (hasNewerActive(reg, prev)) {
        finishReload();
        return;
      }
      const pending = pendingWorker(reg, prev);
      if (!pending) {
        finishReload();
        return;
      }
      watchWorker(pending);
    } catch (_) {
      finishReload();
    }
  }

  window.LRFPwa = { reload: reloadNewest, reloading: () => reloading };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) {
      const ctrl = navigator.serviceWorker.controller;
      if (ctrl && ctrl.state === 'activating') {
        ctrl.addEventListener('statechange', () => {
          if (ctrl.state === 'activated' || ctrl.state === 'redundant') finishReload();
        });
        return;
      }
      finishReload();
      return;
    }
    if (!hadCopy) {
      hadCopy = true;
      return;
    }
    if (window.LRFUI) {
      window.LRFUI.toast('A newer version of the planner is ready.', { label: 'Reload', run: reloadNewest });
    }
    const note = document.getElementById('buildNote');
    if (note && !note.dataset.newer) {
      note.dataset.newer = '1';
      note.prepend('A newer version is ready: reload the page to use it. ');
    }
    if (window.LRFChanges) {
      window.LRFChanges.ready(reloadNewest);
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      registration = reg;
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    }).catch(() => { /* the app still works online */ });
  });
})();
