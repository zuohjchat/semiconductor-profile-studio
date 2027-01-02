param([int]$Port = 8787)

. (Join-Path $PSScriptRoot 'common.ps1')

$startScript = Join-Path $PSScriptRoot 'start-background.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$startScript`" -Port $Port" `
    -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask -TaskName 'ProfileStudio' -Action $action -Trigger $trigger -Settings $settings `
    -Description 'Profile Studio 登入後背景啟動' -Force | Out-Null
Write-Host '已建立工作排程器任務 ProfileStudio（登入後自動啟動）。'
Write-Host '立即啟動請執行：scripts\windows\start-background.ps1'
