// The glossary (docs/glossary.md): no user-facing string holds a retired word. Without a browser.
//   node tests/glossary_test.cjs <the repository>
// User-facing: a quoted string or template in js/ (comments are cut out first), and the text of index.html without its
// comments. Tests, names in code and the stored plan are not read.
const fs = require('fs'), path = require('path');
const REPO = path.resolve(process.argv[2] || '.');
const results = [], failed = [];
const check = (name, ok, detail) => { results.push(name); if (!ok) failed.push(detail === undefined ? name : { name, detail }); };
process.on('exit', () => console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed })));

// retired word (a regular expression, read on lower case with the curly apostrophe made straight) -> say instead
const RETIRED = [
  [/season's worth/, 'projected revenue'],
  [/expected revenue/, 'projected revenue'],
  [/shared heated/, 'Heated greenhouse benches'],
  [/farm's own table/, 'personal use'],
  [/\bassumptions (list|page|view|tab)\b|\b(on|under|from) assumptions\b|assumptions ›/, 'Crop data'],
];
// An occurrence that may stay: [file, the text of its line]. A held-open pull request's file goes here with a pointer to #340,
// and comes out when it is changed; an entry that matches nothing fails, so none outlasts its use.
const ALLOW = [
  ['js/trays.js', "POOL_NAME_BEFORE = 'Shared heated space'"],   // the name an older plan may still hold, found and renamed; never shown
];

// the code of a script with its comments taken out, line by line (a line keeps its number)
const uncomment = text => {
  let out = '', q = null, i = 0;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === q) q = null;
      else if (c === '\n' && q !== '`') q = null;
    } else if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    else if (c === '/' && n === '*') { const e = text.indexOf('*/', i + 2), end = e < 0 ? text.length : e + 2; out += text.slice(i, end).replace(/[^\n]/g, ''); i = end; continue; }
    else { if (c === '"' || c === "'" || c === '`') q = c; out += c; }
    i++;
  }
  return out;
};
const sources = [];
for (const f of fs.readdirSync(path.join(REPO, 'js')).filter(f => f.endsWith('.js') && !['built.js', 'pwa.js', 'reader.js'].includes(f)))
  sources.push([`js/${f}`, uncomment(fs.readFileSync(path.join(REPO, 'js', f), 'utf8'))]);
sources.push(['index.html', fs.readFileSync(path.join(REPO, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ''))]);

const used = new Set(), found = [];
for (const [file, code] of sources) {
  code.split('\n').forEach((line, k) => {
    const low = line.toLowerCase().replace(/[’‘]/g, "'");
    for (const [re, say] of RETIRED) {
      if (!re.test(low)) continue;
      const allowed = ALLOW.findIndex(([f, t]) => f === file && line.includes(t));
      if (allowed >= 0) used.add(allowed);
      else found.push(`${file}:${k + 1} says "${low.match(re)[0]}": say "${say}" (docs/glossary.md)`);
    }
  });
}
check('no user-facing string holds a retired word', found.length === 0, found);
ALLOW.forEach((a, i) => check(`allowed use still there: ${a[0]}`, used.has(i), `${a[0]}: "${a[1]}" matches nothing; take it out of ALLOW`));
check('the check reads the scripts', sources.length > 40, 'no scripts read');
