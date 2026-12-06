# Builds the frontend, starts the backend and a Cloudflare quick tunnel (both detached),
# and writes the public URL to %USERPROFILE%\.swa\live-url.txt.
# Needs: %USERPROFILE%\.swa\staging.env (see README.md), Node, cloudflared.
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$swa = Join-Path $env:USERPROFILE ".swa"
$envFile = Join-Path $swa "staging.env"
$logs = Join-Path $swa "logs"
$port = if ($env:LIVE_PORT) { $env:LIVE_PORT } else { "3100" }   # not 3000: leaves your dev backend alone

if (-not (Test-Path $envFile)) { throw "Missing $envFile. See deploy\local-tunnel\README.md." }
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$node = (Get-Command node -ErrorAction Stop).Source
$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cloudflared) { $cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe" }
if (-not (Test-Path $cloudflared)) { throw "cloudflared not found. Run: winget install --id Cloudflare.cloudflared" }

# Stop any previous run first.
& (Join-Path $PSScriptRoot "stop-live.ps1")

# 1. Build the frontend for one origin: empty API base = same origin; payee details say TEST.
$web = Join-Path $repo "services-web-app"
$backend = Join-Path $repo "Backend"
if (-not (Test-Path (Join-Path $web "node_modules"))) { Push-Location $web; try { npm ci } finally { Pop-Location } }
if (-not (Test-Path (Join-Path $backend "node_modules"))) { Push-Location $backend; try { npm ci } finally { Pop-Location } }
# A file, because PowerShell cannot set an environment variable to an empty string.
$prodEnv = Join-Path $web ".env.production.local"
Set-Content -Path $prodEnv -Value @(
  "REACT_APP_API_BASE_URL=",
  "REACT_APP_GCASH_NAME=TEST SITE - DO NOT PAY",
  "REACT_APP_GCASH_NUMBER=NOT A REAL NUMBER"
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

# 2. Tunnel first, so the backend can be told its public URL.
$tunnelLog = Join-Path $logs "tunnel.log"
Remove-Item $tunnelLog -ErrorAction SilentlyContinue
$tunnelPid = Start-Detached "cmd.exe /c `"`"$cloudflared`" tunnel --no-autoupdate --protocol http2 --url http://localhost:$port > `"$tunnelLog`" 2>&1`"" $repo
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $tunnelLog) {
    $m = Select-String -Path $tunnelLog -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
}
if (-not $url) { throw "No tunnel URL after 60s. See $tunnelLog" }

# 3. Backend. --env-file loads staging.env, so a stray Backend\.env cannot override it.
$backendLog = Join-Path $logs "backend.log"
$backendPid = Start-Detached "cmd.exe /c `"set PORT=$port&& set FRONTEND_URL=$url&& `"$node`" --env-file=`"$envFile`" server.js >> `"$backendLog`" 2>&1`"" $backend

@{ tunnel = $tunnelPid; backend = $backendPid } | ConvertTo-Json | Set-Content (Join-Path $swa "live.pids.json")

# 4. Wait for the backend locally, then for the tunnel to answer.
function Wait-Health($healthUrl, $seconds) {
  for ($i = 0; $i -lt $seconds; $i++) {
    try { if ((Invoke-WebRequest -UseBasicParsing -Uri $healthUrl -TimeoutSec 5).StatusCode -eq 200) { return $true } } catch { }
    Start-Sleep -Seconds 1
  }
  return $false
}
if (-not (Wait-Health "http://localhost:$port/api/health" 40)) { throw "Backend did not start. See $backendLog" }
if (-not (Wait-Health "$url/api/health" 90)) { throw "Tunnel is up but $url/api/health does not answer yet. Try again in a minute." }

Set-Content -Path (Join-Path $swa "live-url.txt") -Value $url
$adminFile = Join-Path $swa "staging-admin.txt"
if (Test-Path $adminFile) {
  (Get-Content $adminFile) -replace "^URL:.*", "URL: $url" | Set-Content $adminFile
}
Write-Host "Live at $url   (admin: $url/admin)"
