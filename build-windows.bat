@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-windows.ps1" -Configuration Release
if errorlevel 1 (
    echo GTA6-PC Windows build FAILED.
    exit /b %errorlevel%
)
echo GTA6-PC Windows build SUCCEEDED.
endlocal
