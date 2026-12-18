#!/bin/bash
# Starts Antigravity (the agy CLI, headless) on the owner's computer when its lane on GitHub has work, so nobody has to
# open the app or drive a browser tab to hand it the queue. What Antigravity then does is the /lrf-queue skill's business
# and AGENTS.md's (one item a run, to its next stopping point). Run every 10 minutes by launchd: tools/agy_queue_runner.plist.
#
# It starts nothing when the queue is empty, when a run is still going, when the working copy has uncommitted changes
# (someone is working in it), when the pause file exists, or when today's cap of runs is reached.
#
# Settings, all optional, from the environment:
#   LRF_REPO_DIR     the working copy Antigravity builds in (default: the folder above this script). A clone kept only
#                    for this runner is best, so it never shares a folder with the Antigravity app.
#   LRF_REPO         owner/name on GitHub (default loftyendeavors/little-river-planner)
#   LRF_MAX_RUNS     runs a day at most (default 6)
#   LRF_MAX_MINUTES  minutes one run may take before it is stopped (default 90)
#   LRF_AGY_ARGS     extra arguments for agy, split on spaces (for example a model or sandbox flag)
#   LRF_DRY_RUN=1    say what it would do and start nothing
# Pause it with:  touch "$HOME/.local/state/lrf-agy-runner/pause"   (remove the file to resume)
# Its log:        $HOME/.local/state/lrf-agy-runner/runner.log
#
# Written for the bash 3.2 that macOS ships: no associative arrays, no mapfile.

set -u
PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

here="$(cd "$(dirname "$0")" && pwd)"
repo_dir="${LRF_REPO_DIR:-$(dirname "$here")}"
repo="${LRF_REPO:-loftyendeavors/little-river-planner}"
max_runs="${LRF_MAX_RUNS:-6}"
max_minutes="${LRF_MAX_MINUTES:-90}"
dry_run="${LRF_DRY_RUN:-0}"

state="${XDG_STATE_HOME:-$HOME/.local/state}/lrf-agy-runner"
log="$state/runner.log"
lock="$state/lock"
mkdir -p "$state"

say() {
  echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >>"$log"
  if [ "$dry_run" = "1" ]; then
    echo "$*"
  fi
}

if [ -e "$state/pause" ]; then
  exit 0
fi

for tool in gh git; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    say "stopped: $tool is not on PATH"
    exit 1
  fi
done
if [ "$dry_run" != "1" ] && ! command -v agy >/dev/null 2>&1; then
  say "stopped: agy (the Antigravity CLI) is not on PATH"
  exit 1
fi

# One run at a time. A lock left by a run that died is cleared when its process is gone.
if ! mkdir "$lock" 2>/dev/null; then
  holder="$(cat "$lock/pid" 2>/dev/null || true)"
  if [ -n "$holder" ] && kill -0 "$holder" 2>/dev/null; then
    exit 0
  fi
  say "cleared a lock left by a run that is gone (pid ${holder:-unknown})"
  rm -rf "$lock"
  if ! mkdir "$lock" 2>/dev/null; then
    exit 0
  fi
fi
echo "$$" >"$lock/pid"
trap 'rm -rf "$lock"' EXIT

# Work waiting in Antigravity's lane: issues labelled lane:gemini that nobody may take are left out, and ready pull
# requests labelled review:gemini count too (the /lrf-queue skill reads those first).
lane_filter='[.[] | select(.pull_request == null)
  | select([.labels[].name] | (index("blocked:owner") or index("paused") or index("climate-module")) | not)] | length'
if ! issues="$(gh api "repos/$repo/issues?labels=lane:gemini&state=open&per_page=100" --jq "$lane_filter" 2>>"$log")"; then
  say "stopped: could not read the lane:gemini issues from GitHub"
  exit 1
fi
if ! reviews="$(gh api "repos/$repo/issues?labels=review:gemini&state=open&per_page=100" \
    --jq '[.[] | select(.pull_request != null)] | length' 2>>"$log")"; then
  say "stopped: could not read the review:gemini pull requests from GitHub"
  exit 1
fi
waiting=$((issues + reviews))
if [ "$waiting" -eq 0 ]; then
  if [ "$dry_run" = "1" ]; then
    echo "queue empty: nothing to start"
  fi
  exit 0
fi

if [ ! -d "$repo_dir/.git" ]; then
  say "stopped: $repo_dir is not a git working copy"
  exit 1
fi
if [ -n "$(git -C "$repo_dir" status --porcelain --untracked-files=no 2>/dev/null)" ]; then
  say "waiting: $repo_dir has uncommitted changes, so someone is working in it ($issues issues, $reviews readings queued)"
  exit 0
fi

today="$(date '+%Y-%m-%d')"
count_file="$state/runs-$today"
runs="$(cat "$count_file" 2>/dev/null || echo 0)"
if [ "$runs" -ge "$max_runs" ]; then
  say "waiting: today's cap of $max_runs runs is reached ($issues issues, $reviews readings queued)"
  exit 0
fi

prompt="Run the /lrf-queue skill: take the next item in your lane and work it to its next stopping point under AGENTS.md. \
Before you stop, write the state on the issue or pull request as /lrf-queue says."

if [ "$dry_run" = "1" ]; then
  say "would start agy in $repo_dir: $issues issues and $reviews readings queued, run $((runs + 1)) of $max_runs today"
  exit 0
fi

echo $((runs + 1)) >"$count_file"
find "$state" -name 'runs-*' ! -name "runs-$today" -delete 2>/dev/null
say "starting agy: $issues issues and $reviews readings queued, run $((runs + 1)) of $max_runs today"

cd "$repo_dir" || exit 1
# shellcheck disable=SC2086  # LRF_AGY_ARGS is split on spaces on purpose
agy -p "$prompt" ${LRF_AGY_ARGS:-} >>"$log" 2>&1 &
child=$!
rm -f "$state/timed-out"
(sleep $((max_minutes * 60)) && touch "$state/timed-out" && kill "$child" 2>/dev/null) &
watchdog=$!
wait "$child"
status=$?
kill "$watchdog" 2>/dev/null
if [ -e "$state/timed-out" ]; then
  rm -f "$state/timed-out"
  say "stopped agy after $max_minutes minutes; its issue keeps the lane label, so the next run picks it up"
else
  say "agy finished with status $status"
fi
exit 0
