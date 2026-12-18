'use strict';
/* Cloud voice: the server passes one spoken answer to the speech service (a fake one here) and returns it in English and as spoken. */
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-voice-test-'));
process.env.FIELD_KEY = 'test-field-key';
const store = require('../src/store');
const { server } = require('../server.js');
const VoiceAsr = require('../src/voice-asr');
const A = require('../public/lib/acoustic.js');

// Fake speech service: records each request and answers like Sarvam's /speech-to-text.
const seen = [];
let fakeStatus = 200, fakeDelay = 0, refuseKeyterms = false;
const fake = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString('latin1');
    const field = n => { const m = body.match(new RegExp('name="' + n + '"\\r\\n\\r\\n([^\\r]*)')); return m ? Buffer.from(m[1], 'latin1').toString('utf8') : null; };
    const all = n => [...body.matchAll(new RegExp('name="' + n + '"\\r\\n\\r\\n([^\\r]*)', 'g'))].map(m => Buffer.from(m[1], 'latin1').toString('utf8'));
    const r = { key: req.headers['api-subscription-key'], model: field('model'), mode: field('mode'), lang: field('language_code'), keyterms: (() => { const k = all('keyterms'); if (k.length > 1) return ['MANY FIELDS']; if (!k.length) return []; try { const a = JSON.parse(k[0]); return Array.isArray(a) ? a : ['NOT AN ARRAY']; } catch (e) { return ['NOT JSON']; } })(), hasWav: /RIFF/.test(body) };
    seen.push(r);
    setTimeout(() => {
      if (fakeStatus !== 200) { res.writeHead(fakeStatus, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'Invalid API key' } })); }
      if (refuseKeyterms && r.keyterms.length) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'keyterms is not supported' } })); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ transcript: r.mode === 'translate' ? 'My name is Ramesh Kumar.' : r.mode === 'translit' ? 'Mera naam Kamal Singh hai.' : 'मेरा नाम रमेश कुमार है।', language_code: r.lang }));
    }, fakeDelay);
  });
});

