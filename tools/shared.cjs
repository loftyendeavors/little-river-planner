#!/usr/bin/env node
'use strict';
/* The two files a browser is served that are written from the rest, never by hand and never committed: js/built.js (the label
 * and "What changed") and sw.js (the offline copy, which names every served file by its contents). They are written where the
 * site is used: when it is published (.github/workflows/pages.yml), in the checks (tests/setup.sh) and on your own computer.
 * Because no pull request carries them, two pull requests never collide on them (#296).
 *
 *   node tools/shared.cjs <this repository> <fontsource dir (node_modules/@fontsource-variable)>
 *
 * "What changed": the builds up to tools/builds-before.json's commit are kept there as they were written. After it, every commit
 * on main's first-parent line that changes what a browser is served (but for the two files this tool writes) is one build: the
 * next label, the day of the commit (New York), and the commit's title, less its "(#123)", as what it did. A pull request's title
 * is therefore written for the grower: it is what "What changed" says. On a branch, the branch's own commits count the same way.
 * The site (index.html, js/pwa.js, css/fonts.css, fonts/, the manifest, sw.js) is written by tools/build_site.cjs from the app
 * folder that tools/app_folder.cjs makes of this repository; sw.js last, since it names js/built.js by its contents.
 * It needs the history back to builds-before.json's commit (a clone with fetch-depth 0, or deep enough).
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const [REPO, FONTS] = process.argv.slice(2);
if (!REPO || !FONTS) { console.error('usage: node tools/shared.cjs <repository> <fontsource dir>'); process.exit(2); }
const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }).trim();
const stop = why => { console.error(`shared.cjs: ${why}`); process.exit(1); };

// tools/build_site.cjs empties css/ and fonts/ before it writes them again: a file there that git does not hold would be lost
const loose = git('status', '--porcelain', '--untracked-files=all', '--', 'css', 'fonts');
const strays = loose.split('\n').filter(l => l.startsWith('??')).map(l => l.slice(3));
if (strays.length) stop(`files git does not hold stand in css/ or fonts/, which the build empties: ${strays.slice(0, 5).join(', ')}. Add them to git, or move them away, first`);

const before = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/builds-before.json'), 'utf8'));
try { git('cat-file', '-e', `${before.upto}^{commit}`); } catch (_) { stop(`tools/builds-before.json's commit ${before.upto.slice(0, 7)} is not in this clone's history: fetch more of it (fetch-depth 0)`); }

// the builds since: main's first-parent line from that commit to here, oldest first, each that changes what a browser is served
const SERVED = /^(index\.html|manifest\.webmanifest|(js|css|fonts|icons)\/)/, WRITTEN = new Set(['js/built.js', 'sw.js']);
const next = label => { const parts = String(label).split('.'), last = parts.pop(); return [...parts, String(parseInt(last, 10) + 1).padStart(last.length, '0')].join('.'); };
const day = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const commits = git('rev-list', '--first-parent', '--reverse', `${before.upto}..HEAD`).split('\n').filter(Boolean);
let label = before.label;
const since = [];
for (const sha of commits) {
  const files = git('diff-tree', '--no-commit-id', '--name-only', '-r', '-m', '--first-parent', sha).split('\n').filter(Boolean);
  if (!files.some(f => SERVED.test(f) && !WRITTEN.has(f))) continue;
  const [subject, when] = git('show', '-s', '--format=%s%n%cI', sha).split('\n');
  label = next(label);
  // Some older branch titles are whole paragraphs. Keep the public line within the sheet's limit.
  const title = subject.replace(/\s*\(#\d+\)\s*$/, '').trim() || 'A build.';
  const did = title.length > 260 ? title.slice(0, 257).trimEnd() + '…' : title;
  since.unshift({ label, on: day(when), did, steps: [] });
}
const builds = [...since, ...before.builds];

const text = `/* Little River Farm Planner — the build that is running, and what each build changed. WRITTEN BY tools/shared.cjs when the
 * site is built: not by hand, and not committed. js/changes.js draws the list; js/main.js says the label. It is public.
 */
(function (root) {
  'use strict';
  root.LRFBuilt = {
    label: ${JSON.stringify(label)},
    builds: [
${builds.map(b => `      ${JSON.stringify({ label: b.label, on: b.on, did: b.did, steps: b.steps || [] })}`).join(',\n')}
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
`;
const at = path.join(REPO, 'js/built.js');
if (!fs.existsSync(at) || fs.readFileSync(at, 'utf8') !== text) fs.writeFileSync(at, text);

// the site, from the app folder made of this repository (sw.js last: it names js/built.js by its contents)
const app = fs.mkdtempSync(path.join(os.tmpdir(), 'lrf-shared-'));
try {
  execFileSync('node', [path.join(REPO, 'tools/app_folder.cjs'), REPO, app], { stdio: 'pipe' });
  execFileSync('node', [path.join(REPO, 'tools/build_site.cjs'), app, FONTS, REPO, label], { stdio: 'pipe' });
} catch (error) { stop(`the site could not be built: ${String(error.stderr || error.message).trim().split('\n').slice(-3).join(' ')}`); }
finally { fs.rmSync(app, { recursive: true, force: true }); }
console.log(JSON.stringify({ upto: before.upto.slice(0, 7), label, since: since.length }));
