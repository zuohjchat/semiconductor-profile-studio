$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$RunDir = Join-Path $Root 'run'
$LogDir = Join-Path $Root 'logs'
$PidFile = Join-Path $RunDir 'studio.pid'
$StudioLog = Join-Path $LogDir 'studio.log'
$StudioErrLog = Join-Path $LogDir 'studio.err.log'

function Get-StudioPid {
    if (-not (Test-Path $PidFile)) { return $null }
    $pidValue = [int](Get-Content $PidFile -Raw).Trim()
    if (Get-Process -Id $pidValue -ErrorAction SilentlyContinue) { return $pidValue }
    Remove-Item $PidFile -ErrorAction SilentlyContinue
    return $null
}

function Test-StudioHealth([int]$Port) {
    try {
        Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2 | Out-Null
        return $true
    } catch {
        return $false
    }
}
