@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Silicosis Screening - Start
cd /d "%~dp0"

if exist "config.bat" call "config.bat"
if defined SARVAM_API_KEY set "KEY_FROM=config.bat in this folder"
if not defined PORT set "PORT=8080"
if not defined ADMIN_PASSWORD set "ADMIN_PASSWORD=plinkmind-admin"
if not defined FIELD_KEY set "FIELD_KEY=plinkmind-field"
rem ---- Sarvam AI key: config.bat, else the copy kept for every version of this app, else the Maternal
rem      app, else an older Silicosis folder, else ask once. Whatever is found is kept for next time. ----
set "KEYSTORE=%APPDATA%\Plinkmind\sarvam_api_key.txt"
if not defined SARVAM_API_KEY if exist "%KEYSTORE%" for /f "usebackq delims=" %%K in ("%KEYSTORE%") do if not defined SARVAM_API_KEY set "SARVAM_API_KEY=%%K"& set "KEY_FROM=%KEYSTORE%"
if not defined SARVAM_API_KEY call :maternal_key
if not defined SARVAM_API_KEY call :old_versions_key
if not defined SARVAM_API_KEY call :ask_key
if defined SARVAM_API_KEY call :save_key

rem ---- Node.js present? ----
where node >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed on this computer.
  echo Double-click setup.bat first, then run start.bat again.
  echo.
  pause
  exit /b 1
)

rem ---- Demo data present? ----
if not exist "data\db.json" (
  echo Preparing demo data, about 10 seconds ...
  node scripts\seed.js
)

rem ---- Already running? Then just open the browser. ----
call :is_up
if defined UP (
  rem  Always restart: a server left running keeps its old code and its old Sarvam key.
  echo A server is already running. Restarting it with this version and the current Sarvam key ...
  taskkill /FI "WINDOWTITLE eq Silicosis Screening Server*" /T /F >nul 2>nul
  rem  A server started another way (an older folder, VS Code, npm start) has another window name:
  rem  stop the Node.js program that listens on the app port (and on the phone HTTPS port).
  call :stop_node_on %PORT%
  call :stop_node_on 8443
  timeout /t 2 /nobreak >nul
  call :is_up
)
if defined UP (
  echo The app is still running from another window or program on port %PORT%.
  echo It is not a Node.js server, so it was not stopped. Close that program, or set another PORT in config.bat, then run start.bat again.
  echo.
  pause
  exit /b 1
)

rem ---- Port used by another program? ----
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo Port %PORT% is being used by another program.
  echo Open config.bat with Notepad, change PORT to another number such as 3000, and run start.bat again.
  echo.
  pause
  exit /b 1
)

echo Starting the app in a new window. Keep that window open - closing it stops the app.
start "Silicosis Screening Server - close this window to stop" cmd /k node server.js

set /a TRIES=0
:wait
timeout /t 1 /nobreak >nul
call :is_up
if defined UP goto open
set /a TRIES+=1
if !TRIES! LSS 25 goto wait
echo.
echo The app did not start. Look at the server window for the error message.
echo.
pause
exit /b 1

:open
start "" "http://localhost:%PORT%/dashboard/"
call :key_check
timeout /t 1 /nobreak >nul
start "" "http://localhost:%PORT%/field/"
call :lan_ip

