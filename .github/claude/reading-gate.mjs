// Mechanical reading gate (#796): keeps the required commit status "All checks" red on any pull request that touches
// a T3 file or a rules file until a reading comment naming the head's full 40-character SHA is posted, then turns
// "All checks" green without re-running parts.
// Limit: anyone with access to the repository can write a comment, so this catches a reading that was forgotten,
// not one that was faked.
import { appendFileSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isRulesFile, t3Rules } from './review.mjs';

export const STATUS_CONTEXT = 'All checks';
export const PARTS_CHECK_NAME = 'Parts and lint';
export const GITHUB_ACTIONS_APP_ID = 15368;
const MAX_DESC = 140;
const TRUSTED_ASSOC = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export function clampDescription(text) {
  if (text.length <= MAX_DESC) {
    return text;
  }
  return text.slice(0, MAX_DESC - 1) + '…';
}

export function classifyFiles(paths, rules) {
  const unique = [...new Set((paths || []).filter(Boolean))];
  const t3Files = unique.filter((p) => rules.T3.test(p));
  const rulesFiles = unique.filter((p) => isRulesFile(p));
  return {
    t3Files,
    rulesFiles,
    needsReading: t3Files.length > 0 || rulesFiles.length > 0,
    requiresOpus: t3Files.length > 0,
  };
}

export function owedDescription(sha, classified) {
  const isT3 = classified.t3Files.length > 0;
  const file = isT3 ? classified.t3Files[0] : classified.rulesFiles[0];
  const kind = isT3 ? 'a T3 file' : 'a rules file';
  const prefix = `A reading naming ${sha} is owed: `;
  const suffix = ` is ${kind}.`;
  if (prefix.length + file.length + suffix.length <= MAX_DESC) {
    return `${prefix}${file}${suffix}`;
  }
  const budget = MAX_DESC - prefix.length - suffix.length;
  const trimmed = budget > 1 ? '…' + file.slice(-(budget - 1)) : '';
  return clampDescription(`${prefix}${trimmed}${suffix}`);
}

function firstNonEmptyLine(body) {
  for (const line of String(body || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return '';
}

function hasExactSha(body, targetSha) {
  return new RegExp(`(?<![0-9a-f])${targetSha}(?![0-9a-f])`, 'i').test(String(body || ''));
}

export function findValidReading({ sha, requiresOpus = false, comments = [], reviews = [] }) {
  if (!/^[0-9a-f]{40}$/i.test(String(sha || ''))) {
    return null;
  }
  const target = sha.toLowerCase();
  const items = [
    ...comments.map((c) => ({ ...c, _source: 'comment' })),
    ...reviews
      .filter((r) => r && r.state !== 'PENDING' && r.state !== 'DISMISSED')
      .map((r) => ({ ...r, _source: 'review' })),
  ].reverse();

  for (const item of items) {
    const body = String(item?.body || '');
    const line = firstNonEmptyLine(body);
    if (!line) {
      continue;
    }
    if (body.includes('**Reading cut off at the length cap')) {
      continue;
    }

    const login = item.user?.login || '';
    if (item._source === 'comment' && login === 'github-actions[bot]') {
      const m = line.match(/^Claude review \(API, (claude-[^)]+)\) of ([0-9a-f]{40})$/i);
      if (!m) {
        continue;
      }
      if (m[2].toLowerCase() !== target) {
        continue;
      }
      if (requiresOpus && !/opus/i.test(m[1])) {
        continue;
      }
      // The heading alone is not a reading: a refused or empty reply once passed here with nothing under it.
      if (!body.slice(body.indexOf(line) + line.length).replace(/<sub>[^]*?<\/sub>/g, '').trim()) {
        continue;
      }
      return { kind: 'api', model: m[1], author: login, url: item.html_url || '' };
    }

    if (!TRUSTED_ASSOC.has(item.author_association) || item.user?.type === 'Bot') {
      continue;
    }
    const clean = line.replace(/^#+\s*/, '').replace(/^[*_`]+/, '').trim();
    if (/^@claude\b/i.test(clean) || /\bhas not been read\b/i.test(body)) {
      continue;
    }
    // ChatGPT is no longer a reader (owner's word, Dec 21, 2026), under its own heading or this one.
    if (!/^Review by\b/i.test(clean) || /^Review by\s+ChatGPT\b/i.test(clean)) {
      continue;
    }
    if (!hasExactSha(body, target)) {
      continue;
    }
    return { kind: 'agent', author: login, url: item.html_url || '' };
  }
  return null;
}

export function partsAndLintPassed(checkRuns) {
  const matching = (checkRuns || []).filter(
    (run) => run && run.name === PARTS_CHECK_NAME && run.app?.id === GITHUB_ACTIONS_APP_ID,
  );
  if (!matching.length) {
    return { ready: false, passed: false, reason: 'none', run: null };
  }
  const latest = [...matching].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))[0];
  if (latest.status !== 'completed') {
    return { ready: false, passed: false, reason: latest.status || 'in_progress', run: latest };
  }
  return {
    ready: true,
    passed: latest.conclusion === 'success',
    reason: latest.conclusion || 'unknown',
    run: latest,
  };
}

