'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flip-'));
process.env.DATA_DIR = dir;
process.env.PORT = '0';
process.env.SECRET = 'test-secret';
const { server } = require('../server');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

let cookie = '';
async function call(method, url, body, { type, headers = {}, auth = true } = {}) {
  const h = { ...headers };
  if (auth && cookie) h.cookie = cookie;
  if (method !== 'GET') h['x-requested-with'] = 'flip';
  let data;
  if (body !== undefined) { if (type) { h['content-type'] = type; data = body; } else { h['content-type'] = 'application/json'; data = JSON.stringify(body); } }
  const r = await fetch(base + url, { method, headers: h, body: data });
  const sc = r.headers.get('set-cookie'); if (sc && sc.startsWith('sid=')) cookie = sc.split(';')[0];
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
}
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

test('owner sign-up, then sign-up closes', async () => {
  let r = await call('GET', '/api/me');
  assert.equal(r.json.user, null); assert.equal(r.json.canSignup, true);
  r = await call('POST', '/api/auth/signup', { email: 'Owner@Plinkmind.world', password: 'longpassword', name: 'Owner' });
  assert.equal(r.status, 200); assert.equal(r.json.user.role, 'owner');
  r = await call('GET', '/api/me'); assert.equal(r.json.user.email, 'owner@plinkmind.world');
  const r2 = await call('POST', '/api/auth/signup', { email: 'x@y.com', password: 'longpassword' }, { auth: false });
  assert.equal(r2.status, 403);
});

test('mutations need the CSRF header', async () => {
  const r = await fetch(base + '/api/books/abcdefgh', { method: 'PUT', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403);
});

let pageId;
test('upload checks type and contents', async () => {
  let r = await call('POST', '/api/files', Buffer.from('<html>'), { type: 'text/html' });
  assert.equal(r.status, 415);
  r = await call('POST', '/api/files', Buffer.from('not a png'), { type: 'image/png' });
  assert.equal(r.status, 415);
  r = await call('POST', '/api/files', PNG, { type: 'image/png' });
  assert.equal(r.status, 200); pageId = r.json.id;
  const f = await fetch(base + '/files/' + pageId);
  assert.equal(f.status, 200); assert.equal(f.headers.get('content-type'), 'image/png');
  const part = await fetch(base + '/files/' + pageId, { headers: { range: 'bytes=0-7' } });
  assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 8);
});

const BOOK = 'book12345';
test('save, read and search a flipbook', async () => {
  let r = await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', subtitle: 'Spring', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { style: 'magazine' } });
  assert.equal(r.status, 200); assert.equal(r.json.title, 'Catalogue');
  r = await call('PUT', `/api/books/${BOOK}/text`, { texts: ['Hello trail jackets'] });
  assert.equal(r.status, 200);
  r = await call('GET', `/api/public/books/${BOOK}`, undefined, { auth: false });
  assert.equal(r.json.access, 'open'); assert.equal(r.json.pages.length, 1);
  r = await call('GET', `/api/public/books/${BOOK}/text`, undefined, { auth: false });
  assert.deepEqual(r.json.texts, ['Hello trail jackets']);
  const page = await fetch(base + `/f/${BOOK}`);
  const html = await page.text();
  assert.match(html, /og:title" content="Catalogue"/);
  assert.match(html, /window\.FLIP=/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors \*/);
  const alias = await fetch(base + `/flip-book/${BOOK}.html`);
  assert.equal(alias.status, 200);
  assert.match(await alias.text(), /og:url" content="[^"]*\/flip-book\/book12345\.html"/);
});

test('password protection is enforced by the server', async () => {
  let r = await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { pw: { on: true, users: [{ u: 'Asha', set: 'secret1' }] } } });
  assert.equal(r.status, 200);
  assert.equal(r.json.s.pw.users[0].u, 'asha'); assert.equal(r.json.s.pw.users[0].h, undefined);
  const userId = r.json.s.pw.users[0].id;
  r = await call('GET', `/api/public/books/${BOOK}`, undefined, { auth: false });
  assert.equal(r.json.locked, true); assert.equal(r.json.needUser, true); assert.equal(r.json.pages, undefined);
  assert.equal((await fetch(base + '/files/' + pageId)).status, 403);
  r = await call('POST', `/api/public/books/${BOOK}/unlock`, { u: 'asha', p: 'wrong' }, { auth: false });
  assert.equal(r.status, 401);
  r = await call('POST', `/api/public/books/${BOOK}/unlock`, { u: 'ASHA', p: 'secret1' }, { auth: false });
  assert.equal(r.status, 200);
  const k = r.json.token;
  r = await call('GET', `/api/public/books/${BOOK}?k=${encodeURIComponent(k)}`, undefined, { auth: false });
  assert.equal(r.json.pages.length, 1);
  assert.equal((await fetch(base + `/files/${pageId}?k=${encodeURIComponent(k)}`)).status, 200);
  // saving again without "set" keeps the stored hash
  r = await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { pw: { on: true, users: [{ id: userId, u: 'asha' }] } } });
  r = await call('POST', `/api/public/books/${BOOK}/unlock`, { u: 'asha', p: 'secret1' }, { auth: false });
  assert.equal(r.status, 200);
});

