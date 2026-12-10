'use strict';
/**
 * Who takes main in next (.github/workflows/take-main.yml, the job "list"), run for real: its script is read out of the workflow
 * and run by bash with a stand-in `gh` that answers from a made-up state of pull requests, so what is held is what it does, not
 * how it is written (review of #284). Needs bash and jq. usage: node tests/take_main_select_test.cjs <repo>
 */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const repo = process.argv[2] || '.', results = [], failed = [];
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed.push({ name, detail }); };

const wf = fs.readFileSync(path.join(repo, '.github/workflows/take-main.yml'), 'utf8');
const from = wf.indexOf('          if [ -z "$ONLY" ]; then'), to = wf.indexOf('          echo "prs=$(jq -c . prs.json)"');
const script = from > 0 && to > from ? wf.slice(from, to).split('\n').map(l => l.slice(10)).join('\n') : '';
check('the selection is found in the workflow', !!script);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'take-main-')), bin = path.join(dir, 'bin');
fs.mkdirSync(bin);
// the stand-in: `gh api <path> [--jq <expr>]`, answered from $STATE, the answer put through the real jq
fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
const s = JSON.parse(require('fs').readFileSync(process.env.STATE, 'utf8')), a = process.argv.slice(2), p = a[1] || '', j = a.indexOf('--jq');
let out = null, m;
if (/\\/commits\\/main$/.test(p)) out = { sha: s.main };
else if ((m = p.match(/\\/compare\\/[^.]+\\.\\.\\.([0-9a-f]+)$/))) out = { behind_by: (s.at[m[1]] || {}).behind ?? 1 };
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)\\/check-runs/))) out = { check_runs: (s.at[m[1]] || {}).runs || [] };
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)\\/status$/))) out = { statuses: (s.at[m[1]] || {}).said || [] };
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)\\/statuses/))) out = (s.at[m[1]] || {}).statuses || [];
else if ((m = p.match(/head_sha=([0-9a-f]+)/))) out = { workflow_runs: (s.at[m[1]] || {}).going ? [{ name: 'Checks', status: 'in_progress' }] : [] };
if (out === null) { process.stderr.write('stand-in gh: no answer for ' + p + '\\n'); process.exit(1); }
const text = JSON.stringify(out);
if (j < 0) { process.stdout.write(text + '\\n'); process.exit(0); }
const r = require('child_process').spawnSync('jq', ['-r', a[j + 1]], { input: text, encoding: 'utf8' });
process.stdout.write(r.stdout); process.exit(r.status);
`, { mode: 0o755 });

const MAIN = 'aaaaaaaaaaaa0000000000000000000000000000', hours = h => new Date(Date.now() - h * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z');
const ok = (h = 0.2) => ({ status: 'completed', conclusion: 'success', completed_at: hours(h) });
const bad = (c = 'failure') => ({ status: 'completed', conclusion: c, completed_at: hours(0.2) });
const sha = n => String(n).repeat(40).slice(0, 40);
/** Runs the selection over pull requests { n: { behind, runs, said, statuses, going } }; returns the numbers picked. */
function pick(prs) {
  const state = { main: MAIN, at: {} }, list = [];
  for (const [n, x] of Object.entries(prs)) { state.at[sha(n)] = x; list.push({ number: +n, branch: 'b' + n, at: sha(n) }); }
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state));
  fs.writeFileSync(path.join(dir, 'prs.json'), JSON.stringify(list));
  execFileSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...process.env, PATH: bin + ':' + process.env.PATH, STATE: path.join(dir, 'state.json'), ONLY: '', GITHUB_REPOSITORY: 'o/r' }, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(fs.readFileSync(path.join(dir, 'prs.json'), 'utf8')).map(x => x.number).join(',');
}
const cases = [
  ['two green pull requests behind main: only the older takes main in', { 1: { behind: 2, runs: [ok()] }, 2: { behind: 1, runs: [ok()] } }, '1'],
  ['one has just taken main (its new commit has no run yet): it is in line, and no other takes main in', { 1: { behind: 0, runs: [] }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['an up-to-date one whose checks are running holds the line', { 1: { behind: 0, runs: [], going: true }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['an up-to-date one whose checks failed waits for a mend, and the next green one takes main in', { 1: { behind: 0, runs: [bad()] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['a cancelled run counts as not passed', { 1: { behind: 0, runs: [bad('cancelled')] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['an up-to-date one that passed over three hours ago and is still not merged no longer holds the line', { 1: { behind: 0, runs: [ok(4)] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['a pull request whose checks have not passed is not taken: none', { 1: { behind: 1, runs: [bad()] }, 2: { behind: 1, runs: [{ status: 'in_progress', conclusion: null }] } }, ''],
  ['one with a run of the checks going is not taken while it runs', { 1: { behind: 1, runs: [ok()], going: true }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['the newest "All checks" counts: passed before, failed since, is not green', { 1: { behind: 1, runs: [ok(1), bad()] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['"All checks" said as a status (a dispatched run) counts as green', { 1: { behind: 1, runs: [], said: [{ context: 'All checks', state: 'success' }] } }, '1'],
  ['one main could not be taken into is passed over for that main, and the next green one is taken', { 1: { behind: 1, runs: [ok()], statuses: [{ context: 'Take main in', state: 'failure', description: `main ${MAIN.slice(0, 12)} could not be taken in` }] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['once main moves on, it is tried again', { 1: { behind: 1, runs: [ok()], statuses: [{ context: 'Take main in', state: 'failure', description: 'main bbbbbbbbbbbb could not be taken in' }] }, 2: { behind: 1, runs: [ok()] } }, '1'],
  ['nothing ready: none', {}, ''],
];
for (const [name, prs, want] of cases) {
  let got;
  try { got = pick(prs); } catch (e) { got = 'error: ' + String(e.stderr || e.message).slice(0, 300); }
  check(name, got === want, { want, got });
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
