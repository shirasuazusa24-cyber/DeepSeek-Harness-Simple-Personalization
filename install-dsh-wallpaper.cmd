@echo off
setlocal
rem One-click wrapper: runs install-dsh-wallpaper.ps1 next to this file.
rem Extra arguments are forwarded, e.g.:  install-dsh-wallpaper.cmd -DryRun

set "PS=powershell.exe"
where pwsh.exe >nul 2>nul && set "PS=pwsh.exe"

"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-dsh-wallpaper.ps1" %*
set "CODE=%ERRORLEVEL%"
echo.
pause
exit /b %CODE%
