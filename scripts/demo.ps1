# Windows companion to `make demo`
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

Write-Host "Starting Neer backend on http://localhost:8000 ..."
$Backend = Start-Process -FilePath "python" -ArgumentList "-m", "uvicorn", "app.main:app", "--port", "8000" -WorkingDirectory $BackendDir -PassThru -NoNewWindow

Write-Host "Starting Neer frontend on http://localhost:5173 ..."
$Frontend = Start-Process -FilePath "npm" -ArgumentList "run", "dev" -WorkingDirectory $FrontendDir -PassThru -NoNewWindow

Write-Host "Press Ctrl+C to stop both services."
try {
    Wait-Process -Id $Backend.Id, $Frontend.Id
} finally {
    if (!$Backend.HasExited) { Stop-Process -Id $Backend.Id -Force }
    if (!$Frontend.HasExited) { Stop-Process -Id $Frontend.Id -Force }
}
