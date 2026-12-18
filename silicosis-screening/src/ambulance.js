'use strict';
/*
 * Ambulance for a high-risk (tier-3) worker, with live location.
 *
 * The field app calls 108 by phone (the real ambulance service) and at the same time:
 *   - creates an ambulance request here (worker, risk, nearest hospital, where they are),
 *   - sends the phone's GPS position every few seconds while the trip is on,
 *   - can share a tracking link (/track/<token>) by WhatsApp or SMS with the ambulance crew,
 *     the hospital or the family. The link needs no login, so it holds only what the crew needs,
 *     uses an unguessable token, and stops showing anything once the trip ends.
 * The dashboard sees every request on its Ambulance page and moves it along:
 *   requested -> dispatched -> picked up -> at hospital -> closed (or cancelled).
 *
 * This is not connected to the 108 (EMRI) dispatch system: the 108 call is what sends an ambulance.
 */
const crypto = require('crypto');
const Risk = require('../public/lib/risk.js');
const Hospitals = require('../public/lib/hospitals.js');
const store = require('./store');

const STATUS = {
  requested: 'Requested', dispatched: 'Ambulance on the way', picked_up: 'Picked up',
  at_hospital: 'At the hospital', closed: 'Closed', cancelled: 'Cancelled'
};
const ACTIVE = ['requested', 'dispatched', 'picked_up', 'at_hospital'];
const TRACK_MAX = 500;               // points kept per trip
const LINK_HOURS = 24;               // a tracking link works this long at most
const ENDED_GRACE_MS = 2 * 3600e3;   // and shows the last position this long after the trip ends

const str = (v, max) => (v === undefined || v === null ? '' : String(v)).trim().slice(0, max || 120);
const now = () => new Date().toISOString();

let saveTimer = null;
function saveSoon() { // location updates arrive every few seconds: write the file at most every 5 s
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; store.save(); }, 5000);
  if (saveTimer.unref) saveTimer.unref();
}

function list() { return store.data.ambulances || (store.data.ambulances = []); }

/** GPS from the phone. Kept only if it is plausibly in or near Rajasthan. */
function cleanLocation(l) {
  if (!l || typeof l !== 'object') return null;
  const lat = Number(l.lat), lng = Number(l.lng);
  if (!isFinite(lat) || !isFinite(lng) || lat < 20 || lat > 32 || lng < 67 || lng > 80) return null;
  return { lat: +lat.toFixed(6), lng: +lng.toFixed(6), accuracy: Math.max(0, Math.round(Number(l.accuracy) || 0)), at: now() };
}

function hospitalFor(district, location) {
  const h = Hospitals.nearest(store.data.hospitals, district, location);
  if (!h) return null;
  return { id: h.id, name: h.name, department: h.department, address: h.address, phone: h.phone, district: h.district,
    lat: h.lat === undefined ? null : h.lat, lng: h.lng === undefined ? null : h.lng, distanceKm: h.distanceKm === undefined ? null : h.distanceKm };
}

