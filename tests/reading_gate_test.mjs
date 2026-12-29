// #796: mechanical reading gate for T3 files and rules files (.github/claude/reading-gate.mjs, checks.yml, review.mjs).
// usage: node tests/reading_gate_test.mjs <repo>   prints {"passed":N,"of":M,"failed":[...]}
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = resolve(process.argv[2] || join(import.meta.dirname, '..'));
const checksPath = join(repo, '.github/workflows/checks.yml');
const gateWfPath = join(repo, '.github/workflows/reading-gate.yml');
const reviewWfPath = join(repo, '.github/workflows/claude-review.yml');
const reviewPath = join(repo, '.github/claude/review.mjs');
const gatePath = join(repo, '.github/claude/reading-gate.mjs');

const checksText = readFileSync(checksPath, 'utf8');
const gateWfText = readFileSync(gateWfPath, 'utf8');
const reviewWfText = readFileSync(reviewWfPath, 'utf8');

const results = [];
const check = (label, ok, detail = '') => {
  results.push(ok ? null : detail ? `${label}: ${detail}` : label);
};

// 1. Syntax checks on both scripts
for (const [name, file] of [['review.mjs', reviewPath], ['reading-gate.mjs', gatePath]]) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  check(`${name} passes node --check`, r.status === 0, (r.stderr || '').trim());
}

// 2. Workflow structural invariants
check('checks.yml names PR rollup job Parts and lint', checksText.includes("'Parts and lint'"));
check('checks.yml defines Reading gate job', /^\s*gate:\s*\n\s*name:\s*Reading gate\b/m.test(checksText));
check(
  'checks.yml restricts counted workflow_dispatch status job to main',
  /counted:[\s\S]*?github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/.test(checksText),
);
check('reading-gate.yml listens to issue_comment and pull_request_review', gateWfText.includes('issue_comment:') && gateWfText.includes('pull_request_review:'));
check('reading-gate.yml checks out default_branch', gateWfText.includes('ref: ${{ github.event.repository.default_branch }}'));
check('claude-review.yml updates reading gate after posting API review', reviewWfText.includes('node .github/claude/reading-gate.mjs') && reviewWfText.includes('statuses: write'));

// 3. Execute the real checks.yml scope bash classifier, git diff --no-renames logic, and Parts and lint step
function extractRunBlock(block, marker) {
  const lines = block.split('\n');
  const markerIdx = lines.findIndex((l) => l.includes(marker));
  if (markerIdx < 0) return '';
  const runIdx = lines.findIndex((l, i) => i > markerIdx && /^\s*run:\s*\|\s*$/.test(l));
  if (runIdx < 0) return '';
  const runIndent = lines[runIdx].match(/^(\s*)/)[1].length;
  const body = [];
  for (let i = runIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') {
      body.push('');
      continue;
    }
    const indent = line.match(/^(\s*)/)[1].length;
    if (indent <= runIndent) break;
    body.push(line);
  }
  const nonEmpty = body.filter((l) => l.trim() !== '');
  if (!nonEmpty.length) return '';
  const minIndent = Math.min(...nonEmpty.map((l) => l.match(/^(\s*)/)[1].length));
  return body.map((l) => (l.length >= minIndent ? l.slice(minIndent) : '')).join('\n').trimEnd();
}

const scopeStart = checksText.indexOf('\n  scope:\n');
const partStart = checksText.indexOf('\n  part:\n');
const lintStart = checksText.indexOf('\n  lint:\n');
const allStart = checksText.indexOf('\n  all:\n');
const gateStart = checksText.indexOf('\n  gate:\n');

const scopeBlock = scopeStart >= 0 && partStart > scopeStart ? checksText.slice(scopeStart, partStart) : '';
const partBlock = partStart >= 0 && lintStart > partStart ? checksText.slice(partStart, lintStart) : '';
const lintBlock = lintStart >= 0 && allStart > lintStart ? checksText.slice(lintStart, allStart) : '';
const allBlock = allStart >= 0 && gateStart > allStart ? checksText.slice(allStart, gateStart) : '';

