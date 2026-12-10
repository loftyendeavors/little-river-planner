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
const at = x => s.at[x] || {};
if (s.down && new RegExp(s.down).test(p)) { process.stderr.write('HTTP 502\\n'); process.exit(1); }
if (/\\/commits\\/main$/.test(p)) out = { sha: s.main };
else if ((m = p.match(/\\/compare\\/[^.]+\\.\\.\\.([0-9a-f]+)$/))) out = { behind_by: at(m[1]).behind ?? 1 };
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)\\/check-runs/))) out = { check_runs: at(m[1]).runs || [] };
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)\\/statuses/))) out = [...(at(m[1]).said || []), ...(at(m[1]).take || [])];
else if ((m = p.match(/\\/commits\\/([0-9a-f]+)$/))) out = { commit: { committer: { date: at(m[1]).date || s.old } } };
else if ((m = p.match(/head_sha=([0-9a-f]+)/))) out = { workflow_runs: at(m[1]).going ? [{ name: 'Checks', status: 'in_progress' }] : [] };
if (out === null) { process.stderr.write('stand-in gh: no answer for ' + p + '\\n'); process.exit(1); }
const text = JSON.stringify(out);
if (j < 0) { process.stdout.write(text + '\\n'); process.exit(0); }
const r = require('child_process').spawnSync('jq', ['-r', a[j + 1]], { input: text, encoding: 'utf8' });
process.stdout.write(r.stdout); process.exit(r.status);
`, { mode: 0o755 });

const MAIN = 'aaaaaaaaaaaa0000000000000000000000000000', hours = h => new Date(Date.now() - h * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z');
const ok = (h = 0.2) => ({ status: 'completed', conclusion: 'success', completed_at: hours(h) });
const bad = (c = 'failure', h = 0.2) => ({ status: 'completed', conclusion: c, completed_at: hours(h) });
const said = (state, h = 0.2) => ({ context: 'All checks', state, updated_at: hours(h) });
const sha = n => String(n).repeat(40).slice(0, 40);
/** Runs the selection over pull requests { n: { behind, runs, said, take, going, date } }; returns the numbers picked. */
const last = { said: '' };
function pick(prs, down) {
  const state = { main: MAIN, at: {}, old: hours(30), down }, list = [];
  for (const [n, x] of Object.entries(prs)) { state.at[sha(n)] = x; list.push({ number: +n, branch: 'b' + n, at: sha(n) }); }
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state));
  fs.writeFileSync(path.join(dir, 'prs.json'), JSON.stringify(list));
  last.said = execFileSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...process.env, PATH: bin + ':' + process.env.PATH, STATE: path.join(dir, 'state.json'), ONLY: '', GITHUB_REPOSITORY: 'o/r', RUNNER_TEMP: dir }, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  return JSON.parse(fs.readFileSync(path.join(dir, 'prs.json'), 'utf8')).map(x => x.number).join(',');
}
// the description "send" writes, read out of the workflow, so that what "list" looks for is held to what "send" says (review of #284)
const said12 = (wf.match(/context="Take main in" -f description="([^"]*)\$named([^"]*)"/) || []).slice(1);
const named = (wf.match(/named=\$\(printf '%s' "\$\{tried:-\$MAIN\}" \| tr -cd '0-9a-f' \| cut -c1-(\d+)\)/) || [])[1];
check('"send" writes the status "list" reads: the main tried, cut to the same 12', said12.length === 2 && named === '12', { said12, named });
const refusedAt = main => [{ context: 'Take main in', state: 'failure', description: `${said12[0]}${main.slice(0, +named || 12)}${said12[1]}`, updated_at: hours(0.1) }];
const cases = [
  ['two green pull requests behind main: only the older takes main in', { 1: { behind: 2, runs: [ok()] }, 2: { behind: 1, runs: [ok()] } }, '1'],
  ['one has just taken main (a new commit, no run yet): it is in line, and no other takes main in', { 1: { behind: 0, date: hours(0.1) }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['an up-to-date one whose checks were never started (no result, no run, an hour old) no longer holds the line', { 1: { behind: 0, date: hours(2) }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['an up-to-date one whose checks are running holds the line', { 1: { behind: 0, going: true }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['an up-to-date one with a pending status and its run going holds the line', { 1: { behind: 0, said: [said('pending')], going: true }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['an old pending status with no run going (the run died) no longer holds the line', { 1: { behind: 0, said: [said('pending', 10)], date: hours(10) }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['an up-to-date one whose checks failed waits for a mend, and the next green one takes main in', { 1: { behind: 0, runs: [bad()] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['a cancelled run counts as not passed', { 1: { behind: 0, runs: [bad('cancelled')] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['an up-to-date one that passed over three hours ago and is still not merged no longer holds the line', { 1: { behind: 0, runs: [ok(4)] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['the same when it passed as a status (a dispatched run) over three hours ago', { 1: { behind: 0, said: [said('success', 4)] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['a pull request whose checks have not passed is not taken: none', { 1: { behind: 1, runs: [bad()] }, 2: { behind: 1, runs: [{ status: 'in_progress', conclusion: null }] } }, ''],
  ['one with a run of the checks going is not taken while it runs', { 1: { behind: 1, runs: [ok()], going: true }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['the newest "All checks" counts: passed before, failed since, is not green', { 1: { behind: 1, runs: [ok(1), bad()] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['"All checks" said as a status (a dispatched run) counts as green', { 1: { behind: 1, said: [said('success')] } }, '1'],
  ['an old passing status and a newer failed run: the newer, not green', { 1: { behind: 1, runs: [bad('failure', 0.1)], said: [said('success', 1)] }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['a newer passing run and an old failed status: the newer, so it holds the line', { 1: { behind: 0, runs: [ok(0.1)], said: [said('failure', 1)] }, 2: { behind: 1, runs: [ok()] } }, ''],
  ['one main could not be taken into is passed over for that main, and the next green one is taken', { 1: { behind: 1, runs: [ok()], take: refusedAt(MAIN) }, 2: { behind: 1, runs: [ok()] } }, '2'],
  ['once main moves on, it is tried again', { 1: { behind: 1, runs: [ok()], take: refusedAt('bbbbbbbbbbbb0000') }, 2: { behind: 1, runs: [ok()] } }, '1'],
  ['an answer from GitHub that cannot be read (the runs of a commit) picks none', { 1: { behind: 1, runs: [ok()] }, 2: { behind: 1, runs: [ok()] } }, '', 'head_sha='],
  ['the same when the comparison with main cannot be read', { 1: { behind: 1, runs: [ok()] } }, '', '/compare/'],
  ['an error after one was picked (the next pull request cannot be compared) still picks none', { 1: { behind: 1, runs: [ok()] }, 2: { behind: 1, runs: [ok()] } }, '', '/compare/.*\\.\\.\\.2'],
  ['nothing ready: none', {}, ''],
];
// what it says names the pull request it means: helpers that count runs must not take the loop's number (#258 was said as "#1")
{
  let got = '', said = '';
  try { got = pick({ 41: { behind: 0, going: true }, 42: { behind: 1, runs: [ok()] } }); said = last.said; } catch (e) { got = 'error: ' + String(e.stderr || e.message).slice(0, 300); }
  check('the line held says the pull request holding it, by its own number', got === '' && /#41 is up to date with main and in line/.test(said), { got, said });
  try { got = pick({ 51: { behind: 1, runs: [ok()], going: false, take: refusedAt(MAIN) }, 52: { behind: 1, runs: [ok()] } }); said = last.said; } catch (e) { got = 'error: ' + String(e.stderr || e.message).slice(0, 300); }
  check('a pull request passed over is said by its own number', got === '52' && /#51: main \(/.test(said), { got, said });
}
for (const [name, prs, want, down] of cases) {
  let got;
  try { got = pick(prs, down); } catch (e) { got = 'error: ' + String(e.stderr || e.message).slice(0, 300); }
  check(name, got === want, { want, got });
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
