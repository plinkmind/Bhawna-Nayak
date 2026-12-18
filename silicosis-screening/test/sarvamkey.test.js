'use strict';
// The Sarvam key: cleaned, tested with Sarvam, replaced from the dashboard only if Sarvam accepts it.
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Key = require('../src/sarvam-key.js');

test('sarvam key: quotes, spaces, "Bearer" and header names around a pasted key are removed', () => {
  assert.strictEqual(Key.clean(' "sk_abc123" '), 'sk_abc123');
  assert.strictEqual(Key.clean('Bearer sk_x1'), 'sk_x1');
  assert.strictEqual(Key.clean('api-subscription-key: sk_y2'), 'sk_y2');
  assert.strictEqual(Key.clean('set SARVAM_API_KEY=sk_z3'), 'sk_z3');
  assert.strictEqual(Key.clean('\uFEFFsk_w4\r\n'), 'sk_w4');
});

test('sarvam key: a refused key is reported with Sarvam\'s words and never replaces the one in use; a good one does', async () => {
  const srv = http.createServer((q, r) => { q.resume(); q.on('end', () => {
    const ok = q.headers['api-subscription-key'] === 'sk_good_key_123456';
    r.writeHead(ok ? 200 : 403, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify(ok ? { translated_text: 'हाँ' } : { error: { code: 'invalid_api_key_error', message: 'Invalid API key' } }));
  }); });
  await new Promise(r => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-key-'));
  const oldAppData = process.env.APPDATA; process.env.APPDATA = dir;
  process.env.SARVAM_API_KEY = 'sk_old_wrong_key';
  try {
    assert.strictEqual((await Key.check(base)).status, 'refused');
    assert.match(Key.state.detail, /Invalid API key/);
    assert.strictEqual(Key.usable(), false, 'phones are told to use the browser');
    const bad = await Key.setKey('sk_another_bad_one', base);
    assert.strictEqual(bad.status, 'refused');
    assert.strictEqual(process.env.SARVAM_API_KEY, 'sk_old_wrong_key', 'a refused key is not put in use');
    const good = await Key.setKey('  "sk_good_key_123456" ', base);
    assert.strictEqual(good.status, 'ok');
    assert.strictEqual(process.env.SARVAM_API_KEY, 'sk_good_key_123456');
    assert.strictEqual(Key.usable(), true);
    assert.strictEqual(fs.readFileSync(path.join(dir, 'Plinkmind', 'sarvam_api_key.txt'), 'utf8').trim(), 'sk_good_key_123456');
  } finally { srv.close(); process.env.APPDATA = oldAppData; delete process.env.SARVAM_API_KEY; }
});