test('email access codes', async () => {
  await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { access: 'email', emailAllow: ['@plinkmind.world'] } });
  let r = await call('GET', `/api/public/books/${BOOK}`, undefined, { auth: false });
  assert.equal(r.json.access, 'email');
  const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  r = await call('POST', `/api/public/books/${BOOK}/otp`, { email: 'reader@plinkmind.world' }, { auth: false });
  await call('POST', `/api/public/books/${BOOK}/otp`, { email: 'stranger@gmail.com' }, { auth: false });
  console.log = orig;
  assert.equal(r.status, 200);
  assert.equal(logs.length, 1, 'only the allowed address gets a code');
  const code = /code is (\d{6})/.exec(logs[0])[1];
  r = await call('POST', `/api/public/books/${BOOK}/otp/verify`, { email: 'reader@plinkmind.world', code: '000000' === code ? '111111' : '000000' }, { auth: false });
  assert.equal(r.status, 401);
  r = await call('POST', `/api/public/books/${BOOK}/otp/verify`, { email: 'reader@plinkmind.world', code }, { auth: false });
  assert.equal(r.status, 200); assert.ok(r.json.token);
});

test('visits, leads and statistics', async () => {
  await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: {} });
  let r = await call('POST', `/api/public/books/${BOOK}/visit`, { visitor: 'v1', tz: 'Asia/Kolkata', dev: 'Mobile' }, { auth: false, headers: { 'cf-ipcountry': 'IN' } });
  assert.equal(r.status, 200);
  const { vid, token } = r.json;
  r = await call('POST', `/api/public/visits/${vid}`, JSON.stringify({ token, pages: { 0: 2, 1: 1 }, clicks: { abc: 3 }, heat: { 0: { 21: 3, 999: 5 }, x: { 1: 1 } }, time: { 0: 12.5, 1: 4 } }), { auth: false, type: 'text/plain' });
  assert.equal(r.status, 200);
  r = await call('POST', `/api/public/visits/${vid}`, { token: 'forged.token', pages: {} }, { auth: false });
  assert.equal(r.status, 403);
  r = await call('POST', `/api/public/books/${BOOK}/leads`, { name: 'Ravi', email: 'ravi@example.com', phone: '98' }, { auth: false });
  assert.equal(r.status, 200);
  r = await call('GET', `/api/books/${BOOK}/stats`);
  assert.equal(r.json.rows.length, 1); assert.equal(r.json.rows[0].pages['0'], 2); assert.equal(r.json.rows[0].country, 'IN');
  assert.deepEqual(r.json.rows[0].heat, { 0: { 21: 3 } }); assert.equal(r.json.rows[0].time['0'], 12.5);
  assert.ok(r.json.leads.some(l => l.email === 'ravi@example.com'));
});

test('activity events and the analytics endpoint', async () => {
  let r = await call('POST', `/api/public/books/${BOOK}/event`, { type: 'pdf' }, { auth: false });
  assert.equal(r.status, 200);
  r = await call('POST', `/api/public/books/${BOOK}/event`, { type: 'share' }, { auth: false });
  r = await call('POST', `/api/public/books/${BOOK}/event`, { type: 'convert' }, { auth: false });
  assert.equal(r.status, 403, 'readers cannot log conversions');
  r = await call('POST', `/api/public/books/${BOOK}/event`, { type: 'convert' });
  assert.equal(r.status, 200);
  r = await call('POST', `/api/public/books/${BOOK}/event`, { type: 'hack' }, { auth: false });
  assert.equal(r.status, 400);
  r = await call('GET', '/api/analytics');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.events.map(e => e.t).sort(), ['convert', 'pdf', 'share']);
  assert.ok(r.json.visits.length >= 1); assert.equal(r.json.visits[0].time, 16.5);
  assert.ok(r.json.leads.length >= 1);
  assert.equal((await call('GET', '/api/analytics', undefined, { auth: false })).status, 401);
});

