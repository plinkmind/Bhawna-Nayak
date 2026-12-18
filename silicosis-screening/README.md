# Plinkmind — AI-Acoustic Silicosis Screening

Working pilot software for the proposal to the Department of Mines, Geology & Health, Rajasthan.

| Part | Where | Who uses it |
|---|---|---|
| **Field app** | `/field/` | ASHA / ANM / CHO workers at mine sites and village camps, on any Android phone. Works offline. |
| **Registry & risk dashboard** | `/dashboard/` | District health officials, Pneumoconiosis Board staff, programme managers. |
| **Server + API** | `server.js` | Stores the registry, re-checks every recording, scores risk, creates referrals, sends records to the state portal. |

No outside packages. Only **Node.js 18 or newer** is needed.

## Demo on a Windows computer

Double-click **`setup.bat`** once. It checks for Node.js 18+, installs it with winget only if missing, runs the self-test and creates demo data. Then double-click **`start.bat`**: it starts the server in its own window and opens the dashboard and field app in the browser. Settings (port, password, field key, voice keys) are in `config.bat`. Step-by-step notes for presenters: `DEMO-README.txt`.

## Run it

```bash
node scripts/seed.js        # optional: 60 DEMO workers so the dashboard has something to show
node server.js              # http://localhost:8080
npm test                    # 53 automated checks: sound analysis, risk scoring, languages, uploads, registry access, cloud voice, ambulance, Sarvam AI, Sarvam key, HTTPS, MongoDB store
```

- Dashboard: `http://localhost:8080/dashboard/`, password `plinkmind-admin`
- Field app: `http://localhost:8080/field/`, field key `plinkmind-field`

**Before using it with real workers**, set your own secrets:

```bash
ADMIN_PASSWORD='long-random-password' FIELD_KEY='another-random-key' PORT=8080 node server.js
```

Phones only allow microphone access on **HTTPS**. For the demo the server does this itself: besides `http://localhost:8080` it answers on **`https://<this computer's Wi-Fi address>:8443/field/`** with a self-signed certificate it makes on first start (kept in `data/tls/`). The first time, the phone shows "Your connection is not private": tap **Advanced → Proceed**, and the microphone works. A phone that opens `http://<address>:8080` is sent to the https address automatically. `HTTPS_PORT=0` switches this off. For real use put the server behind a proper certificate (Nginx or Caddy with a domain, or a Render or Railway deploy). On `localhost`, the laptop's own browser works without HTTPS.

**Voice in the clickable preview (claude.ai artifact):** the preview has no server and no Sarvam, but it can take the viewer's real speech through claude.ai dictation (Chrome/Edge or the Claude desktop app; the first tap on the mic asks for permission). Without that permission it falls back to simulated answers.

## Local setup on Windows with VS Code

1. Install **Node.js 22 LTS** (nodejs.org) and **VS Code**. Unzip the project and open the `silicosis-screening` folder in VS Code (File > Open Folder).
2. Open a terminal in VS Code (Terminal > New Terminal) and run `npm install` (installs `mongodb` and `sarvamai`; the app itself has no other dependencies).
3. Copy `.env.example` to `.env` and fill in what you have:
   - `SARVAM_API_KEY`: from dashboard.sarvam.ai. Check it with `npm run check-sarvam` (prints a short Hindi reply).
   - `MONGODB_URI`: from MongoDB Atlas (below). Leave empty to keep data in `data/db.json` on this computer.
   - `ADMIN_PASSWORD`, `FIELD_KEY`: your own, before real worker data.
4. `npm run seed` (optional demo data), then `npm start`. Open `http://localhost:8080/dashboard/` and `http://localhost:8080/field/`.
5. `npm test` runs the 53 checks. Or simply double-click `start.bat` (it reads `.env` too).

## Database: MongoDB Atlas

Without `MONGODB_URI` the app keeps everything in `data/db.json` and recordings in `data/recordings/` (fine on one laptop). With `MONGODB_URI` it uses MongoDB: one collection per list (`workers`, `screenings`, `referrals`, `portalOutbox`, `ambulances`, `hospitals`), plus `recordings` (the chest-sound WAV files) and `meta`. Data survives restarts and redeploys. On the first start with an empty database, an existing `data/db.json` is copied in.

