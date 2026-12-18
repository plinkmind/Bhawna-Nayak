// Run with:  npm test   (Node 18+, no dependencies)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const A = require('../public/lib/acoustic.js');
const R = require('../public/lib/risk.js');
const { synth } = require('../public/lib/synth.js');

test('acoustic: normal breathing passes quality and scores low', () => {
  const s = synth({ seconds: 15 });
  const r = A.analyze(s.samples, s.sampleRate);
  assert.ok(r.quality.ok, r.quality.issues.join(';'));
  assert.ok(r.anomaly < 0.4, 'anomaly ' + r.anomaly);
  assert.ok(Math.abs(r.features.respRate - 15) < 3, 'resp rate ' + r.features.respRate);
});
test('acoustic: crackles raise the anomaly score', () => {
  const s = synth({ seconds: 15, crackleRate: 5, harsh: 0.5 });
  const r = A.analyze(s.samples, s.sampleRate);
  assert.ok(r.features.cracklesPerCycle >= 1);
  assert.ok(r.anomaly > 0.7, 'anomaly ' + r.anomaly);
});
test('acoustic: rejects short, silent and noisy recordings', () => {
  assert.ok(!A.analyze(synth({ seconds: 3 }).samples, 8000).quality.ok);
  assert.ok(!A.analyze(new Float32Array(80000), 8000).quality.ok);
  const noisy = synth({ seconds: 15, hum: 0.4 });
  assert.strictEqual(A.analyze(noisy.samples, noisy.sampleRate).anomaly, null);
});
test('acoustic: WAV round trip keeps the result', () => {
  const s = synth({ seconds: 15, crackleRate: 4 });
  const down = A.preprocess(s.samples, s.sampleRate);
  const back = A.decodeWav(A.encodeWav(down, A.TARGET_SR));
  assert.strictEqual(back.sampleRate, 4000);
  assert.ok(A.analyze(back.samples, back.sampleRate).anomaly > 0.6);
});
test('risk: tiers follow exposure, symptoms and sounds', () => {
  const low = R.score({ exposureYears: 2, material: 'marble', occupation: 'supervisor', symptoms: [], anomaly: 0.1 });
  const high = R.score({ exposureYears: 20, material: 'sandstone', occupation: 'cutter', symptoms: ['breathless', 'cough3w'], anomaly: 0.9 });
  assert.strictEqual(low.tier, 1); assert.strictEqual(high.tier, 3);
  assert.ok(high.score <= 100);
});
test('risk: strong acoustic signal escalates, sharp rise escalates', () => {
  const r = R.score({ exposureYears: 6, material: 'limestone', occupation: 'loader', symptoms: [], anomaly: 0.8 });
  assert.strictEqual(r.tier, 3);
  const rise = R.score({ exposureYears: 10, material: 'sandstone', occupation: 'loader', symptoms: ['cough3w'], anomaly: 0.5, previousScore: 15 });
  assert.ok(rise.reasons.some(x => /rose/.test(x)));
});
test('risk: no recording still gives a score from exposure', () => {
  const r = R.score({ exposureYears: 15, material: 'sandstone', occupation: 'driller', symptoms: [], anomaly: null });
  assert.ok(r.score > 0); assert.ok(r.reasons.some(x => /No usable/.test(x)));
});

const H = require('../public/lib/hospitals.js');
const Rep = require('../public/lib/report.js');
test('hospitals: nearest by camp location, else worker district', () => {
  const list = H.defaults();
  const nearKarauli = H.nearest(list, 'Jaipur', { lat: 26.55, lng: 77.0 });
  assert.strictEqual(nearKarauli.district, 'Karauli');
  assert.ok(nearKarauli.distanceKm < 15);
  const noGps = H.nearest(list, 'Dausa', null);
  assert.strictEqual(noGps.district, 'Dausa');
  assert.ok(/district/.test(noGps.how));
  assert.strictEqual(H.nearest([], 'Dausa', null), null);
});
test('report: referral report names the hospital and the worker', () => {
  const R = require('../public/lib/risk.js');
  const risk = R.score({ exposureYears: 20, material: 'sandstone', occupation: 'cutter', symptoms: ['breathless'], anomaly: 0.9 });
  const html = Rep.referralReport({
    referral: { id: 'REF-1', screeningId: 'S1', board: R.boardFor('Karauli'), priority: 'urgent', status: 'queued', createdAt: '2026-11-27T10:00:00Z',
      hospital: { name: 'Government District Hospital, Karauli', distanceKm: 12, how: 'nearest to the screening camp' } },
    worker: { workerId: 'W1', name: 'Ramesh <b>', age: 45, sex: 'M', district: 'Karauli', material: 'sandstone', occupation: 'cutter', exposureYears: 20 },
    screenings: [{ id: 'S1', takenAt: '2026-11-27T10:00:00Z', camp: 'Hindaun', screener: 'Asha', symptoms: ['breathless'], sites: [], risk }],
    risk: R, verify: 'X'
  });
  assert.ok(html.includes('Government District Hospital, Karauli'));
  assert.ok(html.includes('About 12 km'));
  assert.ok(html.includes('Ramesh &lt;b&gt;'), 'worker name is escaped');
});

