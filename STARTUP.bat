@echo off
title Multiplay Bot - Inicio Rapido
color 0B

cd /d "%~dp0"

echo.
echo   ═══════════════════════════════════════════════════════
echo              MULTIPLAY BOT - INICIO RAPIDO
echo   ═══════════════════════════════════════════════════════
echo.

REM Verificar si PM2 está instalado
where pm2 >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo   [!] PM2 no instalado
    echo   [*] Usa MULTIPLAY_BOT.bat para instalar
    echo.
    pause
    exit
)

REM Verificar si el bot ya está corriendo
pm2 describe multiplay-bot >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo   [*] Bot ya esta en ejecucion
    echo.
    echo   [1] Ver logs
    echo   [2] Reiniciar bot
    echo   [3] Detener bot
    echo   [4] Salir
    echo.
    set /p opcion="   Opcion: "
    
    if "!opcion!"=="1" (
        pm2 logs multiplay-bot
    ) else if "!opcion!"=="2" (
        echo   [*] Reiniciando...
        pm2 restart multiplay-bot
        timeout /t 2 >nul
        pm2 logs multiplay-bot --lines 30
    ) else if "!opcion!"=="3" (
        echo   [*] Deteniendo...
        pm2 stop multiplay-bot
        pm2 save
        echo   [✓] Bot detenido
        pause
    )
    exit
)

REM Iniciar el bot
echo   [*] Iniciando bot...
pm2 start bot.js --name multiplay-bot --time

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo   [X] Error al iniciar
    echo   [*] Verifica la configuracion con MULTIPLAY_BOT.bat
    pause
    exit
)

pm2 save >nul 2>nul

echo.
echo   [✓] Bot iniciado correctamente
echo.
echo   Abriendo logs en 2 segundos...
timeout /t 2 >nul

pm2 logs multiplay-bot --lines 50