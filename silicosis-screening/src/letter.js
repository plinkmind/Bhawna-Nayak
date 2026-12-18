'use strict';
/*
 * Letter for the WORKER (and family) in their own language: the result, where to go, what to bring,
 * what the doctor will do, and the Pneumoconiosis Board. Each paragraph is shown in the worker's
 * language with the English underneath (for hospital staff), and can be read out loud.
 * Translation: Sarvam Translate (cached). Without the key, or for a language it cannot do, the letter is in English.
 * The letter for the HOSPITAL stays the referral report (/report/<id>), in English.
 */
const Risk = require('../public/lib/risk.js');
const Sarvam = require('./sarvam');
const store = require('./store');

const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined ? m : v[k]));

const LANG_NAMES = { en: 'English', hi: 'हिन्दी', raj: 'राजस्थानी', gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ', bn: 'বাংলা', as: 'অসমীয়া', brx: 'बड़ो', doi: 'डोगरी',
  kn: 'ಕನ್ನಡ', ks: 'کٲشُر', kok: 'कोंकणी', mai: 'मैथिली', ml: 'മലയാളം', mni: 'মৈতৈলোন্', mr: 'मराठी', ne: 'नेपाली', or: 'ଓଡ଼ିଆ',
  sa: 'संस्कृतम्', sat: 'ᱥᱟᱱᱛᱟᱲᱤ', sd: 'سنڌي', ta: 'தமிழ்', te: 'తెలుగు', ur: 'اردو' };
const RTL = { ur: 1, sd: 1, ks: 1 };

/** One paragraph: the template is translated with its {placeholders}, then filled. If a placeholder
 *  gets lost, the filled sentence is translated instead; if that fails too, it stays in English. */
async function para(tpl, v, lang) {
  const en = fill(tpl, v);
  if (lang === 'en' || !Sarvam.enabled() || !Sarvam.canTranslate(lang === 'raj' ? 'hi' : lang)) return { en, local: null };
  const l = lang === 'raj' ? 'hi' : lang;
  try { return { en, local: fill(await Sarvam.translate(tpl, l), v) }; } catch (e) { /* try the filled sentence */ }
  try { return { en, local: await Sarvam.translate(en, l) }; } catch (e) { return { en, local: null }; }
}

