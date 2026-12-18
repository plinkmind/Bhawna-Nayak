/*
 * Voice for the field app: fill the REQUIRED fields of the worker form (name, age, district, stone,
 * work, years in mining) and the setup screen by speaking, and give commands hands-free.
 *
 * All voice processing is done by Sarvam AI, through this app's server (which keeps SARVAM_API_KEY,
 * the same key as the Plinkmind Maternal app). No speech model is downloaded to the phone.
 *   - Speech to text (Saaras): each answer comes back in the language spoken and in English,
 *     in about a second, for all 22 scheduled languages. See src/voice-asr.js.
 *   - Questions read aloud (Bulbul), with the phone's own voice for languages Sarvam does not speak.
 *   - Answers still unclear are read by Sarvam's chat model on the server (/api/voice/field).
 * Optional: Settings > Voice > "Fast voice recognition" uses the browser's own speech service
 * when Sarvam is not set up (the audio then goes to that service).
 * Without the Sarvam key, or without signal, the mic says so: the form can always be typed.
 *
 * Each answer is read on the phone (speech-parse.js): the English version first, then the words as
 * spoken (digits of any Indian script, number words, names in Roman letters, district/stone/work
 * keywords). The form keeps one format whatever the language: names in Roman letters, digits,
 * option keys. Tap the mic again to stop.
 */
const COMMAND_SECONDS = 4;
const SILENCE_MS = 1100;     // stop listening this long after the speaker stops (a short pause mid-answer is kept)
const NO_SPEECH_MS = 8000;   // give up if nobody speaks

const S = window.PMSpeech, I = window.PMI18n, T = I.t;
const $ = id => document.getElementById(id);
const visible = id => { const el = $(id); return !!el && !el.hidden; };
const SIM = (window.PMPreview && window.PMPreview.voiceSim) || null; // the clickable preview has no microphone

// ---------------------------------------------------------------- real voice inside the clickable preview
// The preview page (a claude.ai artifact) cannot open the microphone itself, but the platform can give it the
// viewer's speech as text ("dictation"). When it does, the preview listens for real; otherwise answers stay simulated.
let dict = null, dictWords = [], dictPartial = '', dictLastAt = 0, dictListening = false, dictState = 'idle', dictRefused = '', lastSpoken = '';
const dictLive = () => !!dict && dictState !== 'idle' && !dictRefused;
(function () {
  if (!SIM) return;
  let CL = null; try { CL = window.claude || (window.parent && window.parent.claude) || null; } catch (e) { CL = null; }
  if (!CL || typeof CL.use !== 'function') return;
  CL.use('dictation').then(d => {
    if (!d) return;
    dict = d;
    d.onPartial(({ text }) => { dictPartial = text || ''; if (dictPartial) dictLastAt = Date.now(); if (dictListening && dictPartial) say('🎤 ' + dictPartial); });
    d.onFinal(({ text }) => {
      const t = String(text || '').trim(); if (!t) return;
      // the question read aloud by the laptop's speaker comes back through the mic: not an answer
      // (a long phrase made almost only of the question's own words; a short answer like "drilling work" is kept)
      const clean = x => S.norm(x || '').replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
      const ws = clean(t), q = new Set(clean(lastSpoken));
      if (ws.length >= 4 && q.size && ws.filter(w => q.has(w)).length / ws.length >= 0.7) return;
      dictWords.push(t); dictLastAt = Date.now();
    });
    d.onState(({ state, reason }) => {
      dictState = state;
      if (state === 'idle' && reason && ['not_granted', 'unavailable'].includes(reason)) dictRefused = reason;
    });
  }).catch(() => { /* no dictation: simulated answers */ });
})();
function dictLang() {
  const base = String(I.speechBase || I.lang || 'en').slice(0, 2);
  return ['en', 'hi', 'gu', 'mr', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'ur', 'or'].includes(base) ? { language: base + '-IN' } : {};
}
// Must run straight from a tap (the platform asks the viewer once for permission).
function dictStart() {
  if (!dict || dictRefused || dict.active()) return;
  dictState = 'starting';
  dict.start(dictLang()).catch(e => {
    const code = (e && e.code) || 'upstream_error';
    dictState = 'idle';
    if (code === 'not_granted' || code === 'unavailable') { dictRefused = code; say(T('v.dictOff'), 'err'); }
  });
}
function dictStop() { if (dict && dict.active()) dict.stop().catch(() => {}); }
/** One answer from dictation: waits for words, then for a short pause after them. */
async function dictHear(seconds) {
  const btn = $('voice-btn');
  // let the end of the question (heard through the speaker) settle first
  const settle = Date.now(); while (dictPartial && Date.now() - settle < 1500 && !cancelled) await sleep(100);
  dictWords = []; dictPartial = ''; dictListening = true; btn.classList.add('on');
  const t0 = Date.now();
  try {
    while (!cancelled && dictLive()) {
      await sleep(100);
      const now = Date.now(), got = dictWords.length > 0;
      if (got && !dictPartial && now - dictLastAt > 1300) break;      // spoke, then paused
      if (!got && !dictPartial && now - t0 > (seconds + 6) * 1000) break; // nobody spoke
      if (now - t0 > (seconds + 14) * 1000) break;                     // a very long answer
    }
  } finally { dictListening = false; btn.classList.remove('on'); }
  const text = (dictWords.join(' ') + (dictWords.length ? '' : ' ' + dictPartial)).replace(/\s+/g, ' ').trim();
  return { text: S.cleanHeard(text) };
}
// Any tap that starts voice in the preview (the mic, New screening, Next ...) also starts dictation.
document.addEventListener('click', e => {
  if (!dict || dictRefused) return;
  const b = e.target.closest && e.target.closest('button, a, [role=button]'); if (!b) return;
  if (b.id === 'voice-btn' ? !busy : vset().auto) dictStart();
}, true);

// ---------------------------------------------------------------- voice settings (Settings screen)
const store = window.PMStorage || { getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* none */ } } };
function vset() { try { return Object.assign({ fast: false, speak: true, auto: true }, JSON.parse(store.getItem('pm-voice') || '{}')); } catch (e) { return { fast: false, speak: true, auto: true }; } }
function saveVset(v) { store.setItem('pm-voice', JSON.stringify(v)); }

