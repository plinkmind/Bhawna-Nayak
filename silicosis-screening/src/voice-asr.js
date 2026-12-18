'use strict';
/*
 * Cloud speech recognition for the field app's voice form, through this server
 * (so the API key never reaches a phone).
 *
 * Provider: Sarvam AI speech-to-text (Saaras), which covers all 22 scheduled
 * languages of India plus English. One answer is sent twice at the same time:
 *   mode "translate"  -> English, with names kept and numbers as digits; the phone reads this first
 *   mode "transcribe" -> the words in the language spoken, shown to the health worker
 * Both run in parallel, so it costs one round trip.
 *
 * Settings (environment / config.bat):
 *   SARVAM_API_KEY  turns it on. Without it the phone uses its own offline model.
 *   SARVAM_MODEL    default saaras:v4
 *   SARVAM_URL      default https://api.sarvam.ai/speech-to-text (tests point it at a fake)
 *
 * Another provider (for example Bhashini) only needs a new function like sarvam() below.
 */
const Risk = require('../public/lib/risk.js');
const Key = require('./sarvam-key');

// App language -> Sarvam language code. Rajasthani (Marwari) has no model of its own: Hindi is closest.
const LANG = {
  en: 'en-IN', hi: 'hi-IN', raj: 'hi-IN', gu: 'gu-IN', pa: 'pa-IN', bn: 'bn-IN', as: 'as-IN', brx: 'brx-IN',
  doi: 'doi-IN', kn: 'kn-IN', ks: 'ks-IN', kok: 'kok-IN', mai: 'mai-IN', ml: 'ml-IN', mni: 'mni-IN', mr: 'mr-IN',
  ne: 'ne-IN', or: 'od-IN', sa: 'sa-IN', sat: 'sat-IN', sd: 'sd-IN', ta: 'ta-IN', te: 'te-IN', ur: 'ur-IN'
};

// Words to expect, per question: helps the model spell them right. Only the question's own words are
// sent (district names for the district question, and so on), so a name is never pulled towards a district.
const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i).slice(0, 50);
const KEYTERMS_BY = {
  district: uniq(Risk.DISTRICTS),
  material: uniq(Object.keys(Risk.MATERIALS).concat(['red stone', 'Kota stone', 'quartz', 'marble', 'patthar'])),
  occupation: uniq(['driller', 'drilling', 'stone cutting', 'cutter', 'dressing', 'gadai', 'crusher', 'loader', 'loading', 'supervisor', 'munshi', 'patthar'])
};
const KEYTERMS = uniq([].concat(KEYTERMS_BY.district, KEYTERMS_BY.material, KEYTERMS_BY.occupation));
// What to ask for, per question. Names and places: "translit" (the words in Roman letters, never translated:
// "Kamal" stays Kamal, not "Lotus"). Everything else: "translate" (English, numbers as digits).
const NAME_TYPES = { name: 1, place: 1, org: 1 };

const enabled = () => !!(process.env.SARVAM_API_KEY || '').trim();
const langCode = lang => LANG[lang] || 'unknown';