const SP = require('../public/lib/speech-parse.js');
test('speech: answers in different languages become form values', () => {
  assert.strictEqual(SP.parseField('name', 'मेरा नाम रमेश कुमार है'), 'Ramesh Kumar');
  assert.strictEqual(SP.parseField('name', 'My name is Sita Devi.'), 'Sita Devi');
  assert.strictEqual(SP.parseField('name', 'મારું નામ સીતા દેવી છે'), 'Sita Devi', 'Gujarati is romanised on the phone');
  assert.strictEqual(SP.parseField('name', 'আমার নাম সুমন দাস'), 'Suman Das', 'Bengali is romanised on the phone');
  assert.strictEqual(SP.parseField('name', 'ਮੇਰਾ ਨਾਮ ਹਰਜੀਤ ਕੌਰ ਹੈ'), 'Harjit Kaur', 'Punjabi is romanised on the phone');
  assert.strictEqual(SP.parseField('name', 'Иван'), null, 'other scripts go through the English translation');
  assert.strictEqual(SP.parseField('number', 'पैंतालीस साल', { min: 14, max: 100 }), 45);
  assert.strictEqual(SP.parseField('number', '૪૫ વર્ષ', { min: 14, max: 100 }), 45);
  assert.strictEqual(SP.parseField('number', 'forty-five years', { min: 14, max: 100 }), 45);
  assert.strictEqual(SP.parseField('number', 'पांच', { min: 14, max: 100 }), null, 'age out of range');
  assert.strictEqual(SP.parseField('mobile', 'नौ आठ सात छह पांच चार तीन दो एक शून्य'), '9876543210');
  assert.strictEqual(SP.parseField('mobile', 'nine eight double seven six five four three two one'), '9877654321');
  assert.strictEqual(SP.parseField('id', 'मेरा कार्ड नंबर एम एच 2290 है'), 'MH2290');
  assert.strictEqual(SP.parseField('sex', 'महिला'), 'F');
  assert.strictEqual(SP.parseField('district', 'हां', { current: 'Jaipur' }), 'Jaipur');
  assert.strictEqual(SP.parseField('district', 'करौली'), 'Karauli');
  assert.strictEqual(SP.parseField('material', 'मकराना मार्बल'), 'marble');
  assert.strictEqual(SP.parseField('occupation', 'कटिंग का काम करता हूं'), 'cutter');
  assert.strictEqual(SP.parseField('occupation', 'I drive a truck.'), 'loader');
  assert.strictEqual(SP.parseField('yesno', 'नहीं पीता'), false);
  assert.strictEqual(SP.parseField('yesno', "I don't smoke"), false);
  assert.ok(SP.isSkip('pata nahi') && !SP.isSkip('रमेश'));
  assert.strictEqual(SP.cleanHeard(' Thank you.'), '');
});

test('speech: more Indian scripts are read on the phone', () => {
  const S = require('../public/lib/speech-parse.js');
  assert.equal(S.parseField('name', 'నా పేరు రమేష్ కుమార్'), 'Ramesh Kumar');
  assert.equal(S.parseField('name', 'ரமேஷ் குமார்'), 'Ramesh Kumar');
  assert.equal(S.parseField('name', 'രമേശ് കുമാർ'), 'Ramesh Kumar');
  assert.equal(S.parseField('district', 'ಜೋಧಪುರ'), 'Jodhpur');
  assert.equal(S.parseField('district', 'ஆம்', { current: 'Karauli' }), 'Karauli');
  assert.equal(S.parseField('material', 'கிரானைட்'), 'granite');
  assert.equal(S.parseField('occupation', 'ଡ୍ରିଲିଂ'), 'driller');
  assert.equal(S.parseField('number', '௪௫ வயது', { min: 14, max: 100 }), 45);
});

test('i18n: every extra language has all core keys and labels', () => {
  global.window = {};
  require('../public/field/i18n-extra.js');
  const X = window.PM_I18N_EXTRA;
  const full = Object.keys(X.dict).filter(l => Object.keys(X.dict[l]).length);
  assert.equal(full.length, 15);
  for (const l of full) {
    assert.ok(X.dict[l]['c.text'].length > 100, l);
    assert.ok(X.dict[l]['v.q.w-district'].includes('{d}'), l);
    assert.equal(Object.keys(X.labels[l].district).length, 20, l);
  }
});
