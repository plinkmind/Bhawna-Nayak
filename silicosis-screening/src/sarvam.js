'use strict';
/*
 * Sarvam AI for the whole app, with one key (SARVAM_API_KEY, the same key as the Plinkmind Maternal app).
 *   speech to text   src/voice-asr.js (Saaras): voice form and commands
 *   text to speech   tts()        (Bulbul):          questions read aloud, result explained to the worker, worker letter
 *   translation      translate()  (Sarvam Translate): missing screen texts in 22 languages, worker letter
 *   chat             chatJson()   (Sarvam 30B/105B):  answers the app could not read
 * Results are cached in data/cache, so the same question or sentence is paid for once.
 * The key stays on this server. Nothing here runs without the key.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');

const BASE = () => (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const key = () => (process.env.SARVAM_API_KEY || '').trim();
const enabled = () => !!key();
const headers = () => ({ 'api-subscription-key': key(), Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json' });

// App language -> Sarvam language code (speech to text and translation cover all 22 scheduled languages).
// Rajasthani (Marwari) has no model of its own: Hindi is closest.
const LANG = {
  en: 'en-IN', hi: 'hi-IN', raj: 'hi-IN', gu: 'gu-IN', pa: 'pa-IN', bn: 'bn-IN', as: 'as-IN', brx: 'brx-IN',
  doi: 'doi-IN', kn: 'kn-IN', ks: 'ks-IN', kok: 'kok-IN', mai: 'mai-IN', ml: 'ml-IN', mni: 'mni-IN', mr: 'mr-IN',
  ne: 'ne-IN', or: 'od-IN', sa: 'sa-IN', sat: 'sat-IN', sd: 'sd-IN', ta: 'ta-IN', te: 'te-IN', ur: 'ur-IN'
};
// Text to speech speaks 11 languages. Languages written in the same script use the closest voice;
// the rest (Urdu, Sindhi, Kashmiri, Manipuri, Santali, Bodo) use the phone's own voice if it has one.
const TTS_LANG = {
  en: 'en-IN', hi: 'hi-IN', raj: 'hi-IN', mai: 'hi-IN', doi: 'hi-IN', sa: 'hi-IN', ne: 'hi-IN', gu: 'gu-IN', pa: 'pa-IN',
  bn: 'bn-IN', as: 'bn-IN', kn: 'kn-IN', ml: 'ml-IN', mr: 'mr-IN', kok: 'mr-IN', or: 'od-IN', ta: 'ta-IN', te: 'te-IN'
};
// Translation: every language but Rajasthani (it uses the Hindi screens) and English.
const canTranslate = lang => !!LANG[lang] && lang !== 'en' && lang !== 'raj';
const canSpeak = lang => !!TTS_LANG[lang];

const Key = require('./sarvam-key');
function err(status, message) { return Object.assign(new Error(message), { status }); }
async function call(p, body, ms) {
  const r = await fetch(BASE() + p, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(ms || 15000) });
  Key.note(r.status);
  if (!r.ok) {
    let detail = ''; try { detail = JSON.stringify(await r.json()).slice(0, 200); } catch (e) { /* no body */ }
    throw err(r.status, 'Sarvam ' + p + ' error ' + r.status + (r.status === 401 || r.status === 403 ? ' (check SARVAM_API_KEY)' : '') + (detail ? ': ' + detail : ''));
  }
  return r.json();
}

// ---------------------------------------------------------------- cache (data/cache)
const cacheDir = sub => { const d = path.join(store.DATA_DIR, 'cache', sub); fs.mkdirSync(d, { recursive: true }); return d; };
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 32);
const textCache = {}; // lang -> { hash: text }, kept in memory and saved to data/cache/translate/<lang>.json
const saveTimers = {};
function tcache(lang) {
  if (!textCache[lang]) {
    try { textCache[lang] = JSON.parse(fs.readFileSync(path.join(cacheDir('translate'), lang + '.json'), 'utf8')); } catch (e) { textCache[lang] = {}; }
  }
  return textCache[lang];
}
function tcacheSave(lang) {
  if (saveTimers[lang]) return;
  saveTimers[lang] = setTimeout(() => {
    saveTimers[lang] = null;
    fs.writeFile(path.join(cacheDir('translate'), lang + '.json'), JSON.stringify(textCache[lang]), () => {});
  }, 1000);
  if (saveTimers[lang].unref) saveTimers[lang].unref();
}

