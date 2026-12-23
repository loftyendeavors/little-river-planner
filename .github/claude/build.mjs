// The API builder (AGENTS.md section 4): builds one issue on the planner-CI promotional API credit, not on chat usage.
// A plain Messages API tool loop (claude-code-action bills as Claude Code, which that credit does not cover).
// It reads and edits files in this checkout only, runs the quick checks, then pushes a branch, opens a ready pull
// request, starts "All checks" by dispatch and runs the API reviewer on it (a pull request opened with the workflow
// token starts no workflow by itself). It never merges. Started by "@claude build" on an issue (AGENTS.md section 1).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const { GH_TOKEN, ANTHROPIC_API_KEY, REPO, ISSUE } = process.env;
// The keys stay in this process only: nothing the build runs (tests/quick.sh) sees them, and the checkout keeps no
// credentials (persist-credentials: false), so code a build writes cannot reach GitHub or the API with them.
delete process.env.GH_TOKEN; delete process.env.ANTHROPIC_API_KEY;
const ROOT = process.cwd();
const MAX_TURNS = 40, OUT_CAP = 20_000;
const MODELS = { T1: 'claude-sonnet-5-6', T2: 'claude-sonnet-5-6', T3: 'claude-opus-5-6' };
const EFFORT = { T1: 'low', T2: 'medium', T3: 'high' };

async function gh(path, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
  });
  if (!r.ok) throw new Error(`GitHub ${path}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}
const say = (body) => gh(`issues/${ISSUE}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26, ...opts });

const stop = async (e) => { try { await say(`API builder stopped on an error: ${String(e?.message ?? e).slice(0, 300)}`); } finally { process.exit(1); } };
process.on('unhandledRejection', stop);
process.on('uncaughtException', stop);
const issue = await gh(`issues/${ISSUE}`);
if (!['OWNER', 'MEMBER', 'COLLABORATOR'].includes(issue.author_association)) {
  await say('API builder: only an issue written by the owner or a collaborator is built.'); process.exit(1);
}
// The tier is read from the template's own line, and only when that line names exactly one tier.
const tierLine = (issue.body || '').split('\n').find((l) => /^\s*\*\*Tier:\*\*/.test(l)) || '';
const named = [...new Set(tierLine.replace(/<!--.*?-->/g, '').match(/T[123]/g) || [])];
let tier = named.length === 1 ? named[0] : 'T2';
const model = MODELS[tier];
const T3 = /^(js\/(engine|sowing|forecast|farmdates|week|succession|trays|waterfeed|store|sync|merge|snapshots)\.js|worker\/)/;
const touched = new Set();   // only what the tools wrote is committed

// Paths: inside the checkout, never .git, never .github/ (a build may not change what runs with the key).
function safe(p) {
  const full = resolve(ROOT, p), rel = relative(ROOT, full);
  if (rel.startsWith('..')) throw new Error('outside the repository');
  if (/^(\.git(\/|$)|\.github(\/|$))/.test(rel)) throw new Error(`${rel} may not be touched by the builder`);
  return full;
}
function writable(p) {   // the scripts run_quick_checks runs are not the builder's to change
  const full = safe(p), rel = relative(ROOT, full);
  if (/^tests\/(quick|setup|env)\.sh$/.test(rel)) throw new Error(`${rel} is run by the builder and may not be changed by it`);
  touched.add(rel); return full;
}
const cap = (s) => (s.length > OUT_CAP ? s.slice(0, OUT_CAP) + `\n[cut at ${OUT_CAP} characters]` : s);

const tools = [
  { name: 'read_file', description: 'Read a file (UTF-8). Optional 1-based line range.', input_schema: { type: 'object', properties: { path: { type: 'string' }, from: { type: 'integer' }, to: { type: 'integer' } }, required: ['path'] } },
  { name: 'list_dir', description: 'List a directory.', input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'search', description: 'git grep -n for a regular expression, optionally limited to a path.', input_schema: { type: 'object', properties: { pattern: { type: 'string' }, path: { type: 'string' } }, required: ['pattern'] } },
  { name: 'edit_file', description: 'Replace exactly one occurrence of old with new in a file.', input_schema: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' } }, required: ['path', 'old', 'new'] } },
  { name: 'write_file', description: 'Create or overwrite a whole file.', input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
  { name: 'run_quick_checks', description: 'Run tests/quick.sh (the fast checks, no browser) and return the tail of its output.', input_schema: { type: 'object', properties: {} } },
  { name: 'finish', description: 'Call once when the build is done (or cannot be done). The title and body become the pull request; body says what changed, how it was checked, and anything left open.', input_schema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, done: { type: 'boolean' } }, required: ['title', 'body', 'done'] } },
];

