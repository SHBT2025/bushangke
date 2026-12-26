@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "NODE_EXE="
where node >nul 2>nul && set "NODE_EXE=node"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE (
  echo Node.js not found. Please install Node.js first.
  pause
  exit /b 1
)
"%NODE_EXE%" serve.cjs
pause