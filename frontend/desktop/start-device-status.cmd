@echo off
setlocal
where node >nul 2>&1 || (echo Node.js is required to run the status connector. & pause & exit /b 1)
node "%~dp0device-status-connector.cjs" %*
if errorlevel 1 pause
