// The API reviewer (AGENTS.md section 4): one Messages API call per reading, no agent loop.
// Why not claude-code-action: it bills as Claude Code, which the planner-CI workspace's promotional
// API credit does not cover ("Credit balance is too low", Dec 8, 2026). A plain Messages call is API use.
// Lean by design: the diff, the changed files (T3 only) and the rules; nothing else from the repository.
import { execFileSync } from 'node:child_process';

const { GH_TOKEN, ANTHROPIC_API_KEY, REPO, PR, SHA, ASK = '', HEAD_DIR = '.' } = process.env;
// The rules a reading checks against come from main, never from the pull request under review:
// a pull request that edits AGENTS.md or tests/REVIEW.md is still judged by main's rules (#224).
// Fetch main only where the checkout lacks it (an old workflow's shallow head checkout). A full clone, like the
// API builder's, already has origin/main and is never touched: a --depth fetch there would make it shallow.
try { execFileSync('git', ['rev-parse', '--verify', '-q', 'refs/remotes/origin/main']); }
catch { execFileSync('git', ['fetch', '-q', '--depth', '1', 'origin', 'main:refs/remotes/origin/main']); }
const fromMain = (path) => execFileSync('git', ['show', `origin/main:${path}`], { encoding: 'utf8', maxBuffer: 8 << 20 });
const T3 = /^(js\/(engine|sowing|forecast|farmdates|week|succession|trays|waterfeed|store|sync|merge|snapshots)\.js|worker\/)/;
const NOTES = /^(README\.md|AGENTS\.md|CLAUDE\.md|(tests|tools|worker|\.github)\/.*\.md)$/;
const DIFF_CAP = 150_000, FILES_CAP = 120_000;