async function build(referralId, lang, token) {
  const db = store.data;
  const r = db.referrals.find(x => x.id === referralId);
  if (!r) return null;
  const w = db.workers.find(x => x.workerId === r.workerId);
  if (!w) return null;
  const s = db.screenings.find(x => x.id === r.screeningId) || db.screenings.filter(x => x.workerId === w.workerId).sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
  lang = Sarvam.LANG[lang] ? lang : (w.lang && Sarvam.LANG[w.lang] ? w.lang : 'hi');
  const h = r.hospital || {};
  const v = {
    name: w.name, date: s ? s.takenAt.slice(0, 10) : '', camp: (s && s.camp) || 'the screening camp', score: s ? s.risk.score : (w.latestScore || ''),
    hospital: h.name || 'the district hospital', department: h.department || 'Chest / TB OPD', address: h.address || (w.district || ''),
    phone: h.phone || '', board: r.board || Risk.boardFor(w.district), id: r.id, screener: (s && s.screener) || '', appt: r.appointmentDate || ''
  };
  const parts = [
    ['h', 'Your silicosis screening result'],
    ['p', 'Dear {name},'],
    ['p', 'On {date} you had a silicosis screening at {camp}.'],
    ['b', 'Your result: high risk ({score} out of 100).'],
    ['p', 'This is not a diagnosis. It means a doctor should check your chest soon.'],
    ['b', 'Please go to: {hospital}, {department}.'],
    v.address ? ['p', 'Address: {address}.'] : null,
    v.phone ? ['p', 'Phone: {phone}.'] : null,
    v.appt ? ['b', 'Your appointment: {appt}.'] : null,
    ['p', 'Take this letter, any old X-ray or TB papers, and your ID card with you.'],
    ['p', 'The doctor may do a chest X-ray, a breathing test and a sputum test for TB.'],
    ['p', 'After that, the {board} can certify silicosis. This certificate is needed for government support for silicosis.'],
    ['p', 'Protect your lungs: use water while drilling and cutting stone, wear a good dust mask, and stop smoking.'],
    ['s', 'Referral number: {id}. Health worker: {screener}.']
  ].filter(Boolean);
  const out = await Promise.all(parts.map(([kind, tpl]) => para(tpl, v, lang).then(p => Object.assign({ kind }, p))));
  const translated = out.some(p => p.local);
  const localLang = translated ? lang : 'en';
  const langLinks = Object.keys(LANG_NAMES).filter(l => l === 'en' || Sarvam.canTranslate(l === 'raj' ? 'hi' : l))
    .map(l => '<a href="?lang=' + l + '&t=' + encodeURIComponent(token) + '"' + (l === lang ? ' class="on"' : '') + '>' + esc(LANG_NAMES[l]) + '</a>').join(' ');
  const speakText = out.filter(p => p.kind !== 's').map(p => p.local || p.en).join(' ');
  const body = out.map(p => {
    const main = p.local || p.en, tag = p.kind === 'h' ? 'h1' : 'p', cls = p.kind === 'b' ? ' class="strong"' : p.kind === 's' ? ' class="small"' : '';
    return '<' + tag + cls + ' lang="' + (p.local ? localLang : 'en') + '"' + (p.local && RTL[lang] ? ' dir="rtl"' : '') + '>' + esc(main) + '</' + tag + '>' +
      (p.local && p.kind !== 'h' ? '<p class="en" lang="en">' + esc(p.en) + '</p>' : '');
  }).join('\n');
  return `<!doctype html><html lang="${localLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Worker letter · ${esc(w.name)} · ${esc(r.id)}</title><style>
body{font-family:system-ui,-apple-system,"Segoe UI","Noto Sans",sans-serif;color:#1b2430;max-width:720px;margin:20px auto;padding:0 20px;line-height:1.5}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-bottom:1px solid #e3e7ec;padding-bottom:10px;margin-bottom:10px}
.bar button{font:inherit;font-weight:600;padding:8px 14px;border-radius:8px;border:1.5px solid #1d3b5c;background:#1d3b5c;color:#fff;cursor:pointer}
.bar button.ghost{background:#fff;color:#1d3b5c}
.langs{font-size:13px;line-height:2}.langs a{color:#1d3b5c;margin-right:6px;text-decoration:none;padding:2px 6px;border-radius:6px}.langs a.on{background:#1d3b5c;color:#fff}
h1{font-size:24px;color:#1d3b5c;margin:14px 0}
p{margin:10px 0 0;font-size:18px}p.strong{font-weight:700}p.small{font-size:14px;color:#5b6675}
p.en{margin:2px 0 10px;font-size:13px;color:#6b7280}
.note{font-size:12px;color:#6b7280;border-top:1px solid #e3e7ec;margin-top:24px;padding-top:8px}
@media print{.bar,.langs{display:none}}
</style></head><body>
<div class="bar"><button onclick="print()">Print / Save as PDF</button><button class="ghost" id="listen" type="button">🔊 Listen</button><span id="say-msg" class="small"></span></div>
<div class="langs">Language: ${langLinks}</div>
${body}
<div class="note">${translated ? 'Translated from English by machine (Sarvam AI). If anything is unclear, the English under each line is the original. ' : (lang !== 'en' && !Sarvam.enabled() ? 'English only: add SARVAM_API_KEY on the server for this letter in the worker\'s language. ' : '')}Silicosis Screening Programme · Plinkmind. This is a screening letter, not a diagnosis.</div>
<script>
(function () {
  var token = ${JSON.stringify(token)}, lang = ${JSON.stringify(lang)}, text = ${JSON.stringify(speakText).replace(/</g, '\\u003c')};
  var btn = document.getElementById('listen'), msg = document.getElementById('say-msg'), audio = null;
  // Read out in parts of about 600 characters (Sarvam voice); the phone's voice if Sarvam has none for this language.
  function parts(t) { var out = [], cur = ''; t.split(/(?<=[.!?।॥]) +/).forEach(function (s) { if ((cur + ' ' + s).length > 600 && cur) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s; }); if (cur) out.push(cur); return out; }
  function play(list, i) {
    if (i >= list.length) { btn.disabled = false; msg.textContent = ''; return; }
    fetch('/api/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ lang: lang, text: list[i] }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(function (b) { audio = new Audio(URL.createObjectURL(b)); audio.onended = function () { play(list, i + 1); }; return audio.play(); })
      .catch(function () { browser(list.slice(i).join(' ')); });
  }
  function browser(t) {
    try { var u = new SpeechSynthesisUtterance(t); u.lang = lang + '-IN'; u.onend = function () { btn.disabled = false; msg.textContent = ''; }; speechSynthesis.speak(u); }
    catch (e) { btn.disabled = false; msg.textContent = 'No voice for this language here.'; }
  }
  btn.onclick = function () { btn.disabled = true; msg.textContent = '…'; play(parts(text), 0); };
})();
</script></body></html>`;
}

module.exports = { build };
