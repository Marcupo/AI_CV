@echo off
echo Starting backend...
cd /d "%~dp0backend"
start "Backend" cmd /k "python main.py"
echo Starting frontend...
cd /d "%~dp0frontend"
start "Frontend" cmd /k "npm run dev"