@echo off
cd /d "%~dp0"
set "PORT=3218"
set "NEXT_TELEMETRY_DISABLED=1"
if not exist "node_modules\.bin\next.cmd" (
 call npm.cmd ci
 if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd start
if not errorlevel 1 exit /b 0
:failed
echo Check the messages above. Install Node.js 24 and run npm ci if dependencies are missing.
pause
