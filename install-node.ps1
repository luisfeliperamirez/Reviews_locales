$ErrorActionPreference = "Stop"

$projectRoot = $PSScriptRoot
$toolsPath = Join-Path $projectRoot ".tools"
$nodePath = Join-Path $toolsPath "node"
$nodeExecutable = Join-Path $nodePath "node.exe"

if (Test-Path $nodeExecutable) {
    & $nodeExecutable --version
    exit 0
}

New-Item -ItemType Directory -Force -Path $toolsPath | Out-Null
$releaseIndex = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json"
$release = $releaseIndex | Where-Object { $_.lts } | Select-Object -First 1
if (-not $release) {
    throw "No se encontró una versión LTS de Node.js."
}

$version = $release.version
$archiveName = "node-$version-win-x64.zip"
$downloadUrl = "https://nodejs.org/dist/$version/$archiveName"
$archivePath = Join-Path $toolsPath $archiveName
$extractPath = Join-Path $toolsPath "extract"

Write-Host "Descargando Node.js $version (LTS) dentro del proyecto..."
Invoke-WebRequest -Uri $downloadUrl -OutFile $archivePath
if (Test-Path $extractPath) {
    Remove-Item -LiteralPath $extractPath -Recurse -Force
}
Expand-Archive -LiteralPath $archivePath -DestinationPath $extractPath -Force
$extractedNode = Join-Path $extractPath "node-$version-win-x64"
Move-Item -LiteralPath $extractedNode -Destination $nodePath
Remove-Item -LiteralPath $extractPath -Recurse -Force
Remove-Item -LiteralPath $archivePath -Force

& $nodeExecutable --version
& (Join-Path $nodePath "npm.cmd") --version
