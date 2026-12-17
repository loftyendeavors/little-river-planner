"""One place for browser checks to read, write, watch or refuse the plan stored in the browser (#597).

Step 2 keeps localStorage ('lrf-next:plan' and 'lrf-next:plan-n') as the working copy and mirrors
each saved plan to IndexedDB ('lrf-next-plan', store 'plan', key 'current'). When step 3 moves the
working copy to IndexedDB, the browser checks switch by updating this helper rather than every check.
"""
import json
import time

PLAN_KEY = 'lrf-next:plan'
COUNT_KEY = 'lrf-next:plan-n'
PLAN_DB = 'lrf-next-plan'
PLAN_STORE = 'plan'
PLAN_RECORD = 'current'

# Async JS function returning the stored plan text (string or null).
READ_TEXT_JS = """(async () => {
  try {
    return localStorage.getItem('lrf-next:plan');
  } catch (_) {
    return null;
  }
})"""

# Async JS function writing the stored plan text (null/undefined removes it).
WRITE_TEXT_JS = """(async (text) => {
  if (text === null || text === undefined) localStorage.removeItem('lrf-next:plan');
  else localStorage.setItem('lrf-next:plan', String(text));
})"""

# Async JS function returning the stored plan count string (or null).
READ_COUNT_JS = """(async () => {
  try {
    return localStorage.getItem('lrf-next:plan-n');
  } catch (_) {
    return null;
  }
})"""

# Async JS function writing both stored plan text and count (each may be null to remove).
WRITE_PLAN_AND_COUNT_JS = """(async ([text, n]) => {
  if (text === null || text === undefined) localStorage.removeItem('lrf-next:plan');
  else localStorage.setItem('lrf-next:plan', String(text));
  if (n === null || n === undefined) localStorage.removeItem('lrf-next:plan-n');
  else localStorage.setItem('lrf-next:plan-n', String(n));
})"""

# Async JS function reading the second copy from IndexedDB ('lrf-next-plan', store 'plan', key 'current')
# without creating the database if it does not exist yet.
READ_COPY_JS = """(async () => {
  try {
    if (!window.indexedDB || typeof indexedDB.open !== 'function') return { exists: false, record: null };
    const names = typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map(d => d.name) : null;
    if (names && !names.includes('lrf-next-plan')) return { exists: false, record: null };
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('lrf-next-plan');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      if (!db.objectStoreNames.contains('plan')) return { exists: true, record: null };
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction('plan', 'readonly');
        const get = tx.objectStore('plan').get('current');
        get.onsuccess = () => resolve(get.result ?? null);
        get.onerror = () => reject(get.error);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
      return { exists: true, record };
    } finally {
      db.close();
    }
  } catch (_) {
    return { exists: false, record: null };
  }
})"""

# Async JS function writing a record ({ n, text, savedAt }) directly to IndexedDB 'lrf-next-plan'.
WRITE_COPY_JS = """(async (record) => {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('lrf-next-plan', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('plan')) req.result.createObjectStore('plan');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('plan', 'readwrite');
      tx.oncomplete = () => resolve(true);
      tx.onerror = tx.onabort = () => reject(tx.error);
      tx.objectStore('plan').put(record, 'current');
    });
  } finally {
    db.close();
  }
})"""


# Async JS function deleting the 'current' record from IndexedDB 'lrf-next-plan' if the database exists.
CLEAR_COPY_JS = """(async () => {
  try {
    if (!window.indexedDB || typeof indexedDB.open !== 'function') return;
    const names = typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map(d => d.name) : null;
    if (names && !names.includes('lrf-next-plan')) return;
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('lrf-next-plan');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      if (!db.objectStoreNames.contains('plan')) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction('plan', 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = tx.onabort = () => reject(tx.error);
        tx.objectStore('plan').delete('current');
      });
    } finally {
      db.close();
    }
  } catch (_) {}
})"""


def read_text(page):
    """Return the stored plan text from the browser, or None."""
    return page.evaluate(f"{READ_TEXT_JS}()")


def read_json(page, safe=False):
    """Return the parsed stored plan dict, or None."""
    text = read_text(page)
    if not text:
        return None
    if not safe:
        return json.loads(text)
    try:
        return json.loads(text)
    except Exception:
        return None


def clear_copy(page):
    """Delete the IndexedDB second copy record if present without creating the database."""
    page.evaluate(f"{CLEAR_COPY_JS}()")


def write_text(page, text, keep_copy=False):
    """Write raw stored plan text (or None to clear). Clears the second copy unless keep_copy is True."""
    page.evaluate(f"text => ({WRITE_TEXT_JS})(text)", text)
    if not keep_copy:
        clear_copy(page)


def write_json(page, data, keep_copy=False):
    """Serialize data as JSON and write it as the stored plan."""
    write_text(page, json.dumps(data), keep_copy=keep_copy)


def read_count(page):
    """Return the stored plan count string, or None."""
    return page.evaluate(f"{READ_COUNT_JS}()")


