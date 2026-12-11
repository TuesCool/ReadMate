# 在 Windows 上把 ReadMate 当成一个独立窗口应用启动。
# 优先用本地服务器（Service Worker 与热更新可用），没有 Node 时退回 file:// 直接打开。
# 用法：powershell -ExecutionPolicy Bypass -File scripts\windows-app.ps1 [-Port 5173]

param([int]$Port = 5173)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $root 'app'
$index = Join-Path $appDir 'index.html'

if (-not (Test-Path -LiteralPath $index)) {
  Write-Error "找不到 $index"
}

$node = Get-Command node -ErrorAction SilentlyContinue

if ($node) {
  $url = "http://localhost:$Port/"
  Write-Host "启动本地服务器：$url"
  $proc = Start-Process -FilePath $node.Source `
    -ArgumentList @((Join-Path $PSScriptRoot 'serve.js'), "$Port") `
    -WorkingDirectory $root -PassThru -WindowStyle Minimized

  Start-Sleep -Seconds 1

  $edge = @(
    "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1

  if ($edge) {
    $profile = Join-Path $env:LOCALAPPDATA 'ReadMate\edge-profile'
    Start-Process -FilePath $edge -ArgumentList @("--app=$url", "--user-data-dir=$profile")
  } else {
    Start-Process $url
  }

  Write-Host "关闭这个窗口不会退出服务器；需要时在任务管理器结束 node 进程（PID $($proc.Id)）。"
  exit 0
}

Write-Host "没有找到 Node，改用浏览器直接打开文件（离线缓存与热更新不可用）。"
Start-Process -FilePath $index