export function evaluateGate({
  sha,
  paths,
  rules,
  partsOutcome = '',
  checkRuns = [],
  comments = [],
  reviews = [],
  mode = 'checks',
  runUrl = '',
}) {
  if (mode === 'checks') {
    if (partsOutcome !== 'success') {
      const description = clampDescription(`Parts and lint did not pass (${partsOutcome || 'unknown'}).`);
      return { action: 'post', state: 'failure', description, targetUrl: runUrl, summary: description };
    }
    if (!paths || !paths.length) {
      const description = 'Could not read changed files for this pull request.';
      return { action: 'post', state: 'failure', description, targetUrl: runUrl, summary: description };
    }
    const classified = classifyFiles(paths, rules);
    if (!classified.needsReading) {
      const description = 'Parts and lint passed (no T3 or rules files changed).';
      return { action: 'post', state: 'success', description, targetUrl: runUrl, summary: description };
    }
    const reading = findValidReading({ sha, requiresOpus: classified.requiresOpus, comments, reviews });
    if (reading) {
      const description = clampDescription(`Parts and lint passed; reading of ${sha.slice(0, 12)} recorded.`);
      return { action: 'post', state: 'success', description, targetUrl: reading.url || runUrl, summary: description };
    }
    const description = owedDescription(sha, classified);
    return { action: 'post', state: 'failure', description, targetUrl: runUrl, summary: description };
  }

  if (mode === 'comment') {
    if (!paths || !paths.length) {
      return { action: 'skip', summary: 'No changed files read; skipping.' };
    }
    const classified = classifyFiles(paths, rules);
    if (!classified.needsReading) {
      return { action: 'skip', summary: 'No T3 or rules files changed; skipping.' };
    }
    const check = partsAndLintPassed(checkRuns);
    if (!check.ready) {
      return {
        action: 'skip',
        summary: `Parts and lint has not finished on ${sha} yet (${check.reason}); leaving status for Checks.`,
      };
    }
    if (!check.passed) {
      const description = clampDescription(`Parts and lint did not pass (${check.reason}).`);
      return {
        action: 'post',
        state: 'failure',
        description,
        targetUrl: check.run?.html_url || runUrl,
        summary: description,
      };
    }
    const reading = findValidReading({ sha, requiresOpus: classified.requiresOpus, comments, reviews });
    if (reading) {
      const description = clampDescription(`Parts and lint passed; reading of ${sha.slice(0, 12)} recorded.`);
      return { action: 'post', state: 'success', description, targetUrl: reading.url || runUrl, summary: description };
    }
    const description = owedDescription(sha, classified);
    return { action: 'post', state: 'failure', description, targetUrl: runUrl, summary: description };
  }

  throw new Error(`Unknown reading-gate mode: ${mode}`);
}

