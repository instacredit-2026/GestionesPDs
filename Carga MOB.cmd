@echo off
rem CARGA MOB: borra todo lo MOB de Supabase y carga el listado MOB y sus gestiones de INPUT
rem (archivos que empiezan con "MOB2 ", "MOB3 ", ...). No toca los datos de PD. Doble clic para ejecutarlo.
chcp 65001 >nul
cd /d "%~dp0"
call npm run cargar:mob
echo.
pause
