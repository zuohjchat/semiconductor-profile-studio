param([int]$Port = 8787)

. (Join-Path $PSScriptRoot 'common.ps1')

$studioPid = Get-StudioPid
if (-not $studioPid) {
    Write-Host 'Profile Studio 未在執行（無 PID 檔）。'
    exit 1
}

$health = if (Test-StudioHealth $Port) { '正常' } else { '無回應' }
Write-Host "Profile Studio 執行中（PID $studioPid），健康檢查：$health，http://127.0.0.1:$Port/"
