'use strict';
/* Sarvam AI for the whole app (with a fake Sarvam server): speech, translation, chat, worker letter. */
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-sarvam-test-'));
process.env.FIELD_KEY = 'test-field-key';
process.env.ADMIN_PASSWORD = 'test-admin';
const store = require('../src/store');
const { server } = require('../server.js');
const Risk = require('../public/lib/risk.js');
const Sarvam = require('../src/sarvam');

// ---- fake Sarvam: /text-to-speech, /translate, /v1/chat/completions ----
const calls = { tts: [], translate: [], chat: [] };
let refuseModel = null;
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(300, 1)]).toString('base64');
const fake = http.createServer((req, res) => {
  const c = []; req.on('data', d => c.push(d));
  req.on('end', () => {
    const b = JSON.parse(Buffer.concat(c).toString('utf8') || '{}');
    const ok = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers['api-subscription-key'] !== 'sk-test') { res.writeHead(403); return res.end('{}'); }
    if (req.url === '/text-to-speech') { calls.tts.push(b); return ok({ request_id: 'x', audios: [WAV] }); }
    if (req.url === '/translate') {
      calls.translate.push(b);
      const out = /BREAK/.test(b.input) ? b.input.replace(/\{\w+\}/g, 'X') : '[' + b.target_language_code + '] ' + b.input;
      return ok({ translated_text: out, source_language_code: 'en-IN' });
    }
    if (req.url === '/v1/chat/completions') {
      calls.chat.push(b);
      if (b.model === refuseModel) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"model not available"}}'); }
      return ok({ choices: [{ message: { role: 'assistant', content: '<think>…</think>Sure: {"value": "Ramesh Kumar"}' } }] });
    }
    res.writeHead(404); res.end('{}');
  });
});

