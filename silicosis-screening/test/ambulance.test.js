'use strict';
/* Ambulance for a high-risk worker: request from the field app, live location, dashboard, public tracking link. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-amb-test-'));
process.env.FIELD_KEY = 'test-field-key';
process.env.ADMIN_PASSWORD = 'test-admin';
const store = require('../src/store');
const { server } = require('../server.js');
const Risk = require('../public/lib/risk.js');

let base, admin;
test.before(() => new Promise(resolve => {
  store.load();
  server.listen(0, async () => {
    base = 'http://localhost:' + server.address().port;
    admin = (await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-admin' }) })).json()).token;
    resolve();
  });
}));
test.after(() => { server.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

const FH = { 'Content-Type': 'application/json', 'x-field-key': 'test-field-key' };
const AH = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + admin });
const post = (p, body, h) => fetch(base + p, { method: 'POST', headers: h || FH, body: JSON.stringify(body) });
const KARAULI = { lat: 26.4989, lng: 77.0153, accuracy: 12 };
const worker = { workerId: 'RJ-KAR-AMB1', name: 'Ramesh Kumar', age: 48, sex: 'M', phone: '9876543210', village: 'Sapotra', district: 'Karauli' };

test('ambulance: needs the field key and a worker name', async () => {
  assert.strictEqual((await post('/api/ambulance', { worker }, { 'Content-Type': 'application/json' })).status, 401);
  assert.strictEqual((await post('/api/ambulance', { worker: { name: '' } })).status, 400);
});

let amb;
test('ambulance: a request gets an id, a private tracking link and the nearest hospital; asking again returns the same trip', async () => {
  const r = await post('/api/ambulance', { clientId: 'amb-scr-1', worker, risk: { score: 82, tier: 3 }, location: KARAULI, screener: 'Demo Screener', camp: 'Demo camp' });
  assert.strictEqual(r.status, 200);
  amb = await r.json();
  assert.match(amb.id, /^AMB-[0-9A-F]{8}$/);
  assert.match(amb.token, /^[0-9a-f]{32}$/);
  assert.strictEqual(amb.trackPath, '/track/' + amb.token);
  assert.strictEqual(amb.status, 'requested');
  assert.ok(amb.hospital && amb.hospital.name, 'nearest hospital chosen');
  assert.strictEqual(amb.hospital.district, 'Karauli');
  const again = await (await post('/api/ambulance', { clientId: 'amb-scr-1', worker, location: KARAULI })).json();
  assert.strictEqual(again.id, amb.id);
});

test('ambulance: live location needs the trip token, stays inside Rajasthan, and builds the track', async () => {
  const p = '/api/ambulance/' + amb.id + '/location';
  assert.strictEqual((await post(p, { token: 'f'.repeat(32), lat: 26.5, lng: 77.02 })).status, 404);
  assert.strictEqual((await post(p, { token: amb.token, lat: 19.07, lng: 72.88 })).status, 400); // Mumbai: refused
  const r = await post(p, { token: amb.token, lat: 26.5100, lng: 77.0300, accuracy: 8 });
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await r.json()).status, 'requested');
  const a = store.data.ambulances.find(x => x.id === amb.id);
  assert.strictEqual(a.track.length, 2);
  assert.deepStrictEqual([a.location.lat, a.location.lng], [26.51, 77.03]);
  await post(p, { token: amb.token, lat: 26.5100, lng: 77.03001, accuracy: 8 }); // 1 m: position updated, no new track point
  assert.strictEqual(a.track.length, 2);
});

test('ambulance: the dashboard lists trips (login needed) and its status reaches the phone', async () => {
  assert.strictEqual((await fetch(base + '/api/ambulances')).status, 401);
  const list = await (await fetch(base + '/api/ambulances', { headers: AH() })).json();
  assert.strictEqual(list[0].id, amb.id);
  assert.strictEqual(list[0].active, true);
  const r = await fetch(base + '/api/ambulances/' + amb.id, { method: 'PATCH', headers: AH(), body: JSON.stringify({ status: 'dispatched', vehicle: 'RJ-34 108 0042' }) });
  assert.strictEqual((await r.json()).statusLabel, 'Ambulance on the way');
  const phone = await (await post('/api/ambulance/' + amb.id + '/location', { token: amb.token, lat: 26.52, lng: 77.04, accuracy: 9 })).json();
  assert.strictEqual(phone.status, 'dispatched');
  assert.strictEqual(phone.vehicle, 'RJ-34 108 0042');
  assert.strictEqual((await fetch(base + '/api/ambulances/' + amb.id, { method: 'PATCH', headers: AH(), body: JSON.stringify({ status: 'flying' }) })).status, 400);
});

test('tracking link: public, but shows only what the crew needs', async () => {
  const page = await fetch(base + '/track/' + amb.token);
  assert.strictEqual(page.status, 200);
  assert.match(await page.text(), /live location/i);
  assert.match(page.headers.get('x-robots-tag') || '', /noindex/);
  const v = await (await fetch(base + '/api/track/' + amb.token)).json();
  assert.strictEqual(v.worker.name, 'Ramesh Kumar');
  assert.strictEqual(v.status, 'dispatched');
  assert.ok(v.location && v.track.length >= 2);
  assert.ok(v.hospital.name);
  assert.strictEqual(v.worker.phone, undefined, 'no phone number on the public page');
  assert.strictEqual(v.worker.workerId, undefined, 'no worker ID on the public page');
  assert.strictEqual(v.token, undefined);
  assert.strictEqual((await fetch(base + '/api/track/' + 'a'.repeat(32))).status, 404);
  assert.strictEqual((await fetch(base + '/track/not-a-token')).status, 404);
});

test('tracking link: stops showing anything 2 hours after the trip ends', async () => {
  const end = await (await post('/api/ambulance/' + amb.id + '/end', { token: amb.token, status: 'closed' })).json();
  assert.strictEqual(end.status, 'closed');
  assert.strictEqual(end.active, false);
  let v = await (await fetch(base + '/api/track/' + amb.token)).json();
  assert.strictEqual(v.expired, false); // just ended: last position still visible
  store.data.ambulances.find(x => x.id === amb.id).endedAt = new Date(Date.now() - 3 * 3600e3).toISOString();
  v = await (await fetch(base + '/api/track/' + amb.token)).json();
  assert.strictEqual(v.expired, true);
  assert.strictEqual(v.worker, undefined);
  assert.strictEqual(v.location, undefined);
  // a closed trip takes no more positions
  const after = await (await post('/api/ambulance/' + amb.id + '/location', { token: amb.token, lat: 26.6, lng: 77.1 })).json();
  assert.strictEqual(after.status, 'closed');
});

test('referral: a tier-3 screening uploaded after the ambulance call becomes urgent and is linked', async () => {
  const w2 = Object.assign({}, worker, { workerId: 'RJ-KAR-AMB2', name: 'Sita Devi', sex: 'F', material: 'sandstone', occupation: 'driller', exposureYears: 30, smoker: true });
  const symptoms = ['breathless', 'cough3w', 'chestpain', 'weightloss', 'pastTB'];
  const risk = Risk.score({ exposureYears: 30, material: 'sandstone', occupation: 'driller', symptoms, smoker: true, anomaly: null, previousScore: null });
  assert.strictEqual(risk.tier, 3, 'test data must be tier 3');
  const a2 = await (await post('/api/ambulance', { clientId: 'amb-scr-2', worker: w2, risk, location: KARAULI })).json();
  const sync = await (await post('/api/sync', { deviceId: 'test', district: 'Karauli', screenings: [{ clientId: 'amb-scr-2', takenAt: new Date().toISOString(), consent: { given: true }, worker: w2, symptoms, sites: [] }] })).json();
  assert.deepStrictEqual(sync.accepted, ['amb-scr-2']);
  const ref = store.data.referrals.find(r => r.workerId === 'RJ-KAR-AMB2');
  assert.strictEqual(ref.priority, 'urgent');
  assert.ok(ref.history.some(h => h.note.includes(a2.id)));
  assert.strictEqual(store.data.ambulances.find(x => x.id === a2.id).referralId, ref.id);
});
