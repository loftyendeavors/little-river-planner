/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
// Which build goes up, and when (.github/workflows/pages.yml): the step that decides is run as it stands, with GitHub, the live site
// and the clock answered from here. What matters: growers get only what the evening walk was given, however late GitHub starts it,
// never a build with a fault the walk found, and an urgent fix at once.
//   node tests/evening_update_test.mjs
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const flow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
const lines = flow.slice(flow.indexOf('id: which')).split('\n'), first = lines.findIndex((l) => l.trim() === 'run: |') + 1;
const script = lines.slice(first, lines.findIndex((l, i) => i > first && /^ {6}- /.test(l))).map((l) => l.slice(10)).join('\n');
const dir = mkdtempSync(join(tmpdir(), 'evening-'));
const fake = (name, body) => { writeFileSync(join(dir, name), `#!/usr/bin/env bash\n${body}`); chmodSync(join(dir, name), 0o755); };
fake('gh', `node ${join(dir, 'gh.mjs')} "$@"\n`);
fake('curl', 'out=""; while [ $# -gt 0 ]; do [ "$1" = -o ] && out=$2; shift; done; printf "%s\\n" "$LIVE" > "$out"; printf 200\n');
fake('date', 'if [ "$*" = +%s ]; then exec /usr/bin/date -d "$NOW" +%s; fi; exec /usr/bin/date "$@"\n');
writeFileSync(join(dir, 'gh.mjs'), `
import { spawnSync } from 'node:child_process';
const world = JSON.parse(process.env.WORLD), path = process.argv.find((a) => a.startsWith('repos/')), ask = new URL('https://x/' + path), q = ask.searchParams;
const told = process.argv.indexOf('--jq');
let answer;
if (path.endsWith('/pages')) answer = { build_type: 'workflow', html_url: 'https://site/' };
else if (path.includes('/timeline')) answer = [{ event: 'labeled' }, ...world.holds.find((h) => path.includes('/issues/' + h.number + '/')).fixes.map((n) => ({ event: 'cross-referenced', source: { issue: { number: n, pull_request: { merged_at: 'then' } } } })), { event: 'cross-referenced', source: { issue: { number: 8, pull_request: { merged_at: null } } } }, { event: 'cross-referenced', source: { issue: { number: 9 } } }];
else if (path.includes('/pulls/')) answer = { merge_commit_sha: path.at(-1).repeat(40) };   // a pull request's number here is its commit's
else if (path.includes('/commits/')) answer = { commit: { committer: { date: world.main.find((c) => path.endsWith(c.sha)).at } } };
else if (path.includes('/issues')) answer = world.holds.filter((h) => h.state === q.get('state') && q.get('labels') === 'hold-publish' && (h.closed_at || '9') >= (q.get('since') || ''));
else if (path.includes('/runs')) answer = { workflow_runs: world.main.map(({ sha, ran }) => ({ head_sha: sha, status: ran ? 'completed' : 'in_progress', conclusion: ran || null })) };
else if (path.includes('/commits')) answer = world.main.map(({ sha, at }) => ({ sha, commit: { committer: { date: at } } }));
else if (path.includes('/compare/')) {
  const [from, to] = path.split('/compare/')[1].split('...').map((sha) => world.main.findIndex((c) => c.sha === sha));
  answer = { status: to < from ? 'ahead' : to > from ? 'behind' : 'identical', commits: world.main.slice(to, from).map(({ sha, says }) => ({ sha, commit: { message: says || 'A change' } })) };
}
if (told < 0) console.log(JSON.stringify(answer));
else process.stdout.write(spawnSync('jq', ['-r', process.argv[told + 1]], { input: JSON.stringify(answer), encoding: 'utf8' }).stdout);
`);

const sha = (n) => String(n).repeat(40);
// the walk of December 30 begins at 9:13 pm in Massachusetts, 2:13 am UTC
const night = [
  { sha: sha(4), at: '2026-12-31T04:00:00Z', ran: 'success' },   // after the walk began
  { sha: sha(3), at: '2026-12-31T01:50:00Z', ran: 'failure' },
  { sha: sha(2), at: '2026-12-31T01:00:00Z', ran: 'success' },   // the evening's build
  { sha: sha(1), at: '2026-12-30T01:00:00Z', ran: 'success' },   // live
];
function goes({ now, event = 'schedule', live = sha(1), holds = [], main = night, checked = sha(4) }) {
  const out = join(dir, 'out');
  writeFileSync(out, '');
  const run = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'a/b', GITHUB_OUTPUT: out, CHECKS: 'checks.yml', EVENT: event, CHECKED: checked, WALK: '21:13', NOW: now, LIVE: live, WORLD: JSON.stringify({ main, holds }) } });
  const said = readFileSync(out, 'utf8');
  return run.status !== 0 ? `red: ${run.stderr}` : said.includes('go=true') ? /sha=(\d)/.exec(said)[1] : 'waits';
}
let passed = 0;
const failed = [];
const check = (name, is, want) => { if (is === want) passed += 1; else failed.push(`${name}: ${is}, not ${want}`); };