// Fast mode: the browser's own speech recognition (Chrome, Edge, Android). Needs internet; the audio goes to that service.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let fastBroken = false; // the browser's service refused (e.g. no network): not used again this session
// Also used by itself when the server has no Sarvam key, or Sarvam refused it (401/403): the form keeps
// working by voice instead of failing on every answer.
function sarvamDown() { return cloudInfo.keyStatus === 'refused' || cloudInfo.keyStatus === 'none'; }
function useFast() { return !!SR && !SIM && !fastBroken && navigator.onLine && (vset().fast || sarvamDown()); }
function listenFast(maxSec) {
  return new Promise(resolve => {
    let text = '', done = false, rec;
    const fin = () => { if (done) return; done = true; clearTimeout(tm); clearInterval(iv); try { rec.stop(); } catch (e) { /* stopped */ } resolve(text.trim()); };
    try {
      rec = new SR();
      rec.lang = I.speech; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onresult = e => { text = Array.from(e.results).map(r => r[0].transcript).join(' '); };
      rec.onerror = e => { if (['not-allowed', 'service-not-allowed', 'network', 'language-not-supported'].includes(e.error)) fastBroken = true; fin(); };
      rec.onend = fin;
      rec.start();
    } catch (e) { fastBroken = true; return resolve(''); }
    const tm = setTimeout(fin, (maxSec + 4) * 1000);
    const iv = setInterval(() => { if (cancelled) fin(); }, 100);
  });
}

// ---------------------------------------------------------------- cloud recognition (through our server)
function fieldCfg() { try { return JSON.parse(localStorage.getItem('pm-cfg') || '{}'); } catch (e) { return {}; } }
let cloud = null; // null: not asked yet; true/false: the server said so
let cloudInfo = {}; // { tts, ttsLangs } from the server: Sarvam voice for reading aloud
let cloudAt = 0;
function checkCloud() {
  if (SIM || !navigator.onLine) return Promise.resolve(false);
  // "off" is asked again after 30 s: a key fixed on the server (dashboard > Data & portal) is picked up without a reload
  if (cloud === true || (cloud === false && Date.now() - cloudAt < 30000)) return Promise.resolve(cloud);
  cloudAt = Date.now();
  const c = fieldCfg();
  if (!c.key) return Promise.resolve(false); // Settings not saved yet: no key to ask with
  return fetch((c.server || '') + '/api/voice/status', { headers: { 'x-field-key': c.key || '' } })
    // a refused key (401, e.g. before Settings are saved) or a server error is not remembered: ask again next time
    .then(r => (r.ok ? r.json() : null)).then(j => { if (!j) return false; cloudInfo = j; return (cloud = !!j.cloud); })
    .catch(() => false); // no network: ask again next time
}

// ---------------------------------------------------------------- Sarvam voice (reading aloud)
// Spoken audio comes from the server (cached there and here), so each question is fetched once.
const ttsCache = new Map();
let playing = null;
function cloudTts(text) {
  if (SIM || !navigator.onLine || !cloudInfo.tts || (cloudInfo.ttsLangs || []).indexOf(I.lang) < 0 || !text) return null;
  const k = I.lang + '|' + text;
  if (!ttsCache.has(k)) {
    const c = fieldCfg();
    ttsCache.set(k, fetch((c.server || '') + '/api/voice/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-field-key': c.key || '' }, body: JSON.stringify({ lang: I.lang, text })
    }).then(r => (r.ok ? r.blob() : Promise.reject(new Error('tts ' + r.status)))).then(b => URL.createObjectURL(b))
      .catch(e => { ttsCache.delete(k); throw e; }));
  }
  return ttsCache.get(k);
}
function playUrl(url) {
  return new Promise(resolve => {
    const a = new Audio(url); playing = a;
    let done = false; const fin = () => { if (!done) { done = true; if (playing === a) playing = null; setTimeout(resolve, 80); } };
    a.onended = fin; a.onerror = fin;
    a.play().catch(fin);
    setTimeout(fin, 25000);
  });
}
function stopSpeaking() {
  try { if (playing) { playing.pause(); playing = null; } speechSynthesis.cancel(); } catch (e) { /* nothing playing */ }
}
/** Speak with Sarvam's voice. Resolves false if it is not available (then the phone's own voice is used). */
async function speakCloud(text) {
  const p = cloudTts(text);
  if (!p) return false;
  try {
    const url = await Promise.race([p, sleep(5000).then(() => { throw new Error('slow'); })]);
    if (cancelled) return true;
    await playUrl(url); return true;
  } catch (e) { return false; }
}
function toBase64(buf) {
  const u = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(bin);
}
/** Send one answer (16 kHz audio) to the server. Resolves { text, en }. */
async function cloudRecognise(audio, kind) {
  const c = fieldCfg(), ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch((c.server || '') + '/api/voice/asr', {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-field-key': c.key || '' },
      body: JSON.stringify({ lang: I.lang, kind: kind || '', wav: toBase64(window.PMAcoustic.encodeWav(audio, 16000)) })
    });
    if (r.status === 503) cloud = false; // switched off on the server: use the phone from now on
    if (!r.ok) {
      let j = {}; try { j = await r.json(); } catch (e) { /* no body */ }
      // Sarvam refused the key: from now on the browser's own speech recognition, and its own voice
      if (j.keyRefused) { cloud = false; cloudInfo = Object.assign({}, cloudInfo, { keyStatus: 'refused', tts: false, translate: false }); }
      const x = new Error(j.error || ('HTTP ' + r.status)); x.keyRefused = !!j.keyRefused; throw x;
    }
    return await r.json();
  } finally { clearTimeout(tm); }
}


// ---------------------------------------------------------------- bubble + spoken prompts
let hideTimer;
function say(text, kind) {
  const m = $('voice-msg'); m.textContent = text; m.className = 'msg' + (kind ? ' ' + kind : '');
  clearTimeout(hideTimer);
  if (kind) hideTimer = setTimeout(() => { m.textContent = ''; }, kind === 'ok' ? 7000 : 12000);
}
function voiceFor(lang) {
  try {
    const vs = speechSynthesis.getVoices(), re = new RegExp('^' + lang + '(-|_|$)', 'i');
    return vs.find(v => re.test(v.lang) && /IN$/i.test(v.lang)) || vs.find(v => re.test(v.lang)) || null;
  } catch (e) { return null; }
}
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) { /* no speech output */ }
/** Speak the question in the app's language: Sarvam's voice when the server has the key, otherwise the
 *  browser's voice if it has one for the language (the bubble always shows the text). */
async function speak(text) {
  lastSpoken = text;
  if (!vset().speak) return;
  if (await speakCloud(text)) return;
  return browserSpeak(text);
}
/** Tapped on purpose (e.g. "Explain to the worker"): speaks even when reading questions aloud is off. */
window.PMSpeak = async function (text) {
  await checkCloud();
  if (await speakCloud(text)) return true;
  await browserSpeak(text); return !!voiceFor(I.speechBase);
};
window.PMSpeakStop = stopSpeaking;
function browserSpeak(text) {
  return new Promise(resolve => {
    const v = voiceFor(I.speechBase); // e.g. Rajasthani and Maithili use a Hindi voice
    if (!v) return resolve();
    let done = false; const fin = () => { if (!done) { done = true; setTimeout(resolve, 120); } };
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = 1.15;
      u.onend = fin; u.onerror = fin;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
      setTimeout(fin, 8000);
    } catch (e) { fin(); }
  });
}
// Listening starts right after the question has been read, without an extra pause.

