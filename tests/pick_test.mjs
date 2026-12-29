// Which checks a change brings (tests/pick.mjs): what is not known runs everything, and what is left out is never lost in silence.
// usage: node tests/pick_test.mjs <repo> <kit>   prints {"passed":N,"of":M,"failed":[...]}
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { affected, changedIn, namesOf, partsOf, pick } from './pick.mjs';

const repo = resolve(process.argv[2] || join(import.meta.dirname, '..')), text = (f) => readFileSync(join(repo, f), 'utf8');
const kit = process.argv[3];   // the folder whose node_modules holds acorn
const failed = []; let of = 0;
const check = (label, ok) => { of += 1; if (!ok) failed.push(label); };

const names = { beds: 'beds_check', 'beds-site': 'beds_check', seeds: 'seeds_check', sync: 'sync_check', late: 'late_check' };
const run = { app1: ['beds', 'seeds'], app2: ['late'], app3: ['seeds'], site1: ['beds-site'], off: ['sync'] };
const touches = {
  checks: ['beds_check', 'seeds_check', 'sync_check'],
  sets: ['0', '1', '2', '0 1', '0 1 2'],
  files: { 'js/beds.js': { most: 0, any: 3, by: { drawBed: 0, countSeed: 1 } }, 'js/store.js': { most: 2, any: 4, by: {} }, 'css/beds.css': { most: 0, any: 3, by: { '.seed': 1 } } },
};
const world = {
  touches, names, t3: (f) => f === 'js/store.js',
  diffOf: () => [], functions: () => ['drawBed'],
  uses: (f) => ({ 'tests/helper.py': ['middle'], middle: ['seeds_check'], 'tests/stray.py': [] })[f] || [],
  callers: (f) => (f === 'js/young.js' ? ['js/beds.js'] : []),
};
const of1 = (name, more = {}) => affected([{ state: 'M', name }], { ...world, ...more });
const has = (change, ...scripts) => !change.all && change.scripts.size === scripts.length && scripts.every((s) => change.scripts.has(s));

