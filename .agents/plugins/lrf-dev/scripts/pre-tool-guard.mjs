#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const emit = obj => {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exit(0);
};
const allow = () => emit({ decision: 'allow' });
const deny = reason => emit({ decision: 'deny', reason });

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  allow();
}

let payload = null;
try {
  payload = JSON.parse(raw || '{}');
} catch {
  allow();
}

const toolCall = payload?.toolCall;
if (!toolCall || typeof toolCall !== 'object') allow();

const toolName = String(toolCall.name || '');
const args = toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {};

const toPosix = p => String(p || '').replaceAll('\\', '/');

function findRepoRoot(startDir) {
  let dir = startDir ? path.resolve(startDir) : '';
  while (dir) {
    if (
      fs.existsSync(path.join(dir, 'tools', 'shared.cjs')) &&
      fs.existsSync(path.join(dir, 'tests', 'what_changed.cjs'))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function resolveAnyRepoRoot() {
  const candidates = [
    args.Cwd,
    args.cwd,
    payload.cwd,
    ...(Array.isArray(payload.workspacePaths) ? payload.workspacePaths : []),
  ].filter(Boolean);
  for (const c of candidates) {
    const root = findRepoRoot(String(c));
    if (root) return root;
  }
  return null;
}

function isPrivateFarmPath(rel) {
  const norm = toPosix(rel).replace(/^\.\//, '');
  if (!norm || norm.startsWith('tests/farm/')) return false;
  if (norm.toLowerCase().endsWith('.zip')) return true;
  return /(^|\/)(thumbnails\.json|farm-map\.(jpe?g|png|webp)|live-plan[^/]*\.json|backup[-_]?plan[^/]*\.json)$/i.test(norm);
}

function tryGit(root, gitArgs) {
  try {
    return execFileSync('git', ['-C', root, ...gitArgs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
}

function existsOnOriginMain(root, rel) {
  try {
    execFileSync('git', ['-C', root, 'cat-file', '-e', `origin/main:${rel}`], {
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

if (
  toolName === 'write_to_file' ||
  toolName === 'replace_file_content' ||
  toolName === 'multi_replace_file_content'
) {
  const targetRaw =
    args.TargetFile ||
    args.targetFile ||
    args.target_file ||
    args.file_path ||
    args.path ||
    '';
  if (!targetRaw) allow();

  const baseDir = payload.cwd || (Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : '') || process.cwd();
  const absTarget = path.isAbsolute(String(targetRaw))
    ? path.resolve(String(targetRaw))
    : path.resolve(String(baseDir), String(targetRaw));

  const repoRoot = findRepoRoot(path.dirname(absTarget)) || resolveAnyRepoRoot();
  if (!repoRoot) allow();

  const relRaw = toPosix(path.relative(repoRoot, absTarget));
  if (!relRaw || relRaw.startsWith('..') || path.isAbsolute(relRaw)) allow();
  const rel = relRaw.replace(/^\.\//, '');

  if (rel === 'js/built.js' || rel === 'sw.js') {
    deny(
      `Do not edit ${rel} by hand. Run \`node tools/shared.cjs . "$LRF_WORK/scratch/node_modules/@fontsource-variable"\` so it is generated deterministically (tests/README.md).`
    );
  }

  if (rel === 'CHANGELOG.md') {
    deny(
      'CHANGELOG.md must never be edited in a pull request. It is generated on main via `node tools/changelog.cjs` (AGENTS.md §3).'
    );
  }

  if (rel === 'tests/counts.json') {
    deny(
      'Do not edit tests/counts.json by hand. Update it with `python3 -I tests/counts.py` from real check output or a CI run (tests/README.md).'
    );
  }

  if (/^tests\/builds\/[^/]+\.json$/.test(rel) && existsOnOriginMain(repoRoot, rel)) {
    deny(
      `Earlier build record ${rel} already exists on origin/main and must not be modified. Add a single new tests/builds/<name>.json for this build instead (tests/what_changed.cjs).`
    );
  }

  if (isPrivateFarmPath(rel)) {
    deny(
      `Refusing to write private farm data/photo/backup path (${rel}) into the public repository (AGENTS.md §6, tests/REVIEW.md).`
    );
  }

  allow();
}

if (toolName === 'run_command') {
  const cmd = String(args.CommandLine || args.commandLine || args.command || args.cmd || '');
  if (!cmd) allow();

  const cmdCwd = String(
    args.Cwd ||
      args.cwd ||
      payload.cwd ||
      (Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : '') ||
      ''
  );
  const gitRoot = findRepoRoot(cmdCwd);
  if (!gitRoot) allow();

  // Block direct pushes to main
  if (/\bgit\b[^;&|\n]*\bpush\b/.test(cmd)) {
    if (/\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(?:\s|:)(?:refs\/heads\/)?main(?:\s|$|[;&|])/.test(cmd)) {
      deny(
        'Direct pushes to main are blocked. Push to a feature branch and open a pull request instead (AGENTS.md §4).'
      );
    }

    const headBranch = tryGit(gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (headBranch === 'main') {
      const pushSeg = cmd.match(/\bgit\b[^;&|\n]*\bpush\b([^;&|\n]*)/)?.[1] || '';
      const tokens = pushSeg.trim().split(/\s+/).filter(Boolean);
      const positional = [];
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === '-o' || t === '--push-option' || t === '--repo' || t === '--receive-pack' || t === '--exec') {
          i++;
          continue;
        }
        if (t.startsWith('-')) continue;
        positional.push(t);
      }
      const hasTagsOrDelete = tokens.some(t => t === '--tags' || t === '--delete' || t === '-d');
      const refspecs = positional.slice(1);
      const hasExplicitNonMainRefspec = refspecs.some(
        r => !/^(?:refs\/heads\/)?main$|:refs\/heads\/main$|:main$/i.test(r)
      );
      if (!hasTagsOrDelete && !hasExplicitNonMainRefspec) {
        deny(
          'Current branch is main; refusing implicit `git push` to main. Create/switch to a feature branch first (AGENTS.md §4).'
        );
      }
    }
  }

  // Block committing private farm artifacts or CHANGELOG.md off main
  if (/\bgit\b[^;&|\n]*\bcommit\b/.test(cmd)) {
    const stagedRaw = tryGit(gitRoot, ['diff', '--cached', '--name-only']) || '';
    const staged = stagedRaw.split('\n').map(s => s.trim()).filter(Boolean);
    const includesAll = /\bgit\b[^;&|\n]*\bcommit\b[^;&|\n]*\s(?:-[a-zA-Z]*a[a-zA-Z]*|--all)(?:\s|$|[;&|])/.test(cmd);
    let candidateFiles = staged;
    if (includesAll) {
      const unstagedRaw = tryGit(gitRoot, ['diff', '--name-only']) || '';
      const unstaged = unstagedRaw.split('\n').map(s => s.trim()).filter(Boolean);
      candidateFiles = [...new Set([...staged, ...unstaged])];
    }

    const privateHits = candidateFiles.filter(isPrivateFarmPath);
    if (privateHits.length) {
      deny(
        `Refusing commit containing potential private farm file(s): ${privateHits.join(', ')} (AGENTS.md §6).`
      );
    }

    const headBranch = tryGit(gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (headBranch && headBranch !== 'main' && candidateFiles.includes('CHANGELOG.md')) {
      deny(
        'Refusing commit modifying CHANGELOG.md on a feature branch; CHANGELOG.md is updated on main via `node tools/changelog.cjs` (AGENTS.md §3).'
      );
    }
  }

  allow();
}

allow();
