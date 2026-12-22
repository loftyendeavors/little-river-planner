// #796: mechanical reading gate for T3 files and rules files (.github/claude/reading-gate.mjs, checks.yml, review.mjs).
// usage: node tests/reading_gate_test.mjs <repo>   prints {"passed":N,"of":M,"failed":[...]}
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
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

// 3. Execute the real checks.yml scope bash regex on trial paths
const scopeStart = checksText.indexOf('\n  scope:\n');
const partStart = checksText.indexOf('\n  part:\n');
const scopeBlock = scopeStart >= 0 && partStart > scopeStart ? checksText.slice(scopeStart, partStart) : '';
const scopeLine = scopeBlock.split('\n').find((l) => l.includes('grep -Ev ')) || '';
check('checks.yml scope job defines docs_only grep line', Boolean(scopeLine));

if (scopeLine) {
  const trials = [
    ['README.md', 'docs'],
    ['AGENTS.md', 'docs'],
    ['CLAUDE.md', 'docs'],
    ['tests/REVIEW.md', 'docs'],
    ['tests/README.md', 'docs'],
    ['.agents/rules/queue.md', 'docs'],
    ['.agents/plugins/lrf-dev/skills/lrf-design-round/SKILL.md', 'docs'],
    ['.claude/agents/t3-reader.md', 'docs'],
    ['.github/claude/review.md', 'docs'],
    ['.github/claude/review.mjs', 'full'],
    ['.github/claude/build.mjs', 'full'],
    ['.github/claude/reading-gate.mjs', 'full'],
    ['.github/workflows/checks.yml', 'full'],
    ['.github/workflows/reading-gate.yml', 'full'],
    ['.agents/plugins/lrf-dev/scripts/pre-tool-guard.mjs', 'full'],
    ['.agents/plugins/lrf-dev/plugin.json', 'full'],
    ['DESIGN.md', 'full'],
    ['docs/plan-room.md', 'full'],
    ['js/map.js', 'full'],
    ['js/store.js', 'full'],
  ];
  const bashScript = [
    'set -eo pipefail',
    'for files in "$@"; do',
    '  docs=false',
    `  ${scopeLine.trim()}`,
    '  if [ "$docs" = true ]; then printf "docs\\n"; else printf "full\\n"; fi',
    'done',
  ].join('\n');
  const out = execFileSync('bash', ['-c', bashScript, '_', ...trials.map(([p]) => p)], { encoding: 'utf8' });
  const answers = out.trimEnd().split('\n');
  check('scope bash trial returned one answer per input', answers.length === trials.length);
  for (let i = 0; i < trials.length; i += 1) {
    const [file, want] = trials[i];
    check(`checks.yml scope classifies ${file} as ${want}`, answers[i] === want, `got ${answers[i]}`);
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
  '.agents/rules/queue.md',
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
