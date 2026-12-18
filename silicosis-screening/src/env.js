'use strict';
/*
 * Settings from a .env file in the project folder (local use; on Render they are set in the dashboard).
 * A variable already set in the environment wins, except SARVAM_API_KEY: the key in .env is the one written
 * last by hand, so it wins over config.bat and the saved copy.
 */
const fs = require('fs');
const path = require('path');
function load(file) {
  file = file || path.join(__dirname, '..', '.env');
  try {
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (line.trim().startsWith('#')) continue;
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      const v = m[2].replace(/^["']|["']$/g, '');
      if (!v) continue;
      if (m[1] === 'SARVAM_API_KEY') { process.env.SARVAM_API_KEY = v; process.env.KEY_FROM = '.env in this folder'; }
      else if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
  } catch (e) { /* unreadable .env: keep the environment as it is */ }
}
module.exports = { load };