function distanceM(a, b) {
  const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function tokenOk(amb, token) {
  const a = crypto.createHash('sha256').update(String(amb.token)).digest();
  const b = crypto.createHash('sha256').update(String(token || '')).digest();
  return crypto.timingSafeEqual(a, b);
}

/** The open referral of this worker gets priority "urgent" and a note. */
function markReferral(amb) {
  const r = store.data.referrals.find(x => x.workerId === amb.worker.workerId && !['confirmed', 'ruled_out'].includes(x.status));
  if (!r) return;
  r.priority = 'urgent';
  if (!r.history.some(h => h.note && h.note.indexOf(amb.id) >= 0)) r.history.push({ at: now(), status: r.status, note: 'Ambulance requested ' + amb.id });
  amb.referralId = r.id;
}

/** Field app: new ambulance request (or the open one for this screening, if it was already made). */
function create(b, deviceId) {
  const w = b && b.worker;
  if (!w || !str(w.name)) throw Object.assign(new Error('Worker name is required'), { status: 400 });
  const clientId = str(b.clientId, 64);
  const open = clientId && list().find(a => a.clientId === clientId && ACTIVE.includes(a.status));
  if (open) return open;
  const district = Risk.DISTRICTS.includes(w.district) ? w.district : '';
  const location = cleanLocation(b.location);
  const amb = {
    id: 'AMB-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
    token: crypto.randomBytes(16).toString('hex'),
    clientId, status: 'requested', createdAt: now(), updatedAt: now(),
    worker: {
      workerId: str(w.workerId, 40).toUpperCase(), name: str(w.name, 80), age: Math.max(0, Math.min(100, Number(w.age) || 0)),
      sex: ['M', 'F', 'O'].includes(w.sex) ? w.sex : 'O', phone: str(w.phone, 15).replace(/[^\d+]/g, ''),
      village: str(w.village, 80), district
    },
    risk: { score: Math.max(0, Math.min(100, Number(b.risk && b.risk.score) || 0)), tier: [1, 2, 3].includes(b.risk && b.risk.tier) ? b.risk.tier : 3 },
    reason: str(b.reason, 200),
    screener: str(b.screener, 80), camp: str(b.camp, 120), deviceId: str(deviceId, 64),
    hospital: hospitalFor(district, location),
    pickup: location, location, track: location ? [location] : [],
    history: [{ at: now(), status: 'requested', note: '108 called from the field app' + (location ? '' : ' (no GPS yet)') }]
  };
  markReferral(amb);
  list().push(amb);
  store.save();
  return amb;
}

/** Field app: the phone's position now. Answers with the status, so the phone sees dashboard updates. */
function addLocation(id, b) {
  const amb = list().find(a => a.id === id);
  if (!amb || !tokenOk(amb, b && b.token)) throw Object.assign(new Error('Unknown ambulance request'), { status: 404 });
  if (!ACTIVE.includes(amb.status)) return amb;
  const loc = cleanLocation(b);
  if (!loc) throw Object.assign(new Error('Location outside Rajasthan or missing'), { status: 400 });
  const last = amb.track[amb.track.length - 1];
  // A new point only when it moved 15 m or more, or 30 s passed: a parked phone does not fill the track.
  if (!last || distanceM(last, loc) >= 15 || Date.parse(loc.at) - Date.parse(last.at) >= 30000) {
    amb.track.push(loc);
    if (amb.track.length > TRACK_MAX) amb.track.splice(0, amb.track.length - TRACK_MAX);
  }
  if (!amb.pickup) {
    amb.pickup = loc;
    if (!amb.hospital || amb.hospital.distanceKm === null) amb.hospital = hospitalFor(amb.worker.district, loc) || amb.hospital;
  }
  amb.location = loc; amb.updatedAt = loc.at;
  saveSoon();
  return amb;
}

/** Field app: stop sharing (handed over) or cancel. */
function endByPhone(id, b) {
  const amb = list().find(a => a.id === id);
  if (!amb || !tokenOk(amb, b && b.token)) throw Object.assign(new Error('Unknown ambulance request'), { status: 404 });
  if (!ACTIVE.includes(amb.status)) return amb;
  const status = b.status === 'cancelled' ? 'cancelled' : 'closed';
  amb.status = status; amb.updatedAt = now(); amb.endedAt = amb.updatedAt;
  amb.history.push({ at: amb.updatedAt, status, note: status === 'cancelled' ? 'Cancelled on the field phone' : 'Location sharing stopped on the field phone' });
  store.save();
  return amb;
}

/** Dashboard: change status, note the vehicle, or change the hospital. */
function update(id, b) {
  const amb = list().find(a => a.id === id);
  if (!amb) throw Object.assign(new Error('Not found'), { status: 404 });
  if (b.status !== undefined) {
    if (!STATUS[b.status]) throw Object.assign(new Error('Bad status'), { status: 400 });
    amb.status = b.status;
    if (!ACTIVE.includes(b.status)) amb.endedAt = now(); else delete amb.endedAt;
  }
  if (b.vehicle !== undefined) amb.vehicle = str(b.vehicle, 40);
  if (b.hospitalId) {
    const h = store.data.hospitals.find(x => x.id === b.hospitalId);
    if (!h) throw Object.assign(new Error('Unknown hospital'), { status: 400 });
    amb.hospital = { id: h.id, name: h.name, department: h.department, address: h.address, phone: h.phone, district: h.district, lat: h.lat, lng: h.lng, distanceKm: null };
  }
  amb.updatedAt = now();
  amb.history.push({ at: amb.updatedAt, status: amb.status, note: str(b.note, 300) || (b.vehicle ? 'Vehicle ' + amb.vehicle : '') });
  store.save();
  return amb;
}

/** For the dashboard (no token: the dashboard has its own link button that uses it). */
function forDashboard(amb, points) {
  return Object.assign({}, amb, { statusLabel: STATUS[amb.status], active: ACTIVE.includes(amb.status), track: amb.track.slice(-(points || 60)) });
}

/** The public tracking page: only what the crew needs, and nothing once the link has expired. */
function publicView(token) {
  const amb = list().find(a => tokenOk(a, token));
  if (!amb) return null;
  const age = Date.now() - Date.parse(amb.createdAt);
  const endedFor = amb.endedAt ? Date.now() - Date.parse(amb.endedAt) : 0;
  const expired = age > LINK_HOURS * 3600e3 || endedFor > ENDED_GRACE_MS;
  const base = { id: amb.id, status: amb.status, statusLabel: STATUS[amb.status], active: ACTIVE.includes(amb.status), expired };
  if (expired) return base;
  const w = amb.worker;
  return Object.assign(base, {
    worker: { name: w.name, age: w.age, sex: w.sex, village: w.village, district: w.district },
    risk: { tier: amb.risk.tier }, reason: amb.reason,
    hospital: amb.hospital && { name: amb.hospital.name, department: amb.hospital.department, address: amb.hospital.address, phone: amb.hospital.phone, lat: amb.hospital.lat, lng: amb.hospital.lng },
    screener: amb.screener, camp: amb.camp, vehicle: amb.vehicle || '',
    location: amb.location, pickup: amb.pickup, track: amb.track.slice(-150).map(p => [p.lat, p.lng]),
    createdAt: amb.createdAt, updatedAt: amb.updatedAt, serverTime: now()
  });
}

module.exports = { STATUS, ACTIVE, create, addLocation, endByPhone, update, forDashboard, publicView, cleanLocation, list };