// ---------------------------------------------------------------- text to speech (Bulbul)
const inflight = new Map();
let ttsForm = 0; // which request form Sarvam accepted last
/** Spoken audio (WAV) for a short text. Cached on disk. */
async function tts(text, lang) {
  text = String(text || '').trim().slice(0, 1500);
  if (!text) throw err(400, 'No text');
  if (!enabled()) throw err(503, 'No SARVAM_API_KEY');
  if (!canSpeak(lang)) throw err(415, 'No Sarvam voice for this language');
  const speaker = process.env.SARVAM_TTS_SPEAKER || 'priya';
  const pace = Math.max(0.5, Math.min(2, Number(process.env.SARVAM_TTS_PACE) || 1.2));
  const id = hash([TTS_LANG[lang], speaker, pace, text].join('|'));
  const file = path.join(cacheDir('tts'), id + '.wav');
  if (fs.existsSync(file)) return fs.readFileSync(file);
  if (inflight.has(id)) return inflight.get(id);
  const job = (async () => {
    // bulbul:v3 takes language_code; older versions took target_language_code. Try the remembered form first.
    const base = { text, model: process.env.SARVAM_TTS_MODEL || 'bulbul:v3', speaker, pace, speech_sample_rate: 22050 };
    const forms = [Object.assign({ language_code: TTS_LANG[lang] }, base), Object.assign({ target_language_code: TTS_LANG[lang] }, base)];
    let j = null, lastErr = null;
    for (let k = 0; k < forms.length && !j; k++) {
      const f = forms[(ttsForm + k) % forms.length];
      try { j = await call('/text-to-speech', f, 20000); ttsForm = (ttsForm + k) % forms.length; }
      catch (e) { lastErr = e; if (![400, 422].includes(e.status)) throw e; }
    }
    if (!j) throw lastErr;
    const audio = Buffer.from((j.audios || []).join(''), 'base64');
    if (audio.length < 100) throw err(502, 'Sarvam returned no audio');
    try { fs.writeFileSync(file, audio); } catch (e) { /* cache is optional */ }
    return audio;
  })();
  inflight.set(id, job);
  try { return await job; } finally { inflight.delete(id); }
}

// ---------------------------------------------------------------- translation (Sarvam Translate)
/** The same {placeholders} and HTML tags must come back, or the translation is not used. */
function sameMarks(a, b) {
  const marks = s => (String(s).match(/\{\w+\}|<\/?[a-z][^>]*>/gi) || []).map(x => x.toLowerCase()).sort().join('|');
  return marks(a) === marks(b);
}
/** English -> lang. Cached per language. Rejects text that lost a {placeholder} or HTML tag. */
async function translate(text, lang) {
  text = String(text || '');
  if (!text.trim() || lang === 'en') return text;
  if (!enabled()) throw err(503, 'No SARVAM_API_KEY');
  if (!canTranslate(lang)) throw err(415, 'No Sarvam translation for this language');
  const c = tcache(lang), id = hash(text);
  if (c[id] !== undefined) return c[id];
  const j = await call('/translate', {
    input: text.slice(0, 1900), source_language_code: 'en-IN', target_language_code: LANG[lang],
    model: 'sarvam-translate:v1', mode: 'formal', numerals_format: 'international'
  }, 20000);
  const out = String(j.translated_text || '').trim();
  if (!out || !sameMarks(text, out)) throw err(422, 'Translation changed a placeholder or tag');
  c[id] = out; tcacheSave(lang);
  return out;
}
/** Many texts, a few at a time. Returns { key: translation } for those that worked. */
async function translateMany(items, lang, concurrency) {
  const keys = Object.keys(items), out = {};
  let i = 0;
  async function worker() {
    while (i < keys.length) {
      const k = keys[i++];
      try { out[k] = await translate(items[k], lang); } catch (e) { if (e.status === 401 || e.status === 403 || e.status === 503) throw e; }
    }
  }
  await Promise.all(Array.from({ length: concurrency || 6 }, worker));
  return out;
}

// ---------------------------------------------------------------- chat (Sarvam 30B / 105B)
/** Ask the chat model for a small JSON answer. Resolves the parsed object, or null. */
let chatModel = null;
async function chatJson(system, user) {
  if (!enabled()) throw err(503, 'No SARVAM_API_KEY');
  // The chat endpoint serves sarvam-105b (and sarvam-105b-conversations); sarvam-30b is kept last for older accounts.
  // The model that answered is tried first next time, so a refused name costs one round trip only once.
  const models = [process.env.SARVAM_CHAT_MODEL, chatModel, 'sarvam-105b', 'sarvam-105b-conversations', 'sarvam-30b'].filter(Boolean);
  let last = null;
  for (const model of models.filter((m, k, a) => a.indexOf(m) === k)) {
    try {
      const j = await call('/v1/chat/completions', {
        model, temperature: 0, max_tokens: 300, reasoning_effort: null,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
      }, 20000);
      chatModel = model;
      const content = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
      const m = content.replace(/<think>[\s\S]*?<\/think>/g, '').match(/\{[\s\S]*\}/);
      if (!m) return null;
      try { return JSON.parse(m[0]); } catch (e) { return null; }
    } catch (e) {
      last = e;
      if (e.status !== 400 && e.status !== 404 && e.status !== 422) throw e; // only a refused model name tries the next model
    }
  }
  throw last;
}

module.exports = { enabled, LANG, TTS_LANG, canTranslate, canSpeak, tts, translate, translateMany, chatJson, sameMarks };
