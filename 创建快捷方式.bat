@echo off
setlocal
cd /d "%~dp0"
"venv\Scripts\python.exe" -B -m runtime.shortcut
if errorlevel 1 pause
