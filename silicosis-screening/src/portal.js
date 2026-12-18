/*
 * Bridge to the Rajasthan online silicosis certification portal.
 *
 * The portal's API is not public, so this is an ADAPTER with an outbox:
 *  - every screening / referral / board outcome is queued as a message
 *  - if PORTAL_URL is set, messages are POSTed there (Bearer PORTAL_TOKEN) and retried until accepted
 *  - otherwise the adapter runs in "mock" mode and marks messages as delivered locally
 * When the department shares the real API spec, only `toPortalPayload` and `deliver` change.
 */
'use strict';
const crypto = require('crypto');
const store = require('./store');

const PORTAL_URL = process.env.PORTAL_URL || '';
const PORTAL_TOKEN = process.env.PORTAL_TOKEN || '';
const MODE = PORTAL_URL ? 'live' : 'mock';

function toPortalPayload(type, worker, extra) {
  return {
    type,                                   // screening | referral | board_outcome
    source: 'plinkmind-acoustic-screening',
    worker: { id: worker.workerId, name: worker.name, age: worker.age, sex: worker.sex, district: worker.district, block: worker.block, village: worker.village, employer: worker.employer, exposureYears: worker.exposureYears, occupation: worker.occupation },
    data: extra,
    createdAt: new Date().toISOString()
  };
}

function push(type, worker, extra) {
  const msg = { id: 'MSG-' + crypto.randomBytes(5).toString('hex'), workerId: worker.workerId, type, status: 'pending', attempts: 0, payload: toPortalPayload(type, worker, extra), createdAt: new Date().toISOString() };
  store.data.portalOutbox.push(msg);
  if (MODE === 'mock') { msg.status = 'delivered'; msg.deliveredAt = msg.createdAt; msg.note = 'mock mode (PORTAL_URL not set)'; }
  return msg;
}

function enqueue(worker, screening, referral) {
  push('screening', worker, { screeningId: screening.id, takenAt: screening.takenAt, score: screening.risk.score, tier: screening.risk.tier, anomaly: screening.anomaly });
  if (referral) push('referral', worker, { referralId: referral.id, board: referral.board, priority: referral.priority });
}
function enqueueOutcome(worker, referral) {
  push('board_outcome', worker, { referralId: referral.id, board: referral.board, outcome: referral.status });
}

async function deliver(msg) {
  const res = await fetch(PORTAL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + PORTAL_TOKEN, 'Idempotency-Key': msg.id },
    body: JSON.stringify(msg.payload)
  });
  if (!res.ok) throw new Error('Portal responded ' + res.status);
}

async function flush() {
  if (MODE !== 'live') return;
  let changed = false;
  for (const msg of store.data.portalOutbox.filter(m => m.status !== 'delivered').slice(0, 50)) {
    msg.attempts++; changed = true;
    try { await deliver(msg); msg.status = 'delivered'; msg.deliveredAt = new Date().toISOString(); delete msg.error; }
    catch (e) { msg.status = 'failed'; msg.error = e.message; }
  }
  if (changed) store.save();
}

function summary() {
  const o = store.data.portalOutbox;
  return { mode: MODE, delivered: o.filter(m => m.status === 'delivered').length, pending: o.filter(m => m.status !== 'delivered').length };
}
function forWorker(workerId) {
  return store.data.portalOutbox.filter(m => m.workerId === workerId).map(m => ({ id: m.id, type: m.type, status: m.status, createdAt: m.createdAt, deliveredAt: m.deliveredAt, error: m.error }));
}

module.exports = { enqueue, enqueueOutcome, flush, summary, forWorker, MODE };
