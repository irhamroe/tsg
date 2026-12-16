@echo off
title Club Renang Tirta Sani Gemilang
cd /d "%~dp0"
echo Menjalankan server Tirta Sani Gemilang di http://localhost:3001 ...
start "" http://localhost:3001
node dist-server/index.js
pause
