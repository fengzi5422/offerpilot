@echo off
setlocal
cd /d "%~dp0"
where uv >nul 2>nul
if errorlevel 1 (
  echo Please install uv first. See the included README.
  pause
  exit /b 1
)
if not exist frontend\dist\index.html (
  echo Build the frontend first or extract the complete trial ZIP.
  pause
  exit /b 1
)
uv run --frozen --no-dev python scripts\launcher.py --data-dir "%LOCALAPPDATA%\OfferPilot-1.1-Preview"
if errorlevel 1 (
  echo OfferPilot stopped with an error. Check the message above.
  pause
  exit /b 1
)
