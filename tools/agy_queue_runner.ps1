<#
  Starts Antigravity (the agy CLI, headless) on the owner's Windows PC when its lane on GitHub has work, so nobody has to
  open the app or drive a browser tab to hand it the queue. What Antigravity then does is the /lrf-queue skill's business
  and AGENTS.md's (one item a run, to its next stopping point). Task Scheduler runs it every 10 minutes while the owner is
  signed in; set that up once with -Install.

  It starts nothing when the queue is empty, when a run is still going, when the working copy has uncommitted changes
  (someone is working in it), when the pause file exists, or when today's cap of runs is reached.

  Usage, from the working copy kept only for this runner (so it never shares a folder with the Antigravity app):
    powershell -NoProfile -ExecutionPolicy Bypass -File tools\agy_queue_runner.ps1 -DryRun      say what it would do
    powershell -NoProfile -ExecutionPolicy Bypass -File tools\agy_queue_runner.ps1 -Install     run every 10 minutes
    powershell -NoProfile -ExecutionPolicy Bypass -File tools\agy_queue_runner.ps1 -Uninstall   stop running it
  Pause:  create the file %LOCALAPPDATA%\lrf-agy-runner\pause (delete it to resume)
  Log:    %LOCALAPPDATA%\lrf-agy-runner\runner.log

  Written for Windows PowerShell 5.1, which every Windows 10 and 11 PC has: no ternary, no ??, no && between commands.
#>
param(
  [string]$RepoDir = (Split-Path -Parent $PSScriptRoot),
  [string]$Repo = 'loftyendeavors/little-river-planner',
  [int]$MaxRuns = 6,
  [int]$MaxMinutes = 90,
  [string]$AgyArgs = '',
  [switch]$DryRun,
  [switch]$Install,
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$taskName = 'LRF Antigravity queue'
$state = Join-Path $env:LOCALAPPDATA 'lrf-agy-runner'
$log = Join-Path $state 'runner.log'
$lock = Join-Path $state 'lock'
New-Item -ItemType Directory -Force -Path $state | Out-Null

function Say([string]$text) {
  $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $text
  Add-Content -Path $log -Value $line -Encoding UTF8
  if ($DryRun -or $Install -or $Uninstall) { Write-Output $text }
}

if ($Uninstall) {
  if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Say "removed the scheduled task '$taskName'"
  } else {
    Say "no scheduled task '$taskName' to remove"
  }
  exit 0
}

if ($Install) {
  $script = $MyInvocation.MyCommand.Path
  $argLine = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '" -RepoDir "' + $RepoDir + '"'
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argLine -WorkingDirectory $RepoDir
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)
  # Only while the owner is signed in: gh and agy read their sign-ins from his Windows account.
  $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive
  # The script stops a long run itself; Task Scheduler's own limit is a backstop, and a second start waits for the first.
  $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes ($MaxMinutes + 15)) -StartWhenAvailable
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
  Say "installed '$taskName': every 10 minutes while you are signed in, working in $RepoDir"
  exit 0
}

if (Test-Path (Join-Path $state 'pause')) { exit 0 }

foreach ($tool in @('gh', 'git')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { Say "stopped: $tool is not on PATH"; exit 1 }
}
$agy = Get-Command agy -ErrorAction SilentlyContinue
if (-not $DryRun -and -not $agy) { Say 'stopped: agy (the Antigravity CLI) is not on PATH'; exit 1 }

# One run at a time. A lock left by a run that died is cleared when its process is gone.
if (Test-Path $lock) {
  $holder = Get-Content (Join-Path $lock 'pid') -ErrorAction SilentlyContinue
  if ($holder -and (Get-Process -Id ([int]$holder) -ErrorAction SilentlyContinue)) { exit 0 }
  Say "cleared a lock left by a run that is gone (pid $holder)"
  Remove-Item -Recurse -Force $lock
}
New-Item -ItemType Directory -Path $lock | Out-Null
Set-Content -Path (Join-Path $lock 'pid') -Value $PID

