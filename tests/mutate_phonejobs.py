"""Deliberate faults for the page of the next seven days' jobs (js/farmday.js, and /farmday in worker/lrf-plan-sync.js): what must never be on it or be told to
a stranger, and that it says what Today says. Each is put into a copy, and a line of phonejobs_test.cjs, tools/sync_worker_test.mjs (node) or
phonejobs_check.py or phoneswitch_check.py (page) must then fail that passed before.
usage: python3 -I mutate_phonejobs.py <app> <scratch> <tests-dir> <repo> [node | page | list] [words...]      FROM=0 TO=9 in front runs a part
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, repo = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
F, W, S, P, J = "js/farmday.js", "worker/lrf-plan-sync.js", "js/sowview.js", "js/pestsay.js", "js/phonejobs.js"
NODE = [
 ("whatever a job carries goes with it", F, "return { name: words(job.name", "return { ...job, name: words(job.name"),
 ("whatever a day carries goes with it", F, "({ day: d.day, ...", "({ ...d, day: d.day, ..."),
 ("a job that is not late says when it was due", F, "...(job.state === 'late' ? { since", "...(job.since ? { since"),
 ("a line may be longer than the service takes", F, "text.length <= most ? text", "text ? text"),
 ("what stands in place of an hour goes", F, "...(HOUR.test(d.out) ? { out: d.out } : {}), jobs:", "...(d.out ? { out: d.out } : {}), jobs:"),
 ("what stands in place of a roof goes", F, "typeof job.inside === 'boolean' ? {", "job.inside ? {"),
 ("the service takes words for an hour", W, "('out' in d && !isHour(d.out))", "false"),
 ("the service takes words for a roof", W, "('inside' in job && typeof job.inside !== 'boolean')", "false"),
 ("a page of six days is made", F, "days.length !== DAYS || ", ""),
 ("the service keeps what else a job holds", W, "jobs.push({ name, n, unit", "jobs.push({ ...job, name, n, unit"),
 ("the service keeps what else a day holds", W, "days.push({ day: d.day, ...", "days.push({ ...d, day: d.day, ..."),
 ("the service keeps what else the page holds", W, "return { v: raw.v, made: new Date(Math.min(", "return { ...raw, v: raw.v, made: new Date(Math.min("),
 ("any key of the right shape opens it", W, "right = typeof hash === 'string' && await same(hash, await farmdayHash(given[1]));", "right = typeof hash === 'string';"),
 ("its key opens what the sign-in opens", W, "async function tokenLeft(scope, header, now) {", "async function tokenLeft(scope, header, now) {\n  if (FARMDAY_TOKEN.test(header || '')) return 3600;"),
 ("its key is taken from the address", W, "FARMDAY_TOKEN.exec(request.headers.get('authorization') || '')", "FARMDAY_TOKEN.exec(request.headers.get('authorization') || 'Bearer ' + new URL(request.url).searchParams.get('key'))"),
 ("its key is kept in the clear", W, "JSON.stringify({ hash: await farmdayHash(key), made: at })", "JSON.stringify({ key, hash: await farmdayHash(key), made: at })"),
 ("another website is answered", W, "if (origin && origin !== 'https://claude.ai' && origin !== 'https://claude.com') return say(403", "if (false) return say(403"),
 ("it is given without its page being asked for by POST", W, "if (request.method !== 'POST') return say(405", "if (false) return say(405"),
 ("turned off, its key still opens", W, "    await bucket.delete(FARMDAY.key);   // first", "    // first"),
 ("turned off, the page stays", W, "    await bucket.delete(FARMDAY.record);\n    return json(200, { ok: true }, origin);", "    return json(200, { ok: true }, origin);"),
 ("a new key opens a page from before it was turned off", W, "if (!(await bucket.head(FARMDAY.key))) await bucket.delete(FARMDAY.record);", ""),
 ("a page on its way while it is turned off is left lying", W, "if (!(await bucket.head(FARMDAY.key))) { await bucket.delete(FARMDAY.record); return", "if (false) { return"),
 ("an older plan's page takes the place of a newer one's", W, "if (!plan || plan.etag !== base) return json(412, { error: 'changed', plan: stamp(plan) }, origin);\n    // a page from an older", "// a page from an older"),
 ("an older planner writes over a newer one's page", W, "(metaOf(there).v || 0) > page.v", "false"),
 ("a clock that runs ahead makes a page look new", W, "Math.min(Date.parse(raw.made), now * 1000)", "Date.parse(raw.made)"),
 ("a refusal names a sign-in", W, "{ 'www-authenticate': 'Bearer' }", "{ 'www-authenticate': 'Bearer resource_metadata=\"https://s.example/\"' }"),
 ("asked for one day it gives all seven", W, "page = day ? farmdayShort(whole, day) : whole", "page = whole"),
 ("asked for what is no day it makes something up", W, "if (day !== undefined && !isDay(day))", "if (false && !isDay(day))"),
 ("a job of an earlier day is lost when a later one is asked for", W, "const left = page.days.filter(d => d.day < day)", "const left = page.days.filter(() => false)"),
 ("a job is late the day after though its last day is ahead", W, "due && due < day ?", "due ?"),
 ("a job with no last day is late the day after", W, "due && due < day ?", "due < day ?"),
 ("yesterday's picks are still to be picked", W, "d.jobs.filter(j => 'due' in j || j.state === 'late')", "d.jobs"),
 ("the service takes words for a last day", W, "('due' in job && !(job.state === 'todo' && (job.due === '' || isDay(job.due))))", "false"),
 ("of a long list what has an hour is cut off", W, "[...all.filter(j => j.by), ...late.slice(0, 8), ...rest, ...late.slice(8)]", "[...late.slice(0, 8), ...rest, ...late.slice(8), ...all.filter(j => j.by)]"),
 ("late jobs leave no room for the others", W, "...late.slice(0, 8), ...rest, ...late.slice(8)", "...late, ...rest"),
 ("a planner is not told that it is on", W, "...(day ? { farmday: true } : {}), ", ""),
 ("its tool does not say that it only reads", W, "readOnlyHint: true", "readOnlyHint: false"),
]
PAGE = [
 ("a live tray says which kitchen it is for", F, "t.id === 'live' ? 'Live trays' : ", ""),
 ("a kitchen to be told of a failed crop is named", F, ".filter(t => !t.tells)", ""),
 ("how a clock is to be set goes", F, "|| (t.from && !WORK.test(t.from.key))", ""),
 ("a job somebody typed loses its words", F, "t.kind === 'season' || (t.from", "true || (t.from"),
 ("a job somebody typed goes with its note", F, "name: called(t), place", "name: called(t) + (t.note || ''), place"),
 ("a pick says who asked for it", F, "Sheet.where(x), x.waits", "Sheet.where(x) + x.kitchens.map(k => k.name).join(' '), x.waits"),
 ("a request nobody has answered sets the hour", F, "['reserved', 'final'].includes(o.state) && ", ""),
 ("a To do in a sprayed bed goes without its hours", F, "t.done ? '' : root.LRFPestSay.keepOut(beds, day)", "''"),
 ("a To do that names only its house goes without its hours", F, "...plan.beds.filter(b => b.gardenId === id)", ""),
 ("a To do in the bed beside a sprayed one has its hours", F, "beds = bed ? [bed] : id ?", "beds = id ?"),
 ("a sowing says where its plants will go", F, "root.LRFApp.nurseryWord('Nursery')", "Today.placeOf(t)"),
 ("the hour is the day's last delivery's", F, ".sort()[0] : undefined", ".sort().at(-1) : undefined"),
 ("what is picked still has an hour", F, "by: x.done ? '' : by", "by"),
 ("a field is under a roof", F, "gardens.some(g => eng.openGround(g)) ? false : ", ""),
 ("a greenhouse is not", F, "'greenhouse', 'tunnel', ", ""),
 ("hardening off is work under a roof", F, "t.id !== 'harden'", "true"),
 ("a sprayed bed is not named", F, "const out = state === 'done' ||", "const out = true ||"),
 ("a crop a spray holds has its amount", F, "...(shut ? {} : {", "...(false ? {} : {"),
 ("a crop a spray holds stands first", F, "waits: !!shut", "waits: false"),
 ("a job of the greenhouses that has no day is said to be due", F, "due: t.due || '', inside", "due: t.due || day, inside"),
 ("a sowing does not say until when it is on time", F, "since: t.due, due: t.due, crop", "since: t.due, crop"),
 ("late jobs are called to do", F, "planted(t, 'late', day)", "planted(t, 'todo', day)"),
 ("done jobs are left out", F, ", ...at.done.map(t => planted(t, 'done', day))", ""),
 ("a crop that is picked is still to do", F, "state: x.done ? 'done' : 'todo', waits", "state: 'todo', waits"),
 ("every day has today's jobs", F, "Sow.desk.on(day)", "Sow.desk.on(today)"),
 ("a coming day has no jobs of the houses", S, "if (!here && !(k ? k > now : later())) return [];", "if (!here) return [];"),
 ("the hours to keep out are the last spray's of anywhere", P, "beds.some(b => b && b.gardenId === p.gardenId && (!p.bedIds.length || p.bedIds.includes(b.id)))", "true"),
]
SWITCH = [
 ("a farm with no plan in the cloud is offered it", J, "if (!now.supported || !now.configured || now.status === 'signin' || now.day === null) return null;", ""),
 ("with no connection it says that it is off", J, " || now.day === null) return null;", ") return null;"),
 ("trouble with sending is not said on the farm's page", J, "now.day && now.dayNote ?", "false ?"),
 ("trouble with sending is not said in its window", J, "note ? h('p.np-crew-bad', note) : null", "null"),
 ("the key stays on the page after its window", J, "const line = (words, value, dataset) => {", "document.body.dataset.key = key;\n    const line = (words, value, dataset) => {"),
 ("the address told is the service's and not the connector's", "js/sync.js", "`${cfg.url}/farmday/mcp`", "cfg.url"),
 ("the page is never sent, since the planner does not hand it over", "js/appsave.js", "farmday: root.LRFFarmDay", "farmday: null"),
 ("what is sent is not the plan as it is saved", F, "const page = () => JSON.stringify(read());", "let old = null;\n  const page = () => (old = old || JSON.stringify(read()));"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE) + len(SWITCH)})); sys.exit(0)
faults = [f for f in (NODE if mode == "node" else PAGE + SWITCH) if not words or any(w in f[0].lower() for w in words)][int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
work = scratch / f"mut-phonejobs-{mode}-{os.environ.get('FROM', '0')}"
def fresh():
    shutil.rmtree(work, ignore_errors=True)
    if mode == "page": shutil.copytree(app, work); return
    shutil.copytree(app / "js", work / "js")
    for part in ("worker", "tools"): shutil.copytree(repo / part, work / part, ignore=shutil.ignore_patterns("node_modules"))
def last(out):
    try: return [str(x) for x in json.loads(out[out.rindex('{"passed"'):].split("\n")[0])["failed"]]
    except Exception: return None
def run(switch=False):
    """The lines that fail, or None where a check gives no result."""
    if mode == "page": return last(subprocess.run([sys.executable, "-I", str(tests / ("phoneswitch_check.py" if switch else "phonejobs_check.py")), str(work), str(repo)], capture_output=True, text=True, timeout=300).stdout)
    page = last(subprocess.run(["node", str(tests / "phonejobs_test.cjs"), str(work)], capture_output=True, text=True, timeout=60).stdout)
    out = subprocess.run(["node", "tools/sync_worker_test.mjs"], cwd=work, capture_output=True, text=True, timeout=120).stdout
    return None if page is None or " passed" not in out else page + [x[5:] for x in out.splitlines() if x.startswith("FAIL ")]
fresh(); base = run()
if base == [] and mode == "page": base = run(True)
if base or base is None: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:600])
caught, missed, broken = [], [], []
for fault in faults:
    name, file, was, new = fault
    fresh(); path = work / file; text = path.read_text(encoding="utf-8")
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    path.write_text(text.replace(was, new), encoding="utf-8")
    said = run(fault in SWITCH); found = bool(said) and any(not x.startswith("(the test stopped") for x in said)
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "|", (said or ["no result"])[0][:110], flush=True)
shutil.rmtree(work, ignore_errors=True)
print(json.dumps({"set": "phonejobs", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