let base;
test.before(() => new Promise(resolve => {
  store.load();
  fake.listen(0, () => {
    process.env.SARVAM_URL = 'http://localhost:' + fake.address().port + '/speech-to-text';
    server.listen(0, () => { base = 'http://localhost:' + server.address().port; resolve(); });
  });
}));
test.after(() => { server.close(); fake.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

const WAV = Buffer.from(A.encodeWav(new Float32Array(16000 * 2).map((_, i) => Math.sin(i / 8) * 0.3), 16000)).toString('base64');
const H = { 'Content-Type': 'application/json', 'x-field-key': 'test-field-key' };
const asr = (body, headers) => fetch(base + '/api/voice/asr', { method: 'POST', headers: headers || H, body: JSON.stringify(body) });

test('voice: off without SARVAM_API_KEY (the phone then uses its own model)', async () => {
  delete process.env.SARVAM_API_KEY;
  const st = await (await fetch(base + '/api/voice/status', { headers: H })).json();
  assert.strictEqual(st.cloud, false);
  assert.strictEqual((await asr({ lang: 'hi', wav: WAV })).status, 503);
});

test('voice: needs the field key', async () => {
  process.env.SARVAM_API_KEY = 'sk-test';
  assert.strictEqual((await fetch(base + '/api/voice/status')).status, 401);
  assert.strictEqual((await asr({ lang: 'hi', wav: WAV }, { 'Content-Type': 'application/json' })).status, 401);
});

test('voice: one answer comes back in English and as spoken, from two parallel requests', async () => {
  process.env.SARVAM_API_KEY = 'sk-test';
  seen.length = 0; fakeDelay = 300;
  const t0 = Date.now();
  const r = await asr({ lang: 'hi', wav: WAV });
  const ms = Date.now() - t0;
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.strictEqual(j.en, 'My name is Ramesh Kumar.');
  assert.strictEqual(j.text, 'मेरा नाम रमेश कुमार है।');
  assert.ok(ms < 550, 'the two requests run at the same time (' + ms + ' ms)');
  assert.deepStrictEqual(seen.map(x => x.mode).sort(), ['transcribe', 'translate']);
  for (const x of seen) {
    assert.strictEqual(x.key, 'sk-test');
    assert.strictEqual(x.model, 'saaras:v4');
    assert.strictEqual(x.lang, 'hi-IN');
    assert.ok(x.hasWav);
    assert.deepStrictEqual(x.keyterms, [], 'no kind given: no keyterms');
  }
  fakeDelay = 0;
});

test('voice: every app language maps to a language the service knows', async () => {
  const LANGS = Object.keys(VoiceAsr.LANG);
  assert.strictEqual(LANGS.length, 24);
  assert.strictEqual(VoiceAsr.langCode('raj'), 'hi-IN');  // Rajasthani: Hindi is closest
  assert.strictEqual(VoiceAsr.langCode('or'), 'od-IN');   // Odia uses "od" at Sarvam
  assert.strictEqual(VoiceAsr.langCode('xx'), 'unknown'); // anything else: let the service detect it
  seen.length = 0;
  await asr({ lang: 'ta', wav: WAV });
  assert.ok(seen.every(x => x.lang === 'ta-IN'));
});

test('voice: bad audio is refused; a refused key is a 503 the phone recognises (it then uses the browser)', async () => {
  process.env.SARVAM_API_KEY = 'sk-test';
  assert.strictEqual((await asr({ lang: 'hi', wav: Buffer.from('hello').toString('base64') })).status, 400);
  fakeStatus = 401;
  const r = await asr({ lang: 'hi', wav: WAV });
  assert.strictEqual(r.status, 503);
  const j = await r.json();
  assert.match(j.error, /SARVAM_API_KEY/);
  assert.strictEqual(j.keyRefused, true);
  const st = await (await fetch(base + '/api/voice/status', { headers: { 'x-field-key': process.env.FIELD_KEY || 'plinkmind-field' } })).json();
  assert.strictEqual(st.keyStatus, 'refused'); assert.strictEqual(st.cloud, false, 'phones are told to use the browser');
  fakeStatus = 200;
});

test('voice: the English answers the service returns fill the form', () => {
  const S = require('../public/lib/speech-parse.js');
  const cases = [
    ['name', 'My name is Ramesh Kumar.', 'Ramesh Kumar'],
    ['number', 'I am 35 years old.', 35],
    ['district', 'I am from Karauli district.', 'Karauli'],
    ['material', 'I work with sandstone.', 'sandstone'],
    ['occupation', 'I load stones on the trucks.', 'loader'],
    ['number', 'I have been working in the mine for 12 years.', 12]
  ];
  for (const [type, said, want] of cases) assert.strictEqual(S.parseField(type, said, { min: 0, max: 100 }), want, said);
});

test('voice: names come back in Roman letters (translit), never translated; each question gets only its own keyterms', async () => {
  process.env.SARVAM_API_KEY = 'sk-test';
  seen.length = 0;
  const name = await (await asr({ lang: 'hi', kind: 'name', wav: WAV })).json();
  assert.deepStrictEqual(seen.map(x => x.mode).sort(), ['transcribe', 'translit']);
  assert.ok(seen.every(x => x.keyterms.length === 0), 'a name is not pulled towards district names');
  assert.strictEqual(name.en, 'Mera naam Kamal Singh hai.');
  assert.strictEqual(name.mode, 'translit');
  const S = require('../public/lib/speech-parse.js');
  assert.strictEqual(S.parseField('name', name.en, {}), 'Kamal Singh');
  seen.length = 0;
  await asr({ lang: 'hi', kind: 'district', wav: WAV });
  assert.deepStrictEqual(seen.map(x => x.mode).sort(), ['transcribe', 'translate']);
  assert.ok(seen.every(x => x.keyterms.includes('Karauli') && x.keyterms.includes('Jaipur') && !x.keyterms.includes('sandstone')));
  seen.length = 0;
  await asr({ lang: 'hi', kind: 'material', wav: WAV });
  assert.ok(seen.every(x => x.keyterms.includes('sandstone') && !x.keyterms.includes('Karauli')));
  seen.length = 0;
  await asr({ lang: 'hi', kind: 'number', wav: WAV });
  assert.ok(seen.every(x => x.keyterms.length === 0));
});

test('voice: Rajasthani and Hindi ways of answering are understood', () => {
  const S = require('../public/lib/speech-parse.js');
  const cases = [
    ['name', 'Mhara naam Suraj Meena se', 'Suraj Meena'],
    ['material', 'Lal patthar', 'sandstone'],
    ['occupation', 'मैं पत्थर काटता हूँ', 'cutter'],
    ['occupation', 'Patthar katai karta hoon', 'cutter'],
    ['occupation', 'Truck mein ladai karta hoon', 'loader'],
    ['number', 'Meri umar 42 saal hai.', 42],
    ['district', 'मैं जयपुर से हूँ', 'Jaipur']
  ];
  for (const [type, said, want] of cases) assert.strictEqual(S.parseField(type, said, { min: 0, max: 100 }), want, said);
});

test('voice: if Sarvam refuses a setting, a simpler request is tried and remembered; a refused key is said plainly', async () => {
  process.env.SARVAM_API_KEY = 'sk-test';
  VoiceAsr._reset(); refuseKeyterms = true; seen.length = 0;
  const r = await asr({ lang: 'hi', kind: 'district', wav: WAV });
  assert.strictEqual(r.status, 200, 'works without keyterms');
  assert.ok(seen.some(x => x.keyterms.length) && seen.some(x => !x.keyterms.length));
  seen.length = 0;
  await asr({ lang: 'hi', kind: 'district', wav: WAV });
  assert.ok(seen.every(x => !x.keyterms.length), 'the working setting is remembered');
  refuseKeyterms = false; VoiceAsr._reset();
  fakeStatus = 403;
  const bad = await asr({ lang: 'hi', kind: 'name', wav: WAV });
  assert.strictEqual(bad.status, 503);
  assert.match((await bad.json()).error, /Sarvam 403: the key was refused.*Invalid API key/);
  fakeStatus = 200;
});
