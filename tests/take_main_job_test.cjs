// The job that takes main into every open pull request (.github/workflows/take-main.yml), read as text, without running it:
// no code of a branch runs where there is a key that can write.
//   node tests/take_main_job_test.cjs <the repository>
// The merge runs a branch's own helpers, so the job that merges ("take") must have no key: no token in its environment, none
// left by the checkout, the least it can be given to read. The job that pushes and comments ("send") must run nothing from any
// branch, and must take which pull request, which branch and which commit from the list read with a key ("list"), not from
// what "take" handed on, and push only onto the commit the branch was read at. It then starts the checks for the branch.
// And the checks it starts (.github/workflows/checks.yml), read the same way: GitHub does not count the checks of a run started
// by dispatch for the protection of main, so such a run says "All checks" as a commit status on the commit it checked, with the
// outcome of "All checks", from a job that may write only statuses and runs nothing of any branch; no job that runs a branch's
// code is given a key that writes.
const fs = require('fs'), path = require('path');
const [REPO] = process.argv.slice(2).map(p => path.resolve(p));
const results = [], failed = [];
let done = false;
process.on('exit', () => { console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, finished: done })); });
const check = (name, ok, detail) => { results.push(name); if (!ok) failed.push(detail === undefined ? name : { name, detail }); };