const scopeScript = extractRunBlock(scopeBlock, 'id: scope');
const scopeLines = scopeScript.split('\n');
const printIdx = scopeLines.findIndex((l) => l.trim() === 'printf \'%s\\n\' "$files"');
const outerFiIdx = printIdx >= 0 ? scopeLines.findIndex((l, i) => i > printIdx && /^fi\s*$/.test(l)) : -1;
const classifierBlock = printIdx >= 0 && outerFiIdx > printIdx
  ? scopeLines.slice(printIdx + 1, outerFiIdx).map((l) => l.replace(/^  /, '')).join('\n')
  : '';

check('checks.yml scope job exposes scope output', /^\s*scope:\s*\$\{\{\s*steps\.scope\.outputs\.scope\s*\}\}\s*$/m.test(scopeBlock));
check('checks.yml scope job defines classifier lines', Boolean(classifierBlock));
check('checks.yml scope job uses git diff --no-renames --name-only', scopeScript.includes('git diff --no-renames --name-only'));
check(
  'checks.yml part job skips notes and runs only node for no_browser',
  partBlock.includes("needs.scope.outputs.scope != 'notes'") &&
    partBlock.includes("needs.scope.outputs.scope == 'no_browser' && '[\"node\"]' || needs.scope.outputs.parts"),
);
check('checks.yml lint job skips only notes', lintBlock.includes("needs.scope.outputs.scope != 'notes'"));

if (classifierBlock) {
  const trials = [
    // Notes only (parts and lint skipped)
    ['README.md', 'notes'],
    ['AGENTS.md', 'notes'],
    ['CLAUDE.md', 'notes'],
    ['tests/REVIEW.md', 'notes'],
    ['tests/README.md', 'notes'],
    ['.agents/rules/testing.md', 'notes'],
    ['.claude/skills/design-round/SKILL.md', 'notes'],
    ['.claude/agents/t3-reader.md', 'notes'],
    ['.github/claude/review.md', 'notes'],
    // No browser (node and lint run; browser, build and site parts skipped)
    ['.github/claude/review.mjs', 'no_browser'],
    ['.github/claude/build.mjs', 'no_browser'],
    ['.github/claude/reading-gate.mjs', 'no_browser'],
    ['tests/api_review_test.mjs', 'no_browser'],
    ['tests/reading_gate_test.mjs', 'no_browser'],
    ['tests/t3_list_test.mjs', 'no_browser'],
    ['.agents/plugins/lrf-dev/scripts/pre-tool-guard.mjs', 'no_browser'],
    ['.agents/plugins/lrf-dev/plugin.json', 'no_browser'],
    ['tests/agents_plugin_test.cjs', 'no_browser'],
    ['.github/workflows/reading-gate.yml', 'no_browser'],
    ['.github/workflows/claude-review.yml', 'no_browser'],
    ['.github/workflows/claude-build.yml', 'no_browser'],
    ['DESIGN.md', 'no_browser'],
    ['docs/plan-room.md', 'no_browser'],
    ['docs/PRODUCT.md', 'no_browser'],
    ['docs/design/water-and-steering/R21.dc.html', 'no_browser'],
    ['docs/design/chef-orders/film-frames.png', 'no_browser'],
    ['docs/design/water-and-steering/support.js', 'no_browser'],
    ['docs/data/houses-climate-2026/README.md', 'no_browser'],
    ['.github/claude/review.mjs\ntests/api_review_test.mjs', 'no_browser'],
    ['docs/PRODUCT.md\ndocs/design/water-and-steering/R21.dc.html', 'no_browser'],
    ['README.md\ndocs/PRODUCT.md', 'no_browser'],
    ['AGENTS.md\n.github/claude/review.mjs', 'no_browser'],
    // Full (everything runs)
    ['.github/claude/review.mjs\ntests/api_review_test.mjs\njs/map.js', 'full'],
    ['docs/PRODUCT.md\ndocs/design/water-and-steering/R21.dc.html\njs/map.js', 'full'],
    ['js/map.js\ndocs/map.js', 'full'],
    ['docs/plan-room.md\njs/plan-room.md', 'full'],
    ['.github/claude/review.mjs\ntools/review.mjs', 'full'],
    ['tools/review.mjs\n.github/claude/review.mjs', 'full'],
    ['.github/workflows/checks.yml', 'full'],
    ['.github/workflows/pages.yml', 'full'],
    ['.github/workflows/claude-review.yml.bak', 'full'],
    ['.github/claude/sub/extra.mjs', 'full'],
    ['.github/claude/review.mjs.bak', 'full'],
    ['.agents/plugins/lrf-dev/plugin.json\njs/map.js', 'full'],
    ['tests/agents_plugin_test.cjs.bak', 'full'],
    ['tests/quick.sh', 'full'],
    ['tests/reading_gate_test.mjs.bak', 'full'],
    ['docs2/plan-room.md', 'full'],
    ['DESIGN.md.bak', 'full'],
    ['js/map.js', 'full'],
    ['js/store.js', 'full'],
    ['', 'full'],
    [Array.from({ length: 5000 }, (_, idx) => `js/file_${String(idx).padStart(4, '0')}.js`).join('\n'), 'full'],
  ];
  const bashScript = [
    'set -eo pipefail',
    'for files in "$@"; do',
    '  scope=full',
    ...classifierBlock.split('\n').map((l) => `  ${l}`),
    '  printf "%s\\n" "$scope"',
    'done',
  ].join('\n');
  const run = spawnSync('bash', ['-c', bashScript, '_', ...trials.map(([p]) => p)], { encoding: 'utf8' });
  check('scope bash classifier exited 0', run.status === 0, (run.stderr || '').trim());
  const answers = (run.stdout || '').trimEnd().split('\n');
  check('scope bash trial returned one answer per input', run.status === 0 && answers.length === trials.length, `got ${answers.length}`);
  if (run.status === 0 && answers.length === trials.length) {
    for (let i = 0; i < trials.length; i += 1) {
      const [file, want] = trials[i];
      const label = file === '' ? '(empty)' : file.length > 120 ? `(5000 js/ files)` : file.replace(/\n/g, ' + ');
      check(`checks.yml scope classifies ${label} as ${want}`, answers[i] === want, `got ${answers[i]}`);
    }
  }
}

