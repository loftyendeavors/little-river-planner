// What the live site publishes (.github/workflows/pages.yml, SERVE) holds every file the page asks for, and nothing of the
// repository's own working folders. A file the page loads and the site does not publish is a broken planner.
//   node tests/published_test.cjs <repository>      (js/built.js and sw.js written: tests/setup.sh)
'use strict';
const fs = require('node:fs'), path = require('node:path');
const REPO = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(REPO, f), 'utf8');
const serve = (/^\s*SERVE: (.+)$/m.exec(read('.github/workflows/pages.yml')) || [, ''])[1].trim().split(/\s+/).filter(Boolean);
const published = file => serve.some(entry => file === entry || file.startsWith(entry + '/'));

// every file of this repository that the page, its sheets, its scripts, the installed app or the offline copy names
const asked = new Map();
const ask = (file, by) => { if (!asked.has(file)) asked.set(file, by); };
for (const page of ['index.html', 'privacy.html'])
  for (const m of read(page).matchAll(/(?:href|src)="(?!https?:|#|data:|mailto:)(?:\.\/)?([^"#?]+)/g)) if (m[1] !== '') ask(m[1], page);
for (const icon of JSON.parse(read('manifest.webmanifest')).icons) ask(icon.src, 'manifest.webmanifest');
for (const sheet of fs.readdirSync(path.join(REPO, 'css')))
  for (const m of read('css/' + sheet).matchAll(/url\(\s*["']?(?!data:|https?:|#|%23)([^"')?#]+)/g)) ask(path.posix.normalize('css/' + m[1]), 'css/' + sheet);
for (const script of fs.readdirSync(path.join(REPO, 'js')))
  for (const m of read('js/' + script).matchAll(/['"`]((?:pictures|icons|fonts|css|js)\/[\w./-]+\.\w+)['"`]/g)) ask(m[1], 'js/' + script);
for (const m of read('sw.js').matchAll(/["']((?:\.\/)?(?:[\w-]+\/)*[\w.-]+\.(?:html|js|css|png|webp|woff2|webmanifest))["']/g)) ask(m[1].replace(/^\.\//, ''), 'sw.js');
for (const list of ['tools/walk_pictures.cjs', 'tools/signin_pictures.cjs']) for (const file of require(path.join(REPO, list))) ask(file, list);

const failed = [];
for (const [file, by] of asked) {
  if (!fs.existsSync(path.join(REPO, file))) continue;   // not a file of this repository: a word in a script that looks like one
  if (!published(file)) failed.push(`${file} is named by ${by} and the site does not publish it`);
}
for (const folder of ['docs', 'tests', 'tools', 'worker', '.github']) if (serve.some(entry => entry === '.' || entry.split('/')[0] === folder)) failed.push(`the site publishes ${folder}/`);
if (asked.size < 50) failed.push(`only ${asked.size} files were found that the page asks for: this check no longer reads them`);
console.log(JSON.stringify({ passed: failed.length ? 0 : 1, of: 1, asked: asked.size, failed }));
