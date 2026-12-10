// The Antigravity plugin's push/commit/write guard (.agents/plugins/lrf-dev/scripts/pre-tool-guard.mjs): payloads fed to the
// real script in a throwaway repository. It can block work, so a wrong deny or a missed push is a failed line here.
// node tests/agents_plugin_test.cjs <repo>   prints {"passed":N,"of":M,"failed":[...]}
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const repo = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const script = path.join(repo, '.agents/plugins/lrf-dev/scripts/pre-tool-guard.mjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lrf-guard-'));
const git = (...a) => execFileSync('git', ['-C', root, ...a], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
const put = (rel, text = 'x\n') => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
git('init', '-q', '-b', 'main');
git('config', 'user.email', 'guard@example.invalid'); git('config', 'user.name', 'guard');
for (const f of ['tools/shared.cjs', 'tests/verdict.py', 'CHANGELOG.md', 'README.md', 'tests/farm/data/backup-plan.json']) put(f);
git('add', '-A'); git('commit', '-q', '-m', 'start');

const run = (name, args, cwd = root) => {
  const r = spawnSync('node', [script], { input: JSON.stringify({ cwd, toolCall: { name, args } }), encoding: 'utf8', timeout: 10000 });
  try { return JSON.parse(r.stdout.trim().split('\n').pop()).decision || 'none'; } catch { return 'error: ' + (r.stderr || r.stdout).slice(0, 200); }
};
const cmd = c => run('run_command', { CommandLine: c, Cwd: root });
const write = rel => run('write_to_file', { TargetFile: path.join(root, rel) });

const results = [];
const expect = (label, got, want) => results.push(got === want ? null : `${label}: ${got}, wanted ${want}`);

// on main
expect('push origin HEAD on main', cmd('git push origin HEAD'), 'deny');
expect('plain push on main', cmd('git push'), 'deny');
expect('push origin main', cmd('git push origin main'), 'deny');
expect('push origin HEAD:main', cmd('git push origin HEAD:main'), 'deny');
expect('push origin feature on main', cmd('git push origin feature'), 'allow');
git('checkout', '-q', '-b', 'feature');
// on a feature branch
expect('push origin HEAD on a feature branch', cmd('git push origin HEAD'), 'allow');
expect('push -u origin feature', cmd('git push -u origin feature'), 'allow');
expect('push origin +main', cmd('git push origin +main'), 'deny');
expect('push --force origin main', cmd('git push --force origin main'), 'deny');
expect('push origin feature:main', cmd('git push origin feature:main'), 'deny');
expect('push origin :main (delete)', cmd('git push origin :main'), 'deny');
expect('push origin refs/heads/main', cmd('git push origin refs/heads/main'), 'deny');
expect('push --all', cmd('git push --all origin'), 'deny');
expect('git -C . push origin main', cmd('git -C . push origin main'), 'deny');
expect('sh -c "git push origin main"', cmd(`sh -c "git push origin main"`), 'deny');
expect('after && ', cmd('git status && git push origin +main'), 'deny');
expect('"main" only in a quoted body', cmd('gh pr create --title t --body "never git push origin main"'), 'allow');
expect('commit message that says push main', cmd('git commit -m "do not git push origin main"'), 'allow');
// commits: the index is read after the command's own git add
put('CHANGELOG.md', 'changed\n');
expect('add CHANGELOG then commit', cmd('git add CHANGELOG.md && git commit -m x'), 'deny');
expect('add -A then commit (CHANGELOG changed)', cmd('git add -A && git commit -m x'), 'deny');
expect('commit -am (CHANGELOG changed)', cmd('git commit -am x'), 'deny');
expect('commit -a -m (CHANGELOG changed)', cmd('git commit -a -m x'), 'deny');
expect('commit CHANGELOG.md (paths)', cmd('git commit -m x CHANGELOG.md'), 'deny');
git('checkout', '-q', '--', 'CHANGELOG.md');
put('README.md', 'changed\n');
expect('add README then commit', cmd('git add README.md && git commit -m x'), 'allow');
put('backup/plan.zip', 'zip');
put('js/built.js', 'built');
expect('add a zip then commit', cmd('git add backup/plan.zip && git commit -m x'), 'deny');
expect('add -A then commit (a zip is untracked)', cmd('git add -A && git commit -m x'), 'deny');
expect('add -f js/built.js then commit', cmd('git add -f js/built.js && git commit -m x'), 'deny');
expect('add the made-up farm', cmd('git add tests/farm && git commit -m x'), 'allow');
fs.rmSync(path.join(root, 'backup'), { recursive: true }); fs.rmSync(path.join(root, 'js'), { recursive: true });
// writes
expect('write tests/farm/data/backup-plan.json', write('tests/farm/data/backup-plan.json'), 'allow');
expect('write backup-plan.json elsewhere', write('backup-plan.json'), 'deny');
expect('write a zip', write('x/farm.zip'), 'deny');
expect('write js/built.js', write('js/built.js'), 'deny');
expect('write sw.js', write('sw.js'), 'deny');
expect('write CHANGELOG.md', write('CHANGELOG.md'), 'deny');
expect('write tests/counts.json', write('tests/counts.json'), 'deny');
expect('write tests/builds/x.json', write('tests/builds/x.json'), 'deny');
expect('write js/app.js', write('js/app.js'), 'allow');
// outside a planner repository nothing is judged
expect('push to main outside the repository', run('run_command', { CommandLine: 'git push origin main', Cwd: os.tmpdir() }), 'allow');

fs.rmSync(root, { recursive: true, force: true });
const failed = results.filter(Boolean);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
process.exit(failed.length ? 1 : 0);
