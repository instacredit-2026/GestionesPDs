@echo off
rem CARGA BIENVENIDA: calcula en este equipo el resumen de la llamada de bienvenida con los archivos de
rem INPUT\Llamada Bienvenida (bitacora de formalizadas + gestiones de llamadas) y sube a Supabase SOLO las cifras.
rem Doble clic para ejecutarlo.
chcp 65001 >nul
cd /d "%~dp0"
call npm run cargar:bienvenida
echo.
pause
