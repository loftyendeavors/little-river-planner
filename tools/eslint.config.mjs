// The linter's rules for the planner's scripts. Run by .github/workflows/checks.yml (the job "lint") in every run but a push to a branch with a pull request open, whose own run has it, and by hand:
//   npm install --no-save --no-package-lock eslint@9.39.5 @eslint/js@9.39.5 globals@16.5.0
//   npx eslint -c tools/eslint.config.mjs js worker
// It reads the code and runs none of it, so it answers in seconds for a kind of slip the browser checks only meet by luck: a name
// used and never made, a key written twice, a branch that cannot be reached, a comparison that is always true.
// An error fails the run. A warning (a name made and never used) is listed and fails nothing.
import js from '@eslint/js';
import globals from 'globals';
import fs from 'node:fs';

// Each script hangs one object on the window (LRFApp, LRFEngine, …) and the others read it. They are gathered from the scripts
// themselves, so a new script needs no line here, and a name that no script makes is still caught.
const own = {};
for (const file of fs.readdirSync('js')) {
  for (const name of fs.readFileSync(`js/${file}`, 'utf8').match(/\b(?:window|self|globalThis|root)\.(LRF[A-Za-z]+)\s*=/g) || []) own[name.replace(/^.*\.(LRF[A-Za-z]+).*$/, '$1')] = 'writable';
}

// Existing files written before max-statements-per-line was enforced stay warning-only so already-merged code passes lint (#797).
// Any newly created file (and every already-clean file) under js/ or worker/ gets 'error' from the base rule below.
const LEGACY_MULTI_STATEMENT_FILES = [
  'js/advicelog.js', 'js/ahead.js', 'js/app.js', 'js/appassume.js', 'js/appplace.js', 'js/appsave.js',
  'js/appwork.js', 'js/audit.js', 'js/backupui.js', 'js/bench.js', 'js/card.js', 'js/changes.js',
  'js/chefinbox.js', 'js/chefsnap.js', 'js/climate.js', 'js/climateboard.js',
  'js/climatesetup.js', 'js/climatehand.js', 'js/climateseason.js', 'js/climateset.js', 'js/climateview.js', 'js/cropcheck.js',
  'js/cropdata.js', 'js/cropfeed.js', 'js/cropfeedview.js', 'js/croptargets.js', 'js/cropview.js', 'js/dosatrons.js', 'js/dosatronview.js', 'js/drag.js',
  'js/engine.js', 'js/equipment.js', 'js/farmcore.js', 'js/farmdates.js', 'js/features.js',
  'js/find.js', 'js/folder.js', 'js/forecast.js', 'js/guide.js',
  'js/harvestview.js', 'js/housecontrols.js', 'js/hydrawise.js', 'js/invite.js', 'js/kept.js',
  'js/library.js', 'js/main.js', 'js/map.js', 'js/mapedit.js', 'js/mapgeo.js', 'js/maplens.js',
  'js/merge.js', 'js/nursery.js', 'js/nurserysheet.js', 'js/nurseryweek.js', 'js/openings.js', 'js/orders.js', 'js/panels.js', 'js/planio.js',
  'js/planshape.js', 'js/rails.js', 'js/season.js', 'js/seedcard.js', 'js/seedlib.js', 'js/seedorders.js', 'js/seedpage.js', 'js/seedphone.js', 'js/seeds.js',
  'js/series.js', 'js/snapshots.js', 'js/sowing.js', 'js/sowview.js', 'js/store.js', 'js/succession.js',
  'js/successions.js', 'js/swap.js', 'js/sync.js', 'js/things.js', 'js/thumbs.js', 'js/timeline.js',
  'js/traymap.js', 'js/traymapview.js', 'js/trays.js', 'js/traysview.js', 'js/ui.js', 'js/waterfeed.js',
  'js/waterview.js', 'js/week.js', 'worker/lrf-order-import.js', 'worker/lrf-plan-sync.js',
  'worker/lrf-variety-fetch.js', 'worker/orders/service.mjs',
];

export default [
  // not written here: the variety reader is built by tools/build_reader.cjs from tools/reader, and zip.js is a library
  { ignores: ['js/reader.js', 'js/zip.js'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser, ...globals.serviceworker, ...own, module: 'readonly', require: 'readonly' } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'array-callback-return': 'error',
      'no-unreachable-loop': 'error',
      'no-constant-binary-expression': 'error',
      'no-self-compare': 'error',
      'max-statements-per-line': ['error', { max: 1 }],
    },
  },
  // The Cloudflare Workers and their order modules use imports and exports. Reading them as page scripts fails during parsing,
  // so they were not read at all. They run in a worker, with no window and none of the planner's own objects.
  { files: ['worker/**/*.js', 'worker/**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.serviceworker } } },
  { files: LEGACY_MULTI_STATEMENT_FILES, rules: { 'max-statements-per-line': ['warn', { max: 1 }] } },
];
