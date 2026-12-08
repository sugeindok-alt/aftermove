# Starts Aftermove on this PC and shares it on the internet through a free
# ngrok tunnel (when ngrok-domain.txt exists) or a Cloudflare quick tunnel.
# Close this window to stop the site.
# Run: right-click > Run with PowerShell, or double-click Start Aftermove.cmd
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$data = Join-Path $PSScriptRoot "server-data"
New-Item -ItemType Directory -Force $data | Out-Null

$built = if (Test-Path "dist/index.html") { (Get-Item "dist/index.html").LastWriteTime } else { [datetime]::MinValue }
$newest = Get-ChildItem src, server, public -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not (Test-Path ".server/server.mjs") -or $newest.LastWriteTime -gt $built) {
  Write-Host "Building the latest version of the site..."
  npm run build
  node scripts/build-server.mjs
}

$env:NODE_ENV = "production"
$env:HOST = "127.0.0.1"
$env:PORT = "8080"
$env:DATA_FILE = Join-Path $data "users.json"

$server = Start-Process node -ArgumentList ".server/server.mjs" -NoNewWindow -PassThru
Write-Host "Site running locally at http://localhost:8080"

$domainFile = Join-Path $PSScriptRoot "ngrok-domain.txt"
$ngrok = Get-Command ngrok -ErrorAction SilentlyContinue
try {
  if ($ngrok -and (Test-Path $domainFile)) {
    # Free ngrok static domain: the address stays the same every time.
    $domain = (Get-Content $domainFile -TotalCount 1).Trim() -replace '^https?://', '' -replace '/.*$', ''
    Write-Host ""
    Write-Host "Public link: https://$domain" -ForegroundColor Green
    Write-Host ""
    & $ngrok.Source http 8080 --url "https://$domain" --log stdout --log-level warn
  } else {
    $cf = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (-not (Test-Path $cf)) { $cf = "cloudflared" }
    Write-Host "Opening the public link... look for https://....trycloudflare.com below."
    & $cf tunnel --no-autoupdate --url http://localhost:8080
  }
} finally {
  Stop-Process -Id $server.Id -ErrorAction SilentlyContinue
}