// ---------------------------------------------------------------- microphone
let cancelled = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Down to 16 kHz for Sarvam. Each new sample is the average of the original samples it stands for (a low-pass
// filter): just picking every third sample folds the hiss of s, sh, f into the voice and Sarvam mishears it.
function resample(x, from, to) {
  if (from === to) return x;
  const r = from / to, out = new Float32Array(Math.floor(x.length / r));
  for (let i = 0; i < out.length; i++) {
    const a = i * r, b = Math.min(x.length, a + r);
    let sum = 0, n = 0;
    for (let k = Math.floor(a); k < b; k++) { sum += x[k]; n++; }
    out[i] = n ? sum / n : 0;
  }
  return out;
}
/** Record until the speaker stops (or maxSec). Returns 16 kHz audio and whether anyone spoke. */
// The microphone stays open for a whole voice session (all questions and commands), so each answer
// starts listening at once instead of opening the mic and measuring the room noise again.
let mic = null;
async function openMic() {
  // a mic that was unplugged or switched off is opened again
  if (mic && mic.stream.getAudioTracks().some(t => t.readyState === 'live') && mic.ctx.state === 'running') return mic;
  if (mic) closeMic();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw micError('insecure');
  let stream;
  // Echo cancellation keeps the question (from the speaker) out; automatic gain evens out soft and loud voices.
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
  catch (e) {
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'NotSupportedError' || e.name === 'PermissionDeniedError') throw micError('blocked');
    if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError' || e.name === 'DevicesNotFoundError') throw micError('none');
    if (e.name === 'NotReadableError' || e.name === 'TrackStartError' || e.name === 'AbortError') throw micError('busy');
    const x = new Error(T('v.mic.fail', { e: e.name + ': ' + e.message })); x.mic = 'fail'; throw x;
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  // The browser may keep sound off until the page is tapped (voice that starts by itself): don't wait forever.
  if (ctx.state !== 'running') { try { await Promise.race([ctx.resume(), sleep(1200)]); } catch (e) { /* refused */ } }
  if (ctx.state !== 'running') { stream.getTracks().forEach(t => t.stop()); try { ctx.close(); } catch (e) { /* closed */ } throw micError('tap'); }
  mic = { stream, ctx, src: ctx.createMediaStreamSource(stream), floor: null, label: (stream.getAudioTracks()[0] || {}).label || '' };
  return mic;
}
function micError(kind) { const e = new Error(T('v.mic.' + kind)); e.mic = kind; return e; }
// Live level on the mic button: the ring grows with the voice, so it is clear the mic hears it.
function level(rms) { const b = $('voice-btn'); if (b) b.style.setProperty('--lvl', Math.min(1, Math.sqrt(rms) * 3).toFixed(2)); }
function closeMic() {
  level(0);
  if (!mic) return;
  try { mic.stream.getTracks().forEach(t => t.stop()); mic.ctx.close(); } catch (e) { /* already closed */ }
  mic = null;
}
async function listen(maxSec, silenceMs) {
  const m = await openMic(), ctx = m.ctx;
  const proc = ctx.createScriptProcessor(2048, 1, 1), chunks = [];
  // Room noise: measured for 250 ms the first time, then 100 ms (the level from before is kept).
  const t0 = Date.now(), quiet = m.floor === null ? 250 : 100; let floor = m.floor, spoke = false, lastLoud = 0, firstChunk = -1, lastChunk = -1, maxRms = 0;
  // Speech = clearly above the room's own noise. The threshold follows the room (low for a quiet room, so a
  // soft voice counts); once someone speaks, a lower level keeps the end of a soft sentence.
  proc.onaudioprocess = e => {
    const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d));
    let sum = 0; for (let i = 0; i < d.length; i += 2) sum += d[i] * d[i];
    const rms = Math.sqrt(sum / (d.length / 2)), now = Date.now();
    if (now - t0 < quiet) { floor = floor === null ? rms : Math.min(floor, rms); return; } // room noise
    maxRms = Math.max(maxRms, rms);
    level(rms);
    const start = Math.max(0.005, (floor || 0) * 2.5), keep = Math.max(0.0035, (floor || 0) * 1.8);
    if (rms > (spoke ? keep : start)) { spoke = true; lastLoud = now; if (firstChunk < 0) firstChunk = chunks.length - 1; lastChunk = chunks.length - 1; }
  };
  m.src.connect(proc); proc.connect(ctx.destination);
  while (!cancelled) {
    await sleep(50);
    const now = Date.now();
    if (now - t0 > maxSec * 1000) break;
    if (spoke && now - lastLoud > (silenceMs || SILENCE_MS)) break;
    if (!spoke && now - t0 > NO_SPEECH_MS) break;
  }
  try { m.src.disconnect(proc); } catch (e) { /* not connected */ }
  proc.disconnect(); m.floor = floor;
  const sr = ctx.sampleRate;
  // Keep the answer plus a little margin (about 0.25 s before, 0.4 s after): less to send and to recognise.
  const pre = Math.ceil(0.25 * sr / 2048), post = Math.ceil(0.4 * sr / 2048);
  const keep = spoke ? chunks.slice(Math.max(0, firstChunk - pre), lastChunk + 1 + post) : chunks;
  const all = new Float32Array(keep.reduce((a, c) => a + c.length, 0));
  let o = 0; for (const c of keep) { all.set(c, o); o += c.length; }
  // Not sure it was silent (a very soft voice)? Send it anyway: the speech service decides.
  const silent = !spoke && maxRms < Math.max(0.003, (floor || 0) * 1.6);
  return { audio: normalise(resample(all, sr, 16000)), silent, level: maxRms, floor: floor || 0 };
}
/** Even out the volume before sending: soft recordings are raised, loud ones are not clipped further. */
function normalise(a) {
  let peak = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; }
  if (peak < 0.02 || peak > 0.8) return a;
  const g = Math.min(8, 0.8 / peak); const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] * g;
  return out;
}
/** Record one answer. Returns { text, audio, en? } ('' text when silent or cancelled). */
async function hear(seconds, fieldId, silenceMs) {
  const btn = $('voice-btn');
  if (SIM && dictLive()) return dictHear(seconds);
  if (SIM) {
    btn.classList.add('on');
    const end = Date.now() + 1500;
    while (Date.now() < end && !cancelled) await sleep(100);
    btn.classList.remove('on');
    if (cancelled) return { text: '' };
    const a = SIM.answer(fieldId, visible);
    return typeof a === 'string' ? { text: a } : { text: a.text || '', en: a.en };
  }
  const viaCloud = await checkCloud();
  if (!viaCloud) {
    if (useFast()) {
      btn.classList.add('on');
      const text = await listenFast(seconds + 3);
      btn.classList.remove('on');
      if (cancelled) return { text: '' };
      return { text: S.cleanHeard(text), audio: null };
    }
    // Sarvam cannot be reached now (signal lost during the session): say so and stop.
    say(T(navigator.onLine ? 'v.needKey' : 'v.offline'), 'err');
    cancelled = true; unavailable = true;
    return { text: '' };
  }
  btn.classList.add('on');
  const rec = await listen(seconds + 6, silenceMs);
  btn.classList.remove('on');
  if (cancelled || rec.silent) return { text: '', audio: null };
  try {
    const f = fieldId && !/^gate:/.test(fieldId) && allFields().find(x => x.id === fieldId);
    const r = await cloudRecognise(rec.audio, f ? f.type : 'command');
    return { text: S.cleanHeard(r.text), en: S.cleanHeard(r.en), audio: rec.audio, cloud: true };
  } catch (e) {
    // No signal or Sarvam did not answer: this answer is skipped (it can be said again or typed). Say why.
    if (e.keyRefused && useFast()) { say(T('v.keyRefused'), 'err'); await sleep(1500); return { text: '', audio: null }; }
    say(T('v.cloudFail') + (e.name === 'AbortError' ? '' : ' (' + e.message + ')'), 'err'); await sleep(2200);
    return { text: '', audio: null };
  }
}
async function english(heard) {
  if (heard.en !== undefined) return S.cleanHeard(heard.en);
  return '';
}

