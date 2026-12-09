# Full backup of the live TiDB database swa_live to %USERPROFILE%\.swa\backups\, newest 14 kept.
#   backup-live.ps1                              back up now, login from tidb.env
#   backup-live.ps1 -EnvFile tidb-backup.env     use another login file in %USERPROFILE%\.swa\
#   backup-live.ps1 -RestoreFile <dump> -RestoreTo <db>_test
#                                                load a dump into the LOCAL MySQL (login from test-db.env) and print row counts
#   backup-live.ps1 -Register -EnvFile tidb-backup.env
#                                                register the Windows task SWA-Live-Backup (daily 03:00 and at logon, runs as you while you are logged in) and exit
#   -IfOlderThanHours N                          skip the run if the newest dump is younger than N hours (the task uses 20, so logons don't push old dumps out)
# The dump holds password hashes and payment proofs: it stays under %USERPROFILE%\.swa\backups\, never in the repo.
# Only reads swa_live. TLS is verified (certificate chain and host name). Passwords go in a private temp option file, never on a command line or screen.
param(
  [string]$EnvFile = "tidb.env",
  [int]$Keep = 14,
  [switch]$Register,
  [int]$IfOlderThanHours = 0,
  [string]$RestoreFile,
  [string]$RestoreTo
)
$ErrorActionPreference = "Stop"
$Live = "swa_live"   # the only database this script will dump

$swa = Join-Path $env:USERPROFILE ".swa"
$backups = Join-Path $swa "backups"

function Find-Tool($name) {
  $p = (Get-Command $name -ErrorAction SilentlyContinue).Source
  if (-not $p) { $p = "C:\Program Files\MySQL\MySQL Server 8.0\bin\$name.exe" }
  if (-not (Test-Path $p)) { throw "$name not found." }
  $p
}
function Read-EnvFile($path) {
  if (-not (Test-Path $path)) { throw "Login file not found: $path" }
  $h = @{}
  foreach ($line in Get-Content $path) { if ($line -match "^\s*([A-Za-z_]+)=(.*)$") { $h[$Matches[1]] = $Matches[2].Trim() } }
  $h
}
# Option file only this user can read; the caller deletes it.
function New-Cnf($user, $pass, $dbHost, $port, $caFile) {
  $cnf = Join-Path $env:TEMP ("swa-live-{0}-{1}.cnf" -f $PID, [guid]::NewGuid().ToString("N").Substring(0, 8))
  $q = '"' + ($pass -replace '\\', '\\' -replace '"', '\"') + '"'
  $lines = @("[client]", "user=$user", "password=$q", "host=$dbHost", "port=$port", "default-character-set=utf8mb4")
  if ($caFile) { $lines += @("ssl-mode=VERIFY_IDENTITY", "ssl-ca=$($caFile -replace '\\', '/')") }
  Set-Content -Path $cnf -Value $lines
  icacls $cnf /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
  $cnf
}
# One "table<TAB>rows" line per table, sorted.
function Get-Counts($mysql, $cnf, $db) {
  $tables = & $mysql "--defaults-extra-file=$cnf" -N -B -e "SHOW FULL TABLES WHERE Table_type='BASE TABLE'" $db
  if ($LASTEXITCODE -ne 0) { throw "Could not list tables of $db." }
  $names = @($tables | ForEach-Object { ($_ -split "`t")[0] } | Where-Object { $_ })
  if (-not $names) { throw "$db has no tables." }
  $sql = ($names | Sort-Object | ForEach-Object { "SELECT '$_', COUNT(*) FROM ``$_``" }) -join " UNION ALL "
  $out = & $mysql "--defaults-extra-file=$cnf" -N -B -e $sql $db
  if ($LASTEXITCODE -ne 0) { throw "Could not count rows of $db." }
  @($out | Sort-Object)
}

if ($Keep -lt 1) { throw "-Keep must be at least 1 (a run must never delete the dump it just wrote)." }

if ($Register) {
  # Runs as the current user, only while that user is logged in (no stored password). Daily 03:00 plus at logon;
  # StartWhenAvailable runs a missed 03:00 as soon as the PC is back. If the PC is off all day, that day has no dump.
  $cfg = Read-EnvFile (Join-Path $swa $EnvFile)
  foreach ($k in "TIDB_HOST", "TIDB_USER", "TIDB_PASSWORD") { if (-not $cfg[$k]) { throw "$EnvFile is missing $k." } }
  $arg = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -EnvFile $EnvFile -IfOlderThanHours 20"
  $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $arg
  $user = "$env:USERDOMAIN\$env:USERNAME"
  $triggers = @((New-ScheduledTaskTrigger -Daily -At 3:00am), (New-ScheduledTaskTrigger -AtLogOn -User $user))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName "SWA-Live-Backup" -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Force | Out-Null
  Write-Host "Scheduled task SWA-Live-Backup registered (daily 03:00 and at logon, login file $EnvFile, as $user while logged in)."
  return
}

$mysql = Find-Tool "mysql"