1. Create a free account at mongodb.com/atlas and a **free (M0) cluster**, region Mumbai (`ap-south-1`) so that health data stays in India.
2. **Database Access**: add a database user with a strong password (role: *Read and write to any database*).
3. **Network Access**: add your computer's IP for local use. For Render add `0.0.0.0/0` (Render has no fixed IP on the free plan; the password protects the database).
4. **Connect > Drivers > Node.js**: copy the string `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`, put in your password (special characters URL-encoded) and set it as `MONGODB_URI`. The database name is `MONGODB_DB` (default `silicosis`).
5. Start the app: the server window says `Database: MongoDB (silicosis)`. `/api/health` shows `"db":"mongodb"`. `npm run seed` fills the same database with demo data (it wipes it first).

If the database cannot be reached, the server stops with a message naming the likely cause (wrong user or password, or Network Access).

## Deploy online: GitHub + Render + MongoDB Atlas

The server serves the dashboard and the field app itself, so one Render web service is the whole app (one URL, no CORS setup).

1. **GitHub**: create a private repository and push this folder. `.gitignore` keeps out `.env`, `data/` and `node_modules/`; check with `git status` that `.env` is not listed before the first commit.
   ```bash
   git init && git add . && git commit -m "Silicosis screening"
   git branch -M main && git remote add origin https://github.com/<you>/silicosis-screening.git && git push -u origin main
   ```
   Also remove the key from `config.bat` (or keep `config.bat` out of the repository) before pushing.
2. **Render**: New > Blueprint > pick the repository. `render.yaml` sets up the web service: build `npm install --omit=dev`, start `node server.js`, health check `/api/health`, Node 22.
3. In the service's **Environment** tab set `MONGODB_URI`, `SARVAM_API_KEY`, `ADMIN_PASSWORD`, `FIELD_KEY` (the Blueprint asks for them). `HTTPS_PORT=0` and `MONGODB_DB=silicosis` are already set.
4. Deploy. Open `https://<service>.onrender.com/api/health`: `"ok":true,"db":"mongodb"`. The dashboard is `/dashboard/`, the field app `/field/` (phones get the microphone because Render serves HTTPS).
5. On each field phone: open the field app link, Settings > server stays as is, enter the `FIELD_KEY`, save.

Notes: the free Render plan sleeps after 15 minutes without visits (the first visit then takes up to a minute); the field app keeps screenings on the phone and sends them when the server answers. A Sarvam key changed in the dashboard is used at once but lasts only until the next restart on Render: change it in the Environment tab to keep it.

## How a screening flows

1. **Set up the phone** once: screener name, district, camp, field key.
2. **Worker**: search the offline registry (downloaded on each sync) or register a new worker: stone type, work done, years in mining.
3. **Symptoms**: breathlessness, cough over 3 weeks, chest pain, weight loss, past TB treatment.
4. **Consent**: read out in English and Hindi. No consent means no screening.
5. **Chest sounds**: 15 seconds at two places on the back. The phone's own noise filters are switched off and the sound is checked straight away. Too short, distorted, silent or drowned by machinery means a retake.
6. **Result**: risk score from 0 to 100, tier and next step, all shown offline.
7. **Upload**: automatic when there is signal. A day of offline screenings goes up in small batches (20 screenings or 8 MB each, `public/lib/batch.js`), each marked uploaded as soon as it arrives, so a dropped connection loses nothing. The server re-analyses the audio itself, scores again, and for tier 3 **creates a referral to the District Pneumoconiosis Board** and sends the record to the state portal.
8. **Board pathway** on the dashboard: Queued → Scheduled (appointment date) → Examined → Confirmed silicosis / Ruled out.
9. **Health passport**: a printable record per worker with history and a verification code.

## Risk score

`Risk = exposure (years × stone type × work done) + symptoms + smoking + chest-sound anomaly`, capped at 100.