// ---------------------------------------------------------------- the forms
// type: name | place | org | number | mobile | id | sex | district | material | occupation | yesno
const FORMS = {
  setup: {
    view: 'v-setup', done: 'v.doneSetup',
    fields: [
      { id: 'cfg-screener', type: 'name', label: 'setup.name', secs: 4 },
      { id: 'cfg-district', type: 'district', select: true, label: 'district', secs: 3 },
      { id: 'cfg-camp', type: 'place', optional: true, label: 'setup.camp', secs: 4 }
    ]
  },
  worker: {
    // The six fields the risk score needs, then the rest: sex and smoking asked directly,
    // the other fields only if the worker says yes to "fill it?".
    view: 'v-worker', done: 'v.doneWorker',
    fields: [
      { id: 'w-name', type: 'name', label: 'f.name', secs: 4 },
      { id: 'w-age', type: 'number', min: 14, max: 100, label: 'f.age', secs: 3 },
      { id: 'w-district', type: 'district', select: true, label: 'f.district', secs: 3 },
      { id: 'w-material', type: 'material', select: true, label: 'f.material', secs: 3 },
      { id: 'w-occupation', type: 'occupation', select: true, label: 'f.occupation', secs: 4 },
      { id: 'w-years', type: 'number', min: 0, max: 60, label: 'f.years', secs: 3 },
      { id: 'w-sex', type: 'sex', select: true, label: 'f.sex', secs: 3 },
      { id: 'w-smoker', type: 'yesno', check: true, label: 'f.smoker', secs: 3 },
      { id: 'w-phone', type: 'mobile', gate: true, optional: true, label: 'f.phone', secs: 6 },
      { id: 'w-village', type: 'place', gate: true, optional: true, label: 'f.village', secs: 4 },
      { id: 'w-block', type: 'place', gate: true, optional: true, label: 'f.block', secs: 4 },
      { id: 'w-employer', type: 'org', gate: true, optional: true, label: 'f.employer', secs: 5 },
      { id: 'w-id', type: 'id', gate: true, optional: true, label: 'f.id', secs: 6 }
    ]
  },
  symptoms: {
    // One yes/no question per symptom, read out in the app's language.
    view: 'v-symptoms', done: 'v.nextHint',
    get fields() {
      return Array.prototype.map.call(document.querySelectorAll('#sym-list input[type=checkbox]'), c => ({
        id: c.id, type: 'yesno', check: true, secs: 3,
        labelText: () => ((c.closest('label') || c.parentNode).textContent || '').trim(),
        q: () => T('v.q.sym', { s: ((c.closest('label') || c.parentNode).textContent || '').trim() })
      }));
    }
  },
  consent: {
    view: 'v-consent', done: 'v.nextHint',
    fields: [{ id: 'c-given', type: 'yesno', check: true, label: 'c.agreed', secs: 3 }]
  }
};
const allFields = () => Object.keys(FORMS).reduce((a, k) => a.concat(FORMS[k].fields), []);
function question(field) {
  if (field.q) return field.q();
  const el = $(field.id);
  if ((field.id === 'w-district' || field.id === 'cfg-district') && !el.value) return T('v.q.pickDistrict');
  return T('v.q.' + field.id, { d: I.label('district', el.value, el.value) || '?' });
}
const lbl = field => (field.labelText ? field.labelText() : T(field.label));
function currentForm() {
  for (const f of Object.values(FORMS)) if (visible(f.view)) return f;
  return null;
}
// Ask each field once per form: text fields only while empty; dropdowns/checkbox (they have defaults) until answered.
function needsAnswer(field) {
  const el = $(field.id);
  if (!el || el.dataset.voiceDone === '1') return false;
  return field.select || field.check ? true : !String(el.value || '').trim();
}
function apply(field, value) {
  const el = $(field.id);
  if (field.type === 'yesno') el.checked = value === true; else el.value = value;
  el.dataset.voiceDone = '1';
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
function shown(field, value) {
  const el = $(field.id);
  if (field.type === 'yesno') return value ? T('v.yes') : T('v.no');
  if (el.tagName === 'SELECT') { const o = [...el.options].find(x => x.value === value); return o ? o.textContent : value; }
  return String(value);
}
function focusField(field, on) {
  const el = $(field.id); const box = el.closest('label') || el;
  box.classList.toggle('vfocus', on);
  if (on) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// ---------------------------------------------------------------- understanding one answer
async function askServer(field, text) {
  if (sarvamDown()) return null; // Sarvam refused the key or there is none: no extra round trip
  if (!text || !navigator.onLine || SIM) return null;
  try {
    const cfg = fieldCfg();
    const r = await fetch((cfg.server || '') + '/api/voice/field', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-field-key': cfg.key || '' },
      body: JSON.stringify({ type: field.type, text, min: field.min, max: field.max })
    });
    if (!r.ok) return null; // 503 = no SARVAM_API_KEY on the server: fine, skip this step
    const j = await r.json();
    return j && j.value !== undefined && j.value !== null && j.value !== '' ? j.value : null;
  } catch (e) { return null; }
}
const TEXT_TYPES = { name: 1, place: 1, org: 1 };
async function understand(field, heard) {
  const el = $(field.id), opts = { min: field.min, max: field.max, current: el.value };
  const text = heard.text;
  if (!text) return null;
  if (field.optional && S.isSkip(text)) return { skip: true };
  // Names and places are filled in the language chosen, in its own script, as spoken (रमेश कुमार, ரமேஷ்).
  if (TEXT_TYPES[field.type] && I.lang !== 'en') {
    const nv = S.parseNative(text);
    if (nv) return { value: nv, en: heard.en };
  }
  // Cloud answers come with an English version that keeps names and writes numbers as digits:
  // read that first, then the words as spoken. No second recognition pass is needed.
  if (heard.cloud) {
    for (const t of [heard.en, text]) {
      if (!t) continue;
      if (field.optional && S.isSkip(t)) return { skip: true };
      const v = S.parseField(field.type, t, opts);
      if (v !== null) return { value: v, en: heard.en };
    }
    let v = await askServer(field, heard.en || text);
    if (v !== null && field.type === 'number') { v = Number(v); if (!(v >= (field.min || 0) && v <= (field.max || 120))) v = null; }
    return v !== null ? { value: v, en: heard.en } : null;
  }
  // Companies are often said with English words inside other languages: try the English translation first.
  // (Indian scripts are read on the phone; only scripts like Urdu go to the English translation first)
  const preferEnglish = field.type === 'org' || (S.script(text) === 'other' && !/[\u0980-\u0D7F]/.test(text));
  let v = preferEnglish ? null : S.parseField(field.type, text, opts);
  if (v !== null) return { value: v };
  if (cancelled) return null;
  const en = await english(heard);
  if (en) {
    if (field.optional && S.isSkip(en)) return { skip: true };
    v = S.parseField(field.type, en, opts);
    if (v !== null) return { value: v, en };
  }
  if (preferEnglish) { v = S.parseField(field.type, text, opts); if (v !== null) return { value: v }; }
  v = await askServer(field, text);
  if (v !== null && field.type === 'number') { v = Number(v); if (!(v >= (field.min || 0) && v <= (field.max || 120))) v = null; }
  return v !== null ? { value: v, en } : null;
}

// Words that are not a person's name (said to the app, or heard from it)
const NOT_NAME = new Set(('ready okay ok yes no yeah hello hi hey next save back repeat start stop recording thank thanks sorry wait ' +
  'please say what name full worker age years year district stone work number mobile village block mine tell speak ' +
  'haan han haa nahi nahin na theek thik aage peeche test testing mic check hmm um uh ah sir madam').split(' '));
/** Does the answer make sense for this question? (a name that is a name, years in mining below the age ...) */
function plausible(field, v) {
  if (v === null || v === undefined || v === '') return false;
  if (field.type === 'name') {
    const ws = String(v).trim().split(/\s+/);
    if (ws.length > 4 || /\d/.test(v)) return false;
    if (ws.some(w => NOT_NAME.has(w.toLowerCase().replace(/[^a-z]/g, '')))) return false;
    if (ws.length === 1 && S.parseYesNo(ws[0]) !== null) return false; // "हाँ", "नहीं" is not a name
    if (ws.join('').replace(/[^\p{L}\p{M}]/gu, '').length < 3) return false;
    if (S.parseDistrict(String(v)) && ws.length === 1) return false; // a district, not a name
    return true;
  }
  if (field.id === 'w-years') { const age = Number($('w-age').value); if (age && Number(v) > age - 10) return false; }
  if (field.id === 'w-age') return Number(v) >= 14 && Number(v) <= 100;
  if (field.type === 'mobile') return /^[6-9]\d{9}$/.test(String(v));
  return true;
}
/** Ask a yes/no question once. Resolves true, false or null (not understood / nothing said). */
async function askYesNo(q, field, tries) {
  // Asked again (only a short "say it again") until a clear yes or no is heard: the form does not move on with a guess.
  tries = tries || 3;
  for (let attempt = 0; attempt < tries && !cancelled; attempt++) {
    focusField(field, true);
    say((attempt ? T('v.again') + ' ' : '') + q + '  ' + (SIM && !dictLive() ? T('v.sim') : T('v.speakNow')), attempt ? 'err' : undefined);
    await speak(attempt ? T('v.again') + ' ' + q : q);
    if (cancelled) break;
    await sleep(SIM ? 0 : 250);
    let heard = await hear(3, 'gate:' + field.id, 900);
    if (!cancelled && isEcho(heard, q)) heard = await hear(3, 'gate:' + field.id, 900);
    if (cancelled) break;
    let v = null;
    for (const t of [heard.en, heard.text]) { if (v === null && t) v = S.parseYesNo(t); }
    logVoice({ labelText: () => q }, heard, v === null ? null : { value: v }, null, v === null ? '—' : (v ? T('v.yes') : T('v.no')));
    if (v !== null) { focusField(field, false); return v; }
    if (heard.text) say(T('v.notUnderstood', { t: heard.text }), 'err');
  }
  focusField(field, false);
  return null;
}
/** True when what was heard is mostly the words of the question (the speaker's sound in the mic). */
function isEcho(heard, q) {
  const words = t => S.norm(t || '').replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 1);
  const qw = words(q); if (qw.length < 3) return false;
  const set = new Set(qw);
  // the whole question, or just its last words ("…loading or supervisor?"): 2+ words, nearly all from the question
  const check = t => { const hw = words(t); if (hw.length < 2) return false; const same = hw.filter(w => set.has(w)).length; return (same >= 3 && same / hw.length >= 0.6) || same / hw.length >= 0.8; };
  return check(heard.text) || check(heard.en);
}
/** The last answers, for Settings > Voice > "What voice heard": question, what Sarvam returned, what was filled. */
function logVoice(field, heard, res, note, filledText) {
  try {
    const log = JSON.parse(store.getItem('pm-voice-log') || '[]');
    log.unshift({ at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), lang: I.lang, field: lbl(field),
      heard: heard.text || '', en: heard.en || '', filled: filledText || (note === 'echo' ? '(question heard, not the answer: asked again)' : res ? (res.skip ? T('v.skipped') : shown(field, res.value)) : '—') });
    store.setItem('pm-voice-log', JSON.stringify(log.slice(0, 20)));
    showVoiceLog();
  } catch (e) { /* storage full */ }
}
function showVoiceLog() {
  const box = $('vs-log'); if (!box) return;
  let log = []; try { log = JSON.parse(store.getItem('pm-voice-log') || '[]'); } catch (e) { /* none */ }
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  box.innerHTML = log.length ? log.map(r => '<li><span class="muted">' + esc(r.at) + ' · ' + esc(r.field) + '</span><br>"' + esc(r.heard) + '"' +
    (r.en && r.en !== r.heard ? ' <span class="muted">(' + esc(r.en) + ')</span>' : '') + ' → <b>' + esc(r.filled) + '</b></li>').join('') : '<li class="muted">—</li>';
}
async function guidedFill(form, round) {
  const todo = form.fields.filter(needsAnswer);
  let filled = 0;
  for (let n = 0; n < todo.length; n++) {
    const field = todo[n], el = $(field.id);
    if (n === 0 && vset().speak) { await checkCloud(); todo.forEach(f => { [f.gate ? T('v.gate', { label: lbl(f) }) : null, question(f)].forEach(t => { const p = t && cloudTts(t); if (p) p.catch(() => {}); }); }); } // fetch every question's audio at once
    if (field.gate) {
      // Optional field: "Fill the mobile number? Yes or no?" Only a yes asks for it.
      const g = await askYesNo(T('v.gate', { label: lbl(field) }), field, 3);
      if (cancelled) break;
      if (g !== true) { el.dataset.voiceDone = '1'; say('"' + (g === null ? '…' : T('v.no')) + '" → ' + lbl(field) + ': ' + T('v.skipped'), 'ok'); continue; }
    }
    const q = question(field);
    let done = false;
    // Not heard or not understood: the same question again at once (short "say it again"), never the next one.
    // Required fields and yes/no ticks: up to 5 times; an optional field the user said yes to: 3 times.
    const must = !field.optional;
    const tries = must ? 5 : 3;
    for (let attempt = 0; attempt < tries && !done && !cancelled; attempt++) { // the question once; then only a short "say it again"
      focusField(field, true);
      say('(' + (n + 1) + '/' + todo.length + ') ' + (attempt ? T('v.again') + ' ' : '') + q + '  ' + (SIM && !dictLive() ? T('v.sim') : T('v.speakNow')));
      await speak(attempt ? T('v.again') : q);
      if (cancelled) break;
      await sleep(SIM ? 0 : 250); // let the question's own sound die away before listening
      let heard = await hear(field.secs, field.id);
      if (cancelled) break;
      // The mic caught the question itself (from the speaker), not the answer: listen once more.
      if (isEcho(heard, q)) { logVoice(field, heard, null, 'echo'); heard = await hear(field.secs, field.id); if (cancelled) break; }
      let res = isEcho(heard, q) ? null : await understand(field, heard);
      if (res && !res.skip && !plausible(field, res.value)) { logVoice(field, heard, null, null, '"' + res.value + '": not a valid answer, asked again'); res = null; }
      else logVoice(field, heard, res);
      if (res && res.skip) { el.dataset.voiceDone = '1'; done = true; say('"' + heard.text + '" → ' + T('v.skipped'), 'ok'); }
      else if (res) {
        apply(field, res.value); done = true; filled++;
        say('"' + heard.text + '"' + (res.en && res.en !== heard.text ? ' (' + res.en + ')' : '') + ' → ' + lbl(field) + ': ' + shown(field, res.value), 'ok');
      } else { say(heard.text ? T('v.notUnderstood', { t: heard.text }) : T('v.heardNothing1'), 'err'); }
      focusField(field, false);
      if (done) await sleep(SIM ? 500 : 120);
    }
    if (cancelled) { focusField(field, false); return unavailable ? null : say(T('v.stopped', { n: filled }), 'ok'); }
    if (!done && must) {
      // Still not heard after 5 tries: do NOT move on. Voice stops on this field; type it or tap the mic to go on.
      focusField(field, true); try { el.focus(); } catch (e) { /* not focusable */ }
      const m = T('v.typeOrTap', { label: lbl(field) });
      say(m, 'err'); await speak(m);
      heldAt = field.id; cancelled = true; unavailable = true; // ends the session without the "voice stopped" line
      return null;
    }
    if (!done) { el.dataset.voiceDone = '1'; say(T('v.manual', { label: lbl(field) }), 'err'); await sleep(600); }
  }
  if (form === FORMS.setup && !String($('cfg-key').value || '').trim()) {
    say(T('v.typeKey'), 'ok');
    return speak(T('v.typeKey'));
  }
  // Required fields still empty (district, stone and work included): asked once more, then left to type.
  const missing = form.fields.filter(f => !f.optional && !f.check && $(f.id) && !String($(f.id).value || '').trim());
  if (missing.length && !round && !cancelled) {
    missing.forEach(f => { delete $(f.id).dataset.voiceDone; });
    const m = T('v.missingAsk', { list: missing.map(lbl).join(', ') });
    say(m, 'err'); await speak(m);
    return guidedFill(form, 1);
  }
  if (missing.length) { say(T('v.missing', { list: missing.map(lbl).join(', ') }), 'err'); return speak(T('v.missing', { list: missing.map(lbl).join(', ') })); }
  // Consent is needed to go on
  if (form === FORMS.consent && !$('c-given').checked) { say(T('m.cNeed'), 'err'); return speak(T('m.cNeed')); }
  say(T(form.done), 'ok');
  await speak(T(form.done));
}