// 3b. Run the real scope script in a throwaway git repo for renames both ways, empty commit, missing base, and main
if (scopeScript) {
  const workDir = mkdtempSync(join(tmpdir(), 'lrf-scope-'));
  try {
    const git = (...args) => execFileSync('git', ['-C', workDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const write = (rel, content) => {
      const full = join(workDir, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    };
    const commit = (msg, extra = []) => git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', 'commit', ...extra, '-m', msg);
    git('init', '-b', 'main');
    write('README.md', '# planner\n');
    write('js/sample.js', 'console.log(1);\n');
    write('docs/note.md', 'note\n');
    write('.github/claude/review.mjs', 'export const a = 1;\n');
    write('tools/helper.mjs', 'export const b = 2;\n');
    git('add', '.');
    commit('base');
    const baseSha = git('rev-parse', 'HEAD');
    git('update-ref', 'refs/remotes/origin/main', baseSha);

    const runScope = (envExtra = {}) => {
      const outFile = join(workDir, '.gh-output');
      writeFileSync(outFile, '');
      const r = spawnSync('bash', ['-eo', 'pipefail', '-c', scopeScript], {
        cwd: workDir,
        encoding: 'utf8',
        env: { ...process.env, BEFORE: '', REF: 'refs/pull/999/merge', GITHUB_OUTPUT: outFile, ...envExtra },
      });
      const out = readFileSync(outFile, 'utf8').trim();
      rmSync(outFile, { force: true });
      const m = out.match(/^scope=(\S+)$/m);
      return { status: r.status, scope: m ? m[1] : `missing(${out || r.stderr.trim()})` };
    };

    const resetBranch = () => {
      git('checkout', '-f', '-B', 'trial', baseSha);
      git('clean', '-fd');
      git('update-ref', 'refs/remotes/origin/main', baseSha);
    };

    const gitTrials = [
      ['README.md edit', () => { write('README.md', '# updated\n'); git('add', 'README.md'); commit('note'); }, {}, 'notes'],
      ['docs/PRODUCT.md + docs/design/ drawing', () => { write('docs/PRODUCT.md', 'p\n'); write('docs/design/R24.dc.html', '<html></html>\n'); git('add', 'docs'); commit('drawing'); }, {}, 'no_browser'],
      ['review.mjs + api_review_test.mjs', () => { write('.github/claude/review.mjs', 'export const a = 2;\n'); write('tests/api_review_test.mjs', '// t\n'); git('add', '.github/claude/review.mjs', 'tests/api_review_test.mjs'); commit('review'); }, {}, 'no_browser'],
      ['rename into docs/ (js/sample.js -> docs/sample.js)', () => { git('mv', 'js/sample.js', 'docs/sample.js'); commit('move into docs'); }, {}, 'full'],
      ['rename out of docs/ (docs/note.md -> js/note.md)', () => { git('mv', 'docs/note.md', 'js/note.md'); commit('move out of docs'); }, {}, 'full'],
      ['rename out of .github/claude/ (.github/claude/review.mjs -> tools/review.mjs)', () => { git('mv', '.github/claude/review.mjs', 'tools/review.mjs'); commit('move out of claude'); }, {}, 'full'],
      ['rename into .github/claude/ (tools/helper.mjs -> .github/claude/helper.mjs)', () => { git('mv', 'tools/helper.mjs', '.github/claude/helper.mjs'); commit('move into claude'); }, {}, 'full'],
      ['empty commit', () => { commit('empty', ['--allow-empty']); }, {}, 'full'],
      ['missing origin/main base', () => { write('docs/PRODUCT.md', 'p\n'); git('add', 'docs/PRODUCT.md'); commit('docs'); git('update-ref', '-d', 'refs/remotes/origin/main'); }, {}, 'full'],
      ['push to main with BEFORE set (notes only)', () => { write('README.md', '# main\n'); git('add', 'README.md'); commit('main note'); }, { BEFORE: baseSha, REF: 'refs/heads/main' }, 'full'],
      ['workflow_dispatch on main (docs only)', () => { write('docs/PRODUCT.md', 'main docs\n'); git('add', 'docs/PRODUCT.md'); commit('main docs'); }, { BEFORE: '', REF: 'refs/heads/main' }, 'full'],
    ];

    for (const [label, setup, envExtra, want] of gitTrials) {
      resetBranch();
      setup();
      const res = runScope(envExtra);
      check(`scope git trial (${label}) returns ${want}`, res.status === 0 && res.scope === want, `status=${res.status} got=${res.scope}`);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

// 3c. Execute the real Parts and lint ("Every part passed") step script
const allScript = extractRunBlock(allBlock, '- name: Every part passed');
check('checks.yml all job has Every part passed script without inline template vars', Boolean(allScript) && !allScript.includes('${{'));
if (allScript && !allScript.includes('${{')) {
  const verdictTrials = [
    ['no_browser passes when node and lint pass', { PLAN: 'success', MODE: 'full', NOTE: 'smoke', SCOPE: 'success', ANSWER: 'no_browser', PART: 'success', LINT: 'success' }, true, 'no_browser'],
    ['no_browser fails when node fails', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'success', ANSWER: 'no_browser', PART: 'failure', LINT: 'success' }, false, 'no_browser'],
    ['no_browser fails when lint fails', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'success', ANSWER: 'no_browser', PART: 'success', LINT: 'failure' }, false, 'no_browser'],
    ['no_browser fails when part skipped', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'success', ANSWER: 'no_browser', PART: 'skipped', LINT: 'success' }, false, 'no_browser'],
    ['notes passes when parts and lint skipped', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'success', ANSWER: 'notes', PART: 'skipped', LINT: 'skipped' }, true, 'notes'],
    ['notes fails if scope failed', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'failure', ANSWER: 'notes', PART: 'skipped', LINT: 'skipped' }, false, ''],
    ['full passes when parts and lint pass', { PLAN: 'success', MODE: 'full', NOTE: 'smoke note', SCOPE: 'success', ANSWER: 'full', PART: 'success', LINT: 'success' }, true, 'full'],
    ['full fails when parts fail', { PLAN: 'success', MODE: 'full', NOTE: '', SCOPE: 'success', ANSWER: 'full', PART: 'failure', LINT: 'success' }, false, 'full'],
    ['mode none passes when plan succeeded', { PLAN: 'success', MODE: 'none', NOTE: '', SCOPE: 'skipped', ANSWER: '', PART: 'skipped', LINT: 'skipped' }, true, ''],
    ['mode none fails when plan failed', { PLAN: 'failure', MODE: 'none', NOTE: '', SCOPE: 'skipped', ANSWER: '', PART: 'skipped', LINT: 'skipped' }, false, ''],
  ];
  for (const [label, envVars, wantPass, wantWord] of verdictTrials) {
    const r = spawnSync('bash', ['-eo', 'pipefail', '-c', allScript], { encoding: 'utf8', env: { ...process.env, ...envVars } });
    const ok = (r.status === 0) === wantPass && (!wantWord || (r.stdout || '').includes(wantWord));
    check(`Parts and lint verdict: ${label}`, ok, `status=${r.status} out=${JSON.stringify((r.stdout || '').trim())}`);
  }
}

// 4. Import review.mjs and reading-gate.mjs directly
const reviewMod = await import(pathToFileURL(reviewPath).href);
const gateMod = await import(pathToFileURL(gatePath).href);
const { t3Rules, isRulesFile, isNotesOnly } = reviewMod;
const {
  GITHUB_ACTIONS_APP_ID,
  PARTS_CHECK_NAME,
  classifyFiles,
  owedDescription,
  findValidReading,
  partsAndLintPassed,
  evaluateGate,
} = gateMod;

const rules = t3Rules(checksText);

// 5. Rules-file and notes-only classification in review.mjs
for (const file of [
  'AGENTS.md',
  'CLAUDE.md',
  'tests/REVIEW.md',
  'tests/pick.mjs',
  'tests/functions.mjs',
  '.agents/rules/testing.md',
  '.agents/plugins/lrf-dev/scripts/pre-tool-guard.mjs',
  '.claude/agents/t3-reader.md',
  '.github/workflows/checks.yml',
  '.github/workflows/reading-gate.yml',
  '.github/claude/review.mjs',
  '.github/claude/review.md',
  '.github/ISSUE_TEMPLATE/build.md',
]) {
  check(`review.mjs marks ${file} as a rules file`, isRulesFile(file));
  check(`review.mjs does not skip ${file} as notes-only`, !isNotesOnly(file));
}

for (const file of ['README.md', 'tests/README.md', 'tools/notes.md', 'worker/README.md']) {
  check(`review.mjs keeps ${file} as plain notes (not rules)`, !isRulesFile(file) && isNotesOnly(file));
}

for (const file of ['js/map.js', 'docs/PRODUCT.md', 'tests/REVIEW.md.bak', 'AGENTS.md.bak']) {
  check(`review.mjs treats ${file} as neither rules nor plain notes`, !isRulesFile(file) && !isNotesOnly(file));
}

// 6. classifyFiles and owedDescription
const SHA1 = 'a'.repeat(40);
const SHA2 = 'b'.repeat(40);

const clsReview = classifyFiles(['tests/REVIEW.md'], rules);
check('tests/REVIEW.md needs reading (rules, not opus-only)', clsReview.needsReading && !clsReview.requiresOpus && clsReview.rulesFiles[0] === 'tests/REVIEW.md');
check(
  'owedDescription for tests/REVIEW.md matches expected message',
  owedDescription(SHA1, clsReview) === `A reading naming ${SHA1} is owed: tests/REVIEW.md is a rules file.`,
  owedDescription(SHA1, clsReview),
);

const clsT3 = classifyFiles(['js/store.js', 'AGENTS.md'], rules);
check('js/store.js + AGENTS.md prefers T3 classification and requires Opus', clsT3.needsReading && clsT3.requiresOpus);
check(
  'owedDescription for T3 file names the T3 file',
  owedDescription(SHA1, clsT3) === `A reading naming ${SHA1} is owed: js/store.js is a T3 file.`,
  owedDescription(SHA1, clsT3),
);

const longPath = `.github/${'very-long-directory-segment/'.repeat(5)}workflow.yml`;
const longDesc = owedDescription(SHA1, classifyFiles([longPath], rules));
check('owedDescription clamps long paths to <= 140 chars while keeping full SHA', longDesc.length <= 140 && longDesc.includes(SHA1), `len=${longDesc.length}: ${longDesc}`);

// 7. findValidReading positive and negative cases
const bot = { login: 'github-actions[bot]', type: 'Bot' };
const owner = { login: 'loftyendeavors', type: 'User' };
const stranger = { login: 'random-user', type: 'User' };
const cmt = (user, author_association, body, html_url = 'https://example.test/c/1') => ({ user, author_association, body, html_url });

check(
  'accepts API Opus reading on T3 file',
  Boolean(findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(bot, 'NONE', `Claude review (API, claude-opus-5-5) of ${SHA1}\n\nTier: T3\n\nNo findings.`)] })),
);
check(
  'rejects API Sonnet reading on T3 file',
  !findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(bot, 'NONE', `Claude review (API, claude-sonnet-5-5) of ${SHA1}\n\nTier: T2\n\nNo findings.`)] }),
);
check(
  'accepts API Sonnet reading on rules-only file',
  Boolean(findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(bot, 'NONE', `Claude review (API, claude-sonnet-5-5) of ${SHA1}\n\nTier: T1\n\nNo findings.`)] })),
);
check(
  'rejects API notes-only skip comment',
  !findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(bot, 'NONE', `Claude review (API) of ${SHA1}\nT1 (notes only): no reading owed.`)] }),
);
check(
  'rejects API could-not-run comment',
  !findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(bot, 'NONE', `Claude review (API, claude-opus-5-5) of ${SHA1} could not run: 500`)] }),
);
check(
  'rejects API cut-off reading',
  !findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(bot, 'NONE', `Claude review (API, claude-opus-5-5) of ${SHA1}\n\n**Reading cut off at the length cap: findings incomplete. Not a passed gate.**`)] }),
);
check(
  'rejects API round-cap note',
  !findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(bot, 'NONE', `Round cap reached for #1: **${SHA1} has not been read**, and this note is not a reading of it.`)] }),
);
check(
  'accepts Review by Gemini naming full SHA',
  Boolean(findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(owner, 'OWNER', `Review by Gemini (Gemini 4 Neon, Extra High) of \`${SHA1}\`\n\nNo findings.`)] })),
);
check(
  'accepts bold/heading Review by Opus in Antigravity naming full SHA',
  Boolean(findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(owner, 'COLLABORATOR', `## **Review by Opus in Antigravity**\nCommit: ${SHA1}\nNo findings.`)] })),
);
check(
  'rejects a ChatGPT review under either heading (no longer a reader, Dec 21, 2026)',
  ['ChatGPT (Astra) review · GPT-6 Codex ·', 'Review by ChatGPT (Astra) of'].every((head) =>
    !findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(owner, 'OWNER', `${head} ${SHA1}\n\nNo blocking findings.`)] })),
);
check(
  'rejects an API heading with no findings text under it',
  !findValidReading({ sha: SHA1, requiresOpus: true, comments: [cmt(bot, 'NONE', `Claude review (API, claude-opus-5-5) of ${SHA1}\n\n\n\n<sub>42100 tokens in, 12 out.</sub>`)] }),
);
check(
  'rejects @claude review request comment',
  !findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(owner, 'OWNER', `@claude review — head \`${SHA1}\``)] }),
);
check(
  'rejects Review by from untrusted association',
  !findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(stranger, 'NONE', `Review by Gemini of ${SHA1}\nNo findings.`)] }),
);
check(
  'rejects short SHA instead of full 40-char SHA',
  !findValidReading({ sha: SHA1, requiresOpus: false, comments: [cmt(owner, 'OWNER', `Review by Gemini of ${SHA1.slice(0, 7)}\nNo findings.`)] }),
);
check(
  'rejects stale SHA after new push',
  !findValidReading({ sha: SHA2, requiresOpus: false, comments: [cmt(owner, 'OWNER', `Review by Gemini of ${SHA1}\nNo findings.`)] }),
);
check(
  'accepts submitted PR review starting with Review by',
  Boolean(findValidReading({ sha: SHA1, requiresOpus: true, reviews: [{ user: owner, author_association: 'OWNER', state: 'COMMENTED', body: `Review by Claude (Opus 5.5) of ${SHA1}\nNo findings.` }] })),
);
check(
  'ignores PENDING and DISMISSED PR reviews',
  !findValidReading({
    sha: SHA1,
    requiresOpus: false,
    reviews: [
      { user: owner, author_association: 'OWNER', state: 'PENDING', body: `Review by Claude of ${SHA1}` },
      { user: owner, author_association: 'OWNER', state: 'DISMISSED', body: `Review by Claude of ${SHA1}` },
    ],
  }),
);

