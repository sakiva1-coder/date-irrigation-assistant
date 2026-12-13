@echo off
cd /d "%~dp0"
echo Starting Date Irrigation Assistant (API: 3002, Web: 5174)...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5174"
npm.cmd run dev
