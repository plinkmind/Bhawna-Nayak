'use strict';
// HTTPS for phones: a phone's browser only gives the microphone to a page served over HTTPS.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const tlsCert = require('../src/selfsigned.js');

test('https: the demo certificate is valid for localhost and this computer\'s network addresses', () => {
  const c = tlsCert.makeCert(['192.168.1.20', '127.0.0.1'], ['localhost']);
  const x = new crypto.X509Certificate(c.cert);
  assert.match(x.subjectAltName, /DNS:localhost/);
  assert.match(x.subjectAltName, /IP Address:192\.168\.1\.20/);
  assert.ok(x.verify(x.publicKey), 'self-signed signature checks out');
  assert.ok(x.checkPrivateKey(crypto.createPrivateKey(c.key)));
  assert.ok(new Date(x.validTo) > new Date(Date.now() + 300 * 24 * 3600e3));
});

test('https: the certificate is kept and made again only when needed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-tls-'));
  const a = tlsCert.ensure(dir), b = tlsCert.ensure(dir);
  assert.strictEqual(a.made, true); assert.strictEqual(b.made, false);
  assert.strictEqual(a.cert, b.cert);
});

test('https: a TLS server starts with it and answers', async () => {
  const c = tlsCert.makeCert(['127.0.0.1'], ['localhost']);
  const s = https.createServer({ cert: c.cert, key: c.key }, (req, res) => res.end('ok'));
  await new Promise(r => s.listen(0, r));
  const body = await new Promise((resolve, reject) => {
    https.get({ host: '127.0.0.1', port: s.address().port, path: '/', ca: c.cert, servername: 'localhost' }, res => {
      let d = ''; res.on('data', x => { d += x; }); res.on('end', () => resolve(d));
    }).on('error', reject);
  });
  s.close();
  assert.strictEqual(body, 'ok');
});