test('custom domains, Caddy check and oEmbed', async () => {
  let r = await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { domain: 'Books.Plinkmind.World' } });
  assert.equal(r.json.s.domain, 'books.plinkmind.world');
  r = await call('PUT', '/api/books/other1234', { title: 'Other', pages: [], items: [], s: { domain: 'books.plinkmind.world' } });
  assert.equal(r.status, 409);
  assert.equal((await call('GET', '/api/caddy-ask?domain=books.plinkmind.world', undefined, { auth: false })).status, 200);
  assert.equal((await call('GET', '/api/caddy-ask?domain=evil.com', undefined, { auth: false })).status, 404);
  const html = await new Promise((ok, no) => require('node:http').get(base + '/', { headers: { host: 'books.plinkmind.world' } }, res => { let d = ''; res.on('data', c => d += c); res.on('end', () => ok(d)); }).on('error', no));
  assert.match(html, /"view":"book","id":"book12345"/);
  r = await call('GET', '/oembed?url=' + encodeURIComponent(base + '/f/' + BOOK), undefined, { auth: false });
  assert.equal(r.json.type, 'rich'); assert.match(r.json.html, /<iframe/);
});

test('embed restriction sets frame-ancestors', async () => {
  await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: { embed: ['plinkmind.world'] } });
  const page = await fetch(base + `/f/${BOOK}`);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self' https:\/\/plinkmind\.world/);
});

test('API keys work without cookies', async () => {
  const r = await call('POST', '/api/keys', { name: 'WordPress' });
  const key = r.json.key;
  const list = await fetch(base + '/api/books', { headers: { authorization: 'Bearer ' + key } });
  assert.equal(list.status, 200);
  assert.equal((await list.json())[0].id, BOOK);
  const bad = await fetch(base + '/api/books', { headers: { authorization: 'Bearer nope' } });
  assert.equal(bad.status, 401);
});

test('unpublished books are hidden from readers', async () => {
  await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', published: false, pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: {} });
  assert.equal((await call('GET', `/api/public/books/${BOOK}`, undefined, { auth: false })).status, 404);
  assert.equal((await call('GET', `/api/public/books/${BOOK}`)).status, 200);
});

test('team members and shelves', async () => {
  let r = await call('POST', '/api/users', { email: 'editor@plinkmind.world', password: 'longpassword2', name: 'Editor' });
  assert.equal(r.status, 200);
  r = await call('PUT', '/api/shelves/shelf12345', { title: 'All catalogues', books: [BOOK], bg: '#112233' });
  assert.equal(r.status, 200);
  await call('PUT', `/api/books/${BOOK}`, { title: 'Catalogue', pages: [{ a: pageId, w: 800, h: 1100 }], items: [], s: {} });
  r = await call('GET', '/api/public/shelves/shelf12345', undefined, { auth: false });
  assert.equal(r.json.books.length, 1); assert.equal(r.json.books[0].cover, pageId);
});

test('contact us: details and messages', async () => {
  let r = await call('PUT', '/api/site', { contact: { email: 'hello@plinkmind.world', phone: '+91 00000 00000', evil: 'x' } });
  assert.equal(r.status, 200);
  r = await call('GET', '/api/public/site', undefined, { auth: false });
  assert.equal(r.json.contact.email, 'hello@plinkmind.world'); assert.equal(r.json.contact.evil, undefined);
  r = await call('POST', '/api/public/contact', { name: 'Asha', email: 'bad', message: 'Hello there' }, { auth: false });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/public/contact', { name: 'Asha', email: 'asha@example.com', subject: 'Workshop', message: 'Please share the brochure.' }, { auth: false });
  assert.equal(r.status, 200);
  r = await call('GET', '/api/contact-messages');
  assert.equal(r.json[0].email, 'asha@example.com');
  assert.equal((await call('GET', '/api/contact-messages', undefined, { auth: false })).status, 401);
});

test('deleting a book removes its files', async () => {
  const r = await call('DELETE', `/api/books/${BOOK}`);
  assert.equal(r.status, 200);
  assert.equal((await fetch(base + '/files/' + pageId)).status, 404);
});
