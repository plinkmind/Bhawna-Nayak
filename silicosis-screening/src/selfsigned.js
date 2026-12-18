'use strict';
/*
 * A self-signed HTTPS certificate for the demo laptop, made with Node alone (no OpenSSL needed on Windows).
 *
 * Why: a phone's browser only gives a web page the microphone (and GPS) over HTTPS. Opened as
 * http://192.168.x.x:8080 the voice form cannot hear anything. With this certificate the server also
 * answers on https://192.168.x.x:8443: the phone shows a warning once ("Your connection is not private":
 * tap Advanced > Proceed), and after that the microphone works.
 *
 * The certificate names localhost and every network address of this computer. It is kept in
 * data/tls/ and made again when the addresses change or it is older than 300 days.
 * For real use put the server behind a proper certificate (a domain with Caddy/Nginx, or a cloud host).
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ---- minimal DER encoder
function len(n) {
  if (n < 0x80) return Buffer.from([n]);
  const b = []; while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | b.length].concat(b));
}
const tlv = (tag, body) => Buffer.concat([Buffer.from([tag]), len(body.length), body]);
const seq = (...items) => tlv(0x30, Buffer.concat(items));
const set = (...items) => tlv(0x31, Buffer.concat(items));
const ctx = (n, body, constructed = true) => tlv((constructed ? 0xa0 : 0x80) | n, body);
const nul = () => Buffer.from([0x05, 0x00]);
function int(buf) { if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0]), buf]); return tlv(0x02, buf); }
function oid(s) {
  const p = s.split('.').map(Number), out = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) {
    const b = [v & 0x7f]; let x = v >>> 7;
    while (x > 0) { b.unshift(0x80 | (x & 0x7f)); x >>>= 7; }
    out.push(...b);
  }
  return tlv(0x06, Buffer.from(out));
}
const utf8 = s => tlv(0x0c, Buffer.from(s, 'utf8'));
const octets = b => tlv(0x04, b);
const bits = b => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));
function time(d) { // UTCTime YYMMDDHHMMSSZ (valid to 2049)
  const z = n => String(n).padStart(2, '0');
  return tlv(0x17, Buffer.from(z(d.getUTCFullYear() % 100) + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours()) + z(d.getUTCMinutes()) + z(d.getUTCSeconds()) + 'Z'));
}

/** The IPv4 addresses of this computer's network cards (Wi-Fi, Ethernet), without loopback. */
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
  }
  return out;
}

function makeCert(ips, names) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sha256rsa = seq(oid('1.2.840.113549.1.1.11'), nul());
  const name = seq(set(seq(oid('2.5.4.3'), utf8('Plinkmind field app (local demo)'))), set(seq(oid('2.5.4.10'), utf8('Plinkmind'))));
  const now = new Date(Date.now() - 24 * 3600e3), until = new Date(Date.now() + 365 * 24 * 3600e3);
  const san = seq(...names.map(n => ctx(2, Buffer.from(n), false)), ...ips.map(ip => ctx(7, Buffer.from(ip.split('.').map(Number)), false)));
  const ext = (id, critical, value) => seq(oid(id), ...(critical ? [tlv(0x01, Buffer.from([0xff]))] : []), octets(value));
  const extensions = ctx(3, seq(
    ext('2.5.29.19', true, seq()),                                   // basicConstraints: not a CA
    ext('2.5.29.15', true, bits(Buffer.from([0xa0]))),               // keyUsage: digitalSignature, keyEncipherment
    ext('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))),          // extKeyUsage: serverAuth
    ext('2.5.29.17', false, san)                                     // subjectAltName: localhost + this computer's addresses
  ));
  const serial = crypto.randomBytes(16); serial[0] &= 0x7f;
  const tbs = seq(ctx(0, int(Buffer.from([2]))), int(serial), sha256rsa, name, seq(time(now), time(until)), name,
    publicKey.export({ type: 'spki', format: 'der' }), extensions);
  const sig = crypto.sign('sha256', tbs, privateKey);
  const der = seq(tbs, sha256rsa, bits(sig));
  const pem = (label, b) => '-----BEGIN ' + label + '-----\n' + b.toString('base64').match(/.{1,64}/g).join('\n') + '\n-----END ' + label + '-----\n';
  return { cert: pem('CERTIFICATE', der), key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

/** Load the demo certificate from dir, making a new one when needed. Returns { cert, key, ips, made }. */
function ensure(dir) {
  const ips = lanAddresses(), names = ['localhost'], want = ips.concat(['127.0.0.1']);
  const metaFile = path.join(dir, 'meta.json'), certFile = path.join(dir, 'cert.pem'), keyFile = path.join(dir, 'key.pem');
  try {
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    const fresh = Date.now() - meta.made < 300 * 24 * 3600e3 && want.every(ip => meta.ips.includes(ip));
    if (fresh) return { cert: fs.readFileSync(certFile, 'utf8'), key: fs.readFileSync(keyFile, 'utf8'), ips, made: false };
  } catch (e) { /* none yet */ }
  const c = makeCert(want, names);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(certFile, c.cert); fs.writeFileSync(keyFile, c.key, { mode: 0o600 });
  fs.writeFileSync(metaFile, JSON.stringify({ made: Date.now(), ips: want }));
  return { cert: c.cert, key: c.key, ips, made: true };
}

module.exports = { ensure, lanAddresses, makeCert };
