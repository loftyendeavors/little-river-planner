/* The style sheets the planner loads, in the order index.html names them: css/app.css for the pages not yet built again, css/parts.css for
 * the bar and the shared parts, then a sheet for each new page (css/page-<name>.css), so that two pages built at once never edit one file.
 * css/fonts.css is written by the build and is not among them. A sheet on disk that index.html does not load stops the build. */
'use strict';
const fs = require('node:fs'), path = require('node:path');

module.exports = folder => {
  const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  const named = [...html.matchAll(/<link rel="stylesheet" href="(css\/[\w-]+\.css)">/g)].map(m => m[1]).filter(f => f !== 'css/fonts.css');
  const held = fs.readdirSync(path.join(folder, 'css')).filter(f => f.endsWith('.css') && f !== 'fonts.css').map(f => 'css/' + f);
  const loose = held.filter(f => !named.includes(f)), gone = named.filter(f => !held.includes(f));
  if (loose.length) throw new Error(`index.html does not load ${loose.join(', ')}`);
  if (gone.length) throw new Error(`index.html loads ${gone.join(', ')}, which is not in css/`);
  if (named[0] !== 'css/app.css' || named[1] !== 'css/parts.css') throw new Error('index.html loads css/app.css first and css/parts.css second');
  return named;
};
