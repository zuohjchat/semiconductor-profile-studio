. (Join-Path $PSScriptRoot 'common.ps1')

Unregister-ScheduledTask -TaskName 'ProfileStudio' -Confirm:$false -ErrorAction SilentlyContinue
Write-Host '已移除工作排程器任務 ProfileStudio（若存在）。'
