// Which parts and which browser checks a pull request's change can affect (.github/workflows/checks.yml, the job "scope").
//
//   node tests/pick.mjs <base commit> <parts as JSON> <folder whose node_modules holds acorn>
//   prints {"parts":[…],"only":"check check …","why":"…"}
//
// tests/touches.json says which checks use which of the planner's functions and style rules (tests/touches.mjs). A changed one brings
// the checks that use it, and a changed file the few that use the most of it. A change outside every function, or to a file of saved
// data or planning figures (T3, AGENTS.md section 1), brings every check that uses the file at all. What every check stands on, a file
// that comes or goes, and what is not known run them all: "only" is then empty. main always runs everything, and nothing is published
// before main has passed, so what is left out here is put off and never skipped.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { ownerAt, partsOfFile, readersOf } from './functions.mjs';

const repo = join(import.meta.dirname, '..');
const text = (file) => readFileSync(join(repo, file), 'utf8');

/** The names b.sh knows, each with the script it runs: {"forecast": "forecast_check", "forecast-site": "forecast_check"}. */
export function namesOf(b) {
  const names = {};
  for (const [, name, script] of b.matchAll(/^ {4}([\w-]+)\) (?:(?!;;)[^])*?\/([\w.]+)\.(?:py|cjs)\b/gm)) names[name] = script;
  return names;
}

/** The checks each part of run.sh runs: {"app1": ["trycard", …]}. */
export function partsOf(run) {
  const parts = {};
  for (const [, name, body] of run.replace(/#.*$/gm, '').replace(/\\\n/g, ' ').matchAll(/^ {4}(\w+)\)([\s\S]*?);;/gm)) {
    parts[name] = [...body.matchAll(/b\.sh([^;)]*)/g)].flatMap(([, list]) => list.trim().split(/\s+/).filter(Boolean));
  }
  return parts;
}

// what runs in any case: the sync checks, the drills of what could lose a plan, and the site opened as growers get it
const ALWAYS = ['core', 'drills', 'sync', 'offline', 'packed', 'carry', 'site', 'tour', 'sync-site', 'join-site', 'map-site'];
// every check stands on these, or they decide what runs
const STANDS = /^tests\/(farm\/|(env|setup)\.sh$|verdict\.py$|(pick|functions)\.mjs$|touches\.json$)|^tools\/(build_site|shared|sheets|app_folder|build_offline)\.cjs$|^index\.html$/;
// read by the fast checks, or by nobody: no browser check can tell a change to them
const QUIET = [
  /\.md$/, /^docs\//, /^\.agents\//, /^\.claude\//, /^\.github\/(?!workflows\/checks\.yml$)/, /^LICENSE$/, /^privacy\.html$/,
  /^(tests|tools)\/[\w-]+_test\.(cjs|mjs)$/, /^tests\/(mutate\w*\.py|faults\.sh|quick\.sh|touches\.mjs|cover\.py|opening_check\.py)$/,
  /^tools\/(changelog\.cjs|pack\.cjs|eslint\.config\.mjs|scale\.mjs|builds-before\.json|\w+_faults\.py)$/, /^tools\/(reader|runner)\//,
  /^(pictures|icons|fonts)\//,   // that each one is there and published is a fast check
];

/** The names of the functions, or of a style sheet's rules, that a file's changed lines touch, before and after the change: the one a
 *  line stands in, and each that begins on it. Outside them all, it is the functions that read the figure named there, or the rules
 *  inside the @media. '' is a change of the file's own ground of which no more can be said. */
export function changedIn({ file, was, is, hunks }, kit) {
  const found = new Set(), ends = new Set(), said = new Set();
  for (const [source, side] of [[was, 0], [is, 1]]) {
    const functions = partsOfFile(file, source, kit), starts = [0];
    for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
    for (const hunk of hunks) {
      const [line, count] = hunk[side];
      for (let at = line; at < line + count; at += 1) {
        const from = starts[at - 1], to = starts[at] ?? source.length, text = source.slice(from, to).replace(/\/\*.*?\*\//g, '').trim();
        if (!text || /^(\/\/|\/\*)/.test(text) || (file.endsWith('.js') && text.startsWith('*'))) continue;
        if (/^[)\]};,]+$/.test(text)) {   // the end of something, told of with the rest of it, unless the end alone has moved
          ends.add(hunk);
          continue;
        }
        said.add(hunk);
        const begun = functions.filter((f) => f.name && f.start >= from && f.start < to).map((f) => f.name);
        const holder = ownerAt(functions, from + source.slice(from, to).search(/\S/));
        begun.forEach((name) => found.add(name));
        if (holder) found.add(holder);
        else {
          const first = from + source.slice(from, to).search(/\S/), around = functions.filter((f) => !f.name && f.start <= first && first < f.end).at(-1);
          const reached = file.endsWith('.css') ? around && functions.filter((f) => f.name && f.start > around.start && f.end <= around.end).map((f) => f.name) : readersOf(source, from, to, kit);
          if (reached !== undefined || !begun.length) (reached || ['']).forEach((name) => found.add(name));
        }
      }
    }
  }
  if ([...ends].some((hunk) => !said.has(hunk))) found.add('');
  return found;
}

