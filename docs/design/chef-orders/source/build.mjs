// Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE.
// Writes the draft: node docs/design/chef-orders/source/build.mjs <a checkout of chef-link/stage-1, with npm ci run in chef/>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname, out = path.join(here, '..'), chef = path.join(path.resolve(process.argv[2]), 'chef');
const { build } = createRequire(chef + '/package.json')('esbuild');
const opts = { bundle: true, minify: true, format: 'iife', target: 'es2022', logLevel: 'warning', banner: { js: '/* Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE. */' } };
await build({ ...opts, entryPoints: [here + '/farm.js'], outfile: out + '/farm.js' });
const site = 'https://lrf-chef-link.thelittleriverfarmcapecod.workers.dev';
await build({ ...opts, stdin: { contents: `import ${JSON.stringify(here + '/chef.js')};import ${JSON.stringify(chef + '/src/app.tsx')};`, resolveDir: chef }, outfile: out + '/chef.js', plugins: [{ name: 'draft', setup(b) {
  b.onLoad({ filter: /return\.ts$/ }, () => ({ contents: "export async function resolveKitchen(){return {id:'draft',endpoint:'/api/draft',credentials:'omit',address:()=>({path:location.pathname,saved:async()=>true,remember:async()=>true,forget:async()=>{}})}}", loader: 'ts' }));
  b.onLoad({ filter: /src\/(app\.tsx|ordering\.js)$/ }, a => { let s = fs.readFileSync(a.path, 'utf8'); const n = s.length;
    s = s.replaceAll("'/photos/'+", `'${site}/photos/'+`).replace("files.set(p.id,'/'+p.file", `files.set(p.id,'${site}/'+p.file`);
    if (s.length === n) throw Error('Photo addresses not found in ' + a.path); return { contents: s, loader: a.path.endsWith('tsx') ? 'tsx' : 'js' }; });
} }] });
fs.writeFileSync(out + '/chef.css', fs.readFileSync(chef + '/src/chef.css', 'utf8').replace('url(/font.woff2)', 'url(../../../fonts/instrument-sans-latin-standard-normal.woff2)')); fs.copyFileSync(here + '/farm.css', out + '/farm.css');