function run(name, a) {
  switch (name) {
    case 'read_file': {
      const lines = readFileSync(safe(a.path), 'utf8').split('\n');
      const from = Math.max(1, a.from || 1), to = Math.min(lines.length, a.to || lines.length);
      return cap(lines.slice(from - 1, to).map((l, i) => `${from + i}\t${l}`).join('\n'));
    }
    case 'list_dir': return readdirSync(safe(a.path)).map((n) => (statSync(resolve(safe(a.path), n)).isDirectory() ? n + '/' : n)).join('\n');
    case 'search': try { return cap(sh('git', ['grep', '-n', '-E', '-e', a.pattern, '--', a.path || '.'])); } catch { return 'no match'; }
    case 'edit_file': {
      const f = writable(a.path), t = readFileSync(f, 'utf8'), n = t.split(a.old).length - 1;
      if (n !== 1) return `old text found ${n} times; it must occur exactly once`;
      writeFileSync(f, t.replace(a.old, () => a.new)); return 'edited';
    }
    case 'write_file': { const f = writable(a.path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, a.content); return 'written'; }
    case 'run_quick_checks':
      try { return cap(sh('sh', ['tests/quick.sh'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 }).slice(-OUT_CAP)); }
      catch (e) { return cap(`FAILED\n${(e.stdout || '') + (e.stderr || '')}`.slice(-OUT_CAP)); }
  }
  return 'unknown tool';
}

const agents = readFileSync('AGENTS.md', 'utf8');
const system = `You build one change to the Little River Farm Planner, unattended, in a checkout of main. Follow these rules exactly:\n\n${agents}\n\n` +
  `Work only from the issue's context pack: open the files it names and the module map; search wider only if they prove wrong. ` +
  `Keep the diff small and clean; tidy only what you touch. Never edit CHANGELOG.md or anything under .github/ (what runs with the key). ` +
  `Write the pull request title for a grower who has not read the code: it becomes this build's line in "What changed" in the app (one line on what is different on the page, nothing of any grower's plan). ` +
  `Do not edit js/built.js or sw.js (written when the site is built, never committed), nor js/pwa.js, fonts/ or the manifest by hand. ` +
  `Run run_quick_checks before finishing and fix what it reports. Never put a password, token, key or passphrase in. ` +
  `When done, or if the issue cannot be built as written, call finish once. You have at most ${MAX_TURNS} turns.`;
const messages = [{ role: 'user', content: `Issue #${ISSUE}: ${issue.title}\n\n${issue.body || ''}` }];

let usage = { in: 0, out: 0 }, result = null;
for (let turn = 0; turn < MAX_TURNS && !result; turn++) {
  // A dropped connection or an overloaded answer is tried again (three tries, 10 s then 30 s apart), not the end of the build.
  let r, out;
  for (let attempt = 1; ; attempt++) {
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 32000, output_config: { effort: EFFORT[tier] }, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools, messages }),
        signal: AbortSignal.timeout(600_000),
      });
      out = await r.json();
      if (r.ok || !(r.status === 429 || r.status >= 500) || attempt === 3) break;
    } catch (e) {
      if (attempt === 3) { await say(`API builder (${model}) lost the connection to the API three times on turn ${turn + 1}: ${e.cause?.message ?? e.message}`); process.exit(1); }
    }
    await new Promise((ok) => setTimeout(ok, attempt === 1 ? 10_000 : 30_000));
  }
  if (!r.ok) { await say(`API builder (${model}) stopped: ${out.error?.type ?? r.status}: ${out.error?.message ?? ''}`); process.exit(1); }
  usage.in += out.usage.input_tokens + (out.usage.cache_read_input_tokens || 0) + (out.usage.cache_creation_input_tokens || 0);
  usage.out += out.usage.output_tokens;
  if (out.stop_reason === 'refusal') { await say(`API builder (${model}) was stopped by a safety check${out.stop_details?.category ? ` (${out.stop_details.category})` : ''} on turn ${turn + 1}. Nothing was opened; this part needs another builder.`); process.exit(1); }
  messages.push({ role: 'assistant', content: out.content });
  const calls = out.content.filter((c) => c.type === 'tool_use');
  if (!calls.length) { messages.push({ role: 'user', content: 'Use the tools; call finish when done.' }); continue; }
  const answers = [];
  for (const c of calls) {
    if (c.name === 'finish') { result = c.input; answers.push({ type: 'tool_result', tool_use_id: c.id, content: 'ok' }); continue; }
    let text; try { text = run(c.name, c.input); } catch (e) { text = `error: ${e.message}`; }
    answers.push({ type: 'tool_result', tool_use_id: c.id, content: String(text) });
  }
  messages.push({ role: 'user', content: answers });
}
const spent = `${model}, ${usage.in} tokens in, ${usage.out} out`;

