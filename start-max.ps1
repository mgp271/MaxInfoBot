# Starts MAX locally: action server, Rasa server and the React dev server,
# each in its own window, then opens http://localhost:3000 once MAX can answer.
# Close the three windows to stop MAX. Double-click start-max.cmd to run this.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$max  = Join-Path $root 'max'
$ui   = Join-Path $root 'maxui'
$rasa = Join-Path $max '.venv\Scripts\rasa.exe'

if (-not (Test-Path $rasa)) {
    Write-Host "Python environment not found at $rasa. See README.md, 'Run locally'." -ForegroundColor Red
    exit 1
}
if (-not (Test-Path (Join-Path $ui 'node_modules'))) {
    Write-Host 'Installing frontend packages (first run only)...'
    Push-Location $ui; npm ci --no-fund --no-audit; Pop-Location
}

function Test-Port([int]$port) {
    [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}
foreach ($p in 5005, 5055, 3000) {
    if (Test-Port $p) { Write-Host "Port $p is already in use (is MAX already running?). Close that window first." -ForegroundColor Yellow; exit 1 }
}

# Inherited by the windows started below.
$env:RASA_TELEMETRY_ENABLED = 'false'
$env:PYTHONIOENCODING = 'utf-8'
$env:BROWSER = 'none'   # we open the browser ourselves once the backend is ready

Start-Process powershell -WorkingDirectory $max -ArgumentList '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'MAX - action server'; & '$rasa' run actions --port 5055"
Start-Process powershell -WorkingDirectory $max -ArgumentList '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'MAX - Rasa server'; & '$rasa' run -i 127.0.0.1 --port 5005 --cors 'http://localhost:3000' -m models"
Start-Process powershell -WorkingDirectory $ui -ArgumentList '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'MAX - frontend'; npm start"

Write-Host 'Loading the MAX model (usually 30-90 seconds)...'
$deadline = (Get-Date).AddMinutes(4)
$ready = $false
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    try {
        $body = '{"sender":"startup-check","message":"hello"}'
        $r = Invoke-RestMethod -Uri 'http://127.0.0.1:5005/webhooks/rest/webhook' -Method Post -Body $body -ContentType 'application/json' -TimeoutSec 10
        if ($r -and $r[0].text) { $ready = $true; break }
    } catch { }
}
if (-not $ready) {
    Write-Host "MAX did not answer within 4 minutes. Check the 'MAX - Rasa server' and 'MAX - action server' windows for errors." -ForegroundColor Red
    exit 1
}
while (-not (Test-Port 3000) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
Write-Host 'MAX is ready: opening http://localhost:3000' -ForegroundColor Green
Start-Process 'http://localhost:3000'