/** The checks a change can affect, as a set of scripts, or a reason to run everything. */
export function affected(files, { touches, names, diffOf, uses, callers, functions, t3 }) {
  const scripts = new Set(), checks = new Set(), checked = new Set(Object.values(names));
  let unheard = 0;
  const add = (set) => (touches.sets[set] || '').split(' ').filter(Boolean).forEach((i) => scripts.add(touches.checks[+i]));
  // what names a file, and what names that in turn, until a check of the page is reached
  const follow = (file) => {
    const seen = new Set(), left = uses(file);
    for (const one of left) {
      if (seen.has(one) || one === 'run' || one === 'b') continue;
      seen.add(one);
      if (checked.has(one)) scripts.add(one);
      else left.push(...uses(one));
    }
    return seen.size;
  };
  for (const file of files) {
    if (STANDS.test(file.name)) return { all: `${file.name} may change any check` };
    if (QUIET.some((re) => re.test(file.name))) continue;
    const own = basename(file.name).replace(/\.(py|cjs)$/, ''), ofPage = /^(js|css)\/[\w.-]+\.(js|css)$/.test(file.name);
    const known = touches.files[file.name];
    if (ofPage && file.state !== 'M') {
      return { all: `${file.name} comes or goes` };   // a script can reach any page, and a style sheet dresses them all
    } else if (known) {
      add(t3(file.name) ? known.any : known.most);
      for (const name of functions(file.name)) {
        // the ground of a file, and :root with the colors and sizes every rule is written in, are read by all that use it
        if (!name || name === ':root') add(known.any);
        else if (Object.hasOwn(known.by, name)) add(known.by[name]);
        else unheard += 1;
      }
    } else if (ofPage) {
      // written since the checks were last listened to: a script is reached from the ones that name its object
      const near = file.name.startsWith('js/') && !t3(file.name) ? callers(file.name).filter((f) => touches.files[f]) : [];
      if (!near.length) return { all: `${file.name} is not in tests/touches.json` };
      near.forEach((f) => add(touches.files[f].most));
      unheard += 1;
    } else if (/^(tests|tools)\//.test(file.name) && checked.has(own)) {
      scripts.add(own);
    } else if (file.name === 'tests/b.sh' || file.name === 'tests/run.sh') {
      for (const line of diffOf(file.name)) {
        const named = file.name === 'tests/b.sh' ? /^ {4}([\w-]+)\) /.exec(line) : /^ {6}((?:[\w-]+ ?)+)\\?$/.exec(line);
        if (!named) return { all: `${file.name} changes more than its list of checks` };
        named[1].trim().split(/\s+/).forEach((n) => checks.add(n));
      }
    } else if (/^worker\//.test(file.name) && file.name !== 'worker/lrf-plan-sync.js') {
      follow(file.name.split('/').slice(0, 2).join('/'));   // the checks that run a service's own code, by its folder or its file; often none
    } else if (!/^(tests|tools)\//.test(file.name) || !follow(file.name)) {
      return { all: `${file.name} may change any check` };
    }
  }
  return { scripts, checks, unheard };
}

export function pick(parts, change, { names, run, touches }) {
  if (change.all) return { parts, only: '', why: `everything runs: ${change.all}` };
  const wanted = new Set(ALWAYS);
  for (const name of new Set(Object.values(run).flat())) {
    const script = names[name];
    const unheard = !touches.checks.includes(script);   // a check nobody has listened to
    if (!script || change.scripts.has(script) || change.checks.has(name) || unheard) wanted.add(name);
  }
  const kept = parts.filter((part) => part === 'node' || part === 'build' || (run[part] || []).some((name) => wanted.has(name)));
  const listed = new Set(parts.flatMap((part) => run[part] || []));
  const only = [...wanted].filter((name) => listed.has(name)).sort();
  return { parts: kept, only: only.join(' '), why: `${only.length} of ${listed.size} browser checks can be affected; main runs them all${change.unheard ? ` (${change.unheard} changed functions, rules or files that no check was heard using: tests/touches.mjs)` : ''}` };
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const [base, given, kit] = process.argv.slice(2);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const files = git('diff', '--no-renames', '--name-status', base, 'HEAD').split('\n').filter(Boolean).map((line) => ({ state: line[0], name: line.split('\t')[1] }));
  const diffOf = (file) => git('diff', '-U0', base, 'HEAD', '--', file).split('\n').filter((l) => /^[+-](?![+-]{2} )/.test(l)).map((l) => l.slice(1));
  const names = namesOf(text('tests/b.sh')), touches = JSON.parse(text('tests/touches.json'));
  const naming = (words, ...where) => {
    try {
      return git('grep', '-lwE', words, '--', ...where).split('\n').filter(Boolean);
    } catch { return []; /* git's way of saying that nothing was found */ }
  };
  const uses = (helper) => naming((helper.startsWith('worker/') ? helper : basename(helper).replace(/\.py$/, '')).replaceAll('.', '\\.'), 'tests/*.py', 'tests/*.mjs', 'tests/*.cjs', 'tools/*.py').map((f) => basename(f).replace(/\.\w+$/, ''));
  const callers = (file) => {
    const objects = [...text(file).matchAll(/\broot\.(LRF\w+)\s*=/g)].map((m) => m[1]);
    return objects.length ? naming(objects.join('|'), 'js/*.js').filter((f) => f !== file) : [];
  };
  const functions = (file) => changedIn({
    file, was: git('show', `${base}:${file}`), is: text(file),
    hunks: [...git('diff', '-U0', base, 'HEAD', '--', file).matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => [[+m[1], +(m[2] ?? 1)], [+m[3], +(m[4] ?? 1)]]),
  }, kit);
  const lists = [...text('.github/workflows/checks.yml').matchAll(/^\s*T3_(?:FIGURES|SAVING)='([\w|]+)'/gm)].map((m) => m[1]), t3 = (file) => new RegExp(`^js/(${lists.join('|')})\\.js$`).test(file);
  const change = files.length ? affected(files, { touches, names, diffOf, uses, callers, functions, t3 }) : { all: 'no change was found' };
  console.log(JSON.stringify(pick(JSON.parse(given), change, { names, run: partsOf(text('tests/run.sh')), touches })));
}
