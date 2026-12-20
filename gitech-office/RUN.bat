@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo          GITECH OFFICE - LAUNCHER
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed or is not in PATH.
  echo Install Node.js 22 LTS or newer from https://nodejs.org/
  echo Then close and reopen this window and run RUN.bat again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)

for /f "tokens=1" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 22 (
  echo ERROR: Node.js 22 or newer is required. Current version:
  node --version
  pause
  exit /b 1
)

if not exist "node_modules\@grok\agent-sdk" (
  echo Installing project dependencies for the first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo ERROR: Dependency installation failed. Check your internet connection
    echo and try running RUN.bat again.
    pause
    exit /b 1
  )
)

rem The technician report link needs a secret key. Create one on the first run.
node -e "const fs=require('fs');const f='.env.local';const t=fs.existsSync(f)?fs.readFileSync(f,'utf8'):'';if(!/^GITECH_TECHNICIAN_KEY=.{16,}/m.test(t)){fs.appendFileSync(f,(t&&!t.endsWith('\n')?'\n':'')+'GITECH_TECHNICIAN_KEY='+require('crypto').randomBytes(18).toString('base64url')+'\n');console.log('Created a new technician link key in .env.local');}"

if not exist "C:\Program Files (x86)\cloudflared\cloudflared.exe" if not exist "C:\Program Files\cloudflared\cloudflared.exe" (
  where cloudflared >nul 2>nul
  if errorlevel 1 (
    echo Installing Cloudflare tunnel tool so technicians can send reports from anywhere...
    winget install --id Cloudflare.cloudflared --exact --silent --accept-package-agreements --accept-source-agreements
  )
)

echo.
echo Starting GITECH Office...
echo Office dashboard (this computer only): http://localhost:3000/gitech-office/v1/channels/office/
echo Technician link: wait for "[tunnel] Public address ready", then open the dashboard and click "Technician link".
echo The public link changes every time the office restarts: send technicians the new one after a restart.
echo If Windows asks about network access, allow "Private networks" so phones on the office Wi-Fi can send reports.
echo Keep this window open. Press Ctrl+C to stop.
echo.
call npm run office
set EXIT_CODE=%ERRORLEVEL%
echo.
echo GITECH Office stopped with exit code %EXIT_CODE%.
pause
exit /b %EXIT_CODE%
