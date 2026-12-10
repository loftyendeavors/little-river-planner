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
      fs.existsSync(path.join(dir, 'tests', 'verdict.py'))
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
      `Do not edit ${rel}. It is written by \`node tools/shared.cjs . "$LRF_WORK/scratch/node_modules/@fontsource-variable"\` and is never committed (tests/README.md, "Two builds side by side").`
    );
  }

  if (rel === 'CHANGELOG.md') {
    deny(
      'CHANGELOG.md must never be edited in a pull request. It is generated on main via `node tools/changelog.cjs` (AGENTS.md §3).'
    );
  }

  if (rel === 'tests/counts.json' || rel.startsWith('tests/builds/')) {
    deny(
      `${rel} is gone: builds no longer keep a per-build file or a line count. The pull request title is the grower's line in "What changed" (tests/README.md).`
    );
  }

  if (isPrivateFarmPath(rel)) {
    deny(
      `Refusing to write private farm data/photo/backup path (${rel}) into the public repository (AGENTS.md §6, tests/REVIEW.md).`
    );
  }

  allow();
}

// ---- run_command: read the command the way a shell would, then judge each git call ----

// Split a command line into simple commands made of unquoted words (quotes removed), so that
// text inside a quoted argument (a PR body, a commit message) is never taken for a command.
function splitCommands(cmd) {
  const commands = [];
  let words = [];
  let cur = '';
  let has = false;
  let quote = '';
  const endWord = () => {
    if (has) words.push(cur);
    cur = '';
    has = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && i + 1 < cmd.length) cur += cmd[++i];
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === '\\' && i + 1 < cmd.length) {
      cur += cmd[++i];
      has = true;
    } else if (c === ';' || c === '&' || c === '|' || c === '\n' || c === '(' || c === ')') {
      endCommand();
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      cur += c;
      has = true;
    }
  }
  endCommand();
  return commands;
}

// Every simple command in the line, including those inside `sh -c "..."` / `bash -c '...'`.
function allCommands(cmd, depth = 0) {
  const out = [];
  for (const words of splitCommands(cmd)) {
    out.push(words);
    const shell = words.findIndex(w => /^(?:.*\/)?(?:ba|z|da)?sh$/.test(w));
    const c = shell >= 0 ? words.findIndex((w, i) => i > shell && /^-[a-z]*c$/.test(w)) : -1;
    if (c >= 0 && words[c + 1] && depth < 3) out.push(...allCommands(words[c + 1], depth + 1));
  }
  return out;
}

// { sub, args, dir } for a command that runs git, else null. Skips `git -C dir` / `-c k=v` options.
function asGit(words, baseDir) {
  let i = 0;
  while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) i++;
  if (words[i] === 'env') i++;
  while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) i++;
  if (!words[i] || !/^(?:.*\/)?git$/.test(words[i])) return null;
  i++;
  let dir = baseDir;
  while (i < words.length && words[i].startsWith('-')) {
    if (words[i] === '-C' && words[i + 1]) {
      dir = path.resolve(dir, words[i + 1]);
      i += 2;
    } else if ((words[i] === '-c' || words[i] === '--git-dir' || words[i] === '--work-tree' || words[i] === '--namespace') && words[i + 1]) {
      i += 2;
    } else {
      i++;
    }
  }
  if (!words[i]) return null;
  return { sub: words[i], args: words.slice(i + 1), dir };
}

const PUSH_OPTIONS_WITH_VALUE = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec', '--force-with-lease-value']);

// Which branches on the remote does this push write to? Returns { targets, reason } where targets
// are branch names (refs/heads/ and a leading + removed, HEAD resolved to the current branch).
function pushTargets(args, currentBranch) {
  const flags = [];
  const positional = [];
  let afterDashDash = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!afterDashDash && a === '--') {
      afterDashDash = true;
    } else if (!afterDashDash && a.startsWith('-')) {
      flags.push(a);
      if (PUSH_OPTIONS_WITH_VALUE.has(a)) i++;
    } else {
      positional.push(a);
    }
  }
  const resolve = name => {
    let n = name.replace(/^\+/, '').replace(/^refs\/heads\//, '');
    if (n === 'HEAD') n = currentBranch || 'HEAD';
    return n;
  };
  const sweeping = flags.some(f => f === '--all' || f === '--mirror' || f === '--branches');
  const refspecs = positional.slice(1);
  const targets = [];
  for (const r of refspecs) {
    const colon = r.indexOf(':');
    // "src:dst" writes dst; ":dst" deletes dst; "src" writes a branch of that name.
    targets.push(resolve(colon >= 0 ? r.slice(colon + 1) : r));
  }
  return { targets, sweeping, hasRefspec: refspecs.length > 0 };
}

function globToRegExp(g) {
  const esc = g.replace(/[.+^${}()|\\]/g, '\\$&');
  return new RegExp(`^${esc.replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*').replace(/\?/g, '[^/]')}$`);
}

function lines(out) {
  return String(out || '').split('\n').map(s => s.trim()).filter(Boolean);
}

