@echo off
rem ===== Demo settings. Open with Notepad to change. =====
rem Port the app runs on
set PORT=8080
rem Dashboard password and field-app key. Change them before using real worker data.
rem Use letters, numbers, - and _ only. Do not use ! or spaces.
set ADMIN_PASSWORD=plinkmind-admin
set FIELD_KEY=plinkmind-field
rem Sarvam AI key (from dashboard.sarvam.ai, the same key as the Plinkmind Maternal app). It turns on: voice form and
rem commands in all Indian languages, questions read aloud, missing screen translations, the worker letter.
rem The worker's spoken answers then go to Sarvam AI. Without the key the app works, but voice is off (answers are typed).
set SARVAM_API_KEY=
rem Empty? start.bat then uses the key of the Plinkmind Maternal app if it finds it (its config.txt).
rem To point at that file yourself:  set MATERNAL_CONFIG=C:\path\to\Plinkmind-Demo\config.txt
rem Field app on THIS computer sets itself up with these, so nobody fills the setup screen.
rem Set FIELD_AUTO_SETUP=0 to always show the setup screen. District must be one of the Rajasthan districts in the app.
set FIELD_AUTO_SETUP=1
set FIELD_SCREENER=Demo Screener
set FIELD_DISTRICT=Karauli
set FIELD_CAMP=Demo camp
