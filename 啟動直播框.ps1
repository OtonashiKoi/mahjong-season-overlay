#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$overlayAddress = 'http://127.0.0.1:17863'
try {
  $overlayResponse = Invoke-WebRequest -Uri "$overlayAddress/api/state" -TimeoutSec 2
  if ($overlayResponse.StatusCode -eq 200) { Start-Process $overlayAddress; exit }
} catch {}
$nodeRuntime = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeRuntime -and (Test-Path 'C:\Program Files\nodejs\node.exe')) { $nodeRuntime = Get-Item 'C:\Program Files\nodejs\node.exe' | Select-Object @{Name='Source';Expression={$_.FullName}} }
if (-not $nodeRuntime) { throw '找不到 Node.js，請安裝 Node.js 22 或更新版本後重試。' }
Start-Process -FilePath $nodeRuntime.Source -ArgumentList @('server.mjs') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  Start-Sleep -Milliseconds 150
  try { if ((Invoke-WebRequest -Uri "$overlayAddress/api/state" -TimeoutSec 1).StatusCode -eq 200) { Start-Process $overlayAddress; exit } } catch {}
}
throw '本機服務未啟動。請在此資料夾執行 node server.mjs 查看錯誤。'

