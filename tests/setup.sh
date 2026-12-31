#!/bin/sh
# Makes the work folder the checks run in. Safe to run again: it rebuilds everything from the repository.
#   sh tests/setup.sh [commit of the build before]
# With no argument the build before is where this branch left main; on main itself, the commit before; with script changes
# not yet committed on main's own commit, that commit. LRF_BASE says it outright.
# Needs: node 22, npm, git, and python3 with playwright and pillow (pip install playwright pillow; no browser download: the
# checks use Chrome at /usr/bin/google-chrome).
set -e
. "$(dirname "$0")/env.sh"
mkdir -p "$W" "$APP/data" "$W/backup" "$SCRATCH" "$S"

# 1. the app folder: the code as it stands in the repository, and the made-up farm as its data
if [ ! -d "$FONTS/bricolage-grotesque" ] || [ ! -d "$SCRATCH/node_modules/esbuild" ]; then
  (cd "$SCRATCH" && npm i --no-audit --no-fund --silent @fontsource-variable/bricolage-grotesque@5.3.1 @fontsource-variable/instrument-sans@5.3.1 @fontsource-variable/jetbrains-mono@5.3.1 acorn esbuild@0.28.2 > /dev/null)
fi
# js/built.js and sw.js are written from the rest, here as when the site is published (tools/shared.cjs; never committed)
node "$REPO/tools/shared.cjs" "$REPO" "$FONTS" > "$W/shared.out" || { cat "$W/shared.out"; exit 1; }
LRF_LABEL=$(sed -n 's/^    label: "\([0-9][0-9.]*\)",$/\1/p' "$REPO/js/built.js" | head -1)
node "$REPO/tools/app_folder.cjs" "$REPO" "$APP" > /dev/null
cp "$FARM/plan.json" "$FARM/inventory.json" "$FARM/packs.json" "$FARM/plan-info.json" "$FARM/thumbs.json" "$FARM/farm-map.jpg" "$APP/data/"

# 2. the farm as a backup: a folder (plan.json, files/) and a zip the page loads
python3 -I "$T/farm/make_backup.py" "$FARM" "$W/backup" "$ZIP" > /dev/null

# 3. the scripts of the build before
BASE=${1:-${LRF_BASE:-}}
if [ -z "$BASE" ]; then
  HEADC=$(git -C "$REPO" rev-parse HEAD); MAINC=$(git -C "$REPO" merge-base HEAD origin/main 2> /dev/null || true)
  if [ -n "$MAINC" ] && [ "$MAINC" != "$HEADC" ]; then BASE=$MAINC                               # on a branch: where it left main
  elif git -C "$REPO" diff --quiet HEAD -- js; then BASE=HEAD~1                                  # on main itself: the commit before
  else BASE=HEAD; fi                                                                             # scripts changed and not committed yet
fi
PAGE="js css index.html sw.js manifest.webmanifest fonts icons readers"      # everything a browser is served
rm -rf "$W/old"; mkdir -p "$W/old"
if git -C "$REPO" rev-parse -q --verify "$BASE^{commit}" > /dev/null 2>&1; then
  # with it, what earlier builds said of themselves (tests/builds), where the build before has any: the file this build adds is its own
  # only what the build before holds: js/built.js and sw.js are written, not committed, so it may hold neither
  git -C "$REPO" archive "$BASE" $(git -C "$REPO" ls-tree --name-only "$BASE" -- $PAGE) | tar -x -C "$W/old"
  # and any other page standing at the root of the build before (privacy.html): the site serves every file it holds
  ROOTS=$(git -C "$REPO" ls-tree --name-only "$BASE" | grep -vxE '\..*|js|css|index\.html|sw\.js|manifest\.webmanifest|fonts|icons|tests|tools|worker|README\.md|DESIGN\.md|AGENTS\.md|CLAUDE\.md|CHANGELOG\.md|BASE' || true)
  if [ -n "$ROOTS" ]; then git -C "$REPO" archive "$BASE" $ROOTS | tar -x -C "$W/old"; fi
  git -C "$REPO" rev-parse "$BASE" > "$W/old/BASE"
  echo "build before: $BASE ($(git -C "$REPO" rev-parse --short "$BASE"))"
else
  # no history to read (a shallow copy): there is nothing to compare with. what_changed.cjs fails a line that says so.
  echo none > "$W/old/BASE"
  echo "build before: NOT FOUND ($BASE). Fetch more history: nothing can be proven about what this build changes."
fi

# The last build before Starting and nursery (0.84) is the compatibility reader for those fields.
mkdir -p "$W/pre-nursery"
git -C "$REPO" archive ade8ff903f4f2b7ea5135db5e5e35aea5cbf2b0a js/engine.js js/sowing.js js/nursery.js js/seedlib.js | tar -x -C "$W/pre-nursery"

# Read and write a current backup with the exact older release that could drop the last crop assumption.
mkdir -p "$W/weekly-0.112"
git -C "$REPO" archive 0f7cb8a46316a4111658829b58e10e7b15153019 $(git -C "$REPO" ls-tree --name-only 0f7cb8a46316a4111658829b58e10e7b15153019 -- $PAGE) | tar -x -C "$W/weekly-0.112"

# 4. typefaces for the built site, and the parser that compares two scripts
echo "work folder: $W   label: $LRF_LABEL   farm: $(python3 -I -c "import json,sys; print(json.load(open(sys.argv[1]))['counts'])" "$FARM/plan-info.json")"
