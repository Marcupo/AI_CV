@echo off
setlocal EnableDelayedExpansion

echo ==================================================
echo AI-Native CV Generator - Installation
echo ==================================================
echo.

cd /d "%~dp0"

:: Check for Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found. Please install Python 3.10+ and add it to PATH.
    pause
    exit /b 1
)

:: Check for Node.js
call npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found. Please install Node.js 18+ and add it to PATH.
    pause
    exit /b 1
)

echo [1/6] Setting up Storage Directories...
if not exist "storage" mkdir storage
if not exist "storage\vectors" mkdir storage\vectors
if not exist "imports" mkdir imports
if not exist "exports" mkdir exports
echo OK

echo.
echo [2/6] Setting up Backend Virtual Environment...
cd backend
if not exist "venv" (
    echo Creating venv...
    python -m venv venv
)
call venv\Scripts\activate.bat

echo.
echo [3/6] Installing Backend Dependencies...
python -m pip install --upgrade pip
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install backend dependencies.
    pause
    exit /b 1
)

echo.
echo [4/6] Installing Playwright Browsers...
:: Playwright is critical for PDF generation
playwright install
if %errorlevel% neq 0 (
    echo [WARNING] Playwright install encountered an issue. You may need to run 'playwright install' manually.
)
echo OK

echo.
echo [5/6] Installing Frontend Dependencies...
cd ..\frontend
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install frontend dependencies.
    pause
    exit /b 1
)
cd ..

echo.
echo [6/6] Configuration Check...
if not exist "backend\.env" (
    echo Creating backend\.env template...
    echo OPENROUTER_API_KEY=your_key_here> backend\.env
    echo MODEL=anthropic/claude-3.5-sonnet>> backend\.env
    echo.
    echo [ATTENTION] backend\.env created. Please update it with your API keys.
)

echo.
echo ==================================================
echo Installation Complete!
echo ==================================================
echo.
echo To Start:
echo 1. Ensure backend\.env has valid keys.
echo 2. Run demarrer.bat
echo 3. In a separate terminal (frontend folder): npm run dev
echo.
pause