# ---- Restore check: local MySQL only, database name must end in _test ----
if ($RestoreFile -or $RestoreTo) {
  if (-not ($RestoreFile -and $RestoreTo)) { throw "-RestoreFile and -RestoreTo go together." }
  if ($RestoreTo -notmatch '^[A-Za-z0-9_]+_test$') { throw "Restore target must be a database whose name ends in _test." }
  if (-not (Test-Path $RestoreFile)) { throw "Dump not found: $RestoreFile" }
  $t = Read-EnvFile (Join-Path $swa "test-db.env")
  if (@("localhost", "127.0.0.1") -notcontains $t["TEST_DB_HOST"]) { throw "Restore goes only to the local MySQL." }
  $cnf = New-Cnf $t["TEST_DB_USER"] $t["TEST_DB_PASSWORD"] $t["TEST_DB_HOST"] $(if ($t["TEST_DB_PORT"]) { $t["TEST_DB_PORT"] } else { "3306" }) $null
  try {
    & $mysql "--defaults-extra-file=$cnf" -e "DROP DATABASE IF EXISTS ``$RestoreTo``; CREATE DATABASE ``$RestoreTo`` CHARACTER SET utf8mb4"
    if ($LASTEXITCODE -ne 0) { throw "Could not create $RestoreTo." }
    & $mysql "--defaults-extra-file=$cnf" $RestoreTo -e ("source " + ($RestoreFile -replace '\\', '/'))
    if ($LASTEXITCODE -ne 0) { throw "Restore failed." }
    Get-Counts $mysql $cnf $RestoreTo
  } finally { Remove-Item $cnf -Force -ErrorAction SilentlyContinue }
  return
}

# ---- Backup ----
$cfg = Read-EnvFile (Join-Path $swa $EnvFile)
foreach ($k in "TIDB_HOST", "TIDB_USER", "TIDB_PASSWORD") { if (-not $cfg[$k]) { throw "$EnvFile is missing $k." } }
$port = if ($cfg["TIDB_PORT"]) { $cfg["TIDB_PORT"] } else { "4000" }
$mysqldump = Find-Tool "mysqldump"

New-Item -ItemType Directory -Force -Path $backups | Out-Null
if ($IfOlderThanHours -gt 0) {
  $newest = Get-ChildItem $backups -Filter "$Live-*.sql" | Sort-Object Name -Descending | Select-Object -First 1
  if ($newest -and $newest.LastWriteTime -gt (Get-Date).AddHours(-$IfOlderThanHours)) {
    Write-Host ("Skipped: newest dump {0} is younger than {1} h." -f $newest.Name, $IfOlderThanHours); return
  }
}
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$target = Join-Path $backups "$Live-$stamp.sql"
$partial = "$target.partial"
$countsFile = Join-Path $backups "$Live-$stamp.counts.txt"

# Verified TLS needs a CA file; use Node's built-in public roots (the same trust the app uses with DB_SSL=true).
$ca = Join-Path $env:TEMP ("swa-live-ca-{0}.pem" -f $PID)
$cnf = $null
try {
  node -e "require('fs').writeFileSync(process.argv[1], require('tls').rootCertificates.join('\n'))" $ca
  if ($LASTEXITCODE -ne 0) { throw "Could not write the CA file (is node on PATH?)." }
  $cnf = New-Cnf $cfg["TIDB_USER"] $cfg["TIDB_PASSWORD"] $cfg["TIDB_HOST"] $port $ca

  # Row counts before and after the dump: if they match, they are the counts of the dump's snapshot too.
  $before = Get-Counts $mysql $cnf $Live
  # --hex-blob keeps payment proofs (binary) intact. No --single-transaction: it issues SAVEPOINT, which TiDB lacks
  # (error 1305), so tables are read one after another; the before/after counts show whether anything moved.
  & $mysqldump "--defaults-extra-file=$cnf" --skip-lock-tables --no-tablespaces --hex-blob --set-gtid-purged=OFF --column-statistics=0 --result-file=$partial $Live
  if ($LASTEXITCODE -ne 0) { throw "mysqldump failed (exit $LASTEXITCODE)." }
  $after = Get-Counts $mysql $cnf $Live
} catch {
  Remove-Item $partial -Force -ErrorAction SilentlyContinue
  throw
} finally {
  if ($cnf) { Remove-Item $cnf -Force -ErrorAction SilentlyContinue }
  Remove-Item $ca -Force -ErrorAction SilentlyContinue
}

if (-not (Select-String -Path $partial -Pattern "^-- Dump completed" -Quiet)) { Remove-Item $partial -Force; throw "Dump looks incomplete; discarded." }
Move-Item $partial $target
$same = -not (Compare-Object $before $after)
$lines = @("# swa_live row counts at backup $stamp (before and after the dump " + $(if ($same) { "were identical" } else { "DIFFER: rows changed during the dump" }) + ")") + $before
Set-Content -Path $countsFile -Value $lines

# Keep the newest $Keep backups (and their counts files).
Get-ChildItem $backups -Filter "$Live-*.sql" | Sort-Object Name -Descending | Select-Object -Skip $Keep | ForEach-Object {
  Remove-Item $_.FullName -Force
  Remove-Item ($_.FullName -replace '\.sql$', '.counts.txt') -Force -ErrorAction SilentlyContinue
}

$tableCount = @($before).Count
Write-Host ("Backup written: {0} ({1:N0} KB), {2} tables, counts {3}." -f $target, ((Get-Item $target).Length / 1KB), $tableCount, $(if ($same) { "stable during dump" } else { "CHANGED during dump" }))
$before | ForEach-Object { Write-Host ("  " + ($_ -replace "`t", "  ")) }
