. (Join-Path $PSScriptRoot 'common.ps1')

$studioPid = Get-StudioPid
if (-not $studioPid) {
    Write-Host 'Profile Studio 未在執行。'
    exit 0
}

& taskkill.exe /PID $studioPid /T /F | Out-Null
Remove-Item $PidFile -ErrorAction SilentlyContinue
Write-Host "Profile Studio 已停止（PID $studioPid）。"