// Files a `git add ...` in this command line would stage, as repo-relative paths.
function addedFiles(root, gitCall, cwd) {
  const args = gitCall.args;
  const everything = args.some(a => a === '-A' || a === '--all' || a === '.' || a === ':/' || a === '-u' || a === '--update');
  const paths = [];
  let afterDashDash = false;
  for (const a of args) {
    if (!afterDashDash && a === '--') afterDashDash = true;
    else if (!afterDashDash && a.startsWith('-')) continue;
    else paths.push(a);
  }
  const tracked = lines(tryGit(root, ['diff', '--name-only']));
  const untracked = lines(tryGit(root, ['ls-files', '--others', '--exclude-standard']));
  const forced = args.includes('-f') || args.includes('--force');
  // Ignored files (built.js, sw.js) are only added with -f; list them too when forced.
  const ignored = forced ? lines(tryGit(root, ['ls-files', '--others', '--ignored', '--exclude-standard'])) : [];
  const pool = [...new Set([...tracked, ...untracked, ...ignored])];
  const hits = new Set();
  if (everything) {
    const updateOnly = args.includes('-u') || args.includes('--update');
    for (const f of updateOnly ? tracked : pool) hits.add(f);
  }
  for (const p of paths) {
    if (p === '.' || p === ':/') continue;
    const abs = path.resolve(gitCall.dir || cwd, p.replace(/^:\(?[^)]*\)?/, ''));
    const rel = toPosix(path.relative(root, abs));
    if (!rel || rel.startsWith('..')) continue;
    const re = globToRegExp(rel);
    for (const f of pool) if (f === rel || f.startsWith(`${rel}/`) || re.test(f)) hits.add(f);
    // A named path is a hit even when git sees nothing to add yet (the file may be created first).
    if (!/[*?[]/.test(rel)) hits.add(rel);
  }
  return [...hits];
}

const COMMIT_OPTIONS_WITH_VALUE = new Set(['-m', '-F', '-C', '-c', '-t', '--message', '--file', '--author', '--date', '--template', '--reuse-message', '--reedit-message', '--cleanup', '--trailer', '-S', '--gpg-sign']);

function commitInfo(args) {
  let all = false;
  const paths = [];
  let afterDashDash = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!afterDashDash && a === '--') afterDashDash = true;
    else if (!afterDashDash && a.startsWith('--')) {
      if (a === '--all') all = true;
      if (COMMIT_OPTIONS_WITH_VALUE.has(a) && !a.includes('=')) i++;
    } else if (!afterDashDash && a.startsWith('-')) {
      // A cluster such as -am: letters up to the first one that takes a value (m, F, C, c, t, S).
      let takesValue = false;
      for (const ch of a.slice(1)) {
        if (ch === 'a') all = true;
        if ('mFCctS'.includes(ch)) {
          takesValue = a.endsWith(ch);
          break;
        }
      }
      if (takesValue) i++;
    } else {
      paths.push(a);
    }
  }
  return { all, paths };
}

function isNeverCommitted(rel) {
  return rel === 'js/built.js' || rel === 'sw.js' || rel === 'tests/counts.json' || rel.startsWith('tests/builds/');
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

  const calls = allCommands(cmd)
    .map(words => asGit(words, cmdCwd))
    .filter(Boolean);
  const headBranch = tryGit(gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);

  // The files this command line would commit: what is staged, what `git add` here stages, `commit -a`, `commit <paths>`.
  let candidates = null;
  const candidateFiles = () => {
    if (candidates) return candidates;
    const set = new Set(lines(tryGit(gitRoot, ['diff', '--cached', '--name-only'])));
    for (const g of calls) {
      if (g.sub === 'add') for (const f of addedFiles(gitRoot, g, cmdCwd)) set.add(f);
      if (g.sub === 'commit') {
        const { all, paths } = commitInfo(g.args);
        if (all) for (const f of lines(tryGit(gitRoot, ['diff', '--name-only']))) set.add(f);
        for (const p of paths) {
          const rel = toPosix(path.relative(gitRoot, path.resolve(g.dir || cmdCwd, p)));
          if (rel && !rel.startsWith('..')) set.add(rel);
        }
      }
    }
    candidates = [...set];
    return candidates;
  };

  for (const g of calls) {
    if (g.sub === 'push') {
      const { targets, sweeping, hasRefspec } = pushTargets(g.args, headBranch);
      if (targets.includes('main') || sweeping) {
        deny(
          'Direct pushes to main are blocked (a named main, HEAD while on main, +main, --all and --mirror too). Push to a feature branch and open a pull request instead (AGENTS.md §4).'
        );
      }
      if (!hasRefspec && headBranch === 'main') {
        deny(
          'Current branch is main; refusing a `git push` with no branch named, which would push main. Create/switch to a feature branch first (AGENTS.md §4).'
        );
      }
    }
    if (g.sub === 'commit') {
      const files = candidateFiles();
      const privateHits = files.filter(isPrivateFarmPath);
      if (privateHits.length) {
        deny(`Refusing commit containing potential private farm file(s): ${privateHits.join(', ')} (AGENTS.md §6).`);
      }
      const generated = files.filter(isNeverCommitted);
      if (generated.length) {
        deny(
          `Refusing commit containing ${generated.join(', ')}: js/built.js and sw.js are written by the build and never committed; tests/counts.json and tests/builds/ are gone (tests/README.md).`
        );
      }
      if (headBranch && headBranch !== 'main' && files.includes('CHANGELOG.md')) {
        deny(
          'Refusing commit modifying CHANGELOG.md on a feature branch; CHANGELOG.md is updated on main via `node tools/changelog.cjs` (AGENTS.md §3).'
        );
      }
    }
  }

  allow();
}

allow();
