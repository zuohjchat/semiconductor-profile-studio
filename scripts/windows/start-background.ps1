param([int]$Port = 8787)

. (Join-Path $PSScriptRoot 'common.ps1')

New-Item -ItemType Directory -Force -Path $RunDir, $LogDir | Out-Null

$existing = Get-StudioPid
if ($existing) {
    Write-Host "Profile Studio 已在執行（PID $existing）：http://127.0.0.1:$Port/"
    exit 0
}

if (-not (Test-Path (Join-Path $Root 'frontend\dist\index.html'))) {
    throw '尚未建置前端畫面，請先執行：python run.py check'
}

$env:FOUNDRY_PORT = "$Port"
$proc = Start-Process -FilePath 'python' -ArgumentList @('run.py', 'start', '--port', "$Port") `
    -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $StudioLog -RedirectStandardError $StudioErrLog
Set-Content -Path $PidFile -Value $proc.Id

for ($i = 0; $i -lt 60; $i++) {
    if (Test-StudioHealth $Port) {
        Write-Host "Profile Studio 已背景啟動（PID $($proc.Id)）：http://127.0.0.1:$Port/"
        exit 0
    }
    if ($proc.HasExited) { break }
    Start-Sleep -Seconds 1
}

Remove-Item $PidFile -ErrorAction SilentlyContinue
if (-not $proc.HasExited) { & taskkill.exe /PID $proc.Id /T /F | Out-Null }
Write-Error "啟動失敗，請查看 $StudioLog 與 $StudioErrLog（埠 $Port 是否已被占用？）"
exit 1