async function run() {
  const {
    GH_TOKEN,
    REPO,
    PR: PR_ENV = '',
    BRANCH = '',
    SHA: SHA_ENV = '',
    PARTS_OUTCOME = '',
    MODE = 'checks',
    RUN_URL = '',
    GITHUB_STEP_SUMMARY = '',
  } = process.env;

  const log = (msg) => {
    console.log(msg);
    if (GITHUB_STEP_SUMMARY) {
      appendFileSync(GITHUB_STEP_SUMMARY, `${msg}\n`, 'utf8');
    }
  };

  async function gh(path, init = {}) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${GH_TOKEN}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
      },
    });
    if (!r.ok) {
      throw new Error(`GitHub ${path}: ${r.status} ${await r.text()}`);
    }
    return r.json();
  }

  async function ghPaginate(path, pick = (data) => data) {
    const out = [];
    const sep = path.includes('?') ? '&' : '?';
    for (let page = 1; page <= 30; page += 1) {
      const data = await gh(`${path}${sep}per_page=100&page=${page}`);
      const items = pick(data);
      out.push(...items);
      if (items.length < 100) {
        break;
      }
    }
    return out;
  }

  async function postStatus(sha, state, description, targetUrl) {
    const payload = { state, context: STATUS_CONTEXT, description };
    if (targetUrl) {
      payload.target_url = targetUrl;
    }
    await gh(`statuses/${sha}`, { method: 'POST', body: JSON.stringify(payload) });
  }

  const checksYml = readFileSync('.github/workflows/checks.yml', 'utf8');
  const rules = t3Rules(checksYml);

  let pr = null;
  if (PR_ENV) {
    pr = await gh(`pulls/${PR_ENV}`);
  } else if (BRANCH) {
    const owner = REPO.split('/')[0];
    const open = await gh(`pulls?state=open&head=${encodeURIComponent(`${owner}:${BRANCH}`)}&per_page=10`);
    pr = open.find((p) => !SHA_ENV || p.head?.sha?.toLowerCase() === SHA_ENV.toLowerCase()) || null;
  }

  if (!pr) {
    if (MODE === 'checks' && SHA_ENV) {
      const msg = 'No open pull request found for this commit.';
      await postStatus(SHA_ENV, 'failure', msg, RUN_URL);
      log(msg);
      return;
    }
    log('No matching pull request found; skipping.');
    return;
  }

  if (MODE === 'comment' && pr.state !== 'open') {
    log(`Pull request #${pr.number} is ${pr.state}; skipping.`);
    return;
  }

  const headSha = pr.head?.sha || '';
  if (MODE === 'checks' && SHA_ENV && headSha && headSha.toLowerCase() !== SHA_ENV.toLowerCase()) {
    log(`Pull request #${pr.number} moved from ${SHA_ENV} to ${headSha}; skipping stale commit.`);
    return;
  }

  const sha = MODE === 'checks' ? (SHA_ENV || headSha) : headSha;
  if (MODE === 'checks' && PARTS_OUTCOME !== 'success') {
    const decision = evaluateGate({ sha, paths: [], rules, partsOutcome: PARTS_OUTCOME, mode: 'checks', runUrl: RUN_URL });
    await postStatus(sha, decision.state, decision.description, decision.targetUrl);
    log(decision.summary);
    return;
  }

  const files = await ghPaginate(`pulls/${pr.number}/files`);
  const paths = files.flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));

  let checkRuns = [];
  if (MODE === 'comment') {
    checkRuns = await ghPaginate(`commits/${sha}/check-runs`, (d) => d.check_runs || []);
  }

  const classified = classifyFiles(paths, rules);
  let comments = [];
  let reviews = [];
  if (classified.needsReading) {
    comments = await ghPaginate(`issues/${pr.number}/comments`);
    reviews = await ghPaginate(`pulls/${pr.number}/reviews`);
  }

  const decision = evaluateGate({
    sha,
    paths,
    rules,
    partsOutcome: PARTS_OUTCOME,
    checkRuns,
    comments,
    reviews,
    mode: MODE,
    runUrl: RUN_URL,
  });

  if (decision.action === 'post') {
    await postStatus(sha, decision.state, decision.description, decision.targetUrl);
  }
  log(`#${pr.number} (${sha.slice(0, 12)}): [${decision.action}${decision.state ? `:${decision.state}` : ''}] ${decision.summary}`);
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
