"""Deliberate faults for preview 0.30: each is put into a copy, and a named check must fail.
usage: python3 -I mutate_plain.py <app> <scratch> <tests-dir> <repo> [page | worker | list] [words…]     env FROM=, TO= to run a part
page: against plain_check.py (half a minute each). worker: against tools/sync_worker_test.mjs and sync_client_test.mjs, on a copy of the repo's tools and worker (seconds each). list: how many faults there are of each kind, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests, repo = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "page"; words = [w.lower() for w in sys.argv[6:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += "\ntimed out"
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err
SV, SE, SY = "js/sowview.js", "js/seeds.js", "js/sync.js"
PAGE = [
 ("the week's dates run a day too far", SV, "const span = (a, names) => { const x = d(a), y = d(plus(a, 6));", "const span = (a, names) => { const x = d(a), y = d(plus(a, 7));"),
 ("the sheet prints this week whatever week is listed", SV, "else if (act === 'print') root.LRFPrint.open('week', { week: ui.week });", "else if (act === 'print') root.LRFPrint.open('week', { week: T.monday(App.today()) });"),
 ("the page opens on the week, not on today", SV, "arrive = null; ui.week = week; ui.day = week === T.monday(now) ? now : null;", "arrive = null; ui.week = week; ui.day = null;"),
 ("a press on a day shows the whole week still", SV, "    else if (act === 'go' || act === 'day') viewDay(el.dataset.day);", "    else if (act === 'go' || act === 'day') show(null, T.monday(el.dataset.day));"),
 ("Gradually is the total held on demand", "js/things.js", "const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };", "const PATTERN = { spread: 'Gradually', once: 'Clear', weekly: 'On demand' };"),
 ("the one press moves what would change a date too", "js/cropcheck.js", "const made = App.auditStudy(), rows = made.rows, choices = Object.fromEntries(rows.map(r => [r.key, r.choice]));\n      let view", "const made = App.auditStudy(), rows = made.rows, choices = Object.fromEntries(rows.map(r => [r.key, r.take ? 'take' : 'follow']));\n      let view"),
 ("the one press does it without asking", "js/cropcheck.js", "      if (!ok) return false;\n      return !!(await App.auditApply(rows, choices));", "      return !!(await App.auditApply(rows, choices));"),
 ("the one press never checks that nothing changes", "js/cropcheck.js", "const quiet = v => !v.harvest && !v.sowing && !v.yields.length && !v.ground.length && !v.fresh.length && !v.crops.length && Math.abs(v.worth[1] - v.worth[0]) < 0.005;", "const quiet = v => true;"),
 ("the window lists every group again", "js/cropcheck.js", "shown = () => (view.all ? rows : rows.filter(differs)),", "shown = () => rows,"),
 ("the window opens by kind of figure", "js/cropcheck.js", "const auView = { by: 'crop', all: false };", "const auView = { by: 'kind', all: false };"),
 ("the crops in the window are in no order", "js/cropcheck.js", "for (const [title, mine] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {", "for (const [title, mine] of [...groups].reverse()) {"),
 ("the tick that shows the rest does nothing", "js/cropcheck.js", "onchange: e => { view.all = e.target.checked; fill(); } }), h('span', `Also show", "onchange: e => { view.all = e.target.checked; } }), h('span', `Also show"),
 ("Add on Seed has no way in from a page", "js/seedpage.js", "choice('sdAddLink', 'A variety, from its page',", "choice('sdAddPage', 'A variety, from its page',"),
 ("the older sync service is taken as able to read links", SE, "return !c ? 'none' : c.v >= 2 ? 'cloud' : 'cloud-old'; }", "return !c ? 'none' : 'cloud'; }"),
 ("Cloud sync is used though his own service is set", SE, "function linkHow() { const own = ownService(); if (Reader.serviceBase(own.base) && own.key.trim()) return 'own'; const c", "function linkHow() { const own = ownService(); if (false) return 'own'; const c"),
 ("the reader is handed his own (empty) service, not the cloud's", SE, "return how === 'cloud' ? { base: c.base, key: c.key } : ownService(); }", "return ownService(); }"),
 ("the fetch service of his own cannot be reached any more", SE, "h('button.btn.quiet.small', { type: 'button', id: 'sdSettings', dataset: { hook: 'seeds-fetch-own' }, onclick: () => openSettings() },", "h('button.btn.quiet.small', { type: 'button', id: 'sdSettings', dataset: { hook: 'seeds-fetch-own' } },"),
 # projected revenue everywhere: the old words put back on a screen, caught by the line that reads the new ones
 ("words: the quiet move's window says the season stays at again", "js/cropcheck.js", "no dollar changes (projected revenue stays at ${money(view.worth[0])})", "no dollar changes (the season stays at ${money(view.worth[0])})"),
]
WORKER = [
 ("a supplier page is read for anyone", "worker/lrf-plan-sync.js", "      const left = await tokenLeft(scope, viaKey ? 'Bearer ' + viaKey : request.headers.get('authorization'), now);\n      if (!left) return json(401, { error: 'signin' }, origin);", "      const left = scope.path === '/fetch' ? 1e9 : await tokenLeft(scope, viaKey ? 'Bearer ' + viaKey : request.headers.get('authorization'), now);\n      if (!left) return json(401, { error: 'signin' }, origin);"),
 ("the reader's header opens everything", "worker/lrf-plan-sync.js", "const viaKey = scope.path === '/fetch' && !request.headers.get('authorization') ? request.headers.get('x-lrf-key') : null;", "const viaKey = !request.headers.get('authorization') ? request.headers.get('x-lrf-key') : null;"),
 ("any site is fetched", "worker/lrf-plan-sync.js", "if (!onList(u, sites)) return { status: 403,", "if (false) return { status: 403,"),
 ("a plain http address is fetched", "worker/lrf-plan-sync.js", "if (u.protocol !== 'https:' || u.username", "if (u.username"),
 ("a picture is handed back as a page", "worker/lrf-plan-sync.js", "if (image ? !RASTER.test(media) : !/^(text\\/html|application\\/xhtml\\+xml|application\\/json|text\\/plain)$/.test(media)) {", "if (false) {"),
 ("the final address is not said", "worker/lrf-plan-sync.js", "'content-type': result.type, 'x-lrf-final-url': result.final } });", "'content-type': result.type } });"),
 ("the service still says it is version 1", "worker/lrf-plan-sync.js", "const VERSION = 3;", "const VERSION = 1;"),
 ("extra sites are ignored", "worker/lrf-plan-sync.js", "return [...SITES, ...extra];", "return [...SITES];"),
 ("the browser may not send the reader's header", "worker/lrf-plan-sync.js", "x-lrf-base, x-lrf-key, x-lrf-meta,", "x-lrf-base, x-lrf-meta,"),
 ("the client hands the reader its passphrase-less token to nobody", "js/sync.js", "const linkService = () => (configured() && cfg.token ? { base: cfg.url, key: cfg.token, v: cfg.v || 0 } : null);", "const linkService = () => null;"),
 ("the client never notes the service's version", "js/sync.js", "      if (v && v !== cfg.v) keep({ v });\n", ""),
 ("Scout's AI is offered whenever sync is set up", "js/sync.js", "riverEnabled: () => configured() && !!st.river && st.river === cfg.url", "riverEnabled: () => configured()"),
 ("Scout's AI is still offered after moving to another service", "js/sync.js", "st.chefOrigin = ''; st.river = ''; cfg = {};", "st.chefOrigin = ''; if (st.river) st.river = at; cfg = {};"),
 ("an old service's late answer offers its AI under the new address", "js/sync.js", "remote?.river === true && from === cfg.url ? from", "remote?.river === true ? cfg.url"),
 ("Scout's AI answers for a friend's farm", "worker/lrf-plan-sync.js", "if (path === '/river' && url.pathname === '/river'", "if (path === '/river'"),
 ("Scout takes a topic that is not on its list", "worker/lrf-plan-sync.js", "if (!SCOUT.topics.includes(reply?.topic) || ['action'", "if (['action'"),
 ("Scout passes on an answer of any length", "worker/lrf-plan-sync.js", "return reply.answer.length > 480 ? { why:'long' } : { reply };", "return { reply };"),
 ("a record may carry a field that is not on Scout's list", "worker/lrf-plan-sync.js", "Object.hasOwn(fields, k) && fields[k](x)", "(!Object.hasOwn(fields, k) || fields[k](x))"),
 ("a dollar figure can ride in a permitted field", "worker/lrf-plan-sync.js", "&& !/[$€£@]|https?:/i.test(v)", ""),
 ("a count that only matches a day passes as that day", "worker/lrf-plan-sync.js", "(?:' + TH + '|' + ENDS + '))?)' + YEAR", "(?:' + TH + '|))?)' + YEAR"),
 ("a date set with a narrow space is not read", "worker/lrf-plan-sync.js", ".replace(/[\\u00a0\\u2000-\\u200a\\u202f]/g, ' ')", ""),
 ("a day-first date is not read", "worker/lrf-plan-sync.js", "(m, d, mo, y) => (mo === 'may' ? m :", "(m, d, mo, y) => (true ? m :"),
 ("a follow-up may carry something that is not on Scout's list", "worker/lrf-plan-sync.js", ".some(k => !['text','today','reads','last','older','before','open'].includes(k))", ".some(k => ['plan','history'].includes(k))"),
 ("an earlier question of any length goes to Scout's AI", "worker/lrf-plan-sync.js", "before: list(some(ASKED), 2)", "before: list(some(1e4), 2)"),
 ("any number of earlier questions goes to Scout's AI", "worker/lrf-plan-sync.js", "before: list(some(ASKED), 2)", "before: list(some(ASKED), 9)"),
 ("the name of what is open may be anything", "worker/lrf-plan-sync.js", "open: some(80)", "open: () => true"),
 ("Scout's AI never sees what a follow-up is about", "worker/lrf-plan-sync.js", "...(input.before?.length ? { before:input.before } : {}), ", ""),
 ("Scout takes 'may' for a month", "worker/lrf-plan-sync.js", "(m, d, mo, y) => (mo === 'may' ? m :", "(m, d, mo, y) => (false ? m :"),
 ("four digits after a day pass as its year", "worker/lrf-plan-sync.js", "if (y) out.push(/^20/", "if (false) out.push(/^20/"),
 ("only the first day of a range is checked", "worker/lrf-plan-sync.js", "(said.match(/\\d+/g) || []).forEach(d =>", "(said.match(/\\d+/g) || []).slice(0, 1).forEach(d =>"),
 ("with no credits Scout goes quiet", "worker/lrf-plan-sync.js", "got = await askOlder(env.RIVER_AI, rules, asked, last);", ""),
 ("Scout's refusal is taken to the other AI", "worker/lrf-plan-sync.js", "return { refused:true };", "return { why:'stopped' };"),
 ("a cut-off reply is read as whole", "worker/lrf-plan-sync.js", "if (result.stop_reason !== 'end_turn') return", "if (false) return"),
 ("Scout's questions are logged at the gateway", "worker/lrf-plan-sync.js", "collectLog:false", "collectLog:true"),
 ("Scout waits on a slow Sonnet for ever", "worker/lrf-plan-sync.js", "const WAIT = 20000;", "const WAIT = 200000;"),
 ("the words of an error leave the service", "worker/lrf-plan-sync.js", "('error ' + (words.match(/\\b\\d{3,5}\\b/) || [''])[0]).trim()", "words"),
 ("Scout passes on a figure that is in no record", "worker/lrf-plan-sync.js", "if (held.length)", "if (false)"),
 ("two devices can both take Scout's last question of the day", "worker/lrf-plan-sync.js", "JSON.stringify(turn.keep), { onlyIf })", "JSON.stringify(turn.keep))"),
 ("a friend's farm can have its clips written down", "worker/lrf-plan-sync.js", "if (path === '/listen' && url.pathname === '/listen'", "if (path === '/listen'"),
 ("a clip of any kind goes to the AI", "worker/lrf-plan-sync.js", "return fail(415);", "void 0;"),
 ("spoken clips are not counted in the day's limit", "worker/lrf-plan-sync.js", "    const taken = await scoutCall(bucket, now);\n    if (taken) return fail(taken);\n    const bytes", "    const bytes"),
 ("a clip is kept", "worker/lrf-plan-sync.js", "    const bytes = new Uint8Array(clip);", "    await bucket.put('heard/' + now, clip);\n    const bytes = new Uint8Array(clip);"),
 ("a long sentence is cut short without a word", "worker/lrf-plan-sync.js", "return text.length > 480 ? fail(422) : json(200, { text }, origin);", "return json(200, { text:text.slice(0, 480) }, origin);"),
 ("a friend's farm can have Scout speak", "worker/lrf-plan-sync.js", "if (path === '/say' && url.pathname === '/say'", "if (path === '/say'"),
 ("a price is said aloud", "worker/lrf-plan-sync.js", " || /[$€£@]|https?:/i.test(text)) return fail(400);", ") return fail(400);"),
 ("Scout speaks in another voice than the film's", "worker/lrf-plan-sync.js", "id:'pp21kgdBvMyqnWg2wM1C'", "id:'JBFqnCBsd6RMkjVDRZzb'"),
 ("what Scout says is not counted", "worker/lrf-plan-sync.js", "takeOfDay(bucket, 'river/say/' + day, text.length, VOICE.CHARS),", "0,"),
 ("after the voice's last reply of the day more are still asked for", "worker/lrf-plan-sync.js", "if (taken === 429) voiceSpent = day;", ""),
 ("the voice stays shut the next day", "worker/lrf-plan-sync.js", "if (voiceSpent === day) return fail(429);", "if (voiceSpent) return fail(429);"),
 ("the grower waits on a slow voice for ever", "worker/lrf-plan-sync.js", "  WAIT:4000,", "  WAIT:40000,"),
 ("an error page is played as Scout's voice", "worker/lrf-plan-sync.js", "return sound?.ok && /^audio\\//.test(sound.headers.get('content-type') || '') ? sound : null;", "return sound;"),
 ("a friend's farm picks Scout's voice", "worker/lrf-plan-sync.js", "if (path === '/voice' && url.pathname === '/voice'", "if (path === '/voice'"),
 ("any site picks Scout's voice", "worker/lrf-plan-sync.js", "url.pathname === '/voice' && method === 'POST' && PLANNERS.includes(origin))", "url.pathname === '/voice' && method === 'POST')"),
 ("a voice that is not on the list is kept", "worker/lrf-plan-sync.js", "Object.keys(input).length !== 1 || !Object.hasOwn(VOICE.LIST, input.voice)) return fail(400);", "Object.keys(input).length !== 1) return fail(400);"),
 ("a sample that fails is said in another voice", "worker/lrf-plan-sync.js", "if (voice) return voiced(env, VOICE.LIST[voice], text, VOICE.SAMPLE);", "if (voice) return (await voiced(env, VOICE.LIST[voice], text, VOICE.SAMPLE)) || voiced(env, VOICE.LIST[VOICE.FIRST], text, VOICE.WAIT);"),
 ("a kept voice that fails leaves Scout silent", "worker/lrf-plan-sync.js", "|| (own === VOICE.FIRST ? null : voiced(env, VOICE.LIST[VOICE.FIRST], text, VOICE.WAIT));", ";"),
 ("a friend's farm gets a ticket to the listener", "worker/lrf-plan-sync.js", "if (path === '/hear' && url.pathname === '/hear'", "if (path === '/hear'"),
 ("a ticket is not checked against the passphrase", "worker/lrf-plan-sync.js", " || !(await same(m[4], await sign(scope.key, m[1])))) return refuse(401);", ") return refuse(401);"),
 ("a ticket never ends", "worker/lrf-plan-sync.js", "if (!m || +m[2] <= now || ", "if (!m || "),
 ("a ticket opens more than one line", "worker/lrf-plan-sync.js", "if (kept.used.some(u => u[0] === m[3])) return 401;", ""),
 ("a ticket works again after midnight", "worker/lrf-plan-sync.js", "'river/hear/' + utcDay(+m[2])", "'river/hear/' + utcDay(now)"),
 ("used tickets pile up", "worker/lrf-plan-sync.js", "...kept.used.filter(u => u[1] > now)", "...kept.used"),
 ("live lines have no limit", "worker/lrf-plan-sync.js", "return kept.n >= VOICE.LINES ? 429 :", "return false ? 429 :"),
 ("another site can open the live line", "worker/lrf-plan-sync.js", "request.method === 'GET' && PLANNERS.includes(origin) && /^websocket$/i", "request.method === 'GET' && /^websocket$/i"),
 ("a line stays open after he has gone", "worker/lrf-plan-sync.js", "for (const gone of ['close', 'error']) ws.addEventListener(gone, () => end());", ""),
 ("a line has no time limit", "worker/lrf-plan-sync.js", "setTimeout(() => end({ done:true, cut:true }), VOICE.OPEN)", "setTimeout(() => {}, VOICE.OPEN)"),
 ("words cut off by the clock pass for a finished sentence", "worker/lrf-plan-sync.js", "end({ done:true, cut:true })", "end({ done:true })"),
 ("a listener that drops passes for a finished sentence", "worker/lrf-plan-sync.js", "ws.addEventListener(gone, () => end())", "ws.addEventListener(gone, () => end({ done:true }))"),
 ("the line ends before anything was said", "worker/lrf-plan-sync.js", "if (said) end({ done:true });", "end({ done:true });"),
 ("the early sign is taken for the end", "worker/lrf-plan-sync.js", "tell({ soon:true })", "end({ done:true })"),
 ("sound without end is taken", "worker/lrf-plan-sync.js", " || (bytes += data.byteLength) > VOICE.SOUND) return end();", ") return end();"),
 ("the page can give the listener orders", "worker/lrf-plan-sync.js", "if (!(data instanceof ArrayBuffer) || ", "if ("),
 ("his voice is used for training", "worker/lrf-plan-sync.js", "mip_opt_out:'true'", "mip_opt_out:'false'"),
 ("a device that left still hands out its sign-in", "js/sync.js", "const linkService = () => (configured() && cfg.token ?", "const linkService = () => (cfg.token || true ?"),
 ("variety fetch: kind=image bypasses the site allowlist", "worker/lrf-variety-fetch.js", "if (!onList(u, sites))", "if (!image && !onList(u, sites))"),
 ("variety fetch: trailing-dot host bypasses publicURL", "worker/lrf-variety-fetch.js", "host.endsWith('.') || !host.includes('.')", "!host.includes('.')"),
 ("variety fetch: image/svg+xml is relayed", "worker/lrf-variety-fetch.js", "const RASTER = /^image\\/(jpeg|jpg|png|webp|avif|gif)$/;", "const RASTER = /^image\\//;"),
 ("variety fetch: 3xx without Location loops instead of ending", "worker/lrf-variety-fetch.js", "if (!loc) {", "if (false) {"),
 ("variety fetch: chunked body buffers whole response instead of streaming cap", "worker/lrf-variety-fetch.js", "const body = await readCapped(response, limit);", "const raw = await response.arrayBuffer(); const body = raw.byteLength > limit ? null : raw;"),
 ("plan sync: kind=image bypasses the site allowlist", "worker/lrf-plan-sync.js", "if (!onList(u, sites)) return { status: 403,", "if (!image && !onList(u, sites)) return { status: 403,"),
 ("plan sync: trailing-dot host bypasses publicURL", "worker/lrf-plan-sync.js", "host.endsWith('.') || !host.includes('.')", "!host.includes('.')"),
 ("plan sync: image/svg+xml is relayed", "worker/lrf-plan-sync.js", "const RASTER = /^image\\/(jpeg|jpg|png|webp|avif|gif)$/;", "const RASTER = /^image\\//;"),
 ("plan sync: 3xx without Location loops instead of ending", "worker/lrf-plan-sync.js", "if (!loc) {", "if (false) {"),
 ("plan sync: chunked body buffers whole response instead of streaming cap", "worker/lrf-plan-sync.js", "const body = await readCapped(response, limit);", "const raw = await response.arrayBuffer(); const body = raw.byteLength > limit ? null : raw;"),
]
if mode == "list": print(json.dumps({"worker": len(WORKER), "page": len(PAGE)})); sys.exit(0)
faults = PAGE if mode == "page" else WORKER
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant"; caught, missed, broken = [], [], []
for name, rel, old, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    if mode == "page":
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    else:
        copy.mkdir(parents=True); shutil.copytree(repo / "tools", copy / "tools"); shutil.copytree(repo / "worker", copy / "worker"); shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(old) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(old)} times", flush=True); continue
        f.write_text(s.replace(old, new), encoding="utf-8")
    if mode == "page":
        out = alone([sys.executable, "-I", str(tests / "plain_check.py"), str(copy), str(scratch / "mutant-shots")], 300, env={**os.environ, "STOP_AT_FAIL": "1"})[0]
        try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
        except Exception: names = []; ran = False
    else:
        out = subprocess.run(["node", "tools/worker_test.mjs"], cwd=copy, capture_output=True, text=True, timeout=120).stdout + subprocess.run(["node", "tools/sync_worker_test.mjs"], cwd=copy, capture_output=True, text=True, timeout=120).stdout + subprocess.run(["node", "tools/sync_client_test.mjs", str(copy / "js"), str(app.parent / "old" / "js")], cwd=copy, capture_output=True, text=True, timeout=120).stdout
        names = [l[5:85] for l in out.splitlines() if l.startswith("FAIL ") and "the test ran to its end" not in l]; ran = len([l for l in out.splitlines() if l.endswith(" passed") and l.split()[1:2] == ["of"]]) == 3 and "the test ran to its end" not in out   # all three tests ended with their count
    if name is None and mode != "page" and names:   # these two print a failing line with its figures after its name, so the lines of two runs cannot be matched by name
        print("with no fault in it the tests already fail: nothing can be shown to be caught: " + "; ".join(names)[:500], flush=True); already = None; continue
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:170] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
