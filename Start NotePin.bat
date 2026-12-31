@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo NotePin needs Node.js. Install it from https://nodejs.org and try again. & pause & exit /b)
start "" http://localhost:8000
node serve.cjs
pause