check('a changed function brings the checks that run it', has(of1('js/beds.js', { functions: () => ['countSeed'] }), 'beds_check', 'seeds_check'));
check('and not the ones that use another part of the file', has(of1('js/beds.js'), 'beds_check'));
check('a function named like one of the language’s own is looked up as any other', has(of1('js/beds.js', { functions: () => ['constructor'] }), 'beds_check'));
check('a style rule brings the checks whose pages it dresses', has(of1('css/beds.css', { functions: () => ['.seed'] }), 'beds_check', 'seeds_check'));
const sheet = '/* a { b } */\n.bed, .row { color: red; }\n@media print {\n  .seed { color: blue; }\n}\n';
check('a change of the named colors and sizes brings every check the sheet dresses', has(of1('css/beds.css', { functions: () => [':root'] }), 'beds_check', 'seeds_check'));
check('a changed @media is known by the rules inside it', [...changedIn({ file: 'x.css', was: sheet, is: sheet, hunks: [[[3, 1], [3, 1]]] })].join() === '.seed');
check('a changed line of a style sheet is known by its rule', [...changedIn({ file: 'x.css', was: sheet, is: sheet, hunks: [[[4, 1], [2, 1]]] })].join() === '.seed,.bed, .row');
const code = "(function () {\n  const RATE = 5;   // a figure\n  // a word about it\n  const uid = () => RATE, twice = (x) => 2 * x;\n  function drawBed() {\n    const at = () => 1;\n    return at();\n  }\n  const SHARED = [1];\n  const LINES = [2];\n  const HEATS = [{ on: () => 1 }];\n  function chart() { return [...LINES, HEATS]; }\n  root.LRFx = { SHARED, drawBed };\n})();\n";
const touched = (...lines) => [...changedIn({ file: 'x.js', was: code, is: code, hunks: lines.map((l) => [[l, 1], [l, 1]]) }, kit)].join();
if (kit) {
  check('each function that stands on a changed line is changed', touched(4) === 'uid,twice');
  check('a line inside a function is that function’s, with what begins on it', touched(6) === 'at,drawBed' && touched(7) === 'drawBed');
  check('a figure at the head of a file is changed for the functions that read it', touched(2) === 'uid');
  check('one that the file hands on is the file’s own ground', touched(9) === '' && touched(13) === '');
  check('a figure is read where it is spread out', touched(10) === 'chart');
  check('a line of a table that holds a function too is changed for both', touched(11) === 'on,chart');
  check('an end that moves by itself is a change of the file’s own ground', touched(8) === '');
  check('a comment changes nothing', changedIn({ file: 'x.js', was: code, is: code, hunks: [[[3, 1], [3, 1]]] }, kit).size === 0);
}
check('saved data and planning figures bring every check that uses the file', has(of1('js/store.js'), 'beds_check', 'seeds_check', 'sync_check'));
for (const state of ['A', 'D']) for (const name of ['js/beds.js', 'css/new.css']) check(`${name} coming or going (${state}) runs everything`, Boolean(affected([{ state, name }], world).all));
check('the ground of a file, outside its functions, brings every check that uses it', has(of1('js/beds.js', { functions: () => [''] }), 'beds_check', 'seeds_check'));
check('a function no check was heard using is counted', of1('js/beds.js', { functions: () => ['fresh'] }).unheard === 1);
check('a script nobody has listened to is reached from the ones that name it', has(of1('js/young.js'), 'beds_check'));
check('one that nothing names runs everything', Boolean(of1('js/unknown.js').all));
check('a check that is edited runs itself', has(of1('tests/seeds_check.py'), 'seeds_check'));
check('a helper brings the checks that stand on it, however far', has(of1('tests/helper.py'), 'seeds_check'));
check('a helper nothing names runs everything', Boolean(of1('tests/stray.py').all));
for (const file of ['tests/farm/data/plan.json', 'tests/env.sh', 'tests/verdict.py', 'tests/pick.mjs', 'tests/functions.mjs', 'tests/touches.json', 'tools/build_site.cjs', 'tools/build_offline.cjs', '.github/workflows/checks.yml', 'worker/lrf-plan-sync.js', 'manifest.webmanifest']) {
  check(`${file} runs everything`, Boolean(of1(file, { uses: () => ['seeds_check'] }).all));
}
check('a note brings no browser check', has(of1('docs/ROADMAP.md')));
check('a service’s own code brings the check that runs it, by its folder', has(of1('worker/orders/billing.mjs', { uses: (f) => (f === 'worker/orders' ? ['seeds_check'] : []) }), 'seeds_check'));
check('any change to the page’s own file, its list of files too, runs everything', Boolean(of1('index.html').all));
check('a check added to the list runs', of1('tests/b.sh', { diffOf: () => ['    late) python3 -I $T/late_check.py'] }).checks?.has('late'));
check('any other change to b.sh runs everything', Boolean(of1('tests/b.sh', { diffOf: () => ['set -e'] }).all));

const all = ['build', 'node', 'app1', 'app2', 'app3', 'site1', 'off'];
const beds = pick(all, of1('js/beds.js'), { names, run, touches });
check('a check’s other forms run with it', beds.only.split(' ').includes('beds-site'));
check('the sync checks always run', beds.only.split(' ').includes('sync'));
check('a check nobody has listened to runs', beds.only.split(' ').includes('late'));
check('a part with nothing to run is left out, the fast checks never', JSON.stringify(beds.parts) === JSON.stringify(['build', 'node', 'app1', 'app2', 'site1', 'off']));
check('everything means every part and no list', (({ parts, only }) => parts.length === all.length && only === '')(pick(all, { all: 'x' }, { names, run, touches })));

// the real lists can be read: a name that is lost here would be put off until main, and nobody would be told
const b = namesOf(text('tests/b.sh')), parts = partsOf(text('tests/run.sh')), heard = JSON.parse(text('tests/touches.json'));
const written = [...text('tests/run.sh').matchAll(/^ {4}((?:app|site|smoke)\d+|off|new|node|build|screens)\)/gm)].map((m) => m[1]);
check('every part of run.sh is read', written.length > 20 && written.every((p) => parts[p]) && written.filter((p) => !parts[p].length).join() === 'node');
check('every check that run.sh names has its script in b.sh', Object.values(parts).flat().every((name) => b[name]));
check('touches.json names checks that exist', heard.checks.length > 0 && heard.checks.every((c) => Object.values(b).includes(c)));
const dressed = (f) => heard.sets[heard.files[f].any].split(' ').length;
check('touches.json knows how widely the plan’s own files are used', ['js/store.js', 'js/app.js', 'css/app.css'].every((f) => dressed(f) > heard.checks.length / 2));
check('and nearly every file of the page', Object.keys(heard.files).filter((f) => heard.sets[heard.files[f].any]).length > 250);
console.log(JSON.stringify({ passed: of - failed.length, of, failed }));
