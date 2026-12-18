@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Silicosis Screening - Setup
cd /d "%~dp0"

echo ============================================================
echo   Plinkmind Silicosis Screening - Setup
echo   Checks what this computer needs and installs only what is missing.
echo ============================================================
echo.

if not exist "server.js" (
  echo This file must stay inside the project folder, next to server.js.
  goto fail
)

rem ---------------------------------------------------------------
rem  1. Node.js 18 or newer
rem ---------------------------------------------------------------
echo [1/5] Node.js
call :find_node
if defined NODE_OK (
  echo       OK - Node.js !NODE_VER! is already installed. Skipping.
  goto node_done
)
if defined NODE_VER (
  echo       Node.js !NODE_VER! is too old. Version 18 or newer is needed.
) else (
  echo       Node.js is not installed.
)

where winget >nul 2>nul
if errorlevel 1 goto no_winget
echo       Installing Node.js LTS with winget. Windows may ask for permission - click Yes.
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
rem winget does not refresh PATH for this window, so add the usual install folder ourselves
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
call :find_node
if not defined NODE_OK goto node_reopen
echo       OK - Node.js !NODE_VER! installed.
goto node_done

:no_winget
echo.
echo       This computer has no winget, so Node.js cannot be installed automatically.
echo       Opening the Node.js download page: install the LTS version with the default options,
echo       then double-click setup.bat again.
start "" "https://nodejs.org/en/download"
goto fail

:node_reopen
echo.
echo       Node.js was installed, but this window cannot see it yet.
echo       Close this window and double-click setup.bat again.
goto fail

:node_done
echo.

rem ---------------------------------------------------------------
rem  2. App packages
rem ---------------------------------------------------------------
echo [2/5] App packages
echo       OK - this app uses only Node.js itself. Nothing to download. Skipping.
echo.

rem ---------------------------------------------------------------
rem  3. Self-test
rem ---------------------------------------------------------------
echo [3/5] Self-test of the sound analysis and risk scoring
rem  Libraries for MongoDB Atlas and the Sarvam check script (already in node_modules in the zip; needed after a git clone)
if not exist "node_modules\mongodb" call npm install --omit=dev --no-audit --no-fund >nul 2>nul
node --test test\core.test.js test\sync.test.js test\voice.test.js test\ambulance.test.js test\sarvam.test.js test\https.test.js test\sarvamkey.test.js test\store-mongo.test.js >"%TEMP%\silicosis-selftest.txt" 2>&1
if errorlevel 1 (
  echo       WARNING - some checks failed. Details: %TEMP%\silicosis-selftest.txt
) else (
  echo       OK - all checks passed.
)
echo.

rem ---------------------------------------------------------------
rem  4. Demo data
rem ---------------------------------------------------------------
echo [4/5] Demo data
if exist "data\db.json" (
  echo       OK - demo data is already there. Skipping.
  echo       To start again from fresh demo data, delete the "data" folder and run setup.bat.
  goto data_done
)
echo       Creating 60 demo workers. This takes about 10 seconds ...
node scripts\seed.js
if errorlevel 1 (
  echo       Could not create the demo data.
  goto fail
)
:data_done
echo.

rem ---------------------------------------------------------------
rem  5. Settings file
rem ---------------------------------------------------------------
echo [5/5] Settings
if exist "config.bat" (
  echo       OK - config.bat is already there. Skipping.
  goto config_done
)
> "config.bat" echo @echo off
>>"config.bat" echo rem ===== Demo settings. Open with Notepad to change. =====
>>"config.bat" echo rem Port the app runs on
>>"config.bat" echo set PORT=8080
>>"config.bat" echo rem Dashboard password and field-app key. Change them before using real worker data.
>>"config.bat" echo rem Use letters, numbers, - and _ only. Do not use ! or spaces.
>>"config.bat" echo set ADMIN_PASSWORD=plinkmind-admin
>>"config.bat" echo set FIELD_KEY=plinkmind-field
>>"config.bat" echo rem Sarvam AI key (from dashboard.sarvam.ai, the same key as the Plinkmind Maternal app). It turns on: voice form and
>>"config.bat" echo rem commands in all Indian languages, questions read aloud, missing screen translations, the worker letter.
>>"config.bat" echo rem The worker's spoken answers then go to Sarvam AI. Without the key the app works, but voice is off (answers are typed).
>>"config.bat" echo set SARVAM_API_KEY=
>>"config.bat" echo rem Empty? start.bat then uses the key of the Plinkmind Maternal app if it finds it (its config.txt).
>>"config.bat" echo rem Field app on THIS computer sets itself up with these, so nobody fills the setup screen.
>>"config.bat" echo rem Set FIELD_AUTO_SETUP=0 to always show the setup screen. District must be one of the Rajasthan districts in the app.
>>"config.bat" echo set FIELD_AUTO_SETUP=1
>>"config.bat" echo set FIELD_SCREENER=Demo Screener
>>"config.bat" echo set FIELD_DISTRICT=Karauli
>>"config.bat" echo set FIELD_CAMP=Demo camp
echo       Created config.bat with the demo settings.
:config_done
echo.

echo ============================================================
echo   Setup complete. Now double-click start.bat
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo   Setup did not finish. Fix the message above, then run setup.bat again.
echo.
pause
exit /b 1

rem ---------------------------------------------------------------
rem  Sets NODE_VER (for example v22.11.0) and NODE_OK=1 if the major version is 18+
rem ---------------------------------------------------------------
:find_node
set "NODE_OK="
set "NODE_VER="
where node >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 exit /b 0
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
if not defined NODE_VER exit /b 0
set "NODE_MAJOR=!NODE_VER:~1!"
for /f "delims=." %%m in ("!NODE_MAJOR!") do set "NODE_MAJOR=%%m"
if !NODE_MAJOR! GEQ 18 set "NODE_OK=1"
exit /b 0
