/*
 * Data store: all records live in memory (store.data) and are written out by store.save().
 *
 * Two places to write them:
 *   - MONGODB_URI not set: a JSON file, data/db.json (the laptop demo, no setup).
 *   - MONGODB_URI set (MongoDB Atlas): one collection per list (workers, screenings, referrals, portalOutbox,
 *     ambulances, hospitals) plus "recordings" for the chest-sound WAV files. Needed online: a cloud host such
 *     as Render wipes its disk on every restart, so data and recordings must not live there.
 *
 * The rest of the app does not change: it reads store.data and calls store.save() as before. With MongoDB,
 * save() writes only the records that changed, a moment later, in one batch.
 * On the first start with an empty database, an existing data/db.json is copied into it.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Hospitals = require('../public/lib/hospitals.js');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const REC_DIR = path.join(DATA_DIR, 'recordings');
const LISTS = ['workers', 'screenings', 'referrals', 'portalOutbox', 'ambulances', 'hospitals'];
const KEY = { workers: 'workerId' }; // every other list is keyed by "id"

function empty() { return { workers: [], screenings: [], referrals: [], portalOutbox: [], ambulances: [] }; }
function recName(clientId, index) { return String(clientId).replace(/[^\w-]/g, '').slice(0, 64) + '-' + index + '.wav'; }
function keyOf(list, item, i) {
  const k = item && item[KEY[list] || 'id'];
  return k !== undefined && k !== null && k !== '' ? String(k) : '#' + i; // no id: kept by position
}
function clean(doc) { const o = Object.assign({}, doc); delete o._id; delete o._o; return o; }

const store = {
  data: empty(),
  mode: 'file',
  mdb: null, client: null,
  _snap: {}, _meta: {}, _timer: null, _busy: null, _again: false, lastError: null,

  // ---------------------------------------------------------------- JSON file (no MONGODB_URI)
  load() {
    fs.mkdirSync(REC_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) this.data = Object.assign(empty(), JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
    if (!Array.isArray(this.data.hospitals) || !this.data.hospitals.length) this.data.hospitals = Hospitals.defaults();
    return this.data;
  },

  /**
   * Opens the store: MongoDB when MONGODB_URI is set (or a client is passed, for tests), else the JSON file.
   * Must finish before the server takes requests.
   */
  async init(opts) {
    opts = opts || {};
    const uri = opts.uri !== undefined ? opts.uri : process.env.MONGODB_URI;
    if (!uri && !opts.client) { this.mode = 'file'; this.load(); return this.data; }
    if (opts.client) this.client = opts.client;
    else {
      const { MongoClient } = require('mongodb');
      this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000, appName: 'plinkmind-silicosis' });
    }
    await this.client.connect();
    this.mdb = this.client.db(opts.dbName || process.env.MONGODB_DB || 'silicosis');
    this.mode = 'mongodb';
    const data = empty(); let total = 0;
    for (const list of LISTS) {
      const docs = await this.mdb.collection(list).find({}).toArray();
      docs.sort((a, b) => (a._o || 0) - (b._o || 0));
      data[list] = docs.map(clean);
      total += docs.length;
      this._snap[list] = new Map(docs.map(d => [String(d._id), JSON.stringify(Object.assign(clean(d), { _id: String(d._id), _o: d._o }))]));
    }
    for (const m of await this.mdb.collection('meta').find({}).toArray()) { data[m._id] = m.value; this._meta[m._id] = JSON.stringify(m.value); }
    this.data = data;
    // first start on an empty database: bring over the laptop's data/db.json (if any)
    if (!total && fs.existsSync(DB_FILE) && opts.importFile !== false) {
      try { this.data = Object.assign(empty(), JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); this.imported = true; } catch (e) { /* unreadable: start empty */ }
    }
    if (!Array.isArray(this.data.hospitals) || !this.data.hospitals.length) this.data.hospitals = Hospitals.defaults();
    try { await this.mdb.collection('recordings').createIndex({ createdAt: 1 }); } catch (e) { /* index is optional */ }
    this.save();
    await this.flush();
    return this.data;
  },

  /** Writes the data out: at once to the file, or (MongoDB) the changed records in a batch a moment later. */
  save() {
    if (this.mode !== 'mongodb') {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, DB_FILE); // atomic replace
      return;
    }
    if (!this._timer) this._timer = setTimeout(() => { this._timer = null; this.flush().catch(() => {}); }, 150);
  },

  /** MongoDB: writes every change made so far; resolves when it is stored. (File mode: nothing to wait for.) */
  async flush() {
    if (this.mode !== 'mongodb') return;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this._busy) { this._again = true; await this._busy; if (!this._again) return; }
    this._again = false;
    this._busy = this._write().finally(() => { this._busy = null; });
    await this._busy;
    if (this._again) await this.flush();
  },

  async _write() {
    try {
      for (const list of LISTS) {
        const arr = Array.isArray(this.data[list]) ? this.data[list] : [];
        const before = this._snap[list] || new Map(), after = new Map(), ops = [];
        arr.forEach((item, i) => {
          const k = keyOf(list, item, i);
          if (after.has(k)) return; // same id twice: the first one wins
          const doc = Object.assign({}, item, { _id: k, _o: i });
          const j = JSON.stringify(doc);
          after.set(k, j);
          if (before.get(k) !== j) ops.push({ replaceOne: { filter: { _id: k }, replacement: doc, upsert: true } });
        });
        for (const k of before.keys()) if (!after.has(k)) ops.push({ deleteOne: { filter: { _id: k } } });
        if (ops.length) await this.mdb.collection(list).bulkWrite(ops, { ordered: false });
        this._snap[list] = after;
      }
      // anything else kept at the top level of store.data (not a list above)
      for (const k of Object.keys(this.data)) {
        if (LISTS.includes(k)) continue;
        const j = JSON.stringify(this.data[k]);
        if (this._meta[k] !== j) { await this.mdb.collection('meta').replaceOne({ _id: k }, { _id: k, value: this.data[k] }, { upsert: true }); this._meta[k] = j; }
      }
      this.lastError = null;
    } catch (e) {
      this.lastError = e.message;
      console.error('  Database write failed (will retry with the next change): ' + e.message);
      setTimeout(() => this.save(), 5000);
      throw e;
    }
  },

  // ---------------------------------------------------------------- chest-sound recordings
  saveRecording(clientId, index, buf) {
    const name = recName(clientId, index);
    if (this.mode === 'mongodb') {
      this.mdb.collection('recordings').replaceOne({ _id: name }, { _id: name, data: buf, size: buf.length, createdAt: new Date().toISOString() }, { upsert: true })
        .catch(e => console.error('  Recording ' + name + ' not stored: ' + e.message));
    }
    // also on disk: in file mode it is the store; with MongoDB it is a fast local copy
    try { fs.mkdirSync(REC_DIR, { recursive: true }); fs.writeFileSync(path.join(REC_DIR, name), buf); } catch (e) { if (this.mode !== 'mongodb') throw e; }
    return name;
  },
  readRecording(name) {
    const file = path.join(REC_DIR, path.basename(name));
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  },
  /** Like readRecording, but also finds a recording that is only in MongoDB (after the server's disk was wiped). */
  async readRecordingAsync(name) {
    const local = this.readRecording(name);
    if (local || this.mode !== 'mongodb') return local;
    const d = await this.mdb.collection('recordings').findOne({ _id: path.basename(name) });
    if (!d || !d.data) return null;
    // the driver gives a BSON Binary (its bytes in .buffer); keep only this recording's bytes, not the whole memory block
    const b = d.data && d.data._bsontype === 'Binary' ? d.data.buffer : d.data;
    const buf = Buffer.isBuffer(b) ? b : b instanceof Uint8Array ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : Buffer.from(b);
    try { fs.mkdirSync(REC_DIR, { recursive: true }); fs.writeFileSync(path.join(REC_DIR, path.basename(name)), buf); } catch (e) { /* cache only */ }
    return buf;
  },

  reset() {
    this.data = Object.assign(empty(), { hospitals: Hospitals.defaults() });
  },
  async close() {
    await this.flush();
    if (this.client) { try { await this.client.close(); } catch (e) { /* already closed */ } }
  },
  DATA_DIR, REC_DIR
};
module.exports = store;
