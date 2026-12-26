// #573: AGENTS.md section 1, .github/workflows/checks.yml and .github/claude/review.mjs agree on every T3 file.
// Runs the actual checks.yml bash classifier and imports review.mjs's t3Rules() directly.
// usage: node tests/t3_list_test.mjs <repo>   prints {"passed":N,"of":M,"failed":[...]}
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = resolve(process.argv[2] || join(import.meta.dirname, '..'));
const agentsText = readFileSync(join(repo, 'AGENTS.md'), 'utf8');
const checksText = readFileSync(join(repo, '.github/workflows/checks.yml'), 'utf8');
const reviewPath = join(repo, '.github/claude/review.mjs');
const reviewText = readFileSync(reviewPath, 'utf8');

const results = [];
const check = (label, ok, detail = '') => {
  results.push(ok ? null : detail ? `${label}: ${detail}` : label);
};

// 1. Parse AGENTS.md section 1 ("- **T3 files.** ... (planning figures...); ... (saved records).")
const sec1Start = agentsText.indexOf('## 1.');
const sec2Start = agentsText.indexOf('## 2.');
const sec1 = sec1Start >= 0 && sec2Start > sec1Start ? agentsText.slice(sec1Start, sec2Start) : '';
const t3Line = sec1.split('\n').find((line) => /^\s*-\s*\*\*T3 files\.\*\*/.test(line)) || '';
const clauses = t3Line.split(';');
check('AGENTS.md section 1 has T3 files bullet with figures and saved-records clauses', clauses.length >= 2);