async function gh(path, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
  });
  if (!r.ok) throw new Error(`GitHub ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
const comment = (body) => gh(`issues/${PR}/comments`, { method: 'POST', body: JSON.stringify({ body }) });

const pr = await gh(`pulls/${PR}`);
let files = [];
for (let page = 1; page <= 10; page++) {
  const got = await gh(`pulls/${PR}/files?per_page=100&page=${page}`);
  files = files.concat(got);
  if (got.length < 100) break;
}
const names = files.map((f) => f.filename);
const removed = new Set(files.filter((f) => f.status === 'removed').map((f) => f.filename));

if (names.length && names.every((n) => NOTES.test(n))) {
  await comment(`Claude review (API) of ${SHA}\nT1 (notes only): no reading owed.`);
  process.exit(0);
}

const tier3 = names.some((n) => T3.test(n)) || /\bopus\b/i.test(ASK);
const model = tier3 ? 'claude-opus-5-5' : 'claude-sonnet-5-5';

let diff = files.map((f) => `--- ${f.filename} (${f.status}, +${f.additions} -${f.deletions})\n${f.patch ?? '(no text patch)'}`).join('\n\n');
if (diff.length > DIFF_CAP) diff = diff.slice(0, DIFF_CAP) + '\n\n[diff cut at the size cap; say so as a gap]';

let whole = '';
if (tier3) {   // a T3 reading needs the changed figure and record files whole, not only their hunks
  // The rules a T3 reading checks need these even when the pull request did not change them.
  const saving = names.some((n) => /^(js\/(store|sync|merge|snapshots)\.js|worker\/)/.test(n));
  const read = [...new Set([...names.filter((n) => T3.test(n)), 'tests/plan_shape.cjs', ...(saving ? ['js/merge.js'] : [])])];
  for (const n of read) {
    // Read as a git object at the head, never through the filesystem: a symlink in the pull request
    // (worker/x -> .git/config) would otherwise pull credentials into the prompt (#224).
    if (removed.has(n)) continue;   // deleted by this pull request: the diff shows it
    // Any other file not read leaves a marker, so the reading never passes over a file it did not see.
    let mode = '';
    try { mode = execFileSync('git', ['-C', HEAD_DIR, 'ls-tree', SHA, '--', n], { encoding: 'utf8' }).split(' ')[0]; }
    catch (e) { whole += `\n[${n} not read: ${String(e.message).split('\n')[0]}; say so as a gap]`; continue; }
    if (!mode) { whole += `\n[${n} not read: not at the head; say so as a gap]`; continue; }
    if (mode !== '100644' && mode !== '100755') { whole += `\n[${n} not read: not a plain file (mode ${mode}); say so as a gap]`; continue; }   // a symlink (120000) is never read
    let text;
    try { text = execFileSync('git', ['-C', HEAD_DIR, 'cat-file', 'blob', `${SHA}:${n}`], { encoding: 'utf8', maxBuffer: 8 << 20 }); }
    catch (e) { whole += `\n[${n} not read: ${String(e.message).split('\n')[0]}; say so as a gap]`; continue; }
    if (whole.length + text.length > FILES_CAP) { whole += `\n[${n} left out at the size cap]`; continue; }
    whole += `\n=== ${n} (at ${SHA})\n${text}`;
  }
}

const agents = fromMain('AGENTS.md');
const tiers = agents.slice(agents.indexOf('## 1.'), agents.indexOf('## 2.'));
const system = [
  'You are the independent reviewer of a pull request in the Little River Farm Planner. You did not build it and have no builder notes.',
  'Judge it only against these rules. Name the tier (T1 Polish, T2 Contained, T3 Critical). Report concrete defects only: for each, the file and line, the rule, the concrete failure (for saving and sync, two input plans and the wrong result) and a safe fix. No style, naming or formatting remarks, no praise, no summary of the change. If unsure, leave it out or mark it "question".',
  'Answer in this shape: a line "Tier: …", then "No findings." or a numbered list, most severe first. Keep it short.',
  '\n# Tiers (AGENTS.md section 1, as on main)\n' + tiers,
  '\n# Review rules (tests/REVIEW.md, as on main)\n' + fromMain('tests/REVIEW.md'),
].join('\n');
const user = `Pull request #${PR}: ${pr.title}\nHead: ${SHA}\n\n${(pr.body || '').slice(0, 4000)}\n\n# Diff\n${diff}${whole ? '\n\n# T3 files, whole (changed ones, plus the plan shape and merge rules they are checked against)\n' + whole : ''}`;

const r = await fetch('https://api.anthropic.com/v1/messages', {
  method: 'POST',
  headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
  // the model's thinking counts against max_tokens: a T3 reading of a large Worker spent all of 8000 thinking and wrote
  // nothing (#262, Dec 10, three readings cut off), so a reading by Opus may run to 20000 (still well inside one unstreamed request)
  body: JSON.stringify({ model, max_tokens: /opus/.test(model) ? 20000 : 8000, system, messages: [{ role: 'user', content: user }] }),
});
const out = await r.json();
if (!r.ok) {
  await comment(`Claude review (API, ${model}) of ${SHA} could not run: ${out.error?.type ?? r.status}: ${out.error?.message ?? ''}`);
  process.exit(1);
}
const text = out.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const u = out.usage || {};
// on a cut-off, say what the cap was spent on (block types and their sizes), so a cap too low is told from a reading too long
const spent = out.content.map((c) => `${c.type} ${String(c.text ?? c.thinking ?? '').length} chars`).join(', ');
const cut = out.stop_reason === 'max_tokens' ? `\n\n**Reading cut off at the length cap: findings incomplete. Not a passed gate.** (Spent on: ${spent || 'nothing returned'}.)` : '';
await comment(`Claude review (API, ${model}) of ${SHA}\n\n${text}${cut}\n\n<sub>${u.input_tokens ?? '?'} tokens in, ${u.output_tokens ?? '?'} out.</sub>`);
if (cut) process.exitCode = 1;
console.log(`model=${model} in=${u.input_tokens} out=${u.output_tokens}`);
