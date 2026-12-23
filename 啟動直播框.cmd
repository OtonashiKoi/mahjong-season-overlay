@echo off
chcp 65001 >nul
pwsh -NoLogo -NoProfile -File "%~dp0啟動直播框.ps1"
if errorlevel 1 pause
