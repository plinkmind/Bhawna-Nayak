'use strict';
// One Sarvam AI chat call, to check that the key in .env works.  Run:  node sarvam-check.js
const fs = require('fs');
const path = require('path');
const { SarvamAIClient } = require('sarvamai');

// read SARVAM_API_KEY from .env (unless it is already set in the environment)
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch (e) { /* no .env file */ }

(async () => {
  const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });
  const response = await client.chat.completionsV2({
    model: 'sarvam-105b',
    messages: [{ role: 'user', content: 'Say hello in Hindi in one short sentence.' }],
    max_tokens: 2000 // sarvam-105b thinks first: with too few tokens the reply itself comes back empty (null)
  });
  const msg = response.choices[0].message;
  console.log(msg.content || '(no reply text; finish_reason: ' + response.choices[0].finish_reason + ')');
})().catch(e => {
  console.error('Sarvam call failed:', e.statusCode || '', e.message);
  process.exit(1);
});
