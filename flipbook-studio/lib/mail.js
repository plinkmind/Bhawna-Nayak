'use strict';
/* Minimal SMTP client (implicit TLS on port 465, or STARTTLS on 587), no dependencies.
   Works with most providers: Gmail/Google Workspace (app password), Amazon SES, Brevo, Zoho, Mailgun. */
const net = require('node:net');
const tls = require('node:tls');

function smtpSend({ host, port = 465, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const implicit = Number(port) === 465;
    let sock = implicit ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let buf = '', step = 0, upgraded = implicit;
    const fail = e => { try { sock.destroy(); } catch {} reject(e instanceof Error ? e : new Error(String(e))); };
    const timer = setTimeout(() => fail(new Error('SMTP timeout')), 20000);
    const write = l => sock.write(l + '\r\n');
    const domain = (from.split('@')[1] || 'localhost').replace(/[>\s]/g, '');
    const body = [
      `From: ${from}`, `To: ${to}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit', '',
      text.replace(/^\./gm, '..'), '.'
    ].join('\r\n');
    const addr = s => (s.match(/<([^>]+)>/) || [null, s])[1].trim();
    const steps = [
      [220, () => write(`EHLO ${domain}`)],
      [250, () => { if (!upgraded) { write('STARTTLS'); } else { step++; write('AUTH LOGIN'); } }],
      [220, () => { // STARTTLS accepted
        sock.removeAllListeners('data');
        sock = tls.connect({ socket: sock, servername: host }, () => { upgraded = true; step = 1; buf = ''; write(`EHLO ${domain}`); });
        sock.on('data', onData); sock.on('error', fail);
      }],
      [334, () => write(Buffer.from(user).toString('base64'))],
      [334, () => write(Buffer.from(pass).toString('base64'))],
      [235, () => write(`MAIL FROM:<${addr(from)}>`)],
      [250, () => write(`RCPT TO:<${addr(to)}>`)],
      [250, () => write('DATA')],
      [354, () => write(body)],
      [250, () => write('QUIT')],
      [221, () => { clearTimeout(timer); sock.end(); resolve(); }]
    ];
    function onData(d) {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 2);
        if (/^\d{3}-/.test(line)) continue; // multi-line reply, wait for last line
        const code = Number(line.slice(0, 3));
        // after TLS upgrade the EHLO 250 must skip to AUTH
        if (upgraded && step === 1 && code === 250) { step = 3; write('AUTH LOGIN'); continue; }
        const [want, fn] = steps[step] || [];
        if (code !== want) return fail(new Error(`SMTP error: ${line}`));
        step++; fn();
      }
    }
    sock.on('data', onData);
    sock.on('error', fail);
  });
}

function mailer(env) {
  const configured = !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_FROM);
  return {
    configured,
    async send(to, subject, text) {
      if (!configured) { console.log(`[mail] SMTP not configured. Would send to ${to}: ${subject}\n${text}`); return; }
      await smtpSend({ host: env.SMTP_HOST, port: env.SMTP_PORT || 465, user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.MAIL_FROM, to, subject, text });
    }
  };
}
module.exports = { mailer };