def write_plan_and_count(page, text, n, keep_copy=False):
    """Write both stored plan text and count (either may be None to remove)."""
    page.evaluate(f"pair => ({WRITE_PLAN_AND_COUNT_JS})(pair)", [text, n])
    if not keep_copy:
        clear_copy(page)


def read_copy(page):
    """Read the IndexedDB second copy: {'exists': bool, 'record': dict | None}."""
    return page.evaluate(f"{READ_COPY_JS}()")


def write_copy(page, record):
    """Write a record ({n, text, savedAt}) directly to the IndexedDB second copy."""
    page.evaluate(f"rec => ({WRITE_COPY_JS})(rec)", record)


def wait_for(page, pred_js, arg=None, timeout=5.0, interval=0.05, raise_on_timeout=False):
    """Poll async JS predicate `(text, arg) => bool` against the stored plan text."""
    deadline = time.monotonic() + timeout
    script = f"async (arg) => {{ const text = await {READ_TEXT_JS}(); return Boolean(await ({pred_js})(text, arg)); }}"
    while True:
        if page.evaluate(script, arg):
            return True
        if time.monotonic() >= deadline:
            if raise_on_timeout:
                raise TimeoutError(f"plan_store.wait_for timed out after {timeout}s")
            return False
        time.sleep(interval)


def wait_for_copy(page, expected_n=None, timeout=5.0, interval=0.05):
    """Wait until the IndexedDB second copy holds a record (optionally with n == expected_n)."""
    deadline = time.monotonic() + timeout
    want = int(expected_n) if expected_n is not None else None
    while True:
        got = read_copy(page)
        rec = got.get('record') if isinstance(got, dict) else None
        if rec and (want is None or rec.get('n') == want):
            return got
        if time.monotonic() >= deadline:
            return got
        time.sleep(interval)


def seed_init_js(text, once_key='put'):
    """Return an init script that seeds stored plan text once per browser session."""
    return (
        "(() => {"
        f" if (!sessionStorage.getItem({json.dumps(once_key)})) {{"
        f" sessionStorage.setItem({json.dumps(once_key)}, '1');"
        f" localStorage.setItem('lrf-next:plan', {json.dumps(text)});"
        " }"
        "})();"
    )


def refuse_js(quota=True):
    """Return a JS function refusing writes to the stored plan until allow_js() restores it."""
    if quota:
        throw_stmt = "const e = new Error('The quota has been exceeded.'); Object.defineProperty(e, 'name', { value: 'QuotaExceededError' }); throw e;"
    else:
        throw_stmt = "throw new Error('QuotaExceededError');"
    return (
        "() => {"
        " const real = window.__lrfPlanStoreRealSet || Storage.prototype.setItem;"
        " window.__lrfPlanStoreRealSet = real;"
        " Storage.prototype.setItem = function (key, value) {"
        f" if (key === 'lrf-next:plan') {{ {throw_stmt} }}"
        " return real.call(this, key, value);"
        " };"
        "}"
    )


def allow_js():
    """Return a JS function restoring writes to the stored plan after refuse_js()."""
    return "() => { if (window.__lrfPlanStoreRealSet) Storage.prototype.setItem = window.__lrfPlanStoreRealSet; }"


def refuse_init_js(when=None):
    """Return an init script refusing writes to the stored plan (optionally gated by JS expression `when`)."""
    guard = f"({when}) && " if when else ""
    return (
        "(() => {"
        " const set = Storage.prototype.setItem;"
        " Storage.prototype.setItem = function (k, v) {"
        f" if ({guard}k === 'lrf-next:plan') throw new DOMException('full', 'QuotaExceededError');"
        " return set.call(this, k, v);"
        " };"
        "})();"
    )


def watch_write_snippet(body_js):
    """Return a JS statement snippet running `body_js` immediately after the stored plan is written."""
    return (
        "const __lrfWatchSet = Storage.prototype.setItem;"
        " Storage.prototype.setItem = function (k, v) {"
        " const r = __lrfWatchSet.call(this, k, v);"
        f" if (this === localStorage && k === 'lrf-next:plan') {{ {body_js} }}"
        " return r;"
        " };"
    )


def fault_copy_db_init_js(mode):
    """Return an init script simulating a missing, refusing, blocked or hanging lrf-next-plan database."""
    return (
        "(() => {"
        f" const mode = {json.dumps(mode)};"
        " if (mode === 'missing') { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); return; }"
        " if (!window.indexedDB || typeof indexedDB.open !== 'function') return;"
        " const realOpen = indexedDB.open.bind(indexedDB);"
        " indexedDB.open = function (name, ...rest) {"
        " if (name !== 'lrf-next-plan') return realOpen(name, ...rest);"
        " if (mode === 'throw') throw new DOMException('The operation is insecure.', 'SecurityError');"
        " const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };"
        " if (mode === 'refuse') setTimeout(() => { req.error = new DOMException('Refused', 'UnknownError'); if (req.onerror) req.onerror({ target: req }); }, 0);"
        " else if (mode === 'blocked') setTimeout(() => { if (req.onblocked) req.onblocked({ target: req }); }, 0);"
        " return req;"
        " };"
        "})();"
    )
