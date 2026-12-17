@echo off
cd /d "%~dp0"
if exist venv\Scripts\python.exe (
    venv\Scripts\python.exe start_expo.py %*
) else (
    where python >nul 2>nul
    if %errorlevel%==0 (
        python start_expo.py %*
    ) else (
        py -3 start_expo.py %*
    )
)
if errorlevel 1 pause