// 8. partsAndLintPassed check-run selection
const runObj = (id, status, conclusion, appId = GITHUB_ACTIONS_APP_ID, name = PARTS_CHECK_NAME) => ({
  id,
  name,
  status,
  conclusion,
  app: { id: appId },
  html_url: `https://example.test/run/${id}`,
});
check('partsAndLintPassed rejects spoofed app id', !partsAndLintPassed([runObj(10, 'completed', 'success', 99999)]).ready);
check('partsAndLintPassed waits while in_progress', !partsAndLintPassed([runObj(10, 'in_progress', null)]).ready);
check(
  'partsAndLintPassed uses newest check run (failed then passed)',
  partsAndLintPassed([runObj(10, 'completed', 'failure'), runObj(11, 'completed', 'success')]).passed,
);
check(
  'partsAndLintPassed uses newest check run (passed then failed)',
  !partsAndLintPassed([runObj(10, 'completed', 'success'), runObj(11, 'completed', 'failure')]).passed,
);

// 9. evaluateGate end-to-end state transitions
const plainPass = evaluateGate({ sha: SHA1, paths: ['js/map.js'], rules, partsOutcome: 'success', mode: 'checks' });
check('ordinary PR passes reading gate right away', plainPass.action === 'post' && plainPass.state === 'success');