| Tier | Score | Action |
|---|---|---|
| 3 · High | 60+ | Automatic referral to the District Pneumoconiosis Board |
| 2 · Moderate | 35–59 | Re-screen in 3 months |
| 1 · Low | below 35 | Re-screen in 12 months |

A worker is also put in tier 3 when the chest-sound anomaly is 0.75 or more with at least 5 years of exposure. They go up one tier when their score rises 15 or more points since the last screening. All weights are in `public/lib/risk.js` and should be set with the department's doctors.

## The acoustic model: read this

`public/lib/acoustic.js` does:

- band-pass filtering (100–1500 Hz)
- noise gating against the recording's own background noise
- quality checks
- feature extraction: breathing rate, crackles per breath, wheeze, high/low band ratio, spectral centroid

The final **anomaly score is a rule-based placeholder (`heuristic-0.1`)**. It has **not been trained or validated on patients** and must not be presented as able to detect silicosis.

The software is built to collect what a real model needs:

- every recording is stored as a WAV with its features
- when the Board records *Confirmed* or *Ruled out*, that recording becomes a labelled example
- **Data & portal → Export training dataset** gives the table for training and validating a classifier

Replace `anomalyFromFeatures()`, or call a trained model from it, once enough labelled cases exist. Plan for a clinical partner (for example, a medical college or NIOH), ethics approval and a validation study before any accuracy claims. As medical-device software it may also need CDSCO registration.

The **"Use demo sound"** link in the field app plays synthetic breathing (normal or with crackles) for training and demos. Results made with it are marked as demo.

## Sarvam AI: one key for the whole app

`SARVAM_API_KEY` (the same key as the Plinkmind Maternal app, see below) turns on everything here. The key stays on the server; phones never see it. Results are cached in `data/cache`, so the same question or sentence is paid for once. Without the key the app works as before (offline voice, browser voice, English letters). Code: `src/sarvam.js`, `src/voice-asr.js`, `src/letter.js`.

| What | Sarvam model | Where |
|---|---|---|
| Voice form and commands in all 22 languages | Saaras (speech to text) | field app mic button |
| **Questions read aloud** in Sarvam's voice (Hindi, Rajasthani, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, English; Assamese, Maithili, Dogri, Sanskrit, Nepali and Konkani with the nearest voice). Each form's questions are fetched at once, so there is no wait between them. Other languages use the phone's own voice. | Bulbul v3 (text to speech) | field app, "Read the questions aloud" |
| **"Explain to the worker"** button on the result: reads the result, next step and hospital out loud | Bulbul v3 | field app result |
| **Missing screen translations** filled from English (all of Bodo, Kashmiri, Manipuri, Santali; rarer messages in the other languages). Every `{placeholder}` and HTML tag must come back or the text is not used. Kept on the phone, so it works offline afterwards. Hand-made translations always win; Rajasthani keeps the Hindi screens. A note on the screen says that some text is machine-translated. | Sarvam Translate | field app, automatic |
| **Unclear answers** the phone could not read are understood by Sarvam's chat model | Sarvam 30B (105B as fallback) | voice form |
| **Worker letter** in the worker's language (the language the screening was done in; any other can be chosen): result, where to go, what to bring, what the doctor will do, the Board, how to protect the lungs. English under each line for hospital staff, a **Listen** button, Print / Save as PDF. | Sarvam Translate + Bulbul | Dashboard > Referrals > "Worker letter" (also in the worker panel), `/letter/<referral id>` |

Settings: `SARVAM_TTS_SPEAKER` (default `priya`), `SARVAM_TTS_PACE` (default 1.1), `SARVAM_CHAT_MODEL`. Machine translations, like the rest of the app's translations, must be checked by a native speaker before use with workers, especially the consent statement. The worker's spoken answers and the texts sent for translation go to Sarvam AI: include this in the consent and get the department's approval.

## Field app languages and voice

