# Builds the frontend, starts the backend and a Cloudflare quick tunnel (both detached),
# and writes the public URL to %USERPROFILE%\.swa\live-url.txt.
# Needs: %USERPROFILE%\.swa\staging.env (see README.md), Node, cloudflared.
# Fails closed: the tunnel only opens after our own backend answers on its own port.
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$web = Join-Path $repo "services-web-app"
$backend = Join-Path $repo "Backend"
$swa = Join-Path $env:USERPROFILE ".swa"
$envFile = Join-Path $swa "staging.env"
$logs = Join-Path $swa "logs"
$port = if ($env:LIVE_PORT) { $env:LIVE_PORT } else { "3100" }

# --- Preflight -------------------------------------------------------------------------
if (-not (Test-Path $envFile)) { throw "Missing $envFile. See deploy\local-tunnel\README.md." }
if ($port -eq "3000") { throw "Port 3000 is the dev backend. Use another LIVE_PORT." }
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  # Our own previous run is stopped below; anything else on the port is not ours.
  & (Join-Path $PSScriptRoot "stop-live.ps1")
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "Port $port is in use by another program." }
}
$cfg = @{}
foreach ($line in Get-Content $envFile) { if ($line -match "^\s*([A-Za-z_]+)=(.*)$") { $cfg[$Matches[1]] = $Matches[2].Trim() } }
if ($cfg["DB_NAME"] -ne "swa_staging") { throw "DB_NAME in staging.env must be exactly swa_staging (never the dev database)." }
if ($cfg["DB_USER"] -ne "swa_staging") { throw "DB_USER in staging.env must be the restricted user swa_staging." }
if ($cfg["NODE_ENV"] -ne "production" -or $cfg["EMAIL_DEV_MODE"] -ne "true") { throw "staging.env needs NODE_ENV=production and EMAIL_DEV_MODE=true." }

New-Item -ItemType Directory -Force -Path $logs | Out-Null
$node = (Get-Command node -ErrorAction Stop).Source
$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cloudflared) { $cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe" }
if (-not (Test-Path $cloudflared)) { throw "cloudflared not found. Run: winget install --id Cloudflare.cloudflared" }

& (Join-Path $PSScriptRoot "stop-live.ps1")

# --- 1. Build the frontend for one origin ----------------------------------------------
if (-not (Test-Path (Join-Path $web "node_modules"))) { Push-Location $web; try { npm ci } finally { Pop-Location } }
if (-not (Test-Path (Join-Path $backend "node_modules"))) { Push-Location $backend; try { npm ci } finally { Pop-Location } }
# A file, because PowerShell cannot set an environment variable to an empty string.
$prodEnv = Join-Path $web ".env.production.local"
Set-Content -Path $prodEnv -Value @(
  "REACT_APP_API_BASE_URL=",
  "REACT_APP_GCASH_NAME=TEST SITE - DO NOT PAY",
  "REACT_APP_GCASH_NUMBER=NOT A REAL NUMBER",
  "GENERATE_SOURCEMAP=false"
)
Push-Location $web
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
  Pop-Location
  Remove-Item $prodEnv -ErrorAction SilentlyContinue
}

# Starts a command line detached from this session, so it survives the session ending.
function Start-Detached($commandLine, $dir) {
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $commandLine; CurrentDirectory = $dir }
  if ($r.ReturnValue -ne 0) { throw "Could not start: $commandLine" }
  return $r.ProcessId
}
function Wait-Health($healthUrl, $seconds) {
  for ($i = 0; $i -lt $seconds; $i++) {
    try { if ((Invoke-WebRequest -UseBasicParsing -Uri $healthUrl -TimeoutSec 5).StatusCode -eq 200) { return $true } } catch { }
    Start-Sleep -Seconds 1
  }
  return $false
}
$pidFile = Join-Path $swa "live.pids.json"
$pids = @{}

# --- 2. Backend on loopback only, then prove it is up before any tunnel ----------------
# --env-file loads staging.env, so a stray Backend\.env cannot override it.
$backendLog = Join-Path $logs "backend.log"
$pids.backend = Start-Detached "cmd.exe /c `"set HOST=127.0.0.1&& set PORT=$port&& `"$node`" --env-file=`"$envFile`" server.js >> `"$backendLog`" 2>&1`"" $backend
$pids | ConvertTo-Json | Set-Content $pidFile
if (-not (Wait-Health "http://127.0.0.1:$port/api/health" 40)) { throw "Backend did not start on port $port. See $backendLog. No tunnel was opened." }

# --- 3. No seeded accounts (their passwords are in git history) ------------------------
Push-Location $backend
try {
  & $node --env-file=$envFile (Join-Path $PSScriptRoot "check-no-seeded-users.mjs")
  if ($LASTEXITCODE -ne 0) { throw "Seeded accounts exist in swa_staging. No tunnel was opened." }
} finally { Pop-Location }

# --- 4. Tunnel -------------------------------------------------------------------------
$tunnelLog = Join-Path $logs "tunnel.log"
Remove-Item $tunnelLog -ErrorAction SilentlyContinue
$pids.tunnel = Start-Detached "cmd.exe /c `"`"$cloudflared`" tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:$port > `"$tunnelLog`" 2>&1`"" $repo
$pids | ConvertTo-Json | Set-Content $pidFile
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $tunnelLog) {
    $m = Select-String -Path $tunnelLog -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
}
if (-not $url) { throw "No tunnel URL after 60s. See $tunnelLog" }
if (-not (Wait-Health "$url/api/health" 90)) { throw "Tunnel is up but $url/api/health does not answer yet. Try again in a minute." }

Set-Content -Path (Join-Path $swa "live-url.txt") -Value $url
$adminFile = Join-Path $swa "staging-admin.txt"
if (Test-Path $adminFile) {
  (Get-Content $adminFile) -replace "^URL:.*", "URL: $url" | Set-Content $adminFile
}
Write-Host "Live at $url   (admin: $url/admin)"