try {
  # Work waiting in Antigravity's lane: issues labelled lane:gemini that nobody may take are left out, and ready pull
  # requests labelled review:gemini count too (the /lrf-queue skill reads those first).
  $laneFilter = '[.[] | select(.pull_request == null) | select([.labels[].name] | (index("blocked:owner") or index("paused") or index("climate-module")) | not)] | length'
  $issues = & gh api "repos/$Repo/issues?labels=lane:gemini&state=open&per_page=100" --jq $laneFilter
  if ($LASTEXITCODE -ne 0) { Say 'stopped: could not read the lane:gemini issues from GitHub'; exit 1 }
  $reviews = & gh api "repos/$Repo/issues?labels=review:gemini&state=open&per_page=100" --jq '[.[] | select(.pull_request != null)] | length'
  if ($LASTEXITCODE -ne 0) { Say 'stopped: could not read the review:gemini pull requests from GitHub'; exit 1 }
  $issues = [int]$issues
  $reviews = [int]$reviews
  if (($issues + $reviews) -eq 0) {
    if ($DryRun) { Write-Output 'queue empty: nothing to start' }
    exit 0
  }

  if (-not (Test-Path (Join-Path $RepoDir '.git'))) { Say "stopped: $RepoDir is not a git working copy"; exit 1 }
  $dirty = & git -C $RepoDir status --porcelain --untracked-files=no
  if ($dirty) {
    Say "waiting: $RepoDir has uncommitted changes, so someone is working in it ($issues issues, $reviews readings queued)"
    exit 0
  }

  $today = Get-Date -Format 'yyyy-MM-dd'
  $countFile = Join-Path $state "runs-$today"
  $runs = 0
  if (Test-Path $countFile) { $runs = [int](Get-Content $countFile) }
  if ($runs -ge $MaxRuns) {
    Say "waiting: today's cap of $MaxRuns runs is reached ($issues issues, $reviews readings queued)"
    exit 0
  }

  $prompt = 'Run the /lrf-queue skill: take the next item in your lane and work it to its next stopping point under AGENTS.md. Before you stop, write the state on the issue or pull request as /lrf-queue says.'
  if ($DryRun) {
    Say ("would start agy in $RepoDir`: $issues issues and $reviews readings queued, run " + ($runs + 1) + " of $MaxRuns today")
    exit 0
  }

  Set-Content -Path $countFile -Value ($runs + 1)
  Get-ChildItem -Path $state -Filter 'runs-*' | Where-Object { $_.Name -ne "runs-$today" } | Remove-Item -Force
  Say ("starting agy: $issues issues and $reviews readings queued, run " + ($runs + 1) + " of $MaxRuns today")

  # The prompt goes in quotes as one argument; the CLI's own output goes to a log of this run.
  $argList = @('-p', '"' + $prompt + '"')
  if ($AgyArgs) { $argList += $AgyArgs.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries) }
  $out = Join-Path $state 'agy-last-run.log'
  $err = Join-Path $state 'agy-last-run.err.log'
  $proc = Start-Process -FilePath $agy.Source -ArgumentList $argList -WorkingDirectory $RepoDir -NoNewWindow -PassThru `
    -RedirectStandardOutput $out -RedirectStandardError $err
  if ($proc.WaitForExit($MaxMinutes * 60 * 1000)) {
    Say ('agy finished with status ' + $proc.ExitCode)
  } else {
    # Stop agy and everything it started (git, node), so nothing is left holding the working copy.
    & taskkill.exe /PID $proc.Id /T /F | Out-Null
    Say "stopped agy after $MaxMinutes minutes; its issue keeps the lane label, so the next run picks it up"
  }
} finally {
  Remove-Item -Recurse -Force $lock -ErrorAction SilentlyContinue
}
exit 0
