@echo off
cd /d "%~dp0"
node scripts/connect.mjs --new-key
pause
