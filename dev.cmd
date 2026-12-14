@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem Node.js portatil instalado en este equipo.
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERROR] No se encontro npm.cmd.
  echo Revisa que Node.js este instalado en:
  echo   %LOCALAPPDATA%\Programs\nodejs
  echo.
  pause
  exit /b 1
)

echo.
echo  LoanManager Pro - desarrollo local con SQLite
echo  ------------------------------------------------
echo  Base de datos: .data\loanmanager.db
echo  Cuenta inicial: admin@loanmanager.local
echo  Contrasena inicial: admin1234
echo.
echo  Abre http://localhost:3000 al terminar de iniciar.
echo  Presiona Ctrl+C para detener el servidor.
echo.

call npm.cmd run dev
set "EXITCODE=%ERRORLEVEL%"

echo.
if not "%EXITCODE%"=="0" (
  echo [ERROR] El servidor termino con codigo %EXITCODE%.
  echo Revisa el mensaje anterior.
  pause
)
exit /b %EXITCODE%