**Language switcher (top right of the field app): 24 languages.** English, Hindi, Rajasthani (Marwari) and all 22 scheduled languages of India: Assamese, Bengali, Bodo, Dogri, Gujarati, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu, Urdu. The choice is remembered on the phone. The dashboard stays in English.
- **Fully translated:** English, Hindi, Gujarati, Punjabi, Bengali (every message).
- **Main screens translated:** Rajasthani, Assamese, Dogri, Kannada, Konkani, Maithili, Malayalam, Marathi, Nepali, Odia, Sanskrit, Sindhi, Tamil, Telugu, Urdu. That covers the home and setup screens, the worker form, the steps, the **consent statement**, results and the voice questions. Rarer messages fall back to a related language (e.g. Rajasthani → Hindi, Konkani → Marathi → Hindi, Assamese → Bengali), then to English.
- **Marked * in the list (Bodo, Kashmiri, Manipuri, Santali):** not translated yet. The screens show Hindi, Urdu or Bengali until a native speaker fills in `public/field/i18n-extra.js`.
- Urdu, Sindhi and Kashmiri are shown right to left.
- Voice: Sarvam AI listens in the chosen language (all 22; Rajasthani as Hindi). Each answer also comes back in English, which the phone reads first, so names, districts, stone and work said in any language end up in the form's format.
- Translations: the first five are in `public/field/i18n.js`, the rest in `public/field/i18n-extra.js` (made from the lists in one place, easy to correct). They were drafted by AI: **a native speaker must check each language, especially the consent statement, before use with workers.**
- Have native speakers check the wording before field use.
- Stored data stays in one format whatever the language: names in Roman letters, digits, English option keys. This way the dashboard, reports and the state portal all read the same.

**Same key as the Plinkmind Maternal app.** If `SARVAM_API_KEY` is empty in `config.bat`, `start.bat` looks for the Maternal app on this computer (a `Plinkmind*` folder next to this one, or on the Desktop, in Downloads or Documents) and uses the key from its `config.txt`. `MATERNAL_CONFIG=` in `config.bat` points at that file directly. `SET_API_KEY.bat` saves a key in `config.bat` instead.

**Hands-free commands.** One tap on the mic, then speak commands one after another: "new screening" opens the worker form and goes straight on to its questions, then "next", "save", "upload", "ambulance". The microphone stays open for the whole session, and it stops after two turns with nothing said or a second tap. With cloud voice, commands are understood in every language (through the English version).

**Voice is Sarvam AI: set `SARVAM_API_KEY`.** Hugging Face is no longer used: no speech model is downloaded to the phone and there is no `HF_TOKEN`. The phone records one answer, trims the silence and sends it to this server, which asks Sarvam AI's speech-to-text (Saaras) for the answer in English and in the language spoken, both at once (`src/voice-asr.js`). It covers all 22 scheduled languages plus English, writes numbers as digits, keeps names, and is told the district, stone and work words to expect. In testing, each answer was in the form about 1.5 s after the worker stopped speaking. The API key stays on the server. Rajasthani is sent as Hindi. Cost is about ₹0.49 per minute of audio, so well under ₹1 per worker form. **The worker's spoken answers go to Sarvam AI: include this in the consent statement and get the department's approval before use with real workers.** Another provider (for example Bhashini) only needs a new function in `src/voice-asr.js`.

**Getting the right answer for each question.** Names (and village, mine) are asked from Sarvam in `translit` mode, so they come back in Roman letters and are never translated by meaning ("Kamal" stays Kamal). Other answers use `translate` (English, numbers as digits). Each question sends Sarvam only its own expected words (`keyterms`): district names for the district question, stone names for the stone question, kinds of work for the work question, none for name and age. The mic waits 0.35 s after the question is read out, and an "answer" that is just the question itself (the speaker heard by the mic) is ignored and listened for again. Rajasthani answers ("म्हारा नाम…", "लाल पत्थर", "पत्थर काटूं") are understood.

**Checking what voice heard.** Settings > Voice > "What voice heard" lists the last 20 answers: question, what Sarvam returned (as spoken and in English/Roman letters) and what was filled. The server window prints the same for each answer (`voice [name, hi] heard: "…" | translit: "…"`); set `VOICE_LOG=0` to turn that off.

**Without the key, or without signal,** the mic says so ("Voice needs Sarvam AI…" / "Voice needs internet…") and the form is typed as usual. If Sarvam does not answer for one answer, the app says so and that answer can be said again or typed.

