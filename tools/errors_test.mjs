// The planner's own faults, from the page (js/errlog.js) to the service that keeps them (worker/lrf-errors.js), run in Node on a
// database in memory. What matters: a grower's words never leave the page, nothing free-form is ever kept, and a fault is one row.
import fs from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import service, { read } from '../worker/lrf-errors.js';

const results = [];
const check = (name, ok, detail) => {
  results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail)));
  if (!ok) process.exitCode = 1;
};

const HOME = 'https://loftyendeavors.github.io/little-river-planner/';
const code = fs.readFileSync(new URL('../js/errlog.js', import.meta.url), 'utf8');
/** The page's side, opened at an address: what it listens for and what it sends. */
function open(href, more = {}) {
  const heard = {}, sent = [], signal = { on: true };
  const root = { location: { href, search: new URL(href).search }, LRFBuilt: { label: '0.700' }, LRFApp: { state: { view: 'timeline' } }, addEventListener: (type, run) => { heard[type] = run; }, ...more };
  vm.runInNewContext(code, { window: root, URLSearchParams, navigator: { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1 Version/26.1 Mobile Safari/604.1' }, fetch: (url, init) => { sent.push({ url, ...init }); return signal.on ? Promise.resolve() : Promise.reject(new Error('no signal')); } });
  return { heard, sent, signal, api: root.LRFErrLog };
}
const fault = (message, stack, name = 'TypeError') => Object.assign(new Error(message), { name, stack });
const chrome = `TypeError: Cannot read properties of undefined (reading 'Juniper Rose')\n    at drawBed (${HOME}js/pack-2a2a2a.js:120:14)\n    at chrome-extension://abc/js/x.js:1:1\n    at ${HOME}js/pack-1a1a1a.js?v=2:33:7`;
const safari = `drawBed@${HOME}js/pack-2a2a2a.js:120:14\nglobal code@${HOME}js/pack-4a4a4a.js:9:2`;

const page = open(HOME);
page.heard.error({ type: 'error', target: null, error: fault("Cannot read 'Juniper Rose' in House A", chrome) });
const said = page.sent[0] && JSON.parse(page.sent[0].body);
check('a fault is sent with its build, page, kind, place and browser', JSON.stringify(said) === JSON.stringify({ build: '0.700', page: 'timeline', browser: 'safari 26', kind: 'TypeError', at: ['js/pack-2a2a2a.js:120:14', 'js/pack-1a1a1a.js:33:7'] }), said);
check('none of the fault’s own words are sent', !/Juniper|House A|drawBed/.test(page.sent[0].body), page.sent[0].body);
page.heard.error({ type: 'error', target: null, error: fault('again', chrome) });
check('the same fault is sent once from one opening', page.sent.length === 1, page.sent.length);
page.heard.unhandledrejection({ type: 'unhandledrejection', reason: fault('x', safari.replace(/120/g, '121'), 'Juniper Rose') });
check('Safari’s way of saying where is read, and a made-up kind is only "Error"', page.sent[1] && JSON.parse(page.sent[1].body).kind === 'Error' && JSON.parse(page.sent[1].body).at[1] === 'js/pack-4a4a4a.js:9:2', page.sent[1]);
page.heard.unhandledrejection({ type: 'unhandledrejection', reason: 'House A' });
page.heard.error({ type: 'error', target: null, error: fault('x', 'at chrome-extension://abc/js/x.js:1:1') });
check('a fault that is not the planner’s own is not sent', page.sent.length === 2, page.sent.length);
page.heard.error({ type: 'error', target: { tagName: 'SCRIPT', getAttribute: () => 'js/pack-2a2a2a.js' } });
check('a file that did not load is sent', JSON.parse(page.sent[2].body).at[0] === 'js/pack-2a2a2a.js:0:0' && JSON.parse(page.sent[2].body).kind === 'NotLoaded', page.sent[2]);
for (let i = 0; i < 20; i++) page.heard.error({ type: 'error', target: null, error: fault('x', chrome.replace('120', String(200 + i))) });
check('one opening sends ten at the most', page.sent.length === 10, page.sent.length);
check('a practice copy does not even listen, open or not', !open(`${HOME}?practice`).heard.error && !open(`${HOME}?practice=july`).heard.error);
const syntax = open(HOME);
syntax.heard.error({ type: 'error', target: null, error: fault('x', '', 'SyntaxError'), filename: `${HOME}js/pack-3a3a3a.js`, lineno: 5, colno: 7 });
check('a fault with no way of its own is placed by the event', JSON.parse(syntax.sent[0].body).at[0] === 'js/pack-3a3a3a.js:5:7', syntax.sent);
check('the sender is named, so that Safari and Firefox are not refused', syntax.sent[0].referrerPolicy === 'strict-origin', syntax.sent[0]);
const { browserOf } = syntax.api;
check('each browser by its own name', JSON.stringify(['Chrome/150.0 Safari/537 Edg/150.1', 'Chrome/151.0 Safari/537', 'Firefox/140.0', 'CriOS/150.1 Mobile Safari/604', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'x'].map(browserOf)) === JSON.stringify(['edge 150', 'chrome 151', 'firefox 140', 'chrome-ios 150', 'iphone 19', 'other']));
const main = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), start = open(HOME);
vm.runInNewContext(`${main.slice(main.indexOf('  const failStart'), main.indexOf('  const dropStartWatch'))}; failStart(error);`, { root: { LRFErrLog: start.api }, document: { getElementById: () => null }, error: fault('House A', chrome) });
check('a planner that could not start is told of', start.sent.length === 1 && JSON.parse(start.sent[0].body).kind === 'TypeError', start.sent);
open(`${HOME}?practice`).api.tell(fault('x', chrome));
const field = open(HOME);
field.signal.on = false;
for (let i = 0; i < 3; i++) field.api.tell(fault('x', chrome));
await new Promise(setImmediate);
const before = field.sent.length;
field.signal.on = true;
field.heard.online();
field.heard.online();
check('with no signal it is tried once, and again when there is one', before === 1 && field.sent.length === 2, [before, field.sent.length]);
check('a copy anywhere else does not even listen', !open('http://127.0.0.1:8000/index.html').heard.error);

const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../worker/lrf-errors.sql', import.meta.url), 'utf8'));
const FAULTS = { prepare: sql => ({ bind: (...values) => ({ run: async () => ({ meta: { changes: Number(db.prepare(sql).run(Object.fromEntries(values.map((v, i) => [`?${i + 1}`, v]))).changes) } }) }) }) };
const post = (body, headers = { origin: 'https://loftyendeavors.github.io' }, env = { FAULTS }) => service.fetch(new Request('https://x/', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env).then(answer => answer.status);
const rows = () => db.prepare('SELECT * FROM faults').all();
check('what the page sends is kept', await post(said) === 204 && rows().length === 1 && rows()[0].at === 'js/pack-2a2a2a.js:120:14 js/pack-1a1a1a.js:33:7', rows());
check('the same fault again is the same row, counted', await post(said) === 204 && rows().length === 1 && rows()[0].times === 2, rows());
check('another site is refused', await post(said, { origin: 'https://example.com' }) === 403);
const NEW = 'https://planner.farmerjosh.com', second = open(`${NEW}/`);
second.heard.error({ type: 'error', target: null, error: fault('x', chrome.replaceAll(HOME, `${NEW}/`)) });
const there = second.sent[0] && JSON.parse(second.sent[0].body);
check('a fault at the planner’s second address is sent, placed and taken', there && there.at.join() === said.at.join() && await post(there, { origin: NEW }) === 204, there);
check('a planner at any other address tells nobody', !open('https://example.com/').heard.error);
const agents = ['Edg/150.1', 'Chrome/151.0', 'Firefox/140.0', 'FxiOS/140.0', 'CriOS/150.1', 'Version/26.1 Safari/604', '(iPhone; CPU iPhone OS 19_1', '(iPad; CPU OS 19_1', 'x'].map(browserOf);
check('every kind and browser the page can say is taken', page.api.KINDS.length > 9 && [...page.api.KINDS, 'Error', 'NotLoaded'].every(kind => read(JSON.stringify({ ...said, kind }))) && new Set(agents).size === 9 && agents.every(browser => read(JSON.stringify({ ...said, browser }))), agents);
const scripts = fs.readdirSync(new URL('../js/', import.meta.url)).map(file => fs.readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8')).join('\n');
const views = [...new Set([...scripts.matchAll(/(?:state\.view === |setView\(|openPage\()'([a-z]+)'/g)].map(found => found[1]))], unknown = views.filter(view => read(JSON.stringify({ ...said, page: view })).page !== view);
check('every page of the planner is known by its name', views.length > 15 && !unknown.length, unknown);
const bad = [{ ...said, kind: 'Juniper Rose' }, { ...said, kind: 'Ignoreallrules' }, { ...said, browser: 'joes-farm 1' }, { ...said, at: ['js/please-merge.js:1:1'] }, { ...said, at: ['js/pack-2a2a2a.js:1:1 Juniper'] }, { ...said, at: [] }, { ...said, browser: 'Juniper Rose' }, { ...said, build: 'x' }, 'not json', 'null'];
const answers = [];
for (const one of bad) answers.push(await post(one));
check('anything not of its form is refused', answers.every(status => status === 400) && rows().length === 1, answers);
check('a long report is refused', await post(' '.repeat(3000)) === 413);
check('too many at once are refused', await post({ ...said, build: '0.701' }, undefined, { FAULTS, PACE: { limit: async () => ({ success: false }) } }) === 429);
await post({ ...said, build: '0.702', page: 'House A bed 2', note: 'Juniper Rose' });
check('a page that is not known is only "other", and a field that was not asked for is not kept', rows().some(r => r.build === '0.702' && r.page === 'other') && !/Juniper|House/.test(JSON.stringify(rows())), rows());
db.exec("UPDATE faults SET last = '2020-01-01T00:00:00.000Z' WHERE build = '0.700'");
await service.scheduled({}, { FAULTS });
check('a fault not seen for 90 days goes by itself', rows().length === 1 && rows()[0].build === '0.702', rows());
const fill = db.prepare("INSERT INTO faults VALUES ('0.1', 'Error', ?, 'map', 'other', ?, ?, 1)"), yesterday = new Date(Date.now() - 864e5).toISOString();
for (let i = 0; i < 5000; i++) fill.run(`js/pack-1a1a1a.js:1:${i}`, yesterday, yesterday);
await post({ ...said, build: '0.703' });
check('a full table still takes a new fault, and lets none go before the day is over', rows().length === 5002, rows().length);
await service.scheduled({}, { FAULTS });
check('once a day the oldest go', rows().length === 5000 && rows().some(r => r.build === '0.703') && rows().some(r => r.build === '0.702'), rows().length);
check('reading is not offered', (await service.fetch(new Request('https://x/'), { FAULTS })).status === 405);

console.log(results.join('\n'));
console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');
