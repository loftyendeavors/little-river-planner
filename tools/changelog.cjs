#!/usr/bin/env node
/* CHANGELOG.md, written from the merged pull requests, newest merge first.
 *   node tools/changelog.cjs [N]       writes CHANGELOG.md with the last N merged pull requests (25 by default)
 *   node tools/changelog.cjs [N] --print    prints it and writes nothing
 * Needs the gh command, signed in. A pull request never edits CHANGELOG.md (two that did would conflict, and tools/take_main.cjs
 * leaves a conflict it does not own to be settled by hand): it is run on main as a step of closing a batch, and committed there
 * (AGENTS.md, "Batches"). Only merged pull requests count, ordered by when they merged. The version label is the one in the merge
 * commit's first line, "(0.120)" (the label is raised at the merge), or else the one in the title; the words are the title without them. Nothing else is read.
 */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const REPO = process.env.LRF_REPO_SLUG || 'loftyendeavors/little-river-planner';
const args = process.argv.slice(2), print = args.includes('--print');
const N = parseInt(args.find(a => /^\d+$/.test(a)) || '25', 10);
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VERSION = /\(\s*(\d+\.\d+)\s*\)/;

// the closed pull requests, newest update first: a merged one was updated when it merged or later, so reading until N merged ones
// are in hand and a page past them is all that is needed; every page is read, which is cheap
const pulls = [];
for (let page = 1; page <= 10; page++) {
  const batch = JSON.parse(gh('api', `repos/${REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`));
  pulls.push(...batch.filter(p => p.merged_at));
  if (batch.length < 100 || pulls.length >= N + 30) break;   // a margin for one updated after it merged
}
pulls.sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at));
const rows = pulls.slice(0, N).map(p => {
  // the label main shipped is the one in the merge commit's first line (the label is raised at the merge); the title's is the fallback
  let version;
  if (p.merge_commit_sha) {
    try { version = ((gh('api', `repos/${REPO}/commits/${p.merge_commit_sha}`, '--jq', '.commit.message').split('\n')[0]).match(VERSION) || [])[1]; } catch (e) { /* no commit to read */ }
  }
  if (!version) version = (p.title.match(VERSION) || p.title.match(/^(\d+\.\d+):/) || [])[1];
  const words = p.title.replace(VERSION, '').replace(/^\d+\.\d+:\s*/, '').replace(/\s*\(#\d+\)\s*$/, '').replace(/\s+([,.:;])/g, '$1').replace(/\s{2,}/g, ' ').replace(/[\s:,]+$/, '').trim();
  const d = new Date(p.merged_at);
  return `| ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} | ${version || ''} | ${words.replace(/\|/g, '/')} | #${p.number} |`;
});
const first = new Date(pulls[0].merged_at);
const out = `# Changelog

What merged into \`main\`, newest merge first: one line for each of the last ${N} merged pull requests, with the build's version label
where the title or the merge commit gives one. **Written by \`node tools/changelog.cjs\`, never by hand and never in a pull request**
(two that edited it would conflict): it is run on main as a step of closing a batch (AGENTS.md, "Batches") and committed there.
A build's own words for the grower are in its file under \`tests/builds\` ("What changed" in the app). Dates are UTC; last merge
${first.toISOString().slice(0, 10)}.

| Date | Version | What changed | PR |
|---|---|---|---|
${rows.join('\n')}
`;
if (print) process.stdout.write(out);
else { fs.writeFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), out); console.log(`CHANGELOG.md written: ${rows.length} pull requests, #${pulls[0].number} to #${pulls[Math.min(N, pulls.length) - 1].number}`); }