const plainFail = evaluateGate({ sha: SHA1, paths: ['js/map.js'], rules, partsOutcome: 'failure', mode: 'checks' });
check('failed Parts and lint posts failure on ordinary PR', plainFail.action === 'post' && plainFail.state === 'failure');

const emptyFail = evaluateGate({ sha: SHA1, paths: [], rules, partsOutcome: 'success', mode: 'checks' });
check('empty PR file list fails closed', emptyFail.action === 'post' && emptyFail.state === 'failure');

const rulesBlocked = evaluateGate({ sha: SHA1, paths: ['tests/REVIEW.md'], rules, partsOutcome: 'success', comments: [], mode: 'checks' });
check(
  'tests/REVIEW.md blocked without reading',
  rulesBlocked.action === 'post' && rulesBlocked.state === 'failure' && rulesBlocked.description === `A reading naming ${SHA1} is owed: tests/REVIEW.md is a rules file.`,
);

const commentEarly = evaluateGate({
  sha: SHA1,
  paths: ['tests/REVIEW.md'],
  rules,
  checkRuns: [runObj(1, 'in_progress', null)],
  comments: [cmt(owner, 'OWNER', `Review by Gemini of ${SHA1}`)],
  mode: 'comment',
});
check('comment mode skips if Parts and lint is still running', commentEarly.action === 'skip');

