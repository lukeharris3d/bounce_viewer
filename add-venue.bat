@echo off
setlocal
if "%~1"=="" (
  echo Usage: add-venue.bat ^<venue_name^>
  echo Example: add-venue.bat vic_Blackburn
  exit /b 1
)
python "%~dp0scripts\add-venue.py" %*
