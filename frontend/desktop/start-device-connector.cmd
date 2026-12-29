@echo off
cd /d "%~dp0.."
if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron is not installed. Open a terminal in this frontend folder and run npm ci.
  pause
  exit /b 1
)
set "POS_CONNECTOR_ORIGIN="
set /p "POS_CONNECTOR_ORIGIN=Enter exact POS site origin (https://... no trailing slash): "
call npm run device-connector
pause
