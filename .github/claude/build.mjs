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
const MODELS = { T1: 'claude-haiku-5-5', T2: 'claude-sonnet-5-5', T3: 'claude-opus-5-5' };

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
  `A build that changes what a browser is served (js/, css/app.css, index.html, the manifest, icons) must add ONE new file under tests/builds/, named for the build (tests/builds/the-bed-panel.json), and leave the files already there alone. ` +
  `It holds: "build" (one line on the build), "words" (scripts in which only strings or comments differ), "code" (scripts whose program differs), "added", "removed" (scripts), "page" (any other served file, not sw.js nor js/built.js), "screens" (screens that will look different, if any), ` +
  `and "changes": { "did": "one line, at least 10 characters, on what is different on the page", "steps": ["one to three things to try, each saying what should be seen"] }, with nothing else inside "changes", written for a grower who has not read the code and with nothing of any grower's plan in it. ` +
  `Copy the shape of a recent file in tests/builds/. A build that changes nothing a browser is served has no file there and no "changes". ` +
  `Do not edit js/built.js, index.html, sw.js, js/pwa.js, fonts/ or the manifest by hand: after you finish, the builder runs tools/shared.cjs, which writes them and refuses an entry without "changes" (did and steps). ` +
  `Run run_quick_checks before finishing and fix what it reports. Nothing of the owner's farm goes in. ` +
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
        headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 16000, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools, messages }),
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

// The files every build used to rewrite by hand (tests/README.md "Making a build", step 2): label, "What changed" and the built site.
// Run as the README says, after the model's last edit. A failure is told on the issue and the pull request is opened as a draft.
const SHARED_PATHS = ['js/built.js', 'index.html', 'sw.js', 'js/pwa.js', 'css', 'fonts', 'manifest.webmanifest'];
let sharedFailed = '';
// tools/shared.cjs runs the code of tools/app_folder.cjs and tools/build_site.cjs (nothing else: they need only node's own modules).
// If the build edited any of the three, that code would run beside what the build is, so the builder does not run it and opens nothing.
const SHARED_CODE = ['tools/shared.cjs', 'tools/app_folder.cjs', 'tools/build_site.cjs'];
const editedTool = SHARED_CODE.filter((f) => touched.has(f));
if (editedTool.length) {
  await say(`API builder did not open a pull request: the build edited ${editedTool.join(', ')}, which the builder runs to write the label and the built site (${spent}). A change to the build tool is built from the chat, not here.`);
  process.exit(1);
}
// The tool gets only what it needs: no key or token of this process, whatever else the runner holds, and no NODE_OPTIONS.
const toolEnv = Object.fromEntries(['PATH', 'HOME', 'LRF_WORK', 'LRF_TODAY', 'TZ', 'LANG', 'LC_ALL'].filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
const listed = () => sh('git', ['status', '--porcelain', '--untracked-files=all', '--', ...SHARED_PATHS]).split('\n').filter(Boolean).map((l) => l.slice(3));
const before = new Set(listed());
const gitIndex = { ...process.env, GIT_INDEX_FILE: join(tmpdir(), `lrf-index-${process.pid}`) };
sh('git', ['read-tree', 'HEAD'], { env: gitIndex });
sh('git', ['add', '-A', '--', ...SHARED_PATHS], { env: gitIndex });
const snapshot = sh('git', ['write-tree'], { env: gitIndex }).trim();   // the files the tool may write, as the build left them
try {
  sh('node', ['tools/shared.cjs', '.', `${process.env.LRF_WORK || '/tmp/lrf-work'}/scratch/node_modules/@fontsource-variable`], { env: toolEnv, stdio: ['ignore', 'pipe', 'pipe'], timeout: 300_000 });
} catch (e) {
  sharedFailed = String(e.stderr || e.stdout || e.message || e).trim().slice(-1500);
  // A half-written label or built site is not committed: put back what the build left and remove what the tool made new.
  sh('git', ['restore', `--source=${snapshot}`, '--worktree', '--', ...SHARED_PATHS]);
  for (const f of listed()) if (!before.has(f)) rmSync(join(ROOT, f), { force: true });
  await say(`API builder: tools/shared.cjs failed after the build's edits, so the label and the built site are not written (put back as the build left them). Its message:\n\n\`\`\`\n${sharedFailed}\n\`\`\`\nThe pull request is opened as a draft; it needs a hand before it is marked ready.`);
}
sh('git', ['checkout', '--', '.github']);
for (const f of sharedFailed ? [] : listed()) if (!files.includes(f)) files.push(f);
// A change to a check can add or remove the lines it prints; the counts come only from a full run, so the builder does not guess them.
const CHECK = /^(tests\/[^/]+(_test\.cjs|_check\.py)|tools\/[^/]+(_test|_check)\.[a-z]+|tests\/mutate[^/]*\.py)$/;
const countsNote = files.some((f) => CHECK.test(f)) && !files.includes('tests/counts.json')
  ? '\n\n**Check counts:** this build changed a check, so tests/counts.json may need writing from the first CI run (`python3 -I tests/counts.py run latest write`). The builder does not compute counts.' : '';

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
