/*
 * Plinkmind Silicosis Screening — central server.
 * Zero dependencies: needs only Node.js 18+. Run:  node server.js
 *
 *   /field/       mobile field app (installable, works offline)
 *   /dashboard/   registry & risk dashboard (login required)
 *   /api/...      REST API (see README.md)
 */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

// Settings from .env (local use), read before anything else uses them: see src/env.js
if (require.main === module) require('./src/env').load();
const crypto = require('crypto');
const Risk = require('./public/lib/risk.js');
const Hospitals = require('./public/lib/hospitals.js');
const Report = require('./public/lib/report.js');
const store = require('./src/store');
const portal = require('./src/portal');
const VoiceAsr = require('./src/voice-asr');
const Sarvam = require('./src/sarvam');
const SarvamKey = require('./src/sarvam-key');
const Letter = require('./src/letter');
const Ambulance = require('./src/ambulance');

const PORT = Number(process.env.PORT) || 8080;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'plinkmind-admin';
const FIELD_KEY = process.env.FIELD_KEY || 'plinkmind-field';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 25 * 1024 * 1024;

const sessions = new Map(); // token -> expiry
const SESSION_MS = 12 * 3600 * 1000;

// ---------- helpers ----------
function send(res, status, body, headers) {
  const isBuf = Buffer.isBuffer(body);
  const data = isBuf || typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, Object.assign({
    'Content-Type': isBuf ? 'application/octet-stream' : typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, headers || {}));
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0, tooBig = false; const chunks = [];
    // Over the limit: stop keeping the data but read it to the end, so the client gets a clear
    // 413 answer instead of a dropped connection (which a phone would show as "no connection").
    // Far over the limit, give up and close the connection.
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY * 4) { req.destroy(); return; }
      if (size > MAX_BODY) { tooBig = true; chunks.length = 0; } else chunks.push(c);
    });
    req.on('end', () => {
      if (tooBig) return reject(Object.assign(new Error('Upload too large (over ' + Math.round(MAX_BODY / 1048576) + ' MB). Send fewer screenings at a time.'), { status: 413 }));
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function isAdmin(req) {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!tok || !sessions.has(tok)) return false;
  if (sessions.get(tok) < Date.now()) { sessions.delete(tok); return false; }
  return true;
}
function isField(req) {
  const k = req.headers['x-field-key'] || '';
  return k.length === FIELD_KEY.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(FIELD_KEY));
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
const str = (v, max) => (v === undefined || v === null ? '' : String(v)).trim().slice(0, max || 120);
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- domain ----------
function cleanWorker(w) {
  return {
    workerId: str(w.workerId, 40).toUpperCase(),
    name: str(w.name, 80),
    age: Math.max(0, Math.min(100, Number(w.age) || 0)),
    sex: ['M', 'F', 'O'].includes(w.sex) ? w.sex : 'O',
    phone: str(w.phone, 15).replace(/[^\d+]/g, ''),
    village: str(w.village, 80),
    block: str(w.block, 80),
    district: Risk.DISTRICTS.includes(w.district) ? w.district : '',
    employer: str(w.employer, 120),
    material: Risk.MATERIALS[w.material] ? w.material : 'other',
    occupation: Risk.OCCUPATIONS[w.occupation] ? w.occupation : 'loader',
    exposureYears: Math.max(0, Math.min(60, Number(w.exposureYears) || 0)),
    smoker: !!w.smoker
  };
}

/** Camp location from the phone (optional). Kept only if it is plausibly in or near Rajasthan. */
function cleanLocation(l) {
  if (!l || typeof l !== 'object') return null;
  const lat = Number(l.lat), lng = Number(l.lng);
  if (!isFinite(lat) || !isFinite(lng) || lat < 20 || lat > 32 || lng < 67 || lng > 80) return null;
  return { lat: +lat.toFixed(5), lng: +lng.toFixed(5), accuracy: Math.round(Number(l.accuracy) || 0) };
}

/** Snapshot of the hospital chosen for a consultation referral (copied, so later edits do not rewrite old referrals). */
function hospitalFor(district, location) {
  const h = Hospitals.nearest(store.data.hospitals, district, location);
  if (!h) return null;
  return { id: h.id, name: h.name, type: h.type, department: h.department, address: h.address, phone: h.phone,
    district: h.district, distanceKm: h.distanceKm === undefined ? null : h.distanceKm, how: h.how };
}

/** Ingest one screening from a field device. Idempotent on clientId. */
function ingest(item, deviceId) {
  const db = store.data;
  if (!item || !item.clientId || !item.worker) throw new Error('clientId and worker are required');
  if (db.screenings.some(s => s.clientId === item.clientId)) return { duplicate: true };
  const w = cleanWorker(item.worker);
  if (!w.workerId || !w.name) throw new Error('workerId and name are required');
  if (!item.consent || !item.consent.given) throw new Error('Consent is required');

  const now = new Date().toISOString();
  let worker = db.workers.find(x => x.workerId === w.workerId);
  if (!worker) { worker = Object.assign({ createdAt: now }, w); db.workers.push(worker); }
  else Object.assign(worker, w);
  worker.updatedAt = now;

  const prev = db.screenings.filter(s => s.workerId === w.workerId).sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
  const symptoms = (item.symptoms || []).filter(s => Risk.SYMPTOMS[s]);

  // Recordings: save the WAV and re-run the acoustic analysis on the server, so the score
  // never depends on numbers a device reported. Without audio, the device result is kept but flagged.
  const A = require('./public/lib/acoustic.js');
  const sites = (item.sites || []).slice(0, 6).map((s, i) => {
    const site = { site: str(s.site, 40) || 'site-' + (i + 1), analysis: null, audio: null, analysedBy: 'device' };
    if (s.wavBase64) {
      const buf = Buffer.from(String(s.wavBase64), 'base64');
      if (buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF') {
        site.audio = store.saveRecording(item.clientId, i, buf);
        try {
          const wav = A.decodeWav(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
          site.analysis = A.analyze(wav.samples, wav.sampleRate); site.analysedBy = 'server';
        } catch (e) { site.analysis = null; }
      }
    }
    if (!site.analysis && s.analysis && typeof s.analysis === 'object') site.analysis = s.analysis;
    return site;
  });
  const anomaly = A.combine(sites.map(s => s.analysis));

  const risk = Risk.score({
    exposureYears: w.exposureYears, material: w.material, occupation: w.occupation,
    symptoms, smoker: w.smoker, anomaly, previousScore: prev ? prev.risk.score : null
  });

  const screening = {
    id: 'SCR-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
    clientId: str(item.clientId, 64),
    workerId: w.workerId,
    takenAt: item.takenAt && !isNaN(Date.parse(item.takenAt)) ? new Date(item.takenAt).toISOString() : now,
    receivedAt: now,
    deviceId: str(deviceId, 64),
    screener: str(item.screener, 80),
    camp: str(item.camp, 120),
    district: w.district,
    symptoms, sites, anomaly,
    consent: { given: true, by: str(item.consent.by, 80), at: str(item.consent.at, 40) || now },
    location: cleanLocation(item.location),
    lang: Sarvam.LANG[item.lang] ? item.lang : '',
    risk
  };
  if (screening.lang) worker.lang = screening.lang;
  db.screenings.push(screening);

  worker.latestScore = risk.score;
  worker.latestTier = risk.tier;
  worker.lastScreenedAt = screening.takenAt;
  worker.screeningCount = db.screenings.filter(s => s.workerId === w.workerId).length;

  let referral = null;
  if (risk.tier === 3) {
    const open = db.referrals.find(r => r.workerId === w.workerId && !['confirmed', 'ruled_out'].includes(r.status));
    if (!open) {
      referral = {
        id: 'REF-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
        workerId: w.workerId, screeningId: screening.id,
        board: Risk.boardFor(w.district), district: w.district,
        hospital: hospitalFor(w.district, screening.location),
        priority: risk.score >= 80 ? 'urgent' : 'high',
        status: 'queued', createdAt: screening.takenAt, history: [{ at: screening.takenAt, status: 'queued', note: 'Auto-created from tier-3 screening ' + screening.id }]
      };
      db.referrals.push(referral);
      const amb = Ambulance.list().find(a => Ambulance.ACTIVE.includes(a.status) && (a.clientId === screening.clientId || a.worker.workerId === w.workerId));
      if (amb) { referral.priority = 'urgent'; referral.history.push({ at: now, status: 'queued', note: 'Ambulance requested ' + amb.id }); amb.referralId = referral.id; }
    } else {
      open.history.push({ at: now, status: open.status, note: 'New tier-3 screening ' + screening.id });
    }
  }
  portal.enqueue(worker, screening, referral);
  return { screening, referral };
}

function stats() {
  const db = store.data, since = Date.now() - 30 * 864e5;
  const byTier = { 1: 0, 2: 0, 3: 0 }, byDistrict = {};
  db.workers.forEach(w => {
    if (w.latestTier) byTier[w.latestTier]++;
    const d = w.district || 'Unassigned';
    byDistrict[d] = byDistrict[d] || { district: d, workers: 0, t1: 0, t2: 0, t3: 0, openReferrals: 0 };
    byDistrict[d].workers++; if (w.latestTier) byDistrict[d]['t' + w.latestTier]++;
  });
  db.referrals.forEach(r => {
    if (!['confirmed', 'ruled_out'].includes(r.status)) { const d = r.district || 'Unassigned'; if (byDistrict[d]) byDistrict[d].openReferrals++; }
  });
  const refByStatus = {};
  db.referrals.forEach(r => { refByStatus[r.status] = (refByStatus[r.status] || 0) + 1; });
  const weekly = {};
  db.screenings.forEach(s => {
    const d = new Date(s.takenAt); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const k = d.toISOString().slice(0, 10); weekly[k] = (weekly[k] || 0) + 1;
  });
  return {
    workers: db.workers.length,
    screenings: db.screenings.length,
    screenings30d: db.screenings.filter(s => Date.parse(s.takenAt) >= since).length,
    byTier, refByStatus,
    openReferrals: db.referrals.filter(r => !['confirmed', 'ruled_out'].includes(r.status)).length,
    confirmed: db.referrals.filter(r => r.status === 'confirmed').length,
    byDistrict: Object.values(byDistrict).sort((a, b) => b.t3 - a.t3 || b.workers - a.workers),
    weekly: Object.keys(weekly).sort().slice(-12).map(k => ({ week: k, count: weekly[k] })),
    portal: portal.summary()
  };
}

function csv(rows) {
  const q = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return rows.map(r => r.map(q).join(',')).join('\n');
}

function passportHtml(worker) {
  const db = store.data;
  const scr = db.screenings.filter(s => s.workerId === worker.workerId).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  const refs = db.referrals.filter(r => r.workerId === worker.workerId);
  const latest = scr[0];
  const tierColor = { 1: '#2f7d4f', 2: '#b7791f', 3: '#b42318' };
  const verify = crypto.createHash('sha256').update(worker.workerId + '|' + scr.map(s => s.id + s.risk.score).join('|')).digest('hex').slice(0, 12).toUpperCase();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Health Passport — ${esc(worker.name)}</title><style>
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#1b2430;max-width:760px;margin:24px auto;padding:0 20px}
header{border-bottom:3px solid #1d3b5c;padding-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end}
h1{font-size:22px;margin:0;color:#1d3b5c}.sub{color:#5b6675;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px;margin:12px 0}td,th{text-align:left;padding:7px 8px;border-bottom:1px solid #e3e7ec}
th{color:#5b6675;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
.tier{display:inline-block;padding:3px 10px;border-radius:999px;color:#fff;font-weight:600;font-size:13px}
.box{border:1px solid #d6dce3;border-radius:8px;padding:14px 16px;margin:14px 0}
.note{font-size:12px;color:#5b6675;margin-top:20px;border-top:1px solid #e3e7ec;padding-top:10px}
@media print{button{display:none}}
</style></head><body>
<header><div><div class="sub">Digital Health Passport · Silicosis Screening Programme</div><h1>${esc(worker.name)}</h1>
<div class="sub">Worker ID ${esc(worker.workerId)} · ${esc(worker.age)} yrs · ${esc(worker.village)}, ${esc(worker.block)} ${esc(worker.district)}</div></div>
<button onclick="print()">Print</button></header>
<div class="box"><table>
<tr><th>Occupation</th><td>${esc((Risk.OCCUPATIONS[worker.occupation] || {}).label)}</td><th>Material</th><td>${esc((Risk.MATERIALS[worker.material] || {}).label)}</td></tr>
<tr><th>Exposure</th><td>${esc(worker.exposureYears)} years</td><th>Employer / Mine</th><td>${esc(worker.employer)}</td></tr>
<tr><th>Current risk</th><td colspan="3">${latest ? `<span class="tier" style="background:${tierColor[latest.risk.tier]}">Tier ${latest.risk.tier} · ${esc(latest.risk.label)} · ${latest.risk.score}</span> &nbsp;${esc(latest.risk.action)}` : 'Not screened'}</td></tr>
</table></div>
<h3>Screening history</h3><table><tr><th>Date</th><th>Camp</th><th>Score</th><th>Tier</th><th>Acoustic</th><th>Ref</th></tr>
${scr.map(s => `<tr><td>${esc(s.takenAt.slice(0, 10))}</td><td>${esc(s.camp)}</td><td>${s.risk.score}</td><td>${s.risk.tier}</td><td>${s.anomaly === null ? '—' : s.anomaly.toFixed(2)}</td><td>${esc(s.id)}</td></tr>`).join('')}</table>
<h3>Referrals</h3>${refs.length ? `<table><tr><th>Ref</th><th>Board</th><th>Status</th><th>Created</th></tr>
${refs.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.board)}</td><td>${esc(r.status.replace('_', ' '))}${r.appointmentDate ? ' · ' + esc(r.appointmentDate) : ''}</td><td>${esc(r.createdAt.slice(0, 10))}</td></tr>`).join('')}</table>` : '<p class="sub">None</p>'}
<div class="note">Verification code ${verify} · Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC<br>
This is a screening record, not a diagnosis. Silicosis can only be confirmed by a chest X-ray and the District Pneumoconiosis Board.
Acoustic scores come from an unvalidated pilot model (${esc(latest ? (latest.sites[0] && latest.sites[0].analysis ? latest.sites[0].analysis.modelVersion : '') : '')}).</div>
</body></html>`;
}

function referralReportHtml(referralId) {
  const db = store.data;
  const r = db.referrals.find(x => x.id === referralId);
  if (!r) return null;
  const w = db.workers.find(x => x.workerId === r.workerId);
  if (!w) return null;
  const scr = db.screenings.filter(s => s.workerId === w.workerId).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  const verify = crypto.createHash('sha256').update(r.id + '|' + w.workerId + '|' + scr.map(s => s.id).join('|')).digest('hex').slice(0, 12).toUpperCase();
  return Report.referralReport({ referral: r, worker: w, screenings: scr, risk: Risk, logo: '/brand/plinkmind-logo.png', verify,
    generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') });
}

// ---------- routing ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  let mt0;
  const db = store.data;

  if (p === '/api/health') return send(res, 200, { ok: true, db: store.mode, dbError: store.lastError || undefined, sarvam: Sarvam.enabled(), sarvamKey: SarvamKey.state.status, time: new Date().toISOString() });
  if (p === '/api/meta' && m === 'GET') {
    return send(res, 200, { districts: Risk.DISTRICTS, materials: Risk.MATERIALS, occupations: Risk.OCCUPATIONS, symptoms: Risk.SYMPTOMS, config: Risk.CONFIG });
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await readBody(req);
    if (!safeEqual(b.password || '', ADMIN_PASSWORD)) return send(res, 401, { error: 'Wrong password' });
    const tok = crypto.randomBytes(24).toString('hex'); sessions.set(tok, Date.now() + SESSION_MS);
    return send(res, 200, { token: tok });
  }

  // ----- field device endpoints -----
  if (p === '/api/sync' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    const b = await readBody(req);
    // Every phone works for one district, and gets back only that district's workers.
    // Without a valid district nothing is accepted, so the field key can never pull the whole state's registry.
    const district = Risk.DISTRICTS.includes(b.district) ? b.district : null;
    if (!district) return send(res, 400, { error: 'District missing or unknown. Set the district in Settings on the phone.', code: 'district' });
    const accepted = [], rejected = [], referrals = [];
    for (const item of (b.screenings || []).slice(0, 200)) {
      try {
        const r = ingest(item, b.deviceId);
        accepted.push(item.clientId);
        if (r.referral) referrals.push({ clientId: item.clientId, id: r.referral.id, board: r.referral.board, hospital: r.referral.hospital && r.referral.hospital.name });
      } catch (e) { rejected.push({ clientId: item && item.clientId, error: e.message }); }
    }
    if (accepted.length) store.save();
    // Batched uploads ask for the worker list only with their last batch.
    if (b.withRegistry === false) return send(res, 200, { accepted, rejected, referrals, serverTime: new Date().toISOString() });
    const registry = db.workers.filter(w => w.district === district)
      .map(w => ({ workerId: w.workerId, name: w.name, age: w.age, sex: w.sex, phone: w.phone, village: w.village, block: w.block, district: w.district, employer: w.employer, material: w.material, occupation: w.occupation, exposureYears: w.exposureYears, smoker: w.smoker, latestScore: w.latestScore, latestTier: w.latestTier, lastScreenedAt: w.lastScreenedAt }));
    const hospitals = db.hospitals.filter(h => h.active !== false).map(h => ({ id: h.id, name: h.name, type: h.type, department: h.department, district: h.district, address: h.address, phone: h.phone, lat: h.lat, lng: h.lng }));
    return send(res, 200, { accepted, rejected, referrals, registry, hospitals, serverTime: new Date().toISOString() });
  }
  if (p === '/api/field/check' && m === 'GET') {
    return isField(req) ? send(res, 200, { ok: true }) : send(res, 401, { error: 'Invalid field key' });
  }

  // ----- ambulance for a high-risk worker, with live location (src/ambulance.js) -----
  if (p === '/api/ambulance' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    const a = Ambulance.create(await readBody(req), req.headers['x-device-id']);
    return send(res, 200, { id: a.id, token: a.token, status: a.status, statusLabel: Ambulance.STATUS[a.status], hospital: a.hospital, trackPath: '/track/' + a.token });
  }
  if ((mt0 = p.match(/^\/api\/ambulance\/([\w-]+)\/(location|end)$/)) && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    const b = await readBody(req);
    const a = mt0[2] === 'location' ? Ambulance.addLocation(mt0[1], b) : Ambulance.endByPhone(mt0[1], b);
    return send(res, 200, { status: a.status, statusLabel: Ambulance.STATUS[a.status], active: Ambulance.ACTIVE.includes(a.status), hospital: a.hospital, vehicle: a.vehicle || '' });
  }
  if ((mt0 = p.match(/^\/api\/track\/([a-f0-9]{32})$/)) && m === 'GET') {
    const v = Ambulance.publicView(mt0[1]);
    return v ? send(res, 200, v) : send(res, 404, { error: 'This tracking link is not valid' });
  }

  // ----- demo convenience: the field app on this same computer sets itself up from config.bat -----
  // Off unless FIELD_AUTO_SETUP=1. Never answers through a reverse proxy (X-Forwarded-For), so it cannot leak the key online.
  if (p === '/api/field/bootstrap' && m === 'GET') {
    const ip = req.socket.remoteAddress || '';
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip) && !req.headers['x-forwarded-for'];
    if (process.env.FIELD_AUTO_SETUP !== '1' || !local) return send(res, 200, { enabled: false }); // 200, so the browser console stays clean
    const d = (process.env.FIELD_DISTRICT || '').trim();
    return send(res, 200, {
      key: FIELD_KEY, screener: str(process.env.FIELD_SCREENER, 80),
      district: Risk.DISTRICTS.includes(d) ? d : '', camp: str(process.env.FIELD_CAMP, 120)
    });
  }

  // ----- voice: cloud speech recognition (src/voice-asr.js). The phone asks first whether it is on. -----
  if (p === '/api/voice/status' && m === 'GET') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    // a key Sarvam refused (401/403) counts as no key: phones then use the browser's own speech recognition
    const live = SarvamKey.usable();
    return send(res, 200, { cloud: VoiceAsr.enabled() && live, tts: live, translate: live, ttsLangs: Object.keys(Sarvam.TTS_LANG), keyStatus: SarvamKey.state.status, keyDetail: SarvamKey.state.detail });
  }
  // ----- Sarvam text to speech: questions read aloud, result explained, worker letter (phone or dashboard) -----
  if (p === '/api/voice/tts' && m === 'POST') {
    if (!isField(req) && !isAdmin(req)) return send(res, 401, { error: 'Login or field key needed' });
    const b = await readBody(req);
    try {
      const wav = await Sarvam.tts(str(b.text, 1500), str(b.lang, 8));
      return send(res, 200, wav, { 'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=86400' });
    } catch (e) { return send(res, e.status && (e.status < 500 || e.status === 503) ? e.status : 502, { error: e.message }); }
  }
  // ----- Sarvam Translate: screen texts the app has no translation for, in the phone's language -----
  if (p === '/api/i18n' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    const b = await readBody(req), lang = str(b.lang, 8);
    if (!Sarvam.enabled()) return send(res, 503, { error: 'No SARVAM_API_KEY on the server' });
    if (!Sarvam.canTranslate(lang)) return send(res, 415, { error: 'No translation for this language' });
    const items = {};
    Object.keys(b.items || {}).slice(0, 300).forEach(k => { const v = b.items[k]; if (typeof v === 'string' && v.trim()) items[str(k, 80)] = String(v).slice(0, 600); });
    try { return send(res, 200, { lang, strings: await Sarvam.translateMany(items, lang, 6) }); }
    catch (e) { return send(res, e.status && (e.status < 500 || e.status === 503) ? e.status : 502, { error: e.message }); }
  }
  if (p === '/api/voice/asr' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    if (!VoiceAsr.enabled()) return send(res, 503, { error: 'Cloud voice is off (no SARVAM_API_KEY on the server)' });
    const b = await readBody(req);
    const wav = Buffer.from(String(b.wav || ''), 'base64');
    // One answer is a few seconds; 2 MB is about a minute of 16 kHz audio.
    if (wav.length < 1000 || wav.length > 2 * 1024 * 1024 || wav.toString('ascii', 0, 4) !== 'RIFF') return send(res, 400, { error: 'Send one short WAV recording' });
    try {
      return send(res, 200, await VoiceAsr.recognise(wav, str(b.lang, 8), str(b.kind, 20)));
    } catch (e) {
      if (e.status === 401 || e.status === 403) return send(res, 503, { error: e.message, keyRefused: true });
      return send(res, 502, { error: e.name === 'TimeoutError' ? 'speech service timed out' : e.message });
    }
  }

  // ----- voice: understand one spoken answer for one form field, in any language (last fallback) -----
  if (p === '/api/voice/field' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    if (!Sarvam.enabled()) return send(res, 503, { error: 'SARVAM_API_KEY is not set on the server' });
    const b = await readBody(req);
    const WANT = {
      name: 'the person\'s name written in English (Roman) letters, e.g. "Ramesh Kumar"',
      place: 'the place name written in English (Roman) letters',
      org: 'the mine or company name written in English (Roman) letters',
      number: 'a whole number in digits',
      mobile: 'a 10-digit Indian mobile number in digits',
      id: 'the ID in capital letters and digits without spaces',
      sex: 'one of "M", "F", "O"',
      district: 'one of: ' + Risk.DISTRICTS.join(', '),
      material: 'one of: ' + Object.keys(Risk.MATERIALS).join(', '),
      occupation: 'one of: ' + Object.keys(Risk.OCCUPATIONS).join(', ') + ' (cutter = stone cutting/dressing, loader = loading/transport/labour)',
      yesno: 'true or false'
    };
    const type = String(b.type || '');
    if (!WANT[type]) return send(res, 400, { error: 'Unknown field type' });
    const SYS = 'A mine worker in Rajasthan answered one question on a health form. The answer may be in any language ' +
      '(Hindi, Rajasthani, English, Gujarati, Punjabi, Bengali, Marathi or other) and may come from speech recognition. ' +
      'Reply with JSON only: {"value": X}, where X is ' + WANT[type] + '. Use null if the answer does not give it.';
    // Sarvam's chat model (same key as speech) understands the answer in any Indian language.
    let v = null;
    try { const o = await Sarvam.chatJson(SYS, str(b.text, 500)); v = o && o.value !== undefined ? o.value : null; }
    catch (e) { return send(res, 502, { error: e.message }); }
    // keep only values the form can take
    const ok = {
      name: x => typeof x === 'string' && /^[A-Za-z][A-Za-z .'-]{0,59}$/.test(x.trim()),
      place: x => typeof x === 'string' && /^[A-Za-z][A-Za-z .'-]{0,59}$/.test(x.trim()),
      org: x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9 .&'()-]{0,79}$/.test(x.trim()),
      number: x => Number.isInteger(Number(x)) && Number(x) >= 0 && Number(x) <= 120,
      mobile: x => /^[6-9]\d{9}$/.test(String(x)),
      id: x => /^[A-Z0-9]{3,20}$/.test(String(x)),
      sex: x => ['M', 'F', 'O'].includes(x),
      district: x => Risk.DISTRICTS.includes(x),
      material: x => !!Risk.MATERIALS[x],
      occupation: x => !!Risk.OCCUPATIONS[x],
      yesno: x => typeof x === 'boolean'
    }[type];
    return send(res, 200, { value: v !== null && ok(v) ? (typeof v === 'string' ? v.trim() : v) : null });
  }

  // ----- voice: turn a spoken sentence into worker-form fields (Sarvam AI chat) -----
  if (p === '/api/voice/parse' && m === 'POST') {
    if (!isField(req)) return send(res, 401, { error: 'Invalid field key' });
    if (!Sarvam.enabled()) return send(res, 503, { error: 'SARVAM_API_KEY is not set on the server' });
    const b = await readBody(req);
    const PARSE_SYS = 'Extract fields about a mine worker from speech in any Indian language or English. Reply with JSON only: ' +
      '{"name":"","age":0,"exposureYears":0,"material":"sandstone|quartzite|granite|slate|marble|limestone|other",' +
      '"occupation":"driller|cutter|crusher|loader|supervisor","smoker":false,' +
      '"symptoms":["breathless","cough3w","chestpain","weightloss","pastTB"]}. ' +
      'Write the name in English letters and numbers as digits (pachaas = 50). Leave out anything not said.';
    let f = {};
    try { f = await Sarvam.chatJson(PARSE_SYS, str(b.text, 1000)) || {}; }
    catch (e) { return send(res, 502, { error: e.message }); }
    const out = {};
    if (f.name) out.name = str(f.name, 80);
    if (Number(f.age) > 0) out.age = Math.min(100, Number(f.age));
    if (Number(f.exposureYears) > 0) out.exposureYears = Math.min(60, Number(f.exposureYears));
    if (Risk.MATERIALS[f.material]) out.material = f.material;
    if (Risk.OCCUPATIONS[f.occupation]) out.occupation = f.occupation;
    if (typeof f.smoker === 'boolean') out.smoker = f.smoker;
    if (Array.isArray(f.symptoms)) out.symptoms = f.symptoms.filter(x => Risk.SYMPTOMS[x]);
    return send(res, 200, out);
  }

  // ----- dashboard endpoints -----
  if (!isAdmin(req)) return send(res, 401, { error: 'Login required' });

  if (p === '/api/stats' && m === 'GET') return send(res, 200, stats());

  // ----- Sarvam AI key: see whether Sarvam accepts it, and paste a new one without restarting -----
  if (p === '/api/admin/sarvam-key' && m === 'GET') {
    if (url.searchParams.get('check') === '1') await SarvamKey.check(process.env.SARVAM_BASE_URL);
    const st = SarvamKey.state;
    return send(res, 200, { status: st.status, detail: st.detail, at: st.at, key: SarvamKey.masked(), from: process.env.KEY_FROM || '', store: SarvamKey.storePath() });
  }
  if (p === '/api/admin/sarvam-key' && m === 'POST') {
    // only from this computer (or over HTTPS): a key typed in should not cross the Wi-Fi in plain text
    const ip = req.socket.remoteAddress || '', local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip) && !req.headers['x-forwarded-for'];
    const httpsProxy = !!process.env.RENDER && req.headers['x-forwarded-proto'] === 'https'; // Render ends HTTPS at its proxy
    if (!local && !req.socket.encrypted && !httpsProxy) return send(res, 403, { error: 'Change the key on the server computer itself (http://localhost:' + PORT + '/dashboard/), or over https.' });
    const b = await readBody(req);
    const r = await SarvamKey.setKey(b && b.key, process.env.SARVAM_BASE_URL);
    if (r.status === 'ok') {
      try { VoiceAsr._reset(); } catch (e) { /* older module */ }
      // config.bat is read first by start.bat: put the new key there too, so an old key there cannot come back
      try {
        const cf = path.join(__dirname, 'config.bat');
        if (fs.existsSync(cf)) {
          const txt = fs.readFileSync(cf, 'utf8'), nl = txt.includes('\r\n') ? '\r\n' : '\n';
          const line = 'set SARVAM_API_KEY=' + process.env.SARVAM_API_KEY;
          const re = /^[ \t]*set[ \t]+"?SARVAM_API_KEY=[^\r\n]*/im;
          const out = re.test(txt) ? txt.replace(re, line) : txt + nl + line + nl;
          fs.writeFileSync(cf, out); r.config = cf;
        }
      } catch (e) { /* read-only folder: the key file in AppData is enough */ }
      console.log('  Sarvam key replaced from the dashboard: ' + SarvamKey.masked() + ' ACCEPTED by Sarvam.'); }
    return send(res, r.status === 'ok' ? 200 : 400, Object.assign({ key: r.status === 'ok' ? SarvamKey.masked() : '' }, r));
  }

  if (p === '/api/workers' && m === 'GET') {
    const q = (url.searchParams.get('q') || '').toLowerCase(), d = url.searchParams.get('district'), t = Number(url.searchParams.get('tier'));
    let list = db.workers.filter(w => (!d || w.district === d) && (!t || w.latestTier === t) &&
      (!q || (w.name + ' ' + w.workerId + ' ' + w.village + ' ' + w.employer).toLowerCase().includes(q)));
    list = list.sort((a, b) => (b.latestScore || 0) - (a.latestScore || 0));
    return send(res, 200, list);
  }
  let mt;
  if ((mt = p.match(/^\/api\/workers\/([\w-]+)$/)) && m === 'GET') {
    const w = db.workers.find(x => x.workerId === mt[1]);
    if (!w) return send(res, 404, { error: 'Not found' });
    return send(res, 200, {
      worker: w,
      screenings: db.screenings.filter(s => s.workerId === w.workerId).sort((a, b) => b.takenAt.localeCompare(a.takenAt)),
      referrals: db.referrals.filter(r => r.workerId === w.workerId),
      portal: portal.forWorker(w.workerId)
    });
  }
  if (p === '/api/referrals' && m === 'GET') {
    const st = url.searchParams.get('status'), d = url.searchParams.get('district');
    const list = db.referrals.filter(r => (!st || r.status === st) && (!d || r.district === d))
      .map(r => { const w = db.workers.find(x => x.workerId === r.workerId) || {}; return Object.assign({ workerName: w.name, latestScore: w.latestScore, latestTier: w.latestTier, village: w.village }, r); })
      .sort((a, b) => (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) || a.createdAt.localeCompare(b.createdAt));
    return send(res, 200, list);
  }
  if ((mt = p.match(/^\/api\/referrals\/([\w-]+)$/)) && m === 'PATCH') {
    const r = db.referrals.find(x => x.id === mt[1]);
    if (!r) return send(res, 404, { error: 'Not found' });
    const b = await readBody(req);
    const allowed = ['queued', 'scheduled', 'examined', 'confirmed', 'ruled_out'];
    if (b.status && !allowed.includes(b.status)) return send(res, 400, { error: 'Bad status' });
    if (b.status) r.status = b.status;
    if (b.appointmentDate !== undefined) r.appointmentDate = str(b.appointmentDate, 20);
    if (b.hospitalId) {
      const h = db.hospitals.find(x => x.id === b.hospitalId);
      if (!h) return send(res, 400, { error: 'Unknown hospital' });
      r.hospital = { id: h.id, name: h.name, type: h.type, department: h.department, address: h.address, phone: h.phone, district: h.district, distanceKm: null, how: 'chosen in the dashboard' };
      b.note = b.note || 'Hospital changed to ' + h.name;
    }
    r.history.push({ at: new Date().toISOString(), status: r.status, note: str(b.note, 300) });
    if (r.status === 'confirmed' || r.status === 'ruled_out') {
      const w = db.workers.find(x => x.workerId === r.workerId);
      if (w) portal.enqueueOutcome(w, r);
    }
    store.save();
    return send(res, 200, r);
  }
  if ((mt = p.match(/^\/api\/portal\/retry$/)) && m === 'POST') { await portal.flush(); return send(res, 200, portal.summary()); }

  if (p === '/api/ambulances' && m === 'GET') {
    const list = Ambulance.list().slice().sort((a, b) => (Ambulance.ACTIVE.includes(b.status) - Ambulance.ACTIVE.includes(a.status)) || b.createdAt.localeCompare(a.createdAt));
    return send(res, 200, list.slice(0, 200).map(a => Ambulance.forDashboard(a)));
  }
  if ((mt = p.match(/^\/api\/ambulances\/([\w-]+)$/)) && m === 'PATCH') {
    return send(res, 200, Ambulance.forDashboard(Ambulance.update(mt[1], await readBody(req))));
  }

  if (p === '/api/hospitals' && m === 'GET') return send(res, 200, db.hospitals);
  if (p === '/api/hospitals' && m === 'POST') {
    const b = await readBody(req);
    const num = v => (v === '' || v === null || v === undefined || !isFinite(Number(v)) ? null : Number(v));
    const h = {
      id: b.id && db.hospitals.some(x => x.id === b.id) ? b.id : 'HOSP-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
      name: str(b.name, 120), type: str(b.type, 60) || 'Hospital', district: Risk.DISTRICTS.includes(b.district) ? b.district : '',
      address: str(b.address, 200), phone: str(b.phone, 20), department: str(b.department, 80) || 'Chest / TB OPD',
      lat: num(b.lat), lng: num(b.lng), boardSite: !!b.boardSite, active: b.active !== false, note: str(b.note, 200)
    };
    if (!h.name || !h.district) return send(res, 400, { error: 'Name and district are needed' });
    if ((h.lat === null) !== (h.lng === null) || (h.lat !== null && (h.lat < 20 || h.lat > 32 || h.lng < 67 || h.lng > 80)))
      return send(res, 400, { error: 'Location must have both latitude and longitude, inside Rajasthan' });
    const i = db.hospitals.findIndex(x => x.id === h.id);
    if (i >= 0) db.hospitals[i] = h; else db.hospitals.push(h);
    store.save();
    return send(res, 200, h);
  }
  if ((mt = p.match(/^\/api\/hospitals\/([\w-]+)$/)) && m === 'DELETE') {
    const i = db.hospitals.findIndex(x => x.id === mt[1]);
    if (i < 0) return send(res, 404, { error: 'Not found' });
    db.hospitals.splice(i, 1); store.save();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/export/workers.csv' && m === 'GET') {
    const rows = [['Worker ID', 'Name', 'Age', 'Sex', 'Phone', 'Village', 'Block', 'District', 'Employer', 'Material', 'Occupation', 'Exposure years', 'Smoker', 'Latest score', 'Latest tier', 'Last screened', 'Screenings']];
    db.workers.forEach(w => rows.push([w.workerId, w.name, w.age, w.sex, w.phone, w.village, w.block, w.district, w.employer, w.material, w.occupation, w.exposureYears, w.smoker ? 'Y' : 'N', w.latestScore, w.latestTier, w.lastScreenedAt, w.screeningCount]));
    return send(res, 200, csv(rows), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="silicosis-registry.csv"' });
  }
  if (p === '/api/export/dataset.csv' && m === 'GET') {
    // Training dataset: one row per chest site, with board outcome where known.
    const rows = [['screening_id', 'worker_id', 'site', 'audio_file', 'quality_ok', 'snr_db', 'crackles_per_cycle', 'wheeze_ratio', 'hf_ratio', 'centroid_hz', 'resp_rate', 'anomaly', 'exposure_years', 'material', 'occupation', 'board_outcome']];
    db.screenings.forEach(s => {
      const w = db.workers.find(x => x.workerId === s.workerId) || {};
      const ref = db.referrals.find(r => r.workerId === s.workerId && ['confirmed', 'ruled_out'].includes(r.status));
      s.sites.forEach(site => {
        const a = site.analysis || {}, f = a.features || {}, q = a.quality || {};
        rows.push([s.id, s.workerId, site.site, site.audio || '', q.ok, q.snrDb, f.cracklesPerCycle, f.wheezeRatio, f.hfRatio, f.centroidHz, f.respRate, a.anomaly, w.exposureYears, w.material, w.occupation, ref ? ref.status : '']);
      });
    });
    return send(res, 200, csv(rows), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="acoustic-dataset.csv"' });
  }
  return send(res, 404, { error: 'Unknown endpoint' });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.ico': 'image/x-icon' };

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') return send(res, 302, '', { Location: '/dashboard/' });
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      if (!path.extname(rel)) return send(res, 302, '', { Location: url.pathname + '/' });
      return send(res, 404, 'Not found');
    }
    const ext = path.extname(file);
    res.writeHead(200, Object.assign({}, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || rel.endsWith('sw.js') ? 'no-cache' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    }));
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // 127.0.0.1 and localhost keep separate browser storage: send everyone to localhost so setup is remembered
  const host = req.headers.host || '';
  if (req.method === 'GET' && /^127\.0\.0\.1(:\d+)?$/.test(host) && !url.pathname.startsWith('/api/')) {
    return send(res, 302, '', { Location: (req.socket.encrypted ? 'https://' : 'http://') + host.replace('127.0.0.1', 'localhost') + req.url });
  }
  // A phone opening http://<laptop>:8080 gets no microphone: send its pages to the HTTPS address instead.
  if (httpsPort && !req.socket.encrypted && req.method === 'GET' && !url.pathname.startsWith('/api/') && !req.headers['x-forwarded-for'] &&
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) && /^[\w.-]+(:\d+)?$/.test(host)) {
    return send(res, 302, '', { Location: 'https://' + host.replace(/:\d+$/, '') + ':' + httpsPort + req.url });
  }
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let mt;
    if ((mt = url.pathname.match(/^\/letter\/([\w-]+)$/))) {
      // Letter for the worker in their language (dashboard login needed, like the referral report).
      const tok = url.searchParams.get('t');
      if (!tok || !sessions.has(tok) || sessions.get(tok) < Date.now()) return send(res, 401, 'Login required');
      const html = await Letter.build(mt[1], str(url.searchParams.get('lang'), 8), tok);
      return html ? send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8' }) : send(res, 404, 'Not found');
    }
    if ((mt = url.pathname.match(/^\/report\/([\w-]+)$/))) {
      const tok = url.searchParams.get('t');
      if (!tok || !sessions.has(tok)) return send(res, 401, 'Login required');
      const html = referralReportHtml(mt[1]);
      return html ? send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8' }) : send(res, 404, 'Not found');
    }
    if (/^\/track\/[a-f0-9]{32}$/.test(url.pathname)) {
      // Public tracking page for one ambulance trip; the page reads its data from /api/track/<token>.
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' });
      return fs.createReadStream(path.join(PUBLIC_DIR, 'track', 'index.html')).pipe(res);
    }
    if ((mt = url.pathname.match(/^\/passport\/([\w-]+)$/))) {
      // Passport links carry a short-lived token so they can open in a new tab.
      const tok = url.searchParams.get('t');
      if (!tok || !sessions.has(tok)) return send(res, 401, 'Login required');
      const w = store.data.workers.find(x => x.workerId === mt[1]);
      if (!w) return send(res, 404, 'Not found');
      return send(res, 200, passportHtml(w), { 'Content-Type': 'text/html; charset=utf-8' });
    }
    if ((mt = url.pathname.match(/^\/recordings\/([\w.-]+\.wav)$/))) {
      const tok = url.searchParams.get('t');
      if (!tok || !sessions.has(tok)) return send(res, 401, 'Login required');
      const buf = await store.readRecordingAsync(mt[1]);
      return buf ? send(res, 200, buf, { 'Content-Type': 'audio/wav' }) : send(res, 404, 'Not found');
    }
    return serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
});

if (require.main === module) (async () => {
  // the database: MongoDB Atlas when MONGODB_URI is set, else data/db.json
  try { await store.init(); }
  catch (e) {
    console.error('\n  Could not open the database (MongoDB): ' + e.message);
    console.error('  Check MONGODB_URI (user, password, cluster address) and, in MongoDB Atlas > Network Access,');
    console.error('  that this computer or server may connect (0.0.0.0/0 for Render). Without MONGODB_URI the app uses data/db.json.\n');
    process.exit(1);
  }
  console.log('  Database: ' + (store.mode === 'mongodb' ? 'MongoDB (' + (process.env.MONGODB_DB || 'silicosis') + ')' + (store.imported ? ', data/db.json copied into it' : '') : 'data/db.json (set MONGODB_URI to use MongoDB Atlas)'));
  // Sarvam key: cleaned (quotes, spaces, "Bearer", hidden characters) and tested once, so a bad key is named at start
  const kc = SarvamKey.normalise();
  if (kc.changed) console.log('  Sarvam key: removed quotes / spaces / extra characters around it');
  // Older data: give referrals made before hospital referrals existed a hospital
  let migrated = 0;
  store.data.referrals.forEach(r => {
    if (r.hospital) return;
    const s = store.data.screenings.find(x => x.id === r.screeningId);
    r.hospital = hospitalFor(r.district, s && s.location); migrated++;
  });
  if (migrated) store.save();
  server.listen(PORT, () => {
    console.log(`Plinkmind Silicosis Screening running on http://localhost:${PORT}`);
    console.log(`  Field app:  http://localhost:${PORT}/field/     (field key: ${process.env.FIELD_KEY ? '[from FIELD_KEY]' : FIELD_KEY})`);
    console.log(`  Dashboard:  http://localhost:${PORT}/dashboard/ (password: ${process.env.ADMIN_PASSWORD ? '[from ADMIN_PASSWORD]' : ADMIN_PASSWORD})`);
    if (!process.env.ADMIN_PASSWORD || !process.env.FIELD_KEY) console.log('  WARNING: set ADMIN_PASSWORD and FIELD_KEY before using with real worker data.');
    startHttps();
    if (Sarvam.enabled()) SarvamKey.check(process.env.SARVAM_BASE_URL).then(st => {
      if (st.status === 'ok') console.log('  Sarvam key ' + SarvamKey.masked() + ': ACCEPTED by Sarvam. Voice, read-aloud and translation are on.');
      else if (st.status === 'refused') {
        console.log('\n  ************************************************************************');
        console.log('  Sarvam REFUSED the key ' + SarvamKey.masked() + ' (' + st.detail + ').');
        console.log('  Voice now uses the browser\'s own speech recognition (Edge / Chrome).');
        console.log('  To fix: get a valid key at https://dashboard.sarvam.ai (API keys), double-click');
        console.log('  SET_API_KEY.bat, paste it, then run start.bat again.');
        console.log('  ************************************************************************\n');
      } else console.log('  Sarvam key ' + SarvamKey.masked() + ': could not be checked now (' + st.detail + '). It is tried again with the first answer.');
    });
    console.log('  Sarvam AI: ' + (Sarvam.enabled() ? 'ON (voice in all Indian languages, questions read aloud, translations, worker letters)' : 'OFF: set SARVAM_API_KEY (SET_API_KEY.bat) for voice, read-aloud, translations and worker letters'));
  });
  setInterval(() => portal.flush().catch(() => {}), 60 * 1000).unref();
  // on stop (Ctrl+C, or Render replacing the server): write what is not yet in the database
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { store.close().catch(() => {}).finally(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
})();

// HTTPS for phones on the same Wi-Fi: a phone's browser gives a page the microphone (and GPS) only over
// HTTPS, so http://192.168.x.x:8080 can never hear the worker. This answers the same app on
// https://<this computer>:8443 with a self-signed certificate (one warning on the phone: Advanced > Proceed).
// HTTPS_PORT=0 switches it off (for example behind Nginx/Caddy or on a cloud host that does HTTPS itself).
let httpsPort = 0; // set once the HTTPS listener is up
function startHttps() {
  const port = process.env.HTTPS_PORT === undefined ? 8443 : Number(process.env.HTTPS_PORT);
  if (!port || process.env.RENDER || process.env.RAILWAY_ENVIRONMENT) return;
  let tls;
  try { tls = require('./src/selfsigned.js').ensure(path.join(__dirname, 'data', 'tls')); }
  catch (e) { console.log('  HTTPS for phones: could not make a certificate (' + e.message + ')'); return; }
  const s = https.createServer({ cert: tls.cert, key: tls.key }, (req, res) => server.emit('request', req, res));
  s.on('error', e => console.log('  HTTPS for phones: port ' + port + ' not available (' + e.code + '); set HTTPS_PORT to another port'));
  s.listen(port, () => {
    httpsPort = port;
    if (!tls.ips.length) { console.log(`  HTTPS:      https://localhost:${port}/field/`); return; }
    tls.ips.forEach(ip => console.log(`  Phone (mic works): https://${ip}:${port}/field/   first time: "Not private" > Advanced > Proceed`));
  });
}

module.exports = { server, ingest, stats };