let base, admin;
test.before(() => new Promise(resolve => {
  store.load();
  fake.listen(0, () => {
    process.env.SARVAM_BASE_URL = 'http://localhost:' + fake.address().port;
    process.env.SARVAM_API_KEY = 'sk-test';
    server.listen(0, async () => {
      base = 'http://localhost:' + server.address().port;
      admin = (await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-admin' }) })).json()).token;
      resolve();
    });
  });
}));
test.after(() => { server.close(); fake.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

const FH = { 'Content-Type': 'application/json', 'x-field-key': 'test-field-key' };
const post = (p, body, h) => fetch(base + p, { method: 'POST', headers: h || FH, body: JSON.stringify(body) });

test('status: the phone learns that Sarvam voice and translation are on', async () => {
  const st = await (await fetch(base + '/api/voice/status', { headers: FH })).json();
  assert.deepStrictEqual([st.cloud, st.tts, st.translate], [true, true, true]);
  assert.ok(st.ttsLangs.includes('hi') && st.ttsLangs.includes('raj') && !st.ttsLangs.includes('ur'));
});

test('speech: questions are spoken by Sarvam, cached on the server, in the right voice language', async () => {
  const r = await post('/api/voice/tts', { lang: 'raj', text: 'आपका नाम क्या है?' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get('content-type'), 'audio/wav');
  assert.strictEqual(Buffer.from(await r.arrayBuffer()).toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(calls.tts.length, 1);
  assert.strictEqual(calls.tts[0].language_code, 'hi-IN'); // Rajasthani is read by the Hindi voice (bulbul:v3 field name)
  assert.strictEqual(calls.tts[0].model, 'bulbul:v3');
  assert.strictEqual(calls.tts[0].speaker, 'priya');
  await post('/api/voice/tts', { lang: 'raj', text: 'आपका नाम क्या है?' });
  assert.strictEqual(calls.tts.length, 1, 'second time from the cache: no new Sarvam call');
  await post('/api/voice/tts', { lang: 'or', text: 'ନାମ' });
  assert.strictEqual(calls.tts[1].language_code, 'od-IN');
});

test('speech: needs the field key or a dashboard login; languages without a Sarvam voice say so', async () => {
  assert.strictEqual((await post('/api/voice/tts', { lang: 'hi', text: 'x' }, { 'Content-Type': 'application/json' })).status, 401);
  assert.strictEqual((await post('/api/voice/tts', { lang: 'hi', text: 'dashboard' }, { 'Content-Type': 'application/json', Authorization: 'Bearer ' + admin })).status, 200);
  assert.strictEqual((await post('/api/voice/tts', { lang: 'ur', text: 'نام' })).status, 415); // the phone then uses its own voice
  delete process.env.SARVAM_API_KEY;
  assert.strictEqual((await post('/api/voice/tts', { lang: 'hi', text: 'no key' })).status, 503);
  process.env.SARVAM_API_KEY = 'sk-test';
});

test('translation: missing screen texts are translated with their {placeholders}; broken ones are left out; cached', async () => {
  const items = { 'm.syncDone': '{n} screening(s) uploaded.', 'home.new': 'New screening', 'bad': 'BREAK {n} here', 'L:material:granite': 'Granite' };
  const j = await (await post('/api/i18n', { lang: 'sat', items })).json();
  assert.strictEqual(j.strings['m.syncDone'], '[sat-IN] {n} screening(s) uploaded.');
  assert.strictEqual(j.strings['L:material:granite'], '[sat-IN] Granite');
  assert.strictEqual(j.strings.bad, undefined, 'a translation that lost {n} is not used');
  assert.ok(calls.translate.every(c => c.model === 'sarvam-translate:v1' && c.source_language_code === 'en-IN'));
  const before = calls.translate.length;
  await post('/api/i18n', { lang: 'sat', items: { 'home.new': 'New screening' } });
  assert.strictEqual(calls.translate.length, before, 'from the cache');
  assert.strictEqual((await post('/api/i18n', { lang: 'raj', items })).status, 415); // Rajasthani keeps the Hindi screens
  assert.strictEqual((await post('/api/i18n', { lang: 'sat', items }, { 'Content-Type': 'application/json' })).status, 401);
  assert.ok(Sarvam.sameMarks('<b>{n}</b> x', 'y <b>{n}</b>') && !Sarvam.sameMarks('<b>{n}</b>', '{n}'));
});

test('unclear answers: Sarvam chat reads them; a refused model falls back to the next', async () => {
  let j = await (await post('/api/voice/field', { type: 'name', text: 'मेरा नाम रमेश कुमार है' })).json();
  assert.strictEqual(j.value, 'Ramesh Kumar');
  assert.strictEqual(calls.chat[0].model, 'sarvam-105b', 'the model the chat endpoint serves is tried first');
  assert.strictEqual(calls.chat[0].reasoning_effort, null);
  refuseModel = 'sarvam-105b';
  j = await (await post('/api/voice/field', { type: 'name', text: 'नाम रमेश कुमार' })).json();
  assert.strictEqual(j.value, 'Ramesh Kumar');
  assert.strictEqual(calls.chat[calls.chat.length - 1].model, 'sarvam-105b-conversations');
  refuseModel = null;
  j = await (await post('/api/voice/field', { type: 'number', text: 'pachaas' })).json();
  assert.strictEqual(j.value, null, 'a name is not accepted as a number');
});

test('worker letter: in the language of the screening, English under each line, login needed', async () => {
  const w = { workerId: 'RJ-KAR-LTR1', name: 'Murugan', age: 45, sex: 'M', district: 'Karauli', material: 'sandstone', occupation: 'driller', exposureYears: 30, smoker: true };
  const symptoms = ['breathless', 'cough3w', 'chestpain', 'weightloss', 'pastTB'];
  assert.strictEqual(Risk.score({ exposureYears: 30, material: 'sandstone', occupation: 'driller', symptoms, smoker: true, anomaly: null }).tier, 3);
  const sync = await (await post('/api/sync', { deviceId: 't', district: 'Karauli', screenings: [{ clientId: 'ltr-1', takenAt: new Date().toISOString(), camp: 'Sapotra camp', lang: 'ta', consent: { given: true }, worker: w, symptoms, sites: [] }] })).json();
  assert.strictEqual(sync.referrals.length, 1);
  assert.strictEqual(store.data.workers.find(x => x.workerId === 'RJ-KAR-LTR1').lang, 'ta');
  const id = sync.referrals[0].id;
  assert.strictEqual((await fetch(base + '/letter/' + id)).status, 401);
  let html = await (await fetch(base + '/letter/' + id + '?t=' + admin)).text();
  assert.match(html, /<html lang="ta"/);
  assert.match(html, /\[ta-IN\] Dear Murugan,/);              // translated, name filled in after translation
  assert.match(html, /class="en" lang="en">Dear Murugan,/);   // English underneath
  assert.match(html, /Sapotra camp/);
  assert.match(html, /🔊 Listen/);
  html = await (await fetch(base + '/letter/' + id + '?lang=en&t=' + admin)).text();
  assert.doesNotMatch(html, /\[ta-IN\]/);
  html = await (await fetch(base + '/letter/' + id + '?lang=raj&t=' + admin)).text();
  assert.match(html, /\[hi-IN\] Dear Murugan,/);              // Rajasthani letter uses Hindi
});

test('Hugging Face is not used any more: without the Sarvam key, voice understanding is off even with HF_TOKEN set', async () => {
  process.env.HF_TOKEN = 'hf_should_not_be_used';
  delete process.env.SARVAM_API_KEY;
  const before = calls.chat.length;
  assert.strictEqual((await post('/api/voice/field', { type: 'name', text: 'Ramesh' })).status, 503);
  assert.strictEqual((await post('/api/voice/parse', { text: 'Ramesh, 42 years' })).status, 503);
  assert.strictEqual(calls.chat.length, before);
  process.env.SARVAM_API_KEY = 'sk-test';
  delete process.env.HF_TOKEN;
  const j = await (await post('/api/voice/parse', { text: 'मेरा नाम रमेश कुमार है' })).json();
  assert.strictEqual(j.name, undefined); // the fake chat answers {"value": ...}, which is not a field: nothing filled, no error
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8') + require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'field', 'voice.js'), 'utf8');
  assert.doesNotMatch(src, /huggingface|HF_TOKEN|whisper/i);
});