**Voice starts by itself on each page** (Settings > Voice, on by default): when Step 1–5 opens, voice explains the page and asks its questions; the mic button stops or restarts it.

**When voice does not hear you: Settings > Voice > "Test microphone".** It records 5 seconds and shows which microphone is used, how loud the voice reaches it, and what Sarvam heard, or the exact reason it could not (key refused, no credit, a setting Sarvam does not take, no signal). The mic button's red ring grows with the voice while it listens. Microphone problems are named: blocked for the page (how to allow it), no microphone, microphone used by another program, or one tap needed first. If Sarvam refuses a setting, the server retries with simpler settings and remembers the one that works; the server window prints each answer and each failure.

**Required fields must be filled.** Required questions are asked up to 3 times; any still empty (district, stone and work included) are asked again in a second round, and Next does not go on without them. Consent must be given to go on.

**Where the key is kept.** `SET_API_KEY.bat`, and `start.bat` whenever it finds a key, also keep it in your Windows profile (`%APPDATA%\Plinkmind\sarvam_api_key.txt`), so a new version unzipped into a new folder finds it by itself. `start.bat` looks in: `config.bat`, that profile copy, the Maternal app, older Silicosis folders, and otherwise asks for the key once. If a server without the key is still running, `start.bat` restarts it with the key.

**Voice (round mic button): one tap guides the whole screening.** On every page voice first explains the page, then asks its questions (each **once**: an unclear answer is left for typing), then listens for a command.
- **Step 1, worker:** the six fields the risk score needs (name, age, district, stone, work, years in mining), then sex and smoking, then for each other field "Fill in mobile? Yes or no?" (mobile, village, block, mine/employer, worker ID): only a yes asks for it.
- **Step 2, symptoms:** each symptom is read out; yes ticks it, no leaves it.
- **Step 3, consent:** the consent statement is read out, then "Did the worker agree? Yes or no?".
- **Step 4, chest sounds:** the instructions for the place on the back are read out; "start recording" starts it. While it records, voice is silent and its own microphone is closed, so the chest recording is not disturbed. Then "use" (or "ok") keeps it, "retake" records again, "skip" skips the place.
- **Step 5, result:** the result, next step and hospital are read out; "save" saves.
- **Commands** in every language: new screening, next, back, repeat (explain the page again), start recording, use, retake, skip, save, upload, ambulance.
On the setup screen it asks for name, district and camp.
- The questions are shown in the chosen language and read aloud in Sarvam's voice (the phone's own voice for languages Sarvam does not speak).
- Each answer is converted to the form's format:
  1. Read on the phone: the English version first, then the words as spoken: digits of any Indian script, Hindi/English number words, Hindi names in Roman letters, yes/no and district/stone/work keywords.
  2. If still not understood, Sarvam's chat model on the server reads it (`/api/voice/field`).
- Each question is read once. If nothing is heard, or the answer does not fit the question, voice says only "Please say it again" once (not the whole question), then leaves the field for typing. Tap the mic again to stop.
- **Answers are checked:** a name must look like a name ("Ready", "Okay", "Yes", a district or a number are refused); age 14–100; years in mining at most age − 10; mobile numbers 10 digits.
- **Soft and loud voices:** the microphone uses the browser's echo cancellation, noise suppression and automatic gain; speech is detected against the room's own noise level (so a soft voice counts), voice waits up to 7 s for an answer, and each answer's volume is evened out before it goes to Sarvam.
- **District, stone and work done start on "Select"** (no default), so nothing looks answered until it is; Next asks for them.
- **Every page is explained when it opens**, also when Next or Back is pressed by hand (Sarvam voice, when "Read the questions aloud" is on).
- **Commands** elsewhere, in every language: new screening, next, save, recording, upload, ambulance.
- **Speed:** listening stops 0.8 s after the speaker stops; the microphone stays open for the whole session; all questions of a form are fetched as audio at once.
- **Fast voice (Settings > Voice, off by default):** only for when Sarvam AI is not set up: the browser's Web Speech API (Chrome/Edge/Android). The audio then goes to the browser vendor's speech service, so get consent/approval before using it with real workers. "Read the questions aloud" can also be switched off.
- **The health worker checks the form before pressing Next.**