echo.
echo ============================================================
echo   Silicosis Screening is running
echo ============================================================
echo   Dashboard : http://localhost:%PORT%/dashboard/
echo               password  : %ADMIN_PASSWORD%
echo   Field app : http://localhost:%PORT%/field/
if "%FIELD_AUTO_SETUP%"=="1" echo               sets itself up as %FIELD_SCREENER%, %FIELD_DISTRICT% - no setup screen
if not "%FIELD_AUTO_SETUP%"=="1" echo               field key : %FIELD_KEY%
echo.
if defined LANIP echo   Phone on the same Wi-Fi ^(microphone works^): https://!LANIP!:8443/field/
if defined LANIP echo               first time the phone says "not private": tap Advanced, then Proceed.
if defined LANIP echo               ^(http://!LANIP!:%PORT% also opens it and switches to https by itself^)
if defined LANIP echo   If Windows Firewall asks about Node.js, allow it on private networks.
echo.
if defined SARVAM_API_KEY (
  echo   Sarvam AI: ON - voice in all Indian languages, questions read aloud, missing translations, worker letters.
  echo   Voice: CLOUD - about a second per answer. Offline model when there is no signal.
  if defined KEY_FROM echo          Sarvam key from: !KEY_FROM!
) else (
  echo   Sarvam AI: OFF - voice, read-aloud, translations and worker letters need the key.
  echo             Double-click SET_API_KEY.bat and paste the Sarvam key, then run start.bat again.
)
echo.
echo   To stop the app, close the window named "Silicosis Screening Server".
echo   You can close this window now.
echo ============================================================
echo.
pause
exit /b 0

rem ---------------------------------------------------------------
rem  Finds the Plinkmind Maternal app on this computer and takes SARVAM_API_KEY from its config.txt.
rem  Set MATERNAL_CONFIG in config.bat to point at another config.txt.
rem ---------------------------------------------------------------
:old_versions_key
rem  The key from the config.bat of an older Silicosis folder (after unzipping a new version)
for /d %%D in ("%~dp0..\..\Silicosis*" "%~dp0..\Silicosis*" "%USERPROFILE%\Downloads\Silicosis*" "%USERPROFILE%\Desktop\Silicosis*" "%USERPROFILE%\Documents\Silicosis*" "%USERPROFILE%\OneDrive\Desktop\Silicosis*") do (
  if not defined SARVAM_API_KEY call :key_from_cfg "%%~fD\config.bat"
  if not defined SARVAM_API_KEY call :key_from_cfg "%%~fD\silicosis-screening\config.bat"
)
exit /b 0
:key_from_cfg
if not exist "%~1" exit /b 0
if /i "%~f1"=="%~dp0config.bat" exit /b 0
for /f "usebackq tokens=1,* delims==" %%A in ("%~1") do if /i "%%A"=="set SARVAM_API_KEY" if not "%%B"=="" set "SARVAM_API_KEY=%%B"
if defined SARVAM_API_KEY set "KEY_FROM=%~1"
exit /b 0
:ask_key
echo.
echo   No Sarvam AI key found. Voice, read-aloud and translations need it (same key as the Maternal app).
set "NEWKEY="
set /p "NEWKEY=  Paste the key here and press Enter (right-click pastes), or just press Enter to skip: "
if not defined NEWKEY exit /b 0
set "SARVAM_API_KEY=!NEWKEY: =!"
set "KEY_FROM=typed in now"
powershell -NoProfile -Command "$k=$env:SARVAM_API_KEY; $f='config.bat'; if(Test-Path $f){ $t=[IO.File]::ReadAllLines($f); $d=$false; $t=$t|%%{ if($_ -match '^set SARVAM_API_KEY='){ $d=$true; 'set SARVAM_API_KEY='+$k } else { $_ } }; if(-not $d){ $t+='set SARVAM_API_KEY='+$k }; [IO.File]::WriteAllLines($f,$t) }" >nul 2>nul
exit /b 0
:save_key
rem  Keep the key in your Windows profile, so every new version of this app finds it
powershell -NoProfile -Command "$d=Join-Path $env:APPDATA 'Plinkmind'; New-Item -ItemType Directory -Force -Path $d | Out-Null; [IO.File]::WriteAllText((Join-Path $d 'sarvam_api_key.txt'), $env:SARVAM_API_KEY.Trim())" >nul 2>nul
exit /b 0
:stop_node_on
rem  Stops the Node.js program listening on port %1 (an old server started from another folder or from VS Code).
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":%1 .*LISTENING"') do (
  tasklist /FI "PID eq %%P" /NH 2>nul | findstr /i "node.exe" >nul && (
    echo   Stopping the old server ^(Node.js, process %%P^) on port %1 ...
    taskkill /PID %%P /T /F >nul 2>nul
  )
)
exit /b 0
:key_check
rem  Ask the server whether Sarvam accepted the key (the server checks it once at start).
set "KEYST="
if not defined SARVAM_API_KEY exit /b 0
for /l %%I in (1,1,8) do if not defined KEYST call :key_poll
if "!KEYST!"=="ok" echo   Sarvam key: ACCEPTED by Sarvam AI.
if not "!KEYST!"=="refused" exit /b 0
echo.
echo   ************************************************************
echo   Sarvam AI REFUSED this key (403). Voice still works with the
echo   browser's own speech recognition, but Sarvam is not used.
echo   Fix: get a valid key at https://dashboard.sarvam.ai, double-click
echo   SET_API_KEY.bat, paste the key, then run start.bat again.
if defined KEY_FROM echo   The refused key came from: !KEY_FROM!
echo   ************************************************************
echo.
exit /b 0
:key_poll
timeout /t 1 /nobreak >nul
curl -s -m 2 "http://localhost:%PORT%/api/health" > "%TEMP%\pm_health.txt" 2>nul
findstr /c:"sarvamKey\":\"ok" "%TEMP%\pm_health.txt" >nul 2>nul && set "KEYST=ok"
findstr /c:"sarvamKey\":\"refused" "%TEMP%\pm_health.txt" >nul 2>nul && set "KEYST=refused"
exit /b 0
:server_has_key
set "HASKEY="
curl -s -m 2 "http://localhost:%PORT%/api/health" 2>nul | findstr /c:"\"sarvam\":true" >nul && set "HASKEY=1"
exit /b 0
:maternal_key
set "KEY_FROM="
if defined MATERNAL_CONFIG call :key_from_file "%MATERNAL_CONFIG%"
for /d %%D in ("%~dp0..\Plinkmind*" "%~dp0..\..\Plinkmind*" "%USERPROFILE%\Desktop\Plinkmind*" "%USERPROFILE%\Downloads\Plinkmind*" "%USERPROFILE%\Documents\Plinkmind*" "%USERPROFILE%\OneDrive\Desktop\Plinkmind*") do (
  if not defined SARVAM_API_KEY call :key_from_file "%%~fD\config.txt"
  if not defined SARVAM_API_KEY call :key_from_file "%%~fD\Plinkmind-Demo\config.txt"
)
exit /b 0
:key_from_file
if not exist "%~1" exit /b 0
for /f "usebackq tokens=1,* delims==" %%A in ("%~1") do if /i "%%A"=="SARVAM_API_KEY" if not "%%B"=="" set "SARVAM_API_KEY=%%B"
if defined SARVAM_API_KEY set "KEY_FROM=%~1"
exit /b 0

rem ---------------------------------------------------------------
rem  Sets UP=1 if the app answers on /api/health
rem ---------------------------------------------------------------
:is_up
set "UP="
where curl >nul 2>nul
if errorlevel 1 goto is_up_ps
curl -s -f -o nul -m 2 "http://localhost:%PORT%/api/health" && set "UP=1"
exit /b 0
:is_up_ps
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://localhost:%PORT%/api/health' | Out-Null; exit 0 } catch { exit 1 }" >nul 2>nul && set "UP=1"
exit /b 0

rem ---------------------------------------------------------------
rem  Sets LANIP to this computer's first IPv4 address
rem ---------------------------------------------------------------
:lan_ip
set "LANIP="
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do if not defined LANIP set "LANIP=%%a"
if defined LANIP set "LANIP=!LANIP: =!"
exit /b 0