const extractItems = (clause) => {
  const items = [];
  for (const m of clause.matchAll(/`([^`]+)`/g)) {
    const raw = m[1].trim();
    if (raw.endsWith('.js') && !raw.includes('/')) {
      items.push(`js/${raw}`);
    } else {
      items.push(raw);
    }
  }
  return items;
};

const agentsFigures = clauses.length >= 2 ? extractItems(clauses[0]) : [];
const agentsSavingAll = clauses.length >= 2 ? extractItems(clauses[1]) : [];
const agentsSavingJs = agentsSavingAll.filter((item) => item.endsWith('.js'));
const agentsHasWorker = agentsSavingAll.includes('worker/');

check('AGENTS.md lists planning-figure T3 files', agentsFigures.length > 0);
check('AGENTS.md lists saved-record T3 files and worker/', agentsSavingJs.length > 0 && agentsHasWorker);

// 2. Parse T3_FIGURES, T3_SAVING and why= lines from checks.yml
const planStart = checksText.indexOf('\n  plan:\n');
const scopeStart = checksText.indexOf('\n  scope:\n');
const planBlock = planStart >= 0 && scopeStart > planStart ? checksText.slice(planStart, scopeStart) : '';

const singleLine = (re) => {
  const matches = [...planBlock.matchAll(re)];
  return matches.length === 1 ? matches[0] : null;
};

const figuresMatch = singleLine(/^[ \t]*(T3_FIGURES='([a-z0-9_]+(?:\|[a-z0-9_]+)*)')[ \t]*\r?$/gm);
const savingMatch = singleLine(/^[ \t]*(T3_SAVING='([a-z0-9_]+(?:\|[a-z0-9_]+)*)')[ \t]*\r?$/gm);
const whyMatch = singleLine(/^[ \t]*(why=\$\(printf '%s\\n' "\$files" \| .*)\r?$/gm);

check('checks.yml plan job defines T3_FIGURES once', Boolean(figuresMatch));
check('checks.yml plan job defines T3_SAVING once', Boolean(savingMatch));
check('checks.yml plan job defines why= classifier once', Boolean(whyMatch));

const toJsPaths = (pipeList) => pipeList.split('|').map((name) => `js/${name}.js`);
const checksFigures = figuresMatch ? toJsPaths(figuresMatch[2]) : [];
const checksSaving = savingMatch ? toJsPaths(savingMatch[2]) : [];

const hasDuplicates = (list) => new Set(list).size !== list.length;
const overlap = checksFigures.filter((item) => checksSaving.includes(item));
check('checks.yml T3_FIGURES has no duplicates', !hasDuplicates(checksFigures));
check('checks.yml T3_SAVING has no duplicates', !hasDuplicates(checksSaving));
check('checks.yml T3_FIGURES and T3_SAVING do not overlap', overlap.length === 0, overlap.join(', '));

// #553: waterfeed.js stays in checks.yml and review.mjs alongside AGENTS.md section 1
const expectedFigures = new Set([...agentsFigures, 'js/waterfeed.js']);
const expectedSaving = new Set(agentsSavingJs);
const diffSets = (actual, expected) => {
  const actualSet = new Set(actual);
  const missing = [...expected].filter((item) => !actualSet.has(item));
  const extra = [...actualSet].filter((item) => !expected.has(item));
  return { missing, extra };
};

const figDiff = diffSets(checksFigures, expectedFigures);
check(
  'checks.yml T3_FIGURES matches AGENTS.md section 1 plus waterfeed',
  figDiff.missing.length === 0 && figDiff.extra.length === 0,
  `missing=[${figDiff.missing.join(', ')}] extra=[${figDiff.extra.join(', ')}]`
);

const savDiff = diffSets(checksSaving, expectedSaving);
check(
  'checks.yml T3_SAVING matches AGENTS.md section 1 saved records',
  savDiff.missing.length === 0 && savDiff.extra.length === 0,
  `missing=[${savDiff.missing.join(', ')}] extra=[${savDiff.extra.join(', ')}]`
);

const allT3Js = [...new Set([...checksFigures, ...checksSaving])];
const missingOnDisk = allT3Js.filter((rel) => !existsSync(join(repo, rel)));
check('every listed T3 js file exists in js/', missingOnDisk.length === 0, missingOnDisk.join(', '));

// 3. Execute the real checks.yml bash classifier on trial filenames
if (figuresMatch && savingMatch && whyMatch) {
  const trials = [
    ...agentsFigures.map((file) => [file, 'whole site']),
    ...agentsSavingJs.map((file) => [file, 'whole site']),
    ['js/waterfeed.js', 'whole site'],
    ['worker/lrf-plan-sync.js', 'whole site'],
    ['js/bench.js\njs/sales.js', 'whole site'],
    ['tools/build_site.cjs', 'whole site'],
    ['tools/shared.cjs', 'whole site'],
    ['tools/app_folder.cjs', 'whole site'],
    ['tests/run.sh', 'whole site'],
    ['tests/plan_store.py', 'whole site'],
    ['tests/invite_check.py', 'whole site'],
    ['tools/sheets.cjs', 'whole site'],
    ['tests/farm/data/plan.json', 'whole site'],
    ['.github/workflows/checks.yml', 'whole site'],
    ['js/bench.js', 'smoke'],
    ['tests/quick.sh', 'smoke'],
    ['tests/forecast_check.py', 'smoke'],
    ['tests/builds/check.py', 'smoke'],
    ['js/map.js', 'smoke'],
    ['js/sales.js.bak', 'smoke'],
    ['js/mysales.js', 'smoke'],
    ['tests/README.md', 'smoke'],
    ['README.md', 'smoke'],
  ];
  const bashScript = [
    'set -eo pipefail',
    figuresMatch[1],
    savingMatch[1],
    'for files in "$@"; do',
    `  ${whyMatch[1]}`,
    '  if [ -z "$why" ]; then',
    '    printf "smoke\\n"',
    '  else',
    '    printf "whole site\\n"',
    '  fi',
    'done',
  ].join('\n');
  const out = execFileSync('bash', ['-c', bashScript, '_', ...trials.map(([input]) => input)], { encoding: 'utf8' });
  const answers = out.trimEnd().split('\n');
  check('checks.yml bash trial returned one answer per input', answers.length === trials.length);
  for (let i = 0; i < trials.length; i += 1) {
    const [input, want] = trials[i];
    const got = answers[i];
    const label = input.replace(/\n/g, ' + ');
    check(`checks.yml classifies ${label} as ${want}`, got === want, `got ${got}`);
  }
}

// 4. Verify review.mjs syntax, single-source wiring, and real t3Rules() behaviour
const syntax = spawnSync(process.execPath, ['--check', reviewPath], { encoding: 'utf8' });
check('review.mjs passes node --check', syntax.status === 0, (syntax.stderr || '').trim());

check(
  'review.mjs reads T3 lists from origin/main checks.yml',
  reviewText.includes("t3Rules(fromMain('.github/workflows/checks.yml'))")
);
check(
  'review.mjs does not keep a separate hardcoded saved-records regex',
  !/store\|sync\|merge/.test(reviewText)
);

const mod = await import(pathToFileURL(reviewPath).href);
const t3Rules = mod.t3Rules;
check('review.mjs exports t3Rules function', typeof t3Rules === 'function');

let rules = null;
if (typeof t3Rules === 'function') {
  try {
    rules = t3Rules(checksText);
    check('review.mjs t3Rules parses checks.yml', true);
  } catch (err) {
    check('review.mjs t3Rules parses checks.yml', false, err.message);
  }
}

if (rules) {
  for (const file of [...agentsFigures, 'js/waterfeed.js']) {
    const whole = rules.wholeFiles([file]);
    check(`review.mjs treats ${file} as T3`, rules.isT3([file]));
    check(
      `review.mjs does not attach js/merge.js for figure-only file ${file}`,
      !rules.SAVING.test(file) && !whole.includes('js/merge.js')
    );
    check(`review.mjs attaches ${file} and tests/plan_shape.cjs`, whole.includes(file) && whole.includes('tests/plan_shape.cjs'));
  }

  for (const file of [...agentsSavingJs, 'worker/lrf-plan-sync.js']) {
    const whole = rules.wholeFiles([file]);
    check(`review.mjs treats saved-record file ${file} as T3`, rules.isT3([file]));
    check(
      `review.mjs attaches js/merge.js whole for saved-record file ${file}`,
      rules.SAVING.test(file) && whole.includes('js/merge.js') && whole.includes(file)
    );
  }

  for (const file of ['js/bench.js', 'js/map.js', 'js/sales.js.bak', 'js/mysales.js', 'README.md']) {
    check(`review.mjs treats ${file} as non-T3`, !rules.isT3([file]) && !rules.SAVING.test(file));
  }

  check('review.mjs respects explicit opus request on non-T3 file', rules.isT3(['js/bench.js'], '@claude review opus'));
}

if (typeof t3Rules === 'function') {
  let threwOnMissing = false;
  try {
    t3Rules('no lists here');
  } catch {
    threwOnMissing = true;
  }
  check('review.mjs t3Rules throws if checks.yml lists are missing', threwOnMissing);
}

const failed = results.filter(Boolean);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
process.exit(failed.length ? 1 : 0);
