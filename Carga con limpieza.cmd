@echo off
rem CARGA CON LIMPIEZA: borra todo lo cargado en Supabase y sube el archivo MAS ANTIGUO de cada tipo de INPUT.
rem Doble clic para ejecutarlo. Pide escribir SI antes de borrar.
chcp 65001 >nul
cd /d "%~dp0"
call npm run cargar -- --limpiar
echo.
pause
