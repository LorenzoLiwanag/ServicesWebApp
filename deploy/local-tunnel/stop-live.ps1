# Stops the backend and the tunnel started by start-live.ps1.
$swa = Join-Path $env:USERPROFILE ".swa"
$pidFile = Join-Path $swa "live.pids.json"
if (Test-Path $pidFile) {
  $p = Get-Content $pidFile -Raw | ConvertFrom-Json
  foreach ($id in @($p.backend, $p.tunnel)) {
    if ($id) { taskkill /PID $id /T /F 2>&1 | Out-Null }   # /T also ends node / cloudflared under cmd
  }
  Remove-Item $pidFile
}
Remove-Item (Join-Path $swa "live-url.txt") -ErrorAction SilentlyContinue
Write-Host "Live site stopped."