## Ambulance and live location (tier 3)

On the result screen of a tier-3 worker the field app shows a red **Ambulance** button (or say "ambulance", in any language with cloud voice). It opens a screen that:

- **calls 108** (the phone's dialer: this call is what sends the ambulance; the app is not connected to the 108/EMRI dispatch system),
- **sends an ambulance request** to the dashboard with the worker, risk, nearest hospital and the phone's location,
- **shares live GPS** every few seconds while the screen is open (the screen is kept awake; a locked phone stops sharing),
- **shares a tracking link** by WhatsApp, SMS or the phone's share menu. The link (`/track/<token>`) opens a live map for the crew, hospital or family without a login. It holds only the worker's name, age, village, risk tier and symptoms, the destination hospital and the position: no phone number or worker ID. It uses a random token, and shows nothing 2 hours after the trip ends (24 hours at most).

Without signal, 108 can still be called and an SMS with the map position can still be sent; the request goes up as soon as there is signal. The trip is remembered on the phone and goes on after the app is reopened. The referral of that worker becomes **urgent**.

**Dashboard > Ambulance** lists the trips going on now (red count in the menu), refreshes every 10 s, and lets the control room set the status (requested → on the way → picked up → at hospital → closed) and the vehicle number; the phone shows both. "Live map" opens the tracking page.

The tracking link works for other people only when the server has a public https address (a phone also needs https for GPS and the microphone). From `http://localhost` the link opens only on that computer, and the app says so. The map uses OpenStreetMap tiles (internet needed); Leaflet is bundled in `public/vendor/leaflet`.

## Hospital referrals and reports

A tier-3 (high-risk) worker gets a referral that includes a **hospital for a chest consultation**, alongside the District Pneumoconiosis Board.

- **Which hospital:** if the phone shared the camp's location when the screening started, it is the nearest hospital in the directory (straight-line km). Otherwise it is a hospital in the worker's district.
- **Where it shows:** the field app shows the hospital on the result screen, offline, from the list it downloads on each sync.
- **Hospitals page (dashboard):** add, edit or turn off hospitals (name, type, department, address, phone, location, Board site). The defaults are one Government District Hospital per district, with **approximate** headquarters locations, and should be corrected.
- **Changing the hospital:** a referral's hospital can be changed from the worker's panel on the dashboard.
- **Referral report:** the **Report** button on the Referrals page, or "Referral report" in the worker's panel, opens a printable letter to the hospital (Print / Save as PDF). It holds the worker's details, exposure, score breakdown, symptoms, chest-sound findings, history and the tests requested (chest X-ray with ILO reading, spirometry, sputum for TB), plus a section for the examining doctor. URL: `/report/<referral id>` (dashboard login needed).

## Field app remembers its setup

Settings are saved in the browser (with a request for persistent storage), so the setup screen appears only once per browser. Requests to `127.0.0.1` are redirected to `localhost`, so they share one saved setup. On the demo computer, `FIELD_AUTO_SETUP=1` with `FIELD_SCREENER`, `FIELD_DISTRICT` and `FIELD_CAMP` (in `config.bat`) lets the field app set itself up with no setup screen at all. This only answers requests from the same computer, and never through a reverse proxy. Keep it off on a server.

## State portal integration

`src/portal.js` keeps an outbox of every screening, referral and board result. With no `PORTAL_URL` set it runs in **mock** mode. Once the department gives API access:

```bash
PORTAL_URL='https://…/api/screenings' PORTAL_TOKEN='…' node server.js
```

Messages are POSTed as JSON with an `Idempotency-Key` and retried every minute until accepted. Only `toPortalPayload()` should need changing to match their format.

## Files

```
server.js                 HTTP server, API, referral automation, health passport
src/store.js              JSON-file storage (data/db.json + data/recordings/*.wav)
src/portal.js             state portal outbox / adapter
src/sarvam.js             Sarvam AI: speech, translation, chat, with caching
src/voice-asr.js          cloud speech recognition (Sarvam AI) for the voice form
src/letter.js             worker letter in the worker's language
src/ambulance.js          ambulance requests, live location, tracking links
public/track/             public live-tracking page for one ambulance trip
public/vendor/leaflet/    map library (BSD-2), bundled
public/lib/risk.js        risk engine (shared by phone and server)
public/lib/acoustic.js    chest-sound pipeline (shared by phone and server)
public/lib/synth.js       synthetic breathing sounds for tests and demos
public/lib/batch.js       uploads in batches (shared by phone and tests)
public/field/             field app (installable, offline service worker; voice.js = mic button, ambulance.js = ambulance screen, i18n-auto.js = machine translations)
public/dashboard/         registry & risk dashboard
scripts/seed.js           demo data
test/core.test.js         automated tests
test/sync.test.js         upload tests: batching, size limit, a 90-screening camp, district-only registry
test/voice.test.js        cloud voice tests (with a fake speech service)
test/ambulance.test.js    ambulance: request, live location, dashboard, tracking link privacy and expiry
test/sarvam.test.js       Sarvam voice, translations, chat and worker letter (with a fake Sarvam)
setup.bat / start.bat     Windows demo: install what is missing / start and open the browser
SET_API_KEY.bat           save a Sarvam AI key in config.bat (not needed if the Maternal app is on this computer)
config.bat                demo settings for start.bat
```

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/sync` | `x-field-key` | Upload screenings (idempotent by `clientId`), get the registry of the phone's district back. `district` is required (400 without a valid one); send `withRegistry: false` on all but the last batch |
| GET | `/api/field/check` | `x-field-key` | Test a field key |
| GET | `/api/voice/status` | `x-field-key` | What Sarvam does here (`{cloud, tts, translate, ttsLangs}`) |
| POST | `/api/voice/tts` | `x-field-key` or bearer | `{lang, text}` → WAV (Sarvam voice, cached) |
| POST | `/api/i18n` | `x-field-key` | `{lang, items}` → `{strings}` machine translations of missing screen texts |
| GET | `/letter/:referralId?lang=&t=` | dashboard token | Worker letter in their language |
| POST | `/api/ambulance` | `x-field-key` | New ambulance request → `{id, token, trackPath, hospital}` |
| POST | `/api/ambulance/:id/location`, `/end` | `x-field-key` + trip token | Live position / stop sharing → `{status, vehicle}` |
| GET | `/api/track/:token` | trip token | Public tracking data (crew, hospital, family) |
| GET | `/api/ambulances`, PATCH `/api/ambulances/:id` | bearer | Dashboard: trips, `{status, vehicle, note, hospitalId}` |
| POST | `/api/voice/asr` | `x-field-key` | `{lang, wav}` (base64 16 kHz WAV) → `{text, en, ms}` |
| POST | `/api/login` | — | Dashboard login → bearer token |
| GET | `/api/stats` | bearer | Overview numbers |
| GET | `/api/workers?q=&district=&tier=` | bearer | Registry |
| GET | `/api/workers/:id` | bearer | Worker, screenings, referrals, portal log |
| GET | `/api/referrals?status=&district=` | bearer | Board queue |
| PATCH | `/api/referrals/:id` | bearer | `{status, appointmentDate, note}` |
| GET | `/api/export/workers.csv`, `/api/export/dataset.csv` | bearer | Exports |

## Before a real pilot

- [ ] HTTPS hosting in India (health data), backups of `data/`
- [ ] Own passwords; one field key per district or device. Named user accounts are a natural next step.
- [ ] Move storage to MongoDB or PostgreSQL past a few thousand workers (only `src/store.js` changes)
- [ ] Review the consent text and Hindi wording with the department; add a privacy notice under the DPDP Act
- [ ] Agree risk weights and tier thresholds with medical experts
- [ ] Get the portal API spec and Pneumoconiosis Board contact flow from the department
- [ ] Test microphones on the phones health workers actually carry; bottom-mic placement varies by model
- [ ] Clinical data collection and model validation (see above)
