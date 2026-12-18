'use strict';
/* Uploads from the field app: batching, the server's size limit, and a full offline camp. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-sync-test-'));
process.env.FIELD_KEY = 'test-field-key';
const store = require('../src/store');
const { server } = require('../server.js');
const Batch = require('../public/lib/batch.js');
const A = require('../public/lib/acoustic.js');
const S = require('../public/lib/synth.js');

let base;
test.before(() => new Promise(resolve => { store.load(); server.listen(0, () => { base = 'http://localhost:' + server.address().port; resolve(); }); }));
test.after(() => { server.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

// One chest site as the phone sends it: 15 s at 4 kHz, about 156 KB in base64.
const s = S.synth({ seconds: 15, seed: 3 });
const WAV = Buffer.from(A.encodeWav(A.preprocess(s.samples, s.sampleRate), A.TARGET_SR)).toString('base64');
function screening(i) {
  return {
    clientId: 'camp-' + i, takenAt: new Date().toISOString(), consent: { given: true, by: 'Signed' }, symptoms: [],
    worker: { workerId: 'RJ-KAR-T' + i, name: 'Worker ' + i, age: 40, sex: 'M', district: 'Karauli', material: 'sandstone', occupation: 'cutter', exposureYears: 12 },
    sites: [{ site: 'Back, lower left', wavBase64: WAV }, { site: 'Back, lower right', wavBase64: WAV }]
  };
}
function post(body) {
  return fetch(base + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-field-key': 'test-field-key' }, body: JSON.stringify(body) });
}
// The same send function the field app uses, minus the translations.
function send(batch, isLast) {
  return post({ deviceId: 'test', district: 'Karauli', withRegistry: isLast, screenings: batch }).then(r => {
    if (r.ok) return r.json();
    throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  });
}

test('batch: plan keeps order and stays under the item and size limits', () => {
  const items = Array.from({ length: 90 }, (_, i) => screening(i));
  const batches = Batch.plan(items);
  assert.deepStrictEqual(batches.flat().map(x => x.clientId), items.map(x => x.clientId));
  for (const b of batches) {
    assert.ok(b.length <= Batch.MAX_ITEMS);
    assert.ok(b.reduce((n, x) => n + Batch.sizeOf(x), 0) <= Batch.MAX_BYTES);
  }
  assert.strictEqual(Batch.plan([]).length, 0);
});

test('batch: a 413 answer splits the batch and retries; a single oversized item is reported, not fatal', async () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ clientId: 'x' + i, big: i === 5 }));
  const calls = [];
  const fake = (batch, isLast) => {
    calls.push(batch.length);
    if (batch.length > 2 || batch.some(x => x.big)) return Promise.reject(Object.assign(new Error('too large'), { status: 413 }));
    return Promise.resolve({ accepted: batch.map(x => x.clientId), registry: isLast ? ['list'] : undefined });
  };
  const out = await Batch.uploadAll(items, fake, { maxItems: 8 });
  assert.deepStrictEqual(out.accepted.sort(), ['x0', 'x1', 'x2', 'x3', 'x4', 'x6', 'x7']);
  assert.deepStrictEqual(out.rejected.map(r => r.clientId), ['x5']);
  assert.deepStrictEqual(out.last.registry, ['list']);
});

test('batch: other errors stop the upload and say what already arrived', async () => {
  const items = Array.from({ length: 50 }, (_, i) => ({ clientId: 'y' + i }));
  let n = 0;
  const flaky = batch => (++n === 2 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve({ accepted: batch.map(x => x.clientId) }));
  await assert.rejects(Batch.uploadAll(items, flaky), err => err.partial.accepted.length === 20);
});

test('server: an upload over the size limit gets a clear 413, not a dropped connection', async () => {
  const r = await post({ deviceId: 'test', district: 'Karauli', screenings: Array.from({ length: 90 }, (_, i) => screening(1000 + i)) });
  assert.strictEqual(r.status, 413);
  assert.match((await r.json()).error, /too large/i);
});

test('server: a whole offline camp (90 screenings with audio) uploads in batches', async () => {
  const items = Array.from({ length: 90 }, (_, i) => screening(i));
  const seen = [];
  const out = await Batch.uploadAll(items, send, { onBatch: (res, batch) => seen.push(batch.length) });
  assert.strictEqual(out.accepted.length, 90);
  assert.strictEqual(out.rejected.length, 0);
  assert.ok(seen.length >= 5, 'sent in several batches');
  assert.ok(out.last.registry.some(w => w.workerId === 'RJ-KAR-T89'), 'worker list comes with the last batch');
  assert.strictEqual(store.data.screenings.filter(x => x.clientId.startsWith('camp-')).length, 90);
  // Sending the same camp again creates no duplicates.
  const again = await Batch.uploadAll(items, send);
  assert.strictEqual(again.accepted.length, 90);
  assert.strictEqual(store.data.screenings.filter(x => x.clientId.startsWith('camp-')).length, 90);
});

test('server: batches before the last one do not carry the worker list', async () => {
  const r = await post({ deviceId: 'test', district: 'Karauli', withRegistry: false, screenings: [] });
  const j = await r.json();
  assert.strictEqual(r.status, 200);
  assert.strictEqual(j.registry, undefined);
  assert.strictEqual(j.hospitals, undefined);
});

test('server: no district or an unknown district gets nothing and stores nothing', async () => {
  const before = store.data.screenings.length;
  for (const body of [{ deviceId: 'test', screenings: [screening(500)] },
    { deviceId: 'test', district: 'Mumbai', screenings: [screening(501)] },
    { deviceId: 'test', district: '', withRegistry: false, screenings: [screening(502)] }]) {
    const r = await post(body);
    const j = await r.json();
    assert.strictEqual(r.status, 400);
    assert.strictEqual(j.code, 'district');
    assert.strictEqual(j.registry, undefined, 'no worker list without a district');
  }
  assert.strictEqual(store.data.screenings.length, before);
});

test('server: a phone gets back only its own district\'s workers', async () => {
  const jaipur = screening(600);
  jaipur.clientId = 'jaipur-1';
  Object.assign(jaipur.worker, { workerId: 'RJ-JAI-T1', district: 'Jaipur', phone: '9876543210' });
  assert.strictEqual((await post({ deviceId: 'test', district: 'Jaipur', screenings: [jaipur] })).status, 200);

  const karauli = await (await post({ deviceId: 'test', district: 'Karauli', screenings: [] })).json();
  assert.ok(karauli.registry.length > 0);
  assert.ok(karauli.registry.every(w => w.district === 'Karauli'));
  assert.ok(!karauli.registry.some(w => w.workerId === 'RJ-JAI-T1'));

  const jaipurList = await (await post({ deviceId: 'test', district: 'Jaipur', screenings: [] })).json();
  assert.deepStrictEqual(jaipurList.registry.map(w => w.workerId), ['RJ-JAI-T1']);
});
