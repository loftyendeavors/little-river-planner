// Writes tests/touches.json, which browser checks use which of the planner's functions and style rules, from a folder tests/cover.py filled.
//
//   mkdir -p /tmp/cover; export LRF_COVER=/tmp/cover LEAN=1
//   sh tests/b.sh opening; sh tests/run.sh app1 app2 app3 app4 app5 app6 app7 app8 app9 new        about two machine hours
//   node tests/touches.mjs /tmp/cover <folder whose node_modules holds acorn: $LRF_WORK/scratch>
//
// A function that opening the planner runs tells no check from another, so it is listed with no check (-1). For each file
// "most" names the checks that use the most of it: they answer for its opening functions, and for a new one.
// Listen again once a month, or when the run of a pull request often counts many functions that no check was heard using.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ownerAt, partsOfFile } from './functions.mjs';

const [folder, kit] = process.argv.slice(2).map((p) => resolve(p));
const repo = join(import.meta.dirname, '..'), MOST = 6;
const heard = readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => ({ check: f.split('.')[0], ...JSON.parse(readFileSync(join(folder, f), 'utf8')) }));
if (!heard.some((h) => h.check === 'opening_check')) throw new Error('the check "opening" was not listened to');
const checks = [...new Set(heard.map((h) => h.check))].filter((c) => c !== 'opening_check').sort();

const files = {}, sets = new Map();
// many functions are used by the same checks: each such set is written once and called by its number
const setOf = (ids) => {
  const set = [...ids].sort((a, b) => a - b).join(' ');
  if (!sets.has(set)) sets.set(set, sets.size);
  return sets.get(set);
};
for (const file of new Set(heard.flatMap((h) => [...Object.keys(h.js), ...Object.keys(h.css)]))) {
  if (!existsSync(join(repo, file)) || file === 'js/built.js') continue;
  const script = file.startsWith('js/'), functions = partsOfFile(file, readFileSync(join(repo, file), 'utf8'), kit);
  const nameOf = (part) => {
    if (!script) return ownerAt(functions, part);
    const at = part.lastIndexOf('@');
    return part.slice(0, at) || ownerAt(functions, +part.slice(at + 1));
  };
  const opening = new Set(), users = new Map();
  for (const h of heard) if (h.check === 'opening_check') for (const part of (script ? h.js : h.css)[file] || []) opening.add(nameOf(part));
  for (const h of heard) {
    if (h.check === 'opening_check') continue;
    for (const name of new Set(((script ? h.js : h.css)[file] || []).map(nameOf))) if (!opening.has(name)) users.set(name, (users.get(name) || new Set()).add(h.check));
  }
  const count = new Map();
  for (const by of users.values()) for (const check of by) count.set(check, (count.get(check) || 0) + 1);
  const most = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MOST).map(([c]) => checks.indexOf(c));
  files[file] = { most: setOf(most), any: setOf([...count.keys()].map((c) => checks.indexOf(c))) };
  files[file].by = Object.fromEntries([...[...opening].filter(Boolean).map((name) => [name, null]), ...users].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, by]) => [name, !by ? -1 : setOf([...by].map((c) => checks.indexOf(c)))]));
}
const lines = Object.keys(files).sort().map((f) => `${JSON.stringify(f)}: ${JSON.stringify(files[f])}`);
writeFileSync(join(repo, 'tests/touches.json'), `{"checks": ${JSON.stringify(checks)},\n"sets": ${JSON.stringify([...sets.keys()])},\n"files": {\n${lines.join(',\n')}\n}}\n`);
console.log(JSON.stringify({ checks: checks.length, files: lines.length }));
