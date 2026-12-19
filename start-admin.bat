@echo off
title Dennis Appiah - Website Admin
cd /d "%~dp0"
where python >nul 2>nul && (python admin_server.py & goto :end)
where py >nul 2>nul && (py admin_server.py & goto :end)
echo Python is not installed. Get it free from https://www.python.org/downloads/
echo (tick "Add python.exe to PATH" during installation), then try again.
pause
:end
