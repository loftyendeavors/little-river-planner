#!/usr/bin/env node
'use strict';
/* Packs the gathered site into some fifty files, in place: the page's scripts into js/pack-….js and its style sheets into
 * css/pack-….css, in their order, so that a phone in the field does not ask for three hundred. Run on the folder that is about to be
 * put up (.github/workflows/pages.yml) and on a copy in the checks (tests/b.sh, packed); the repository keeps one file a part of the
 * planner, and the checks and the work on it read those.
 *
 *   node tools/pack.cjs <gathered site> <folder whose node_modules holds esbuild>
 *   node tools/pack.cjs --where <js/pack-….js.map> <line>:<column>          the place in the planner's own files
 *
 * Comments and spaces are taken out, and no name is shortened: the painters' threads are made from the text of the page's own
 * functions (js/mappaint.js, js/seedshots.js). esbuild may still number a name that hides another (day2) and write a value its shorter
 * way, so a fault's place is led back to the code by the map beside each pack (js/pack-….js.map), which no browser asks for.
 *
 * Fifty and not five, because an update fetches every pack that holds a change (sw.js): over thirty updates half of them came to
 * 264 KB or less with packs of this size, 1,487 KB with four, and 117 KB with every file on its own.
 */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const [SITE, TOOLS] = process.argv.slice(2);
if (SITE === '--where') {
  const { SourceMap } = require('node:module'), [line, column] = String(process.argv[4]).split(':').map(Number);
  const found = new SourceMap(JSON.parse(fs.readFileSync(TOOLS, 'utf8'))).findEntry(line - 1, column - 1);
  console.log(found.originalSource ? `${found.originalSource}:${found.originalLine + 1}:${found.originalColumn + 1}` : 'not found');
  process.exit(0);
}
if (!SITE || !TOOLS) { console.error('usage: node tools/pack.cjs <site> <folder with node_modules/esbuild>'); process.exit(2); }
const esbuild = require(path.join(path.resolve(TOOLS), 'node_modules/esbuild'));
// the build's own name and "What changed" are new in every build and lean on nothing: apart, and first, they leave the packs as they were
const APART = 'js/built.js';
const LARGEST = 300e3;   // bytes, before zipping; a file larger than this stands alone
const SPREAD = 12;       // one file in so many begins a pack because of its name
const HEAD = '/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */\n';
const at = file => path.join(SITE, file), read = file => fs.readFileSync(at(file), 'utf8');
const stop = why => { console.error(`pack.cjs: ${why}`); process.exit(1); };
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex'), hash = file => sha256(fs.readFileSync(at(file)));
const pack = (file, loader) => esbuild.transformSync(read(file), { loader, minifyWhitespace: true, charset: 'utf8', legalComments: 'none', sourcemap: loader === 'js', sourcefile: file });

let html = read('index.html');
const SCRIPT = /<script src="(js\/[\w.-]+\.js)"><\/script>\n?/g, SHEET = /<link rel="stylesheet" href="(css\/[\w-]+\.css)">\n?/g;
const named = [...html.matchAll(SCRIPT)].map(m => m[1]), scripts = named.filter(f => f !== APART), sheets = [...html.matchAll(SHEET)].map(m => m[1]);
if (named.length !== scripts.length + 1 || scripts.length < 50 || sheets.length < 5) stop(`found ${scripts.length} scripts and ${sheets.length} style sheets in index.html: its lines are no longer read`);
// one run of lines each: a script that stood apart from the others would be moved among them
const run = (list, line) => html.includes(list.map(line).join('\n'));
if (!run(named, f => `<script src="${f}"></script>`)) stop('the scripts in index.html do not stand together');
if (!run(sheets, f => `<link rel="stylesheet" href="${f}">`)) stop('the style sheets in index.html do not stand together');

// Where a pack begins is decided by a file's own name, or by the pack before it being full, and a pack is called after the file it
// begins with. So a file that grows, or a new one, moves the cuts near it only, and the other packs stay as a device has them.
const packed = (list, loader, folder) => {
  const packs = [];
  let room = 0;
  for (const file of list) {
    const { code, map } = pack(file, loader), name = sha256(file);
    if (code.length > room || parseInt(name.slice(0, 8), 16) % SPREAD === 0) {
      packs.push({ name: `${folder}/pack-${name.slice(0, 6)}.${loader}`, text: HEAD, sections: [] });
      room = LARGEST;
    }
    const made = packs.at(-1);
    const credit = /^\/\*[^]*?\*\//.exec(read(file));   // someone else's work inside a file is named in the copy that is served too
    if (credit && credit[0].includes('(MIT)')) made.text += `${credit[0]}\n`;
    if (map) made.sections.push({ offset: { line: made.text.split('\n').length - 1, column: 0 }, map: { ...JSON.parse(map), sourcesContent: undefined } });
    made.text += loader === 'js' ? `${code.trimEnd()}\n;\n` : `${code.trimEnd()}\n`;
    room -= code.length;
  }
  if (new Set(packs.map(p => p.name)).size !== packs.length) stop('two packs would have one name');
  return packs;
};
const made = packed(scripts, 'js', 'js'), dressed = packed(sheets, 'css', 'css');
if (dressed.some(p => /@import\b/.test(p.text))) stop('a style sheet uses @import, which works only at the head of a file');

for (const file of [...scripts, ...sheets]) fs.rmSync(at(file));
for (const { name, text, sections } of [...made, ...dressed]) {
  fs.writeFileSync(at(name), text);
  if (sections.length) fs.writeFileSync(at(`${name}.map`), JSON.stringify({ version: 3, file: name, sections }));
}
let first = true;
const once = line => () => {
  if (!first) return '';
  first = false;
  return line;
};
html = html.replace(SCRIPT, once([APART, ...made.map(p => p.name)].map(f => `<script src="${f}"></script>\n`).join('')));
first = true;
html = html.replace(SHEET, once(dressed.map(p => `<link rel="stylesheet" href="${p.name}">\n`).join('')));
fs.writeFileSync(at('index.html'), html);

// the offline copy names every file by its contents: the packs in the place of what went into them
let sw = read('sw.js');
const list = /^const FILES = (\[.*\]);$/m.exec(sw), was = /^const CACHE = 'lrf-([0-9a-f]+)';$/m.exec(sw);
if (!list || !was) stop('sw.js does not name its files as tools/build_site.cjs writes them');
const gone = new Set([...scripts, ...sheets]);
const kept = JSON.parse(list[1]).filter(([file]) => !gone.has(file)).map(([file, h]) => [file, file === './' || file === 'index.html' ? hash('index.html') : h]);
const files = [...kept, ...[...dressed, ...made].map(({ name }) => [name, hash(name)])];
const missing = files.filter(([file]) => file !== './' && !fs.existsSync(at(file)));
if (missing.length) stop(`sw.js names ${missing.map(f => f[0]).join(', ')}, which the site does not hold`);
const version = sha256(was[1] + JSON.stringify(files)).slice(0, 12);
sw = sw.replace(list[0], () => `const FILES = ${JSON.stringify(files)};`).split(was[1]).join(version);
fs.writeFileSync(at('sw.js'), sw);
console.log(JSON.stringify({ scripts: scripts.length, sheets: sheets.length, packs: made.length + dressed.length, largest: Math.max(...made.map(p => p.text.length)), files: files.length, version }));