check('the evening’s timer takes the newest passed build the walk was given', goes({ now: '2026-12-31T04:15:00Z' }), '2');
check('seven hours late, it takes the same', goes({ now: '2026-12-31T11:54:00Z' }), '2');
check('a later timer finds it live', goes({ now: '2026-12-31T05:22:00Z', live: sha(2) }), 'waits');
check('after the walk, the end of a run of checks does as the timer would', goes({ now: '2026-12-31T05:00:00Z', event: 'workflow_run' }), '2');
check('while the walk goes on, it waits', goes({ now: '2026-12-31T03:00:00Z', event: 'workflow_run' }), 'waits');
check('in summer the walk begins an hour earlier by the world’s clock', goes({ now: '2027-07-02T04:15:00Z', main: [{ ...night[2], at: '2027-07-02T01:20:00Z' }, { ...night[2], sha: sha(5), at: '2027-07-02T01:10:00Z' }, night[3]] }), '5');
const urgent = [{ ...night[0], says: 'A fix\n\n[publish now]\n' }, ...night.slice(1)];
check('an urgent fix goes up at once', goes({ now: '2026-12-31T19:00:00Z', event: 'workflow_run', main: urgent, live: sha(2) }), '4');
check('an urgent fix that is live already is not urgent again', goes({ now: '2026-12-31T02:30:00Z', event: 'workflow_run', main: urgent, live: sha(4) }), 'waits');
const hold = (more) => [{ number: 7, state: 'closed', created_at: '2026-12-31T02:50:00Z', closed_at: '2026-12-31T03:40:00Z', state_reason: 'completed', fixes: [], ...more }];
check('an open hold stops the evening', goes({ now: '2026-12-31T04:15:00Z', holds: hold({ state: 'open' }) }), 'waits');
check('and an urgent fix', goes({ now: '2026-12-31T04:15:00Z', event: 'workflow_run', main: urgent, holds: hold({ state: 'open' }) }), 'waits');
check('a fault the walk found and since mended is still in the build the walk was given', goes({ now: '2026-12-31T11:54:00Z', holds: hold() }), 'waits');
check('one that proved to be no fault holds nothing', goes({ now: '2026-12-31T11:54:00Z', holds: hold({ state_reason: 'not_planned' }) }), '2');
const older = (fixes, more) => hold({ created_at: '2026-12-30T02:50:00Z', fixes, ...more });
check('an older fault whose fix is in the build, closed by the walk, holds nothing', goes({ now: '2026-12-31T04:15:00Z', holds: older([1, 2]) }), '2');
check('an older fault mended only after the walk began is still in the build', goes({ now: '2026-12-31T04:15:00Z', holds: older([1, 4]) }), 'waits');
check('a fix the walk had, whose checks failed, is not in the older build that would go up', goes({ now: '2026-12-31T04:15:00Z', holds: older([3]) }), 'waits');
check('and it is not when the merge itself closed the issue before the walk', goes({ now: '2026-12-31T04:15:00Z', holds: older([3], { closed_at: '2026-12-31T01:50:01Z' }) }), 'waits');
check('an older fault closed with no fix to be seen is taken as still there', goes({ now: '2026-12-31T04:15:00Z', holds: older([]) }), 'waits');
check('a fault closed before the build was made holds nothing', goes({ now: '2026-12-31T04:15:00Z', holds: older([], { closed_at: '2026-12-30T20:00:00Z' }) }), '2');
check('main’s newest of that moment, passing late, still goes up over the older one', goes({ now: '2026-12-31T19:00:00Z', event: 'workflow_run', live: sha(2), main: [night[0], { ...night[1], ran: 'success' }, ...night.slice(2)] }), '3');
check('an older build never takes the place of a newer one whose checks failed when run again', goes({ now: '2026-12-31T19:00:00Z', event: 'workflow_run', live: sha(4), main: [{ ...night[0], ran: 'failure' }, ...night.slice(1)] }), 'waits');
check('by hand, the newest that passed goes up', goes({ now: '2026-12-31T19:00:00Z', event: 'workflow_dispatch' }), '4');
rmSync(dir, { recursive: true });
console.log(JSON.stringify({ passed, of: passed + failed.length, failed }));
process.exitCode = failed.length ? 1 : 0;
