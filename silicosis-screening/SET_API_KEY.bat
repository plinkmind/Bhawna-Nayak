@echo off
setlocal EnableExtensions
title Silicosis Screening - Set Sarvam AI key
cd /d "%~dp0"
echo.
echo ============================================================
echo   Silicosis Screening - Sarvam AI key for voice
echo ============================================================
echo.
echo   The same key as the Plinkmind Maternal app works here.
echo   You do not need this step if the Maternal app is on this computer:
echo   start.bat then finds its key by itself.
echo.
echo   Paste the key below and press Enter. Tip: right-click in this window to paste.
echo   Leave it empty and press Enter to remove the key (offline voice only).
echo.
set "NEWKEY="
set /p "NEWKEY=  API key: "
if not exist "config.bat" (
  echo   config.bat is missing. Run setup.bat first.
  goto end
)
rem Replace the SARVAM_API_KEY line of config.bat, or add it.
powershell -NoProfile -Command "$k=$env:NEWKEY; if($k -eq $null){$k=''}; $k=$k.Trim(); $f='config.bat'; $t=[IO.File]::ReadAllLines($f); $done=$false; $t=$t | ForEach-Object { if($_ -match '^set SARVAM_API_KEY='){ $done=$true; 'set SARVAM_API_KEY='+$k } else { $_ } }; if(-not $done){ $t+= 'set SARVAM_API_KEY='+$k }; [IO.File]::WriteAllLines($f,$t)"
rem Also keep it in your Windows profile, so every new version of this app finds it.
powershell -NoProfile -Command "$k=$env:NEWKEY; if($k -eq $null){$k=''}; $d=Join-Path $env:APPDATA 'Plinkmind'; New-Item -ItemType Directory -Force -Path $d | Out-Null; $f=Join-Path $d 'sarvam_api_key.txt'; if($k.Trim()){ [IO.File]::WriteAllText($f,$k.Trim()) } elseif(Test-Path $f){ Remove-Item $f }"
if errorlevel 1 (
  echo   Could not change config.bat. Open it with Notepad and set SARVAM_API_KEY= yourself.
  goto end
)
echo.
if defined NEWKEY (
  echo   [OK] Key saved (also for future versions of this app). Run start.bat: it restarts the server with the key.
) else (
  echo   [OK] Key removed from config.bat.
)
:end
echo.
pause