// a workflow read as text: its head (everything above "jobs:") and each job's lines, by the job's key
const read = file => {
  const lines = fs.readFileSync(path.join(REPO, file), 'utf8').split('\n');
  const at = lines.findIndex(l => l === 'jobs:');
  const jobs = {};
  let name = null;
  for (const line of lines.slice(at + 1)) {
    const m = line.match(/^ {2}([\w-]+):\s*$/);
    if (m) { name = m[1]; jobs[name] = []; continue; }
    if (name) jobs[name].push(line);
  }
  return { jobs, head: lines.slice(0, at).join('\n') };
};
const { jobs, head } = read('.github/workflows/take-main.yml');
const job = n => (jobs[n] || []).join('\n');
// the permissions a job is given: the lines under its "permissions:", until the next key at the same depth
const permsOf = js => n => { const j = js[n] || [], i = j.findIndex(l => /^ {4}permissions:/.test(l)); if (i < 0) return null; if (/permissions:\s*\{\}\s*$/.test(j[i])) return {}; const out = {}; for (const l of j.slice(i + 1)) { const m = l.match(/^ {6}([\w-]+):\s*(\w+)/); if (!m) break; out[m[1]] = m[2]; } return out; };
const perms = permsOf(jobs);
const KEY = /GH_TOKEN|github\.token|secrets\.|GITHUB_TOKEN/;
// what a job runs: its lines without comments and without the words it writes (inside single quotes)
const commandsOf = t => t.split('\n').filter(l => !/^\s*#/.test(l)).map(l => l.replace(/'[^']*'/g, "''").replace(/\s#\s.*$/, '')).join('\n');
const RUNS = /\bnode\b|python3?\b|\bsh tests|\bbash tests|tools\/|tests\/\w+\.(cjs|py|sh)|npm |npx /g;

check('the three jobs are there, and nothing is given to the workflow as a whole', !!jobs.list && !!jobs.take && !!jobs.send && Object.keys(jobs).length === 3 && /^permissions:\s*\{\}\s*$/m.test(head), { jobs: Object.keys(jobs) });
check('"list" may only read (pull requests, the repository to compare, checks, statuses, runs), and checks nothing out',
  JSON.stringify(perms('list')) === '{"pull-requests":"read","contents":"read","checks":"read","statuses":"read","actions":"read"}' && !/actions\/checkout/.test(job('list')) && !/: write/.test(job('list')), perms('list'));
// one at a time (owner's word, Dec 9): unless a branch is named, only the next in line takes main in, and none while one is in line
check('unless a branch is named by hand, main goes to one pull request at a time: the oldest green one behind main, and none while one is up to date and not red or stalled (its behaviour: take_main_select_test.cjs)',
  /if \[ -z "\$ONLY" \]; then/.test(job('list')) && /sort_by\(\.number\)/.test(job('list')) && /if \[ "\$behind" = 0 \]; then\n\s+case "\$v" in/.test(job('list'))
    && /if \[ "\$pick" = '\[\]' \] && ! running "\$at"; then/.test(job('list')) && /if \[ -e "\$err" \]; then [^\n]*pick='\[\]'/.test(job('list')) && /if \[ -n "\$inline" \]; then [^\n]*pick='\[\]'; fi/.test(job('list')));
check('a run of the checks that ended starts it, so a pull request that has just gone green is seen', /\n {2}workflow_run:\n {4}workflows: \[Checks\]\n {4}types: \[completed\]\n/.test(head));
check('the line also runs every half hour, so a line released by time moves on by itself', /\n {2}schedule:\n {4}- cron: '[^']+'\n/.test(head));
check('when main could not be taken into a branch, "send" starts the line again at once (not for a branch named by hand), only once the status naming main is written',
  /then refused_any=1\n/.test(job('send')) && /if \[ -n "\$refused" \] && \[ \$\{#named\} = 12 \]; then/.test(job('send')) && (job('send').match(/\n\s+refused=1\n/g) || []).length === 4 && /elif \[ "\$code" = 0 \] && \[ -z "\$made" \]; then\n[^\n]*\n\s+refused=1\n/.test(job('send')) && !/grep -q 'push was refused'/.test(job('send')) && /if \[ -z "\$ONLY" \] && \[ -n "\$refused_any" \]; then gh workflow run take-main\.yml --repo "\$GITHUB_REPOSITORY"/.test(job('send')));
check('a request by hand for a named branch waits in a group of its own, so the line never replaces it',
  /^ {2}group: take-main\$\{\{ github\.event\.inputs\.branch && format\('-\{0\}', github\.event\.inputs\.branch\) \|\| '' \}\}\s*$/m.test(head));
check('"take" may only read the repository, has no key in it, and its checkout leaves none behind',
  JSON.stringify(perms('take')) === '{"contents":"read"}' && !KEY.test(job('take')) && /persist-credentials:\s*false/.test(job('take')), { perms: perms('take'), key: (job('take').match(KEY) || [])[0] || null });
check('"take" is one job a pull request, from the list, each handing on an artifact named for its own pull request',
  /matrix:\n\s+pr: \$\{\{ fromJSON\(needs\.list\.outputs\.prs\) \}\}/.test(job('take')) && /name: taken-\$\{\{ matrix\.pr\.number \}\}/.test(job('take')) && /AT: \$\{\{ matrix\.pr\.at \}\}/.test(job('take')));
check('"send" reads each pull request’s outcome and commit only from that pull request’s own artifact', /IN="\$RUNNER_TEMP\/in\/taken-\$number"/.test(job('send')) && !/outcomes\.jsonl/.test(job('send')));
check('"take" runs the tool kept from main, not the branch’s own copy', /cp tools\/take_main\.cjs "\$TOOL"/.test(job('take')) && /node "\$TOOL"/.test(job('take')) && !/node tools\//.test(job('take')));
// only pull requests that are ready take main in; a draft only when named by hand
check('main is taken into ready pull requests only, all of them on a push to main or a pull request marked ready; a draft only when named by hand',
  /select\(env\.ONLY == "" or \.headRefName == env\.ONLY\) \| select\(env\.ONLY != "" or \(\.isDraft \| not\)\)/.test(job('list')) && /isDraft/.test(job('list'))
    && /ONLY: \$\{\{ github\.event\.inputs\.branch \}\}\s*$/m.test(job('list')));
check('the only pull request event that starts it is a pull request marked ready, and it still lists only this repository\'s branches',
  /\n {2}pull_request_target:\n {4}types: \[ready_for_review\]\n/.test(head) && !/\n {2}pull_request:/.test(head) && /select\(\.isCrossRepository \| not\)/.test(job('list')));
// what "send" runs
const runs = commandsOf(job('send')).match(RUNS) || [];
check('"send" runs nothing of any branch or of the repository', runs.length === 0 && /sparse-checkout:/.test(job('send')) && !/\bref:/.test(job('send')), runs);
check('"send" takes the pull request, its branch and its commit from "list", and pushes only onto that commit',
  /PRS: \$\{\{ needs\.list\.outputs\.prs \}\}/.test(job('send')) && /branch=\$\(printf '%s' "\$pr" \| jq -r \.branch\)/.test(job('send')) && /--force-with-lease="refs\/heads\/\$branch:\$at"/.test(job('send')) && !/branch=[^\n]*\$IN/.test(job('send')));
check('"send" goes on to tell each pull request when nothing at all was handed on', /download-artifact@v4\n\s+continue-on-error: true/.test(job('send')) && /if: always\(\)/.test(job('send')));
check('"send" pushes with no hook of the repository run', /core\.hooksPath=\/dev\/null push --no-verify/.test(job('send')));
// after the push it starts the checks on the branch it pushed (a push with this key starts none by itself)
check('"send" starts the checks on the branch it pushed', /\n\s+(if )?gh workflow run checks\.yml --repo "\$GITHUB_REPOSITORY" --ref "\$branch"/.test(job('send')));

// The checks it starts
const C = read('.github/workflows/checks.yml'), cjob = n => (C.jobs[n] || []).join('\n'), cperms = permsOf(C.jobs);
const said = Object.keys(C.jobs).filter(n => /\/statuses\//.test(cjob(n)) || cperms(n) && 'statuses' in cperms(n));
const counted = said.length === 1 ? said[0] : null, cj = counted ? cjob(counted) : '';
check('the checks name their verdict "All checks", the name the protection of main waits for, in a full run only',
  /^ {4}name: \$\{\{ needs\.plan\.outputs\.mode == 'full' && 'All checks' \|\| 'Fast checks' \}\}\s*$/m.test(cjob('all')) && /^ {4}needs: \[plan, scope, part, lint\]\s*$/m.test(cjob('all')) && !/^ {4}name: All checks\s*$/m.test(Object.values(C.jobs).map(j => j.join('\n')).join('\n')), { all: (cjob('all').match(/^ {4}name: .*$/m) || [])[0] || null });
// two tiers: which run does what is decided in one job, from the event, so that no job runs twice for a commit of a pull request
const plan = cjob('plan');
check('the checks run on a push to a branch, on a pull request and by dispatch', /^on:\n {2}push:\n {4}branches: \['\*\*'\]\n {2}pull_request:\n {2}workflow_dispatch:\n/m.test(C.head));
check('a pull request, dispatch and main run in full; a branch with a pull request open runs nothing more, unless the pull request conflicts with main (then the fast tier, and a word that the full checks wait); any other branch runs the fast tier',
  /pull_request\|workflow_dispatch\) mode=full/.test(plan) && /\[ "\$REF" = refs\/heads\/main \]; then mode=full/.test(plan) && /if \[ -z "\$number" \]; then mode=fast/.test(plan) && /if \[ "\$mergeable" = false \]; then\n\s+mode=fast/.test(plan) && /else mode=none /.test(plan) && /fast\) parts='\["node"\]'/.test(plan));
check('the parts, lint and the last job wait for the plan, and the parts and lint do not run when a pull request will',
  /needs: \[plan, scope\]/.test(cjob('part')) && /needs: \[plan, scope\]/.test(cjob('lint')) && /mode != 'none'/.test(cjob('part')) && /mode != 'none'/.test(cjob('lint')) && /matrix:\n\s+part: \$\{\{ fromJSON\(needs\.plan\.outputs\.parts\) \}\}/.test(cjob('part')));
check('the plan may only read the pull requests, checks nothing out and runs nothing of any branch',
  JSON.stringify(cperms('plan')) === '{"pull-requests":"read"}' && !/actions\/checkout/.test(plan) && !(commandsOf(plan).match(RUNS) || []).length, { perms: cperms('plan'), runs: commandsOf(plan).match(RUNS) });
check('a run that did not run every part does not pass as "All checks": the last job fails unless every part and lint passed, but for a branch with a pull request open',
  /if \[ "\$MODE" = none \]; then[^\n]*exit 0; fi/.test(cjob('all')) && /test "\$\{\{ needs\.part\.result \}\}" = "success" && test "\$\{\{ needs\.lint\.result \}\}" = "success"/.test(cjob('all')));
check('a branch\'s pull request run and dispatched run share one concurrency group, a push run has its own, and on main each push has its own group and is never cancelled',
  /^concurrency:\n {2}group: checks-\$\{\{ github\.event_name == 'push' && 'push-' \|\| '' \}\}\$\{\{ github\.head_ref \|\| github\.ref_name \}\}\$\{\{ github\.ref == 'refs\/heads\/main' && format\('-\{0\}', github\.sha\) \|\| '' \}\}\n {2}cancel-in-progress: \$\{\{ github\.ref != 'refs\/heads\/main' \}\}\n/m.test(C.head + '\njobs:'));
check('a pull request is checked at its own commit, not at GitHub\'s merge of it with main', /ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/.test(cjob('part')) && /ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/.test(cjob('lint')));
// a commit that changes only notes about the planner skips the parts and lint, and only then: "scope" decides, reads git alone and
// runs nothing of the branch; the last job passes a skip only when "scope" passed and said so
check('"scope" reads git alone, runs nothing of the repository, leaves no key behind, and waits for the plan',
  !!C.jobs.scope && !(commandsOf(cjob('scope')).match(RUNS) || []).length && /persist-credentials:\s*false/.test(cjob('scope')) && !KEY.test(cjob('scope')) && cperms('scope') === null
    && /^ {4}needs: plan\s*$/m.test(cjob('scope')) && /mode != 'none'/.test(cjob('scope')));
check('the parts and lint are skipped only when "scope" says only notes changed',
  ['part', 'lint'].every(n => /^ {4}if: \$\{\{ needs\.plan\.outputs\.mode != 'none' && needs\.scope\.outputs\.docs_only != 'true' \}\}\s*$/m.test(cjob(n))));
check('the last job passes a skip only when "scope" passed and said only notes changed, and otherwise wants every part and lint',
  /if \[ "\$SCOPE" = success \] && \[ "\$DOCS" = true \] && \[ "\$PART" = skipped \] && \[ "\$LINT" = skipped \]; then [^\n]*exit 0; fi\n\s+if \[ -n "\$NOTE" \]/.test(cjob('all')));
// the pattern of notes, held to paths: a note passes alone; code, a served file, a workflow, DESIGN.md (tools/scale.mjs reads it),
// an unknown root note and a rename (both its names, as --no-renames lists them) do not
const pat = (cjob('scope').match(/grep -Ev '([^']+)'/) || [])[1];
const notesOnly = files => !!pat && files.length > 0 && files.every(f => new RegExp(pat).test(f));
const NOTES = [['README.md'], ['AGENTS.md', 'CLAUDE.md'], ['tests/README.md', 'tests/REVIEW.md'], ['tools/README.md'], ['worker/x/y.md'], ['.github/notes.md'],
  // the API builder's and reviewer's own scripts: no part reads them and the site serves none of them
  ['.github/claude/build.mjs'], ['.github/claude/review.mjs', '.github/claude/review.md'], ['.github/claude/build.mjs', 'README.md']];
const NOT = [['DESIGN.md'], ['notes.md'], ['CHANGELOG.md'], ['js/sync.js'], ['js/x.md'], ['css/README.md'], ['index.html'], ['.github/workflows/checks.yml'], ['tests/run.sh'],
  ['AGENTS.md', 'js/ui.js'], ['js/sync.js', 'tests/sync.md'], ['tests/README.md.js'], ['README.md.bak'], ['"tests/odd\\tname.md"'],
  ['.github/claude/build.mjs', 'js/ui.js'], ['.github/workflows/claude-build.yml'], ['.github/claude/build.mjs', '.github/workflows/claude-build.yml'], ['.github/claude/deep/x.mjs'],
  ['.github/claude/build.mjs.bak'], ['.github/claude/build.js'], ['.github/x.mjs'], ['tools/scale.mjs'], ['tools/claude/build.mjs']];
check('"scope" counts only notes about the planner as notes, both names of a file moved, and runs everything for the rest',
  /git diff --no-renames --name-only/.test(cjob('scope')) && NOTES.every(notesOnly) && !NOT.some(notesOnly),
  { pattern: pat || null, missed: NOTES.filter(f => !notesOnly(f)), passed: NOT.filter(notesOnly) });
check('a run of the checks started by dispatch says "All checks" as a commit status, on the commit it checked, from one job',
  !!counted && /^ {4}if: \$\{\{ [^\n]*github\.event_name == 'workflow_dispatch'[^\n]*\}\}\s*$/m.test(cj) && /gh api -X POST "repos\/\$GITHUB_REPOSITORY\/statuses\/\$GITHUB_SHA"/.test(cj) && /-f context="All checks" /.test(cj),
  { jobs: said });
check('the status follows the outcome of "All checks": success only when it passed, and said whatever it concluded',
  !!counted && /^ {4}needs: all\s*$/m.test(cj) && /OUTCOME: \$\{\{ needs\.all\.result \}\}/.test(cj) && /if \[ "\$OUTCOME" = success \]; then state=success; [^\n]*else state=failure;/.test(cj)
    && (cj.match(/state=success/g) || []).length === 1 && /^ {4}if: \$\{\{ !cancelled\(\) && /m.test(cj));
{
  // the checks are started only once the branch names the commit just pushed, so the run checks (and marks) that commit
  const sj = jobs.send.join('\n'), wait = sj.indexOf('--jq .commit.sha'), start = sj.indexOf('gh workflow run checks.yml');
  const seenIf = sj.indexOf('if [ -n "$seen" ]; then'), miss = sj.indexOf('the branch was not seen at $made');
  check('the checks for a branch are started only after the branch is seen at the commit pushed',
    wait > 0 && seenIf > wait && start > seenIf && miss > start && /= "\$made" \] && \{ seen=1; break; \}/.test(sj), { wait, seenIf, start, miss });
  // a miss starts nothing, warns, and the pull request is not told its checks are running
  const after = sj.slice(sj.indexOf('else', start), sj.indexOf('fi', miss));
  check('a branch not seen at the commit pushed starts no checks, is warned about, and its comment does not say the checks are running',
    /::warning::#\$number: the branch was not seen at \$made/.test(after) && !/gh workflow run/.test(after) && !/are running again/.test(after)
    && /%s Pull the branch/.test(sj) && !/main \(%s\) was taken into this branch by itself[^\n]*The checks are running again/.test(sj));
  // a dispatch that fails, or a run not seen on the commit pushed, is not reported as running
  const ran = sj.slice(seenIf, sj.indexOf('else', sj.indexOf('if [ -n "$started" ]')));
  check('the pull request is told its checks are running only once a run is seen on the commit pushed',
    /if gh workflow run checks\.yml[^\n]*; then/.test(sj) && /event=workflow_dispatch[^\n]*head_sha[^\n]*= "\$made" \] && \{ started=1; break; \}/.test(sj)
    && /if \[ -n "\$started" \]; then running='The checks are running again/.test(ran) && (sj.match(/are running again/g) || []).length === 1);
}
check('the job that says the status may only write statuses, checks nothing out, uses no action and runs nothing of the repository',
  !!counted && JSON.stringify(cperms(counted)) === '{"statuses":"write"}' && !/^\s*(- )?uses:/m.test(cj) && !(commandsOf(cj).match(RUNS) || []).length,
  { perms: counted && cperms(counted), runs: commandsOf(cj).match(RUNS) });
check('no other job of the checks, all of which run the branch\'s code, is given a key that writes',
  /^permissions:\n {2}contents: read\s*$/m.test(C.head) && Object.keys(C.jobs).filter(n => n !== counted).every(n => Object.values(cperms(n) || {}).every(v => v === 'read' || v === 'none')),
  { jobs: Object.keys(C.jobs).map(n => [n, cperms(n)]) });
// a pull request runs the built site as a smoke set, and main all of it (#264): the plan swaps site1 … site12 for smoke1 and smoke2
// only off main, and not for a pull request that changes a T3 file. The T3 files are read from AGENTS.md, so that a file added
// there and not here fails this line; run.sh runs both smoke parts, and counts.json counts them
{
  const t3 = [...(fs.readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8').match(/^- \*\*T3 files\.\*\*.*$/m) || [''])[0].matchAll(/`(js\/[\w.-]+\.js|worker\/)`/g)].map(m => m[1]);
  const guard = (plan.match(/grep -E '([^']+)'/) || [])[1] || '';
  const covered = t3.filter(f => { try { return new RegExp(guard).test(f.endsWith('/') ? f + 'x.js' : f); } catch (_) { return false; } });
  const RUN = fs.readFileSync(path.join(REPO, 'tests/run.sh'), 'utf8'), COUNTS = JSON.parse(fs.readFileSync(path.join(REPO, 'tests/counts.json'), 'utf8'));
  check('a pull request checks the built site as a smoke set, main and a pull request that changes a T3 file all of it',
    /if \[ "\$mode" = full \] && \[ "\$REF" != refs\/heads\/main \]; then/.test(plan) && /parts='\["node","build","app1","app2","app3","app4","app5","app6","app7","new","off","smoke1","smoke2","screens"\]'/.test(plan)
      && /whole="no pull request found"/.test(plan) && t3.length >= 13 && covered.length === t3.length && !new RegExp(guard).test('js/map.js')
      && /^\s+smoke1\) sh \$T\/b\.sh /m.test(RUN) && /^\s+smoke2\) sh \$T\/b\.sh /m.test(RUN) && !!COUNTS.smoke1 && !!COUNTS.smoke2,
    { t3, missed: t3.filter(f => !covered.includes(f)) });
}
done = true;