const commentUnblock = evaluateGate({
  sha: SHA1,
  paths: ['tests/REVIEW.md'],
  rules,
  checkRuns: [runObj(2, 'completed', 'success')],
  comments: [cmt(owner, 'OWNER', `Review by Gemini of ${SHA1}`, 'https://example.test/c/99')],
  mode: 'comment',
});
check(
  'comment mode unblocks All checks without re-running parts',
  commentUnblock.action === 'post' && commentUnblock.state === 'success' && commentUnblock.targetUrl === 'https://example.test/c/99',
);

const commentDeleted = evaluateGate({
  sha: SHA1,
  paths: ['tests/REVIEW.md'],
  rules,
  checkRuns: [runObj(2, 'completed', 'success')],
  comments: [],
  mode: 'comment',
});
check('comment mode re-blocks if reading comment is deleted', commentDeleted.action === 'post' && commentDeleted.state === 'failure');

const newPushBlocked = evaluateGate({
  sha: SHA2,
  paths: ['js/farmdates.js'],
  rules,
  partsOutcome: 'success',
  comments: [cmt(owner, 'OWNER', `Review by Gemini of ${SHA1}`)],
  mode: 'checks',
});
check(
  'new push makes older reading stale and blocks again',
  newPushBlocked.action === 'post' && newPushBlocked.state === 'failure' && newPushBlocked.description === `A reading naming ${SHA2} is owed: js/farmdates.js is a T3 file.`,
);

const failed = results.filter(Boolean);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
process.exit(failed.length ? 1 : 0);