// ---------------------------------------------------------------- commands
export function parseCommand(text) {
  const t = S.norm(text);
  // on the recording page: keep the recording, record again, skip this place
  if (visible('v-record')) {
    if (/(retake|again|dobara|dubara|दोबारा|दुबारा|फिर से|phir se|फिरसे)/.test(t)) return 'retake';
    if (/(skip|chhod|छोड़|छोड|next site|agli jagah)/.test(t)) return 'skip';
    if (/(\buse\b|keep|accept|theek|thik|ठीक|rakh|रख|सही|sahi|\bok\b|okay|haan|हाँ|हां|yes)/.test(t) && !$('r-accept').hidden) return 'use';
    if (/(start|shuru|शुरू|चालू|chalu|begin)/.test(t)) return 'record';
  }
  if (/(repeat|explain|samjha|समझा|batao|बताओ|फिर से बोल|phir se bol|dobara bol|दोबारा बोल)/.test(t)) return 'repeat';
  if (/(\bback\b|previous|peeche|piche|पीछे|wapas|vapas|वापस)/.test(t)) return 'back';
  if (/(ambulance|ambulence|एम्बुलेंस|एंबुलेंस|ऐम्बुलेंस|ઍમ્બ્યુલન્સ|એમ્બ્યુલન્સ|ਐਂਬੂਲੈਂਸ|ਐਂਬੂਲੈਂਸ|অ্যাম্বুলেন্স|এম্বুলেন্স|\b108\b)/.test(t)) return 'ambulance';
  if (/(naya|nayi|नया|नई|new|નવી|નવું|ਨਵੀਂ|ਨਵਾਂ|নতুন).*(screening|test|check|jaanch|jaach|जांच|जाच|स्क्रीनिंग|તપાસ|ਜਾਂਚ|পরীক্ষা)/.test(t)) return 'new';
  if (/(recording|record|रिकॉर्ड|रिकॉर्डिंग|રેકોર્ડ|ਰਿਕਾਰਡ|রেকর্ড)/.test(t)) return 'record';
  if (/(upload|sync|bhejo|भेजो|अपलोड|અપલોડ|ਅੱਪਲੋਡ|আপলোড)/.test(t)) return 'sync';
  if (/(agla|aage|आगे|अगला|next|forward|ahead|continue|આગળ|ਅੱਗੇ|পরবর্তী|এগিয়ে)/.test(t)) return 'next';
  if (/(save|सेव|सहेज|સેવ|ਸੇਵ|সেভ)/.test(t)) return 'save';
  return null;
}
function runCommand(cmd) {
  if (cmd === 'use' && visible('v-record')) return $('r-accept').click();
  if (cmd === 'retake' && visible('v-record')) return $('r-retake').hidden ? null : $('r-retake').click();
  if (cmd === 'skip' && visible('v-record')) return $('r-skip').click();
  if (cmd === 'back') { const v = document.querySelector('.view:not([hidden])'); const b = v && v.querySelector('[data-go]'); if (b) return b.click(); }
  if (cmd === 'new' && visible('v-home')) return $('go-new').click();
  if (cmd === 'record' && visible('v-record')) return $('r-start').click();
  if (cmd === 'sync') return $('sync-now').click();
  if (cmd === 'ambulance') { const b = document.getElementById('res-amb') || document.getElementById('amb-open'); if (b && !b.hidden && b.offsetParent) return b.click(); }
  if (cmd === 'save') { if (visible('v-setup')) return $('cfg-save').click(); if (visible('v-result')) return $('res-save').click(); }
  if (cmd === 'next') {
    for (const [view, btn] of [['v-worker', 'w-next'], ['v-symptoms', 'sym-next'], ['v-consent', 'c-next']])
      if (visible(view)) return $(btn).click();
  }
}

