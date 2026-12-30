@echo off
cd /d "%~dp0"
chcp 65001 >nul
call npm run --silent connect
pause
