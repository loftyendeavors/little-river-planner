// The API reviewer (AGENTS.md section 4): one Messages API call per reading, no agent loop.
// Why not claude-code-action: it bills as Claude Code, which the planner-CI workspace's promotional
// API credit does not cover ("Credit balance is too low", Dec 8, 2026). A plain Messages call is API use.
// Lean by design: the diff, the changed files (T3 only) and the rules; nothing else from the repository.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RULES_FILE = /^(?:(?:AGENTS|CLAUDE)\.md$|tests\/REVIEW\.md$|\.(?:agents|claude|github)\/)/;
const PLAIN_NOTE = /^(?:README\.md|(?:tests|tools|worker)\/.*\.md)$/;

export function isRulesFile(path) {
  return RULES_FILE.test(path);
}

export function isNotesOnly(path) {
  return PLAIN_NOTE.test(path) && !isRulesFile(path);
}

export function t3Rules(checksYml) {
  const read = (name) => {
    const pattern = new RegExp(`^[ \\t]*${name}='([a-z0-9_]+(?:\\|[a-z0-9_]+)*)'[ \\t]*\\r?$`, 'gm');
    const matches = [...checksYml.matchAll(pattern)];
    if (matches.length !== 1) {
      throw new Error(`Expected one ${name} list in .github/workflows/checks.yml, found ${matches.length}`);
    }
    return matches[0][1];
  };
  const figures = read('T3_FIGURES');
  const saving = read('T3_SAVING');
  const T3 = new RegExp(`^(?:js\\/(?:${figures}|${saving})\\.js$|worker\\/)`);
  const SAVING = new RegExp(`^(?:js\\/(?:${saving})\\.js$|worker\\/)`);
  return {
    T3,
    SAVING,
    isT3: (names, ask = '') => names.some((n) => T3.test(n)) || /\bopus\b/i.test(ask),
    wholeFiles: (names) => {
      const savingHit = names.some((n) => SAVING.test(n));
      return [...new Set([...names.filter((n) => T3.test(n)), 'tests/plan_shape.cjs', ...(savingHit ? ['js/merge.js'] : [])])];
    },
  };
}

async function run() {
  const { GH_TOKEN, ANTHROPIC_API_KEY, REPO, PR, SHA, ASK = '', HEAD_DIR = '.' } = process.env;
  // The rules a reading checks against come from main, never from the pull request under review:
  // a pull request that edits AGENTS.md or tests/REVIEW.md is still judged by main's rules (#224).
  // Fetch main only where the checkout lacks it (an old workflow's shallow head checkout). A full clone, like the
  // API builder's, already has origin/main and is never touched: a --depth fetch there would make it shallow.
  try { execFileSync('git', ['rev-parse', '--verify', '-q', 'refs/remotes/origin/main']); }
  catch { execFileSync('git', ['fetch', '-q', '--depth', '1', 'origin', 'main:refs/remotes/origin/main']); }
  const fromMain = (path) => execFileSync('git', ['show', `origin/main:${path}`], { encoding: 'utf8', maxBuffer: 8 << 20 });
  const rules = t3Rules(fromMain('.github/workflows/checks.yml'));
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
  const allPaths = [...new Set(files.flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename])))];
  const removed = new Set(files.filter((f) => f.status === 'removed').map((f) => f.filename));

  if (allPaths.length && allPaths.every((n) => isNotesOnly(n))) {
    await comment(`Claude review (API) of ${SHA}\nT1 (notes only): no reading owed.`);
    process.exit(0);
  }

  const tier3 = rules.isT3(allPaths, ASK);
  const model = tier3 ? 'claude-opus-5-5' : 'claude-sonnet-5-5';

  // Round cap (#296): one finished reading for T1/T2, two for T3. On Dec 8-10, 2026 a reading asked for again after every mend
  // ran 34 times on one pull request (#262) and 11 on another (#228), each finding something new. A reading that was cut off or
  // could not run does not count; a "no reading owed" note does not either.
  let earlier = [];
  for (let page = 1; page <= 10; page++) {
    const got = await gh(`issues/${PR}/comments?per_page=100&page=${page}`);
    earlier = earlier.concat(got);
    if (got.length < 100) break;
  }
  // Only finished readings by this tier's model count (a T2 reading on Sonnet does not use up a T3 pull request's readings on Opus),
  // told by the comment's first line and its own cut-off marker, never by words a finding may quote.
  const readings = earlier.map((c) => c.body || '').filter((b) => {
    const head = b.split('\n')[0];
    return head.startsWith(`Claude review (API, ${model}) of `) && !/could not run/.test(head) && !b.includes('**Reading cut off at the length cap');
  });
  const cap = tier3 ? 2 : 1;
  if (readings.length >= cap) {
    await comment(`Round cap reached for #${PR} (${readings.length} of ${cap} readings for ${tier3 ? 'T3' : 'T1/T2'}): **${SHA} has not been read**, and this note is not a reading of it.${tier3 ? ' A T3 change pushed after the last reading needs the reading of its exact head from an agent (Claude or Gemini) that did not build it.' : ' Mend or answer the findings of the reading above on their thread; the tier\'s gates then stand on that.'}`);
    process.exit(0);
  }
  const previous = readings.length ? readings[readings.length - 1].replace(/\n\n<sub>[^]*$/, '').slice(0, 6000) : '';

  let diff = files.map((f) => `--- ${f.filename} (${f.status}, +${f.additions} -${f.deletions})\n${f.patch ?? '(no text patch)'}`).join('\n\n');
  if (diff.length > DIFF_CAP) diff = diff.slice(0, DIFF_CAP) + '\n\n[diff cut at the size cap; say so as a gap]';

  let whole = '';
  if (tier3) {   // a T3 reading needs the changed figure and record files whole, not only their hunks
    // The rules a T3 reading checks need these even when the pull request did not change them.
    const read = rules.wholeFiles(names);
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
    'Judge it only against these rules. Name the tier (T1 Polish, T2 Contained, T3 Critical). Report blocking defects only: a plan or record lost or corrupted, a wrong planning figure, a merge or sync that joins two plans wrongly, a leak of the owner\'s farm or a key, a crash, or a control a grower cannot use. For each: the file and line, the concrete failure (for saving and sync, two input plans and the wrong result) and a safe fix. Leave out everything else: style, naming, wording of notes or the pull request body, tests that could be stronger, speculation about behaviour you cannot show from the diff. No praise, no summary. If unsure, leave it out.',
    'Answer in this shape: a line "Tier: …", then "No findings." or a numbered list, most severe first. Keep it short.',
    '\n# Tiers (AGENTS.md section 1, as on main)\n' + tiers,
    '\n# Review rules (tests/REVIEW.md, as on main)\n' + fromMain('tests/REVIEW.md'),
  ].join('\n');
  const second = previous ? `\n\n# Your earlier reading of this pull request (the last round this tier allows)\n${previous}\n\nCheck whether each finding above is mended or answered in the diff. Raise a new finding only for a blocking defect that the changes since introduced; do not raise again what was answered, and do not look for new points in code the earlier reading already passed.` : '';
  const user = `Pull request #${PR}: ${pr.title}\nHead: ${SHA}\n\n${(pr.body || '').slice(0, 4000)}${second}\n\n# Diff\n${diff}${whole ? '\n\n# T3 files, whole (changed ones, plus the plan shape and merge rules they are checked against)\n' + whole : ''}`;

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
}

let isMain = false;
if (process.argv[1]) {
  try {
    isMain = realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    isMain = false;
  }
}
if (isMain) {
  await run();
}
