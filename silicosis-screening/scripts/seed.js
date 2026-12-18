/*
 * Fill the database with DEMO workers and screenings so the dashboard can be shown.
 * All people and recordings are synthetic.   Usage:  node scripts/seed.js [count]
 * Wipes existing data first.
 */
'use strict';
require('../src/env').load(); // MONGODB_URI from .env: seed the same database the server uses
const store = require('../src/store');
const { ingest } = require('../server');
const A = require('../public/lib/acoustic.js');
const { synth } = require('./synth');
const { HQ } = require('../public/lib/hospitals.js');

let seed = 42;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = a => a[Math.floor(rnd() * a.length)];

const first = ['Ramesh', 'Suresh', 'Mohan', 'Bhagwan', 'Kailash', 'Ramprasad', 'Gopal', 'Shankar', 'Hanuman', 'Babulal', 'Mangilal', 'Prakash', 'Dinesh', 'Kamla', 'Santosh', 'Laxman', 'Bhanwar', 'Govind', 'Radheshyam', 'Sita', 'Bhuraram', 'Madanlal', 'Jagdish', 'Rameshwar'];
const last = ['Meena', 'Gurjar', 'Bairwa', 'Saini', 'Prajapat', 'Jatav', 'Bheel', 'Kumhar', 'Mali', 'Regar', 'Mahawar', 'Sharma'];
const places = {
  Karauli: { blocks: ['Hindaun', 'Todabhim', 'Sapotra'], villages: ['Masalpur', 'Kurgaon', 'Mandrayal', 'Kailadevi'] },
  Jodhpur: { blocks: ['Mandore', 'Balesar', 'Osian'], villages: ['Soorsagar', 'Keru', 'Lordi', 'Fidusar'] },
  Dausa: { blocks: ['Sikrai', 'Bandikui', 'Lalsot'], villages: ['Sikandra', 'Baswa', 'Geejgarh'] },
  Bhilwara: { blocks: ['Bijolia', 'Mandalgarh', 'Jahazpur'], villages: ['Bijolia', 'Ladpura', 'Kotri'] },
  Bharatpur: { blocks: ['Bayana', 'Rupbas'], villages: ['Bansi Paharpur', 'Rudawal'] },
  Dholpur: { blocks: ['Bari', 'Baseri'], villages: ['Sarmathura', 'Kanchanpur'] }
};
const districtWeights = ['Karauli', 'Karauli', 'Karauli', 'Jodhpur', 'Jodhpur', 'Dausa', 'Dausa', 'Bhilwara', 'Bhilwara', 'Bharatpur', 'Dholpur'];
const mines = ['Shree Ganesh Stone Quarry', 'Ambe Sandstone Mines', 'Laxmi Stone Works', 'Balaji Kota Stone', 'Rajputana Quarry Co.', 'Small quarry lease (self-employed)'];
const materialsBy = { Karauli: 'sandstone', Jodhpur: 'sandstone', Dausa: 'sandstone', Bhilwara: 'sandstone', Bharatpur: 'sandstone', Dholpur: 'sandstone' };

function wavB64(opts) {
  const s = synth(opts);
  const analysis = A.analyze(s.samples, s.sampleRate);
  const down = A.preprocess(s.samples, s.sampleRate);
  return { analysis, wavBase64: Buffer.from(A.encodeWav(down, A.TARGET_SR)).toString('base64') };
}

async function main() {
  const count = Number(process.argv[2]) || 60;
  await store.init(); store.reset();
  const now = Date.now();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const district = pick(districtWeights), pl = places[district];
    const years = Math.round(1 + rnd() * 24);
    const sick = rnd() < Math.min(0.75, years / 30); // more years, more likely abnormal sounds
    const worker = {
      workerId: 'DEMO-' + String(1001 + i),
      name: pick(first) + ' ' + pick(last),
      age: 20 + years + Math.round(rnd() * 12),
      sex: rnd() < 0.88 ? 'M' : 'F',
      phone: '9' + String(Math.floor(rnd() * 1e9)).padStart(9, '0'),
      village: pick(pl.villages), block: pick(pl.blocks), district,
      employer: pick(mines),
      material: rnd() < 0.85 ? materialsBy[district] : pick(['quartzite', 'granite', 'slate']),
      occupation: pick(['driller', 'cutter', 'cutter', 'crusher', 'loader', 'supervisor']),
      exposureYears: years, smoker: rnd() < 0.35
    };
    const visits = 1 + Math.floor(rnd() * 3);
    for (let v = 0; v < visits; v++) {
      const daysAgo = Math.round((visits - v) * (40 + rnd() * 50) - rnd() * 30);
      const severity = sick ? Math.min(1, 0.3 + 0.25 * v + rnd() * 0.4) : rnd() * 0.25;
      const opts = { seconds: 12, seed: i * 10 + v + 1, crackleRate: severity > 0.45 ? Math.round(severity * 6) : 0, harsh: severity * 0.6, hum: rnd() < 0.15 ? 0.35 : 0.02 + rnd() * 0.03 };
      const s1 = wavB64(opts), s2 = wavB64(Object.assign({}, opts, { seed: opts.seed + 500, crackleRate: Math.max(0, opts.crackleRate - 1) }));
      const symptoms = [];
      if (severity > 0.5 && rnd() < 0.7) symptoms.push('breathless');
      if (rnd() < 0.3 + severity * 0.4) symptoms.push('cough3w');
      if (severity > 0.6 && rnd() < 0.4) symptoms.push('weightloss');
      if (rnd() < 0.12) symptoms.push('pastTB');
      const takenAt = new Date(now - Math.max(1, daysAgo) * 864e5).toISOString();
      ingest({
        clientId: 'demo-' + i + '-' + v, takenAt, worker, symptoms,
        screener: pick(['ASHA Sunita Devi', 'ANM Rekha Meena', 'CHO Vikram Singh']),
        camp: pl.blocks[0] + ' mining camp',
        consent: { given: true, by: 'verbal, witnessed', at: takenAt },
        // camp location (demo): somewhere within ~25 km of the district headquarters
        location: { lat: HQ[district][0] + (rnd() - 0.5) * 0.45, lng: HQ[district][1] + (rnd() - 0.5) * 0.45, accuracy: 30 },
        sites: [Object.assign({ site: 'Back, lower left' }, s1), Object.assign({ site: 'Back, lower right' }, s2)]
      }, 'demo-seed');
      n++;
    }
  }
  // Move some referrals along the board pathway
  store.data.referrals.forEach((r, i) => {
    const steps = [['scheduled'], ['scheduled', 'examined'], ['scheduled', 'examined', 'confirmed'], ['scheduled', 'examined', 'ruled_out'], []][i % 5];
    steps.forEach((st, k) => {
      r.status = st;
      if (st === 'scheduled') r.appointmentDate = new Date(Date.parse(r.createdAt) + (10 + k * 7) * 864e5).toISOString().slice(0, 10);
      r.history.push({ at: new Date(Date.parse(r.createdAt) + (k + 1) * 5 * 864e5).toISOString(), status: st, note: 'Demo update' });
    });
  });
  store.save();
  await store.close();
  console.log(`Seeded ${count} demo workers, ${n} screenings, ${store.data.referrals.length} referrals into ${store.mode === 'mongodb' ? 'MongoDB (' + (process.env.MONGODB_DB || 'silicosis') + ')' : store.DATA_DIR}`);
}
main().catch(e => { console.error('Seeding failed: ' + e.message); process.exit(1); });
