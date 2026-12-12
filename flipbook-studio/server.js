'use strict';
/* Plinkmind Flipbook Studio — self-hosted server. Node.js 22.13+ with no npm dependencies. */
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const U = require('./lib/util');
const { open } = require('./lib/db');
const { mailer } = require('./lib/mail');

/* ---------- configuration ---------- */
(function loadEnv() {
  const f = path.join(__dirname, '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
})();
const env = process.env;
const PORT = Number(env.PORT) || 8080;
const DATA = path.resolve(env.DATA_DIR || path.join(__dirname, 'data'));
const FILES = path.join(DATA, 'files');
fs.mkdirSync(FILES, { recursive: true });
const SECRET = env.SECRET || (() => {
  const f = path.join(DATA, 'secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
})();
const PUBLIC_URL = (env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const PUBLIC_HOST = U.cleanHost(PUBLIC_URL);
const SECURE = PUBLIC_URL.startsWith('https://');
const MAX_UPLOAD = (Number(env.MAX_UPLOAD_MB) || 50) * 1048576;
const STORAGE_BYTES = (Number(env.STORAGE_GB) || 20) * 1073741824;
const SIGNUP = env.ALLOW_SIGNUP || 'first'; // first | open | closed
const TRUST_PROXY = env.TRUST_PROXY === '1';
const PUB = path.join(__dirname, 'public');

const db = open(path.join(DATA, 'app.db'));
const tok = U.signer(SECRET);
const mail = mailer(env);
const lim = {
  auth: U.limiter(10, 10 * 60e3), unlock: U.limiter(20, 10 * 60e3), otp: U.limiter(5, 10 * 60e3),
  lead: U.limiter(10, 10 * 60e3), visit: U.limiter(300, 10 * 60e3)
};
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const now = () => Date.now();

/* ---------- request context ---------- */
const ipOf = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
const countryOf = req => String(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || req.headers['x-country'] || '').slice(0, 2).toUpperCase() || null;
const hostOf = req => U.cleanHost((TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host);

function currentUser(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const row = db.get('SELECT u.*, k.id AS kid FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.key_hash = ?', U.sha256(auth.slice(7).trim()));
    if (!row) return null;
    db.run('UPDATE api_keys SET last_used = ? WHERE id = ?', now(), row.kid);
    return { ...row, viaKey: true };
  }
  const t = U.parseCookies(req).sid;
  if (!t) return null;
  return db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?', U.sha256(t), now()) || null;
}
function need(req, { owner } = {}) {
  const u = req.user;
  if (!u) throw new U.HttpError(401, 'Sign in first.');
  if (owner && u.role !== 'owner') throw new U.HttpError(403, 'Only the account owner can do that.');
  if (!u.viaKey && !['GET', 'HEAD'].includes(req.method) && req.headers['x-requested-with'] !== 'flip')
    throw new U.HttpError(403, 'Missing X-Requested-With header.');
  return u;
}
const pubUser = u => u && ({ id: u.id, email: u.email, name: u.name, role: u.role });

/* ---------- books ---------- */
function getBook(id) {
  const r = db.get('SELECT * FROM books WHERE id = ?', id);
  if (!r) return null;
  const d = JSON.parse(r.data);
  return { id: r.id, title: r.title || '', subtitle: r.subtitle || '', published: !!r.published, created: r.created, updated: r.updated,
    pages: d.pages || [], items: d.items || [], s: d.s || {}, pdf: d.pdf || null };
}
const accessMode = b => b.s.access === 'email' ? 'email' : (b.s.pw && b.s.pw.on && (b.s.pw.users || []).length ? 'password' : 'open');
const assetIds = b => [...b.pages.map(p => p.a), ...b.items.map(i => i.asset), b.s.logo, b.s.bgImg, b.pdf].filter(Boolean);
function forEditor(b) {
  const s = structuredClone(b.s);
  if (s.pw && s.pw.users) s.pw.users = s.pw.users.map(({ id, u }) => ({ id, u }));
  return { ...b, s };
}
function forReader(b) {
  const s = structuredClone(b.s);
  for (const k of ['pw', 'emailAllow', 'embed', 'domain']) delete s[k];
  return { ...b, s, access: accessMode(b) };
}
function readerAllowed(req, b) {
  if (req.user) return true;
  if (!b.published) return false;
  if (accessMode(b) === 'open') return true;
  const k = req.query.get('k') || req.headers['x-reader-token'];
  const p = tok.verify(k);
  return !!(p && p.b === b.id);
}
function cleanList(v, fn, max = 50) { return Array.isArray(v) ? [...new Set(v.map(fn).filter(Boolean))].slice(0, max) : []; }

function saveBook(user, id, body, existing) {
  if (!ID_RE.test(id)) throw new U.HttpError(400, 'Invalid flipbook id.');
  if (typeof body !== 'object' || !body) throw new U.HttpError(400, 'Invalid body.');
  const s = typeof body.s === 'object' && body.s ? structuredClone(body.s) : {};
  /* password logins: hash new ones, keep existing hashes by id, never store plain text */
  const oldUsers = (existing && existing.s.pw && existing.s.pw.users) || [];
  if (s.pw) {
    s.pw.users = (Array.isArray(s.pw.users) ? s.pw.users : []).slice(0, 500).map(x => {
      const u = String(x.u || '').trim().toLowerCase().slice(0, 80);
      if (x.set) { if (String(x.set).length < 4) throw new U.HttpError(400, 'Passwords need at least 4 characters.'); return { id: x.id || U.newId(8), u, h: U.hashPassword(x.set) }; }
      const old = oldUsers.find(o => o.id && o.id === x.id);
      return old ? { id: old.id, u: old.u, h: old.h } : null;
    }).filter(Boolean);
  }
  s.emailAllow = cleanList(s.emailAllow, x => { x = String(x).trim().toLowerCase(); return /^(@[a-z0-9.-]+\.[a-z]{2,}|[^\s@]+@[a-z0-9.-]+\.[a-z]{2,})$/.test(x) ? x : null; }, 1000);
  s.embed = cleanList(s.embed, x => { x = U.cleanHost(x); return U.validHost(x) || x === 'localhost' ? x : null; });
  s.ga = /^G-[A-Z0-9]{4,20}$/.test(String(s.ga || '').trim().toUpperCase()) ? String(s.ga).trim().toUpperCase() : '';
  s.domain = U.cleanHost(s.domain || '');
  if (s.domain && !U.validHost(s.domain)) throw new U.HttpError(400, 'That custom domain doesn’t look valid.');
  const pages = (Array.isArray(body.pages) ? body.pages : []).slice(0, 2000).map(p => ({ a: String(p.a || ''), w: Number(p.w) || 800, h: Number(p.h) || 1100 }));
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 5000);
  const data = JSON.stringify({ pages, items, s, pdf: body.pdf || null });
  if (data.length > 4 * 1048576) throw new U.HttpError(413, 'This flipbook has too much data.');
  const t = now();
  db.tx(() => {
    if (s.domain) {
      const taken = db.get('SELECT * FROM domains WHERE host = ?', s.domain);
      if (taken && !(taken.kind === 'book' && taken.ref_id === id)) throw new U.HttpError(409, 'That domain is already used by another flipbook or shelf.');
      if (s.domain === PUBLIC_HOST) throw new U.HttpError(409, 'That is the studio’s own domain.');
    }
    db.run('DELETE FROM domains WHERE kind = ? AND ref_id = ?', 'book', id);
    if (s.domain) db.run('INSERT INTO domains (host, kind, ref_id) VALUES (?, ?, ?)', s.domain, 'book', id);
    if (existing) db.run('UPDATE books SET title = ?, subtitle = ?, published = ?, data = ?, updated = ? WHERE id = ?',
      String(body.title || '').slice(0, 300), String(body.subtitle || '').slice(0, 300), body.published === false ? 0 : 1, data, t, id);
    else db.run('INSERT INTO books (id, owner_id, title, subtitle, published, data, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, user.id, String(body.title || '').slice(0, 300), String(body.subtitle || '').slice(0, 300), body.published === false ? 0 : 1, data, Number(body.created) || t, t);
    const b = { pages, items, s, pdf: body.pdf };
    for (const a of assetIds(b)) db.run('UPDATE files SET book_id = ? WHERE id = ?', id, a);
  });
  return getBook(id);
}
function deleteBook(id) {
  const b = getBook(id);
  if (!b) return;
  const others = new Set();
  for (const r of db.all('SELECT data FROM books WHERE id != ?', id)) {
    const d = JSON.parse(r.data); assetIds({ pages: d.pages || [], items: d.items || [], s: d.s || {}, pdf: d.pdf }).forEach(a => others.add(a));
  }
  db.tx(() => {
    db.run('DELETE FROM domains WHERE kind = ? AND ref_id = ?', 'book', id);
    db.run('DELETE FROM books WHERE id = ?', id);
  });
  for (const a of assetIds(b)) if (!others.has(a)) removeFile(a);
}
function removeFile(id) {
  const f = db.get('SELECT * FROM files WHERE id = ?', id);
  if (!f) return;
  db.run('DELETE FROM files WHERE id = ?', id);
  fs.rm(path.join(FILES, id + (U.EXT[f.mime] || '')), { force: true }, () => {});
}

/* ---------- uploads ---------- */
async function handleUpload(req, user) {
  const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!U.UPLOAD_TYPES.has(mime)) throw new U.HttpError(415, 'That file type is not supported.');
  const len = Number(req.headers['content-length'] || 0);
  if (len > MAX_UPLOAD) throw new U.HttpError(413, `Files can be up to ${MAX_UPLOAD / 1048576} MB.`);
  const used = db.get('SELECT COALESCE(SUM(size),0) AS n FROM files').n;
  if (used + len > STORAGE_BYTES) throw new U.HttpError(507, 'Storage is full. Delete some flipbooks first.');
  const id = U.newId(16), tmp = path.join(FILES, id + '.part'), final = path.join(FILES, id + U.EXT[mime]);
  let size = 0, head = Buffer.alloc(0);
  const out = fs.createWriteStream(tmp);
  try {
    await new Promise((resolve, reject) => {
      req.on('data', c => {
        size += c.length;
        if (head.length < 512) head = Buffer.concat([head, c]).subarray(0, 512);
        if (size > MAX_UPLOAD) { reject(new U.HttpError(413, `Files can be up to ${MAX_UPLOAD / 1048576} MB.`)); req.destroy(); return; }
        if (!out.write(c)) { req.pause(); out.once('drain', () => req.resume()); }
      });
      req.on('end', resolve); req.on('error', reject);
    });
    await new Promise((r, j) => out.end(e => e ? j(e) : r()));
    if (!size) throw new U.HttpError(400, 'The file is empty.');
    if (!U.sniffOk(mime, head)) throw new U.HttpError(415, 'The file’s contents don’t match its type.');
    await fsp.rename(tmp, final);
  } catch (e) { out.destroy(); fs.rm(tmp, { force: true }, () => {}); throw e; }
  const name = String(req.headers['x-filename'] || '').slice(0, 200);
  db.run('INSERT INTO files (id, owner_id, mime, size, name, created) VALUES (?, ?, ?, ?, ?, ?)', id, user.id, mime, size, name, now());
  return { id, url: '/files/' + id, sizeBytes: size, contentType: mime };
}
async function serveFile(req, res, id) {
  const f = db.get('SELECT * FROM files WHERE id = ?', id);
  if (!f) return U.send(res, 404, { error: 'Not found' });
  let priv = false;
  if (f.book_id) {
    const b = getBook(f.book_id);
    if (b && !readerAllowed(req, b)) return U.send(res, 403, { error: 'This flipbook is protected.' });
    priv = !!(b && (accessMode(b) !== 'open' || !b.published));
  }
  const file = path.join(FILES, id + (U.EXT[f.mime] || ''));
  let st; try { st = await fsp.stat(file); } catch { return U.send(res, 404, { error: 'Not found' }); }
  const headers = {
    'Content-Type': f.mime, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': priv ? 'private, max-age=3600' : 'public, max-age=31536000, immutable',
    'Cross-Origin-Resource-Policy': 'cross-origin'
  };
  if (f.mime === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
  if (f.mime === 'application/pdf') headers['Content-Disposition'] = `inline; filename="${(f.name || 'flipbook.pdf').replace(/[^\w .-]/g, '')}"`;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    let start = range[1] === '' ? st.size - Number(range[2]) : Number(range[1]);
    let end = range[1] !== '' && range[2] !== '' ? Number(range[2]) : st.size - 1;
    if (start < 0 || start >= st.size || end < start) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    end = Math.min(end, st.size - 1);
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/* ---------- HTML pages (studio, reader, shelf) ---------- */
let indexCache = null;
function indexHtml() {
  if (indexCache && env.NODE_ENV === 'production') return indexCache;
  indexCache = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8')
    .replace(/(src|href)="(app\.js|logo\.png|favicon\.png)"/g, '$1="/$2"');
  return indexCache;
}
function renderPage(res, boot, meta = {}) {
  const e = U.escHtml;
  let tags = '';
  if (meta.description) tags += `<meta name="description" content="${e(meta.description)}">`;
  if (meta.og) {
    tags += `<meta property="og:type" content="website"><meta property="og:title" content="${e(meta.title)}">` +
      `<meta property="og:description" content="${e(meta.description || 'Read this flipbook')}"><meta property="og:url" content="${e(meta.url)}">` +
      (meta.image ? `<meta property="og:image" content="${e(meta.image)}"><meta name="twitter:card" content="summary_large_image">` : '') +
      `<link rel="alternate" type="application/json+oembed" href="${e(PUBLIC_URL + '/oembed?url=' + encodeURIComponent(meta.url))}">`;
  }
  if (meta.noindex) tags += '<meta name="robots" content="noindex">';
  if (meta.ga) tags += `<script async src="https://www.googletagmanager.com/gtag/js?id=${e(meta.ga)}"></script>` +
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${e(meta.ga)}');</script>`;
  const bootJs = `<script>window.FLIP=${JSON.stringify({ api: true, publicUrl: PUBLIC_URL, ...boot }).replace(/</g, '\\u003c')}</script>`;
  const html = indexHtml()
    .replace(/<title>[^<]*<\/title>/, `<title>${e(meta.title || 'Plinkmind Flipbook Studio')}</title>${tags}`)
    .replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js', bootJs + '\n<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js');
  const frame = meta.frameAncestors || "'self'";
  U.send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `frame-ancestors ${frame}`, 'Cache-Control': 'no-store' });
}
function bookPage(req, res, id, url) {
  const b = getBook(id);
  if (!b) return renderPage(res, { view: 'book', id }, { title: 'Flipbook not found', noindex: true });
  const open = accessMode(b) === 'open' && b.published;
  const embed = (b.s.embed || []).length ? "'self' " + b.s.embed.map(h => `https://${h} http://${h}`).join(' ') : '*';
  renderPage(res, { view: 'book', id }, {
    og: true, title: b.title || 'Flipbook', description: b.subtitle || '', url: url || `${PUBLIC_URL}/flip-book/${id}.html`,
    image: open && b.pages[0] ? `${PUBLIC_URL}/files/${b.pages[0].a}` : null, noindex: !open, ga: b.s.ga, frameAncestors: embed
  });
}
function shelfPage(req, res, id) {
  const r = db.get('SELECT * FROM shelves WHERE id = ?', id);
  renderPage(res, { view: 'shelf', id }, { og: !!r, title: r ? r.title || 'Bookshelf' : 'Bookshelf not found', url: `${PUBLIC_URL}/s/${id}`, frameAncestors: '*' });
}
async function serveStatic(req, res, rel) {
  const file = path.normalize(path.join(PUB, rel));
  if (!file.startsWith(PUB + path.sep)) return false;
  let st; try { st = await fsp.stat(file); } catch { return false; }
  if (!st.isFile() || rel === 'index.html') return false;
  res.writeHead(200, { 'Content-Type': U.MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
  return true;
}

/* ---------- routing ---------- */
const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

/* auth */
on('GET', '/api/me', req => ({ user: pubUser(req.user), canSignup: canSignup(), smtp: mail.configured, publicUrl: PUBLIC_URL, publicHost: PUBLIC_HOST }));
const canSignup = () => SIGNUP === 'open' || (SIGNUP === 'first' && db.get('SELECT COUNT(*) AS n FROM users').n === 0);
function startSession(res, userId) {
  const t = crypto.randomBytes(32).toString('base64url');
  db.run('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)', U.sha256(t), userId, now() + 30 * 864e5);
  res.setHeader('Set-Cookie', U.cookie('sid', t, { maxAge: 30 * 86400, secure: SECURE }));
}
on('POST', '/api/auth/signup', async (req, _p, res) => {
  lim.auth(ipOf(req));
  if (!canSignup()) throw new U.HttpError(403, 'Sign-up is closed. Ask the owner to add you.');
  const { email, password, name } = await U.readJson(req);
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new U.HttpError(400, 'Enter a valid email address.');
  if (String(password || '').length < 8) throw new U.HttpError(400, 'Use a password of at least 8 characters.');
  if (db.get('SELECT 1 FROM users WHERE email = ?', em)) throw new U.HttpError(409, 'An account with that email already exists.');
  const first = db.get('SELECT COUNT(*) AS n FROM users').n === 0;
  const id = U.newId(10);
  db.run('INSERT INTO users (id, email, name, pass_hash, role, created) VALUES (?, ?, ?, ?, ?, ?)', id, em, String(name || '').slice(0, 100), U.hashPassword(password), first ? 'owner' : 'editor', now());
  startSession(res, id);
  return { user: pubUser(db.get('SELECT * FROM users WHERE id = ?', id)) };
});
on('POST', '/api/auth/login', async (req, _p, res) => {
  lim.auth(ipOf(req));
  const { email, password } = await U.readJson(req);
  const u = db.get('SELECT * FROM users WHERE email = ?', String(email || '').trim().toLowerCase());
  if (!u || !U.verifyPassword(password, u.pass_hash)) throw new U.HttpError(401, 'That email or password is not right.');
  startSession(res, u.id);
  return { user: pubUser(u) };
});
on('POST', '/api/auth/logout', (req, _p, res) => {
  const t = U.parseCookies(req).sid;
  if (t) db.run('DELETE FROM sessions WHERE token_hash = ?', U.sha256(t));
  res.setHeader('Set-Cookie', U.cookie('sid', '', { maxAge: 0, secure: SECURE }));
  return { ok: true };
});
on('PUT', '/api/me', async req => {
  const u = need(req); const b = await U.readJson(req);
  if (b.name != null) db.run('UPDATE users SET name = ? WHERE id = ?', String(b.name).slice(0, 100), u.id);
  if (b.newPassword) {
    if (!U.verifyPassword(b.password, u.pass_hash)) throw new U.HttpError(400, 'Your current password is not right.');
    if (String(b.newPassword).length < 8) throw new U.HttpError(400, 'Use at least 8 characters.');
    db.run('UPDATE users SET pass_hash = ? WHERE id = ?', U.hashPassword(b.newPassword), u.id);
  }
  return { user: pubUser(db.get('SELECT * FROM users WHERE id = ?', u.id)) };
});

/* team members (owner only) */
on('GET', '/api/users', req => { need(req, { owner: true }); return db.all('SELECT id, email, name, role, created FROM users ORDER BY created'); });
on('POST', '/api/users', async req => {
  need(req, { owner: true });
  const { email, name, password, role } = await U.readJson(req);
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new U.HttpError(400, 'Enter a valid email address.');
  if (String(password || '').length < 8) throw new U.HttpError(400, 'Give them a starting password of at least 8 characters.');
  if (db.get('SELECT 1 FROM users WHERE email = ?', em)) throw new U.HttpError(409, 'That person already has an account.');
  const id = U.newId(10);
  db.run('INSERT INTO users (id, email, name, pass_hash, role, created) VALUES (?, ?, ?, ?, ?, ?)', id, em, String(name || '').slice(0, 100), U.hashPassword(password), role === 'owner' ? 'owner' : 'editor', now());
  return { id, email: em };
});
on('DELETE', '/api/users/:id', (req, p) => {
  const u = need(req, { owner: true });
  if (p.id === u.id) throw new U.HttpError(400, 'You can’t remove yourself.');
  db.run('DELETE FROM users WHERE id = ?', p.id);
  return { ok: true };
});

/* API keys */
on('GET', '/api/keys', req => { const u = need(req); return db.all('SELECT id, name, prefix, created, last_used FROM api_keys WHERE user_id = ? ORDER BY created DESC', u.id); });
on('POST', '/api/keys', async req => {
  const u = need(req); if (u.viaKey) throw new U.HttpError(403, 'Create keys from the studio.');
  const { name } = await U.readJson(req);
  const key = 'fk_' + crypto.randomBytes(24).toString('base64url');
  const id = U.newId(8);
  db.run('INSERT INTO api_keys (id, user_id, name, key_hash, prefix, created) VALUES (?, ?, ?, ?, ?, ?)', id, u.id, String(name || 'API key').slice(0, 80), U.sha256(key), key.slice(0, 7), now());
  return { id, key };
});
on('DELETE', '/api/keys/:id', (req, p) => { const u = need(req); db.run('DELETE FROM api_keys WHERE id = ? AND user_id = ?', p.id, u.id); return { ok: true }; });

/* books (studio) */
on('GET', '/api/books', req => { need(req); return db.all('SELECT id FROM books ORDER BY updated DESC').map(r => forEditor(getBook(r.id))); });
on('GET', '/api/books/:id', (req, p) => { need(req); const b = getBook(p.id); if (!b) throw new U.HttpError(404, 'Not found'); return forEditor(b); });
on('PUT', '/api/books/:id', async (req, p) => { const u = need(req); const body = await U.readJson(req, 6 * 1048576); return forEditor(saveBook(u, p.id, body, getBook(p.id))); });
on('DELETE', '/api/books/:id', (req, p) => { need(req); deleteBook(p.id); return { ok: true }; });
on('PUT', '/api/books/:id/text', async (req, p) => {
  need(req); if (!getBook(p.id)) throw new U.HttpError(404, 'Not found');
  const { texts } = await U.readJson(req, 16 * 1048576);
  db.tx(() => {
    db.run('DELETE FROM book_text WHERE book_id = ?', p.id);
    (Array.isArray(texts) ? texts : []).slice(0, 2000).forEach((t, i) => db.run('INSERT INTO book_text (book_id, page, text) VALUES (?, ?, ?)', p.id, i, String(t || '').slice(0, 20000)));
  });
  return { ok: true };
});
on('GET', '/api/books/:id/stats', (req, p) => {
  need(req);
  const rows = new Map();
  for (const v of db.all('SELECT * FROM visits WHERE book_id = ? ORDER BY started', p.id)) {
    const r = rows.get(v.visitor) || { n: 0, v: [], pages: {}, clicks: {}, heat: {}, time: {} };
    r.n++; r.v.push(v.started); r.dev = v.device; r.tz = v.tz; r.country = v.country || r.country;
    for (const [k, c] of Object.entries(JSON.parse(v.pages))) r.pages[k] = (r.pages[k] || 0) + c;
    for (const [k, c] of Object.entries(JSON.parse(v.clicks))) r.clicks[k] = (r.clicks[k] || 0) + c;
    for (const [pg, cells] of Object.entries(JSON.parse(v.heat || '{}'))) { const hp = r.heat[pg] = r.heat[pg] || {}; for (const [k, c] of Object.entries(cells)) hp[k] = (hp[k] || 0) + c; }
    for (const [pg, t] of Object.entries(JSON.parse(v.time || '{}'))) r.time[pg] = Math.round(((r.time[pg] || 0) + t) * 10) / 10;
    rows.set(v.visitor, r);
  }
  const leads = db.all('SELECT name, email, phone, source, created AS at FROM leads WHERE book_id = ? ORDER BY created DESC', p.id);
  return { rows: [...rows.values()].map(r => ({ ...r, v: r.v.slice(-500) })), leads };
});

/* files */
on('POST', '/api/files', async req => handleUpload(req, need(req)));
on('DELETE', '/api/files/:id', (req, p) => { need(req); removeFile(p.id); return { deleted: true }; });
on('GET', '/api/files/usage', req => { need(req); const r = db.get('SELECT COUNT(*) AS files, COALESCE(SUM(size),0) AS bytes FROM files'); return { ...r, maxBytes: STORAGE_BYTES }; });

/* bookshelves */
on('GET', '/api/shelves', req => { need(req); return db.all('SELECT * FROM shelves ORDER BY updated DESC').map(r => ({ id: r.id, title: r.title, ...JSON.parse(r.data) })); });
on('PUT', '/api/shelves/:id', async (req, p) => {
  const u = need(req); if (!ID_RE.test(p.id)) throw new U.HttpError(400, 'Invalid id.');
  const b = await U.readJson(req);
  const data = JSON.stringify({ books: cleanList(b.books, x => ID_RE.test(x) ? x : null, 500), bg: /^#[0-9a-f]{6}$/i.test(b.bg || '') ? b.bg : '#2b2f3a' });
  const t = now();
  if (db.get('SELECT 1 FROM shelves WHERE id = ?', p.id)) db.run('UPDATE shelves SET title = ?, data = ?, updated = ? WHERE id = ?', String(b.title || '').slice(0, 200), data, t, p.id);
  else db.run('INSERT INTO shelves (id, owner_id, title, data, created, updated) VALUES (?, ?, ?, ?, ?, ?)', p.id, u.id, String(b.title || '').slice(0, 200), data, t, t);
  return { ok: true };
});
on('DELETE', '/api/shelves/:id', (req, p) => { need(req); db.run('DELETE FROM shelves WHERE id = ?', p.id); db.run('DELETE FROM domains WHERE kind = ? AND ref_id = ?', 'shelf', p.id); return { ok: true }; });

/* public: readers */
function publicBook(req, id) { const b = getBook(id); if (!b || (!b.published && !req.user)) throw new U.HttpError(404, 'Flipbook not found'); return b; }
on('GET', '/api/public/books/:id', (req, p) => {
  const b = publicBook(req, p.id);
  if (!readerAllowed(req, b)) {
    const mode = accessMode(b);
    return { id: b.id, title: b.title, subtitle: b.subtitle, locked: true, access: mode, needUser: mode === 'password' && (b.s.pw.users || []).some(x => x.u) };
  }
  return forReader(b);
});
on('GET', '/api/public/books/:id/text', (req, p) => {
  const b = publicBook(req, p.id);
  if (!readerAllowed(req, b)) throw new U.HttpError(403, 'This flipbook is protected.');
  const out = []; for (const r of db.all('SELECT page, text FROM book_text WHERE book_id = ?', p.id)) out[r.page] = r.text;
  return { texts: out };
});
on('POST', '/api/public/books/:id/unlock', async (req, p) => {
  lim.unlock(ipOf(req) + p.id);
  const b = publicBook(req, p.id);
  const { u, p: pw } = await U.readJson(req, 4096);
  const un = String(u || '').trim().toLowerCase();
  const ok = (b.s.pw && b.s.pw.users || []).some(x => (x.u || '') === un && U.verifyPassword(pw, x.h));
  if (!ok) throw new U.HttpError(401, 'That username or password is not right.');
  return { token: tok.sign({ b: b.id }, 12 * 3600) };
});
function emailAllowed(b, email) {
  const list = b.s.emailAllow || [];
  return !list.length || list.some(x => x.startsWith('@') ? email.endsWith(x) : email === x);
}
on('POST', '/api/public/books/:id/otp', async (req, p) => {
  lim.otp(ipOf(req));
  const b = publicBook(req, p.id);
  if (accessMode(b) !== 'email') throw new U.HttpError(400, 'This flipbook doesn’t use email access.');
  const { email } = await U.readJson(req, 4096);
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new U.HttpError(400, 'Enter a valid email address.');
  if (emailAllowed(b, em)) {
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    db.run('INSERT OR REPLACE INTO otps (book_id, email, code_hash, expires, tries) VALUES (?, ?, ?, ?, 0)', b.id, em, U.sha256(SECRET + code), now() + 10 * 60e3);
    await mail.send(em, `Your code for ${b.title || 'the flipbook'}`, `Your access code is ${code}\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.`);
  }
  return { sent: true };
});
on('POST', '/api/public/books/:id/otp/verify', async (req, p) => {
  lim.unlock(ipOf(req) + p.id);
  const b = publicBook(req, p.id);
  const { email, code } = await U.readJson(req, 4096);
  const em = String(email || '').trim().toLowerCase();
  const row = db.get('SELECT * FROM otps WHERE book_id = ? AND email = ?', b.id, em);
  if (!row || row.expires < now() || row.tries >= 5) throw new U.HttpError(401, 'That code has expired. Ask for a new one.');
  if (row.code_hash !== U.sha256(SECRET + String(code || '').trim())) { db.run('UPDATE otps SET tries = tries + 1 WHERE book_id = ? AND email = ?', b.id, em); throw new U.HttpError(401, 'That code is not right.'); }
  db.run('DELETE FROM otps WHERE book_id = ? AND email = ?', b.id, em);
  if (!db.get('SELECT 1 FROM leads WHERE book_id = ? AND email = ? AND source = ?', b.id, em, 'email access'))
    db.run('INSERT INTO leads (id, book_id, email, source, created) VALUES (?, ?, ?, ?, ?)', U.newId(10), b.id, em, 'email access', now());
  return { token: tok.sign({ b: b.id, e: em }, 12 * 3600) };
});
on('POST', '/api/public/books/:id/visit', async (req, p) => {
  lim.visit(ipOf(req));
  const b = publicBook(req, p.id);
  if (!readerAllowed(req, b)) throw new U.HttpError(403, 'Protected');
  const v = await U.readJson(req, 4096);
  const id = U.newId(12), t = now();
  const ref = String(req.headers.referer || '').slice(0, 300);
  db.run('INSERT INTO visits (id, book_id, visitor, started, updated, device, tz, country, referrer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, b.id, String(v.visitor || U.newId(8)).slice(0, 40), t, t, String(v.dev || '').slice(0, 20), String(v.tz || '').slice(0, 60), countryOf(req), ref);
  return { vid: id, token: tok.sign({ v: id }, 24 * 3600) };
});
on('POST', '/api/public/visits/:vid', async (req, p) => {
  lim.visit(ipOf(req));
  const body = await U.readJson(req, 64 * 1024);
  const pt = tok.verify(body.token);
  if (!pt || pt.v !== p.vid) throw new U.HttpError(403, 'Bad visit token');
  const clean = o => { const out = {}; for (const [k, v] of Object.entries(o || {}).slice(0, 2000)) if (/^[\w-]{1,40}$/.test(k) && Number.isFinite(v)) out[k] = Math.min(10000, Math.max(0, Math.round(v))); return JSON.stringify(out); };
  const cleanHeat = o => { const out = {};
    for (const [pg, cells] of Object.entries(o || {}).slice(0, 2000)) {
      if (!/^\d{1,4}$/.test(pg) || !cells || typeof cells !== 'object') continue;
      const c = {}; for (const [k, v] of Object.entries(cells).slice(0, 400)) if (/^\d{1,3}$/.test(k) && Number(k) < 400 && Number.isFinite(v)) c[k] = Math.min(10000, Math.max(0, Math.round(v)));
      out[pg] = c; }
    return JSON.stringify(out); };
  const cleanTime = o => { const out = {}; for (const [k, v] of Object.entries(o || {}).slice(0, 2000)) if (/^\d{1,4}$/.test(k) && Number.isFinite(v)) out[k] = Math.min(86400, Math.max(0, Math.round(v * 10) / 10)); return JSON.stringify(out); };
  db.run('UPDATE visits SET pages = ?, clicks = ?, heat = ?, time = ?, updated = ? WHERE id = ?', clean(body.pages), clean(body.clicks), cleanHeat(body.heat), cleanTime(body.time), now(), p.vid);
  return { ok: true };
});
const EVENT_TYPES = new Set(['convert', 'pdf', 'share', 'offline']);
on('POST', '/api/public/books/:id/event', async (req, p) => {
  lim.visit(ipOf(req));
  const b = publicBook(req, p.id);
  const { type } = await U.readJson(req, 1024);
  if (!EVENT_TYPES.has(type)) throw new U.HttpError(400, 'Unknown event type.');
  if (type === 'convert' && !req.user) throw new U.HttpError(403, 'Only editors convert PDFs.');
  if (type !== 'convert' && !readerAllowed(req, b)) throw new U.HttpError(403, 'Protected');
  db.run('INSERT INTO events (id, book_id, type, at) VALUES (?, ?, ?, ?)', U.newId(12), b.id, type, now());
  return { ok: true };
});
on('GET', '/api/analytics', req => {
  need(req);
  const since = now() - 365 * 864e5;
  const visits = db.all('SELECT book_id AS b, started AS at, device AS dev, country, visitor AS v, time FROM visits WHERE started >= ?', since)
    .map(r => ({ b: r.b, at: r.at, dev: r.dev, country: r.country, v: r.v, time: Object.values(JSON.parse(r.time || '{}')).reduce((a, c) => a + c, 0) }));
  const events = db.all('SELECT book_id AS b, type AS t, at FROM events WHERE at >= ?', since);
  const leads = db.all('SELECT book_id AS b, created AS at FROM leads WHERE created >= ?', since);
  return { visits, events, leads };
});
on('POST', '/api/public/books/:id/leads', async (req, p) => {
  lim.lead(ipOf(req));
  const b = publicBook(req, p.id);
  const d = await U.readJson(req, 8192);
  const email = String(d.email || '').trim().slice(0, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new U.HttpError(400, 'Enter a valid email address.');
  if (!d.name && !email && !d.phone) throw new U.HttpError(400, 'Fill in the form first.');
  db.run('INSERT INTO leads (id, book_id, name, email, phone, source, created) VALUES (?, ?, ?, ?, ?, ?, ?)',
    U.newId(10), b.id, String(d.name || '').slice(0, 200), email, String(d.phone || '').slice(0, 50), 'lead form', now());
  return { ok: true };
});
on('GET', '/api/public/shelves/:id', (req, p) => {
  const r = db.get('SELECT * FROM shelves WHERE id = ?', p.id);
  if (!r) throw new U.HttpError(404, 'Bookshelf not found');
  const d = JSON.parse(r.data);
  const books = d.books.map(getBook).filter(b => b && (b.published || req.user))
    .map(b => ({ id: b.id, title: b.title, cover: accessMode(b) === 'open' && b.pages[0] ? b.pages[0].a : null }));
  return { id: r.id, title: r.title, bg: d.bg, books };
});

/* integrations */
/* contact us */
lim.contact = U.limiter(5, 10 * 60e3);
const CONTACT_KEYS = ['email', 'phone', 'address', 'website', 'hours'];
on('GET', '/api/public/site', () => { const r = db.get('SELECT value FROM settings WHERE key = ?', 'contact'); return { contact: r ? JSON.parse(r.value) : {} }; });
on('PUT', '/api/site', async req => {
  need(req); const b = await U.readJson(req, 8192); const c = {};
  for (const k of CONTACT_KEYS) c[k] = String((b.contact || {})[k] || '').trim().slice(0, 300);
  db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', 'contact', JSON.stringify(c));
  return { contact: c };
});
on('POST', '/api/public/contact', async req => {
  lim.contact(ipOf(req));
  const m = await U.readJson(req, 16384);
  const email = String(m.email || '').trim().slice(0, 200), message = String(m.message || '').trim().slice(0, 4000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new U.HttpError(400, 'Enter a valid email address.');
  if (message.length < 5) throw new U.HttpError(400, 'Write a short message first.');
  const row = { id: U.newId(10), name: String(m.name || '').slice(0, 200), email, phone: String(m.phone || '').slice(0, 50), subject: String(m.subject || '').slice(0, 200), message, at: now() };
  db.run('INSERT INTO contacts (id, name, email, phone, subject, message, at) VALUES (?, ?, ?, ?, ?, ?, ?)', row.id, row.name, row.email, row.phone, row.subject, row.message, row.at);
  if (mail.configured) for (const o of db.all("SELECT email FROM users WHERE role = 'owner'"))
    mail.send(o.email, `New message: ${row.subject || 'Contact form'}`, `From: ${row.name} <${row.email}>${row.phone ? '\nPhone: ' + row.phone : ''}\n\n${row.message}`).catch(e => console.error('[mail]', e.message));
  return { ok: true };
});
on('GET', '/api/contact-messages', req => { need(req); return db.all('SELECT * FROM contacts ORDER BY at DESC LIMIT 2000'); });
on('DELETE', '/api/contact-messages/:id', (req, p) => { need(req); db.run('DELETE FROM contacts WHERE id = ?', p.id); return { ok: true }; });

on('GET', '/api/caddy-ask', req => {
  const d = U.cleanHost(req.query.get('domain'));
  if (d === PUBLIC_HOST || db.get('SELECT 1 FROM domains WHERE host = ?', d)) return { ok: true };
  throw new U.HttpError(404, 'Unknown domain');
});
on('GET', '/oembed', req => {
  const m = /\/(?:f|flip-book)\/([A-Za-z0-9_-]+?)(?:\.html)?(?:[/?#]|$)/.exec(req.query.get('url') || '');
  const b = m && getBook(m[1]);
  if (!b || !b.published) throw new U.HttpError(404, 'Not found');
  const w = Math.min(Number(req.query.get('maxwidth')) || 800, 1600), h = Math.round(w * 0.65);
  const src = `${PUBLIC_URL}/flip-book/${b.id}.html`;
  return { version: '1.0', type: 'rich', provider_name: 'Plinkmind Flipbook Studio', title: b.title, width: w, height: h,
    html: `<iframe src="${U.escHtml(src)}" width="${w}" height="${h}" style="border:0;max-width:100%" allow="fullscreen" title="${U.escHtml(b.title)}"></iframe>`,
    thumbnail_url: accessMode(b) === 'open' && b.pages[0] ? `${PUBLIC_URL}/files/${b.pages[0].a}` : undefined };
});
on('GET', '/healthz', () => ({ ok: true }));

/* ---------- server ---------- */
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  req.query = url.searchParams;
  const p = url.pathname;
  if (req.method === 'OPTIONS' && p.startsWith('/api/')) {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Filename', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '600' });
    return res.end();
  }
  if (req.headers.authorization && p.startsWith('/api/')) res.setHeader('Access-Control-Allow-Origin', '*');
  req.user = currentUser(req);

  if (p.startsWith('/files/') && (req.method === 'GET' || req.method === 'HEAD')) return serveFile(req, res, p.slice(7));

  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.re.exec(p);
    if (!m) continue;
    const out = await r.fn(req, m.groups || {}, res);
    if (out !== undefined && !res.headersSent) U.send(res, 200, out);
    return;
  }
  if (p.startsWith('/api/')) throw new U.HttpError(404, 'Unknown API route');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new U.HttpError(405, 'Method not allowed');

  let m;
  if ((m = /^\/(?:f|flip-book)\/([A-Za-z0-9_-]+?)(?:\.html)?\/?$/.exec(p))) return bookPage(req, res, m[1], `${PUBLIC_URL}/flip-book/${m[1]}.html`);
  if ((m = /^\/s\/([A-Za-z0-9_-]+)\/?$/.exec(p))) return shelfPage(req, res, m[1]);
  const host = hostOf(req);
  if (p === '/' && host !== PUBLIC_HOST) {
    const d = db.get('SELECT * FROM domains WHERE host = ?', host);
    if (d && d.kind === 'book') return bookPage(req, res, d.ref_id, `https://${host}/`);
    if (d && d.kind === 'shelf') return shelfPage(req, res, d.ref_id);
  }
  if (p === '/' || p === '/index.html') return renderPage(res, { view: 'studio' }, { noindex: true });
  if (await serveStatic(req, res, decodeURIComponent(p.slice(1)))) return;
  U.send(res, 404, 'Not found');
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(e => {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    if (!res.headersSent) U.send(res, status, { error: status >= 500 ? 'Something went wrong on the server.' : e.message });
    else res.end();
  });
});
setInterval(() => { db.run('DELETE FROM sessions WHERE expires < ?', now()); db.run('DELETE FROM otps WHERE expires < ?', now()); }, 3600e3).unref();
if (require.main === module) server.listen(PORT, () => console.log(`Flipbook Studio running on ${PUBLIC_URL} (port ${PORT}), data in ${DATA}`));
module.exports = { server };
