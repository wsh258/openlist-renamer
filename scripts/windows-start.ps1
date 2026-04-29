$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $root "logs") | Out-Null

if (-not $env:DATABASE_URL) {
  $dbPath = (Join-Path $root "data/app.db").Replace("\", "/")
  $env:DATABASE_URL = "file:$dbPath"
}
if (-not $env:PORT) {
  $env:PORT = "8088"
}
if (-not $env:NODE_ENV) {
  $env:NODE_ENV = "production"
}
if (-not $env:COOKIE_SECURE) {
  $env:COOKIE_SECURE = "false"
}

$env:FRONTEND_DIST = (Resolve-Path (Join-Path $root "frontend/dist")).Path

Write-Host "[openlist-renamer] DATABASE_URL=$env:DATABASE_URL"
Write-Host "[openlist-renamer] PORT=$env:PORT"
Write-Host "[openlist-renamer] Open http://localhost:$env:PORT"

node backend/dist/main.js