// ---------------------------------------------------------------- one voice session for the whole screening
// One tap: on each page voice first explains the page, then asks its questions (each once), then listens for
// a command ("next", "back", "start recording", "use", "save", "repeat" ...). Changing page starts over.
// Stops after two turns with nothing said, or when the mic is tapped again.
function currentView() { const v = document.querySelector('.view:not([hidden])'); return v ? v.id : ''; }
function pageIntro(view) {
  const site = ($('r-site') && $('r-site').textContent || '').trim();
  switch (view) {
    case 'v-home': return T('v.intro.home');
    case 'v-worker': return T('v.intro.worker');
    case 'v-symptoms': return T('v.intro.symptoms', { list: Array.prototype.map.call(document.querySelectorAll('#sym-list label'), l => l.textContent.trim()).join(', ') });
    case 'v-consent': return T('v.intro.consent', { text: T('c.text') });
    case 'v-record': return T('v.intro.record', { site });
    case 'v-result': return (window.PMResultText ? window.PMResultText() + ' ' : '') + T('v.intro.result');
    case 'v-setup': return T('v.intro.setup');
    default: return '';
  }
}
let lastAnnounced = '';
function announcePage() {
  if (busy || SIM || (!vset().speak && !vset().auto)) return;
  const view = currentView();
  if (!view || view === lastAnnounced || ['v-home', 'v-setup', 'v-amb'].indexOf(view) >= 0) { lastAnnounced = view; return; }
  lastAnnounced = view;
  if (vset().auto) { startVoice(true); return; } // the session explains the page, then asks its questions
  const intro = pageIntro(view);
  if (intro && window.PMSpeak) { say(intro, 'ok'); window.PMSpeak(intro); }
}
function commandHint(view) {
  if (view === 'v-record') return T(!$('r-accept').hidden ? 'v.recDone' : 'v.intro.recordShort');
  if (view === 'v-result') return T('v.intro.result');
  if (view === 'v-home') return T('v.intro.home');
  return T('v.nextHint');
}
const recording = () => visible('v-record') && !$('r-start').hidden && $('r-start').classList.contains('rec');
async function commandSession() {
  let idle = 0, turns = 0, lastView = null, lastRecDone = false, resumeQuiet = !!heldAt;
  heldAt = null;
  while (!cancelled && idle < 3 && turns++ < 100) {
    // a chest recording is running: stay quiet and keep the mic free for it
    if (recording()) { closeMic(); say(T('v.recording'), 'ok'); while (!cancelled && recording()) await sleep(300); await sleep(400); continue; }
    const view = currentView();
    // the recording page is used once per chest site: a new site is a new page to explain
    const key = view === 'v-record' ? view + '|' + ($('r-site').textContent || '') : view;
    const recDone = view === 'v-record' && !$('r-accept').hidden;
    if (key !== lastView || (recDone && !lastRecDone)) {
      // going on after voice waited on a field: no page explanation again, straight to that question
      const intro = resumeQuiet ? null : key !== lastView ? pageIntro(view) : T('v.recDone');
      resumeQuiet = false;
      lastView = key; lastRecDone = recDone;
      if (intro) { say(intro, 'ok'); await speak(intro); if (cancelled) break; }
      const form = currentForm();
      if (form && form.fields.some(needsAnswer)) { await guidedFill(form); if (cancelled) break; }
    }
    lastRecDone = recDone;
    const hint = commandHint(view);
    say(hint + '  ' + T('v.speakNow'));
    const heard = await hear(COMMAND_SECONDS, null, 600);
    if (cancelled) break;
    if (!heard.text) { idle++; continue; }
    let cmd = parseCommand(heard.text) || (heard.en ? parseCommand(heard.en) : null);
    // "yes" / "ok" after "all filled, say next" also goes on
    if (!cmd && ['v-worker', 'v-symptoms', 'v-consent'].includes(view)) {
      const f = currentForm(), yes = [heard.en, heard.text].some(t => t && S.parseYesNo(t) === true);
      if (yes && f && !f.fields.some(x => !x.optional && !x.check && $(x.id) && !String($(x.id).value || '').trim())) cmd = 'next';
    }
    if (!cmd) { idle++; say(T('v.badCmd', { t: heard.text }), 'err'); await sleep(700); continue; }
    idle = 0;
    say('"' + heard.text + '" → ' + cmd, 'ok');
    if (cmd === 'repeat') { lastView = null; continue; }
    if (cmd === 'record') closeMic(); // the chest recording gets the microphone to itself
    runCommand(cmd);
    await sleep(SIM ? 500 : 300);
  }
  if (cancelled) { if (!unavailable) say(T('v.stopped', { n: 0 }), 'ok'); }
  else if (idle >= 3) say(T('v.heardNothing'), 'err');
  lastAnnounced = currentView();
}
// A page opened by hand (Next / Back pressed) is explained too.
new MutationObserver(() => { clearTimeout(announcePage.t); announcePage.t = setTimeout(announcePage, 300); })
  .observe(document.querySelector('main') || document.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] });

