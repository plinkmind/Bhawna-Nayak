'use strict';
/*
 * The Sarvam AI key: cleaned once, checked once at start, and remembered as refused when Sarvam says 401/403.
 *
 * Why: a key pasted with quotes, spaces, a "Bearer " or "api-subscription-key:" prefix, or a hidden character
 * makes Sarvam answer 403 ("Invalid or missing authentication credentials") to every request, and the voice
 * form then fills nothing. The key is cleaned here, tested at start (the server window says plainly whether
 * Sarvam accepted it), and while it is refused the phones are told so: voice then uses the browser's own
 * speech recognition instead of failing on every answer.
 */
let state = { status: 'none', detail: '', at: null };

/** Removes what is never part of a key: quotes, spaces, line breaks, invisible characters, a header name or "Bearer". */
function clean(raw) {
  let k = String(raw || '').replace(/[﻿​-‍⁠ ]/g, '').trim();
  for (let i = 0; i < 3; i++) {
    k = k.replace(/^(set\s+)?(SARVAM_API_KEY|api-subscription-key|x-api-key|authorization)\s*[:=]?\s*/i, '').trim();
    k = k.replace(/^bearer\s+/i, '').replace(/^(api[\s_-]?)?key\s*[:=]\s*/i, '').trim();
    k = k.replace(/^["'`]+|["'`;]+$/g, '').trim();
  }
  return k.replace(/\s+/g, '');
}
function key() { return process.env.SARVAM_API_KEY || ''; }
/** Cleans SARVAM_API_KEY in place. Returns what changed, for the server window. */
function normalise() {
  const before = process.env.SARVAM_API_KEY || '', after = clean(before);
  process.env.SARVAM_API_KEY = after;
  state = { status: after ? 'unchecked' : 'none', detail: '', at: null };
  return { changed: before.trim() !== after, length: after.length };
}
/** Shown in the server window instead of the key: the first 4 and last 2 characters. */
function masked() { const k = key(); return k.length > 8 ? k.slice(0, 4) + '…' + k.slice(-2) + ' (' + k.length + ' characters)' : (k ? '(' + k.length + ' characters)' : '(none)'); }

function refused(detail) { state = { status: 'refused', detail: String(detail || '').slice(0, 200), at: new Date().toISOString() }; }
function accepted() { if (state.status !== 'ok') state = { status: 'ok', detail: '', at: new Date().toISOString() }; }
/** Called with any Sarvam HTTP status: 401/403 = the key is refused, 2xx = it works. */
function note(status, detail) {
  if (status === 401 || status === 403) refused(detail);
  else if (status === 402) state = { status: 'no_credits', detail: String(detail || 'Sarvam credits used up').slice(0, 200), at: new Date().toISOString() };
  else if (status >= 200 && status < 300) accepted();
}
const usable = () => !!key() && state.status !== 'refused' && state.status !== 'no_credits';

/** One small request (a translation of "Yes") to see whether Sarvam accepts the key. */
/** Sarvam's answer to one small request with key k: { status: 'ok' | 'refused' | 'no_credits' | 'unchecked' | 'unreachable', detail }. */
async function probe(k, baseUrl) {
  try {
    const r = await fetch((baseUrl || 'https://api.sarvam.ai') + '/translate', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': k },
      body: JSON.stringify({ input: 'Yes', source_language_code: 'en-IN', target_language_code: 'hi-IN', model: 'sarvam-translate:v1', mode: 'formal' })
    });
    let detail = '';
    if (!r.ok) { try { const j = await r.json(); detail = (j && (j.error && [j.error.code, j.error.message].filter(Boolean).join(': ') || j.message || j.detail)) || ''; } catch (e) { /* no body */ } }
    if (r.ok) return { status: 'ok', detail: '' };
    if (r.status === 401 || r.status === 403) return { status: 'refused', detail: detail || 'HTTP ' + r.status };
    if (r.status === 402) return { status: 'no_credits', detail: detail || 'Sarvam credits used up (HTTP 402)' };
    return { status: 'unchecked', detail: 'HTTP ' + r.status + (detail ? ': ' + detail : '') };
  } catch (e) { return { status: 'unreachable', detail: e.message }; }
}
/** Where the key is kept for every version of the app on this computer (the same file start.bat reads). */
function storePath() {
  const os = require('os'), path = require('path');
  const base = process.env.APPDATA || path.join(os.homedir(), '.config');
  return path.join(base, 'Plinkmind', 'sarvam_api_key.txt');
}
/** Tests a new key and, only if Sarvam accepts it, makes it the key in use and keeps it for next time. */
async function setKey(raw, baseUrl) {
  const k = clean(raw);
  if (!k || k.length < 10) return { status: 'refused', detail: 'That does not look like a Sarvam key (too short).' };
  const r = await probe(k, baseUrl);
  if (r.status !== 'ok') return r;
  process.env.SARVAM_API_KEY = k; process.env.KEY_FROM = 'saved from the dashboard';
  state = { status: 'ok', detail: '', at: new Date().toISOString() };
  let saved = '';
  try { const fs = require('fs'), path = require('path'), f = storePath(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, k + '\r\n', { mode: 0o600 }); saved = f; } catch (e) { saved = ''; }
  return { status: 'ok', detail: '', saved };
}
async function check(baseUrl) {
  if (!key()) { state = { status: 'none', detail: '', at: null }; return state; }
  const r = await probe(key(), baseUrl);
  state = Object.assign({ at: new Date().toISOString() }, r);
  return state;
}
module.exports = { clean, normalise, masked, note, refused, usable, check, probe, setKey, storePath, get state() { return state; } };
