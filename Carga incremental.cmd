@echo off
rem CARGA INCREMENTAL: sube los archivos de INPUT mas recientes que lo ya cargado, sin borrar nada.
rem Doble clic para ejecutarlo.
chcp 65001 >nul
cd /d "%~dp0"
call npm run cargar
echo.
pause