// ---------------------------------------------------------------- the mic button
// A new screening is a fresh form: ask every field again.
$('go-new').addEventListener('click', () => {
  document.querySelectorAll('#v-worker [data-voice-done], #sym-list input, #c-given').forEach(el => { delete el.dataset.voiceDone; });
  FORMS.worker.fields.forEach(f => { const el = $(f.id); if (el) delete el.dataset.voiceDone; });
  checkCloud();
});
// Ask the server early whether cloud voice is on, so the first answer does not wait for it.
setTimeout(() => { checkCloud(); }, 1000);
window.addEventListener('online', () => { if (cloud === false) cloud = null; });

// Voice settings on the Settings screen
(function settings() {
  const fast = $('vs-fast'), speakBox = $('vs-speak'), v = vset();
  if (!fast || !speakBox) return;
  fast.checked = !!v.fast; speakBox.checked = v.speak !== false;
  if (!SR) { fast.checked = false; fast.disabled = true; $('vs-fast-na').hidden = false; }
  fast.addEventListener('change', () => { const x = vset(); x.fast = fast.checked; saveVset(x); fastBroken = false; });
  speakBox.addEventListener('change', () => { const x = vset(); x.speak = speakBox.checked; saveVset(x); });
  // Settings > Voice > Test microphone: is the mic heard, how loud, and what Sarvam makes of it (or why not).
  const testBtn = $('vs-test');
  if (testBtn) testBtn.addEventListener('click', async () => {
    const out = $('vs-test-out');
    if (busy) { cancelled = true; stopSpeaking(); for (let i = 0; i < 60 && busy; i++) await sleep(100); } // a running voice session stops first
    if (busy) return;
    const line = (t, cls) => { const p = document.createElement('div'); p.textContent = t; if (cls) p.className = cls; out.appendChild(p); };
    out.innerHTML = ''; busy = true; cancelled = false; testBtn.disabled = true;
    try {
      line(T('v.test.speak'));
      const rec = await listen(5, 800);
      line(T('v.test.mic', { m: (mic && mic.label) || '—' }));
      const pct = Math.round(Math.min(1, Math.sqrt(rec.level) * 3) * 100);
      line(T('v.test.level', { p: pct, w: rec.silent ? T('v.test.none') : pct < 25 ? T('v.test.soft') : T('v.test.ok') }), rec.silent || pct < 25 ? 'err' : 'ok');
      if (rec.silent) return;
      if (cloud === false) cloud = null;
      if (!(await checkCloud())) {
        if (cloudInfo.keyStatus === 'refused') line(T('v.keyRefused') + (cloudInfo.keyDetail ? ' (' + cloudInfo.keyDetail + ')' : ''), 'err');
        else line(T(navigator.onLine ? 'v.needKey' : 'v.offline'), 'err');
        if (useFast()) { // what the browser's own recognition hears instead
          line(T('v.test.speak'));
          const tx = await listenFast(5);
          line(T('v.test.heard', { t: tx || '—' }).replace('Sarvam', 'Browser'), tx ? 'ok' : 'err');
        }
        return;
      }
      const t0 = Date.now();
      const r = await cloudRecognise(rec.audio, 'name');
      line(T('v.test.heard', { t: (r.text || '—') + (r.en && r.en !== r.text ? '  (' + r.en + ')' : '') }) + '  · ' + (Date.now() - t0) + ' ms', r.text ? 'ok' : 'err');
    } catch (e) { line(e.mic ? e.message : T('v.cloudFail') + ' (' + e.message + ')', 'err'); }
    finally { closeMic(); busy = false; testBtn.disabled = false; }
  });
  const autoBox = $('vs-auto');
  if (autoBox) { autoBox.checked = vset().auto; autoBox.addEventListener('change', () => { const x = vset(); x.auto = autoBox.checked; saveVset(x); }); }
  showVoiceLog();
  const clr = $('vs-log-clear'); if (clr) clr.addEventListener('click', () => { store.setItem('pm-voice-log', '[]'); showVoiceLog(); });
})();
// Picking a registered worker fills the form: those answers do not need asking.
$('w-results').addEventListener('click', () => setTimeout(() => {
  FORMS.worker.fields.forEach(f => { if (f.id !== 'w-years' && String($(f.id).value || '').trim()) $(f.id).dataset.voiceDone = '1'; });
}, 0));

