$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

Write-Host "[openlist-renamer] Installing dependencies"
npm.cmd install

Write-Host "[openlist-renamer] Generating Prisma client"
npm.cmd --workspace backend run prisma:generate

Write-Host "[openlist-renamer] Building backend and frontend"
npm.cmd run build

New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $root "logs") | Out-Null

Write-Host ""
Write-Host "Setup complete."
Write-Host "Start with: npm run start:windows"
