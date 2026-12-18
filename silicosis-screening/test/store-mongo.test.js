'use strict';
// The store with MongoDB: records go to the database, come back after a restart in the same order, only
// changed records are written, recordings survive a wiped server disk, and an old data/db.json is brought in.
// A small stand-in client is used (the calls the store makes: find, bulkWrite, replaceOne, findOne).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

function fakeMongo() {
  const dbs = {}, calls = { bulk: [] };
  const coll = (db, name) => {
    const m = (dbs[db] = dbs[db] || {})[name] = dbs[db][name] || new Map();
    return {
      find: () => ({ toArray: async () => [...m.values()].map(d => structuredClone(d)) }),
      findOne: async f => (m.has(f._id) ? structuredClone(m.get(f._id)) : null),
      replaceOne: async (f, doc) => { const d = structuredClone(doc); delete d._id; m.set(f._id, Object.assign({ _id: f._id }, d)); },
      bulkWrite: async ops => {
        calls.bulk.push({ name, n: ops.length });
        for (const op of ops) {
          if (op.replaceOne) { const d = structuredClone(op.replaceOne.replacement); delete d._id; m.set(op.replaceOne.filter._id, Object.assign({ _id: op.replaceOne.filter._id }, d)); }
          if (op.deleteOne) m.delete(op.deleteOne.filter._id);
        }
      },
      createIndex: async () => 'ok'
    };
  };
  return { dbs, calls, connect: async () => {}, close: async () => {}, db: n => ({ collection: c => coll(n, c) }) };
}
function freshStore(dataDir) {
  process.env.DATA_DIR = dataDir;
  delete require.cache[require.resolve('../src/store.js')];
  const s = require('../src/store.js');
  delete process.env.DATA_DIR;
  return s;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-store-'));

test('mongodb store: data is written, and comes back the same (and in order) after a restart', async () => {
  const mongo = fakeMongo(), dir = tmp();
  let store = freshStore(dir);
  await store.init({ client: mongo, dbName: 't' });
  assert.strictEqual(store.mode, 'mongodb');
  assert.ok(store.data.hospitals.length > 0, 'default hospitals are filled in');
  store.data.workers.push({ workerId: 'W-2', name: 'Sita' }, { workerId: 'W-1', name: 'रमेश कुमार', age: 42 });
  store.data.screenings.push({ id: 's1', workerId: 'W-1', risk: { tier: 3 } });
  store.data.referrals.push({ id: 'r1', workerId: 'W-1', status: 'open' });
  store.save(); await store.flush();
  assert.strictEqual(mongo.dbs.t.workers.size, 2);
  assert.strictEqual(mongo.dbs.t.workers.get('W-1').name, 'रमेश कुमार');

  const before = JSON.parse(JSON.stringify(store.data));
  store = freshStore(dir); // the server restarts (its disk may be gone)
  await store.init({ client: mongo, dbName: 't', importFile: false });
  assert.deepStrictEqual(store.data.workers, before.workers, 'same workers, same order');
  assert.deepStrictEqual(store.data.screenings, before.screenings);
  assert.deepStrictEqual(store.data.referrals, before.referrals);
});

test('mongodb store: only changed records are written; removed ones are deleted', async () => {
  const mongo = fakeMongo(), store = freshStore(tmp());
  await store.init({ client: mongo, dbName: 't', importFile: false });
  for (let i = 0; i < 50; i++) store.data.screenings.push({ id: 's' + i, workerId: 'W' + i, risk: { tier: 1 } });
  store.save(); await store.flush();
  mongo.calls.bulk.length = 0;
  store.data.screenings[10].risk.tier = 3;          // one change
  store.data.screenings.splice(49, 1);               // one removal (the last one)
  store.save(); store.save(); await store.flush();   // two saves, one write
  const sc = mongo.calls.bulk.filter(c => c.name === 'screenings');
  assert.strictEqual(sc.length, 1);
  assert.strictEqual(sc[0].n, 2, 'one changed + one deleted, not all 50');
  assert.strictEqual(mongo.dbs.t.screenings.get('s10').risk.tier, 3);
  assert.strictEqual(mongo.dbs.t.screenings.has('s49'), false);
});

test('mongodb store: a recording is found in the database after the server disk was wiped', async () => {
  const mongo = fakeMongo(), dir = tmp(), store = freshStore(dir);
  await store.init({ client: mongo, dbName: 't', importFile: false });
  const wav = Buffer.from('RIFF....WAVEfmt fake audio');
  const name = store.saveRecording('client-1', 0, wav);
  await new Promise(r => setTimeout(r, 20));
  fs.rmSync(path.join(dir, 'recordings'), { recursive: true, force: true }); // disk wiped
  assert.strictEqual(store.readRecording(name), null);
  const back = await store.readRecordingAsync(name);
  assert.ok(back && Buffer.from(back).equals(wav));
});

test('mongodb store: on an empty database, an existing data/db.json is copied in', async () => {
  const mongo = fakeMongo(), dir = tmp();
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ workers: [{ workerId: 'OLD-1', name: 'From laptop' }], screenings: [], referrals: [], portalOutbox: [], ambulances: [] }));
  const store = freshStore(dir);
  await store.init({ client: mongo, dbName: 't' });
  assert.strictEqual(store.imported, true);
  assert.strictEqual(mongo.dbs.t.workers.get('OLD-1').name, 'From laptop');
});

test('file store: without MONGODB_URI the data stays in data/db.json as before', async () => {
  const dir = tmp(), store = freshStore(dir);
  await store.init({ uri: '' });
  assert.strictEqual(store.mode, 'file');
  store.data.workers.push({ workerId: 'F-1' }); store.save();
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')).workers[0].workerId, 'F-1');
});
