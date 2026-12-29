# The planner's own check server

A rented Linux server that runs the repository's checks, so that a private repository pays GitHub almost nothing. Nothing here is
a secret. A registration token is typed on the server only: never into a chat, an issue or a file.

## What to rent

A Hetzner **AX42** dedicated server: 8 cores (16 threads), 64 GB of memory, two 512 GB disks; €99 a month plus €49 once, before
tax, as listed on December 28, 2026, in Germany or Finland (that the server is in Europe does not matter to the checks). Order it
with **Ubuntu 24.04**. Any server like it does: at least 16 threads and 64 GB, dedicated processors.

`setup.sh` starts one runner for each two threads, so 16 threads check 8 parts at a time and a full run should take about 25
minutes (an estimate until it has run). If runs time out or queue for hours, start fewer runners (`bash setup.sh 6`) or add a
second server.

Connect to it from your computer's terminal with `ssh root@` and the address Hetzner sends.

## Setting it up

In this order. Steps 1 and 3 to 5 are on GitHub, in the repository.

1. **Settings › Actions › General**, "Approval for running fork pull request workflows from contributors": choose **Require approval
   for all external contributors**. While the repository is public this keeps a stranger's pull request off the server: approve none.
2. On the server, as root:
   `curl -fsSLO https://raw.githubusercontent.com/loftyendeavors/little-river-planner/main/tools/runner/setup.sh && bash setup.sh`
   It takes about ten minutes, then asks for the token from **Settings › Actions › Runners › New self-hosted runner** (the long
   value after `--token`).
3. The runners show as **Idle** under Settings › Actions › Runners.
4. **Settings › Secrets and variables › Actions › Variables**: add `LRF_RUNNER` with the value `lrf`. The checks and the fault
   runs now run on the server. The jobs that hold a key or publish the site (the API reviewer, the builder, Pages) and the
   weekly look stay on GitHub's machines: about $20 to $30 a month at the pace of December 2026, $18 of it included in GitHub Pro.
5. **Actions › Checks › Run workflow** on `main`, and see it pass. Only then change the repository to private (it needs GitHub Pro
   to keep the live page).

A runner keeps its own folder from one job to the next, so only run code from your own accounts there: never approve a
stranger's workflow run.

## What changes while `LRF_RUNNER` is set

- `main` is checked five times a day, not after every merge. For an urgent fix (`[publish now]`, AGENTS.md §3), run Checks by hand on `main`.
- A push to a ready pull request runs the fast checks only. For the browser checks its change can affect, put `[full checks]` in
  the head commit's message; for every check, run Checks by hand on the branch. (Turning it to draft and back also works, but buys another API reading.)

## If the server stops

Delete the `LRF_RUNNER` variable: every job runs on GitHub's machines again, as before (paid once the repository is private, so keep the
Actions budget on). Running `setup.sh` again rebuilds the runners; it asks for a new token.