let busy = false, unavailable = false, toldNoVoice = false, heldAt = null, toldFallback = false;
$('voice-btn').addEventListener('click', () => {
  if (busy) { cancelled = true; stopSpeaking(); dictStop(); return; } // second tap stops voice
  startVoice(false);
});
/** Start the voice session: by a tap on the mic, or by itself when a page opens (Settings > Voice). */
async function startVoice(auto) {
  if (busy) return;
  // Voice needs Sarvam AI (key on the server, signal on the phone), or the browser's fast mode if chosen.
  if (!SIM && cloud === false && navigator.onLine) cloud = null; // the key may have been added since: ask again
  if (!SIM && !(await checkCloud()) && !useFast()) {
    if (!auto || !toldNoVoice) say(T(navigator.onLine ? 'v.needKey' : 'v.offline'), 'err');
    toldNoVoice = true;
    return;
  }
  if (busy) return;
  busy = true; cancelled = false; unavailable = false;
  if (!SIM && cloud === false && useFast() && sarvamDown() && !toldFallback) { toldFallback = true; say(T(cloudInfo.keyStatus === 'refused' ? 'v.keyRefused' : 'v.noKeyFast'), 'err'); await sleep(2500); }
  try {
    // questions in the chosen language: wait (briefly) for any machine translation of voice texts still missing
    if (!SIM && window.PMI18nAuto && window.PMI18nAuto.voiceReady) { try { await window.PMI18nAuto.voiceReady(6000); } catch (e) { /* go on */ } }
    if (!SIM && vset().speak) { await checkCloud(); ['v-worker', 'v-symptoms', 'v-consent', 'v-record'].forEach(v => { const p = cloudTts(pageIntro(v)); if (p) p.catch(() => {}); }); }
    await commandSession();
  } catch (e) {
    say(e.mic ? e.message : T('v.error', { e: e.message }), 'err');
  } finally {
    closeMic(); dictStop();
    $('voice-btn').classList.remove('on');
    document.querySelectorAll('.vfocus').forEach(el => el.classList.remove('vfocus'));
    busy = false; cancelled = false;
  }
}
