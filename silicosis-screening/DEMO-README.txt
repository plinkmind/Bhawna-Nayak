PLINKMIND SILICOSIS SCREENING - DEMO ON ANY WINDOWS COMPUTER
=============================================================

Needs: Windows 10 or 11. Internet the first time (to install Node.js, and for the voice model).


FIRST TIME ON A NEW COMPUTER
----------------------------
1. Before unzipping: right-click the zip > Properties > tick "Unblock" (if shown) > OK.
   Then right-click > Extract All.
2. Open the extracted folder and double-click  setup.bat
   - It checks for Node.js 18+ and installs it only if missing (via winget).
   - Anything already present is skipped.
   - It runs a quick self-test and creates 60 demo workers.
   If Windows shows "Windows protected your PC", click "More info" > "Run anyway".
3. When it says "Setup complete", close it.


EVERY TIME YOU DEMO
-------------------
1. Double-click  start.bat
2. Your browser opens two tabs:
     Dashboard  - password:  plinkmind-admin
     Field app  - opens straight on its home screen. It sets itself up from
                  config.bat (FIELD_SCREENER, FIELD_DISTRICT), so there is no setup
                  screen. After the first time it remembers its settings.
3. To stop: close the window named "Silicosis Screening Server".


DEMO SCRIPT (5 minutes)
-----------------------
1. Dashboard > Overview: workers screened, risk tiers, districts.
2. Field app > + New screening > type "ram" > pick a worker > Next.
3. Tick a symptom > Next > tick consent > Next.
4. At each chest site click "demo with crackles" > "Use this recording".
5. Save. A tier-3 result shows the nearest hospital for a chest consultation, and on upload
   creates a referral (hospital + Pneumoconiosis Board).
5a. "Explain to the worker" on the result reads the result and hospital out loud (Sarvam voice).
    Dashboard > Referrals > "Worker letter": the letter in the worker's language, with Listen and Print.
    Field app in Santali, Bodo, Kashmiri or Manipuri: the screens fill in by machine translation (Sarvam AI).
5b. AMBULANCE (tier 3): on the result press the red "Ambulance" button (or say "ambulance").
   "Call 108" opens the phone's dialer. The request shows on Dashboard > Ambulance with the
   live location. "Share live location" / WhatsApp / SMS send the tracking link; the dashboard's
   "Live map" opens the same page. Set "Ambulance on the way" + a vehicle number on the dashboard:
   the phone shows it. "Stop sharing" ends the trip. (The browser asks to allow location.)
6. Dashboard > Referrals: the new referral is at the top. Click "Report" for the printable
   referral letter (Print / Save as PDF). Click the worker for history, recordings, passport,
   and to change the hospital.
7. Dashboard > Hospitals: edit the hospital list (names, phones, locations).
Language: top right of the field app - 24 languages: English, Hindi, Rajasthani
  (Marwari) and the 22 scheduled languages of India.
  Screens, consent statement, results and voice questions switch to that language.
  Languages marked * (Bodo, Kashmiri, Manipuri, Santali) still show Hindi/Urdu/
  Bengali screens until a native speaker translates them.
  The translations were drafted by AI: have a native speaker check them
  (especially the consent statement) before use with real workers.
Voice: click the round mic button (bottom right) on the worker form.
  - Same key as the Plinkmind Maternal app: if the Maternal app is on this computer
    (Desktop, Downloads, Documents, or next to this folder), start.bat uses its key by itself.
    Or run SET_API_KEY.bat and paste the key.
  - ONE TAP, THEN SPEAK: say "new screening", answer the questions, then "next", "save",
    "upload" or "ambulance". The mic stays on until nothing is said twice, or tap it again.
  - Voice is Sarvam AI (Hugging Face is no longer used, nothing is downloaded).
    Every language is understood in about a second. start.bat shows "Sarvam AI: ON".
    Without the key the mic says "Voice needs Sarvam AI" and the form is typed.
    The spoken answers go to Sarvam AI.
  - ONE TAP guides the whole screening. On each page voice explains the page, then asks:
      Step 1: name, age, district, stone, work, years, sex, smoking, then "Fill in mobile?
              Yes or no?" for mobile, village, block, mine and worker ID.
      Step 2: each symptom, yes or no.   Step 3: reads the consent, then "agreed? yes/no".
      Step 4: reads the instructions; say "start recording", then "ok" (or "retake", "skip").
      Step 5: reads the result; say "save".
    Each question is asked once. Answer when the mic turns red. Say "next" / "back" / "repeat".
  - Names become Roman letters, numbers become digits, whatever the language.
  - Tap the mic again to stop. Anywhere else, say: new screening, next, save, upload.
  - Speed: it stops listening as soon as the worker stops talking.
  - Wrong answer filled? Settings > Voice > "What voice heard" shows, for the last 20
    answers, what Sarvam heard and what was filled. The server window shows it too.
  - Voice needs internet. Without signal, type the answers.
  - "Read the questions aloud" can be switched off to save time.


SETTINGS  (open config.bat with Notepad)
----------------------------------------
PORT            change if 8080 is busy (e.g. 3000)
ADMIN_PASSWORD  dashboard password
FIELD_KEY       field app key
FIELD_AUTO_SETUP  1 = the field app on this computer sets itself up (no setup screen)
FIELD_SCREENER    name shown in the field app
FIELD_DISTRICT    district, e.g. Karauli, Jaipur, Bharatpur
FIELD_CAMP        camp name
SARVAM_API_KEY    Sarvam AI: voice, read-aloud, translations, worker letters (same key as the Maternal app)


GOOD TO KNOW
------------
- Fresh demo data: delete the "data" folder, then run setup.bat again.
- Always open the app at http://localhost:8080 (start.bat does this). The browser keeps
  settings per address, so another address would ask for setup again.
- Phone on the same Wi-Fi: start.bat shows an address like http://192.168.x.x:8080/field/
  On phones the microphone needs HTTPS, so use the demo sounds there.
- The chest-sound score is a placeholder model, not clinically validated. Do not present it
  as a diagnosis.
- All data stays on this computer, in the "data" folder.