// If Sarvam refuses a request (400/404/422: a setting it does not take), the next simpler form is tried
// and the one that works is remembered: keyterms off, then the older model, then the language left to Sarvam.
const VARIANTS = [
  { model: null, terms: true, lang: true },   // saaras:v4 (or SARVAM_MODEL) with the question's words
  { model: null, terms: false, lang: true },  // without keyterms
  { model: 'saaras:v3', terms: false, lang: true },
  { model: 'saaras:v3', terms: false, lang: false } // language detected by Sarvam
];
let variant = 0;
async function sarvamOnce(wav, lang, mode, signal, terms, v) {
  const fd = new FormData();
  fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'answer.wav');
  const model = v.model || process.env.SARVAM_MODEL || 'saaras:v4';
  fd.append('model', model);
  fd.append('mode', mode);
  fd.append('language_code', v.lang ? langCode(lang) : 'unknown');
  // keyterms: ONE form field holding a JSON array (Sarvam docs: up to 50 terms, 64 characters each, saaras:v4 only).
  // (Sending one field per word made Sarvam refuse the request, so every first answer cost an extra round trip
  // and the expected words were then dropped.)
  if (v.terms && /v4/.test(model) && terms && terms.length) fd.append('keyterms', JSON.stringify(terms.slice(0, 50).map(t => String(t).slice(0, 64))));
  const r = await fetch(process.env.SARVAM_URL || 'https://api.sarvam.ai/speech-to-text', {
    method: 'POST', body: fd, signal, headers: { 'api-subscription-key': process.env.SARVAM_API_KEY.trim() }
  });
  Key.note(r.status);
  if (!r.ok) {
    let detail = '';
    try { const j = await r.json(); detail = (j && (j.error && (j.error.message || j.error.code) || j.message || j.detail)) || ''; if (typeof detail !== 'string') detail = JSON.stringify(detail); } catch (e) { /* no body */ }
    const e = new Error('Sarvam ' + r.status + (r.status === 401 || r.status === 403 ? ': the key was refused (check SARVAM_API_KEY)' : r.status === 429 ? ': too many requests or no credit left' : '') + (detail ? ': ' + String(detail).slice(0, 160) : ''));
    e.status = r.status; throw e;
  }
  const j = await r.json();
  return String((j && j.transcript) || '').trim();
}
async function sarvam(wav, lang, mode, signal, terms) {
  let last = null;
  for (let i = variant; i < VARIANTS.length; i++) {
    try {
      const out = await sarvamOnce(wav, lang, mode, signal, terms, VARIANTS[i]);
      if (i !== variant) { variant = i; console.log('  voice: Sarvam works with setting ' + (i + 1) + ' of ' + VARIANTS.length + ' (' + JSON.stringify(VARIANTS[i]) + ')'); }
      return out;
    } catch (e) {
      last = e;
      if (![400, 404, 415, 422].includes(e.status)) throw e; // key, credit, network: a simpler request will not help
      console.log('  voice: ' + e.message + ' (mode ' + mode + ', setting ' + (i + 1) + '): trying a simpler request');
    }
  }
  throw last;
}

/** Recognise one spoken answer. kind: the form field's type (name, number, district, material, occupation,
 *  command ...). Resolves { text, en, mode, ms }: text = as spoken, en = English or Roman letters. */
async function recognise(wav, lang, kind) {
  const t0 = Date.now(), signal = AbortSignal.timeout(Number(process.env.VOICE_TIMEOUT_MS) || 12000);
  let mode = NAME_TYPES[kind] ? 'translit' : 'translate';
  const terms = KEYTERMS_BY[kind] || [];
  let [en, native] = await Promise.allSettled([sarvam(wav, lang, mode, signal, terms), sarvam(wav, lang, 'transcribe', signal, terms)]);
  // Roman letters refused? Then the English version (names are kept by Sarvam there too)
  if (en.status === 'rejected' && mode === 'translit' && [400, 404, 415, 422].includes(en.reason.status)) {
    mode = 'translate'; [en] = await Promise.allSettled([sarvam(wav, lang, mode, signal, terms)]);
  }
  if (en.status === 'rejected' && native.status === 'rejected') {
    console.log('  voice [' + (kind || '-') + ', ' + lang + '] FAILED: ' + en.reason.message);
    throw en.reason;
  }
  const english = en.status === 'fulfilled' ? en.value : '';
  // English answers are already English: the transcript is the same words.
  const text = native.status === 'fulfilled' && native.value ? native.value : english;
  if (process.env.VOICE_LOG !== '0') console.log('  voice [' + (kind || '-') + ', ' + lang + '] heard: "' + text + '" | ' + mode + ': "' + english + '" (' + (Date.now() - t0) + ' ms, ' + Math.round(wav.length / 32) + ' ms of audio)');
  return { text, en: english, mode, ms: Date.now() - t0 };
}

module.exports = { enabled, recognise, langCode, KEYTERMS, KEYTERMS_BY, LANG, _reset: () => { variant = 0; } };
