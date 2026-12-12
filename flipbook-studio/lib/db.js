'use strict';
const { DatabaseSync } = require('node:sqlite');

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'editor', created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT,
      key_hash TEXT UNIQUE NOT NULL, prefix TEXT, created INTEGER NOT NULL, last_used INTEGER);
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY, owner_id TEXT, title TEXT, subtitle TEXT, published INTEGER NOT NULL DEFAULT 1,
      data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS book_text (
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE, page INTEGER NOT NULL, text TEXT,
      PRIMARY KEY (book_id, page));
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY, owner_id TEXT, mime TEXT NOT NULL, size INTEGER NOT NULL, name TEXT,
      book_id TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS shelves (
      id TEXT PRIMARY KEY, owner_id TEXT, title TEXT, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS domains (
      host TEXT PRIMARY KEY, kind TEXT NOT NULL, ref_id TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE, visitor TEXT NOT NULL,
      started INTEGER NOT NULL, updated INTEGER NOT NULL, device TEXT, tz TEXT, country TEXT, referrer TEXT,
      pages TEXT NOT NULL DEFAULT '{}', clicks TEXT NOT NULL DEFAULT '{}');
    CREATE INDEX IF NOT EXISTS visits_book ON visits(book_id, started);
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE, name TEXT, email TEXT, phone TEXT,
      source TEXT, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS leads_book ON leads(book_id, created);
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE, type TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS events_at ON events(at);
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, subject TEXT, message TEXT, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS otps (
      book_id TEXT NOT NULL, email TEXT NOT NULL, code_hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (book_id, email));
  `);
  for (const col of ["heat TEXT NOT NULL DEFAULT '{}'", "time TEXT NOT NULL DEFAULT '{}'"]) {
    try { db.exec(`ALTER TABLE visits ADD COLUMN ${col}`); } catch { /* column already exists */ }
  }
  const cache = new Map();
  const q = sql => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  return {
    raw: db,
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    run: (sql, ...a) => q(sql).run(...a),
    tx(fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}
module.exports = { open };
