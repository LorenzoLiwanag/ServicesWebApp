# Dumps swa_staging to %USERPROFILE%\.swa\backups\ and keeps the newest 14.
#   backup-staging.ps1             back up now
#   backup-staging.ps1 -Register   also (re)create the daily 03:00 Windows scheduled task
# Uses the restricted swa_staging user from staging.env; the password never goes on a command line or to the screen.
param([switch]$Register)
$ErrorActionPreference = "Stop"

$swa = Join-Path $env:USERPROFILE ".swa"
$backups = Join-Path $swa "backups"
$keep = 14

if ($Register) {
  $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  $trigger = New-ScheduledTaskTrigger -Daily -At 3:00am
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName "SWA-Staging-Backup" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  Write-Host "Scheduled task SWA-Staging-Backup registered (daily 03:00)."
}

$cfg = @{}
foreach ($line in Get-Content (Join-Path $swa "staging.env")) { if ($line -match "^\s*([A-Za-z_]+)=(.*)$") { $cfg[$Matches[1]] = $Matches[2].Trim() } }
if ($cfg["DB_NAME"] -ne "swa_staging" -or $cfg["DB_USER"] -ne "swa_staging") { throw "staging.env must use DB_NAME and DB_USER swa_staging." }

$mysqldump = (Get-Command mysqldump -ErrorAction SilentlyContinue).Source
if (-not $mysqldump) { $mysqldump = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" }
if (-not (Test-Path $mysqldump)) { throw "mysqldump not found." }

New-Item -ItemType Directory -Force -Path $backups | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$target = Join-Path $backups "swa_staging-$stamp.sql"
$partial = "$target.partial"

# The password goes in a temporary option file that only this user can read, deleted right after.
$cnf = Join-Path $env:TEMP "swa-backup-$PID.cnf"
try {
  Set-Content -Path $cnf -Value @("[client]", "user=swa_staging", "password=$($cfg['DB_PASSWORD'])", "host=$(if ($cfg['DB_HOST']) { $cfg['DB_HOST'] } else { 'localhost' })", "port=$(if ($cfg['DB_PORT']) { $cfg['DB_PORT'] } else { '3306' })")
  icacls $cnf /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
  & $mysqldump "--defaults-extra-file=$cnf" --single-transaction --routines --no-tablespaces --result-file=$partial swa_staging
  if ($LASTEXITCODE -ne 0) { throw "mysqldump failed (exit $LASTEXITCODE)." }
} catch {
  Remove-Item $partial -Force -ErrorAction SilentlyContinue
  throw
} finally {
  Remove-Item $cnf -Force -ErrorAction SilentlyContinue
}

# A good dump ends with "-- Dump completed"; only then does it become a backup.
if (-not (Select-String -Path $partial -Pattern "^-- Dump completed" -Quiet)) { Remove-Item $partial -Force; throw "Dump looks incomplete; discarded." }
Move-Item $partial $target

Get-ChildItem $backups -Filter "swa_staging-*.sql" | Sort-Object Name -Descending | Select-Object -Skip $keep | Remove-Item -Force
Write-Host ("Backup written: {0} ({1:N0} KB)" -f $target, ((Get-Item $target).Length / 1KB))
