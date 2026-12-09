#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const emit = obj => {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exit(0);
};
const allowStop = () => emit({});

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  allowStop();
}

let payload = null;
try {
  payload = JSON.parse(raw || '{}');
} catch {
  allowStop();
}

if (payload?.continuationActive === true) allowStop();
if (payload?.terminationReason && payload.terminationReason !== 'NO_TOOL_CALL') allowStop();

function findRepoRoot(startDir) {
  let dir = startDir ? path.resolve(startDir) : '';
  while (dir) {
    if (
      fs.existsSync(path.join(dir, 'tools', 'scale.mjs')) &&
      fs.existsSync(path.join(dir, 'tests', 'hooks_test.cjs'))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const candidates = [
  payload?.cwd,
  ...(Array.isArray(payload?.workspacePaths) ? payload.workspacePaths : []),
].filter(Boolean);

let repoRoot = null;
for (const c of candidates) {
  repoRoot = findRepoRoot(String(c));
  if (repoRoot) break;
}
if (!repoRoot) allowStop();

let statusOut = '';
try {
  statusOut = execFileSync(
    'git',
    ['-C', repoRoot, 'status', '--porcelain', '--', 'css/app.css', 'js', 'index.html', 'tests', 'tools'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 }
  );
} catch {
  allowStop();
}

const changed = statusOut
  .split('\n')
  .filter(Boolean)
  .map(line => {
    const filePart = line.slice(3).trim();
    const arrow = filePart.indexOf(' -> ');
    return (arrow >= 0 ? filePart.slice(arrow + 4) : filePart).replaceAll('\\', '/');
  })
  .filter(Boolean);

if (!changed.length) allowStop();

function parseCheckJson(stdout) {
  const lines = String(stdout || '').trim().split('\n').filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(lines[i]);
      if (parsed && typeof parsed === 'object' && 'of' in parsed) return parsed;
    } catch {
      // ignore non-JSON lines
    }
  }
  return null;
}

function runNodeCheck(label, scriptArgs) {
  const res = spawnSync('node', scriptArgs, {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 10000,
  });
  const parsed = parseCheckJson(res.stdout);
  const failedList = Array.isArray(parsed?.failed) ? parsed.failed : [];
  if (res.error || res.status !== 0 || !parsed || failedList.length > 0) {
    const summary = failedList.length
      ? JSON.stringify(failedList.slice(0, 5))
      : (res.stderr || res.stdout || res.error?.message || `exit ${res.status}`).trim();
    return `${label} failed: ${summary}`;
  }
  return null;
}

const failures = [];

if (changed.includes('css/app.css')) {
  const err = runNodeCheck('scale (`node tools/scale.mjs check`)', [
    path.join(repoRoot, 'tools', 'scale.mjs'),
    'check',
    repoRoot,
  ]);
  if (err) failures.push(err);
}

const hooksWatch = changed.some(
  f =>
    f === 'index.html' ||
    f.startsWith('js/') ||
    f.startsWith('tools/') ||
    (f.startsWith('tests/') && !/^tests\/builds\/[^/]+\.json$/.test(f))
);

if (hooksWatch) {
  const err = runNodeCheck('hooks (`node tests/hooks_test.cjs`)', [
    path.join(repoRoot, 'tests', 'hooks_test.cjs'),
    repoRoot,
  ]);
  if (err) failures.push(err);
}

if (failures.length) {
  emit({
    decision: 'continue',
    reason: `LRF quick guard checks failed before stopping:\n${failures.join('\n')}`,
  });
}

allowStop();