sh('git', ['checkout', '--', '.github']);   // belt and braces: nothing under .github/ leaves, whatever ran
const files = [...touched].filter((f) => sh('git', ['status', '--porcelain', '--', f]).trim());
const changed = files.length > 0;
if (!result || !result.done || !changed) {
  await say(`API builder did not open a pull request (${!result ? `turn cap of ${MAX_TURNS} reached` : !changed ? 'no change made' : 'it could not build this as written'}; ${spent}).\n\n${result?.body ?? ''}`);
  process.exit(result?.done === false || !result ? 1 : 0);
}

// js/built.js and sw.js are written when the site is built and never committed (#296): nothing is written here after the edits.
const sharedFailed = '', countsNote = '';
sh('git', ['checkout', '--', '.github']);

const branch = `build/issue-${ISSUE}-${Date.now().toString(36)}`;
sh('git', ['config', 'user.name', 'github-actions[bot]']);
sh('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
sh('git', ['checkout', '-b', branch]);
sh('git', ['add', '--', ...files]);
const tierPromoted = tier !== 'T3' && files.some((f) => T3.test(f));
if (tierPromoted) tier = 'T3';
sh('git', ['commit', '-q', '-m', `${result.title}\n\nBuilt from #${ISSUE} by the API builder (${model}).`]);
try {
  sh('git', ['push', '-q', `https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git`, branch]);
} catch (e) { await say(`API builder could not push its branch (${spent}).`); process.exit(1); }
let pr;
try {
const owed = tierPromoted ? `\n\n**Promoted to T3:** it changed ${files.filter((f) => T3.test(f)).join(', ')}. Opened as a draft: the design note, the before/after table, the deliberate faults and an exact-head Claude reading are owed before it is marked ready.` : '';
pr = await gh('pulls', { method: 'POST', body: JSON.stringify({ title: result.title, head: branch, base: 'main', draft: tierPromoted || !!sharedFailed, body: `**Tier: ${tier}**. Closes #${ISSUE}. Built by the API builder (${spent}).${owed}${sharedFailed ? `\n\n**Opened as a draft:** tools/shared.cjs failed, so the label and the built site are not written (message on the issue).` : ''}${countsNote}\n\n${result.body}` }) });
await gh('actions/workflows/checks.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: branch }) });
} catch (e) {
  await say(`API builder pushed \`${branch}\` but ${pr ? `could not start "All checks" on #${pr.number}` : 'could not open its pull request'}: ${e.message.slice(0, 300)}`);
  process.exit(1);
}
const sha = sh('git', ['rev-parse', 'HEAD']).trim();
if (tier !== 'T1') {
  try { sh('node', ['.github/claude/review.mjs'], { env: { ...process.env, GH_TOKEN, ANTHROPIC_API_KEY, PR: String(pr.number), SHA: sha, ASK: tierPromoted ? 'opus' : '' }, stdio: 'inherit' }); }
  catch { /* the reviewer posts its own failure on the pull request */ }
}
await say(`API builder opened #${pr.number} (${spent}). "All checks" started by dispatch${tier !== 'T1' ? '; the API reviewer has read it' : ''}. It merges on its gates, not by the builder.`);
