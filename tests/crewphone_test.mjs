/* A helper's own phone (js/crewphone.js, #482) with the sync service's own code behind it and a stand-in bucket, and no browser: the link that lets it
 * in, what it keeps without a signal, and what becomes of what is recorded on it.
 * usage: node crewphone_test.mjs <app-dir> <plan.json> <inventory.json> */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from '../tools/fake_r2.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), [APP, PLAN, STOCK] = process.argv.slice(2).map(x => path.resolve(x));
globalThis.window = globalThis;
globalThis.self = globalThis;
const req = f => require(path.join(APP, 'js', f));
const Lib = globalThis.LRFLibrary || req('library.js'), E = req('engine.js'), IO = req('planio.js'), W = req('week.js'), SL = req('seedlib.js');
const Copy = req('crewcopy.js'), Take = req('crewtake.js'), Phone = req('crewphone.js');
const results = [], fail = [];
let finished = false;
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
function check(name, ok, detail) {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(detail)?.slice(0, 700)}`);
  if (!ok) fail.push(name);
}

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8')), stock = JSON.parse(fs.readFileSync(STOCK, 'utf8'));
const FARM = { ...(raw.format ? IO.unpack(raw) : IO.split(raw).core), seedInventory: stock.seedInventory || stock }, YEAR = +FARM.settings.year;
const make = plan => E.create(plan, Lib), say = { crop: p => p.id, bed: b => String(b && b.bed), day: d => E.d2s(d) }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const eng = make(FARM), KEY = 'a made-up passphrase', URL_ = 'https://sync.example', PAGE = 'https://loftyendeavors.github.io/little-river-planner/';
// two sowings of one day, far enough into the season that everything recorded is on or before the test's today
const sown = FARM.plantings.filter(p => !p.done && !p.liveTray).map(p => ({ p, s: SL.sowing(eng, p) })).filter(({ s }) => s && s.kind === 'sow').sort((a, b) => a.s.planned - b.s.planned);
const [ONE, TWO, THREE, FOUR] = sown.map(x => x.p), DAY = E.d2s(sown[2].s.planned), TODAY = E.d2s(E.addDays(sown[2].s.planned, 5));
const isDone = (plan, p) => {
  const e = make(plan), step = W.step(e, e.planting(p.id), 'sow');
  return !!step.done;
};
const whoDid = (plan, p) => Take.who(plan.plantings.find(x => x.id === p.id), 'sow');

/** A farm's service with its grower signed in, who lets people in, takes records in and sends the copy as their planner does. */
async function farm(of = FARM) {
  const { bucket, store } = fakeBucket(), env = { PLAN: bucket, SYNC_KEY: KEY }, w = { down: false, calls: [], lost: false, deaf: false, full: false };
  const ask = (url, init = {}) => worker.fetch(new Request(url, { ...init, headers: { origin: 'https://loftyendeavors.github.io', ...(init.headers || {}) } }), env);
  w.fetch = async (url, init) => {
    w.calls.push(`${init.method} ${String(url).replace(URL_, '')}`);
    if (w.down || (w.deaf && String(url).includes('/crew/my/log'))) throw new TypeError('Failed to fetch');
    if (w.full && init.method === 'POST') return Response.json({ error: 'The crew’s record is full.' }, { status: 507 });
    const res = await ask(url, { method: init.method, headers: init.headers, body: init.body });
    if (w.lost && init.method === 'POST') throw new TypeError('The answer was lost');
    return res;
  };
  const { token } = await (await ask(`${URL_}/login`, { method: 'POST', body: JSON.stringify({ key: KEY, device: 'd-1' }) })).json();
  const own = async (method, at, body) => (await ask(URL_ + at, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
  let plan = of;
  w.picks = null;
  w.today = TODAY;
  w.letIn = name => own('POST', '/crew', { name, kind: 'jobs' });
  w.letOut = id => own('DELETE', '/crew/' + id);
  w.newLink = id => own('PUT', '/crew/' + id, { link: true });
  w.log = () => own('GET', '/crew/log?since=0');
  /** The records so far are taken into the plan, or none of them, and the copy is sent. */
  w.sends = async (taken = true) => {
    const { seq, records } = await w.log();
    if (taken) plan = Take.take(plan, records, { make, today: w.today, year: YEAR, stock: plan.seedInventory, say, seq }).plan;
    const n = Take.upTo(plan), text = JSON.stringify(Copy.make(plan, 'jobs', w.picks));
    await bucket.put('crew/copy-jobs', new TextEncoder().encode(text), { customMetadata: { m: JSON.stringify({ savedAt: new Date().toISOString(), n, m: 1, enc: 'none' }) } });
  };
  w.goBack = () => (plan = FARM);
  w.plan = () => plan;
  w.wipeLog = () => store.delete('crew/log');
  return w;
}
/** A phone's browser: what it stores outlives the page. */
function browser() {
  const words = new Map(), b = { full: false, db: null };
  b.storage = {
    getItem: k => words.get(k) ?? null,
    removeItem: k => words.delete(k),
    setItem: (k, v) => {
      if (b.full) throw new Error('QuotaExceededError');
      words.set(k, v);
    }
  };
  b.kept = {
    put: async r => (b.db = r),
    get: async () => b.db,
    clear: async () => (b.db = null)
  };
  b.words = () => [...words.values(), b.db ? b.db.text : ''].join('\n');
  return b;
}
function page(w, b, today = TODAY) {
  const told = [], phone = Phone.create({ storage: b.storage, kept: b.kept, fetch: w.fetch, now: () => new Date(), today: () => today, make, say, changed: () => {}, told: x => told.push(x), forgotten: () => (b.forgot = (b.forgot || 0) + 1) });
  phone.told = told;
  phone.did = (p, day = DAY) => phone.record({ kind: 'done', day, job: `sow|${p.id}|${day}`, data: { name: `Sow ${p.id}`, items: [{ id: p.id, kind: 'sow' }] } });
  return phone;
}
const linkFor = ({ id, key }) => Phone.link(PAGE, { url: URL_, id, key, farm: 'Example Farm' });
const enters = (phone, person, sure) => phone.enter(Phone.read(new URL(linkFor(person)).hash), sure);

// ── the link ──
{
  const w = await farm(), maya = await w.letIn('Maya'), got = Phone.read(new URL(linkFor(maya)).hash);
  check('a link says whose it is and where it leads, and holds no passphrase', same(got, { url: URL_, id: maya.id, key: maya.key, farm: 'Example Farm' }) && !Buffer.from(linkFor(maya).split('=')[1], 'base64url').toString().includes(KEY), got);
  const bad = ['', '#crew=', '#crew=%%%', '#join=abc', linkFor({ id: maya.id, key: 'short' }), linkFor({ id: '../state', key: maya.key }), Phone.link('', { url: 'http://elsewhere.example', ...maya }), Phone.link('', { url: 'javascript:alert(1)', ...maya })].map(x => Phone.read(x.slice(x.indexOf('#') < 0 ? 0 : x.indexOf('#'))));
  check('one that is cut short, or leads anywhere but to a sync service, opens nothing', bad.every(x => x === null), bad);
}

// ── what it shows, with and without a signal ──
{
  const w = await farm(), maya = await w.letIn('Maya'), sam = await w.letIn('Sam'), b = browser(), a = page(w, b), other = page(w, browser());
  enters(a, maya);
  await a.look();
  check('before the farm has sent anything there is nothing to show, and that is no trouble', a.view() === null && a.state().status === 'in' && a.state().me.name === 'Maya' && !a.state().said, a.state());
  await w.sends();
  await a.look();
  check('the copy the farm sent is what it shows', a.view().plan.plantings.length === FARM.plantings.length && !isDone(a.view().plan, ONE) && !b.words().includes(KEY), a.state());

  w.down = true;
  const id = a.did(ONE);
  check('a job done without a signal shows at once, as theirs and as kept on this phone', isDone(a.view().plan, ONE) && whoDid(a.view().plan, ONE).who === 'Maya' && a.mine(id) && a.here(id) && a.state().waiting === 1, a.state());
  await a.look();
  check('the phone says there is no signal', a.state().offline && !a.state().said, a.state());
  const later = page(w, b);
  await later.open();
  check('closed and opened again without a signal, the jobs and what was done are still there', !!later.view() && isDone(later.view().plan, ONE) && later.here(id), later.state());

  w.down = false;
  await later.look();
  check('with a signal it is sent once and no longer kept on the phone alone', (await w.log()).records.map(r => r.id).join() === id && !later.here(id) && later.state().waiting === 0 && isDone(later.view().plan, ONE) && !later.state().offline, later.state());
  check('a record that counts goes in with nobody told', later.told.length === 0, later.told);
  enters(other, sam);
  await other.look();
  check('another helper’s phone shows it done, and by whom', isDone(other.view().plan, ONE) && whoDid(other.view().plan, ONE).who === 'Maya' && !other.mine(id), whoDid(other.view().plan, ONE));

  const shown = other.view().plan;
  await other.look();
  check('a look that brings nothing new leaves the page as it is', other.view().plan === shown);
  await w.sends();
  await other.look();
  check('once the farm has it, it stands in the copy, and is worked once', isDone(other.view().plan, ONE) && other.view().plan.plantings.find(p => p.id === ONE.id).workflow.history.length === w.plan().plantings.find(p => p.id === ONE.id).workflow.history.length, other.view().plan.plantings.find(p => p.id === ONE.id).workflow);

  // two at once
  w.down = true;
  other.did(TWO);
  later.did(TWO);
  w.down = false;
  await other.look();
  await later.look();
  check('of two who did one job the first to be heard has it, and the other is told who', whoDid(later.view().plan, TWO).who === 'Sam' && same(later.told.map(x => [x.kind, x.by, x.name]), [['held', 'Sam', `Sow ${TWO.id}`]]) && later.state().waiting === 0, [later.told, whoDid(later.view().plan, TWO)]);

  // the farm has the first one's already when the second phone comes back to a signal
  w.down = true;
  const late = later.did(FOUR);
  w.down = false;
  other.did(FOUR);
  await other.look();
  await w.sends();
  later.told.length = 0;
  await later.look();
  check('who was first is told also where the farm has theirs already', same(later.told.map(x => [x.kind, x.by, x.name]), [['held', 'Sam', `Sow ${FOUR.id}`]]) && whoDid(later.view().plan, FOUR).who === 'Sam' && !later.here(late), [later.told, whoDid(later.view().plan, FOUR)]);
  await w.sends();
  await later.look();
  check('and is told once', later.told.length === 1, later.told);

  // one of them takes theirs back, after a try that came to nothing and before hearing that it was not first
  w.full = true;
  const second = later.did(THREE);
  await later.look();
  w.full = false;
  other.did(THREE);
  await other.look();
  later.told.length = 0;
  later.takeBack(second);
  await later.look();
  check('taking back what somebody else did first is told once, as theirs, and leaves the job done', same(later.told.map(x => [x.kind, x.by]), [['held', 'Sam']]) && whoDid(later.view().plan, THREE).who === 'Sam' && later.state().waiting === 0, [later.told, whoDid(later.view().plan, THREE), later.state()]);

  // the farm goes back to an earlier plan
  w.goBack();
  await w.sends(false);
  await other.look();
  check('a copy made from an earlier plan brings back what the crew recorded since', isDone(other.view().plan, ONE) && isDone(other.view().plan, TWO), [isDone(other.view().plan, ONE), isDone(other.view().plan, TWO)]);
}

// ── taking back, and an answer that is lost ──
{
  const w = await farm(), maya = await w.letIn('Maya'), b = browser(), a = page(w, b);
  await w.sends();
  enters(a, maya);
  await a.look();
  w.down = true;
  a.takeBack(a.did(ONE));
  w.down = false;
  await a.look();
  // the one press may have gone out with the look it started, which is why nothing or both are right
  const kinds = (await w.log()).records.map(r => r.kind).join();
  check('what is taken back before anyone heard of it leaves the job to do', !isDone(a.view().plan, ONE) && ['', 'done,undo'].includes(kinds) && a.state().waiting === 0, [kinds, a.state()]);

  w.lost = true;
  const id = a.did(TWO);
  await a.look();
  check('a record whose answer was lost is still kept', a.here(id) && a.state().offline && (await w.log()).records.some(r => r.id === id), a.state());
  a.takeBack(id);
  await a.look();
  w.lost = false;
  await a.look();
  check('taken back then, the farm hears of that too', !isDone(a.view().plan, TWO) && (await w.log()).records.at(-1).of === id && a.state().waiting === 0, (await w.log()).records.map(r => [r.kind, r.id, r.of]));

  const third = a.did(THREE);
  await a.look();
  await w.sends();
  await a.look();
  a.takeBack(third);
  await a.look();
  check('a job the farm already has in its plan can be taken back', !isDone(a.view().plan, THREE), a.state());

  b.full = true;
  w.down = true;
  const loose = a.did(ONE);
  check('a phone with no room says to keep the page open, and shows the job as done', a.here(loose) && isDone(a.view().plan, ONE) && /Keep this page open/.test(a.state().said), a.state());
  w.down = false;
  await a.look();
  check('and sends it all the same', (await w.log()).records.at(-1).id === loose && !a.state().said, a.state());
}

// ── picking ──
{
  const JUNE = `${YEAR}-06-25`, Recording = req('recording.js'), w = await farm(), maya = await w.letIn('Maya'), a = page(w, browser(), JUNE);
  const { p, x } = FARM.plantings.map(p => ({ p, r: eng.calc(p), x: Recording.products(eng, p)[0] })).find(({ p, x, r }) => x && r && E.validDate(r.first) && E.d2s(r.start) < JUNE && !eng.failedOn(p));
  const key = [p.cropId, x.unit, ...(x.thing ? [x.thing] : [])].join('|'), pick = (day, marketable) => a.record({ kind: 'pick', day, data: { name: 'Pick', picks: [{ plantingId: p.id, thing: x.thing, unit: x.unit, marketable, culls: 0 }] } });
  const need = day => a.view().picks.find(d => d.day === day).crops[0].need, on = E.d2s(E.addDays(E.s2d(JUNE), -7));
  w.today = JUNE;
  w.picks = [on, JUNE].map(day => ({ day, crops: [{ key, name: 'Pick', unit: x.unit, total: 20, need: 12 }] }));
  await w.sends();
  enters(a, maya);
  await a.look();
  check('a day’s picking is as the farm sent it', need(JUNE) === 12, a.view().picks);
  const first = pick(JUNE, 5);
  check('what is picked leaves less to pick that week, and another week as it was', need(JUNE) === 7 && need(on) === 12, a.view().picks);
  await a.look();
  w.picks = w.picks.map(d => ({ ...d, crops: d.crops.map(c => ({ ...c, need: d.day === JUNE ? 7 : 12 })) }));
  await w.sends();
  await a.look();
  check('and is not taken off twice once the farm has counted it', need(JUNE) === 7, a.view().picks);
  a.takeBack(first);
  check('taken back, it is to pick again', need(JUNE) === 12, a.view().picks);
  pick(JUNE, 30);
  check('more than was asked leaves nothing to pick', need(JUNE) === 0, a.view().picks);

  // one of the crop's plantings is grown for the farm's own table: a restaurant is still owed what was picked from it
  const own = { ...p, id: `${p.id}-own`, use: 'personal' }, v = await farm({ ...FARM, plantings: [...FARM.plantings, own] }), b = page(v, browser(), JUNE);
  v.today = JUNE;
  v.picks = [{ day: JUNE, crops: [{ key, name: 'Pick', unit: x.unit, total: 20, need: 12 }] }];
  await v.sends();
  enters(b, await v.letIn('Maya'));
  await b.look();
  const from = plantingId => {
    b.record({ kind: 'pick', day: JUNE, data: { name: 'Pick', picks: [{ plantingId, thing: x.thing, unit: x.unit, marketable: 5, culls: 0 }] } });
    return [b.view().plan.lrfNext.harvestEntries.at(-1).plantingId, b.view().picks[0].crops[0].need];
  };
  const [table, sold] = [from(own.id), from(p.id)];
  check('what is picked for the farm’s own table is not taken off what goes out', same(table, [own.id, 12]) && same(sold, [p.id, 7]), [table, sold]);
}

// ── a season's worth at once ──
{
  const w = await farm(), maya = await w.letIn('Maya'), a = page(w, browser());
  await w.sends();
  enters(a, maya);
  await a.look();
  w.down = true;
  const ids = Array.from({ length: 130 }, (_, i) => a.record({ kind: 'job', day: DAY, data: { text: `Job ${i}` } }));
  await a.look();
  w.down = false;
  w.calls.length = 0;
  await a.look();
  check('many records go up in the order they were made, no more at a time than the service takes', same((await w.log()).records.map(r => r.id), ids) && w.calls.filter(c => c.startsWith('POST')).length === 3 && a.state().waiting === 0, [w.calls, a.state()]);
}

// ── a phone that is handed on ──
{
  const w = await farm(), b = browser(), a = page(w, b);
  await w.sends();
  enters(a, await w.letIn('Maya'));
  await a.look();
  w.deaf = true;
  const id = a.did(ONE);
  await a.look();
  const sent = (await w.log()).records.some(r => r.id === id), { waiting } = a.state();
  check('what the farm has already been sent does not keep another person’s link waiting', sent && waiting === 0 && enters(a, await w.letIn('Sam')) === 'in', [sent, waiting, a.state()]);

  // what the farm answers to the one before is not said to the one the phone is now in the hands of
  const c = page(w, browser()), first = await w.letIn('Ana'), next = await w.letIn('Ben');
  enters(c, first);
  await c.look();
  await w.letOut(first.id);
  const asked = c.look();
  enters(c, next, true);
  await asked;
  check('a person taken off does not shut out the next one on that phone', c.state().status === 'in' && c.state().me.name === 'Ben' && !!c.view(), c.state());
}

// ── a service that takes no more today ──
{
  const w = await farm(), a = page(w, browser()), b = page(w, browser());
  await w.sends();
  for (const [phone, name] of [[a, 'Maya'], [b, 'Sam']]) {
    enters(phone, await w.letIn(name));
    await phone.look();
  }
  b.did(TWO);
  await b.look();
  w.full = true;
  const id = a.did(ONE);
  await a.look();
  check('what the others did still comes where nothing more is taken in, and the phone says why its own stays', isDone(a.view().plan, TWO) && a.here(id) && /full/.test(a.state().said), a.state());
}

// ── the key ──
{
  const w = await farm(), maya = await w.letIn('Maya'), sam = await w.letIn('Sam'), b = browser(), a = page(w, b);
  await w.sends();
  enters(a, maya);
  await a.look();
  w.down = true;
  const id = a.did(ONE);
  await a.look();
  check('another person’s link does not lose what waits to be sent', enters(a, sam) === 'waits' && a.state().me.name === 'Maya' && a.here(id), a.state());
  w.down = false;
  const next = await w.newLink(maya.id);
  await a.look();
  check('a link that was replaced shuts the phone out: the plan leaves it, and what waits stays', a.state().status === 'signin' && a.view() === null && a.here(id) && !b.db && !b.words().includes(maya.key), a.state());
  enters(a, next);
  await a.look();
  check('the new link sends it', a.state().status === 'in' && a.state().waiting === 0 && (await w.log()).records.some(r => r.id === id), a.state());
  enters(a, maya);
  await a.look();
  check('the old link opened again from an old message does no harm', a.state().status === 'in' && !!a.view() && b.words().includes(next.key), a.state());

  w.down = true;
  a.did(TWO);
  await a.look();
  w.down = false;
  await w.letOut(maya.id);
  await a.look();
  check('taken off the crew, the phone holds nothing of the farm and says what did not go in', a.state().status === 'off' && a.view() === null && !b.db && same(a.state().left, [`Sow ${TWO.id}`]) && !b.words().includes(next.key) && a.state().waiting === 0, [a.state(), b.words().slice(0, 300)]);
  w.calls.length = 0;
  await a.look();
  check('and asks for nothing more', !w.calls.length, w.calls);
  enters(a, sam);
  await a.look();
  check('someone else can be let in on it', a.state().status === 'in' && a.state().me.name === 'Sam' && !!a.view() && !a.state().left.length, a.state());

  w.down = true;
  a.did(ONE);
  a.leave();
  check('a grower who takes the phone back leaves nothing of the farm on it, and nothing to send', a.state().status === 'none' && a.view() === null && !b.db && b.words() === '', [a.state(), b.words().slice(0, 200)]);
  const again = browser(), pictures = page(w, again);
  await pictures.open();
  check('opened with nobody let in, it clears the farm’s pictures too', again.forgot === 1, again.forgot);
  w.down = false;
  enters(a, sam);
  await a.look();

  w.wipeLog();
  await a.look();
  a.did(THREE);
  await a.look();
  check('a list the service began again is read from its start', isDone(a.view().plan, THREE) && a.state().waiting === 0, a.state());
}
finished = true;
process.exitCode = fail.length ? 1 : 0;
