$ErrorActionPreference = "Stop"

$nodePath = Join-Path $PSScriptRoot ".tools\node"
$nodeExecutable = Join-Path $nodePath "node.exe"
if (-not (Test-Path $nodeExecutable)) {
    & (Join-Path $PSScriptRoot "install-node.ps1")
}

$env:PATH = "$nodePath;$env:PATH"
$npm = Join-Path $nodePath "npm.cmd"
& $npm @args
exit $LASTEXITCODE
